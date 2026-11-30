-- BraveCRM v2 · espaço de trabalho por empresa (produção inicial).
-- SOMENTE ACRÉSCIMOS: não altera tabelas da versão original (empresas, brave_membros, brave_dados).
-- Acesso exclusivamente por funções com checagem de membro/cargo no servidor; tabelas sem acesso direto.

begin;

create table if not exists public.crm_workspaces (
  company_id uuid primary key references public.empresas(id) on delete cascade,
  revision bigint not null default 1,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.crm_audit (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.empresas(id) on delete cascade,
  entry_id text,
  actor_id uuid,
  actor_name text not null,
  action text not null,
  details text not null,
  created_at timestamptz not null default now(),
  unique (company_id, entry_id)
);
create index if not exists crm_audit_company_idx on public.crm_audit(company_id, created_at desc);

create or replace function public.crm_audit_append_only() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'Auditoria somente de acréscimo.'; end $$;
drop trigger if exists crm_audit_append_only on public.crm_audit;
create trigger crm_audit_append_only before update or delete on public.crm_audit for each row execute function public.crm_audit_append_only();

alter table public.crm_workspaces enable row level security;
alter table public.crm_audit enable row level security;
revoke all on public.crm_workspaces, public.crm_audit from public, anon, authenticated;

-- Cargo do usuário autenticado na empresa (fonte da verdade: brave_membros).
create or replace function public.crm_role(p_company uuid) returns text
language sql stable security definer set search_path = '' as $$
  select cargo from public.brave_membros where tenant_id = p_company and auth_user_id = (select auth.uid())
$$;

create or replace function public.crm_list_companies()
returns table (id uuid, nome text, cargo text)
language sql stable security definer set search_path = '' as $$
  select m.tenant_id, coalesce(w.data->'company'->>'nome', e.nome), m.cargo
  from public.brave_membros m
  join public.empresas e on e.id = m.tenant_id
  left join public.crm_workspaces w on w.company_id = m.tenant_id
  where m.auth_user_id = (select auth.uid())
  order by 2
$$;

-- Equipe com cargos oficiais, mesclada aos dados de perfil (foto/cor) guardados no espaço.
create or replace function public.crm_team(p_company uuid, p_data jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.auth_user_id::text, 'companyId', p_company::text,
    'nome', coalesce(prev->>'nome', m.nome), 'email', u.email, 'cargo', m.cargo,
    'whatsapp', coalesce(prev->>'whatsapp', nullif(m.whatsapp, '')),
    'fotoUrl', prev->>'fotoUrl', 'corAvatar', coalesce(prev->>'corAvatar', '#D6C9F4')
  ) order by m.nome), '[]'::jsonb)
  from public.brave_membros m
  join auth.users u on u.id = m.auth_user_id
  left join lateral (select x as prev from jsonb_array_elements(coalesce(p_data->'members', '[]')) x where x->>'id' = m.auth_user_id::text limit 1) p on true
  where m.tenant_id = p_company
$$;

create or replace function public.crm_load(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w public.crm_workspaces%rowtype; papel text;
begin
  papel := public.crm_role(p_company);
  if papel is null then raise exception 'Acesso à empresa indisponível.' using errcode = '42501'; end if;
  select * into w from public.crm_workspaces where company_id = p_company;
  if not found then raise exception 'Empresa ainda não preparada no BraveCRM v2.' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'revision', w.revision,
    'data', w.data || jsonb_build_object(
      'members', public.crm_team(p_company, w.data),
      'audit', coalesce((select jsonb_agg(jsonb_build_object('id', coalesce(a.entry_id, a.id::text), 'companyId', p_company::text, 'quando', a.created_at, 'autor', a.actor_name, 'acao', a.action, 'detalhes', a.details) order by a.created_at desc)
                         from (select * from public.crm_audit where company_id = p_company order by created_at desc limit 300) a), '[]'::jsonb)),
    'me', jsonb_build_object('id', (select auth.uid())::text, 'cargo', papel));
end $$;

