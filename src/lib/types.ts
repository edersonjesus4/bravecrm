// Modelo de domínio do BraveCRM. Espelha as tabelas de supabase/migrations.
// Todos os registros pertencem a uma empresa (companyId) — isolamento por RLS.

export type ID = string;

export type Cargo =
  | "Dono"
  | "Administrador"
  | "Gerente"
  | "Gestor"
  | "Supervisor"
  | "Diretor"
  | "CEO"
  | "Atendente"
  | "Somente leitura";

export type Canal = "whatsapp" | "instagram" | "facebook" | "tiktok";

export interface Company {
  id: ID;
  nome: string;
  segmento: string;
  fuso: string;
  criadoEm: string;
}

export interface Member {
  id: ID; // auth user id
  companyId: ID;
  nome: string;
  email: string;
  cargo: Cargo;
  fotoUrl?: string;
  corAvatar: string;
  whatsapp?: string;
}

export interface Service {
  id: ID;
  companyId: ID;
  nome: string;
  preco: number; // reais
  duracaoMin: number;
  ativo: boolean;
  retornoDias?: number;
}

export type StageKind = "aberta" | "agendamento" | "concluido" | "perda";

export interface Stage {
  id: ID;
  companyId: ID;
  nome: string;
  ordem: number;
  tipo: StageKind;
  exigeMotivoPerda: boolean;
}

export interface ChannelIdentity {
  canal: Canal;
  identificador: string; // telefone normalizado ou @usuario / id da plataforma
}

/** Ficha única do cliente dentro da empresa. */
export interface Client {
  id: ID;
  companyId: ID;
  nome: string;
  whatsapp?: string; // somente dígitos com DDI 55
  nascimento?: string; // AAAA-MM-DD
  origem?: string;
  responsavelId?: ID;
  etiquetas: string[];
  identidades: ChannelIdentity[];
  notas: string;
  consentimentoMarketing: boolean;
  criadoEm: string | null; // null = data desconhecida (registro migrado)
  atualizadoEm: string;
  arquivado: boolean;
  /** Removido só da Carteira (continua no funil, agenda e follow-ups). */
  foraCarteira?: boolean;
  /** Quando recebeu as boas-vindas automáticas (uma vez por pessoa). */
  boasVindasEm?: string;
  /** Data do último serviço concluído (derivado, mantido para consulta rápida). */
  ultimoAtendimento?: string | null;
  /** Último atendimento informado à mão (clientes de antes do Brave CRM). */
  ultimoAtendimentoManual?: string | null;
  /** Temperatura do lead identificada pela IA nas conversas. */
  temperatura?: Temperatura;
  email?: string;
}

export type Temperatura = "quente" | "morno" | "frio";

export interface Opportunity {
  id: ID;
  companyId: ID;
  clientId: ID;
  stageId: ID;
  serviceIds: ID[];
  valor: number;
  motivoPerda?: string;
  criadoEm: string;
  atualizadoEm: string;
  versao: number; // controle de concorrência otimista
  arquivada: boolean;
  /** Interesse detectado pela IA na conversa (serviço e valor apresentados). */
  interesseIa?: { servico: string; valor: number; quando: string };
}

export type AppointmentStatus = "agendado" | "confirmado" | "concluido" | "cancelado";

export interface AppointmentItem {
  serviceId: ID;
  nome: string; // congelado no momento do agendamento
  preco: number;
  duracaoMin: number;
}

export interface Appointment {
  id: ID;
  companyId: ID;
  clientId: ID;
  opportunityId?: ID;
  /** Cobrança retirada de “A receber” (ex.: teste ou cortesia). */
  cobrancaDispensada?: boolean;
  inicio: string; // ISO
  itens: AppointmentItem[];
  status: AppointmentStatus;
  responsavelId?: ID;
  observacao?: string;
  versao: number;
  /** Lembrete automático no WhatsApp e a resposta do cliente. */
  lembrete?: { enviadoEm: string; resposta?: "confirmou" | "remarcar"; respondidoEm?: string };
  /** Pesquisa de satisfação depois do atendimento. */
  pesquisa?: { enviadaEm: string; nota?: number; respondidaEm?: string };
  /** Pagamento: sinal combinado e o que já foi recebido (confirmado pela equipe). */
  pagamento?: Pagamento;
  /** Criado pelo próprio cliente no link de agendamento online. */
  online?: boolean;
}

