begin;
insert into storage.buckets(id,name,public,file_size_limit) values('crm-chat-media','crm-chat-media',false,52428800) on conflict(id) do nothing;

create function public.crm_media_access(p_company uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform public.crm_server_workspace(current_setting('request.headers',true)::jsonb->>'x-crm-server-token',p_company);
  return true;
exception when insufficient_privilege then return false;
end $$;
revoke all on function public.crm_media_access(uuid) from public;
grant execute on function public.crm_media_access(uuid) to anon,authenticated;
create policy crm_chat_read on storage.objects for select to authenticated using(bucket_id='crm-chat-media' and public.crm_role(((storage.foldername(name))[1])::uuid) is not null);
create policy crm_chat_upload on storage.objects for insert to authenticated with check(bucket_id='crm-chat-media' and coalesce(public.crm_role(((storage.foldername(name))[1])::uuid),'Somente leitura')<>'Somente leitura');
create policy crm_chat_worker on storage.objects for all to anon using(bucket_id='crm-chat-media' and public.crm_media_access(((storage.foldername(name))[1])::uuid)) with check(bucket_id='crm-chat-media' and public.crm_media_access(((storage.foldername(name))[1])::uuid));

create function public.crm_chat_phone(p_value text) returns text language sql immutable set search_path='' as $$
  select case when length(v)=13 and left(v,2)='55' and substring(v,5,1)='9' then left(v,4)||substring(v,6) else v end
  from (select case when length(n) in(10,11) then '55'||n else n end v from (select regexp_replace(coalesce(p_value,''),'[^0-9]','','g') n) a) b
$$;

create function public.crm_server_chat_receive(p_token text,p_company uuid,p_canal text,p_ident text,p_nome text,p_texto text,p_external text,p_autor text,p_media jsonb default null,p_avatar text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d jsonb; previous jsonb; c jsonb; result jsonb; patch jsonb:='{}'; matches jsonb; idx integer; m_idx integer;
begin
  perform public.crm_server_workspace(p_token,p_company);
  select data into d from public.crm_workspaces where company_id=p_company for update;
  select x into previous from jsonb_array_elements(d->'conversations') x where x->>'canal'=p_canal and x->>'identificador'=p_ident limit 1;
  if p_autor='cliente' and (previous is null or previous->>'status'='encerrada') then patch:='{"iaAutomatica":true,"status":"ia"}'; end if;
  if p_autor='humano' then patch:='{"iaAutomatica":false,"status":"humano"}'; end if;
  result:=public.crm_server_ingest(p_token,p_company,p_canal,p_ident,p_nome,p_texto,p_external,p_autor,patch);
  select data into d from public.crm_workspaces where company_id=p_company;
  select (n-1)::integer,x into idx,c from jsonb_array_elements(d->'conversations') with ordinality a(x,n) where x->>'id'=result->>'conversationId' limit 1;
  if c is null then return result; end if;
  if nullif(c->>'clientId','') is null then
    select jsonb_agg(x) into matches from jsonb_array_elements(d->'clients') x where
      (p_canal='whatsapp' and p_ident not like 'lid:%' and nullif(x->>'whatsapp','') is not null and public.crm_chat_phone(x->>'whatsapp')=public.crm_chat_phone(p_ident))
      or exists(select 1 from jsonb_array_elements(coalesce(x->'identidades','[]')) i where i->>'canal'=p_canal and i->>'identificador'=p_ident);
    if jsonb_array_length(matches)=1 then c:=c||jsonb_build_object('clientId',matches->0->>'id'); end if;
  end if;
  if p_avatar is not null and p_avatar like p_company::text||'/_avatars/%' then c:=c||jsonb_build_object('fotoPath',p_avatar); end if;
  d:=jsonb_set(d,array['conversations',idx::text],c);
  if p_media is not null and p_media->>'caminho' like p_company::text||'/%' then
    select (n-1)::integer into m_idx from jsonb_array_elements(d->'messages') with ordinality a(x,n) where x->>'id'=result->>'messageId' limit 1;
    if m_idx is not null then d:=jsonb_set(d,array['messages',m_idx::text,'anexo'],p_media); end if;
  end if;
  update public.crm_workspaces set data=d,revision=revision+1,updated_at=now() where company_id=p_company;
  return result||jsonb_build_object('iaAtiva',coalesce((c->>'iaAutomatica')::boolean,false));
end $$;

create function public.crm_server_chat_photo(p_token text,p_company uuid,p_ident text,p_path text) returns void language plpgsql security definer set search_path='' as $$
declare d jsonb; idx integer;
begin
  perform public.crm_server_workspace(p_token,p_company);
  if p_path not like p_company::text||'/_avatars/%' then raise exception 'Foto inválida.'; end if;
  select data into d from public.crm_workspaces where company_id=p_company for update;
  select (n-1)::integer into idx from jsonb_array_elements(d->'conversations') with ordinality a(x,n) where x->>'canal'='whatsapp' and x->>'identificador'=p_ident limit 1;
  if idx is null then return; end if;
  d:=jsonb_set(d,array['conversations',idx::text,'fotoPath'],to_jsonb(p_path));
  update public.crm_workspaces set data=d,revision=revision+1,updated_at=now() where company_id=p_company;
end $$;
revoke all on function public.crm_server_chat_photo(text,uuid,text,text) from public;
grant execute on function public.crm_server_chat_photo(text,uuid,text,text) to anon,authenticated;

create table public.crm_chat_outbox(
  id uuid primary key,
  company_id uuid not null references public.empresas(id) on delete cascade,
  conversation_id text not null,
  para text not null,
  texto text not null default '',
  anexo jsonb not null,
  state text not null default 'pendente',
  attempts integer not null default 0,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.crm_chat_outbox enable row level security;
revoke all on public.crm_chat_outbox from public,anon,authenticated;
create index crm_chat_outbox_pending on public.crm_chat_outbox(company_id,created_at) where state in('pendente','enviando');

create function public.crm_server_chat_send(p_token text,p_company uuid,p_conversation text,p_request uuid,p_texto text,p_media jsonb,p_user uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare d jsonb; c jsonb; r jsonb; idx integer;
begin
  perform public.crm_server_workspace(p_token,p_company);
  if not exists(select 1 from public.brave_membros where tenant_id=p_company and auth_user_id=p_user and cargo<>'Somente leitura') then raise insufficient_privilege; end if;
  if p_media->>'caminho' not like p_company::text||'/'||p_conversation||'/%' then raise exception 'Anexo inválido.'; end if;
  select data into d from public.crm_workspaces where company_id=p_company for update;
  select x into c from jsonb_array_elements(d->'conversations') x where x->>'id'=p_conversation;
  if c is null or c->>'canal'<>'whatsapp' then raise exception 'Conversa indisponível.'; end if;
  insert into public.crm_chat_outbox(id,company_id,conversation_id,para,texto,anexo) values(p_request,p_company,p_conversation,c->>'identificador',p_texto,p_media) on conflict(id) do nothing;
  if not found then return true; end if;
  r:=public.crm_server_ingest(p_token,p_company,'whatsapp',c->>'identificador','',p_texto,'upload:'||p_request::text,'humano',jsonb_build_object('iaAutomatica',false,'status','humano','responsavelId',p_user::text,'naoLidas',0));
  select data into d from public.crm_workspaces where company_id=p_company;
  select (n-1)::integer into idx from jsonb_array_elements(d->'messages') with ordinality a(x,n) where x->>'id'=r->>'messageId';
  d:=jsonb_set(d,array['messages',idx::text,'anexo'],p_media||'{"estado":"pendente"}'::jsonb);
  update public.crm_workspaces set data=d,revision=revision+1,updated_at=now() where company_id=p_company;
  return true;
end $$;

create function public.crm_server_chat_take(p_token text,p_company uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform public.crm_server_workspace(p_token,p_company);
  with pending as(select id from public.crm_chat_outbox where company_id=p_company and (state='pendente' or(state='enviando' and updated_at<now()-interval '2 minutes')) and attempts<3 order by created_at limit 5 for update skip locked), taken as(update public.crm_chat_outbox q set state='enviando',attempts=attempts+1,updated_at=now() from pending p where q.id=p.id returning q.*) select coalesce(jsonb_agg(to_jsonb(taken)),'[]') into result from taken;
  return result;
end $$;

create function public.crm_server_chat_done(p_token text,p_company uuid,p_id uuid,p_ok boolean,p_external text,p_error text) returns void language plpgsql security definer set search_path='' as $$
declare d jsonb; idx integer; q public.crm_chat_outbox%rowtype;
begin
  perform public.crm_server_workspace(p_token,p_company);
  select data into d from public.crm_workspaces where company_id=p_company for update;
  select * into q from public.crm_chat_outbox where id=p_id and company_id=p_company for update;
  if not found or q.state='enviado' then return; end if;
  update public.crm_chat_outbox set state=case when p_ok then 'enviado' when attempts<3 then 'pendente' else 'erro' end,updated_at=now() where id=p_id;
  select (n-1)::integer into idx from jsonb_array_elements(d->'messages') with ordinality a(x,n) where x->>'externalId'='upload:'||p_id::text;
  if idx is not null then
    d:=jsonb_set(d,array['messages',idx::text,'anexo','estado'],to_jsonb(case when p_ok then 'enviado' when q.attempts<3 then 'pendente' else 'erro' end::text));
    if p_ok and p_external is not null then d:=jsonb_set(d,array['messages',idx::text,'externalId'],to_jsonb(p_external)); end if;
    update public.crm_workspaces set data=d,revision=revision+1,updated_at=now() where company_id=p_company;
  end if;
end $$;

revoke all on function public.crm_server_chat_receive(text,uuid,text,text,text,text,text,text,jsonb,text), public.crm_server_chat_send(text,uuid,text,uuid,text,jsonb,uuid),public.crm_server_chat_take(text,uuid),public.crm_server_chat_done(text,uuid,uuid,boolean,text,text) from public;
grant execute on function public.crm_server_chat_receive(text,uuid,text,text,text,text,text,text,jsonb,text), public.crm_server_chat_send(text,uuid,text,uuid,text,jsonb,uuid),public.crm_server_chat_take(text,uuid),public.crm_server_chat_done(text,uuid,uuid,boolean,text,text) to anon,authenticated;

update public.crm_workspaces w set data=jsonb_set(jsonb_set(data,'{channels}',(select jsonb_agg(c||jsonb_build_object('iaAutomatica',c->>'canal'<>'tiktok')) from jsonb_array_elements(data->'channels') c)),'{aiModel}',to_jsonb(case when coalesce(data->>'aiModel','') like 'gemini:%' then data->>'aiModel' else 'nvidia/nemotron-3.5-lightning-30b-a3b' end::text)),revision=revision+1,updated_at=now();
update public.crm_workspaces set data=jsonb_set(data,'{conversations}',(select coalesce(jsonb_agg(case when c->>'status' in('aberta','ia') then c||'{"iaAutomatica":true,"status":"ia"}'::jsonb else c end),'[]') from jsonb_array_elements(data->'conversations') c)),revision=revision+1,updated_at=now();
commit;
