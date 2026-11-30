// Dados FICTÍCIOS para o ambiente local de demonstração. Nenhum dado real.
import type {
  AiBehavior,
  Appointment,
  Availability,
  Canal,
  Client,
  CompanyData,
  Conversation,
  FollowUp,
  Message,
  Opportunity,
  ServiceRecord,
  Stage,
} from "../types";

const DAY = 86_400_000;

function at(diasOffset: number, h = 10, m = 0, base = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diasOffset, h, m);
  return d.toISOString();
}

export const ESTAGIOS_PADRAO: Omit<Stage, "id" | "companyId">[] = [
  { nome: "Novo lead", ordem: 1, tipo: "aberta", exigeMotivoPerda: false },
  { nome: "Contato feito", ordem: 2, tipo: "aberta", exigeMotivoPerda: false },
  { nome: "Orçamento", ordem: 3, tipo: "aberta", exigeMotivoPerda: false },
];

export const COMPORTAMENTO_PADRAO: AiBehavior = {
  apresentacao: "Olá! Boas-vindas à {empresa}. Como posso ajudar?",
  tom: "Acolhedor, direto e profissional. Frases curtas.",
  vocabulario: "Use “procedimento” e “atendimento”. Evite gírias e abreviações.",
  horarios: "Segunda a sábado, das 9h às 19h.",
  qualificacao: "Pergunte o serviço de interesse, a melhor data e se é a primeira visita.",
  condicoes: "Pix ou cartão em até 3x. Não ofereça descontos.",
  revisao: "Reclamações, reações após procedimento, pedidos de reembolso e menores sem responsável.",
  encaminhamento: "Quando faltar informação ou o cliente pedir uma pessoa, avise que vai transferir.",
  nuncaDizer: "Promessa de resultado, prazo de cicatrização garantido, desconto não aprovado, nomes ou dados de outros clientes.",
  esperaAgruparSeg: 3,
  retencaoDias: 365,
};

const DISPONIBILIDADE: Availability[] = [0, 1, 2, 3, 4, 5, 6].map((d) => ({
  diaSemana: d,
  inicio: "09:00",
  fim: d === 6 ? "15:00" : "19:00",
  folga: d === 0,
}));