export interface Pagamento {
  /** Sinal pedido para garantir o horário (R$). */
  sinal?: number;
  recebimentos: { id: ID; valor: number; forma: "pix" | "dinheiro" | "cartao" | "outro"; quando: string; por?: string; obs?: string }[];
  /** Última vez que o Pix foi enviado ao cliente. */
  pixEnviadoEm?: string;
}

export type TaskStatus = "pendente" | "concluida";

export interface FollowUp {
  id: ID;
  companyId: ID;
  clientId: ID;
  titulo: string;
  prazo: string; // ISO date
  responsavelId?: ID;
  status: TaskStatus;
  criadoEm: string;
  /** Lembrete gerado por um agendamento: acompanha reagendamentos e cancelamentos. */
  appointmentId?: ID;
}

/** Atendimento já realizado (inclui registros antigos sem data). */
export interface ServiceRecord {
  id: ID;
  companyId: ID;
  clientId: ID;
  data: string | null;
  servicos: string[];
  valor: number;
  appointmentId?: ID;
}

export type ConversationStatus = "aberta" | "aguardando" | "humano" | "ia" | "encerrada";

export interface Conversation {
  id: ID;
  companyId: ID;
  canal: Canal;
  identificador: string;
  nomeExibicao: string;
  fotoPath?: string;
  clientId?: ID;
  responsavelId?: ID;
  status: ConversationStatus;
  naoLidas: number;
  iaAutomatica: boolean;
  atualizadoEm: string;
}

export interface Message {
  id: ID;
  companyId: ID;
  conversationId: ID;
  autor: "cliente" | "humano" | "ia" | "sistema";
  autorNome?: string;
  texto: string;
  criadoEm: string;
  externalId?: string; // deduplicação de webhook
  anexo?: ChatAttachment;
  /** Ação interna (só a equipe vê): ex. botão “Agendar este dia e hora”. */
  acao?: ChatAction;
}

export interface ChatAction {
  tipo: "agendar";
  inicio: string; // ISO
  serviceIds: ID[];
  estado: "pendente" | "agendado" | "dispensado";
  appointmentId?: ID;
}

/** Dias/horários em que a agenda não recebe atendimentos (férias, folgas, compromissos). */
export interface Unavailability {
  id: ID;
  inicio: string; // AAAA-MM-DD
  fim: string; // AAAA-MM-DD (inclusive)
  horaInicio?: string; // HH:MM — vazio = dia inteiro
  horaFim?: string;
  motivo: string;
}

export interface ContatoAvulso { nome?: string; whatsapp: string }

/** Lista de contatos salva para reutilizar em campanhas. */
export interface ContactList { id: ID; nome: string; clientIds: ID[]; avulsos: ContatoAvulso[]; criadoEm: string }

export type CampaignState = "rascunho" | "agendada" | "enviando" | "pausada" | "concluida";

export interface Campaign {
  id: ID;
  nome: string;
  mensagem: string; // aceita {nome} e {empresa}
  anexos: ChatAttachment[];
  destinatarios: ID[]; // clientes
  /** Números avulsos (fora da carteira) colados pelo usuário. */
  avulsos?: ContatoAvulso[];
  agendadoPara: string; // ISO
  intervaloSeg: number;
  variarComIa: boolean;
  estado: CampaignState;
  /** clientId = id da ficha ou "tel:<número>" para contatos avulsos. */
  enviados: { clientId: ID; quando: string; ok: boolean; erro?: string }[];
  ultimoEnvio?: string;
  criadoEm: string;
  criadoPor: string;
}

export interface ChatAttachment {
  caminho: string;
  nome: string;
  tipo: string;
  tamanho: number;
  estado?: "pendente" | "enviado" | "erro";
}

