// BraveCRM · WhatsApp por QR Code (como o WhatsApp Web), um processo sempre ligado (Vercel Daemon).
// • Mantém uma sessão por empresa que pediu a conexão.
// • Grava o QR no banco (a tela de Canais mostra), registra mensagens recebidas e envia a fila do CRM.
// • A sessão fica CIFRADA no banco (AES-256-GCM) para não precisar escanear de novo após reinícios.
// Atenção: usa o protocolo do WhatsApp Web (não oficial). Use com conversas reais, sem disparos em massa.
import http from "node:http";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import pino from "pino";
import makeWASocket, { BufferJSON, DisconnectReason, initAuthCreds, makeCacheableSignalKeyStore, proto, Browsers, fetchLatestBaileysVersion, isLidUser, normalizeMessageContent, downloadMediaMessage } from "@whiskeysockets/baileys";

const clean = (v) => (v ?? "").replace(/[^\x21-\x7E]/g, "");
const SB_URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
const SB_KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const TOKEN = clean(process.env.CRM_SERVER_TOKEN);
const APP_URL = clean(process.env.APP_URL) || "http://localhost:3100";
const KEY = Buffer.from(clean(process.env.ENCRYPTION_KEY), "base64");
const log = pino({ level: process.env.LOG_LEVEL || "warn" });
const info = (...a) => console.log(new Date().toISOString(), ...a);

if (!SB_URL || !SB_KEY || !TOKEN || KEY.length !== 32) {
  console.error("Configuração ausente (Supabase, CRM_SERVER_TOKEN ou ENCRYPTION_KEY).");
  process.exit(1);
}

/* ---------------- utilidades ---------------- */
async function rpc(fn, args = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: TOKEN, ...args }),
    signal: AbortSignal.timeout(20_000),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
function enc(texto) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", KEY, iv);
  const out = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return `${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${out.toString("base64")}`;
}
function dec(v) {
  const [iv, tag, data] = String(v).split(".");
  const d = createDecipheriv("aes-256-gcm", KEY, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_FILE = 50 * 1024 * 1024;
const storageHeaders = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "x-crm-server-token": TOKEN };
const objectUrl = (path) => `${SB_URL}/storage/v1/object/crm-chat-media/${path.split("/").map(encodeURIComponent).join("/")}`;

async function uploadFile(path, buffer, type, upsert = false) {
  const response = await fetch(objectUrl(path), { method: "POST", headers: { ...storageHeaders, "Content-Type": type, "x-upsert": String(upsert) }, body: buffer, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Não foi possível guardar a mídia (${response.status}).`);
}

async function readLimited(stream, limit = MAX_FILE) {
  const chunks = []; let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) { stream.destroy?.(); throw new Error("O arquivo excede o limite de tamanho."); }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function incomingMedia(msg, company, sock) {
  const content = normalizeMessageContent(msg.message);
  const media = content?.imageMessage || content?.videoMessage || content?.audioMessage || content?.documentMessage || content?.stickerMessage;
  if (!media) return null;
  if (Number(media.fileLength ?? 0) > MAX_FILE) throw new Error("Arquivo recebido acima de 50 MB.");
  const stream = await downloadMediaMessage(msg, "stream", {}, { logger: log, reuploadRequest: sock.updateMediaMessage });
  const buffer = await readLimited(stream);
  const type = media.mimetype || "application/octet-stream";
  const extension = type.startsWith("image/") ? type.split("/")[1] : type.startsWith("video/") ? "mp4" : type.startsWith("audio/") ? "ogg" : "bin";
  const name = media.fileName || `${tipoDe(content)}.${extension}`;
  const path = `${company}/received/${randomUUID()}/${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  await uploadFile(path, buffer, type);
  return { caminho: path, nome: name, tipo: type, tamanho: buffer.length };
}

const photoCache = new Map();
async function syncPhoto(company, ident, sock) {
  const cacheKey = `${company}:${ident}`;
  if (Date.now() - (photoCache.get(cacheKey) || 0) < 3600_000) return;
  photoCache.set(cacheKey, Date.now());
  try {
    const url = await sock.profilePictureUrl(jidPara(ident), "image", 4000);
    if (!url) return;
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !/(^|\.)(whatsapp\.net|fbcdn\.net)$/.test(parsed.hostname)) return;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok || !response.body) return;
    const buffer = await readLimited(response.body, 2 * 1024 * 1024);
    const path = `${company}/_avatars/${createHash("sha256").update(ident).digest("hex")}.jpg`;
    await uploadFile(path, buffer, "image/jpeg", true);
    await rpc("crm_server_chat_photo", { p_company: company, p_ident: ident, p_path: path });
  } catch { /* fotos podem estar indisponíveis por privacidade */ }
}

function requestReply(company, result) {
  if (!result?.conversationId || !result?.messageId) return;
  fetch(`${APP_URL}/api/whatsapp/auto`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-crm-server-token": TOKEN },
    body: JSON.stringify({ companyId: company, conversationId: result.conversationId, messageId: result.messageId }), signal: AbortSignal.timeout(65_000),
  }).then(async (response) => { const result = await response.json().catch(() => null); if (!response.ok || result?.ok === false) info("falha na solicitação de atendimento", response.status); }).catch(() => info("falha de rede no atendimento; recuperação automática pendente"));
}

const analisesRecentes = new Map();
function requestAnalysis(company, conversationId) {
  const chave = `${company}:${conversationId}`;
  clearTimeout(analisesRecentes.get(chave));
  // Junta mensagens picadas: analisa 8 s depois da última.
  analisesRecentes.set(chave, setTimeout(() => {
    analisesRecentes.delete(chave);
    fetch(`${APP_URL}/api/whatsapp/analisar`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-crm-server-token": TOKEN },
      body: JSON.stringify({ companyId: company, conversationId }), signal: AbortSignal.timeout(65_000),
    }).catch(() => info("falha de rede na análise da conversa"));
  }, 8000));
}

