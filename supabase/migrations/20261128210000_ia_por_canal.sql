-- A caixa "IA atende automaticamente as conversas novas deste canal" passa a valer de verdade:
-- conversa nova (ou reaberta) só começa com a IA ligada se o canal estiver com a opção marcada.
-- Negócios novos já nascem com a opção marcada no WhatsApp, Instagram e Facebook (a IA assume o 1º contato).
do $m$
declare def text;
begin
  def := pg_get_functiondef('public.crm_server_chat_receive'::regproc);
  if def not like '%canalIa%' then
    def := replace(def,
      $a$if p_autor='cliente' and(previous is null or previous->>'status'='encerrada') then patch:='{"iaAutomatica":true,"status":"ia"}'; end if;$a$,
      $b$if p_autor='cliente' and(previous is null or previous->>'status'='encerrada') then /*canalIa*/ patch:=case when coalesce((select (x->>'iaAutomatica')::boolean from jsonb_array_elements(d->'channels') x where x->>'canal'=p_canal limit 1),true) then '{"iaAutomatica":true,"status":"ia"}'::jsonb else '{"iaAutomatica":false,"status":"aguardando"}'::jsonb end; end if;$b$);
    if def not like '%canalIa%' then raise exception 'Trecho de crm_server_chat_receive não encontrado.'; end if;
    execute def;
  end if;

  def := pg_get_functiondef('public.crm_create_company'::regproc);
  def := replace(def, $a$jsonb_build_object('canal', 'whatsapp', 'estado', 'desconectado', 'iaAutomatica', false)$a$, $a$jsonb_build_object('canal', 'whatsapp', 'estado', 'desconectado', 'iaAutomatica', true)$a$);
  def := replace(def, $a$jsonb_build_object('canal', 'instagram', 'estado', 'desconectado', 'iaAutomatica', false)$a$, $a$jsonb_build_object('canal', 'instagram', 'estado', 'desconectado', 'iaAutomatica', true)$a$);
  def := replace(def, $a$jsonb_build_object('canal', 'facebook', 'estado', 'desconectado', 'iaAutomatica', false)$a$, $a$jsonb_build_object('canal', 'facebook', 'estado', 'desconectado', 'iaAutomatica', true)$a$);
  execute def;
end $m$;
