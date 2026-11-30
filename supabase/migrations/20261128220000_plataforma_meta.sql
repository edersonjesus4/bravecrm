-- Configuração única da plataforma com a Meta (feita pelo administrador, vale para todas as empresas).
-- Assim cada cliente só clica em "Entrar com Instagram/Facebook" e autoriza. Chaves secretas chegam já cifradas pelo servidor.
create table if not exists public.crm_platform_settings (
  name text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.crm_platform_settings enable row level security;
revoke all on public.crm_platform_settings from anon, authenticated;

create or replace function public.crm_platform_set(p_name text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.crm_is_platform_admin() then raise exception 'Acesso restrito ao administrador da plataforma.' using errcode = '42501'; end if;
  if p_name not in ('meta_app_id','meta_app_secret','meta_config_wa','meta_config_pages','ig_app_id','ig_app_secret') then raise exception 'Configuração inválida.' using errcode = '22023'; end if;
  if p_value is null then delete from public.crm_platform_settings where name = p_name;
  else insert into public.crm_platform_settings(name, value) values (p_name, p_value) on conflict (name) do update set value = excluded.value, updated_at = now();
  end if;
end $$;

-- Para a tela do administrador: o que já está preenchido (IDs aparecem; chaves secretas só como "salva").
create or replace function public.crm_platform_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.crm_is_platform_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return coalesce((select jsonb_object_agg(name, case when name like '%secret' then to_jsonb('salva'::text) else value end) from public.crm_platform_settings), '{}'::jsonb);
end $$;

-- Para o servidor (token do servidor): valores completos (as chaves continuam cifradas; o servidor decifra).
create or replace function public.crm_server_platform(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  return coalesce((select jsonb_object_agg(name, value) from public.crm_platform_settings), '{}'::jsonb);
end $$;

revoke all on function public.crm_platform_set(text, jsonb), public.crm_platform_status(), public.crm_server_platform(text) from public;
grant execute on function public.crm_platform_set(text, jsonb), public.crm_platform_status() to authenticated;
grant execute on function public.crm_server_platform(text) to anon, authenticated;
