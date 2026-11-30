-- Reativação histórica autorizada expressamente pelo usuário em 28/11/2026.
begin;
do $upgrade$
declare f record; statement text;
begin
  for f in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname in('crm_server_ai_claim','crm_server_ai_finish') loop
    statement:=pg_get_functiondef(f.oid);
    statement:=regexp_replace(statement,
      $rx$where\s+x->>'conversationId'\s*=\s*p_conversation\s+order\s+by$rx$,
      $replacement$where x->>'conversationId'=p_conversation and x->>'autor'<>'sistema' order by$replacement$,'g');
    if f.proname='crm_server_ai_claim' and statement not like '%90 seconds%' then
      statement:=regexp_replace(statement,$rx$crm_ai_claims.message_id\s*<>\s*excluded.message_id$rx$,
        $replacement$(crm_ai_claims.message_id<>excluded.message_id or crm_ai_claims.created_at<now()-interval '90 seconds')$replacement$,'g');
    end if;
    execute statement;
  end loop;
end $upgrade$;
update public.crm_workspaces set data=jsonb_set(data,'{conversations}',(
  select jsonb_agg(case when c->>'status'='aguardando' and coalesce((
    select m->>'texto' from jsonb_array_elements(data->'messages') with ordinality msgs(m,n)
    where m->>'conversationId'=c->>'id' order by n desc limit 1),'') like 'A IA não conseguiu responder%'
    then c||'{"iaAutomatica":true,"status":"ia"}'::jsonb else c end)
  from jsonb_array_elements(data->'conversations') c)),revision=revision+1,updated_at=now()
where company_id='122caabb-debb-4343-a3be-f5e648b3eed1';
insert into public.crm_audit(company_id,entry_id,actor_name,action,details)
select company_id,'chat-recovery-approved-20261128','Atualização autorizada','Falha técnica reativada',
  'Reativação de conversa antiga pausada por falha técnica, autorizada expressamente pelo usuário.'
from public.crm_workspaces where company_id='122caabb-debb-4343-a3be-f5e648b3eed1'
on conflict(company_id,entry_id) do nothing;
commit;