export interface KnowledgeItem {
  id: ID;
  companyId: ID;
  categoria: "Perguntas frequentes" | "Serviços" | "Valores" | "Horários" | "Políticas" | "Instruções";
  pergunta: string;
  resposta: string;
  aprovado: boolean;
  arquivo?: { nome: string; caminho: string; tipo: string; tamanho: number };
  /** De onde veio (ex.: "Site", "Instagram") quando a IA aprendeu sozinha lendo as redes do negócio. */
  fonte?: string;
}

export interface MessageTemplate {
  id: ID;
  companyId: ID;
  titulo: string;
  canal: Canal;
  texto: string; // {nome} {empresa} {servico} {data} {hora}
}

export interface TimelineEvent {
  id: ID;
  companyId: ID;
  clientId: ID;
  quando: string | null; // null = data desconhecida (preservada da migração)
  autor: string;
  texto: string;
}

export interface AuditEntry {
  id: ID;
  companyId: ID;
  quando: string;
  autor: string;
  acao: string;
  detalhes: string;
}

export type ChannelState = "desconectado" | "conectado" | "falha_autenticacao" | "simulado";

export interface ChannelConfig {
  canal: Canal;
  estado: ChannelState;
  rotulo?: string;
  /** IA ligada por padrão nas conversas novas deste canal. */
  iaAutomatica: boolean;
  /** phone_number_id (WhatsApp), id da Página (Facebook) ou id da conta (Instagram). */
  contaId?: string;
  /** Instagram conectado pelo login do próprio Instagram (sem Página do Facebook). */
  modo?: "ig_login";
  conectadoEm?: string;
}

export interface AiBehavior {
  apresentacao: string;
  tom: string;
  vocabulario: string;
  horarios: string;
  qualificacao: string;
  condicoes: string;
  revisao: string;
  encaminhamento: string;
  nuncaDizer: string; // promessas de resultado, prazos, dados de outros clientes…
  perfil?: "vendedor" | "informativo";
  esperaAgruparSeg: number; // junta mensagens picadas antes de responder
  retencaoDias: number; // prazo de guarda das conversas (LGPD)
}

export interface Availability {
  diaSemana: number; // 0 = domingo
  inicio: string; // HH:MM
  fim: string;
  folga: boolean;
}

export interface CompanyData {
  company: Company;
  members: Member[];
  services: Service[];
  stages: Stage[];
  clients: Client[];
  opportunities: Opportunity[];
  appointments: Appointment[];
  followUps: FollowUp[];
  records: ServiceRecord[];
  conversations: Conversation[];
  messages: Message[];
  knowledge: KnowledgeItem[];
  templates: MessageTemplate[];
  timeline: TimelineEvent[];
  audit: AuditEntry[];
  channels: ChannelConfig[];
  aiBehavior: AiBehavior;
  aiModel: string;
  aiMemoryResetAt?: string;
  availability: Availability[];
  lembreteHorasAntes: number;
  retornoPadraoDias: number;
  /** App da Meta da empresa (quando a plataforma não define um nas variáveis da Vercel). Não contém segredos. */
  metaApp?: { appId: string; configWa: string; configPages: string };
  indisponibilidades?: Unavailability[];
  campanhas?: Campaign[];
  listasContatos?: ContactList[];
  /** Site e redes sociais do negócio, lidos pela IA para aprender sobre a empresa. */
  redesNegocio?: { url: string; lidoEm?: string; erro?: string }[];
  /** Emissão de certificados (ex.: estética: primeiro furo, cursos). */
  certificados?: CertSettings;
  /** Resumo do dia anterior enviado às 8h no WhatsApp de quem é da gestão. */
  resumoDiario?: {
    ativo: boolean;
    ultimoEnvio?: string;
    /** Hora do envio no fuso da empresa (padrão 8). */
    hora?: number;
    /** Pessoas da equipe que recebem (ids). Vazio/ausente = todos da gestão com WhatsApp no perfil. */
    destinatarios?: string[];
    /** Números extras (só dígitos, com DDI). */
    extras?: string[];
  };
  /** Avisos gerados pelo sistema/IA para a central de notificações (ex.: cliente reclamando). */
  alertas?: Alerta[];
  /** Dados básicos do negócio que a IA usa no atendimento (endereço, pagamento, estacionamento…). */
  perfilEmpresa?: PerfilEmpresa;
  /** Recursos opcionais, ligados em Configurações › Recursos. */
  recursos?: Recursos;
  /** Respostas rápidas do chat (atalho “/” na conversa). */
  respostasRapidas?: { id: ID; atalho: string; texto: string }[];
  /** Como o negócio chama clientes, serviços e atendimentos (aluno, paciente, produto, reunião…). */
  termos?: { cliente: string; clientes: string; servico: string; servicos: string; atendimento: string; agendamento: string };
  /** Modelo de segmento escolhido (estetica, marketing, loja, cursos…). */
  segmentoModelo?: string;
  /** Configuração inicial guiada (primeiro acesso). */
  configuracaoInicial?: { concluidaEm?: string; adiadaEm?: string };
  /** Publicações nas redes (feed, reels, stories e status), com agendamento. */
  postagens?: Postagem[];
  /** Boas-vindas automáticas no Instagram/Facebook (comentários e primeira mensagem). */
  boasVindas?: { comentario: boolean; primeiraMensagem: boolean; canais: ("instagram" | "facebook")[]; texto: string; servicoIds: string[] };
  /** Avaliações do Google (Perfil da Empresa). O acesso fica cifrado no servidor. */
  google?: { conectado: boolean; local?: string; localNome?: string; locais?: { id: string; nome: string }[]; aviso?: string; conectadoEm?: string };
  /** Hashtags salvas para usar nas legendas. */
  hashtagsSalvas?: { id: ID; nome: string; tags: string }[];
  /** Preferências por pessoa da equipe (id do usuário): mascote que acompanha (masculino/feminino). */
  preferencias?: Record<string, { mascote?: "m" | "f" }>;
  /** Cobranças avulsas (fora da agenda): mensalidades, produtos, serviços já feitos… */
  cobrancas?: Cobranca[];
  /** Formas de pagamento aceitas e links de cartão/boleto do próprio negócio. */
  formasPagamento?: FormasPagamento;
}

