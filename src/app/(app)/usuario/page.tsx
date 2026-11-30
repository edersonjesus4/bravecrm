"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { I } from "@/components/icons";
import { Avatar, Field } from "@/components/ui";
import { Novidades } from "@/components/novidades";
import { Sparkles } from "lucide-react";
import { EscolherMascote, useMascote, useSalvarMascote } from "@/components/mascote-pessoa";

export default function Usuario() {
  const s = useStore();
  const me = s.me!;
  const d = s.data!;
  const [nome, setNome] = useState(me.nome);
  const [whats, setWhats] = useState(me.whatsapp ?? "");
  const [foto, setFoto] = useState(me.fotoUrl ?? "");
  const [verNovidades, setVerNovidades] = useState(false);
  const tipoMascote = useMascote();
  const salvarMascote = useSalvarMascote();

  function onFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type) || f.size > 1_500_000) { s.toast("Use uma imagem PNG, JPG ou WEBP de até 1,5 MB.", "err"); return; }
    // Reduz a foto para 256 px (JPEG) antes de salvar.
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const lado = 256, c = document.createElement("canvas");
      const esc = Math.max(lado / img.width, lado / img.height);
      c.width = lado; c.height = lado;
      c.getContext("2d")!.drawImage(img, (lado - img.width * esc) / 2, (lado - img.height * esc) / 2, img.width * esc, img.height * esc);
      setFoto(c.toDataURL("image/jpeg", 0.82));
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (nome.trim().length < 2) return s.toast("Informe seu nome.", "err");
    // Cada pessoa edita somente os próprios dados.
    await s.updateProfile(nome, whats, foto);
  }

  return (
    <>
      <div className="page-head"><div><h1>Meu perfil</h1><p>Seus dados aparecem no Dashboard e nas conversas que você assume.</p></div><button type="button" className="btn btn-ghost" onClick={() => setVerNovidades(true)}><Sparkles size={16} /> Novidades</button></div>
      {verNovidades && <Novidades abrir onFechar={() => setVerNovidades(false)} />}
      <div className="grid g-main">
        <form className="card stack" onSubmit={salvar}>
          <div className="row" style={{ gap: 18 }}>
            <Avatar nome={nome} cor={me.corAvatar} foto={foto} size="lg" />
            <div className="stack" style={{ gap: 6 }}>
              <label className="btn btn-ghost btn-sm" style={{ width: "fit-content" }}>Trocar foto<input type="file" accept="image/png,image/jpeg,image/webp" onChange={onFoto} className="sr-only" /></label>
              {foto && <button type="button" className="link-btn small" style={{ color: "var(--danger)" }} onClick={() => setFoto("")}>Remover foto</button>}
            </div>
          </div>
          <Field label="Nome"><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
          <Field label="WhatsApp"><input className="input" value={whats} onChange={(e) => setWhats(e.target.value)} inputMode="tel" /></Field>
          <Field label="E-mail" hint="alterado pela autenticação"><input className="input" value={me.email} disabled /></Field>
          <button className="btn btn-primary" style={{ width: "fit-content" }}>Salvar perfil</button>
          <div style={{ marginTop: 8 }}>
            <b>Mascote que te acompanha</b>
            <p className="small muted" style={{ margin: "4px 0 10px" }}>Aparece no tutorial, nas notificações, no painel e na tela de login deste aparelho.</p>
            <EscolherMascote valor={tipoMascote} onChange={salvarMascote} />
          </div>
        </form>
        <section className="card">
          <h2>Empresa</h2>
          <dl className="kv" style={{ marginTop: 18 }}>
            <dt>Empresa</dt><dd>{d.company.nome}</dd>
            <dt>Segmento</dt><dd>{d.company.segmento}</dd>
            <dt>Cargo</dt><dd><span className="chip iris">{me.cargo}</span></dd>
            <dt>Fuso</dt><dd>{d.company.fuso}</dd>
          </dl>
          {s.can("servicos") && (
            <Link href="/configuracoes?aba=servicos" className="btn btn-dark" style={{ marginTop: 22 }}><I.money size={16} /> Gerenciar serviços e preços</Link>
          )}
          <button className="btn btn-ghost" style={{ marginTop: 12, marginLeft: 8 }} onClick={() => { s.logout(); location.href = "/entrar"; }}><I.exit size={16} /> Sair</button>
        </section>
      </div>
    </>
  );
}