create or replace function public.crm_revision(p_company uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select w.revision from public.crm_workspaces w where w.company_id = p_company and public.crm_role(p_company) is not null
$$;

-- Gravação com controle de concorrência (revisão) e regras de cargo aplicadas no servidor.
create or replace function public.crm_save(p_company uuid, p_revision bigint, p_data jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  papel text; atual public.crm_workspaces%rowtype; chave text; nome_autor text; nova bigint;
  gestao boolean; a jsonb;
begin
  papel := public.crm_role(p_company);
  if papel is null or papel = 'Somente leitura' then
    raise exception 'Seu cargo não permite alterações.' using errcode = '42501';
  end if;
  gestao := papel in ('Dono','Administrador','Gerente','Gestor','Supervisor','Diretor','CEO');
  select * into atual from public.crm_workspaces where company_id = p_company for update;
  if not found then raise exception 'Empresa não encontrada.' using errcode = 'P0002'; end if;
  if atual.revision <> p_revision then
    raise exception 'Os dados foram atualizados em outra sessão.' using errcode = 'PT409';
  end if;
  if jsonb_typeof(p_data) <> 'object' or (p_data->'company'->>'id') is distinct from p_company::text then
    raise exception 'Dados da empresa inválidos.' using errcode = '22023';
  end if;
  foreach chave in array array['clients','opportunities','appointments','followUps','records','conversations','messages','knowledge','templates','timeline','services','stages','channels','availability'] loop
    if jsonb_typeof(p_data->chave) is distinct from 'array' then
      raise exception 'Coleção inválida: %', chave using errcode = '22023';
    end if;
  end loop;
  if not gestao then
    foreach chave in array array['company','services','stages','knowledge','templates','aiBehavior','aiModel','channels','availability','lembreteHorasAntes','retornoPadraoDias','aiMemoryResetAt'] loop
      if (p_data->chave) is distinct from (atual.data->chave) then
        raise exception 'A configuração (%) exige um cargo de gestão.', chave using errcode = '42501';
      end if;
    end loop;
  end if;
  if papel not in ('Dono','Administrador') and jsonb_array_length(p_data->'clients') < jsonb_array_length(atual.data->'clients') then
    raise exception 'Exclusão definitiva exige Dono ou Administrador.' using errcode = '42501';
  end if;

  select coalesce(m.nome, 'Usuário') into nome_autor from public.brave_membros m where m.tenant_id = p_company and m.auth_user_id = (select auth.uid());
  -- Auditoria: novas entradas vão para a tabela somente de acréscimo, com o autor real.
  for a in select * from jsonb_array_elements(coalesce(p_data->'audit', '[]')) loop
    insert into public.crm_audit(company_id, entry_id, actor_id, actor_name, action, details)
    values (p_company, a->>'id', (select auth.uid()), nome_autor, left(coalesce(a->>'acao', ''), 200), left(coalesce(a->>'detalhes', ''), 2000))
    on conflict (company_id, entry_id) do nothing;
  end loop;

  update public.crm_workspaces
     set data = (p_data - 'audit') || jsonb_build_object('members', coalesce(p_data->'members', '[]')),
         revision = revision + 1, updated_at = now(), updated_by = (select auth.uid())
   where company_id = p_company
  returning revision into nova;
  return nova;
end $$;

-- Perfil próprio: qualquer cargo (inclusive Somente leitura).
create or replace function public.crm_update_profile(p_company uuid, p_nome text, p_whatsapp text, p_foto text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid text := (select auth.uid())::text; membros jsonb;
begin
  if public.crm_role(p_company) is null then raise exception 'Acesso indisponível.' using errcode = '42501'; end if;
  if coalesce(length(trim(p_nome)), 0) not between 2 and 120 then raise exception 'Informe seu nome.' using errcode = '22023'; end if;
  if length(coalesce(p_foto, '')) > 400000 then raise exception 'Foto muito grande.' using errcode = '22023'; end if;
  update public.brave_membros set nome = trim(p_nome), whatsapp = coalesce(nullif(trim(p_whatsapp), ''), '')
   where tenant_id = p_company and auth_user_id = (select auth.uid());
  select coalesce(jsonb_agg(case when x->>'id' = uid then x || jsonb_build_object('nome', trim(p_nome), 'whatsapp', nullif(trim(p_whatsapp), ''), 'fotoUrl', nullif(p_foto, '')) else x end), '[]')
    into membros from public.crm_workspaces w, jsonb_array_elements(coalesce(w.data->'members', '[]')) x where w.company_id = p_company;
  if not exists (select 1 from jsonb_array_elements(membros) x where x->>'id' = uid) then
    membros := membros || jsonb_build_array(jsonb_build_object('id', uid, 'nome', trim(p_nome), 'whatsapp', nullif(trim(p_whatsapp), ''), 'fotoUrl', nullif(p_foto, ''), 'corAvatar', '#D6C9F4'));
  end if;
  update public.crm_workspaces set data = data || jsonb_build_object('members', membros), revision = revision + 1, updated_at = now() where company_id = p_company;
end $$;

-- Cargo: somente Dono/Administrador; ninguém altera o próprio cargo.
create or replace function public.crm_set_role(p_company uuid, p_user uuid, p_cargo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.crm_role(p_company) not in ('Dono','Administrador') then raise exception 'A gestão da equipe exige Dono ou Administrador.' using errcode = '42501'; end if;
  if p_user = (select auth.uid()) then raise exception 'Você não pode alterar o próprio cargo.' using errcode = '42501'; end if;
  update public.brave_membros set cargo = p_cargo where tenant_id = p_company and auth_user_id = p_user;
  insert into public.crm_audit(company_id, actor_id, actor_name, action, details)
  values (p_company, (select auth.uid()), coalesce((select nome from public.brave_membros where tenant_id = p_company and auth_user_id = (select auth.uid())), 'Usuário'), 'Cargo alterado', p_user::text || ' → ' || p_cargo);
end $$;

revoke execute on function public.crm_role(uuid), public.crm_list_companies(), public.crm_team(uuid, jsonb), public.crm_load(uuid), public.crm_revision(uuid),
  public.crm_save(uuid, bigint, jsonb), public.crm_update_profile(uuid, text, text, text), public.crm_set_role(uuid, uuid, text) from public, anon;
revoke execute on function public.crm_team(uuid, jsonb) from authenticated;
grant execute on function public.crm_role(uuid), public.crm_list_companies(), public.crm_load(uuid), public.crm_revision(uuid),
  public.crm_save(uuid, bigint, jsonb), public.crm_update_profile(uuid, text, text, text), public.crm_set_role(uuid, uuid, text) to authenticated;

commit;
