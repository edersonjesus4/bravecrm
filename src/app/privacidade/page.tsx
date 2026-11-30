// Política de Privacidade pública (exigida pela Meta para publicar o app de Instagram/Messenger).
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de Privacidade · Brave CRM" };

const s = {
  main: { maxWidth: 760, margin: "0 auto", padding: "48px 20px 80px", lineHeight: 1.65, color: "#201D26", fontSize: 16 } as const,
  h1: { fontSize: 32, marginBottom: 4 } as const,
  h2: { fontSize: 20, marginTop: 32, marginBottom: 8 } as const,
};

export default function Privacidade() {
  return (
    <main style={s.main}>
      <h1 style={s.h1}>Política de Privacidade</h1>
      <p style={{ color: "#6b6672", marginTop: 0 }}>Brave CRM · atualizada em 29 de novembro de 2026</p>

      <p>O Brave CRM é um sistema de atendimento e vendas usado por empresas (por exemplo, clínicas de estética) para organizar contatos, agenda e conversas. Esta política explica quais dados tratamos, por que e como você pode pedir a exclusão.</p>

      <h2 style={s.h2}>1. Quem usa os dados</h2>
      <p>Cada empresa cliente do Brave CRM é a responsável pelos dados dos seus próprios clientes. O Brave CRM atua como operador: guarda e processa esses dados apenas para prestar o serviço contratado pela empresa.</p>

      <h2 style={s.h2}>2. Dados que tratamos</h2>
      <ul>
        <li><b>Contas de usuários do sistema:</b> nome, e-mail e cargo de quem acessa o Brave CRM.</li>
        <li><b>Contatos e conversas:</b> nome, telefone ou identificador do perfil, mensagens, fotos e arquivos trocados pelos canais conectados (WhatsApp, Instagram Direct, comentários do Instagram e Messenger do Facebook).</li>
        <li><b>Dados de agenda e vendas:</b> agendamentos, serviços de interesse, valores e anotações feitas pela empresa.</li>
        <li><b>Acessos às plataformas da Meta:</b> quando a empresa clica em “Entrar com Instagram” ou “Entrar com Facebook”, recebemos um código de acesso da Meta para ler e responder mensagens e comentários da conta autorizada. Não recebemos a senha da conta.</li>
      </ul>

      <h2 style={s.h2}>3. Para que usamos</h2>
      <ul>
        <li>Mostrar as mensagens recebidas e permitir que a empresa responda pelo Brave CRM.</li>
        <li>Organizar contatos, funil de vendas, agenda e lembretes.</li>
        <li>Quando a empresa ativa a assistente de IA, gerar sugestões e respostas automáticas com base na conversa e na base de conhecimento da própria empresa.</li>
      </ul>
      <p>Não vendemos dados pessoais e não usamos as conversas para publicidade.</p>

      <h2 style={s.h2}>4. Segurança e armazenamento</h2>
      <p>Os dados ficam em servidores de nuvem com acesso restrito por empresa. Chaves e códigos de acesso das plataformas são guardados cifrados no servidor e nunca aparecem para outros usuários.</p>

      <h2 style={s.h2}>5. Compartilhamento</h2>
      <p>Compartilhamos dados apenas com os provedores necessários para o funcionamento do serviço (hospedagem, banco de dados, plataformas de mensagens da Meta e provedores de IA escolhidos pela empresa), sempre limitado ao necessário.</p>

      <h2 style={s.h2}>6. Por quanto tempo guardamos</h2>
      <p>Enquanto a empresa mantiver a conta ativa ou até que ela exclua os registros. Ao desconectar um canal, o código de acesso daquele canal é apagado.</p>

      <h2 style={s.h2}>7. Seus direitos e exclusão de dados</h2>
      <p>Você pode pedir acesso, correção ou exclusão dos seus dados, conforme a Lei Geral de Proteção de Dados (LGPD). Veja como em <a href="/exclusao-de-dados">Exclusão de dados</a>.</p>
    </main>
  );
}
