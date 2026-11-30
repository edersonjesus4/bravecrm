-- Automações do servidor: análise das conversas pela IA (temperatura, interesse, pedido de horário),
-- campanhas da Carteira e resumo diário. Todas exigem o token do servidor (crm_server_ok).

-- Gravação da empresa pelo servidor, com a mesma checagem de revisão do crm_save.
create or replace function public.crm_server_save(p_token text, p_company uuid, p_revision bigint, p_data jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare atual public.crm_workspaces%rowtype; chave text; nova bigint;
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  select * into atual from public.crm_workspaces where company_id = p_company for update;
  if not found then raise exception 'Empresa não encontrada.' using errcode = 'P0002'; end if;
  if atual.revision <> p_revision then raise exception 'Os dados foram atualizados em outra sessão.' using errcode = 'PT409'; end if;
  if jsonb_typeof(p_data) <> 'object' or (p_data->'company'->>'id') is distinct from p_company::text then
    raise exception 'Dados da empresa inválidos.' using errcode = '22023';
  end if;
  foreach chave in array array['clients','opportunities','appointments','followUps','records','conversations','messages','knowledge','templates','timeline','services','stages','channels','availability'] loop
    if jsonb_typeof(p_data->chave) is distinct from 'array' then raise exception 'Coleção inválida: %', chave using errcode = '22023'; end if;
  end loop;
  -- O servidor nunca apaga fichas nem altera equipe/configurações sensíveis.
  if jsonb_array_length(p_data->'clients') < jsonb_array_length(atual.data->'clients') then
    raise exception 'O servidor não pode excluir fichas.' using errcode = '42501';
  end if;
  foreach chave in array array['company','members','channels','aiModel'] loop
    if (p_data->chave) is distinct from (atual.data->chave) then
      raise exception 'O servidor não altera %.', chave using errcode = '42501';
    end if;
  end loop;
  update public.crm_workspaces set data = (p_data - 'audit'), revision = revision + 1, updated_at = now()
   where company_id = p_company returning revision into nova;
  return nova;
end $$;

-- Arquivo de campanha na fila de envio do WhatsApp por QR (o worker baixa e envia).
create or replace function public.crm_server_campaign_media(p_token text, p_company uuid, p_id uuid, p_para text, p_texto text, p_media jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  if coalesce(p_media->>'caminho', '') not like p_company::text || '/campanhas/%' or p_media->>'caminho' like '%..%' then
    raise exception 'Anexo inválido.' using errcode = '22023';
  end if;
  insert into public.crm_chat_outbox(id, company_id, conversation_id, para, texto, anexo)
  values (p_id, p_company, 'campanha', p_para, left(coalesce(p_texto, ''), 4000), p_media)
  on conflict (id) do nothing;
  return found;
end $$;

revoke all on function public.crm_server_save(text, uuid, bigint, jsonb) from public;
revoke all on function public.crm_server_campaign_media(text, uuid, uuid, text, text, jsonb) from public;
grant execute on function public.crm_server_save(text, uuid, bigint, jsonb) to anon, authenticated;
grant execute on function public.crm_server_campaign_media(text, uuid, uuid, text, text, jsonb) to anon, authenticated;
