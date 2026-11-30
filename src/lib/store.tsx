"use client";
// Camada de dados. Dois modos:
// • PRODUÇÃO (variáveis do Supabase presentes): login pelo Supabase Auth e dados da empresa
//   gravados no banco por funções que validam membro, cargo e revisão (supabase/migrations/…_workspace.sql).
// • DEMONSTRAÇÃO (sem variáveis): dados fictícios no navegador (localStorage).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { agendarRetornos, moverParaAgendados, congelarItens, conflitos, dentroDoExpediente, pode, possiveisDuplicados, normalizarTelefone, uid, brl, type Permissao } from "./domain";
import { criarEmpresaDemo, criarEmpresaVizinha } from "./demo/seed";
import { REMOTE, sb } from "./supabase-browser";
import { conversationClient } from "./chat";
import { bloqueioNoHorario, textoConfirmacaoAgendamento } from "./agenda-rules";
import type { Cargo } from "./types";
import type {
  Appointment, AppointmentStatus, Canal, Client, CompanyData, Conversation, FollowUp, Member, Opportunity, Stage,
} from "./types";

const DB_KEY = "bravecrm-demo-v1";
const SESSION_KEY = "bravecrm-session";
const THEME_KEY = "bravecrm-theme";

interface DB { companies: Record<string, CompanyData> }
interface Session { email: string; companyId: string }

export interface Toast { id: string; texto: string; tipo?: "ok" | "err" }

function seedDB(): DB {
  const a = criarEmpresaDemo();
  const b = criarEmpresaVizinha();
  return { companies: { [a.company.id]: a, [b.company.id]: b } };
}

export class PermissionError extends Error {}
export class ConflictError extends Error {}
export class TrialExpiredError extends Error {}
const MSG_TESTE_FIM = "Seu período de teste terminou. Obrigado por conhecer o Brave CRM!";

type Mut = (d: CompanyData, me: Member) => void;

interface StoreValue {
  /** true = dados reais no Supabase; false = demonstração local. */
  remote: boolean;
  /** Há gravações em andamento no servidor. */
  saving: boolean;
  requestPasswordReset(email: string): Promise<void>;
  updatePassword(senha: string): Promise<string | null>;
  updateProfile(nome: string, whatsapp: string, foto: string): Promise<boolean>;
  setRole(userId: string, cargo: Cargo): Promise<void>;
  /** Cria o acesso de uma nova pessoa (Dono/Administrador). */
  addMember(input: { nome: string; email: string; cargo: Cargo; senha: string }): Promise<boolean>;
  removeMember(userId: string): Promise<void>;
  semEmpresa: { email: string; nome: string } | null;
  /** Administrador da plataforma (cria contas de teste) e prazo da conta de teste logada. */
  conta: { admin: boolean; testeExpiraEm: string | null };
  /** Cria um negócio para quem já está logado e ainda não tem nenhum. */
  createCompany(empresa: string, segmento: string, nome: string): Promise<void>;
  /** Cadastro aberto: cria a conta e um negócio novo e isolado. */
  signUp(input: { nome: string; empresa: string; segmento: string; email: string; senha: string }): Promise<"logado" | "confirmar">;
  /** Entrar/criar conta com o Google (OAuth do Supabase). Devolve mensagem de erro ou null (redireciona). */
  signInWithGoogle(): Promise<string | null>;
  /** Envia a resposta ao cliente pelo canal real (produção) ou registra localmente (demonstração). */
  sendToChannel(conversationId: string, texto: string): Promise<boolean>;
  /** Busca alterações do servidor agora (novas mensagens etc.). */
  refresh(): Promise<void>;
  ready: boolean;
  session: Session | null;
  me: Member | null;
  data: CompanyData | null;
  companies: { id: string; nome: string; cargo: string }[];
  theme: "light" | "dark";
  toasts: Toast[];
  setTheme(t: "light" | "dark"): void;
  toast(texto: string, tipo?: Toast["tipo"]): void;
  can(p: Permissao): boolean;
  /** Login de demonstração. Mensagem genérica em caso de falha. */
  login(email: string, senha: string, manter: boolean): Promise<boolean>;
  lookupMember(email: string): Promise<boolean>;
  /** Reautenticação para ações sensíveis (sem trocar a sessão). */
  reauth(senha: string): Promise<boolean>;
  logout(): void;
  switchCompany(id: string): void;
  resetDemo(): void;
  // ficha
  createClient(input: NewClientInput): Client | undefined;
  updateClient(id: string, patch: Partial<Client>, motivo?: string): void;
  archiveClient(id: string, arquivar: boolean): void;
  deleteClientForever(id: string): void;
  findDuplicates(whatsapp?: string, identificador?: string, ignorarId?: string): Client[];
  // funil
  moveOpportunity(opId: string, stageId: string, motivoPerda?: string): void;
  createOpportunity(clientId: string, serviceIds: string[], stageId?: string): void;
  /** Cliente perdido que se qualificou de novo: volta ao funil (1ª etapa) ou à carteira normal. */
  reativarPerdido(clientId: string, destino: "funil" | "carteira"): void;
  // agenda
  saveAppointment(input: AppointmentInput): Appointment;
  setAppointmentStatus(id: string, status: AppointmentStatus): void;
  // carteira
  addRecord(clientId: string, data: string | null, serviceIds: string[], valor: number): void;
  // follow-ups
  saveFollowUp(f: Partial<FollowUp> & { clientId: string; titulo: string; prazo: string }): void;
  toggleFollowUp(id: string): void;
  // chat
  sendMessage(conversationId: string, texto: string, autor: "humano" | "ia"): void;
  updateConversation(id: string, patch: Partial<Conversation>): void;
  /** Botão “Agendar este dia e hora” da conversa: cria a ficha se faltar, agenda e move no funil. */
  agendarSugestao(messageId: string, ignorarConflito?: boolean): "ok" | "conflito" | "erro";
  dispensarSugestao(messageId: string): void;
  /** Importação da planilha: cria fichas e unifica as duplicadas que o usuário aprovou. */
  importClients(novos: ImportRow[], unificar: { clientId: string; row: ImportRow }[]): void;
  simulateIncoming(canal: Canal): void;
  // configurações (mutação genérica com permissão e auditoria)
  mutate(perm: Permissao, acao: string, detalhes: string, fn: Mut, okMsg?: string): void;
}

export interface NewClientInput {
  nome: string;
  whatsapp?: string;
  nascimento?: string;
  identidade?: { canal: Canal; identificador: string };
  origem?: string;
  criarOportunidade?: boolean;
  stageId?: string;
  ultimoAtendimentoManual?: string;
}

export interface AppointmentInput {
  id?: string;
  clientId: string;
  inicio: string;
  serviceIds: string[];
  responsavelId?: string;
  observacao?: string;
  /** Mantém os itens já congelados quando só a data muda. */
  manterItens?: boolean;
  ignorarConflito?: boolean;
  /** Valor final ajustado à mão (ex.: perfuração + joia escolhida). */
  valorTotal?: number;
  /** Sem serviço escolhido (pedido vindo da conversa): agenda “Atendimento” de 60 min. */
  semServico?: boolean;
}

