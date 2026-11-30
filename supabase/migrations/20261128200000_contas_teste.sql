-- Contas de teste (trial) criadas pelo administrador da plataforma.
-- • Cada conta de teste ganha um negócio PRÓPRIO, novo e isolado, com dados fictícios (gerados no app).
-- • Ela não é membro de nenhuma outra empresa: as regras existentes (crm_role) impedem qualquer acesso aos dados reais.
-- • Depois do prazo (padrão 1 hora) a conta perde o acesso e o app a desconecta.
-- • Contas de teste não conectam WhatsApp, não gravam chaves, não adicionam pessoas e não criam outros negócios.

create table if not exists public.crm_platform_admins (email text primary key);
alter table public.crm_platform_admins enable row level security;
insert into public.crm_platform_admins(email) values ('admin@example.com') on conflict do nothing;

create table if not exists public.crm_trials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null,
  nome text not null,
  email text not null,
  expires_at timestamptz not null,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.crm_trials enable row level security;
revoke all on public.crm_platform_admins, public.crm_trials from anon, authenticated;

create or replace function public.crm_is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crm_platform_admins a join auth.users u on lower(u.email) = lower(a.email) where u.id = (select auth.uid()))
$$;

create or replace function public.crm_is_trial() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crm_trials where user_id = (select auth.uid()))
$$;

-- Teste vencido = sem cargo em nenhuma empresa (bloqueia leitura, gravação, arquivos e conversas).
create or replace function public.crm_role(p_company uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.cargo from public.brave_membros m
  where m.tenant_id = p_company and m.auth_user_id = (select auth.uid())
    and not exists (select 1 from public.crm_trials t where t.user_id = m.auth_user_id and t.expires_at <= now())
$$;

create or replace function public.crm_list_companies()
returns table(id uuid, nome text, cargo text)
language sql stable security definer set search_path = '' as $$
  select m.tenant_id, coalesce(w.data->'company'->>'nome', e.nome)::text, m.cargo
  from public.brave_membros m
  join public.empresas e on e.id = m.tenant_id
  left join public.crm_workspaces w on w.company_id = m.tenant_id
  where m.auth_user_id = (select auth.uid())
    and not exists (select 1 from public.crm_trials t where t.user_id = m.auth_user_id and t.expires_at <= now())
  order by 2
$$;

-- Situação da conta logada (o app usa para mostrar o tempo restante e desconectar no fim).
create or replace function public.crm_trial_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', public.crm_is_platform_admin(),
    'trial', t.user_id is not null,
    'expiresAt', t.expires_at,
    'expired', coalesce(t.expires_at <= now(), false))
  from (select 1) x left join public.crm_trials t on t.user_id = (select auth.uid())
$$;