/** Campanhas e resumo diário (a regra fica no app; o worker só dá o “tique”). */
async function automacoes() {
  for (const [company, session] of sessoes) {
    if (session.status !== "conectado") continue;
    await fetch(`${APP_URL}/api/automacoes/tick`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-crm-server-token": TOKEN },
      body: JSON.stringify({ companyId: company }), signal: AbortSignal.timeout(55_000),
    }).catch(() => info("falha de rede nas automações"));
  }
}

/** Publicações agendadas (Instagram/Facebook saem no app) e status do WhatsApp (sai por aqui). */
let socialRodando = false;
async function social() {
  if (socialRodando) return;
  socialRodando = true;
  try {
    const r = await fetch(`${APP_URL}/api/social/tick`, { method: "POST", headers: { "Content-Type": "application/json", "x-crm-server-token": TOKEN }, body: "{}", signal: AbortSignal.timeout(290_000) });
    const j = await r.json().catch(() => null);
    for (const t of j?.whatsapp ?? []) {
      const s = sessoes.get(t.companyId);
      let ok = false, erro;
      try {
        if (!s?.sock || s.status !== "conectado") throw new Error("WhatsApp desconectado no momento da publicação.");
        let conteudo;
        if (t.midia) {
          const resp = await fetch(t.midia.url, { signal: AbortSignal.timeout(120_000) });
          if (!resp.ok || !resp.body) throw new Error("Mídia indisponível.");
          const buffer = await readLimited(resp.body);
          conteudo = t.midia.tipo.startsWith("video/") ? { video: buffer, caption: t.legenda || undefined, mimetype: t.midia.tipo } : { image: buffer, caption: t.legenda || undefined, mimetype: t.midia.tipo };
        } else conteudo = { text: t.legenda, backgroundColor: "#201D26", font: 1 };
        await s.sock.sendMessage("status@broadcast", conteudo, { statusJidList: t.jids, broadcast: true });
        ok = true;
      } catch (e) { erro = String(e?.message ?? e).slice(0, 200); }
      await fetch(`${APP_URL}/api/social/resultado`, { method: "POST", headers: { "Content-Type": "application/json", "x-crm-server-token": TOKEN }, body: JSON.stringify({ companyId: t.companyId, postId: t.postId, ok, erro }), signal: AbortSignal.timeout(30_000) }).catch(() => null);
      info(ok ? "status publicado" : `status falhou: ${erro}`, t.companyId);
    }
  } catch { info("falha de rede nas publicações"); }
  finally { socialRodando = false; }
}

