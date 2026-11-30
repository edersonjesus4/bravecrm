// Segmentos de negócio: o Brave se adapta a qualquer área (estética, agência, loja, cursos, clínica…).
// Cada modelo sugere nomes (cliente/aluno/paciente…), etapas do funil, serviços/produtos de exemplo e o jeito da IA.
// Tudo é só sugestão: o usuário escolhe, edita e pode trocar depois.
import type { CompanyData, StageKind } from "./types";

export interface Termos { cliente: string; clientes: string; servico: string; servicos: string; atendimento: string; agendamento: string }

export interface ModeloSegmento {
  id: string;
  nome: string;
  descricao: string;
  termos: Termos;
  etapas: { nome: string; tipo: StageKind }[];
  exemplos: { nome: string; preco: number; duracaoMin: number; retornoDias?: number }[];
  retornoDias: number;
  ia: { tom: string; qualificacao: string };
}

const T = (cliente: string, clientes: string, servico: string, servicos: string, atendimento: string, agendamento: string): Termos => ({ cliente, clientes, servico, servicos, atendimento, agendamento });

export const SEGMENTOS: ModeloSegmento[] = [
  {
    id: "estetica", nome: "Estética e beleza", descricao: "Salões, estúdios, clínicas de estética, barbearias, piercing.",
    termos: T("cliente", "clientes", "serviço", "serviços", "atendimento", "agendamento"),
    etapas: [{ nome: "Novo contato", tipo: "aberta" }, { nome: "Em conversa", tipo: "aberta" }, { nome: "Orçamento enviado", tipo: "aberta" }, { nome: "Agendado", tipo: "agendamento" }, { nome: "Atendido", tipo: "concluido" }, { nome: "Perdido", tipo: "perda" }],
    exemplos: [{ nome: "Limpeza de pele", preco: 150, duracaoMin: 60, retornoDias: 30 }, { nome: "Design de sobrancelha", preco: 60, duracaoMin: 40, retornoDias: 20 }, { nome: "Manicure e pedicure", preco: 70, duracaoMin: 60, retornoDias: 15 }],
    retornoDias: 30, ia: { tom: "Acolhedor, carinhoso e profissional. Frases curtas, com emojis moderados.", qualificacao: "Pergunte qual procedimento a pessoa procura, se já fez antes e a melhor data e horário." },
  },
  {
    id: "saude", nome: "Saúde e clínicas", descricao: "Consultórios, odontologia, fisioterapia, psicologia, nutrição.",
    termos: T("paciente", "pacientes", "procedimento", "procedimentos", "consulta", "consulta"),
    etapas: [{ nome: "Novo contato", tipo: "aberta" }, { nome: "Triagem", tipo: "aberta" }, { nome: "Avaliação marcada", tipo: "agendamento" }, { nome: "Em tratamento", tipo: "aberta" }, { nome: "Concluído", tipo: "concluido" }, { nome: "Não seguiu", tipo: "perda" }],
    exemplos: [{ nome: "Consulta de avaliação", preco: 200, duracaoMin: 50, retornoDias: 180 }, { nome: "Retorno", preco: 0, duracaoMin: 30, retornoDias: 90 }],
    retornoDias: 180, ia: { tom: "Cordial, claro e cuidadoso. Nunca dê diagnóstico nem orientação médica pela conversa.", qualificacao: "Pergunte o motivo da consulta, se tem convênio ou é particular e a melhor data. Casos urgentes: oriente procurar atendimento de emergência." },
  },
  {
    id: "marketing", nome: "Agência de marketing", descricao: "Agências, social media, tráfego pago, design, produtoras.",
    termos: T("cliente", "clientes", "serviço", "serviços", "reunião", "reunião"),
    etapas: [{ nome: "Lead", tipo: "aberta" }, { nome: "Diagnóstico", tipo: "aberta" }, { nome: "Reunião marcada", tipo: "agendamento" }, { nome: "Proposta enviada", tipo: "aberta" }, { nome: "Negociação", tipo: "aberta" }, { nome: "Contrato fechado", tipo: "concluido" }, { nome: "Perdido", tipo: "perda" }],
    exemplos: [{ nome: "Gestão de redes sociais (mensal)", preco: 1500, duracaoMin: 60, retornoDias: 30 }, { nome: "Gestão de tráfego pago (mensal)", preco: 1200, duracaoMin: 60, retornoDias: 30 }, { nome: "Reunião de diagnóstico", preco: 0, duracaoMin: 45 }],
    retornoDias: 30, ia: { tom: "Consultivo, objetivo e profissional.", qualificacao: "Pergunte o segmento da empresa, o objetivo (vendas, seguidores, marca), se já investe em anúncios e o melhor horário para uma reunião de diagnóstico." },
  },
  {
    id: "loja", nome: "Loja e varejo", descricao: "Lojas de roupa, calçados, acessórios, cosméticos, e-commerce.",
    termos: T("cliente", "clientes", "produto", "produtos", "venda", "visita/retirada"),
    etapas: [{ nome: "Interessado", tipo: "aberta" }, { nome: "Escolhendo produtos", tipo: "aberta" }, { nome: "Pedido / reserva", tipo: "agendamento" }, { nome: "Aguardando pagamento", tipo: "aberta" }, { nome: "Vendido", tipo: "concluido" }, { nome: "Desistiu", tipo: "perda" }],
    exemplos: [{ nome: "Peça avulsa", preco: 120, duracaoMin: 15, retornoDias: 45 }, { nome: "Kit / combo", preco: 250, duracaoMin: 15, retornoDias: 45 }],
    retornoDias: 45, ia: { tom: "Simpático, animado e direto. Ajude a escolher e destaque novidades.", qualificacao: "Pergunte o que a pessoa procura, tamanho/cor/modelo, se prefere retirar na loja ou receber em casa e a forma de pagamento." },
  },
  {
    id: "cursos", nome: "Cursos e educação", descricao: "Cursos livres, escolas, mentorias, infoprodutos, aulas particulares.",
    termos: T("aluno", "alunos", "curso", "cursos", "aula", "aula experimental"),
    etapas: [{ nome: "Interessado", tipo: "aberta" }, { nome: "Tirando dúvidas", tipo: "aberta" }, { nome: "Aula experimental", tipo: "agendamento" }, { nome: "Aguardando matrícula", tipo: "aberta" }, { nome: "Matriculado", tipo: "concluido" }, { nome: "Desistiu", tipo: "perda" }],
    exemplos: [{ nome: "Curso completo", preco: 997, duracaoMin: 60, retornoDias: 60 }, { nome: "Aula experimental", preco: 0, duracaoMin: 60 }, { nome: "Mentoria individual", preco: 300, duracaoMin: 60, retornoDias: 30 }],
    retornoDias: 60, ia: { tom: "Motivador, claro e paciente.", qualificacao: "Pergunte o objetivo da pessoa, o nível de experiência, a disponibilidade de horários e se prefere online ou presencial." },
  },
  {
    id: "servicos", nome: "Prestação de serviços", descricao: "Manutenção, reformas, limpeza, fotografia, eventos, pet shop.",
    termos: T("cliente", "clientes", "serviço", "serviços", "visita", "visita"),
    etapas: [{ nome: "Novo pedido", tipo: "aberta" }, { nome: "Orçamento", tipo: "aberta" }, { nome: "Visita agendada", tipo: "agendamento" }, { nome: "Aprovado", tipo: "aberta" }, { nome: "Serviço concluído", tipo: "concluido" }, { nome: "Perdido", tipo: "perda" }],
    exemplos: [{ nome: "Visita técnica / orçamento", preco: 0, duracaoMin: 60 }, { nome: "Serviço padrão", preco: 250, duracaoMin: 120, retornoDias: 90 }],
    retornoDias: 90, ia: { tom: "Prestativo, educado e objetivo.", qualificacao: "Pergunte o que precisa ser feito, o endereço/bairro, fotos se possível e a melhor data para a visita." },
  },
  {
    id: "consultoria", nome: "Consultoria e B2B", descricao: "Consultorias, contabilidade, advocacia, software, vendas entre empresas.",
    termos: T("cliente", "clientes", "solução", "soluções", "reunião", "reunião"),
    etapas: [{ nome: "Lead", tipo: "aberta" }, { nome: "Qualificação", tipo: "aberta" }, { nome: "Reunião agendada", tipo: "agendamento" }, { nome: "Proposta", tipo: "aberta" }, { nome: "Negociação", tipo: "aberta" }, { nome: "Fechado", tipo: "concluido" }, { nome: "Perdido", tipo: "perda" }],
    exemplos: [{ nome: "Reunião inicial", preco: 0, duracaoMin: 45 }, { nome: "Projeto / pacote", preco: 3000, duracaoMin: 60, retornoDias: 30 }],
    retornoDias: 30, ia: { tom: "Profissional, cordial e consultivo.", qualificacao: "Pergunte o nome da empresa, o porte, o desafio principal, quem decide e o melhor horário para uma reunião." },
  },
  {
    id: "outro", nome: "Outro tipo de negócio", descricao: "Comece com um modelo simples e personalize do seu jeito.",
    termos: T("cliente", "clientes", "serviço", "serviços", "atendimento", "agendamento"),
    etapas: [{ nome: "Novo contato", tipo: "aberta" }, { nome: "Em conversa", tipo: "aberta" }, { nome: "Proposta", tipo: "aberta" }, { nome: "Agendado", tipo: "agendamento" }, { nome: "Concluído", tipo: "concluido" }, { nome: "Perdido", tipo: "perda" }],
    exemplos: [],
    retornoDias: 30, ia: { tom: "Cordial, direto e profissional. Frases curtas.", qualificacao: "Pergunte o que a pessoa precisa, a melhor data e como prefere ser atendida." },
  },
];

export const TERMOS_PADRAO: Termos = SEGMENTOS[0]!.termos;

/** Termos da empresa (cliente/aluno/paciente…), com o padrão para o que faltar. */
export function termos(d?: CompanyData | null): Termos {
  return { ...TERMOS_PADRAO, ...(d?.termos ?? {}) };
}

export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function modeloPorSegmento(segmento?: string): ModeloSegmento | undefined {
  const s = (segmento ?? "").toLowerCase();
  return SEGMENTOS.find((m) => m.id === s || m.nome.toLowerCase() === s);
}
