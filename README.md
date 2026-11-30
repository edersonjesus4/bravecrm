<div align="center">

<img src="public/brand/assinatura-escura.svg" alt="Brave CRM" height="56" />

### CRM em português com IA para pequenos negócios de serviços

Leads, funil, agenda, carteira de clientes, cobrança e conversas do **WhatsApp, Instagram e Facebook** em um só lugar, com uma **IA que atende, agenda e faz follow-up**.

[![Licença: AGPL v3](https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-blue.svg)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black)
![React 19](https://img.shields.io/badge/React-19-61dafb)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e)
[![PRs bem-vindos](https://img.shields.io/badge/PRs-bem--vindos-d7f465.svg)](CONTRIBUTING.md)

[Funcionalidades](#funcionalidades) · [Rodar em 2 minutos](#rodar-em-2-minutos-modo-demonstração) · [Arquitetura](#arquitetura) · [Como contribuir](CONTRIBUTING.md) · [English](#english)

<img src="docs/images/painel.jpg" alt="Visão geral do Brave CRM" width="900" />

</div>

---

## Por que o Brave CRM?

Estúdios, clínicas, salões, agências e prestadores de serviço perdem clientes porque as conversas ficam espalhadas no celular, ninguém lembra de chamar de volta e a agenda vive no papel. O Brave CRM junta tudo e coloca uma IA para trabalhar junto com a equipe:

- a **IA responde no WhatsApp/Instagram/Messenger**, identifica se o lead está quente, morno ou frio e sugere o horário;
- o **funil e a agenda se atualizam sozinhos** (agendou → vai para "Agendados"; concluiu → agenda o retorno);
- a **cobrança** sai com Pix copia-e-cola, sinal para garantir horário e lembrete de vencimento;
- tudo **em português**, pensado para quem não é técnico, com tutorial guiado por mascotes.

## Funcionalidades

| Área | O que faz |
|---|---|
| **Funil comercial** | Kanban com arrastar e soltar, botões **Ganho** e **Perdido** (com motivo), valor por oportunidade, perdidos separados para campanhas de recuperação |
| **Agenda** | Mês, semana e lista; vários serviços por horário; conflito de horário e expediente; bloqueio de indisponibilidade; valor editável; confirmação automática para o cliente |
| **Carteira** | Clientes em ordem alfabética, dias sem atendimento, pesquisa instantânea, edição rápida, importação de planilha, campanhas de disparo em massa com filtros |
| **Conversas** | WhatsApp (QR Code ou API oficial), Instagram Direct e Messenger em uma caixa só; IA liga/desliga por conversa; transferência para a equipe; chamadas do WhatsApp |
| **IA** | Respostas com base nos dados da empresa e numa base de conhecimento aprovada; temperatura do lead; alertas de reclamação; boas-vindas automáticas a quem comenta ou manda a 1ª mensagem |
| **Follow-ups** | Retornos automáticos por serviço, lembretes de agendamento com confirmação, pesquisa NPS |
| **Cobrança** | A receber, recebidos, cobrança avulsa e recorrente, Pix (BR Code com CRC16), sinal, link de pagamento |
| **Publicações** | Agende e publique no Instagram (feed, reels, stories), Página do Facebook e status do WhatsApp |
| **Redes e avaliações** | Alcance, interações e posts do Instagram/Facebook; avaliações do Google com resposta pelo CRM |
| **Extras** | Agendamento online por link público, relatórios, resumo diário no WhatsApp, notificações, PWA instalável, versão leve para celulares antigos, multi-segmento (estética, saúde, beleza, educação, agências…) |

<table>
<tr>
<td><img src="docs/images/funil.jpg" alt="Funil comercial" /></td>
<td><img src="docs/images/agenda.jpg" alt="Agenda" /></td>
</tr>
<tr>
<td align="center"><b>Funil</b> com Ganho/Perdido</td>
<td align="center"><b>Agenda</b> com conflito e expediente</td>
</tr>
<tr>
<td><img src="docs/images/carteira.jpg" alt="Carteira de clientes" /></td>
<td><img src="docs/images/conversas.jpg" alt="Conversas" /></td>
</tr>
<tr>
<td align="center"><b>Carteira</b> com pesquisa instantânea</td>
<td align="center"><b>Conversas</b> com IA por conversa</td>
</tr>
<tr>
<td><img src="docs/images/cobranca.jpg" alt="Cobrança" /></td>
<td><img src="docs/images/login.jpg" alt="Login" /></td>
</tr>
<tr>
<td align="center"><b>Cobrança</b> com Pix</td>
<td align="center"><b>Login</b> com vitrine de recursos</td>
</tr>
</table>

> As telas acima usam apenas **dados fictícios** do modo demonstração.

## Rodar em 2 minutos (modo demonstração)

Sem nenhuma chave, o app abre em **modo demonstração**, com dados fictícios salvos no navegador.

```bash
git clone https://github.com/edersonjesus4/bravecrm.git
cd bravecrm
npm install
npm run dev
```

Abra **http://localhost:3100** e entre com uma conta de demonstração (senha `demo1234`):

| Perfil | E-mail |
|---|---|
| Dono | `ana@aurora.example` |
| Atendente | `bia@aurora.example` |
| Somente leitura | `leo@aurora.example` |

Para voltar aos dados iniciais: **Configurações → Auditoria e dados → Restaurar demonstração**.

## Rodar com banco de verdade (Supabase)

1. Crie um projeto no [Supabase](https://supabase.com) e aplique as migrações de `supabase/migrations/` em ordem (`supabase db push` ou cole no SQL Editor).
2. Copie `.env.example` para `.env.local` e preencha **pelo menos**:
   - `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `CRM_SERVER_TOKEN` (valor aleatório longo) e `ENCRYPTION_KEY` (32 bytes em base64)
3. Defina quem é o administrador da plataforma: na tabela `crm_platform_admins`, troque `admin@example.com` pelo seu e-mail.
4. O cadastro público vem **fechado** (`src/lib/cadastro.ts` → `CADASTRO_ABERTO`). O administrador cria as empresas; abra o cadastro se quiser.
5. `npm run dev`.

Integrações opcionais (cada uma só liga quando as variáveis existem):

| Integração | Variáveis | Observação |
|---|---|---|
| IA (NVIDIA ou Gemini) | `NVIDIA_API_KEY` / `GEMINI_API_KEY` | Cada empresa também pode salvar a própria chave pela interface |
| Meta (WhatsApp Cloud, Instagram, Messenger) | `META_*` | Requer um app na Meta com webhooks apontando para `/api/webhooks/<canal>` |
| WhatsApp por QR Code | pasta `worker/` | Worker Node (Baileys) que roda como serviço contínuo (ex.: Vercel Daemons/Docker) |
| Google (avaliações) | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Requer acesso aprovado à API do Perfil da Empresa |

## Arquitetura

```
src/
  app/(app)/*        telas autenticadas (painel, funil, agenda, carteira, chat, cobrança…)
  app/api/*          rotas de servidor (webhooks, IA, canais, social, cobrança, Google)
  app/leve/*         versão leve sem JavaScript pesado, para aparelhos antigos
  components/*       componentes de interface (cartão de contato, overlays, mascotes…)
  lib/domain.ts      regras de negócio puras e testadas
  lib/store.tsx      estado do cliente, permissões, auditoria e gravação com controle de revisão
  lib/server/*       código só de servidor: IA, Meta Graph, Google, criptografia, banco
supabase/migrations  esquema Postgres, RLS e funções security definer
worker/              conector do WhatsApp por QR Code (Baileys)
tests/               testes das regras com node:test
```

**Decisões principais**

- **Next.js 16 (App Router) + React 19 + TypeScript** — telas e rotas de servidor no mesmo projeto.
- **Supabase (Postgres + Auth + RLS)** — o isolamento por empresa fica no banco. Os dados de cada empresa ficam em `crm_workspaces` e só são lidos/gravados por funções que conferem membro, cargo e revisão.
- **Segredos nunca vão ao navegador** — tokens de canais e chaves de IA são cifrados (AES-GCM com `ENCRYPTION_KEY`) e lidos só no servidor.
- **APIs oficiais** — Meta Graph, Google Business Profile e WhatsApp Cloud API; o QR Code é opcional.

## Verificações

| Comando | O que confere |
|---|---|
| `npm run typecheck` | Tipos do TypeScript |
| `npm test` | Regras de negócio (agenda, conflitos, retornos, Pix, permissões, indicadores…) |
| `npm run build` | Build de produção |

## Roteiro (boas primeiras contribuições)

- [ ] Testes de ponta a ponta (Playwright) do fluxo principal
- [ ] Tradução da interface (i18n) para espanhol e inglês
- [ ] Integração com gateway de pagamento para baixa automática (Mercado Pago, Asaas, Stripe)
- [ ] Anamnese com fotos e assinatura digital
- [ ] Comissões e agenda por profissional
- [ ] Pacotes de sessões
- [ ] Etiquetas e transferência entre atendentes no chat
- [ ] Notificações push

Veja as [issues abertas](../../issues) e o guia [CONTRIBUTING.md](CONTRIBUTING.md).

## Contribuindo

Contribuições são muito bem-vindas, de correções de texto a novas integrações. Leia o [guia de contribuição](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md). Para falhas de segurança, siga a [política de segurança](SECURITY.md) e **não** abra issue pública.

## Licença

[GNU AGPL-3.0](LICENSE). Você pode usar, estudar, modificar e distribuir. Se oferecer uma versão modificada como serviço pela internet, precisa disponibilizar o código-fonte dessas modificações aos usuários.

A marca **Brave CRM**, o logotipo e os mascotes identificam o projeto original; ao publicar um derivado, use nome e identidade visual próprios.

---

## English

**Brave CRM** is an open-source, Portuguese-first CRM for small service businesses (studios, clinics, salons, agencies). It brings leads, a sales pipeline, scheduling, client base, billing (Pix) and WhatsApp/Instagram/Messenger conversations together, with an AI assistant that replies, books appointments and follows up.

- **Stack:** Next.js 16, React 19, TypeScript, Supabase (Postgres + RLS), official Meta Graph and Google APIs.
- **Try it:** `npm install && npm run dev`, open `http://localhost:3100` and sign in with `ana@aurora.example` / `demo1234` (demo mode, fake data, no keys needed).
- **Contribute:** see [CONTRIBUTING.md](CONTRIBUTING.md). Issues and PRs in English are welcome.
- **License:** AGPL-3.0.
