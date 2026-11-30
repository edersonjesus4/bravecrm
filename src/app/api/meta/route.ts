// Conexão pela janela da Meta: WhatsApp (QR Code da coexistência ou número novo) e Facebook/Instagram.
import { NextResponse } from "next/server";
import { z } from "zod";
import { decrypt, encrypt, webhookVerifyToken } from "@/lib/server/crypto";
import { GESTAO, userRole } from "@/lib/server/db";
import { requireUser, supabaseServer } from "@/lib/server/guard";
import { GRAPH, SECRET } from "@/lib/server/channels";
import { assinarPagina, concluirWhatsApp, listarPaginas, metaApp, type PaginaMeta } from "@/lib/server/meta";

export const maxDuration = 60;

function base(req: Request) { const u = new URL(req.url); return `${u.protocol}//${u.host}`; }

async function autorizar(companyId: string) {
  const auth = await requireUser();
  if (!auth.ok) return { erro: NextResponse.json({ error: auth.error }, { status: auth.status }) };
  const role = await userRole(companyId);
  if (!role || !GESTAO.includes(role)) return { erro: NextResponse.json({ error: "Conectar canais exige um cargo de gestão." }, { status: 403 }) };
  return { erro: null };
}

async function salvarSegredo(companyId: string, name: string, value: string | null) {
  const sb = await supabaseServer();
  const enc = value ? encrypt(value) : null;
  const { error } = await sb.rpc("crm_set_secret", { p_company: companyId, p_name: name, p_cipher: enc?.cipher ?? null, p_iv: enc?.iv ?? null, p_tag: enc?.tag ?? null, p_last4: value?.slice(-4) ?? null });
  if (error) throw new Error(error.message);
}

export async function GET(req: Request) {
  const companyId = new URL(req.url).searchParams.get("companyId") ?? "";
  if (!z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).safeParse(companyId).success) return NextResponse.json({ error: "Empresa inválida." }, { status: 400 });
  const a = await autorizar(companyId);
  if (a.erro) return a.erro;
  const app = await metaApp(companyId);
  const { data: admin } = await (await supabaseServer()).rpc("crm_is_platform_admin");
  return NextResponse.json({
    ready: app.ready, appId: app.appId, configWa: app.configWa, configPages: app.configPages, igPronto: app.igPronto, admin: Boolean(admin),
    igRedirect: `${base(req)}/api/meta/instagram/callback`,
    graphVersion: GRAPH.split("/").pop(),
    plataforma: Boolean(process.env.META_APP_ID),
    webhookMeta: { facebook: `${base(req)}/api/webhooks/facebook`, instagram: `${base(req)}/api/webhooks/instagram`, whatsapp: `${base(req)}/api/webhooks/whatsapp` },
    verifyTokenApp: (process.env.META_WEBHOOK_VERIFY_TOKEN ?? "").trim(),
    dominio: new URL(req.url).host,
  });
}

const Acao = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("app"), companyId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i), appSecret: z.string().trim().min(16).max(100) }),
  z.object({ acao: z.literal("whatsapp"), companyId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i), code: z.string().min(10).max(2000), wabaId: z.string().regex(/^\d{1,32}$/), phoneNumberId: z.string().regex(/^\d{1,32}$/).nullable(), coexistencia: z.boolean(), pin: z.string().regex(/^\d{6}$/).nullable() }),
  z.object({ acao: z.literal("paginas"), companyId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i), code: z.string().min(10).max(2000).optional(), accessToken: z.string().min(10).max(2000).optional() }),
  z.object({ acao: z.literal("escolher"), companyId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i), pacote: z.string().max(20000), pageId: z.string().regex(/^\d{1,32}$/), canal: z.enum(["facebook", "instagram"]) }),
]);

export async function POST(req: Request) {
  const b = Acao.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const a = await autorizar(b.data.companyId);
  if (a.erro) return a.erro;
  const { companyId } = b.data;
  try {
    if (b.data.acao === "app") {
      await salvarSegredo(companyId, SECRET.appSecret, b.data.appSecret);
      return NextResponse.json({ ok: true });
    }
    const app = await metaApp(companyId);
    if (!app.ready) return NextResponse.json({ error: "Configure primeiro o app da Meta (App ID e chave secreta)." }, { status: 400 });

    if (b.data.acao === "whatsapp") {
      const r = await concluirWhatsApp({
        app, code: b.data.code, wabaId: b.data.wabaId, phoneNumberId: b.data.phoneNumberId, coexistencia: b.data.coexistencia, pin: b.data.pin,
        webhookUrl: `${base(req)}/api/webhooks/whatsapp?c=${companyId}`, verifyToken: webhookVerifyToken(companyId),
      });
      await salvarSegredo(companyId, SECRET.whatsapp, r.token);
      return NextResponse.json({ ok: true, contaId: r.numero.id, rotulo: `${r.numero.verified_name ?? "WhatsApp"} · ${r.numero.display_phone_number ?? ""}`, pinGerado: r.pinGerado });
    }

    if (b.data.acao === "paginas") {
      if (!b.data.code && !b.data.accessToken) return NextResponse.json({ error: "Login da Meta não concluído." }, { status: 400 });
      const paginas = await listarPaginas(app, { code: b.data.code, accessToken: b.data.accessToken });
      if (!paginas.length) return NextResponse.json({ error: "Nenhuma Página foi autorizada. Abra de novo e marque a Página na janela da Meta." }, { status: 400 });
      // Os tokens voltam cifrados: o navegador só escolhe a Página, não consegue ler o token.
      const pacote = encrypt(JSON.stringify(paginas));
      return NextResponse.json({ ok: true, pacote: JSON.stringify(pacote), paginas: paginas.map((p) => ({ id: p.id, nome: p.nome, ig: p.ig ?? null })) });
    }

    // escolher
    const esc = b.data;
    const paginas = JSON.parse(decrypt(JSON.parse(esc.pacote))) as PaginaMeta[];
    const p = paginas.find((x) => x.id === esc.pageId);
    if (!p) return NextResponse.json({ error: "Página não encontrada na autorização." }, { status: 400 });
    if (b.data.canal === "instagram" && !p.ig) return NextResponse.json({ error: "Esta Página não tem uma conta profissional do Instagram ligada." }, { status: 400 });
    await assinarPagina(p.id, p.token);
    await salvarSegredo(companyId, b.data.canal === "facebook" ? SECRET.facebook : SECRET.instagram, p.token);
    return NextResponse.json(b.data.canal === "facebook"
      ? { ok: true, contaId: p.id, rotulo: `Página ${p.nome}` }
      : { ok: true, contaId: p.ig!.id, rotulo: `Instagram @${p.ig!.username ?? p.ig!.id}` });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
