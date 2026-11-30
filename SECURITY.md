# Política de segurança

## Como relatar uma vulnerabilidade

**Não abra issue pública** para falhas de segurança.

Use o recurso **[Report a vulnerability](../../security/advisories/new)** (aba *Security* do repositório) para enviar o relato de forma privada. Inclua:

- descrição do problema e impacto;
- passos para reproduzir (de preferência no modo demonstração);
- versão/commit afetado.

Vamos confirmar o recebimento, avaliar e combinar a divulgação depois da correção.

## Boas práticas para quem hospeda o Brave CRM

- Mantenha `ENCRYPTION_KEY`, `CRM_SERVER_TOKEN` e as chaves da Meta/Google **somente no servidor**.
- Nunca commite `.env.local`.
- Aplique todas as migrações: o isolamento entre empresas depende do RLS e das funções do banco.
