-- Tela de login: qual mascote mostrar para um e-mail (só "f" ou "m"; e-mail desconhecido também devolve "m").
-- Só aditivo: função nova, sem alterar dados.
create or replace function public.crm_server_mascote_por_email(p_token text, p_email text)
returns text language plpgsql stable security definer set search_path to '' as $$
declare uid uuid; r text;
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return 'm'; end if;
  select u.id into uid from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
  if uid is null then return 'm'; end if;
  select w.data->'preferencias'->(uid::text)->>'mascote' into r
    from public.crm_workspaces w
   where w.data->'preferencias'->(uid::text)->>'mascote' is not null
   order by w.updated_at desc limit 1;
  return case when r = 'f' then 'f' else 'm' end;
end $$;
revoke all on function public.crm_server_mascote_por_email(text, text) from public;
grant execute on function public.crm_server_mascote_por_email(text, text) to anon, authenticated;