export function criarEmpresaDemo(): CompanyData {
  const cid = "emp_aurora";
  const hoje = new Date();
  const stages: Stage[] = [
    ...ESTAGIOS_PADRAO.map((s, i) => ({ ...s, id: `st_${i + 1}`, companyId: cid })),
    { id: "st_4", companyId: cid, nome: "Agendado", ordem: 4, tipo: "agendamento", exigeMotivoPerda: false },
    { id: "st_5", companyId: cid, nome: "Atendido", ordem: 5, tipo: "concluido", exigeMotivoPerda: false },
    { id: "st_6", companyId: cid, nome: "Perdido", ordem: 6, tipo: "perda", exigeMotivoPerda: true },
  ];
  const services = [
    { id: "sv_furo", nome: "Furo humanizado em bebês", preco: 180, duracaoMin: 40, retornoDias: 30 },
    { id: "sv_piercing", nome: "Body piercing", preco: 150, duracaoMin: 30, retornoDias: 45 },
    { id: "sv_make", nome: "Maquiagem", preco: 220, duracaoMin: 60, retornoDias: 60 },
    { id: "sv_unhas", nome: "Unhas", preco: 90, duracaoMin: 50, retornoDias: 21 },
    { id: "sv_lobulo", nome: "Lobuloplastia não cirúrgica", preco: 350, duracaoMin: 45, retornoDias: 90 },
  ].map((s) => ({ ...s, companyId: cid, ativo: true }));

  const pessoas: [string, string, string | undefined, Canal, string][] = [
    ["Júlia Martins", "11987651234", "1994-03-12", "whatsapp", "Instagram"],
    ["Camila Rocha", "11976543210", "1999-08-02", "whatsapp", "Indicação"],
    ["Lara Costa", "21991234567", "2001-11-20", "instagram", "Instagram"],
    ["Renata Souza", "11955554444", "1988-05-30", "whatsapp", "Google"],
    ["Alice Moreira", "31988887777", "1996-01-15", "whatsapp", "WhatsApp"],
    ["Bianca Lima", "11944443333", "1990-09-09", "facebook", "Facebook"],
    ["Patrícia Gomes", "11933332222", "1985-12-01", "whatsapp", "Indicação"],
    ["Fernanda Alves", "41977776666", "2003-04-18", "tiktok", "TikTok"],
    ["Marina Duarte", "11922221111", undefined, "whatsapp", "WhatsApp"],
    ["Helena Prado", "11912345678", "1979-07-07", "whatsapp", "Antigo cadastro"],
    ["Sofia Ribeiro", "11998765432", "2000-02-29", "instagram", "Instagram"],
    ["Carla Mendes", "11991112222", "1992-10-10", "whatsapp", "Google"],
  ];

  const clients: Client[] = pessoas.map(([nome, tel, nasc, canal, origem], i) => ({
    id: `cl_${i + 1}`,
    companyId: cid,
    nome,
    whatsapp: "55" + tel,
    nascimento: nasc,
    origem,
    responsavelId: i % 3 === 0 ? "usr_ana" : "usr_bia",
    etiquetas: i % 4 === 0 ? ["VIP"] : [],
    identidades: [
      { canal: "whatsapp", identificador: "55" + tel },
      ...(canal !== "whatsapp"
        ? [{ canal, identificador: "@" + nome.split(" ")[0]!.toLowerCase() + ".brave" }]
        : []),
    ],
    notas: "",
    consentimentoMarketing: i % 5 !== 0,
    criadoEm: i === 9 ? null : at(-40 + i * 3, 9 + (i % 6)),
    atualizadoEm: at(-2),
    arquivado: false,
    ultimoAtendimento: null,
  }));

  const opStage = ["st_1", "st_2", "st_3", "st_4", "st_4", "st_1", "st_5", "st_2", "st_1", "st_5", "st_3", "st_6"];
  const opServ = ["sv_furo", "sv_piercing", "sv_make", "sv_furo", "sv_unhas", "sv_lobulo", "sv_make", "sv_piercing", "sv_unhas", "sv_lobulo", "sv_make", "sv_unhas"];
  const opportunities: Opportunity[] = clients.map((c, i) => {
    const sv = services.find((s) => s.id === opServ[i])!;
    return {
      id: `op_${i + 1}`,
      companyId: cid,
      clientId: c.id,
      stageId: opStage[i]!,
      serviceIds: [sv.id],
      valor: sv.preco,
      motivoPerda: opStage[i] === "st_6" ? "Achou o valor alto" : undefined,
      criadoEm: at(-(i * 2) - 1, 10),
      atualizadoEm: at(-(i % 5), 15),
      versao: 1,
      arquivada: false,
    };
  });

  const item = (id: string) => {
    const s = services.find((x) => x.id === id)!;
    return { serviceId: s.id, nome: s.nome, preco: s.preco, duracaoMin: s.duracaoMin };
  };
  const appointments: Appointment[] = [
    { id: "ag_1", clientId: "cl_1", opportunityId: "op_1", inicio: at(0, 9), itens: [item("sv_furo")], status: "confirmado", responsavelId: "usr_ana" },
    { id: "ag_2", clientId: "cl_2", opportunityId: "op_2", inicio: at(0, 11, 30), itens: [item("sv_piercing")], status: "agendado", responsavelId: "usr_bia" },
    { id: "ag_3", clientId: "cl_3", opportunityId: "op_3", inicio: at(0, 15), itens: [item("sv_make"), item("sv_unhas")], status: "confirmado", responsavelId: "usr_ana" },
    { id: "ag_4", clientId: "cl_4", opportunityId: "op_4", inicio: at(2, 10), itens: [item("sv_furo")], status: "agendado", responsavelId: "usr_bia" },
    { id: "ag_5", clientId: "cl_5", opportunityId: "op_5", inicio: at(3, 14), itens: [item("sv_unhas")], status: "agendado", responsavelId: "usr_ana" },
    { id: "ag_6", clientId: "cl_7", opportunityId: "op_7", inicio: at(-6, 16), itens: [item("sv_make")], status: "concluido", responsavelId: "usr_ana" },
    { id: "ag_7", clientId: "cl_8", inicio: at(-3, 13), itens: [item("sv_piercing")], status: "cancelado", responsavelId: "usr_bia" },
    { id: "ag_8", clientId: "cl_11", inicio: at(9, 10), itens: [item("sv_make")], status: "agendado", responsavelId: "usr_ana" },
    { id: "ag_9", clientId: "cl_12", inicio: at(16, 11), itens: [item("sv_unhas")], status: "agendado", responsavelId: "usr_bia" },
  ].map((a) => ({ ...a, companyId: cid, versao: 1 }) as Appointment);

  const records: ServiceRecord[] = [
    { id: "rc_1", clientId: "cl_7", data: at(-6, 16), servicos: ["Maquiagem"], valor: 220, appointmentId: "ag_6" },
    { id: "rc_2", clientId: "cl_10", data: at(-95, 11), servicos: ["Lobuloplastia não cirúrgica"], valor: 350 },
    { id: "rc_3", clientId: "cl_10", data: null, servicos: ["Body piercing"], valor: 120 },
    { id: "rc_4", clientId: "cl_4", data: at(-62, 10), servicos: ["Unhas"], valor: 90 },
    { id: "rc_5", clientId: "cl_6", data: at(-130, 15), servicos: ["Maquiagem"], valor: 200 },
    { id: "rc_6", clientId: "cl_1", data: at(-24, 9), servicos: ["Unhas"], valor: 90 },
    { id: "rc_7", clientId: "cl_2", data: at(-3, 14), servicos: ["Body piercing"], valor: 150 },
    { id: "rc_8", clientId: "cl_12", data: at(-12, 10), servicos: ["Unhas", "Maquiagem"], valor: 310 },
  ].map((r) => ({ ...r, companyId: cid }));
  for (const c of clients) {
    const datas = records.filter((r) => r.clientId === c.id && r.data).map((r) => r.data as string).sort();
    c.ultimoAtendimento = datas.at(-1) ?? null;
  }

  const followUps: FollowUp[] = [
    { id: "fu_1", clientId: "cl_4", titulo: "Confirmar com Renata o horário que ela prefere", prazo: at(0), responsavelId: "usr_bia", status: "pendente" },
    { id: "fu_2", clientId: "cl_5", titulo: "Enviar cuidados pós-procedimento para Alice", prazo: at(-1), responsavelId: "usr_ana", status: "pendente" },
    { id: "fu_3", clientId: "cl_6", titulo: "Retomar orçamento de lobuloplastia com Bianca", prazo: at(2), responsavelId: "usr_ana", status: "pendente" },
    { id: "fu_4", clientId: "cl_10", titulo: "Convidar Helena para retorno de 90 dias", prazo: at(-3), responsavelId: "usr_bia", status: "concluida" },
  ].map((f) => ({ ...f, companyId: cid, criadoEm: at(-5), status: f.status as FollowUp["status"] }));

  const conversations: Conversation[] = [
    { id: "cv_1", canal: "whatsapp", identificador: "5511987651234", nomeExibicao: "Júlia Martins", clientId: "cl_1", status: "aguardando", naoLidas: 2, responsavelId: "usr_ana", iaAutomatica: false, atualizadoEm: at(0, 8, 40) },
    { id: "cv_2", canal: "instagram", identificador: "@lara.brave", nomeExibicao: "Lara Costa", clientId: "cl_3", status: "ia", naoLidas: 0, iaAutomatica: true, atualizadoEm: at(0, 8, 10) },
    { id: "cv_3", canal: "facebook", identificador: "fb_102938", nomeExibicao: "Bianca L.", clientId: "cl_6", status: "humano", naoLidas: 1, responsavelId: "usr_bia", iaAutomatica: false, atualizadoEm: at(-1, 18) },
    { id: "cv_4", canal: "tiktok", identificador: "@fe.alves", nomeExibicao: "fe.alves", status: "aberta", naoLidas: 3, iaAutomatica: false, atualizadoEm: at(0, 7, 55) },
    { id: "cv_5", canal: "whatsapp", identificador: "5511900001111", nomeExibicao: "+55 11 90000-1111", status: "aguardando", naoLidas: 1, iaAutomatica: false, atualizadoEm: at(0, 9, 5) },
    { id: "cv_6", canal: "instagram", identificador: "@sofia.ribeiro", nomeExibicao: "sofia.ribeiro", status: "aberta", naoLidas: 1, iaAutomatica: false, atualizadoEm: at(-1, 20) },
  ].map((c) => ({ ...c, companyId: cid }) as Conversation);

  const msgs: [string, Message["autor"], string, string][] = [
    ["cv_1", "cliente", "Oi! Queria saber como funciona o furo humanizado para minha bebê de 4 meses.", at(0, 8, 30)],
    ["cv_1", "cliente", "Vocês atendem sábado?", at(0, 8, 40)],
    ["cv_2", "cliente", "Quanto fica maquiagem + unhas?", at(0, 8)],
    ["cv_2", "ia", "Olá, Lara! Sou a assistente virtual do Espaço Aurora. Maquiagem custa R$ 220,00 e unhas R$ 90,00. Quer que eu veja um horário? Se preferir, transfiro para uma pessoa da equipe.", at(0, 8, 10)],
    ["cv_3", "cliente", "Consegue me mandar o orçamento da lobuloplastia de novo?", at(-1, 18)],
    ["cv_4", "cliente", "vi o vídeo de vcs!! fazem piercing de nariz?", at(0, 7, 50)],
    ["cv_4", "cliente", "qual o valor?", at(0, 7, 53)],
    ["cv_4", "cliente", "e precisa agendar?", at(0, 7, 55)],
    ["cv_5", "cliente", "Boa tarde, aqui é a Renata. Mudei de número. Posso remarcar?", at(0, 9, 5)],
    ["cv_6", "cliente", "Vocês fazem maquiagem para casamento?", at(-1, 20)],
  ];
  const messages: Message[] = msgs.map(([conversationId, autor, texto, criadoEm], i) => ({
    id: `ms_${i + 1}`,
    companyId: cid,
    conversationId,
    autor,
    texto,
    criadoEm,
    autorNome: autor === "ia" ? "Assistente virtual" : undefined,
  }));

  return {
    company: { id: cid, nome: "Espaço Aurora", segmento: "Espaço de estética", fuso: "America/Sao_Paulo", criadoEm: at(-120) },
    members: [
      { id: "usr_ana", companyId: cid, nome: "Ana Beatriz", email: "ana@aurora.example", cargo: "Dono", corAvatar: "#D6C9F4", whatsapp: "5511900000001" },
      { id: "usr_bia", companyId: cid, nome: "Beatriz Nunes", email: "bia@aurora.example", cargo: "Atendente", corAvatar: "#D7F465" },
      { id: "usr_leo", companyId: cid, nome: "Leonardo Reis", email: "leo@aurora.example", cargo: "Somente leitura", corAvatar: "#DFF1E8" },
    ],
    services,
    stages,
    clients,
    opportunities,
    appointments,
    followUps,
    records,
    conversations,
    messages,
    knowledge: [
      { categoria: "Serviços", pergunta: "Como funciona o furo humanizado em bebês?", resposta: "Feito com cateter estéril e joia antialérgica, com a bebê no colo do responsável. Recomendamos a partir de 2 meses com vacinas em dia." },
      { categoria: "Valores", pergunta: "Quais são os valores?", resposta: "Furo humanizado R$ 180; body piercing R$ 150; maquiagem R$ 220; unhas R$ 90; lobuloplastia não cirúrgica R$ 350." },
      { categoria: "Horários", pergunta: "Qual o horário de atendimento?", resposta: "Segunda a sexta, 9h às 19h. Sábado, 9h às 15h. Fechado aos domingos." },
      { categoria: "Políticas", pergunta: "Posso remarcar?", resposta: "Sim, com até 24 horas de antecedência, sem custo." },
      { categoria: "Instruções", pergunta: "Menores de idade", resposta: "Piercing em menores somente com responsável presente e documento. Encaminhe para uma pessoa da equipe." },
    ].map((k, i) => ({ ...k, id: `kb_${i + 1}`, companyId: cid, aprovado: true }) as CompanyData["knowledge"][number]),
    templates: [
      { id: "tp_1", companyId: cid, canal: "whatsapp", titulo: "Primeiro contato", texto: "Olá, {nome}! Aqui é do {empresa}. Vi seu interesse em {servico}. Posso te ajudar a escolher um horário?" },
      { id: "tp_2", companyId: cid, canal: "whatsapp", titulo: "Lembrete de agendamento", texto: "Olá, {nome}! Lembrete do seu atendimento de {servico} em {data} às {hora} no {empresa}. Responda SIM para confirmar." },
      { id: "tp_3", companyId: cid, canal: "whatsapp", titulo: "Retorno", texto: "Oi, {nome}! Faz um tempo desde seu último {servico} no {empresa}. Que tal agendar seu retorno?" },
    ],
    timeline: [
      { id: "tl_1", clientId: "cl_4", quando: at(-4, 11), autor: "Beatriz Nunes", texto: "Passou de Contato feito para Orçamento" },
      { id: "tl_2", clientId: "cl_4", quando: at(-2, 16), autor: "Beatriz Nunes", texto: "Passou de Orçamento para Agendado" },
      { id: "tl_3", clientId: "cl_7", quando: at(-6, 17), autor: "Ana Beatriz", texto: "Realizou o procedimento Maquiagem por R$ 220,00" },
      { id: "tl_4", clientId: "cl_10", quando: null, autor: "Migração", texto: "Realizou o procedimento Body piercing por R$ 120,00 (data não registrada)" },
    ].map((t) => ({ ...t, companyId: cid })),
    audit: [
      { id: "au_1", companyId: cid, quando: at(-1, 10), autor: "Ana Beatriz", acao: "Serviço atualizado", detalhes: "Maquiagem: preço de R$ 200,00 para R$ 220,00" },
    ],
    channels: [
      { canal: "whatsapp", estado: "simulado", rotulo: "Simulação local", iaAutomatica: false },
      { canal: "instagram", estado: "simulado", rotulo: "Simulação local", iaAutomatica: false },
      { canal: "facebook", estado: "desconectado", iaAutomatica: false },
      { canal: "tiktok", estado: "desconectado", iaAutomatica: false },
    ],
    aiBehavior: COMPORTAMENTO_PADRAO,
    aiModel: "meta/llama-3.3-70b-instruct",
    availability: DISPONIBILIDADE,
    lembreteHorasAntes: 24,
    retornoPadraoDias: 30,
  };
}

/** Segunda empresa fictícia — usada para provar o isolamento entre empresas. */
export function criarEmpresaVizinha(): CompanyData {
  const cid = "emp_norte";
  const base = criarEmpresaDemo();
  return {
    ...base,
    company: { id: cid, nome: "Studio Norte", segmento: "Barbearia", fuso: "America/Sao_Paulo", criadoEm: new Date(Date.now() - 30 * DAY).toISOString() },
    members: [{ id: "usr_ana", companyId: cid, nome: "Ana Beatriz", email: "ana@aurora.example", cargo: "Gerente", corAvatar: "#D6C9F4" }],
    services: [{ id: "sv_corte", companyId: cid, nome: "Corte", preco: 60, duracaoMin: 40, ativo: true }],
    stages: ESTAGIOS_PADRAO.map((s, i) => ({ ...s, id: `stn_${i + 1}`, companyId: cid })),
    clients: [],
    opportunities: [],
    appointments: [],
    followUps: [],
    records: [],
    conversations: [],
    messages: [],
    knowledge: [],
    templates: base.templates.map((t) => ({ ...t, companyId: cid })),
    timeline: [],
    audit: [],
    channels: base.channels.map((c) => ({ ...c, estado: "desconectado" as const })),
  };
}