export type RedeSocial = "instagram" | "facebook" | "whatsapp";
export type FormatoPost = "feed" | "reels" | "story" | "status";

export interface MidiaPost { caminho: string; tipo: string; nome: string; largura?: number; altura?: number }

export interface ResultadoPost { rede: RedeSocial; formato: FormatoPost; ok: boolean; id?: string; link?: string; erro?: string; quando: string }

export interface Postagem {
  id: ID;
  legenda: string;
  midias: MidiaPost[];
  destinos: { rede: RedeSocial; formato: FormatoPost }[];
  /** ISO; ausente = rascunho ou “publicar agora”. */
  agendadoPara?: string;
  status: "rascunho" | "agendado" | "publicando" | "publicado" | "parcial" | "erro";
  resultados: ResultadoPost[];
  criadoEm: string;
  criadoPor?: string;
  atualizadoEm?: string;
  /** Primeiro comentário (Instagram/Facebook) — ex.: hashtags. */
  primeiroComentario?: string;
  /** Status do WhatsApp entregue ao conector (evita enviar duas vezes). */
  waReservadoEm?: string;
}

export type FormaPagamento = "pix" | "dinheiro" | "cartao" | "boleto" | "link" | "outro";

export interface Cobranca {
  id: ID;
  clientId?: ID;
  nome: string;
  telefone?: string;
  descricao: string;
  valor: number;
  vencimento: string; // AAAA-MM-DD
  status: "pendente" | "pago" | "cancelada";
  criadaEm: string;
  criadaPor?: string;
  enviadaEm?: string;
  pagaEm?: string;
  forma?: FormaPagamento;
  /** Repete todo mês (ex.: mensalidade). */
  recorrente?: boolean;
}

export interface FormasPagamento {
  /** Link de pagamento com cartão (Mercado Pago, InfinitePay, PagSeguro, Stripe…). */
  linkCartao?: string;
  /** Link para boleto (gerado na plataforma do banco/intermediador). */
  linkBoleto?: string;
  parcelamento?: string;
  aceitaDinheiro?: boolean;
  aceitaCartaoPresencial?: boolean;
  /** Texto extra que vai junto da cobrança (ex.: “Envie o comprovante por aqui”). */
  instrucoes?: string;
  /** Lembrete automático no WhatsApp no dia do vencimento das cobranças avulsas. */
  lembreteVencimento?: boolean;
}

