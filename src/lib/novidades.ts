// Novidades exibidas numa janela quando a pessoa entra no sistema (uma vez por versão).
// REGRA DO PROJETO: toda atualização publicada ganha uma entrada nova NO TOPO desta lista,
// escrita em tom de melhoria, correção e ajuda, explicando em linguagem simples o que mudou e como usar.

export type TipoNovidade = "novo" | "melhoria" | "correcao";

export interface ItemNovidade { tipo: TipoNovidade; titulo: string; texto: string; onde?: string }
export interface Versao { id: string; data: string; titulo: string; resumo: string; itens: ItemNovidade[] }

export const NOVIDADES: Versao[] = [
  {
    id: "2026-11-29-ganho-perdido",
    data: "2026-11-29",
    titulo: "Ganho e Perdido direto no cartão do funil",
    resumo: "Feche ou descarte um contato com um clique e recupere os perdidos com campanhas.",
    itens: [
      { tipo: "novo", titulo: "Botões Ganho e Perdido", texto: "Cada cartão do funil tem Ganho (verde, venda finalizada) e Perdido (vermelho, desqualificado ou perdido, pedindo o motivo).", onde: "Funil comercial" },
      { tipo: "novo", titulo: "Botão Perdidos no funil", texto: "Ao lado de Cadastrar cliente, abre a lista de todos os perdidos, que saem do funil e ficam reunidos para você trabalhar.", onde: "Funil › Perdidos" },
      { tipo: "novo", titulo: "Excluir cobranças e recebimentos", texto: "Na Cobrança, a lixeira apaga uma cobrança de “A receber” ou um recebimento. Se for teste, dá para apagar também o atendimento, que sai dos números da Visão geral.", onde: "Cobrança" },
      { tipo: "melhoria", titulo: "Campanha para recuperar perdidos", texto: "No disparo em massa, use o filtro Perdidos para mandar uma campanha só para esses clientes.", onde: "Carteira › Campanhas › Filtro Perdidos" },
    ],
  },
  {
    id: "2026-11-29-pesquisa-carteira",
    data: "2026-11-29",
    titulo: "Pesquisa rápida na carteira",
    resumo: "Digite e o cliente aparece na hora, com botão para editar.",
    itens: [
      { tipo: "melhoria", titulo: "Pesquisar sem apertar Enter", texto: "Ao digitar nome ou telefone (com ou sem acento e pontuação), aparece uma lista com os clientes encontrados e o botão Editar ao lado de cada um.", onde: "Carteira › Pesquisar" },
    ],
  },
  {
    id: "2026-11-29-boas-vindas",
    data: "2026-11-29",
    titulo: "Boas-vindas automáticas no Instagram e Facebook",
    resumo: "A IA dá as boas-vindas e oferece seus serviços para quem comenta ou manda a primeira mensagem.",
    itens: [
      { tipo: "novo", titulo: "Boas-vindas a quem comenta", texto: "Quando alguém comenta num post, a IA manda uma mensagem privada no Direct ou Messenger dando as boas-vindas e oferecendo seus serviços.", onde: "Configurações › Canais › Boas-vindas automáticas" },
      { tipo: "novo", titulo: "Boas-vindas na primeira mensagem", texto: "Na primeira conversa, a resposta começa com a sua mensagem de boas-vindas. Cada pessoa recebe uma vez só.", onde: "Configurações › Canais" },
      { tipo: "melhoria", titulo: "Métricas liberadas", texto: "As permissões de estatísticas foram ativadas. Reconecte o Instagram e o Facebook em Canais para ver alcance e interações.", onde: "Redes e avaliações" },
    ],
  },
  {
    id: "2026-11-29-redes-avaliacoes",
    data: "2026-11-29",
    titulo: "Redes e avaliações: métricas do Instagram e Facebook + avaliações do Google",
    resumo: "Acompanhe alcance, interações e postagens, e responda avaliações do Google sem sair do Brave.",
    itens: [
      { tipo: "novo", titulo: "Métricas das redes", texto: "Alcance, visualizações, interações, curtidas, comentários, seguidores e as últimas postagens do Instagram e da Página do Facebook, em 7, 28 ou 90 dias.", onde: "Menu › Redes e avaliações" },
      { tipo: "novo", titulo: "Avaliações do Google", texto: "Conecte seu Perfil da Empresa, veja a nota, filtre as sem resposta ou com nota baixa e responda por aqui (com sugestão de resposta).", onde: "Configurações › Canais › Avaliações do Google" },
      { tipo: "novo", titulo: "Resumo na Visão geral", texto: "Nota do Google, avaliações sem resposta e alcance das redes aparecem no painel.", onde: "Visão geral" },
    ],
  },
  {
    id: "2026-11-29-remover-editar",
    data: "2026-11-29",
    titulo: "Remover de um lugar só, editar contato e ajustar valores",
    resumo: "Mais controle no funil, carteira, agenda, follow-ups e equipe.",
    itens: [
      { tipo: "novo", titulo: "Remover só daquele local", texto: "Tire um cliente do funil, da carteira, um follow-up ou cancele um agendamento sem mexer nos outros lugares. Na carteira, removidos ficam em “Arquivados” e podem ser restaurados.", onde: "Menu ⋮ do cartão, lixeira na carteira e nos follow-ups" },
      { tipo: "novo", titulo: "Editar contato", texto: "Edite os dados do cliente, inclusive a data do último serviço, para o contador de dias sem atendimento ficar certo.", onde: "Carteira (lápis) e menu ⋮ do cartão" },
      { tipo: "melhoria", titulo: "Valor do agendamento editável", texto: "Ajuste o valor combinado, por exemplo perfuração + a joia escolhida. No funil, clique no valor do cartão para alterar.", onde: "Agenda › agendamento" },
      { tipo: "melhoria", titulo: "Remover da equipe", texto: "Botão “Remover da equipe” para cada pessoa (exceto você mesmo).", onde: "Configurações › Empresa e equipe" },
    ],
  },
  {
    id: "2026-11-29-publicacoes",
    data: "2026-11-29",
    titulo: "Publicações: poste e agende nas redes direto do Brave",
    resumo: "Feed, Reels e Stories no Instagram, posts e Stories na Página do Facebook e status do WhatsApp — com calendário, prévia e legenda com IA.",
    itens: [
      { tipo: "novo", titulo: "Aba Publicações", onde: "Menu › Publicações", texto: "Escolha onde publicar (Instagram Feed, Reels ou Stories; Facebook Feed ou Stories; Status do WhatsApp), adicione fotos e vídeos, escreva a legenda e publique agora ou agende para o dia e hora que quiser." },
      { tipo: "novo", titulo: "Calendário e lista", onde: "Publicações", texto: "Veja tudo o que está agendado no calendário do mês, clique num dia para agendar e acompanhe o resultado de cada rede (publicado ou com erro, com o motivo). Duplique posts e tente de novo quando algo falhar." },
      { tipo: "novo", titulo: "Prévia de cada rede", onde: "Publicações › Nova publicação", texto: "Veja como o post fica no feed do Instagram, no Facebook e nos stories antes de publicar. Carrossel de até 10 fotos, e as fotos são ajustadas automaticamente para o formato aceito." },
      { tipo: "novo", titulo: "Legenda com IA e hashtags salvas", onde: "Publicações › Legenda", texto: "Conte a ideia do post e a IA escreve a legenda no tom escolhido, com chamada para ação e hashtags. Salve grupos de hashtags para usar de novo com um clique." },
    ],
  },
  {
    id: "2026-11-29-mascote-feminina-app",
    data: "2026-11-29",
    titulo: "Conheça a Brave e instale o app no celular",
    resumo: "Agora você escolhe quem te acompanha — o Brave ou a Brave — e pode instalar o Brave CRM no celular.",
    itens: [
      { tipo: "novo", titulo: "A Brave chegou", onde: "Meu perfil e configuração guiada", texto: "Escolha o mascote que te acompanha: masculino ou feminino. Ele aparece no tutorial, nas notificações, no painel e na tela de login." },
      { tipo: "melhoria", titulo: "Brave e Brave animados do mesmo jeito", onde: "Login e painel", texto: "Os dois mascotes sorriem, piscam, seguem o mouse com os olhos, tentam pegar o mouse quando ele chega perto, riem com cócegas e, se você ficar parado, aparecem com um balãozinho: “Bora!”. Os dois vestem a camiseta com a logo da Brave." },
      { tipo: "novo", titulo: "Login que te reconhece", onde: "Tela de login", texto: "Ao digitar seu e-mail, a tela de login já mostra o seu mascote." },
      { tipo: "novo", titulo: "Instalar o app no celular", onde: "Sua foto › Instalar o app no celular", texto: "No Android, o Brave instala com um toque. No iPhone, mostramos o passo a passo (Compartilhar › Adicionar à Tela de Início). No computador, aparece um QR Code para abrir no celular." },
    ],
  },
  {
    id: "2026-11-29-cobranca",
    data: "2026-11-29",
    titulo: "Cobrança: receba seus clientes por Pix, cartão e boleto",
    resumo: "Uma aba nova com tudo para receber: o que falta, o que entrou, cobranças avulsas e botão Cobrar em qualquer cliente.",
    itens: [
      { tipo: "novo", titulo: "Aba Cobrança", onde: "Menu › Cobrança (no celular, ícone no topo)", texto: "Veja quanto falta receber, o que está vencido, os sinais pendentes e o que entrou no mês. Envie a cobrança pelo WhatsApp com Pix, link de cartão e boleto em um clique, mostre o QR Code do Pix e marque “Recebi”." },
      { tipo: "novo", titulo: "Cobranças avulsas e mensalidades", onde: "Cobrança › Nova cobrança", texto: "Cobre produtos, mensalidades ou serviços fora da agenda. Marque “Repetir todo mês” e a próxima cobrança é criada sozinha ao receber. Dá para ativar o lembrete automático no dia do vencimento." },
      { tipo: "novo", titulo: "Cartão e boleto", onde: "Cobrança › Formas de pagamento", texto: "Cole o link de pagamento da sua conta (Mercado Pago, InfinitePay, PagSeguro, Stripe, Asaas…) para cartão e boleto. Ele vai junto em todas as cobranças." },
      { tipo: "novo", titulo: "Botão Cobrar em todo cliente", onde: "Funil, Agenda, Clientes, Follow-ups e ficha", texto: "Em qualquer cartão de cliente há um botão para ver o que está em aberto, enviar a cobrança ou criar uma cobrança rápida." },
      { tipo: "novo", titulo: "“O cliente realizou o pagamento?”", onde: "Agenda › Concluir atendimento", texto: "Ao concluir, o Brave pergunta se o cliente pagou: registre o valor e a forma na hora, ou conclua e envie a cobrança pelo WhatsApp." },
      { tipo: "melhoria", titulo: "Agendou, foi para Agendados", onde: "Funil", texto: "Quando o cliente entra na Agenda ou ganha um follow-up, ele vai na hora para a etapa de agendados do funil." },
    ],
  },
  {
    id: "2026-11-29-agendamento-pix-segmentos",
    data: "2026-11-29",
    titulo: "Agendamento online, Pix e o Brave do jeito do seu negócio",
    resumo: "Seus clientes agendam sozinhos por um link, você cobra sinal por Pix e o Brave se adapta a qualquer tipo de negócio.",
    itens: [
      { tipo: "novo", titulo: "Link de agendamento online", onde: "Configurações › Recursos", texto: "Uma página sua (ex.: seu-dominio/agendar/seu-negocio) onde o cliente escolhe serviço, dia e horário livre. Entra direto na Agenda e no Funil, você recebe uma notificação e o cliente recebe a confirmação no WhatsApp. Coloque na bio do Instagram!" },
      { tipo: "novo", titulo: "Cobrança por Pix e sinal", onde: "Configurações › Recursos e Agenda", texto: "Cadastre sua chave Pix e o Brave gera o código copia e cola com QR Code no valor certo. Peça sinal para garantir o horário, envie o Pix pela conversa e registre o que foi pago: cada agendamento mostra o total, o recebido e o que falta." },
      { tipo: "novo", titulo: "Para qualquer tipo de negócio", onde: "Configurações › Dados da empresa", texto: "Estética, saúde, agência de marketing, loja, cursos, serviços, consultoria… Escolha o tipo e ajuste os nomes (alunos, pacientes, produtos, reuniões). A IA passa a falar do seu jeito." },
      { tipo: "novo", titulo: "Configuração guiada", onde: "Primeiro acesso (ou sua foto › Configuração guiada)", texto: "Depois do tutorial, uma janela ajuda a configurar tudo em minutos: tipo de negócio, dados, serviços com preço, horário de atendimento, etapas do funil e canais." },
      { tipo: "melhoria", titulo: "Ícones com a cara do Brave", onde: "Configuração guiada e etiquetas", texto: "Os emojis deram lugar a ícones no traço da identidade visual do Brave. A configuração guiada também ganhou o botão “Pular e configurar depois” em todos os passos." },
      { tipo: "correcao", titulo: "Menus legíveis no celular", onde: "Topo no celular", texto: "O menu da sua foto e as notificações agora têm contraste certo nos temas claro e escuro." },
    ],
  },
  {
    id: "2026-11-29-recursos-tutorial",
    data: "2026-11-29",
    titulo: "Recursos novos, tutorial e notificações animadas",
    resumo: "Lembrete com confirmação, pesquisa de satisfação, relatórios, respostas rápidas, dados da empresa para a IA e um tutorial com o nosso mascote.",
    itens: [
      { tipo: "novo", titulo: "Dados da empresa", onde: "Configurações › Dados da empresa", texto: "Endereço, horários, formas de pagamento, estacionamento, diferenciais e mais. A IA usa essas informações para responder os clientes — o que ficar em branco ela não inventa." },
      { tipo: "novo", titulo: "Lembrete com confirmação", onde: "Configurações › Recursos", texto: "Antes do horário, o cliente recebe um lembrete no WhatsApp. Respondendo 1, o agendamento fica Confirmado na Agenda; respondendo 2, a equipe recebe um alerta para remarcar. Vem desligado: ligue quando quiser." },
      { tipo: "novo", titulo: "Pesquisa de satisfação", onde: "Configurações › Recursos", texto: "Depois do atendimento, o cliente dá uma nota de 0 a 10. Nota baixa vira alerta; nota 9 ou 10 recebe o link para avaliar no Google." },
      { tipo: "novo", titulo: "Relatórios", onde: "Menu › Relatórios", texto: "Origem dos clientes, conversão por canal, faturamento, ticket médio, taxa de retorno, serviços que mais faturam, ranking da equipe e satisfação (NPS)." },
      { tipo: "novo", titulo: "Respostas rápidas", onde: "Conversas", texto: "Digite / na conversa para escolher uma resposta pronta. Crie as suas em Configurações › Recursos." },
      { tipo: "novo", titulo: "Tutorial com o mascote", onde: "Sua foto › Tutorial", texto: "Um passo a passo rápido mostrando como usar o Brave. Aparece sozinho para contas novas e de teste." },
      { tipo: "melhoria", titulo: "Notificações mais vivas", onde: "Sino no topo", texto: "O sino balança quando chega algo importante, o mascote avisa e a janela tem abas Todas e Não lidas." },
      { tipo: "novo", titulo: "Backup e app no celular", onde: "Configurações › Recursos", texto: "Baixe uma cópia dos seus dados quando quiser e instale o Brave na tela inicial do celular, como um aplicativo." },
    ],
  },
  {
    id: "2026-11-29-whatsapp-nono-digito",
    data: "2026-11-29",
    titulo: "Mensagens do WhatsApp chegando para todos os números",
    resumo: "Corrigimos o envio para números registrados no WhatsApp sem o 9 extra (comum no RS e em outras regiões).",
    itens: [
      { tipo: "correcao", titulo: "Envio para números “sem o 9”", onde: "WhatsApp por QR Code", texto: "Antes de enviar, o Brave confere no WhatsApp o endereço certo de cada número. Respostas, campanhas, confirmações e o resumo diário passam a chegar também para quem tem o número registrado sem o 9." },
    ],
  },
  {
    id: "2026-11-29-resumo-menus",
    data: "2026-11-29",
    titulo: "Resumo diário completo e menus mais rápidos",
    resumo: "Você escolhe quem recebe o resumo do dia no WhatsApp, e o topo ganhou menus em cascata.",
    itens: [
      { tipo: "novo", titulo: "Resumo diário no WhatsApp", onde: "Configurações › Resumo diário", texto: "Escolha o horário e quem recebe. O resumo traz os alertas das Notificações, a agenda do dia, clientes com problema, clientes novos, desistências, retornos, conversas esperando resposta e as dúvidas que a IA não conseguiu responder. Use “Ver como fica hoje” e “Enviar um teste agora”." },
      { tipo: "correcao", titulo: "Aviso de número errado", onde: "Configurações › Resumo diário", texto: "Se o WhatsApp do seu perfil estiver faltando, com DDD errado ou for o mesmo número conectado ao Brave, a tela avisa — por isso alguns resumos não chegavam." },
      { tipo: "novo", titulo: "Dúvidas sem resposta da IA", onde: "Notificações", texto: "Quando a IA não sabe responder um cliente (Instagram, Facebook ou WhatsApp), a pergunta vira um aviso para a equipe — e entra no resumo do dia. Aproveite para completar a Base de conhecimento." },
      { tipo: "melhoria", titulo: "Notificações em cascata", onde: "Sino no topo", texto: "Clique no sino para ver as últimas notificações sem sair da tela, como nas redes sociais." },
      { tipo: "melhoria", titulo: "Menu da sua conta", onde: "Sua foto no topo", texto: "Clique na sua foto para ir ao perfil, configurações, equipe, resumo diário, novidades, trocar o tema ou sair." },
      { tipo: "melhoria", titulo: "Notificações no topo do menu", onde: "Menu lateral", texto: "A aba Notificações agora fica em primeiro lugar no menu." },
      { tipo: "melhoria", titulo: "Indisponibilidade na Agenda", onde: "Agenda", texto: "O botão “Indisponibilidade” abre direto na Agenda para cadastrar férias, folgas e compromissos." },
    ],
  },
  {
    id: "2026-11-29-acesso-por-convite",
    data: "2026-11-29",
    titulo: "Acesso por convite",
    resumo: "Por enquanto, novas contas só entram por convite da equipe Brave.",
    itens: [
      { tipo: "melhoria", titulo: "Cadastro fechado temporariamente", onde: "Tela de login", texto: "O botão “Criar conta grátis” saiu da tela de login. Quem já tem acesso continua entrando normalmente (com e-mail e senha ou com o Google). Para incluir alguém na sua equipe, use Configurações › Empresa e equipe." },
      { tipo: "melhoria", titulo: "Login com os destaques do Brave", onde: "Tela de login", texto: "O painel ao lado do login agora mostra, em rodízio, os principais diferenciais do Brave CRM, começando por um destaque diferente a cada visita." },
    ],
  },
  {
    id: "2026-11-29-notificacoes-chamadas",
    data: "2026-11-29",
    titulo: "Central de notificações, chamadas do WhatsApp e retornos automáticos",
    resumo: "Agora tudo o que precisa da sua atenção fica num lugar só, as chamadas aparecem na tela e os retornos se agendam sozinhos.",
    itens: [
      { tipo: "novo", titulo: "Notificações", onde: "Menu lateral › Notificações (e o sino no topo)", texto: "Pedidos de horário dos clientes, agenda do dia, tarefas atrasadas, clientes há mais de 30 dias sem serviço, conversas esperando resposta, chamadas perdidas, redes sociais desconectadas e alertas da IA. O número vermelho no sino mostra o que ainda não foi lido." },
      { tipo: "novo", titulo: "A IA avisa quando o cliente reclama", onde: "Notificações", texto: "Se o cliente demonstrar insatisfação, relatar um problema (como reação, dor ou resultado ruim) ou pedir urgência, a IA cria um alerta para a equipe agir rápido. Depois de resolver, clique em “Marcar como resolvido”." },
      { tipo: "novo", titulo: "Chamada recebida na tela", onde: "WhatsApp conectado por QR Code", texto: "Quando um cliente ligar (voz ou vídeo) no WhatsApp, aparece uma tela de chamada no Brave com o nome do cliente. Você pode recusar por ali ou atender no celular. Chamadas não atendidas ficam nas Notificações." },
      { tipo: "novo", titulo: "Botões de chamada de áudio e vídeo", onde: "Conversas › contato do WhatsApp", texto: "No topo da conversa há botões de telefone e câmera. Eles abrem o contato no seu WhatsApp (celular ou computador), onde a ligação é feita." },
      { tipo: "melhoria", titulo: "Confirmação automática para o cliente", onde: "Conversas", texto: "Ao clicar em “Agendar este dia e hora”, a assistente já envia ao cliente a confirmação com o dia, a hora e o serviço." },
      { tipo: "melhoria", titulo: "Todos os próximos retornos em ordem", onde: "Follow-ups › Todos e Visão geral › Fila de retornos", texto: "A nova aba “Todos” mostra todos os retornos pendentes, do vencido ao mais distante. No painel, a Fila de retornos também lista os próximos em ordem (clique em “Ver todos” para a lista completa)." },
      { tipo: "melhoria", titulo: "Retorno agendado sozinho", onde: "Follow-ups", texto: "Quando o atendimento é concluído na Agenda, registrado na ficha ou o cliente vai para “Atendido” no Funil, o Brave cria um follow-up de retorno para cada serviço, no prazo de retorno de cada um." },
    ],
  },
  {
    id: "2026-11-29-instagram-facebook",
    data: "2026-11-29",
    titulo: "Conexão do Instagram mais confiável",
    resumo: "Ajustamos a conexão do Instagram para encontrar sua conta mesmo quando a Meta usa o login para empresas.",
    itens: [
      { tipo: "novo", titulo: "Política de Privacidade e Exclusão de dados", onde: "seu-dominio/privacidade", texto: "Publicamos as páginas de Política de Privacidade e de Exclusão de dados, exigidas pela Meta para liberar as mensagens do Instagram e do Messenger de todos os seus clientes." },
      { tipo: "correcao", titulo: "WhatsApp por QR Code não fica mais esperando", onde: "Configurações › Canais", texto: "Se você desconectar e conectar o WhatsApp muito rápido, o Brave agora percebe que o celular continua conectado e mostra “Conectado” em vez de ficar esperando um QR Code." },
      { tipo: "correcao", titulo: "“Entrar com Facebook” sem travar", onde: "Configurações › Canais", texto: "O botão do Facebook não fica mais parado em “Aguardando a Meta…”. Agora ele abre a tela oficial da Meta; é só escolher sua Página e autorizar." },
      { tipo: "correcao", titulo: "Conta do Instagram encontrada pela Página", onde: "Configurações › Canais", texto: "Ao clicar em “Entrar com Instagram”, a janela da Meta agora pede também a Página do Facebook ligada ao Instagram. Marque as duas e autorize: o Brave encontra a conta e as mensagens do Direct passam a chegar nas Conversas." },
    ],
  },
  {
    id: "2026-11-28-entrar-com-instagram",
    data: "2026-11-28",
    titulo: "Conectar o Instagram ficou com um clique",
    resumo: "Acabaram os campos técnicos: para conectar o Instagram, basta entrar e autorizar.",
    itens: [
      { tipo: "melhoria", titulo: "Botão “Entrar com Instagram”", onde: "Configurações › Canais", texto: "Clique em “Entrar com Instagram”, faça login na sua conta profissional do Instagram e toque em autorizar. Pronto: as mensagens do Direct passam a chegar nas Conversas e você responde por aqui (a IA também). Não precisa de Página do Facebook nem de configurar nada." },
      { tipo: "correcao", titulo: "Sem configurações técnicas para você", onde: "Configurações › Canais", texto: "A tela “App da Meta” com IDs e chaves saiu do seu caminho — essa parte agora é feita uma única vez pela equipe Brave." },
    ],
  },
  {
    id: "2026-11-28-cartoes-perdidos-ia",
    data: "2026-11-28",
    titulo: "Cartões novos, aba Perdidos e IA trabalhando mais por você",
    resumo: "Reorganizamos como os contatos aparecem e deixamos a IA cuidar de mais etapas do atendimento, para nenhum cliente ficar esquecido.",
    itens: [
      { tipo: "novo", titulo: "Cartão do contato renovado", onde: "Funil, Carteira e Agenda", texto: "Cada contato mostra nome, valor (toque em “+ Valor” para preencher), de onde veio, etiquetas (adicione com o +), atalhos para conversa, WhatsApp, agendar e ligar/desligar a IA, além do tempo desde a última atualização, retornos feitos e um alerta quando algo está atrasado. No menu ⋮ ficam as demais ações." },
      { tipo: "novo", titulo: "Aba Perdidos na Carteira", onde: "Carteira › Perdidos", texto: "Quem é marcado como perdido sai do funil e fica guardado na aba Perdidos, com data e motivo. Dali você manda campanhas (há o filtro “Perdidos” na escolha dos contatos) e, se a pessoa voltar a ter interesse, toca em “Voltar ao funil” ou “Voltar à carteira”." },
      { tipo: "melhoria", titulo: "A IA move os leads no funil", onde: "Funil", texto: "Pela conversa, a IA avança o lead de etapa sozinha (por exemplo, para Contato feito ou Orçamento quando um valor é apresentado). Ela só avança — nunca marca como perdido ou concluído sem você." },
      { tipo: "novo", titulo: "Etiqueta “Novo”", onde: "Conversas, Funil e Carteira", texto: "Contatos que chegaram hoje, pelo WhatsApp ou pelas redes sociais, aparecem com a etiqueta verde “Novo”." },
      { tipo: "melhoria", titulo: "Ninguém fica sem resposta", onde: "Conversas", texto: "Se você assumiu uma conversa e o cliente escreveu e ficou mais de 30 minutos sem resposta, a IA volta a atender com uma resposta (e avisa na conversa). Você pode desligá-la de novo quando quiser." },
      { tipo: "novo", titulo: "A IA aprende com o seu site e redes", onde: "Configurações › Base de conhecimento", texto: "Cole o endereço do site, Instagram, Facebook ou Google Maps e toque em “Ler e aprender”. A IA lê o que estiver público (e o Instagram conectado pelo acesso oficial) e cria perguntas e respostas. Elas entram como Rascunho: revise e toque em “Aprovar”." },
      { tipo: "melhoria", titulo: "Instagram e Messenger mais completos", onde: "Configurações › Canais", texto: "Agora aparece o nome de quem escreve no Direct e no Messenger, quem comenta nos seus posts entra no funil para ser chamado, e o sistema avisa quando a Meta não permite responder (janela de 24 horas)." },
      { tipo: "melhoria", titulo: "Carteira em ordem alfabética", onde: "Carteira", texto: "Os clientes ficam sempre em ordem alfabética, em cartões ou em lista (troque no botão ao lado da busca)." },
    ],
  },
  {
    id: "2026-11-28-certificados-editaveis",
    data: "2026-11-28",
    titulo: "Certificados 100% editáveis",
    resumo: "Agora você muda qualquer texto do certificado e escolhe se a logo aparece ou não, sem precisar refazer o modelo.",
    itens: [
      { tipo: "novo", titulo: "Mude qualquer frase na hora de emitir", onde: "Certificados → Editar os textos deste certificado", texto: "Título, frases, texto principal, assinatura e cargo podem ser alterados só naquele certificado, sem mudar o modelo. Use {nome}, {curso}, {data} ou {instrutor} onde quiser que o valor entre sozinho. Se quiser voltar, toque em “Voltar aos textos do modelo”." },
      { tipo: "novo", titulo: "Logo opcional", onde: "Certificados", texto: "A logo virou um item separado: marque ou desmarque “Incluir a logo no certificado” em cada emissão. No modelo, você pode trocar a logo, mudar a posição e o tamanho, ou definir se ela aparece por padrão." },
      { tipo: "melhoria", titulo: "Espaço entre letras", onde: "Configurações → Certificados", texto: "Títulos como “CERTIFICADO” podem ter as letras mais espaçadas, deixando o visual mais elegante." },
    ],
  },
  {
    id: "2026-11-28-certificados-impressao",
    data: "2026-11-28",
    titulo: "Certificados mais bonitos na impressão",
    resumo: "Ajustamos o desenho dos certificados para que saiam iguais em qualquer aparelho e com ótima qualidade no papel.",
    itens: [
      { tipo: "melhoria", titulo: "Mesma aparência em todos os aparelhos", onde: "Certificados", texto: "Se o seu celular ou computador não tiver a fonte escolhida no modelo, o certificado usa automaticamente uma fonte bem parecida. Assim os nomes e textos não mudam de estilo de um aparelho para outro." },
    ],
  },
  {
    id: "2026-11-28-versao-leve",
    data: "2026-11-28",
    titulo: "Versão leve para aparelhos antigos",
    resumo: "Agora o Brave CRM também funciona em tablets e celulares mais antigos, como o iPad mini 1, para você acompanhar o dia de qualquer lugar.",
    itens: [
      { tipo: "novo", titulo: "Brave CRM em aparelhos antigos", onde: "seu-dominio/leve", texto: "Criamos uma versão leve, feita para navegadores antigos (como o do iPad mini 1). Quando o aparelho não consegue abrir a versão completa, ele é levado para a versão leve automaticamente. Você também pode abrir pelo link “Aparelho antigo? Use a versão leve”, na tela de login." },
      { tipo: "melhoria", titulo: "O essencial na palma da mão", texto: "Na versão leve você vê a agenda do dia, confirma, conclui ou cancela atendimentos e cria agendamentos. Também responde as conversas, liga ou desliga a IA, confirma pedidos de horário com “Agendar este dia e hora”, consulta as fichas dos clientes e move oportunidades no funil. Tudo é salvo nos mesmos dados da versão completa." },
    ],
  },
  {
    id: "2026-11-28-certificados",
    data: "2026-11-28",
    titulo: "Certificados, campanhas mais flexíveis e contas de teste",
    resumo: "Preparamos ferramentas para você emitir certificados em segundos, escolher exatamente quem recebe cada campanha e mostrar o Brave CRM para outras pessoas com segurança.",
    itens: [
      { tipo: "novo", titulo: "Emissão de certificados em PDF", onde: "Configurações → Certificados", texto: "Ative a opção, crie um modelo (ex.: “Primeiro furo – bebê menina” ou “Curso de automaquiagem”), envie a imagem limpa do certificado e um exemplo de como deve ficar. Depois é só arrastar os textos para o lugar. No novo item “Certificados” do menu, escolha o modelo, o cliente, a data e o curso: o PDF em A4 horizontal sai na hora, com código de autenticidade. Dá para emitir para uma turma inteira de uma vez e enviar pelo WhatsApp." },
      { tipo: "melhoria", titulo: "Você escolhe quem recebe cada campanha", onde: "Carteira → Campanhas", texto: "Agora aparece a lista completa dos seus clientes para marcar um a um, com busca e filtros (sem atendimento, leads quentes, etiquetas). Também dá para colar números novos com DDD separados por vírgula e salvar listas personalizadas para usar de novo." },
      { tipo: "melhoria", titulo: "Visual do painel", onde: "Visão geral", texto: "O mascote do quadro “Retornos de hoje” ficou inteiro, centralizado e em preto e branco, combinando com o cartão." },
      { tipo: "novo", titulo: "Agenda pela conversa e leads quentes ou frios", onde: "Conversas", texto: "A IA identifica se o lead está quente ou frio e coloca a etiqueta. Quando o cliente pede um dia e horário, aparece para a equipe o botão “Agendar este dia e hora” — com um clique o atendimento vai para a Agenda e para o Funil. Se o horário já estiver ocupado, a IA avisa o cliente e oferece outros horários livres." },
      { tipo: "novo", titulo: "Indisponibilidade, resumo das 8h e produção em reais", texto: "Cadastre férias e folgas na aba Indisponibilidade das Conversas. Todo dia às 8h, quem é da gestão recebe no WhatsApp um resumo do dia anterior e a agenda do dia. No painel, veja quanto foi produzido em reais semana a semana ou mês a mês." },
      { tipo: "correcao", titulo: "Envio de mensagens corrigido", onde: "Conversas", texto: "Resolvemos o aviso “Mensagem inválida” que aparecia em algumas contas ao responder pelo CRM. Suas mensagens voltam a sair normalmente." },
    ],
  },
];

export const ULTIMA = NOVIDADES[0]!;