export interface ImportRow { nome: string; whatsapp?: string; email?: string; nascimento?: string; ultimoAtendimento?: string; notas?: string; etiquetas?: string[] }

const Ctx = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [theme, setThemeState] = useState<"light" | "dark">("light");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dbRef = useRef<DB | null>(null);
  dbRef.current = db;
  const [remoteCompanies, setRemoteCompanies] = useState<{ id: string; nome: string; cargo: string }[]>([]);
  /** Login válido, mas sem negócio vinculado (mostra a tela “Crie seu negócio”). */
  const [semEmpresa, setSemEmpresa] = useState<{ email: string; nome: string } | null>(null);
  const [saving, setSaving] = useState(0);
  const [conta, setConta] = useState<{ admin: boolean; testeExpiraEm: string | null }>({ admin: false, testeExpiraEm: null });
  const revRef = useRef(0);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);

  /** Carrega a lista de empresas e os dados da empresa escolhida (modo produção). */
  const loadRemote = useCallback(async (companyId?: string): Promise<boolean> => {
    const client = sb();
    const { data: u } = await client.auth.getUser();
    if (!u.user) { setDb({ companies: {} }); setSession(null); return false; }
    // Conta de teste: vencida → desconecta; ativa → guarda o prazo para o aviso e a saída automática.
    const { data: st } = await client.rpc("crm_trial_status");
    const status = st as { admin?: boolean; trial?: boolean; expiresAt?: string; expired?: boolean } | null;
    if (status?.trial && (status.expired || (status.expiresAt && new Date(status.expiresAt).getTime() <= Date.now()))) {
      await client.auth.signOut({ scope: "local" });
      setDb({ companies: {} }); setSession(null); setConta({ admin: false, testeExpiraEm: null });
      throw new TrialExpiredError(MSG_TESTE_FIM);
    }
    setConta({ admin: !!status?.admin, testeExpiraEm: status?.trial ? status.expiresAt ?? null : null });
    let { data: list, error: e1 } = await client.rpc("crm_list_companies");
    // Conta nova (cadastro aberto): cria o negócio informado no cadastro, com a pessoa como Dona.
    const meta = u.user.user_metadata as { empresa?: string; segmento?: string; nome?: string } | undefined;
    if (!e1 && !list?.length && meta?.empresa) {
      const { error: eC } = await client.rpc("crm_create_company", { p_empresa: meta.empresa, p_segmento: meta.segmento ?? "", p_nome: meta.nome ?? (u.user.email ?? "").split("@")[0] });
      if (eC) throw new Error(eC.message);
      await client.auth.updateUser({ data: { empresa: null } }).catch(() => null); // não recria em acessos futuros
      ({ data: list, error: e1 } = await client.rpc("crm_list_companies"));
    }
    if (e1) { setDb({ companies: {} }); setSession(null); throw new Error("Não foi possível carregar suas empresas."); }
    if (!list?.length) {
      // Conta válida sem nenhum negócio: mantém o login e leva para “Crie seu negócio”.
      setDb({ companies: {} }); setSession(null);
      setSemEmpresa({ email: (u.user.email ?? "").toLowerCase(), nome: meta?.nome ?? "" });
      return true;
    }
    setSemEmpresa(null);
    const ids = (list as { id: string }[]).map((x) => x.id);
    const salvo = localStorage.getItem("bravecrm-company") ?? "";
    const pick = companyId && ids.includes(companyId) ? companyId : ids.includes(salvo) ? salvo : ids[0]!;
    const { data: res, error: e2 } = await client.rpc("crm_load", { p_company: pick });
    if (e2 || !res) throw new Error(e2?.message ?? "Falha ao carregar a empresa.");
    revRef.current = Number(res.revision);
    localStorage.setItem("bravecrm-company", pick);
    setRemoteCompanies(list as { id: string; nome: string; cargo: string }[]);
    setDb({ companies: { [pick]: res.data as CompanyData } });
    setSession({ email: (u.user.email ?? "").toLowerCase(), companyId: pick });
    return true;
  }, []);

  // Modo produção: inicia pela sessão do Supabase e acompanha alterações de outras pessoas.
  useEffect(() => {
    if (!REMOTE) return;
    const t = (localStorage.getItem(THEME_KEY) as "light" | "dark" | null) ??
      (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setThemeState(t);
    (async () => {
      // "Manter conectado" desmarcado: a sessão termina quando o navegador fecha.
      if (localStorage.getItem("bravecrm-ephemeral") && !sessionStorage.getItem("bravecrm-ephemeral")) {
        await sb().auth.signOut({ scope: "local" });
        localStorage.removeItem("bravecrm-ephemeral");
      }
      try { await loadRemote(); } catch (e) {
        setDb({ companies: {} }); console.error(e);
        if (e instanceof TrialExpiredError && !location.search.includes("teste=fim")) location.href = "/entrar?teste=fim";
      }
    })();
    const poll = setInterval(async () => {
      const cur = dbRef.current;
      const id = cur && Object.keys(cur.companies)[0];
      if (!id || pendingRef.current > 0 || document.hidden) return;
      const { data: rev } = await sb().rpc("crm_revision", { p_company: id });
      if (typeof rev === "number" && rev > revRef.current && pendingRef.current === 0) {
        try { await loadRemote(id); } catch { /* tenta no próximo ciclo */ }
      }
    }, 15_000);
    return () => clearInterval(poll);
  }, [loadRemote]);

  useEffect(() => {
    if (REMOTE) return;
    let loaded: DB | null = null;
    try { loaded = JSON.parse(localStorage.getItem(DB_KEY) || "null"); } catch { /* ignora */ }
    if (!loaded?.companies) loaded = seedDB();
    setDb(loaded);
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY) || "null");
      if (s?.email) setSession(s);
    } catch { /* ignora */ }
    const t = (localStorage.getItem(THEME_KEY) as "light" | "dark" | null) ??
      (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setThemeState(t);
    // Sincroniza abas abertas (gravações simultâneas).
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_KEY && e.newValue) setDb(JSON.parse(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  // Fim do teste: desconecta sozinho no horário e leva para o login com o aviso.
  useEffect(() => {
    if (!conta.testeExpiraEm) return;
    const falta = new Date(conta.testeExpiraEm).getTime() - Date.now();
    const t = setTimeout(async () => {
      await sb().auth.signOut({ scope: "local" }).catch(() => null);
      setSession(null); setDb({ companies: {} }); setConta({ admin: false, testeExpiraEm: null });
      location.href = "/entrar?teste=fim";
    }, Math.max(0, Math.min(falta, 2_147_000_000)));
    return () => clearTimeout(t);
  }, [conta.testeExpiraEm]);

  const persist = useCallback((next: DB) => {
    dbRef.current = next;
    setDb(next);
    if (REMOTE) return; // dados reais nunca ficam guardados no navegador
    try { localStorage.setItem(DB_KEY, JSON.stringify(next)); } catch { /* cota */ }
  }, []);

  const toast = useCallback((texto: string, tipo: Toast["tipo"] = "ok") => {
    const id = uid("t");
    setToasts((t) => [...t, { id, texto, tipo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const data = db && session ? db.companies[session.companyId] ?? null : null;
  const me = data && session ? data.members.find((m) => m.email?.toLowerCase() === session.email) ?? null : null;

  const can = useCallback((p: Permissao) => pode(me?.cargo, p), [me]);

  /** Aplica uma mutação na empresa ativa, com checagem de permissão e auditoria. */
  const apply = useCallback(
    (perm: Permissao, fn: Mut, audit?: { acao: string; detalhes: string } | null, okMsg?: string) => {
      const cur = dbRef.current;
      if (!cur || !session) throw new PermissionError("Entre novamente para continuar.");
      const company = cur.companies[session.companyId];
      const member = company?.members.find((m) => m.email?.toLowerCase() === session.email);
      if (!company || !member) throw new PermissionError("Acesso à empresa indisponível.");
      if (!pode(member.cargo, perm)) throw new PermissionError("Seu cargo não permite esta ação.");
      const auditEntry = audit
        ? { id: uid("au"), companyId: company.company.id, quando: new Date().toISOString(), autor: member.nome, acao: audit.acao, detalhes: audit.detalhes }
        : null;
      const run = (base: CompanyData) => {
        const copy: CompanyData = structuredClone(base);
        fn(copy, member);
        if (auditEntry) copy.audit = [auditEntry, ...copy.audit.filter((a) => a.id !== auditEntry.id)];
        return copy;
      };
      const copy = run(company);
      persist({ companies: { ...cur.companies, [copy.company.id]: copy } });
      if (!REMOTE) { if (okMsg) toast(okMsg); return; }

      // Produção: grava no servidor em fila (uma por vez), com revisão para evitar sobrescrever outra pessoa.
      const companyId = copy.company.id;
      pendingRef.current++; setSaving((n) => n + 1);
      chainRef.current = chainRef.current.then(async () => {
        const save = async () => {
          const latest = dbRef.current?.companies[companyId];
          if (!latest) return { error: null as null | { code?: string; message: string }, data: null };
          // Enviamos só as entradas novas de auditoria (o servidor registra o autor real).
          const payload = { ...latest, audit: latest.audit.filter((a) => a.id.startsWith("au_")).slice(0, 20) };
          return sb().rpc("crm_save", { p_company: companyId, p_revision: revRef.current, p_data: payload });
        };
        let r = await save();
        if (r.error?.code === "PT409") {
          // Outra pessoa salvou antes: recarrega e reaplica esta alteração sobre os dados mais novos.
          const { data: fresh } = await sb().rpc("crm_load", { p_company: companyId });
          if (fresh) {
            revRef.current = Number(fresh.revision);
            try {
              const redo = run(fresh.data as CompanyData);
              persist({ companies: { [companyId]: redo } });
              r = await save();
            } catch (e) { r = { error: { message: (e as Error).message }, data: null }; }
          }
        }
        if (r.error) {
          toast(`Não foi possível salvar: ${r.error.message}`, "err");
          try { await loadRemote(companyId); } catch { /* mantém a tela */ }
        } else {
          revRef.current = Number(r.data);
          if (okMsg) toast(okMsg);
        }
      }).catch(() => toast("Sem conexão com o servidor. Verifique a internet.", "err"))
        .finally(() => { pendingRef.current--; setSaving((n) => n - 1); });
    },
    [persist, session, toast, loadRemote],
  );

  /** Executa e mostra o erro ao usuário. rethrow=true devolve o erro para o formulário tratar. */
  const safe = useCallback(<T,>(f: () => T, rethrow = false): T => {
    try { return f(); } catch (e) {
      if (!(rethrow && e instanceof ConflictError)) toast((e as Error).message, "err");
      if (rethrow) throw e;
      return undefined as T;
    }
  }, [toast]);

  const timeline = (d: CompanyData, clientId: string, autor: string, texto: string) => {
    d.timeline.unshift({ id: uid("tl"), companyId: d.company.id, clientId, quando: new Date().toISOString(), autor, texto });
  };

  const value: StoreValue = useMemo(() => {
    const stageName = (d: CompanyData, id: string) => d.stages.find((s) => s.id === id)?.nome ?? "—";
    const recalcUltimo = (d: CompanyData, clientId: string) => {
      const c = d.clients.find((x) => x.id === clientId);
      if (!c) return;
      const datas = d.records.filter((r) => r.clientId === clientId && r.data).map((r) => r.data as string).sort();
      c.ultimoAtendimento = datas.at(-1) ?? null;
    };

    return {
      remote: REMOTE,
      saving: saving > 0,
      async requestPasswordReset(email) {
        if (!REMOTE) { await new Promise((r) => setTimeout(r, 700)); return; }
        // Resposta igual exista ou não a conta (não revela cadastro).
        await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/redefinir-senha` }).catch(() => null);
      },
      async updatePassword(senha) {
        if (!REMOTE) return "Indisponível na demonstração.";
        const { error } = await sb().auth.updateUser({ password: senha });
        return error ? (error.message.includes("different") ? "Escolha uma senha diferente da anterior." : "Não foi possível alterar a senha. Peça um novo link.") : null;
      },
      async updateProfile(nome, whatsapp, foto) {
        if (!REMOTE) {
          safe(() => apply("perfil", (dd, m) => {
            const x = dd.members.find((y) => y.id === m.id)!;
            x.nome = nome.trim(); x.whatsapp = whatsapp || undefined; x.fotoUrl = foto || undefined;
          }, { acao: "Perfil atualizado", detalhes: nome }, "Perfil atualizado."));
          return true;
        }
        const { error } = await sb().rpc("crm_update_profile", { p_company: session!.companyId, p_nome: nome, p_whatsapp: whatsapp, p_foto: foto });
        if (error) { toast(error.message, "err"); return false; }
        await loadRemote(session!.companyId);
        toast("Perfil atualizado.");
        return true;
      },
      async setRole(userId, cargo) {
        if (!REMOTE) {
          safe(() => apply("equipe", (dd) => { dd.members.find((y) => y.id === userId)!.cargo = cargo; }, { acao: "Cargo alterado", detalhes: `${userId} → ${cargo}` }, "Cargo atualizado."));
          return;
        }
        const { error } = await sb().rpc("crm_set_role", { p_company: session!.companyId, p_user: userId, p_cargo: cargo });
        if (error) { toast(error.message, "err"); return; }
        await loadRemote(session!.companyId);
        toast("Cargo atualizado.");
      },
      ready: db !== null,
      session,
      me,
      data,
      theme,
      toasts,
      companies: REMOTE ? remoteCompanies : db && session
        ? Object.values(db.companies)
            .map((c) => ({ c, m: c.members.find((m) => m.email === session.email) }))
            .filter((x) => x.m)
            .map(({ c, m }) => ({ id: c.company.id, nome: c.company.nome, cargo: m!.cargo }))
        : [],
      setTheme(t) { setThemeState(t); localStorage.setItem(THEME_KEY, t); },
      toast,
      can,

      async lookupMember(email) {
        await new Promise((r) => setTimeout(r, 350));
        // Sempre retorna true para não revelar se o e-mail existe.
        return /.+@.+\..+/.test(email);
      },
      async login(email, senha, manter) {
        if (REMOTE) {
          let error: { code?: string; status?: number; message: string } | null = null;
          try { ({ error } = await sb().auth.signInWithPassword({ email: email.trim(), password: senha })); }
          catch (e) { error = { message: (e as Error).message }; }
          if (error) {
            // Só “credenciais inválidas” vira “e-mail ou senha incorretos”; o resto é falha de conexão.
            if (error.code === "invalid_credentials" || error.status === 400) return false;
            console.error("Falha no login:", error);
            throw new Error("Não foi possível falar com o servidor. Verifique a internet e tente de novo.");
          }
          if (manter) { localStorage.removeItem("bravecrm-ephemeral"); sessionStorage.removeItem("bravecrm-ephemeral"); }
          else { localStorage.setItem("bravecrm-ephemeral", "1"); sessionStorage.setItem("bravecrm-ephemeral", "1"); }
          try { return await loadRemote(); } catch (e) {
            if (e instanceof TrialExpiredError) throw e;
            toast((e as Error).message, "err"); await sb().auth.signOut({ scope: "local" }); return false;
          }
        }
        await new Promise((r) => setTimeout(r, 600));
        const cur = dbRef.current;
        const e = email.trim().toLowerCase();
        const comp = cur && Object.values(cur.companies).find((c) => c.members.some((m) => m.email === e));
        // Demonstração: senha "demo1234" para qualquer membro fictício.
        if (!comp || senha !== "demo1234") return false;
        const s = { email: e, companyId: comp.company.id };
        setSession(s);
        (manter ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(s));
        return true;
      },
      async reauth(senha) {
        if (REMOTE) {
          if (!session) return false;
          const { error } = await sb().auth.signInWithPassword({ email: session.email, password: senha });
          return !error;
        }
        await new Promise((r) => setTimeout(r, 500));
        return !!session && senha === "demo1234";
      },
      logout() {
        setSession(null);
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        if (REMOTE) { setDb({ companies: {} }); setSemEmpresa(null); void sb().auth.signOut({ scope: "local" }); }
      },
      async addMember(input) {
        if (!session) return false;
        if (!REMOTE) {
          safe(() => apply("equipe", (dd) => {
            if (dd.members.some((m) => m.email === input.email.toLowerCase())) throw new Error("Esta pessoa já faz parte da equipe.");
            dd.members.push({ id: uid("usr"), companyId: dd.company.id, nome: input.nome.trim(), email: input.email.trim().toLowerCase(), cargo: input.cargo, corAvatar: "#D7F465" });
          }, { acao: "Pessoa adicionada", detalhes: `${input.nome} (${input.cargo})` }, "Pessoa adicionada. Na demonstração a senha é demo1234."));
          return true;
        }
        // 1) Cria a conta no Supabase Auth com um cliente isolado (não troca a sua sessão).
        const { createClient } = await import("@supabase/supabase-js");
        const isolado = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
        const { error: e1 } = await isolado.auth.signUp({ email: input.email.trim(), password: input.senha, options: { data: { nome: input.nome.trim() }, emailRedirectTo: `${location.origin}/entrar` } });
        if (e1 && !/registered|exists/i.test(e1.message)) {
          toast(/password/i.test(e1.message) ? "Senha inicial fraca: use ao menos 8 caracteres com letras e números." : `Não foi possível criar a conta: ${e1.message}`, "err");
          return false;
        }
        // 2) Vincula à empresa com o cargo (checagem de Dono/Administrador no servidor).
        const { error: e2 } = await sb().rpc("crm_add_member", { p_company: session.companyId, p_email: input.email.trim(), p_nome: input.nome.trim(), p_cargo: input.cargo });
        if (e2) { toast(e2.message, "err"); return false; }
        await loadRemote(session.companyId);
        toast(`${input.nome.split(" ")[0]} foi adicionada à equipe.`);
        return true;
      },
      semEmpresa,
      conta,
      async createCompany(empresa, segmento, nome) {
        const { error } = await sb().rpc("crm_create_company", { p_empresa: empresa.trim(), p_segmento: segmento.trim(), p_nome: nome.trim() });
        if (error) throw new Error(error.message);
        await sb().auth.updateUser({ data: { empresa: null, nome: nome.trim() } }).catch(() => null);
        await loadRemote();
      },
      async signUp(input) {
        if (!REMOTE) throw new Error("O cadastro funciona na versão publicada.");
        const { data, error } = await sb().auth.signUp({
          email: input.email.trim(), password: input.senha,
          options: { data: { nome: input.nome.trim(), empresa: input.empresa.trim(), segmento: input.segmento.trim() }, emailRedirectTo: `${location.origin}/entrar` },
        });
        if (error) {
          if (/password/i.test(error.message)) throw new Error("Senha fraca: use ao menos 8 caracteres com letras e números.");
          if (/rate|seconds/i.test(error.message)) throw new Error("Muitas tentativas. Aguarde um minuto e tente de novo.");
          if (/not allowed|disabled/i.test(error.message)) throw new Error("Novos cadastros estão desativados no momento.");
          throw new Error("Não foi possível criar a conta. Tente novamente.");
        }
        // Sem sessão = o Supabase pediu confirmação por e-mail (mensagem neutra, não revela se já existia).
        if (!data.session) return "confirmar";
        localStorage.removeItem("bravecrm-ephemeral");
        await loadRemote();
        return "logado";
      },
      async signInWithGoogle() {
        if (!REMOTE) return "O login com Google funciona na versão publicada.";
        // Confere antes se o Google está ativado no Supabase (evita cair numa página de erro técnica).
        try {
          const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/[^\x21-\x7E]/g, "");
          const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").replace(/[^\x21-\x7E]/g, "");
          const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
          const j = await r.json();
          if (!j?.external?.google) return "O login com Google ainda não foi ativado. Entre com e-mail e senha por enquanto.";
        } catch { return "Sem conexão com o servidor. Verifique a internet."; }
        localStorage.removeItem("bravecrm-ephemeral");
        const { error } = await sb().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/entrar`, queryParams: { prompt: "select_account" } } });
        return error ? "Não foi possível abrir o login do Google. Tente novamente." : null;
      },
      async sendToChannel(conversationId, texto) {
        if (!REMOTE || !session) { safe(() => value.sendMessage(conversationId, texto, "humano")); return true; }
        try {
          const r = await fetch("/api/canais/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: session.companyId, conversationId, texto }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) { toast(j.error ?? "Não foi possível enviar.", "err"); return false; }
          await loadRemote(session.companyId);
          if (!j.enviado) toast("Canal não conectado: a mensagem ficou registrada só no CRM.");
          return true;
        } catch { toast("Sem conexão. A mensagem não foi enviada.", "err"); return false; }
      },
      async refresh() {
        if (!REMOTE || !session || pendingRef.current > 0) return;
        const { data: rev } = await sb().rpc("crm_revision", { p_company: session.companyId });
        if (typeof rev === "number" && rev > revRef.current && pendingRef.current === 0) await loadRemote(session.companyId).catch(() => null);
      },
      async removeMember(userId) {
        if (!session) return;
        if (!REMOTE) {
          safe(() => apply("equipe", (dd) => { dd.members = dd.members.filter((m) => m.id !== userId); }, { acao: "Acesso removido", detalhes: userId }, "Acesso removido."));
          return;
        }
        const { error } = await sb().rpc("crm_remove_member", { p_company: session.companyId, p_user: userId });
        if (error) { toast(error.message, "err"); return; }
        await loadRemote(session.companyId);
        toast("Acesso removido. O histórico feito por essa pessoa continua registrado.");
      },
      switchCompany(id) {
        if (REMOTE) {
          loadRemote(id).catch((e) => toast((e as Error).message, "err"));
          return;
        }
        if (!session || !db?.companies[id]?.members.some((m) => m.email === session.email)) {
          toast("Acesso à empresa indisponível.", "err");
          return;
        }
        const s = { ...session, companyId: id };
        setSession(s);
        const store = localStorage.getItem(SESSION_KEY) ? localStorage : sessionStorage;
        store.setItem(SESSION_KEY, JSON.stringify(s));
      },
      resetDemo() { persist(seedDB()); toast("Dados de demonstração restaurados."); },

      findDuplicates(whatsapp, identificador, ignorarId) {
        return data ? possiveisDuplicados(data.clients, { whatsapp, identificador, ignorarId }) : [];
      },

      createClient(input) {
        return safe(() => {
          const nome = input.nome.trim();
          if (nome.length < 2) throw new Error("Informe o nome completo.");
          let created!: Client;
          apply("editar", (d, m) => {
            const now = new Date().toISOString();
            const tel = input.whatsapp ? normalizarTelefone(input.whatsapp) : undefined;
            created = {
              id: uid("cl"), companyId: d.company.id, nome, whatsapp: tel, nascimento: input.nascimento || undefined,
              origem: input.origem, responsavelId: m.id, etiquetas: [],
              identidades: [
                ...(tel ? [{ canal: "whatsapp" as const, identificador: tel }] : []),
                ...(input.identidade && input.identidade.canal !== "whatsapp" ? [input.identidade] : []),
              ],
              notas: "", consentimentoMarketing: false, criadoEm: now, atualizadoEm: now, arquivado: false, ultimoAtendimento: null, ultimoAtendimentoManual: input.ultimoAtendimentoManual ?? null,
            };
            d.clients.unshift(created);
            if (input.criarOportunidade !== false) {
              const first = [...d.stages].sort((a, b) => a.ordem - b.ordem)[0];
              d.opportunities.unshift({
                id: uid("op"), companyId: d.company.id, clientId: created.id, stageId: input.stageId ?? first!.id,
                serviceIds: [], valor: 0, criadoEm: now, atualizadoEm: now, versao: 1, arquivada: false,
              });
            }
            timeline(d, created.id, m.nome, "Ficha criada");
          }, { acao: "Cliente cadastrado", detalhes: nome }, `${nome}: ficha criada.`);
          return created;
        });
      },

      updateClient(id, patch, motivo) {
        safe(() => apply("editar", (d, m) => {
          const c = d.clients.find((x) => x.id === id);
          if (!c) throw new Error("Ficha não encontrada.");
          const mudou = (Object.keys(patch) as (keyof Client)[]).filter((k) => JSON.stringify(c[k]) !== JSON.stringify(patch[k]));
          if (patch.whatsapp) patch.whatsapp = normalizarTelefone(patch.whatsapp);
          Object.assign(c, patch, { atualizadoEm: new Date().toISOString() });
          if (patch.whatsapp && !c.identidades.some((i) => i.canal === "whatsapp" && i.identificador === patch.whatsapp)) {
            c.identidades = [...c.identidades.filter((i) => i.canal !== "whatsapp"), { canal: "whatsapp", identificador: patch.whatsapp }];
          }
          if (mudou.length) timeline(d, id, m.nome, `Ficha editada (${mudou.join(", ")})${motivo ? ` — ${motivo}` : ""}`);
        }, { acao: "Ficha editada", detalhes: `${patch.nome ?? id}` }, "Ficha atualizada."));
      },

      archiveClient(id, arquivar) {
        safe(() => apply("editar", (d, m) => {
          const c = d.clients.find((x) => x.id === id);
          if (!c) return;
          c.arquivado = arquivar;
          d.opportunities.filter((o) => o.clientId === id).forEach((o) => (o.arquivada = arquivar));
          timeline(d, id, m.nome, arquivar ? "Ficha arquivada" : "Ficha restaurada");
        }, { acao: arquivar ? "Ficha arquivada" : "Ficha restaurada", detalhes: id },
        arquivar ? "Ficha arquivada. Você pode restaurá-la na Carteira." : "Ficha restaurada."));
      },

      deleteClientForever(id) {
        safe(() => apply("excluir_definitivo", (d) => {
          const c = d.clients.find((x) => x.id === id);
          d.clients = d.clients.filter((x) => x.id !== id);
          d.opportunities = d.opportunities.filter((x) => x.clientId !== id);
          d.appointments = d.appointments.filter((x) => x.clientId !== id);
          d.followUps = d.followUps.filter((x) => x.clientId !== id);
          d.records = d.records.filter((x) => x.clientId !== id);
          d.timeline = d.timeline.filter((x) => x.clientId !== id);
          d.conversations.forEach((cv) => { if (cv.clientId === id) cv.clientId = undefined; });
          if (c) d.audit.unshift({ id: uid("au"), companyId: d.company.id, quando: new Date().toISOString(), autor: "Sistema", acao: "Exclusão definitiva", detalhes: `${c.nome}: ficha, oportunidades, agendamentos, retornos e histórico removidos; conversas desvinculadas.` });
        }, null, "Ficha excluída definitivamente."));
      },

      createOpportunity(clientId, serviceIds, stageId) {
        safe(() => apply("editar", (d, m) => {
          const now = new Date().toISOString();
          const first = [...d.stages].sort((a, b) => a.ordem - b.ordem)[0]!;
          const valor = d.services.filter((s) => serviceIds.includes(s.id)).reduce((s, x) => s + x.preco, 0);
          d.opportunities.unshift({ id: uid("op"), companyId: d.company.id, clientId, stageId: stageId ?? first.id, serviceIds, valor, criadoEm: now, atualizadoEm: now, versao: 1, arquivada: false });
          timeline(d, clientId, m.nome, `Nova oportunidade em ${stageName(d, stageId ?? first.id)}`);
        }, null, "Oportunidade criada."));
      },

      reativarPerdido(clientId, destino) {
        safe(() => apply("editar", (d, m) => {
          const tipo = (id: string) => d.stages.find((s) => s.id === id)?.tipo;
          const perdas = d.opportunities.filter((o) => o.clientId === clientId && !o.arquivada && tipo(o.stageId) === "perda");
          if (!perdas.length) return;
          const agora = new Date().toISOString();
          if (destino === "funil") {
            const first = [...d.stages].sort((a, b) => a.ordem - b.ordem).find((s) => s.tipo === "aberta");
            const o = perdas.sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0]!;
            if (first) Object.assign(o, { stageId: first.id, motivoPerda: undefined, atualizadoEm: agora, versao: o.versao + 1 });
            perdas.filter((x) => x.id !== o.id).forEach((x) => (x.arquivada = true));
            timeline(d, clientId, m.nome, `Reativado: voltou ao funil em ${first?.nome ?? "primeira etapa"}`);
          } else {
            perdas.forEach((x) => { x.arquivada = true; x.atualizadoEm = agora; });
            timeline(d, clientId, m.nome, "Reativado: voltou para a carteira de clientes");
          }
        }, { acao: "Cliente reativado", detalhes: `${clientId} → ${destino}` }, destino === "funil" ? "Cliente voltou para o funil." : "Cliente voltou para a carteira."));
      },

      moveOpportunity(opId, stageId, motivoPerda) {
        safe(() => apply("editar", (d, m) => {
          const o = d.opportunities.find((x) => x.id === opId);
          const st = d.stages.find((s) => s.id === stageId);
          if (!o || !st) throw new Error("Oportunidade ou etapa não encontrada.");
          if (o.stageId === stageId) return;
          if (st.exigeMotivoPerda && !motivoPerda?.trim()) throw new Error("Informe o motivo da perda.");
          const de = stageName(d, o.stageId);
          o.stageId = stageId;
          o.motivoPerda = st.tipo === "perda" ? motivoPerda : undefined;
          o.atualizadoEm = new Date().toISOString();
          o.versao += 1;
          const dia = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
          timeline(d, o.clientId, m.nome, `Passou de ${de} para ${st.nome} em ${dia}${motivoPerda ? ` — motivo: ${motivoPerda}` : ""}${st.tipo === "perda" ? " · foi para Carteira › Perdidos" : ""}`);
          // Atendido/concluído no funil: retorno de cada serviço já fica agendado.
          if (st.tipo === "concluido") {
            const servicos: { serviceId?: string; nome: string }[] = o.serviceIds.map((id) => ({ serviceId: id, nome: d.services.find((s) => s.id === id)?.nome ?? "" })).filter((x) => x.nome);
            if (!servicos.length && o.interesseIa?.servico) servicos.push({ nome: o.interesseIa.servico });
            if (!servicos.length) servicos.push({ nome: "atendimento" });
            const n = agendarRetornos(d, o.clientId, servicos, null, d.clients.find((c) => c.id === o.clientId)?.responsavelId ?? m.id);
            if (n) timeline(d, o.clientId, m.nome, `Retorno agendado automaticamente (${n} ${n === 1 ? "follow-up" : "follow-ups"})`);
          }
        }, { acao: "Etapa alterada", detalhes: opId }));
      },

      saveAppointment(input) {
        return safe(() => {
          let saved!: Appointment;
          apply("editar", (d, m) => {
            const existing = input.id ? d.appointments.find((a) => a.id === input.id) : undefined;
            let itens = existing && input.manterItens ? existing.itens : congelarItens(d.services, input.serviceIds);
            if (!itens.length && input.semServico) itens = [{ serviceId: "avulso", nome: "Atendimento", preco: 0, duracaoMin: 60 }];
            if (!itens.length) throw new Error("Selecione ao menos um serviço.");
            if (input.valorTotal !== undefined && Number.isFinite(input.valorTotal) && input.valorTotal >= 0) {
              const dif = Math.round((input.valorTotal - itens.reduce((t, i) => t + i.preco, 0)) * 100) / 100;
              if (dif) { itens = itens.map((i) => ({ ...i })); const ult = itens[itens.length - 1]!; ult.preco = Math.max(0, Math.round((ult.preco + dif) * 100) / 100); }
            }
            const proposta = { id: input.id, inicio: input.inicio, itens, responsavelId: input.responsavelId };
            if (!input.ignorarConflito) {
              const c = conflitos(d.appointments, proposta);
              if (c.length) {
                const nome = d.clients.find((x) => x.id === c[0]!.clientId)?.nome ?? "outro cliente";
                throw new ConflictError(`Conflito de horário com ${nome}. Escolha outro horário ou confirme mesmo assim.`);
              }
              const bloq = bloqueioNoHorario(d.indisponibilidades, input.inicio, itens.reduce((t, i) => t + i.duracaoMin, 0), d.company.fuso || undefined);
              if (bloq) throw new ConflictError(`Horário bloqueado na agenda (${bloq.motivo}). Confirme para agendar mesmo assim.`);
              if (!dentroDoExpediente(d.availability, proposta)) throw new ConflictError("Fora do horário de atendimento configurado. Confirme para agendar mesmo assim.");
            }
            const quando = new Date(input.inicio).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
            if (existing) {
              const antes = new Date(existing.inicio).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
              Object.assign(existing, { inicio: input.inicio, itens, responsavelId: input.responsavelId, observacao: input.observacao, versao: existing.versao + 1 });
              saved = existing;
              if (antes !== quando) {
                timeline(d, input.clientId, m.nome, `Reagendado de ${antes} para ${quando}`);
                const lembrete = d.followUps.find((f) => f.appointmentId === existing.id && f.status === "pendente");
                if (lembrete) {
                  lembrete.prazo = new Date(new Date(input.inicio).getTime() - d.lembreteHorasAntes * 3_600_000).toISOString();
                  lembrete.titulo = `Enviar lembrete do atendimento de ${quando}`;
                }
              }
            } else {
              let op = d.opportunities.find((o) => o.clientId === input.clientId && !o.arquivada && ["aberta", "agendamento"].includes(d.stages.find((s) => s.id === o.stageId)?.tipo ?? ""));
              if (!op) {
                // Todo agendamento entra no funil: cria a oportunidade quando o cliente ainda não tem uma em aberto.
                const agora = new Date().toISOString();
                const first = [...d.stages].sort((a, b) => a.ordem - b.ordem)[0];
                if (first) { op = { id: uid("op"), companyId: d.company.id, clientId: input.clientId, stageId: first.id, serviceIds: [], valor: 0, criadoEm: agora, atualizadoEm: agora, versao: 1, arquivada: false }; d.opportunities.unshift(op); }
              }
              saved = { id: uid("ag"), companyId: d.company.id, clientId: input.clientId, opportunityId: op?.id, inicio: input.inicio, itens, status: "agendado", responsavelId: input.responsavelId, observacao: input.observacao, versao: 1 };
              d.appointments.push(saved);
              timeline(d, input.clientId, m.nome, `Agendou ${itens.map((i) => i.nome).join(" + ")} para ${quando}`);
              // Agendou: vai na hora para a etapa de agendados do funil.
              const mov = moverParaAgendados(d, input.clientId, itens.map((i) => i.serviceId).filter((x) => x !== "avulso"), itens.reduce((s, i) => s + i.preco, 0));
              if (mov) timeline(d, input.clientId, m.nome, mov);
              // Lembrete automático conforme a configuração da empresa.
              const lembrete = new Date(new Date(input.inicio).getTime() - d.lembreteHorasAntes * 3_600_000);
              d.followUps.push({ id: uid("fu"), companyId: d.company.id, clientId: input.clientId, titulo: `Enviar lembrete do atendimento de ${quando}`, prazo: lembrete.toISOString(), responsavelId: input.responsavelId ?? m.id, status: "pendente", criadoEm: new Date().toISOString(), appointmentId: saved.id });
            }
          }, { acao: input.id ? "Agendamento alterado" : "Agendamento criado", detalhes: input.clientId },
          input.id ? "Agendamento atualizado." : "Agendamento criado com lembrete.");
          return saved;
        }, true);
      },

      setAppointmentStatus(id, status) {
        safe(() => apply("editar", (d, m) => {
          const a = d.appointments.find((x) => x.id === id);
          if (!a) throw new Error("Agendamento não encontrado.");
          if (a.status === status) return;
          a.status = status; a.versao++;
          const nomes = a.itens.map((i) => i.nome).join(" + ");
          const valor = a.itens.reduce((s, i) => s + i.preco, 0);
          // Lembrete do agendamento deixa de fazer sentido ao concluir ou cancelar.
          if (status === "concluido" || status === "cancelado") {
            d.followUps.filter((f) => f.appointmentId === a.id && f.status === "pendente").forEach((f) => (f.status = "concluida"));
          }
          if (status === "concluido") {
            // Concluído antes do horário marcado → registra a data real (nunca no futuro).
            const data = new Date(a.inicio) > new Date() ? new Date().toISOString() : a.inicio;
            d.records.push({ id: uid("rc"), companyId: d.company.id, clientId: a.clientId, data, servicos: a.itens.map((i) => i.nome), valor, appointmentId: a.id });
            recalcUltimo(d, a.clientId);
            timeline(d, a.clientId, m.nome, `Realizou o procedimento ${nomes} por ${brl(valor)}`);
            const op = a.opportunityId ? d.opportunities.find((o) => o.id === a.opportunityId) : undefined;
            const stOk = d.stages.find((s) => s.tipo === "concluido");
            if (op && stOk && op.stageId !== stOk.id) {
              timeline(d, a.clientId, m.nome, `Passou de ${stageName(d, op.stageId)} para ${stOk.nome}`);
              op.stageId = stOk.id; op.atualizadoEm = new Date().toISOString(); op.versao++;
            }
            const n = agendarRetornos(d, a.clientId, a.itens.map((i) => ({ serviceId: i.serviceId, nome: i.nome })), data, a.responsavelId ?? m.id);
            if (n) timeline(d, a.clientId, m.nome, `Retorno agendado automaticamente (${n} ${n === 1 ? "follow-up" : "follow-ups"})`);
          } else {
            const txt = { agendado: "Agendamento reaberto", confirmado: "Agendamento confirmado", cancelado: "Agendamento cancelado" }[status];
            timeline(d, a.clientId, m.nome, `${txt}: ${nomes}`);
          }
        }, { acao: "Status do agendamento", detalhes: `${id} → ${status}` },
        status === "concluido" ? "Atendimento concluído e registrado na Carteira." : "Agendamento atualizado."));
      },

      addRecord(clientId, data, serviceIds, valor) {
        safe(() => apply("editar", (d, m) => {
          const nomes = d.services.filter((s) => serviceIds.includes(s.id)).map((s) => s.nome);
          if (!nomes.length) throw new Error("Selecione o serviço realizado.");
          d.records.push({ id: uid("rc"), companyId: d.company.id, clientId, data, servicos: nomes, valor });
          recalcUltimo(d, clientId);
          // Serviço registrado entra no funil: a oportunidade aberta vai para “concluído” (ou é criada já concluída).
          const agora = new Date().toISOString();
          const stOk = d.stages.find((s) => s.tipo === "concluido");
          const aberta = d.opportunities.find((o) => o.clientId === clientId && !o.arquivada && ["aberta", "agendamento"].includes(d.stages.find((s) => s.id === o.stageId)?.tipo ?? ""));
          if (stOk && aberta) {
            timeline(d, clientId, m.nome, `Passou de ${stageName(d, aberta.stageId)} para ${stOk.nome}`);
            Object.assign(aberta, { stageId: stOk.id, serviceIds, valor, atualizadoEm: agora, versao: aberta.versao + 1 });
          } else if (stOk) {
            d.opportunities.unshift({ id: uid("op"), companyId: d.company.id, clientId, stageId: stOk.id, serviceIds, valor, criadoEm: data ?? agora, atualizadoEm: agora, versao: 1, arquivada: false });
          }
          timeline(d, clientId, m.nome, `Realizou o procedimento ${nomes.join(" + ")} por ${brl(valor)}${data ? "" : " (data não registrada)"}`);
          // Atendimento recente (ou sem data): já deixa o retorno agendado.
          if (!data || Date.now() - new Date(data).getTime() < 60 * 86_400_000) {
            const n = agendarRetornos(d, clientId, serviceIds.map((id) => ({ serviceId: id, nome: d.services.find((s) => s.id === id)?.nome ?? "" })), data, m.id);
            if (n) timeline(d, clientId, m.nome, `Retorno agendado automaticamente (${n} ${n === 1 ? "follow-up" : "follow-ups"})`);
          }
        }, { acao: "Atendimento registrado", detalhes: clientId }, "Atendimento registrado na ficha."));
      },

      saveFollowUp(f) {
        safe(() => apply("editar", (d, m) => {
          if (f.id) {
            const x = d.followUps.find((y) => y.id === f.id);
            if (x) Object.assign(x, f);
          } else {
            d.followUps.push({ id: uid("fu"), companyId: d.company.id, status: "pendente", criadoEm: new Date().toISOString(), responsavelId: m.id, ...f });
            timeline(d, f.clientId, m.nome, `Follow-up criado: ${f.titulo}`);
            // Follow-up marcado pela equipe: o cliente vai para a etapa de agendados do funil.
            const mov = moverParaAgendados(d, f.clientId);
            if (mov) timeline(d, f.clientId, m.nome, mov);
          }
        }, null, "Follow-up salvo."));
      },

      toggleFollowUp(id) {
        safe(() => apply("editar", (d, m) => {
          const x = d.followUps.find((y) => y.id === id);
          if (!x) return;
          x.status = x.status === "pendente" ? "concluida" : "pendente";
          timeline(d, x.clientId, m.nome, `${x.status === "concluida" ? "Concluiu" : "Reabriu"} follow-up: ${x.titulo}`);
        }));
      },

      sendMessage(conversationId, texto, autor) {
        safe(() => apply("editar", (d, m) => {
          const cv = d.conversations.find((c) => c.id === conversationId);
          if (!cv) return;
          d.messages.push({ id: uid("ms"), companyId: d.company.id, conversationId, autor, autorNome: autor === "ia" ? "Assistente virtual" : m.nome, texto, criadoEm: new Date().toISOString() });
          cv.atualizadoEm = new Date().toISOString();
          cv.naoLidas = 0;
          if (autor === "humano") { cv.status = "humano"; cv.iaAutomatica = false; cv.responsavelId ??= m.id; }
        }));
      },

      updateConversation(id, patch) {
        safe(() => apply("editar", (d, m) => {
          const cv = d.conversations.find((c) => c.id === id);
          if (!cv) return;
          if (patch.status === "humano" && cv.status === "ia") {
            d.messages.push({ id: uid("ms"), companyId: d.company.id, conversationId: id, autor: "sistema", texto: `${m.nome} assumiu a conversa. Resposta automática pausada.`, criadoEm: new Date().toISOString() });
          }
          Object.assign(cv, patch);
        }));
      },

      agendarSugestao(messageId, ignorarConflito) {
        const d0 = dbRef.current && session ? dbRef.current.companies[session.companyId] : undefined;
        const msg = d0?.messages.find((x) => x.id === messageId);
        const conv = msg && d0?.conversations.find((c) => c.id === msg.conversationId);
        if (!d0 || !msg?.acao || !conv) { toast("Sugestão não encontrada.", "err"); return "erro"; }
        if (msg.acao.estado !== "pendente") return "ok";
        let clientId = conversationClient(d0.clients, conv)?.id;
        if (!clientId) {
          const tel = conv.canal === "whatsapp" && !conv.identificador.startsWith("lid:") ? conv.identificador : undefined;
          const c = value.createClient({ nome: conv.nomeExibicao || "Novo contato", whatsapp: tel, identidade: { canal: conv.canal, identificador: conv.identificador }, origem: conv.canal, criarOportunidade: true });
          if (!c) return "erro";
          clientId = c.id;
          safe(() => apply("editar", (d) => { const cv = d.conversations.find((x) => x.id === conv.id); if (cv) cv.clientId = clientId; }));
        }
        let ag: Appointment | undefined;
        try {
          ag = value.saveAppointment({ clientId, inicio: msg.acao.inicio, serviceIds: msg.acao.serviceIds, semServico: true, ignorarConflito, observacao: "Agendado pela conversa" });
        } catch (e) {
          return e instanceof ConflictError ? "conflito" : "erro";
        }
        if (!ag) return "erro";
        const agId = ag.id;
        safe(() => apply("editar", (d) => {
          const x = d.messages.find((y) => y.id === messageId);
          if (x?.acao) { x.acao.estado = "agendado"; x.acao.appointmentId = agId; }
        }));
        // A assistente avisa o cliente que o horário foi confirmado (depois que a agenda terminou de salvar).
        const texto = textoConfirmacaoAgendamento(d0, d0.clients.find((c) => c.id === clientId)?.nome ?? conv.nomeExibicao ?? "", msg.acao.inicio, msg.acao.serviceIds);
        void (async () => {
          for (let i = 0; i < 20 && pendingRef.current > 0; i++) await new Promise((r) => setTimeout(r, 500));
          if (!REMOTE || !session) { safe(() => value.sendMessage(conv.id, texto, "ia")); return; }
          const r = await fetch("/api/canais/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId: session.companyId, conversationId: conv.id, texto, autor: "ia" }) }).catch(() => null);
          const j = r ? await r.json().catch(() => ({})) : {};
          if (!r?.ok) toast(`Agendado, mas a confirmação não foi enviada ao cliente: ${j.error ?? "sem conexão"}.`, "err");
          else { toast("Agendado e confirmação enviada ao cliente."); await loadRemote(session.companyId).catch(() => null); }
        })();
        return "ok";
      },

      dispensarSugestao(messageId) {
        safe(() => apply("editar", (d) => {
          const x = d.messages.find((y) => y.id === messageId);
          if (x?.acao) x.acao.estado = "dispensado";
        }));
      },

      importClients(novos, unificar) {
        safe(() => apply("editar", (d, m) => {
          const agora = new Date().toISOString();
          for (const { clientId, row } of unificar) {
            const c = d.clients.find((x) => x.id === clientId);
            if (!c) continue;
            // Unificação: completa só o que está vazio na ficha existente (nada é apagado).
            if (!c.whatsapp && row.whatsapp) { c.whatsapp = normalizarTelefone(row.whatsapp); c.identidades.push({ canal: "whatsapp", identificador: c.whatsapp }); }
            if (!c.email && row.email) c.email = row.email;
            if (!c.nascimento && row.nascimento) c.nascimento = row.nascimento;
            if (row.ultimoAtendimento && (!c.ultimoAtendimentoManual || row.ultimoAtendimento > c.ultimoAtendimentoManual)) c.ultimoAtendimentoManual = row.ultimoAtendimento;
            if (row.notas) c.notas = c.notas ? `${c.notas}\n${row.notas}` : row.notas;
            if (row.etiquetas?.length) c.etiquetas = [...new Set([...c.etiquetas, ...row.etiquetas])];
            c.atualizadoEm = agora;
            timeline(d, c.id, m.nome, "Ficha unificada com dados da planilha importada");
          }
          for (const row of novos) {
            const tel = row.whatsapp ? normalizarTelefone(row.whatsapp) : undefined;
            const id = uid("cl");
            d.clients.unshift({
              id, companyId: d.company.id, nome: row.nome.trim().slice(0, 120), whatsapp: tel, email: row.email, nascimento: row.nascimento, origem: "Importação",
              responsavelId: m.id, etiquetas: row.etiquetas ?? [], identidades: tel ? [{ canal: "whatsapp", identificador: tel }] : [], notas: row.notas ?? "",
              consentimentoMarketing: false, criadoEm: agora, atualizadoEm: agora, arquivado: false, ultimoAtendimento: null, ultimoAtendimentoManual: row.ultimoAtendimento ?? null,
            });
            timeline(d, id, m.nome, "Ficha importada da planilha");
          }
        }, { acao: "Importação de contatos", detalhes: `${novos.length} novos, ${unificar.length} unificados` },
        `${novos.length} contato(s) importado(s)${unificar.length ? ` e ${unificar.length} unificado(s)` : ""}.`));
      },

      simulateIncoming(canal) {
        safe(() => apply("editar", (d) => {
          const nomes = { whatsapp: "+55 11 97777-0000", instagram: "@nova.cliente", facebook: "Cliente Facebook", tiktok: "@tiktok.lead" };
          const ident = canal === "whatsapp" ? "5511977770000" : nomes[canal];
          let cv = d.conversations.find((c) => c.canal === canal && c.identificador === ident);
          if (!cv) {
            const dup = possiveisDuplicados(d.clients, { whatsapp: canal === "whatsapp" ? ident : undefined, identificador: ident });
            cv = { id: uid("cv"), companyId: d.company.id, canal, identificador: ident, nomeExibicao: nomes[canal], clientId: dup[0]?.id, status: "aberta", naoLidas: 0, iaAutomatica: false, atualizadoEm: new Date().toISOString() };
            d.conversations.unshift(cv);
          }
          // Deduplicação: o mesmo externalId nunca é gravado duas vezes.
          const externalId = `sim_${canal}_${Math.floor(Date.now() / 10_000)}`;
          if (d.messages.some((x) => x.externalId === externalId)) return;
          d.messages.push({ id: uid("ms"), companyId: d.company.id, conversationId: cv.id, autor: "cliente", texto: "Olá! Gostaria de saber valores e horários disponíveis.", criadoEm: new Date().toISOString(), externalId });
          cv.naoLidas += 1; cv.status = "aguardando"; cv.atualizadoEm = new Date().toISOString();
        }, null, `Mensagem simulada recebida (${canal}).`));
      },

      mutate(perm, acao, detalhes, fn, okMsg) {
        safe(() => apply(perm, fn, { acao, detalhes }, okMsg ?? "Alterações salvas."));
      },
    };
  }, [db, session, me, data, theme, toasts, toast, can, apply, safe, persist, saving, remoteCompanies, loadRemote, semEmpresa, conta]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore fora do StoreProvider");
  return v;
}

/** Utilitário para componentes: oportunidade principal (mais recente, não arquivada). */
export function oportunidadeDe(d: CompanyData, clientId: string): Opportunity | undefined {
  return d.opportunities.filter((o) => o.clientId === clientId && !o.arquivada).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
}

export function etapasOrdenadas(d: CompanyData): Stage[] {
  return [...d.stages].sort((a, b) => a.ordem - b.ordem);
}
