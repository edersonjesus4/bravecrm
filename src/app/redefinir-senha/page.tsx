"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { I } from "@/components/icons";
import { useStore } from "@/lib/store";

/** Destino do link “Esqueci a senha”: o Supabase abre esta página já com a sessão de recuperação. */
export default function RedefinirSenha() {
  const s = useStore();
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [conf, setConf] = useState("");
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState(false);
  const [carregando, setCarregando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (senha.length < 8 || !/\d/.test(senha) || !/[a-zA-Z]/.test(senha)) return setErro("Use ao menos 8 caracteres, com letras e números.");
    if (senha !== conf) return setErro("As senhas não conferem.");
    setCarregando(true);
    const r = await s.updatePassword(senha);
    setCarregando(false);
    if (r) return setErro(r);
    setOk(true);
    setTimeout(() => router.replace("/painel"), 1500);
  }

  return (
    <div className="login" style={{ gridTemplateColumns: "1fr" }}>
      <section className="login-form">
        <div style={{ width: "min(384px, 100%)" }}>
          <img src="/brand/assinatura-clara.svg" alt="Brave CRM" style={{ height: 34, marginBottom: 36 }} />
          {ok ? (
            <div role="status"><h1>Senha alterada.</h1><p className="muted" style={{ marginTop: 10 }}>Abrindo o painel…</p></div>
          ) : (
            <form onSubmit={salvar} noValidate>
              <div><h1>Nova senha</h1><p className="muted" style={{ marginTop: 10 }}>Escolha uma senha que você não usa em outro lugar.</p></div>
              <label className="field"><span>Nova senha</span>
                <div className="pw-wrap">
                  <input className="input" type={ver ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" autoFocus />
                  <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? "Ocultar senha" : "Mostrar senha"}>{ver ? <I.eyeOff size={20} /> : <I.eye size={20} />}</button>
                </div>
              </label>
              <label className="field"><span>Repita a senha</span><input className="input" type={ver ? "text" : "password"} value={conf} onChange={(e) => setConf(e.target.value)} autoComplete="new-password" /></label>
              {erro && <p className="field-error" role="alert">{erro}</p>}
              <button className="btn btn-primary" disabled={carregando}>{carregando ? "Salvando…" : "Salvar nova senha"}</button>
              <button type="button" className="link-btn" onClick={() => router.replace("/entrar")}>Voltar ao login</button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