function audioOgg(buffer) {
  return new Promise((resolve, reject) => {
    const process = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-vn", "-c:a", "libopus", "-f", "ogg", "pipe:1"], { stdio: ["pipe", "pipe", "ignore"] });
    const timeout = setTimeout(() => { process.kill(); reject(new Error("A conversão de áudio demorou demais.")); }, 45_000);
    const output = readLimited(process.stdout);
    process.on("error", () => { clearTimeout(timeout); reject(new Error("Conversor de áudio indisponível.")); });
    process.on("close", async (code) => { clearTimeout(timeout); if (code !== 0) { reject(new Error("Não foi possível converter o áudio.")); return; } try { resolve(await output); } catch (error) { reject(error); } });
    process.stdin.on("error", () => {}); process.stdin.end(buffer);
    output.catch(() => { process.kill(); });
  });
}

/* ---------------- estado de autenticação no banco ---------------- */
async function authState(company, credsCifradas) {
  let creds = initAuthCreds();
  if (credsCifradas) {
    try { creds = JSON.parse(dec(credsCifradas), BufferJSON.reviver); } catch { log.warn("credenciais ilegíveis; novo QR"); }
  }
  const keys = {
    async get(type, ids) {
      const nomes = ids.map((id) => `${type}-${id}`);
      const got = (await rpc("crm_server_wa_keys_get", { p_company: company, p_keys: nomes })) ?? {};
      const out = {};
      for (const id of ids) {
        const raw = got[`${type}-${id}`];
        if (!raw) continue;
        try {
          let v = JSON.parse(dec(raw), BufferJSON.reviver);
          if (type === "app-state-sync-key" && v) v = proto.Message.AppStateSyncKeyData.fromObject(v);
          out[id] = v;
        } catch { /* ignora chave corrompida */ }
      }
      return out;
    },
    async set(data) {
      const set = {};
      for (const type of Object.keys(data)) for (const id of Object.keys(data[type])) {
        const v = data[type][id];
        set[`${type}-${id}`] = v ? enc(JSON.stringify(v, BufferJSON.replacer)) : null;
      }
      if (Object.keys(set).length) await rpc("crm_server_wa_keys_set", { p_company: company, p_set: set });
    },
  };
  const saveCreds = () => rpc("crm_server_wa_update", { p_company: company, p_patch: { creds: enc(JSON.stringify(creds, BufferJSON.replacer)) } });
  return { state: { creds, keys }, saveCreds };
}

/* ---------------- sessões ---------------- */
const sessoes = new Map(); // company -> { sock, status, enviados:Set, parando }
let parando = false;

const textoDe = (m) => m?.conversation ?? m?.extendedTextMessage?.text ?? m?.imageMessage?.caption ?? m?.videoMessage?.caption
  ?? m?.documentMessage?.caption ?? m?.buttonsResponseMessage?.selectedDisplayText ?? m?.listResponseMessage?.title
  ?? m?.templateButtonReplyMessage?.selectedDisplayText ?? m?.ephemeralMessage?.message?.conversation
  ?? m?.ephemeralMessage?.message?.extendedTextMessage?.text ?? null;

function tipoDe(m) {
  if (!m) return "mensagem";
  if (m.imageMessage) return "imagem"; if (m.audioMessage) return "áudio"; if (m.videoMessage) return "vídeo";
  if (m.documentMessage) return "documento"; if (m.stickerMessage) return "figurinha"; if (m.locationMessage) return "localização";
  return "mensagem";
}

/** Identificador estável: telefone (só dígitos) quando houver; senão "lid:<id>". */
function identDe(key) {
  const jid = isLidUser(key.remoteJid) ? (key.remoteJidAlt || key.remoteJid) : key.remoteJid;
  const [user, server] = String(jid).split("@");
  const num = user.split(":")[0];
  return server === "lid" ? `lid:${num}` : num;
}
const jidPara = (ident) => ident.startsWith("lid:") ? `${ident.slice(4)}@lid` : `${ident.replace(/\D/g, "")}@s.whatsapp.net`;

/**
 * Endereço real no WhatsApp. No Brasil muitos números (ex.: RS) estão registrados SEM o 9 extra:
 * enviar para a versão “com 9” não dá erro, mas a mensagem não chega. Pergunta ao WhatsApp e guarda por 12 h.
 */
