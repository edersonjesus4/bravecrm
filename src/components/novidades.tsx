"use client";
// Janela “O que há de novo”: aparece ao entrar quando existe uma versão que a pessoa ainda não viu.
import { useEffect, useState } from "react";
import { NOVIDADES, type TipoNovidade, type Versao } from "@/lib/novidades";
import { useStore } from "@/lib/store";
import { MascoteDaPessoa } from "./mascote-pessoa";
import { Dialog } from "./ui";
import { Sparkles, Wrench, Wand2 } from "lucide-react";

const TIPO: Record<TipoNovidade, { rotulo: string; cls: string; Icone: typeof Sparkles }> = {
  novo: { rotulo: "Novo", cls: "nov-novo", Icone: Sparkles },
  melhoria: { rotulo: "Melhoria", cls: "nov-melhoria", Icone: Wand2 },
  correcao: { rotulo: "Correção", cls: "nov-correcao", Icone: Wrench },
};

const chave = (email: string) => `bravecrm-novidades:${email}`;

/** Abre sozinha para versões não vistas; também pode ser aberta pelo botão “Novidades”. */
export function Novidades({ abrir, onFechar }: { abrir?: boolean; onFechar?(): void }) {
  const s = useStore();
  const email = s.session?.email ?? "";
  const [pendentes, setPendentes] = useState<Versao[]>([]);

  useEffect(() => {
    if (!email) return;
    if (abrir) { setPendentes(NOVIDADES.slice(0, 3)); return; }
    const vistas = new Set<string>(JSON.parse(localStorage.getItem(chave(email)) || "[]"));
    // Mostra as versões novas (no máximo as 3 mais recentes, para não cansar).
    setPendentes(NOVIDADES.filter((v) => !vistas.has(v.id)).slice(0, 3));
  }, [email, abrir]);

  if (!pendentes.length) return null;
  const fechar = () => {
    localStorage.setItem(chave(email), JSON.stringify(NOVIDADES.map((v) => v.id)));
    setPendentes([]);
    onFechar?.();
  };
  const v = pendentes[0]!;
  const nome = s.me?.nome.split(" ")[0] ?? "";

  return (
    <Dialog wide onClose={fechar} title={<span className="row" style={{ gap: 12 }}><Sparkles size={22} /> Novidades no Brave CRM</span>}
      subtitle={`${nome ? `${nome}, ` : ""}${v.resumo}`}
      footer={<button className="btn btn-primary" onClick={fechar}>Entendi, vamos lá!</button>}>
      <div className="novidades">
        <div className="nov-mascote" aria-hidden="true"><MascoteDaPessoa estado="sucesso" tamanho={150} /></div>
        <div className="stack" style={{ gap: 6 }}>
          {pendentes.map((ver) => (
            <section key={ver.id} className="stack" style={{ gap: 10 }}>
              <div className="row between wrap"><h3>{ver.titulo}</h3><span className="small muted">{new Date(`${ver.data}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}</span></div>
              {ver.itens.map((it) => {
                const t = TIPO[it.tipo];
                return (
                  <article key={it.titulo} className={`nov-item ${t.cls}`}>
                    <span className="nov-ico"><t.Icone size={18} /></span>
                    <div>
                      <div className="row wrap" style={{ gap: 8 }}><span className="nov-tag">{t.rotulo}</span><b>{it.titulo}</b>{it.onde && <span className="small muted">· {it.onde}</span>}</div>
                      <p className="small" style={{ marginTop: 4, lineHeight: 1.55 }}>{it.texto}</p>
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
          <p className="small muted">Ficou alguma dúvida? Você pode rever estas novidades a qualquer momento em “Novidades”, no seu perfil.</p>
        </div>
      </div>
    </Dialog>
  );
}
