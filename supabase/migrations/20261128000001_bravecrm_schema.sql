-- BraveCRM · esquema relacional multiempresa com Row Level Security.
-- Repetível: usa IF NOT EXISTS / OR REPLACE. Aplicar primeiro em um projeto ISOLADO.
-- Nomes em inglês nas tabelas novas para não colidir com as tabelas legadas (empresas, contatos…).

begin;

create extension if not exists pgcrypto;

-- ============ Empresas e membros ============
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  legacy_tenant_id uuid unique,               -- vínculo com public.empresas da versão original
  name text not null check (length(trim(name)) between 1 and 150),
  segment text not null default 'Geral',
  timezone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  role text not null check (role in ('Dono','Administrador','Gerente','Gestor','Supervisor','Diretor','CEO','Atendente','Somente leitura')),
  whatsapp text,
  photo_url text,
  avatar_color text not null default '#D6C9F4',
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index if not exists members_user_idx on public.members(user_id);

-- ============ Funções de autorização (usadas pelas políticas) ============
create or replace function public.member_role(p_company uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.members where company_id = p_company and user_id = (select auth.uid())
$$;

create or replace function public.is_member(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where company_id = p_company and user_id = (select auth.uid()))
$$;

create or replace function public.can_write(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.member_role(p_company) <> 'Somente leitura', false)
$$;

create or replace function public.can_manage(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.member_role(p_company) in ('Dono','Administrador','Gerente','Gestor','Supervisor','Diretor','CEO'), false)
$$;

create or replace function public.is_admin(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.member_role(p_company) in ('Dono','Administrador'), false)
$$;

revoke execute on function public.member_role(uuid), public.is_member(uuid), public.can_write(uuid), public.can_manage(uuid), public.is_admin(uuid) from public, anon;
grant execute on function public.member_role(uuid), public.is_member(uuid), public.can_write(uuid), public.can_manage(uuid), public.is_admin(uuid) to authenticated;

-- ============ Catálogo, funil e configurações ============
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  price numeric(10,2) not null default 0 check (price >= 0),
  duration_min int not null default 60 check (duration_min > 0),
  return_days int,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists services_company_idx on public.services(company_id);

create table if not exists public.stages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  position int not null,
  kind text not null default 'aberta' check (kind in ('aberta','agendamento','concluido','perda')),
  requires_loss_reason boolean not null default false,
  legacy_id text
);
create index if not exists stages_company_idx on public.stages(company_id, position);

create table if not exists public.availability (
  company_id uuid not null references public.companies(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts time not null default '09:00',
  ends time not null default '18:00',
  day_off boolean not null default false,
  primary key (company_id, weekday)
);

create table if not exists public.company_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  ai_model text not null default 'meta/llama-3.3-70b-instruct',
  ai_behavior jsonb not null default '{}'::jsonb,
  ai_memory_reset_at timestamptz,
  reminder_hours_before int not null default 24,
  default_return_days int not null default 30
);

-- Segredos por empresa (ex.: chave NVIDIA própria). Cifrados no servidor (AES-256-GCM).
-- Nenhuma política para "authenticated": só o servidor (chave secreta) lê/escreve.
create table if not exists public.company_secrets (
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  cipher text not null, iv text not null, tag text not null,
  last4 text,
  updated_at timestamptz not null default now(),
  primary key (company_id, name)
);

create table if not exists public.channels (
  company_id uuid not null references public.companies(id) on delete cascade,
  channel text not null check (channel in ('whatsapp','instagram','facebook','tiktok')),
  state text not null default 'desconectado' check (state in ('desconectado','conectado','falha_autenticacao')),
  external_account_id text,                  -- phone_number_id / page_id / ig user id
  ai_auto boolean not null default false,
  last_checked_at timestamptz,
  primary key (company_id, channel)
);
create unique index if not exists channels_external_idx on public.channels(channel, external_account_id) where external_account_id is not null;