const jidCache = new Map();
async function jidDestino(sock, ident) {
  if (String(ident).startsWith("lid:")) return jidPara(ident);
  const num = String(ident).replace(/\D/g, "");
  const c = jidCache.get(num);
  if (c && Date.now() - c.em < 12 * 3600_000) return c.jid;
  const variantes = [num];
  if (/^55\d{2}9\d{8}$/.test(num)) variantes.push(num.slice(0, 4) + num.slice(5));
  else if (/^55\d{2}\d{8}$/.test(num)) variantes.push(`${num.slice(0, 4)}9${num.slice(4)}`);
  let jid = jidPara(num);
  try {
    const r = await sock.onWhatsApp(...variantes.map((v) => `${v}@s.whatsapp.net`));
    const ok = (r ?? []).find((x) => x.exists && x.jid);
    if (ok) jid = ok.jid;
    else info("número sem WhatsApp", `${num.slice(0, 4)}…${num.slice(-2)}`);
  } catch (e) { log.error(e); }
  jidCache.set(num, { jid, em: Date.now() });
  return jid;
}

async function iniciar(company, credsCifradas) {
  if (sessoes.has(company)) return;
  const s = { sock: null, status: "iniciando", enviados: new Set(), parando: false, chamadas: new Map() };
  sessoes.set(company, s);
  info("iniciando sessão", company);
  try {
    const { state, saveCreds } = await authState(company, credsCifradas);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    const sock = makeWASocket({
      version, logger: log, printQRInTerminal: false, browser: Browsers.ubuntu("Brave CRM"),
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, log) },
      markOnlineOnConnect: false, syncFullHistory: false, generateHighQualityLinkPreview: false,
    });
    s.sock = sock;
    sock.ev.on("creds.update", () => { saveCreds().catch((e) => log.error(e)); });

    sock.ev.on("connection.update", async (u) => {
      if (u.qr) {
        s.status = "qr";
        await rpc("crm_server_wa_update", { p_company: company, p_patch: { status: "qr", qr: u.qr, erro: null } }).catch(() => null);
      }
      if (u.connection === "open") {
        s.status = "conectado";
        const numero = String(sock.user?.id ?? "").split(":")[0].split("@")[0];
        info("conectado", company, numero.slice(0, 4) + "…");
        await rpc("crm_server_wa_update", { p_company: company, p_patch: { status: "conectado", qr: null, numero, nome: sock.user?.name ?? sock.user?.verifiedName ?? null, erro: null } }).catch(() => null);
      }
      if (u.connection === "close") {
        const code = u.lastDisconnect?.error?.output?.statusCode;
        sessoes.delete(company);
        if (s.parando || parando) return;
        if (code === DisconnectReason.loggedOut || code === 401 || code === 403) {
          info("sessão encerrada no celular", company);
          await rpc("crm_server_wa_update", { p_company: company, p_patch: { status: "desligado", desejado: "desligado", qr: null, creds: null, limpar: "true", erro: "A sessão foi encerrada no celular. Conecte de novo." } }).catch(() => null);
        } else {
          info("reconectando", company, code);
          await sleep(code === DisconnectReason.restartRequired ? 500 : 4000);
          const lista = await rpc("crm_server_wa_sessions").catch(() => []);
          const atual = (lista ?? []).find((x) => x.company === company);
          if (atual?.desejado === "ligado") iniciar(company, atual.creds).catch((e) => log.error(e));
        }
      }
    });

    // Chamadas de voz/vídeo: avisa a tela do Brave CRM (o atendimento continua no celular).
    sock.ev.on("call", async (calls) => {
      for (const c of calls ?? []) {
        try {
          if (c.isGroup) continue;
          const de = identDe({ remoteJid: c.from, remoteJidAlt: c.callerPn });
          const status = c.status === "offer" || c.status === "ringing" ? "tocando"
            : c.status === "accept" ? "atendida" : c.status === "reject" ? "recusada"
            : c.status === "timeout" || c.status === "terminate" ? "perdida" : null;
          if (!status) continue;
          if (status === "tocando") { s.chamadas.set(String(c.id), c.from); if (s.chamadas.size > 50) s.chamadas.delete(s.chamadas.keys().next().value); }
          await rpc("crm_server_wa_call", { p_company: company, p_call_id: String(c.id), p_de: de, p_nome: null, p_video: Boolean(c.isVideo), p_status: status });
        } catch (e) { log.error(e); }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      for (const msg of messages) {
        try {
          const jid = msg.key?.remoteJid ?? "";
          if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast" || jid.endsWith("@newsletter") || jid.endsWith("@broadcast")) continue;
          if (!msg.message || msg.message.protocolMessage || msg.message.reactionMessage) continue;
          if (msg.key.fromMe && s.enviados.has(msg.key.id)) continue; // enviada pelo CRM: já registrada
          if (type !== "notify" && !msg.key.fromMe) continue; // ignora histórico antigo
          const content = normalizeMessageContent(msg.message);
          let media = null;
          let mediaError = "";
          try { media = await incomingMedia(msg, company, sock); } catch { mediaError = `[${tipoDe(content)} indisponível no CRM — abra no WhatsApp para consultar]`; }
          const texto = textoDe(content) ?? (mediaError || (media ? "" : `[${tipoDe(content)} recebida]`));
          const ident = identDe(msg.key);
          const r = await rpc("crm_server_chat_receive", { p_company: company, p_canal: "whatsapp", p_ident: ident, p_nome: msg.pushName ?? "", p_texto: texto, p_external: msg.key.id, p_autor: msg.key.fromMe ? "humano" : "cliente", p_media: media });
          void syncPhoto(company, ident, sock);
          if (!msg.key.fromMe && r && !r.duplicate && r.iaAtiva) {
            requestReply(company, r);
          } else if (!msg.key.fromMe && r && !r.duplicate && r.conversationId) {
            requestAnalysis(company, r.conversationId); // IA desligada: só etiqueta o lead e detecta pedidos de horário
          }
        } catch (e) { log.error(e); }
      }
    });
  } catch (e) {
    sessoes.delete(company);
    console.error("falha ao iniciar", company, e?.message);
    await rpc("crm_server_wa_update", { p_company: company, p_patch: { status: "erro", erro: "Não foi possível iniciar a conexão. Tente de novo." } }).catch(() => null);
  }
}

