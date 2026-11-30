-- Agendamento online: encontra a empresa pelo endereço do link (/agendar/<slug>), só se o recurso estiver ligado.
-- Só aditivo: função nova, sem alterar dados.
create or replace function public.crm_server_company_by_slug(p_token text, p_slug text)
returns uuid language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  if p_slug !~ '^[a-z0-9-]{3,40}$' then return null; end if;
  return (select w.company_id from public.crm_workspaces w
          where lower(w.data->'recursos'->'agendamentoOnline'->>'slug') = p_slug
            and (w.data->'recursos'->'agendamentoOnline'->>'ativo')::boolean is true
          order by w.updated_at desc limit 1);
end $$;
revoke all on function public.crm_server_company_by_slug(text, text) from public;
grant execute on function public.crm_server_company_by_slug(text, text) to anon, authenticated;

-- Endereço único entre empresas: confere se um slug já está em uso por outra empresa (tela de configurações).
create or replace function public.crm_slug_disponivel(p_company uuid, p_slug text)
returns boolean language plpgsql stable security definer set search_path to '' as $$
begin
  if public.crm_role(p_company) is null then raise exception 'Acesso indisponível.' using errcode = '42501'; end if;
  return not exists (select 1 from public.crm_workspaces w where w.company_id <> p_company and lower(w.data->'recursos'->'agendamentoOnline'->>'slug') = lower(p_slug));
end $$;
revoke all on function public.crm_slug_disponivel(uuid, text) from public;
grant execute on function public.crm_slug_disponivel(uuid, text) to authenticated;
