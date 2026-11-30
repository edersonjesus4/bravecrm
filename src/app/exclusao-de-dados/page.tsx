// Instruções públicas de exclusão de dados (exigidas pela Meta).
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Exclusão de dados · Brave CRM" };

export default function ExclusaoDeDados() {
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "48px 20px 80px", lineHeight: 1.65, color: "#201D26", fontSize: 16 }}>
      <h1 style={{ fontSize: 32, marginBottom: 4 }}>Exclusão de dados</h1>
      <p style={{ color: "#6b6672", marginTop: 0 }}>Brave CRM</p>

      <h2 style={{ fontSize: 20, marginTop: 28 }}>Se você é cliente de uma empresa que usa o Brave CRM</h2>
      <p>Peça a exclusão diretamente à empresa com quem você conversou (por mensagem no mesmo canal). Ela consegue apagar seu contato, suas conversas e seus agendamentos no Brave CRM.</p>

      <h2 style={{ fontSize: 20, marginTop: 28 }}>Se você conectou seu Instagram ou Facebook ao Brave CRM</h2>
      <ol>
        <li>Entre no Brave CRM e abra <b>Configurações › Canais</b>.</li>
        <li>Clique em <b>Desconectar</b> no canal. O código de acesso da Meta é apagado na hora.</li>
        <li>Você também pode remover o acesso pela Meta: no Facebook, abra <b>Configurações › Integrações comerciais</b> (ou no Instagram, <b>Configurações › Apps e sites</b>) e remova o “Brave CRM”.</li>
      </ol>
      <p>Para excluir a conta inteira da empresa e todos os registros, o responsável pela conta pode pedir pelo atendimento da Brave. A exclusão é concluída em até 30 dias.</p>
    </main>
  );
}