async function parar(company, logout) {
  const s = sessoes.get(company);
  if (!s) return;
  s.parando = true;
  try { if (logout) await s.sock?.logout(); else s.sock?.end(undefined); } catch { /* já fechada */ }
  sessoes.delete(company);
}

/* ---------------- envio da fila ---------------- */
async function enviarFila() {
  for (const [company, s] of sessoes) {
    if (s.status !== "conectado" || !s.sock) continue;
    let itens = [];
    try { itens = (await rpc("crm_server_wa_take", { p_company: company })) ?? []; } catch (e) { log.error(e); continue; }
    for (const it of itens) {
      try {
        const messageId = `3EB0${createHash("sha256").update(`text:${company}:${it.id}`).digest("hex").slice(0, 28).toUpperCase()}`;
        s.enviados.add(messageId);
        const res = await s.sock.sendMessage(await jidDestino(s.sock, it.para), { text: it.texto }, { messageId });
        if (res?.key?.id) s.enviados.add(res.key.id);
        if (s.enviados.size > 5000) s.enviados = new Set([...s.enviados].slice(-1000));
        await rpc("crm_server_wa_done", { p_id: it.id, p_ok: true, p_external: res?.key?.id ?? null, p_erro: null });
        await sleep(400 + Math.random() * 600); // ritmo humano
      } catch (e) {
        await rpc("crm_server_wa_done", { p_id: it.id, p_ok: false, p_external: null, p_erro: String(e?.message ?? e).slice(0, 300) }).catch(() => null);
      }
    }
  }
}

async function sendMediaQueue() {
  for (const [company, session] of sessoes) {
    if (session.status !== "conectado" || !session.sock) continue;
    const items = await rpc("crm_server_chat_take", { p_company: company }).catch(() => []);
    for (const item of items) {
      try {
        const response = await fetch(objectUrl(item.anexo.caminho), { headers: storageHeaders, signal: AbortSignal.timeout(60_000) });
        if (!response.ok || !response.body) throw new Error("Arquivo indisponível.");
        let buffer = await readLimited(response.body);
        const type = item.anexo.tipo;
        let message;
        if (type.startsWith("image/") && type !== "image/svg+xml") message = { image: buffer, caption: item.texto, mimetype: type };
        else if (type.startsWith("video/")) message = { video: buffer, caption: item.texto, mimetype: type };
        else if (type.startsWith("audio/")) {
          const voice = /webm|ogg/.test(type);
          if (/webm/.test(type)) buffer = await audioOgg(buffer);
          message = { audio: buffer, mimetype: voice ? "audio/ogg; codecs=opus" : type, ptt: voice };
        } else message = { document: buffer, mimetype: type, fileName: item.anexo.nome, caption: item.texto };
        const messageId = `3EB0${item.id.replaceAll("-", "").toUpperCase()}`;
        session.enviados.add(messageId);
        const destino = await jidDestino(session.sock, item.para);
        const result = await session.sock.sendMessage(destino, message, { messageId });
        if (type.startsWith("audio/") && item.texto) {
          const captionId = `3EB0${createHash("sha256").update(`caption:${item.id}`).digest("hex").slice(0, 28).toUpperCase()}`;
          session.enviados.add(captionId);
          await session.sock.sendMessage(destino, { text: item.texto }, { messageId: captionId });
        }
        if (session.enviados.size > 5000) session.enviados = new Set([...session.enviados].slice(-1000));
        await rpc("crm_server_chat_done", { p_company: company, p_id: item.id, p_ok: true, p_external: result?.key?.id ?? null, p_error: null });
      } catch {
        await rpc("crm_server_chat_done", { p_company: company, p_id: item.id, p_ok: false, p_external: null, p_error: "Falha ao enviar o arquivo pelo WhatsApp." }).catch(() => null);
      }
    }
  }
}