-- ============ Ficha única do cliente ============
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  whatsapp text check (whatsapp ~ '^[0-9]{10,15}$'),
  birth_date date,
  origin text,
  owner_id uuid references auth.users(id) on delete set null,
  tags text[] not null default '{}',
  notes text not null default '',
  marketing_consent boolean not null default false,
  created_at timestamptz default now(),          -- NULL = data desconhecida (registros migrados)
  updated_at timestamptz not null default now(),
  archived boolean not null default false,
  last_service_at timestamptz,
  legacy_id text,
  version int not null default 1
);
create index if not exists clients_company_idx on public.clients(company_id) where not archived;
create index if not exists clients_whatsapp_idx on public.clients(company_id, whatsapp);
create unique index if not exists clients_legacy_idx on public.clients(company_id, legacy_id) where legacy_id is not null;

create table if not exists public.client_identities (
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  channel text not null check (channel in ('whatsapp','instagram','facebook','tiktok')),
  identifier text not null,
  primary key (company_id, channel, identifier)  -- um identificador → uma ficha por empresa
);
create index if not exists client_identities_client_idx on public.client_identities(client_id);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  stage_id uuid not null references public.stages(id) on delete restrict,
  service_ids uuid[] not null default '{}',
  amount numeric(10,2) not null default 0,
  loss_reason text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1
);
create index if not exists opportunities_company_stage_idx on public.opportunities(company_id, stage_id) where not archived;
create index if not exists opportunities_client_idx on public.opportunities(client_id);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  starts_at timestamptz not null,
  status text not null default 'agendado' check (status in ('agendado','confirmado','concluido','cancelado')),
  owner_id uuid references auth.users(id) on delete set null,
  note text,
  version int not null default 1
);
create index if not exists appointments_company_time_idx on public.appointments(company_id, starts_at);
create index if not exists appointments_client_idx on public.appointments(client_id);

-- Itens congelam nome, preço e duração vigentes no momento do agendamento.
create table if not exists public.appointment_items (
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  name text not null,
  price numeric(10,2) not null,
  duration_min int not null,
  position int not null default 0,
  primary key (appointment_id, position)
);

create table if not exists public.service_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  performed_at timestamptz,                    -- NULL = "Data não registrada"
  services text[] not null,
  amount numeric(10,2) not null default 0,
  appointment_id uuid references public.appointments(id) on delete set null
);
create index if not exists service_records_client_idx on public.service_records(client_id);

create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  due_at timestamptz not null,
  owner_id uuid references auth.users(id) on delete set null,
  status text not null default 'pendente' check (status in ('pendente','concluida')),
  appointment_id uuid references public.appointments(id) on delete cascade, -- lembrete gerado por agendamento
  created_at timestamptz not null default now()
);
create index if not exists follow_ups_company_due_idx on public.follow_ups(company_id, due_at) where status = 'pendente';
create index if not exists follow_ups_client_idx on public.follow_ups(client_id);

create table if not exists public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  happened_at timestamptz,                     -- NULL = data desconhecida preservada
  author text not null,
  text text not null
);
create index if not exists timeline_client_idx on public.timeline_events(client_id, happened_at desc);

-- ============ Conversas ============
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel text not null check (channel in ('whatsapp','instagram','facebook','tiktok')),
  identifier text not null,
  display_name text not null,
  client_id uuid references public.clients(id) on delete set null,
  owner_id uuid references auth.users(id) on delete set null,
  status text not null default 'aberta' check (status in ('aberta','aguardando','humano','ia','encerrada')),
  unread int not null default 0,
  ai_auto boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (company_id, channel, identifier)
);
create index if not exists conversations_client_idx on public.conversations(client_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  author text not null check (author in ('cliente','humano','ia','sistema')),
  author_name text,
  body text not null,
  external_id text,
  created_at timestamptz not null default now()
);
-- Deduplicação definitiva de eventos externos repetidos.
create unique index if not exists messages_external_uq on public.messages(company_id, conversation_id, external_id) where external_id is not null;
create index if not exists messages_conversation_idx on public.messages(conversation_id, created_at);

create table if not exists public.knowledge_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  category text not null,
  question text not null,
  answer text not null,
  approved boolean not null default false
);
create index if not exists knowledge_company_idx on public.knowledge_items(company_id);

create table if not exists public.message_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel text not null default 'whatsapp',
  title text not null,
  body text not null
);
create index if not exists templates_company_idx on public.message_templates(company_id);

