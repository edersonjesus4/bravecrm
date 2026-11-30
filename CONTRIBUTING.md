# Como contribuir com o Brave CRM

Obrigado pelo interesse! Toda ajuda conta: relatar um problema, melhorar um texto, escrever testes ou criar uma integração nova.

## Primeiros passos

1. Faça um **fork** do repositório e clone o seu fork.
2. `npm install` e `npm run dev` — o app abre em **modo demonstração** (sem chaves) em http://localhost:3100.
3. Entre com `ana@aurora.example` / `demo1234`.
4. Crie uma branch a partir da `main`: `git checkout -b feat/nome-curto` ou `fix/nome-curto`.

## Antes de abrir o Pull Request

```bash
npm run typecheck
npm test
npm run build
```

- Mantenha o PR **focado em um assunto**. PRs pequenos são revisados mais rápido.
- Descreva **o que mudou e por quê**, com prints quando mexer na interface.
- Toda mudança visível ao usuário ganha uma entrada no topo de `src/lib/novidades.ts` (tela de Novidades).
- Se a mudança for um diferencial importante, considere um slide em `SLIDES` de `src/app/entrar/page.tsx`.

## Padrões do projeto

- **Idioma:** interface e mensagens em **português do Brasil**, linguagem simples (o público não é técnico). Código pode ter nomes em português, seguindo o que já existe.
- **Sem emojis na interface:** use ícones de traço do [lucide-react](https://lucide.dev) nas cores da marca (lima `#D7F465`, tinta `#201D26`, íris).
- **Regras de negócio** puras ficam em `src/lib/*.ts` e devem ter testes em `tests/`.
- **Segredos:** nunca no navegador nem no repositório. Use `src/lib/server/*` e as funções `crm_set_secret` (cifradas). Não commite `.env.local`.
- **Banco:** mudanças de esquema vão como nova migração em `supabase/migrations/` (nunca edite uma migração antiga). Funções que mexem em dados conferem membro e cargo.
- **APIs oficiais** sempre que existirem (Meta Graph, Google, WhatsApp Cloud API).
- **Acessibilidade:** botões com `aria-label`, contraste nos temas claro e escuro, navegação por teclado.

## Mensagens de commit

Use o formato [Conventional Commits](https://www.conventionalcommits.org/pt-br/):

```
feat(agenda): permite editar o valor do agendamento
fix(funil): corrige contagem de perdidos
docs: melhora o passo a passo do Supabase
```

## Relatando problemas

Abra uma [issue](../../issues/new/choose) com: o que você fez, o que esperava, o que aconteceu, prints e navegador/sistema. **Nunca** cole dados reais de clientes, tokens ou senhas.

## Segurança

Encontrou uma vulnerabilidade? Siga o [SECURITY.md](SECURITY.md) e não abra issue pública.

## Licença das contribuições

Ao enviar um Pull Request, você concorda que sua contribuição será licenciada sob a [AGPL-3.0](LICENSE), a mesma licença do projeto.
