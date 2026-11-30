begin;

insert into storage.buckets (id, name, public, file_size_limit)
values ('crm-knowledge', 'crm-knowledge', false, 20971520)
on conflict (id) do nothing;

create policy crm_knowledge_read on storage.objects for select to authenticated
using (bucket_id = 'crm-knowledge' and public.crm_role(((storage.foldername(name))[1])::uuid) is not null);
create policy crm_knowledge_write on storage.objects for insert to authenticated
with check (bucket_id = 'crm-knowledge' and public.crm_role(((storage.foldername(name))[1])::uuid) in ('Dono','Administrador','Gerente','Gestor','Supervisor','Diretor','CEO'));
create policy crm_knowledge_discard on storage.objects for delete to authenticated
using (bucket_id = 'crm-knowledge' and public.crm_role(((storage.foldername(name))[1])::uuid) in ('Dono','Administrador','Gerente','Gestor','Supervisor','Diretor','CEO'));

-- Uma solicitação por mensagem, validada com o mesmo segredo das integrações.
create table public.crm_ai_claims (
  company_id uuid references public.empresas(id) on delete cascade,
  conversation_id text not null,
  message_id text not null,
  created_at timestamptz not null default now(),
  primary key(company_id, conversation_id)
);
alter table public.crm_ai_claims enable row level security;
revoke all on public.crm_ai_claims from public, anon, authenticated;

create function public.crm_server_ai_claim(p_token text, p_company uuid, p_conversation text, p_message text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare d jsonb; c jsonb; m jsonb; claimed integer;
begin
  perform public.crm_server_workspace(p_token, p_company);
  select data into d from public.crm_workspaces where company_id = p_company for update;
  select x into c from jsonb_array_elements(d->'conversations') x where x->>'id'=p_conversation;
  select x into m from jsonb_array_elements(d->'messages') with ordinality a(x,n) where x->>'conversationId'=p_conversation order by n desc limit 1;
  if coalesce((c->>'iaAutomatica')::boolean,false) = false or m->>'id' is distinct from p_message or m->>'autor' <> 'cliente' then return false; end if;
  insert into public.crm_ai_claims(company_id,conversation_id,message_id)
  values(p_company,p_conversation,p_message)
  on conflict(company_id,conversation_id) do update set message_id=excluded.message_id,created_at=now()
  where crm_ai_claims.message_id <> excluded.message_id;
  get diagnostics claimed = row_count;
  return claimed = 1;
end $$;

-- Fila e histórico são gravados juntos e somente se o cliente continua aguardando esta resposta.
create function public.crm_server_ai_finish(p_token text,p_company uuid,p_conversation text,p_message text,p_texto text,p_transferir boolean,p_motivo text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare d jsonb; c jsonb; m jsonb;
begin
  perform public.crm_server_workspace(p_token,p_company);
  select data into d from public.crm_workspaces where company_id=p_company for update;
  select x into c from jsonb_array_elements(d->'conversations') x where x->>'id'=p_conversation;
  select x into m from jsonb_array_elements(d->'messages') with ordinality a(x,n) where x->>'conversationId'=p_conversation order by n desc limit 1;
  if coalesce((c->>'iaAutomatica')::boolean,false) = false or m->>'id' is distinct from p_message or m->>'autor' <> 'cliente' then return false; end if;
  if not exists(select 1 from public.crm_ai_claims where company_id=p_company and conversation_id=p_conversation and message_id=p_message) then return false; end if;
  perform public.crm_server_wa_enqueue(p_token,p_company,c->>'identificador',p_texto);
  perform public.crm_server_ingest(p_token,p_company,'whatsapp',c->>'identificador','',p_texto,'ai:'||p_message,'ia',case when p_transferir then '{"iaAutomatica":false,"status":"aguardando"}'::jsonb else '{}'::jsonb end);
  if p_transferir then
    perform public.crm_server_ingest(p_token,p_company,'whatsapp',c->>'identificador','','Encaminhado à equipe: '||coalesce(p_motivo,'Informação exige confirmação.'),null,'sistema','{}'::jsonb);
  end if;
  return true;
end $$;
revoke all on function public.crm_server_ai_claim(text,uuid,text,text), public.crm_server_ai_finish(text,uuid,text,text,text,boolean,text) from public;
grant execute on function public.crm_server_ai_claim(text,uuid,text,text), public.crm_server_ai_finish(text,uuid,text,text,text,boolean,text) to anon, authenticated;

update public.crm_workspaces set data=jsonb_set(data,'{aiBehavior,esperaAgruparSeg}','3'::jsonb), revision=revision+1, updated_at=now()
where coalesce((data->'aiBehavior'->>'esperaAgruparSeg')::numeric,15)>5;

update public.crm_workspaces set data=jsonb_set(data,'{aiModel}',to_jsonb('nvidia/nemotron-3.5-lightning-30b-a3b'::text)),revision=revision+1,updated_at=now()
where data->>'aiModel'='mistralai/mistral-large-4-1t-a52b';
insert into public.crm_audit(company_id,entry_id,actor_name,action,details)
select company_id,'agent-update-20261128','Atualização autorizada','Agente e conhecimento atualizados','Modelo NVIDIA Lightning validado com conversas fictícias; agrupamento de mensagens em 3 segundos; anexos privados por empresa.'
from public.crm_workspaces on conflict(company_id,entry_id) do nothing;

commit;
