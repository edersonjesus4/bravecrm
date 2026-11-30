// Peças comuns da versão leve (somente HTML; nada depende de JavaScript no navegador).
import type { Contexto } from "@/lib/server/leve";

const MENU = [["/leve", "Início"], ["/leve/agenda", "Agenda"], ["/leve/conversas", "Conversas"], ["/leve/clientes", "Clientes"], ["/leve/funil", "Funil"]] as const;

export function Topo({ ctx, ativo }: { ctx: Contexto; ativo: string }) {
  return (
    <header className="lv-topo">
      <div className="lv-topo-linha">
        <div><a className="lv-marca" href="/leve">Brave<span>.</span></a><span className="lv-empresa">{ctx.data.company.nome}</span></div>
        <form method="post" action="/leve/acao"><input type="hidden" name="op" value="sair" /><button className="lv-btn leve pequeno" type="submit">Sair</button></form>
      </div>
      <nav className="lv-menu">
        {MENU.map(([href, rotulo]) => <a key={href} href={href} className={ativo === href ? "on" : ""}>{rotulo}</a>)}
      </nav>
    </header>
  );
}

export function Avisos({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = typeof sp.ok === "string" ? sp.ok : "";
  const erro = typeof sp.erro === "string" ? sp.erro : "";
  return <>{ok && <p className="lv-aviso ok">{ok}</p>}{erro && <p className="lv-aviso erro">{erro}</p>}</>;
}

export function Rodape({ ctx }: { ctx: Contexto }) {
  return (
    <footer className="lv-rodape">
      Versão leve para aparelhos antigos · {ctx.email}
      {ctx.empresas.length > 1 && (
        <form method="post" action="/leve/acao" style={{ marginTop: 10 }}>
          <input type="hidden" name="op" value="empresa" />
          <select name="companyId" defaultValue={ctx.companyId} aria-label="Trocar de empresa" style={{ maxWidth: 260, display: "inline-block", width: "auto" }}>{ctx.empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select>{" "}
          <button className="lv-btn leve pequeno" type="submit">Trocar</button>
        </form>
      )}
      <p style={{ marginTop: 10 }}><a href="/painel">Abrir a versão completa</a> (aparelhos atualizados)</p>
    </footer>
  );
}

/** Campos ocultos padrão de um formulário de ação (op + para onde voltar). */
export function Acao({ op, voltar, children }: { op: string; voltar: string; children?: React.ReactNode }) {
  return <><input type="hidden" name="op" value={op} /><input type="hidden" name="voltar" value={voltar} />{children}</>;
}
