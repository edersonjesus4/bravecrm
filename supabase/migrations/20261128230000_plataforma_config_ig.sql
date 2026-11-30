-- Apps novos da Meta usam o "login unificado" do Instagram (janela da Meta com configuração própria).
-- Guarda também o ID dessa configuração na configuração da plataforma.
create or replace function public.crm_platform_set(p_name text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.crm_is_platform_admin() then raise exception 'Acesso restrito ao administrador da plataforma.' using errcode = '42501'; end if;
  if p_name not in ('meta_app_id','meta_app_secret','meta_config_wa','meta_config_pages','meta_config_ig','ig_app_id','ig_app_secret') then raise exception 'Configuração inválida.' using errcode = '22023'; end if;
  if p_value is null then delete from public.crm_platform_settings where name = p_name;
  else insert into public.crm_platform_settings(name, value) values (p_name, p_value) on conflict (name) do update set value = excluded.value, updated_at = now();
  end if;
end $$;