-- ============ Auditoria (somente acréscimo) ============
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid,
  actor_name text not null,
  action text not null,
  details text not null,
  created_at timestamptz not null default now()
);
create index if not exists audit_company_idx on public.audit_log(company_id, created_at desc);

create or replace function public.audit_append_only() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'Auditoria somente de acréscimo.'; end $$;
drop trigger if exists audit_append_only on public.audit_log;
create trigger audit_append_only before update or delete on public.audit_log for each row execute function public.audit_append_only();

-- ============ Concorrência otimista ============
create or replace function public.bump_version() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.version is distinct from old.version then
    raise exception 'Registro alterado em outra sessão. Recarregue e tente novamente.' using errcode = 'PT409';
  end if;
  new.version := old.version + 1;
  if tg_table_name in ('clients','opportunities') then new.updated_at := now(); end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['clients','opportunities','appointments'] loop
    execute format('drop trigger if exists bump_version on public.%I', t);
    execute format('create trigger bump_version before update on public.%I for each row execute function public.bump_version()', t);
  end loop;
end $$;

-- ============ Etapas padrão para empresas novas ============
create or replace function public.seed_company() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.stages where company_id = new.id) and new.legacy_tenant_id is null then
    insert into public.stages(company_id, name, position, kind) values
      (new.id, 'Novo lead', 1, 'aberta'), (new.id, 'Contato feito', 2, 'aberta'), (new.id, 'Orçamento', 3, 'aberta');
  end if;
  insert into public.company_settings(company_id) values (new.id) on conflict do nothing;
  insert into public.availability(company_id, weekday, day_off)
    select new.id, d, d = 0 from generate_series(0,6) d on conflict do nothing;
  insert into public.channels(company_id, channel)
    select new.id, c from unnest(array['whatsapp','instagram','facebook','tiktok']) c on conflict do nothing;
  return new;
end $$;
drop trigger if exists seed_company on public.companies;
create trigger seed_company after insert on public.companies for each row execute function public.seed_company();

-- ============ Row Level Security ============
alter table public.companies enable row level security;
alter table public.members enable row level security;
alter table public.company_secrets enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists companies_read on public.companies;
create policy companies_read on public.companies for select to authenticated using (public.is_member(id));
drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update to authenticated using (public.can_manage(id)) with check (public.can_manage(id));

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (public.is_member(company_id));
drop policy if exists members_self_update on public.members;
create policy members_self_update on public.members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and role = public.member_role(company_id)); -- não pode promover a si mesmo
drop policy if exists members_admin_write on public.members;
create policy members_admin_write on public.members for all to authenticated using (public.is_admin(company_id)) with check (public.is_admin(company_id));

drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated using (public.can_manage(company_id));
drop policy if exists audit_insert on public.audit_log;
create policy audit_insert on public.audit_log for insert to authenticated with check (public.is_member(company_id) and actor_id = (select auth.uid()));

-- Tabelas operacionais: membros leem; quem não é "Somente leitura" escreve; exclusão só Dono/Administrador.
do $$ declare t text; begin
  foreach t in array array['clients','client_identities','opportunities','appointments','appointment_items','service_records','follow_ups','timeline_events','conversations','messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(company_id))', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_write(company_id))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_write(company_id)) with check (public.can_write(company_id))', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin(company_id))', t || '_delete', t);
  end loop;
end $$;

-- Configurações: membros leem; gestão escreve.
do $$ declare t text; begin
  foreach t in array array['services','stages','availability','company_settings','channels','knowledge_items','message_templates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(company_id))', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.can_manage(company_id)) with check (public.can_manage(company_id))', t || '_write', t);
  end loop;
end $$;

-- Acesso anônimo bloqueado em tudo.
do $$ declare t text; begin
  foreach t in array array['companies','members','services','stages','availability','company_settings','company_secrets','channels','clients','client_identities','opportunities','appointments','appointment_items','service_records','follow_ups','timeline_events','conversations','messages','knowledge_items','message_templates','audit_log'] loop
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
revoke all on public.company_secrets from authenticated;

commit;