-- Bloqueia ações sensíveis para contas de teste (injeta a checagem no início das funções existentes).
do $patch$
declare f record; def text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('crm_set_secret', 'crm_wa_request', 'crm_add_member', 'crm_create_company', 'crm_set_role', 'crm_remove_member') loop
    def := pg_get_functiondef(f.oid);
    if def like '%crm_is_trial()%' then continue; end if;
    def := regexp_replace(def, '\mbegin\M', 'begin
  if public.crm_is_trial() then raise exception ''Indisponível na conta de teste.'' using errcode = ''42501''; end if;', 'i');
    execute def;
  end loop;
end $patch$;

-- Cria a conta de teste + negócio isolado com os dados fictícios recebidos do app.
create or replace function public.crm_trial_create(p_company uuid, p_nome text, p_email text, p_senha text, p_minutos integer, p_data jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare novo uuid := gen_random_uuid(); mail text := lower(trim(p_email)); doc jsonb;
begin
  if not public.crm_is_platform_admin() then raise exception 'Somente o administrador da plataforma cria contas de teste.' using errcode = '42501'; end if;
  if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido.' using errcode = '22023'; end if;
  if length(coalesce(p_senha, '')) < 8 then raise exception 'A senha precisa de ao menos 8 caracteres.' using errcode = '22023'; end if;
  if coalesce(length(trim(p_nome)), 0) not between 2 and 80 then raise exception 'Informe um nome.' using errcode = '22023'; end if;
  if p_minutos not between 10 and 1440 then raise exception 'Duração entre 10 minutos e 24 horas.' using errcode = '22023'; end if;
  if exists (select 1 from auth.users where lower(email) = mail) then raise exception 'Já existe uma conta com este e-mail.' using errcode = '23505'; end if;
  if exists (select 1 from public.crm_workspaces where company_id = p_company) or exists (select 1 from public.empresas where id = p_company) then
    raise exception 'Identificador de negócio já usado.' using errcode = '23505';
  end if;
  if jsonb_typeof(p_data) <> 'object' or (p_data->'company'->>'id') is distinct from p_company::text then raise exception 'Dados fictícios inválidos.' using errcode = '22023'; end if;
  if (select count(*) from public.crm_trials where created_by = (select auth.uid()) and expires_at > now()) >= 30 then
    raise exception 'Limite de 30 contas de teste ativas ao mesmo tempo.' using errcode = '54000';
  end if;

  insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                         created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', novo, 'authenticated', 'authenticated', mail, extensions.crypt(p_senha, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nome', trim(p_nome), 'teste', true),
          now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities(id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), novo, novo::text, jsonb_build_object('sub', novo::text, 'email', mail, 'email_verified', true), 'email', now(), now(), now());

  insert into public.empresas(id, nome, slug, nicho) values (p_company, left(coalesce(p_data->'company'->>'nome', 'Negócio de teste'), 120), p_company::text, 'Teste');
  insert into public.brave_membros(tenant_id, auth_user_id, nome, whatsapp, cargo) values (p_company, novo, trim(p_nome), '', 'Dono');
  -- O app usa um marcador no lugar do id do dono (que só existe agora): troca pelo id real.
  doc := replace((p_data - 'audit')::text, '00000000-0000-4000-8000-000000000000', novo::text)::jsonb || jsonb_build_object('members', jsonb_build_array(jsonb_build_object('id', novo::text, 'companyId', p_company::text, 'nome', trim(p_nome), 'email', mail, 'cargo', 'Dono', 'corAvatar', '#D7F465')));
  insert into public.crm_workspaces(company_id, revision, data) values (p_company, 1, doc);
  insert into public.crm_trials(user_id, company_id, nome, email, expires_at, created_by) values (novo, p_company, trim(p_nome), mail, now() + make_interval(mins => p_minutos), (select auth.uid()));
  insert into public.crm_audit(company_id, actor_id, actor_name, action, details) values (p_company, (select auth.uid()), 'Administrador', 'Conta de teste criada', trim(p_nome) || ' · ' || p_minutos || ' min');
  return novo;
end $$;

create or replace function public.crm_trial_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.crm_is_platform_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('userId', t.user_id, 'nome', t.nome, 'email', t.email, 'expiresAt', t.expires_at, 'createdAt', t.created_at,
           'ativo', t.expires_at > now(), 'ultimoAcesso', u.last_sign_in_at) order by t.created_at desc)
    from public.crm_trials t left join auth.users u on u.id = t.user_id), '[]'::jsonb);
end $$;

-- Encerra agora, prorroga ou exclui (só contas de teste — nunca toca em contas reais).
create or replace function public.crm_trial_manage(p_user uuid, p_acao text, p_minutos integer default 60)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.crm_trials%rowtype;
begin
  if not public.crm_is_platform_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select * into t from public.crm_trials where user_id = p_user;
  if not found then raise exception 'Conta de teste não encontrada.' using errcode = 'P0002'; end if;
  if p_acao = 'encerrar' then
    update public.crm_trials set expires_at = now() where user_id = p_user;
    delete from auth.sessions where user_id = p_user;
  elsif p_acao = 'prorrogar' then
    if p_minutos not between 10 and 1440 then raise exception 'Duração entre 10 minutos e 24 horas.' using errcode = '22023'; end if;
    update public.crm_trials set expires_at = greatest(expires_at, now()) + make_interval(mins => p_minutos) where user_id = p_user;
  elsif p_acao = 'excluir' then
    delete from public.crm_workspaces where company_id = t.company_id;
    delete from public.brave_membros where tenant_id = t.company_id;
    delete from auth.users where id = p_user; -- remove também o registro em crm_trials (cascade)
  else
    raise exception 'Ação inválida.' using errcode = '22023';
  end if;
end $$;

revoke all on function public.crm_trial_create(uuid, text, text, text, integer, jsonb), public.crm_trial_list(), public.crm_trial_manage(uuid, text, integer), public.crm_trial_status(), public.crm_is_platform_admin(), public.crm_is_trial() from public, anon;
grant execute on function public.crm_trial_create(uuid, text, text, text, integer, jsonb), public.crm_trial_list(), public.crm_trial_manage(uuid, text, integer), public.crm_trial_status(), public.crm_is_platform_admin(), public.crm_is_trial() to authenticated;