export interface PerfilEmpresa {
  descricao?: string;
  endereco?: string;
  referencia?: string;
  cidade?: string;
  telefone?: string;
  email?: string;
  instagram?: string;
  site?: string;
  horarios?: string;
  formasPagamento?: string;
  estacionamento?: string;
  acessibilidade?: string;
  publico?: string;
  diferenciais?: string;
  politicaCancelamento?: string;
  observacoes?: string;
  /** Link para o cliente avaliar a empresa no Google (usado na pesquisa de satisfação). */
  linkAvaliacao?: string;
}

export interface Recursos {
  /** Lembrete automático no WhatsApp antes do horário, com confirmação por resposta (1 = confirmo, 2 = remarcar). */
  lembreteConfirmacao?: { ativo: boolean; horasAntes?: number; texto?: string };
  /** Pesquisa de satisfação (0 a 10) depois do atendimento concluído. */
  pesquisaSatisfacao?: { ativo: boolean; horasDepois?: number; pedirAvaliacao?: boolean };
  /** Cobrança por Pix (código copia e cola gerado pelo Brave) e controle de pagamentos. */
  pix?: { ativo: boolean; chave: string; nome: string; cidade: string; sinalPercentual?: number };
  /** Link público para o cliente agendar sozinho. */
  agendamentoOnline?: {
    ativo: boolean;
    slug: string;
    servicos?: string[];
    antecedenciaHoras?: number;
    diasAFrente?: number;
    exigirSinal?: boolean;
    mensagem?: string;
  };
}

/** Aviso importante registrado pelo servidor (o resto das notificações é calculado na tela). */
export interface Alerta {
  id: ID;
  tipo: "reclamacao" | "urgente" | "problema" | "duvida" | "online";
  titulo: string;
  texto: string;
  quando: string;
  conversationId?: ID;
  clientId?: ID;
  resolvido?: boolean;
}

/* ---------------- Certificados ---------------- */

export type CertChave = "nome" | "curso" | "data" | "cargaHoraria" | "instrutor" | "local" | "codigo" | "livre";

/** Texto posicionado sobre a imagem limpa (x/y em % do centro do texto; tamanho em % da altura). */
export interface CertField {
  id: ID;
  chave: CertChave;
  rotulo: string;
  textoFixo?: string; // para “livre” ou prefixos como “Certificamos que”
  x: number;
  y: number;
  tamanho: number;
  largura: number; // largura máxima em % (quebra linha)
  cor: string;
  fonte: string;
  negrito: boolean;
  italico?: boolean;
  alinhar: "left" | "center" | "right";
  maiusculas?: boolean;
  /** Espaço entre letras, em fração do tamanho (ex.: 0.3 para títulos espaçados). */
  espacamento?: number;
}

export interface CertImage { caminho: string; nome: string; tipo: string; tamanho: number; dataUrl?: string }

export interface CertTemplate {
  id: ID;
  nome: string; // ex.: “Primeiro furo – bebê menina”
  cursoPadrao: string;
  cargaHorariaPadrao?: string;
  instrutorPadrao?: string;
  localPadrao?: string;
  fundo?: CertImage; // imagem limpa (sem os textos)
  exemplo?: CertImage; // como deve ficar (referência para posicionar)
  /** Logo opcional por cima do fundo: pode ser incluída ou removida em cada emissão. */
  logo?: CertLogo;
  campos: CertField[];
  criadoEm: string;
}

export interface CertLogo { img: CertImage; x: number; y: number; largura: number; padrao: boolean }

export interface CertIssued {
  id: ID;
  modeloId: ID;
  clientId?: ID;
  nome: string;
  valores: Partial<Record<CertChave, string>> & Record<string, string>;
  codigo: string;
  emitidoEm: string;
  emitidoPor: string;
}

export interface CertSettings { ativo: boolean; modelos: CertTemplate[]; emitidos: CertIssued[] }
