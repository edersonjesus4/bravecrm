-- Chamadas do WhatsApp (QR Code): o conector registra quem está ligando para a tela do Brave CRM avisar na hora.
-- Só aditivo: tabela nova, sem alterar dados existentes. Acesso apenas por funções (RLS ligada, sem políticas).

create table if not exists public.crm_wa_calls (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.empresas(id) on delete cascade,
  call_id text not null,
  de text not null,                 -- telefone (dígitos) ou "lid:<id>"
  nome text,
  video boolean not null default false,
  status text not null default 'tocando' check (status in ('tocando', 'recusar', 'recusada', 'encerrada', 'perdida', 'atendida')),
  vista boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (company_id, call_id)
);
create index if not exists crm_wa_calls_company_idx on public.crm_wa_calls (company_id, criado_em desc);
alter table public.crm_wa_calls enable row level security;
revoke all on public.crm_wa_calls from anon, authenticated;

-- Conector: registra/atualiza uma chamada.
create or replace function public.crm_server_wa_call(p_token text, p_company uuid, p_call_id text, p_de text, p_nome text, p_video boolean, p_status text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  if p_status not in ('tocando', 'recusada', 'encerrada', 'perdida', 'atendida') then raise exception 'Status inválido.'; end if;
  insert into public.crm_wa_calls (company_id, call_id, de, nome, video, status)
  values (p_company, left(p_call_id, 120), left(p_de, 80), left(p_nome, 120), coalesce(p_video, false), p_status)
  on conflict (company_id, call_id) do update set
    status = case when public.crm_wa_calls.status in ('recusada', 'atendida') then public.crm_wa_calls.status else excluded.status end,
    nome = coalesce(excluded.nome, public.crm_wa_calls.nome),
    atualizado_em = now();
  -- limpeza: guarda só os últimos 30 dias
  delete from public.crm_wa_calls where company_id = p_company and criado_em < now() - interval '30 days';
end $$;

-- Conector: chamadas que alguém mandou recusar pela tela.
create or replace function public.crm_server_wa_calls_recusar(p_token text)
returns table (company_id uuid, call_id text, de text) language plpgsql security definer set search_path to '' as $$
#variable_conflict use_column
begin
  if not public.crm_server_ok(p_token) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  return query
    update public.crm_wa_calls c set status = 'recusada', atualizado_em = now()
    where c.status = 'recusar' and c.criado_em > now() - interval '3 minutes'
    returning c.company_id, c.call_id, c.de;
end $$;

-- Tela: chamadas recentes da empresa (membros).
create or replace function public.crm_wa_calls_recentes(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if public.crm_role(p_company) is null then raise exception 'Acesso indisponível.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('callId', c.call_id, 'de', c.de, 'nome', c.nome, 'video', c.video, 'status', c.status, 'vista', c.vista, 'criadoEm', c.criado_em) order by c.criado_em desc)
    from (select * from public.crm_wa_calls where company_id = p_company and criado_em > now() - interval '7 days' order by criado_em desc limit 30) c
  ), '[]'::jsonb);
end $$;

-- Tela: recusar a chamada ou marcar como vista.
create or replace function public.crm_wa_call_acao(p_company uuid, p_call_id text, p_acao text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if public.crm_role(p_company) is null then raise exception 'Acesso indisponível.' using errcode = '42501'; end if;
  if p_acao = 'recusar' then
    update public.crm_wa_calls set status = 'recusar', vista = true, atualizado_em = now() where company_id = p_company and call_id = p_call_id and status = 'tocando';
  elsif p_acao = 'vista' then
    update public.crm_wa_calls set vista = true where company_id = p_company and call_id = p_call_id;
  else
    raise exception 'Ação inválida.';
  end if;
end $$;

revoke all on function public.crm_server_wa_call(text, uuid, text, text, text, boolean, text) from public;
revoke all on function public.crm_server_wa_calls_recusar(text) from public;
revoke all on function public.crm_wa_calls_recentes(uuid) from public;
revoke all on function public.crm_wa_call_acao(uuid, text, text) from public;
grant execute on function public.crm_server_wa_call(text, uuid, text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.crm_server_wa_calls_recusar(text) to anon, authenticated;
grant execute on function public.crm_wa_calls_recentes(uuid) to authenticated;
grant execute on function public.crm_wa_call_acao(uuid, text, text) to authenticated;