async function recoverReplies() {
  for (const [company, session] of sessoes) {
    if (session.status !== "conectado") continue;
    const workspace = await rpc("crm_server_workspace", { p_company: company }).catch(() => null);
    const data = workspace?.data;
    if (!data) continue;
    for (const conversation of data.conversations.filter((item) => item.canal === "whatsapp")) {
      void syncPhoto(company, conversation.identificador, session.sock);
      const last = data.messages.filter((message) => message.conversationId === conversation.id && message.autor !== "sistema").at(-1);
      if (conversation.iaAutomatica && last?.autor === "cliente") requestReply(company, { conversationId: conversation.id, messageId: last.id });
    }
  }
}

/** Chamadas que a equipe recusou pela tela do Brave CRM. */
async function recusarChamadas() {
  if (!sessoes.size) return;
  const lista = await rpc("crm_server_wa_calls_recusar").catch(() => []);
  for (const x of lista ?? []) {
    const s = sessoes.get(x.company_id);
    if (!s?.sock) continue;
    try { await s.sock.rejectCall(x.call_id, s.chamadas.get(x.call_id) ?? jidPara(x.de)); } catch (e) { log.error(e); }
  }
}

/* ---------------- laço principal ---------------- */
async function sincronizar() {
  const lista = (await rpc("crm_server_wa_sessions")) ?? [];
  for (const x of lista) {
    if (x.desejado === "ligado" && !sessoes.has(x.company)) await iniciar(x.company, x.creds);
    if (x.desejado !== "ligado" && sessoes.has(x.company)) await parar(x.company, true);
  }
  // batimento: mostra na tela que o conector está ativo e corrige o status
  // (ex.: "Desconectar" e "Conectar" clicados rápido demais — a sessão continuou aberta e a tela ficava esperando um QR).
  for (const [company, s] of sessoes) {
    const patch = s.status === "conectado" && s.sock?.user
      ? { status: "conectado", qr: null, numero: String(s.sock.user.id ?? "").split(":")[0].split("@")[0], erro: null }
      : {};
    await rpc("crm_server_wa_update", { p_company: company, p_patch: patch }).catch(() => null);
  }
}

http.createServer((_, res) => { res.writeHead(200); res.end("ok"); }).listen(8080);

process.on("SIGTERM", async () => {
  parando = true;
  info("encerrando (SIGTERM)");
  for (const c of [...sessoes.keys()]) await parar(c, false);
  setTimeout(() => process.exit(0), 1500);
});

info("BraveCRM WhatsApp worker iniciado");
let ultimaSync = 0;
let ultimaRecuperacao = 0;
let ultimaAutomacao = 0;
let ultimaSocial = 0;
while (!parando) {
  try {
    if (Date.now() - ultimaSync > 5000) { await sincronizar(); ultimaSync = Date.now(); }
    if (Date.now() - ultimaAutomacao > 15_000) { ultimaAutomacao = Date.now(); void automacoes(); }
    if (Date.now() - ultimaSocial > 30_000) { ultimaSocial = Date.now(); void social(); }
    await recusarChamadas();
    await enviarFila();
    await sendMediaQueue();
    if (Date.now() - ultimaRecuperacao > 20_000) { ultimaRecuperacao = Date.now(); await recoverReplies(); }
  } catch (e) { console.error("ciclo:", e?.message); await sleep(3000); }
  await sleep(1500);
}
