-- Publicações nas redes: empresas com post agendado vencido ou com status do WhatsApp pendente.
-- Só aditivo: função nova, sem alterar dados.
create or replace function public.crm_server_social_pendentes(p_token text)
returns uuid[] language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  return coalesce((
    select array_agg(distinct w.company_id)
      from public.crm_workspaces w, jsonb_array_elements(coalesce(w.data->'postagens', '[]'::jsonb)) p
     where (p->>'status' = 'agendado' and (p->>'agendadoPara') is not null and (p->>'agendadoPara')::timestamptz <= now())
        or (p->>'status' = 'publicando' and p->'destinos' @> '[{"rede":"whatsapp"}]'::jsonb)
  ), '{}'::uuid[]);
end $$;
revoke all on function public.crm_server_social_pendentes(text) from public;
grant execute on function public.crm_server_social_pendentes(text) to anon, authenticated;
