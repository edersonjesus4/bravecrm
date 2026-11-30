"use client";
// Mascote do Brave CRM (personagem original, traço limpo com boné para trás).
// Segue o mouse com os olhos, pisca, boceja e cochila quando fica parado, ri com cócegas ao clicar,
// fecha os olhos enquanto a senha é digitada e reage ao resultado do login. Adapta-se ao tema claro/escuro.
import { useCallback, useEffect, useRef, useState } from "react";

export type EstadoExterno = "normal" | "senha" | "espiando" | "erro" | "sucesso" | "pensando";
type Humor = "normal" | "bocejo" | "sono" | "rindo" | "assustado";

const OLHO_E = { x: 168, y: 206 };
const OLHO_D = { x: 240, y: 206 };

const FALAS = ["Bora!", "Bora vender hoje?", "Psiu! Tô aqui.", "Tem cliente esperando resposta?", "Que tal conferir as notificações?", "Bora agendar alguém?", "Vamos nessa?", "Bora trazer cliente de volta?"];

export function Mascote({ estado = "normal", tamanho = 420, tipo = "m" }: { estado?: EstadoExterno; tamanho?: number; tipo?: "m" | "f" }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [mao, setMao] = useState<{ x: number; y: number; ox: number } | null>(null);
  const [fala, setFala] = useState<string | null>(null);
  const ultimaFala = useRef(0);
  const [olhar, setOlhar] = useState({ x: 0, y: 0 });
  const [inclinar, setInclinar] = useState(0);
  const [piscando, setPiscando] = useState(false);
  const [humor, setHumor] = useState<Humor>("normal");
  const [risadas, setRisadas] = useState<{ id: number; x: number; t: string }[]>([]);
  const ultimoMovimento = useRef(Date.now());
  const humorRef = useRef<Humor>("normal");
  humorRef.current = humor;

  const acordar = useCallback(() => {
    ultimoMovimento.current = Date.now();
    setFala(null);
    if (humorRef.current === "sono") { setHumor("assustado"); setTimeout(() => setHumor("normal"), 900); }
    else if (humorRef.current === "bocejo") setHumor("normal");
  }, []);

  // Olhos e cabeça seguem o mouse (ou o dedo).
  useEffect(() => {
    const mover = (ev: PointerEvent) => {
      acordar();
      const svg = svgRef.current;
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      const cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.5;
      const dx = ev.clientX - cx, dy = ev.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const forca = Math.min(1, dist / 380);
      setOlhar({ x: (dx / dist) * 7 * forca, y: (dy / dist) * 6 * forca });
      setInclinar(Math.max(-7, Math.min(7, dx / 70)));
      // Mouse chegou perto: tenta pegar com a mão (sem tapar o rosto).
      const perto = dist < Math.max(r.width, r.height) * 0.72;
      if (perto && dy > -r.height * 0.15) {
        const sx = ((ev.clientX - r.left) / r.width) * 410, sy = ((ev.clientY - r.top) / r.height) * 420;
        const ox = sx >= 205 ? 318 : 92, oy = 400;
        const vx = sx - ox, vy = sy - oy, len = Math.hypot(vx, vy) || 1, alcance = Math.min(len, 170);
        setMao({ x: ox + (vx / len) * alcance, y: Math.min(oy + 10, oy + (vy / len) * alcance), ox });
      } else setMao(null);
    };
    const sair = () => setMao(null);
    document.addEventListener("pointerleave", sair);
    const tecla = () => acordar();
    window.addEventListener("pointermove", mover);
    window.addEventListener("keydown", tecla);
    return () => { window.removeEventListener("pointermove", mover); window.removeEventListener("keydown", tecla); document.removeEventListener("pointerleave", sair); };
  }, [acordar]);

  // Parado um tempinho: balão de fala, como em história em quadrinhos.
  useEffect(() => {
    const t = setInterval(() => {
      const parado = Date.now() - ultimoMovimento.current;
      if (document.hidden || humorRef.current !== "normal") return;
      if (parado > 9_000 && Date.now() - ultimaFala.current > 22_000) {
        ultimaFala.current = Date.now();
        setFala(FALAS[Math.floor(Math.random() * FALAS.length)]!);
        setTimeout(() => setFala(null), 4_500);
      }
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Piscar natural (às vezes duas vezes seguidas).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const agenda = () => {
      t = setTimeout(() => {
        setPiscando(true);
        setTimeout(() => setPiscando(false), 130);
        if (Math.random() < 0.25) setTimeout(() => { setPiscando(true); setTimeout(() => setPiscando(false), 120); }, 260);
        agenda();
      }, 2200 + Math.random() * 3800);
    };
    agenda();
    return () => clearTimeout(t);
  }, []);

  // Parado por muito tempo: boceja (18 s) e depois cochila (32 s).
  useEffect(() => {
    const t = setInterval(() => {
      const parado = Date.now() - ultimoMovimento.current;
      const h = humorRef.current;
      if (h === "rindo" || h === "assustado") return;
      if (parado > 32_000 && h !== "sono") setHumor("sono");
      else if (parado > 18_000 && parado <= 32_000 && h === "normal") { setHumor("bocejo"); setTimeout(() => { if (humorRef.current === "bocejo") setHumor("normal"); }, 2600); }
    }, 1000);
    return () => clearInterval(t);
  }, []);

  function cocegas(ev: React.PointerEvent) {
    acordar();
    setHumor("rindo");
    const textos = ["haha", "hihi", "rsrs", "kkk", "hehe"];
    const r = svgRef.current?.getBoundingClientRect();
    const x = r ? ((ev.clientX - r.left) / r.width) * 100 : 50;
    const id = Date.now() + Math.random();
    setRisadas((l) => [...l.slice(-5), { id, x, t: textos[Math.floor(Math.random() * textos.length)]! }]);
    setTimeout(() => setRisadas((l) => l.filter((y) => y.id !== id)), 1400);
    clearTimeout((cocegas as unknown as { t?: ReturnType<typeof setTimeout> }).t);
    (cocegas as unknown as { t?: ReturnType<typeof setTimeout> }).t = setTimeout(() => setHumor("normal"), 1700);
  }

  // Estado final da expressão (externo tem prioridade sobre o humor, exceto risada).
  const exp: string = humor === "rindo" ? "rindo"
    : estado === "senha" ? "senha" : estado === "espiando" ? "espiando" : estado === "erro" ? "erro" : estado === "sucesso" ? "sucesso"
    : humor === "normal" && mao ? "alcancando" : humor;
  const olhosFechados = exp === "sono" || exp === "senha" || exp === "rindo" || exp === "sucesso" || exp === "bocejo" || piscando;
  const olharFinal = exp === "espiando" ? { x: 5, y: 4 } : exp === "erro" ? { x: 0, y: 5 } : estado === "pensando" ? { x: 5, y: -5 } : olhar;
  const inclinarFinal = exp === "sono" ? -9 : exp === "erro" ? -4 : exp === "rindo" ? 0 : inclinar;

  return (
    <div className={`mascote mascote-${exp}`} aria-hidden="true">
      <svg ref={svgRef} viewBox="0 0 410 420" width={tamanho} height={tamanho} onPointerDown={cocegas} style={{ maxWidth: "100%", height: "auto", cursor: "pointer", touchAction: "manipulation" }}>
        <defs>
          <radialGradient id="msc-sombra" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#000" stopOpacity=".35" /><stop offset="100%" stopColor="#000" stopOpacity="0" /></radialGradient>
        </defs>
        <ellipse cx="205" cy="408" rx="150" ry="10" fill="url(#msc-sombra)" />
        <g className="msc-corpo">
          {/* camiseta e pescoço */}
          <path className="msc-camisa" d="M70 420 C78 372 126 348 172 344 L240 344 C286 348 334 372 342 420 Z" />
          <path className="msc-pele" d="M178 312 L178 352 C190 364 222 364 234 352 L234 312 Z" />
          <path className="msc-linha" d="M178 314 L178 350 M234 314 L234 350" fill="none" />
          <path className="msc-gola" d="M170 346 C186 362 226 362 242 346" fill="none" />
          {/* logo da Brave no peito */}
          <text className="msc-logo" x="205" y="404" textAnchor="middle">Brave.</text>
        </g>
        <g className="msc-cabeca" style={{ transform: `rotate(${inclinarFinal}deg)`, transformOrigin: "205px 330px" }}>
          {tipo === "f" ? (
            <>
              {/* rabo de cavalo e cabelo comprido ondulado (atrás do rosto, caindo nos ombros) */}
              <path className="msc-cabelo msc-traco" d="M262 70 C278 42 324 38 342 62 C364 90 346 118 352 142 C358 168 340 184 346 210 C330 194 318 162 314 132 C310 104 290 84 262 70 Z" />
              <path className="msc-cabelo msc-traco" d="M206 56 C150 56 104 92 102 150 C100 190 84 206 92 236 C100 262 82 282 90 310 C98 338 84 356 96 384 C104 404 132 412 152 404 C160 380 168 350 176 322 L236 322 C244 350 252 380 262 404 C282 412 312 402 318 382 C330 356 314 338 322 310 C330 282 312 262 320 236 C328 206 312 190 310 150 C306 92 262 56 206 56 Z" />
              <ellipse className="msc-cabelo msc-traco" cx="278" cy="72" rx="13" ry="10" />
              {/* orelha direita aparecendo entre o cabelo */}
              <path className="msc-pele msc-traco" d="M292 208 C318 200 322 244 292 250" />
              <path className="msc-traco" d="M298 222 C304 226 302 236 296 238" fill="none" />
              {/* rosto */}
              <path className="msc-pele msc-traco" d="M120 172 C120 108 160 82 206 82 C256 82 292 114 292 172 L294 230 C294 292 254 330 206 330 C158 330 118 294 118 234 Z" />
              {/* franja: risca de lado, emoldurando o rosto */}
              <path className="msc-cabelo msc-traco" d="M118 176 C112 112 156 74 206 76 C260 78 298 110 296 170 C286 142 262 120 232 110 C226 132 208 148 182 156 C198 140 204 124 202 108 C170 122 140 144 118 176 Z" />
            </>
          ) : (
            <>
              {/* cabelo atrás das orelhas */}
              <path className="msc-cabelo" d="M114 170 C94 164 88 190 104 198 C90 206 98 228 116 226 Z" />
              <path className="msc-cabelo" d="M294 214 C314 220 318 244 302 252 C318 262 308 286 290 280 Z" />
              {/* orelhas */}
              <path className="msc-pele msc-traco" d="M120 208 C96 200 92 244 120 250" />
              <path className="msc-traco" d="M114 222 C108 226 110 236 116 238" fill="none" />
              <path className="msc-pele msc-traco" d="M292 208 C318 200 322 244 292 250" />
              <path className="msc-traco" d="M298 222 C304 226 302 236 296 238" fill="none" />
              {/* rosto */}
              <path className="msc-pele msc-traco" d="M120 172 C120 108 160 82 206 82 C256 82 292 114 292 172 L294 230 C294 292 254 330 206 330 C158 330 118 294 118 234 Z" />
              {/* boné para trás */}
              <path className="msc-bone msc-traco" d="M112 168 C108 96 156 60 206 60 C262 60 306 96 302 166 C268 146 146 146 112 168 Z" />
              <path className="msc-bone msc-traco" d="M290 150 C326 158 348 186 340 210 C322 206 304 190 292 178" />
              <path className="msc-furo" d="M176 128 C182 100 232 100 238 128 C226 122 188 122 176 128 Z" />
              <rect className="msc-fivela msc-traco" x="214" y="104" width="16" height="22" rx="4" />
            </>
          )}
          {/* sobrancelhas */}
          <path className={`msc-sobr ${exp}`} d="M146 172 C158 162 178 160 190 166" />
          <path className={`msc-sobr ${exp}`} d="M220 166 C234 160 254 162 266 172" />
          {/* olhos */}
          {olhosFechados ? (
            exp === "rindo" || exp === "sucesso" ? (
              <g className="msc-traco-grosso" fill="none">
                <path d="M154 210 C160 196 176 196 182 210" /><path d="M226 210 C232 196 248 196 254 210" />
              </g>
            ) : exp === "senha" ? (
              <g className="msc-traco-grosso" fill="none">
                <path d="M152 204 L184 208" /><path d="M224 208 L256 204" />
              </g>
            ) : (
              <g className="msc-traco-grosso" fill="none">
                <path d="M154 204 C162 214 176 214 184 204" /><path d="M224 204 C232 214 246 214 254 204" />
              </g>
            )
          ) : (
            <g style={{ transform: `translate(${olharFinal.x}px, ${olharFinal.y}px)`, transition: "transform .12s ease-out" }}>
              <ellipse className="msc-pupila" cx={OLHO_E.x} cy={OLHO_E.y} rx={exp === "assustado" ? 9 : 7.5} ry={exp === "assustado" ? 11 : 9.5} />
              <ellipse className="msc-pupila" cx={OLHO_D.x} cy={OLHO_D.y} rx={exp === "assustado" ? 9 : 7.5} ry={exp === "assustado" ? 11 : 9.5} />
              <circle className="msc-brilho" cx={OLHO_E.x + 2.5} cy={OLHO_E.y - 3.5} r="2.4" />
              <circle className="msc-brilho" cx={OLHO_D.x + 2.5} cy={OLHO_D.y - 3.5} r="2.4" />
            </g>
          )}
          {/* cílios (Brave) */}
          {tipo === "f" && !olhosFechados && <g className="msc-traco" fill="none"><path d="M156 198 L148 191" /><path d="M252 198 L260 191" /></g>}
          {/* nariz */}
          <path className="msc-traco" d="M208 196 C200 220 194 238 202 244 C208 248 218 246 222 240" fill="none" />
          {/* bochechas */}
          {(exp === "rindo" || exp === "sucesso") && <><ellipse className="msc-bochecha" cx="150" cy="248" rx="16" ry="9" /><ellipse className="msc-bochecha" cx="262" cy="248" rx="16" ry="9" /></>}
          {/* boca */}
          {exp === "bocejo" ? <ellipse className="msc-boca-aberta msc-bocejo" cx="210" cy="276" rx="15" ry="20" />
            : exp === "rindo" ? <path className="msc-boca-aberta" d="M170 258 C182 302 238 302 250 258 Z" />
            : exp === "sucesso" ? <path className="msc-boca-aberta" d="M176 262 C188 290 232 290 244 262 Z" />
            : exp === "erro" ? <path className="msc-traco-grosso" d="M184 284 C198 270 222 270 236 284" fill="none" />
            : exp === "assustado" ? <ellipse className="msc-boca-aberta" cx="210" cy="278" rx="9" ry="11" />
            : exp === "sono" ? <path className="msc-traco-grosso" d="M196 278 C204 284 216 284 224 278" fill="none" />
            : exp === "senha" ? <path className="msc-traco-grosso" d="M190 274 C202 282 220 282 230 272" fill="none" />
            : exp === "alcancando" ? <path className="msc-boca-aberta" d="M180 262 C192 286 228 286 240 262 Z" />
            : <path className="msc-traco-grosso" d="M182 268 C198 282 224 282 240 264" fill="none" />}
          {/* mãos tapando os olhos ao digitar a senha */}
          {(exp === "senha" || exp === "espiando") && (
            <g className={`msc-maos ${exp}`}>
              <path className="msc-pele msc-traco" d="M120 238 C118 206 140 186 168 188 C190 190 196 214 192 232 C186 246 140 250 120 238 Z" />
              <path className="msc-pele msc-traco" d={exp === "espiando" ? "M290 250 C292 222 270 206 246 210 C226 214 220 236 226 250 C234 262 278 262 290 250 Z" : "M290 238 C292 206 270 186 242 188 C220 190 214 214 218 232 C224 246 270 250 290 238 Z"} />
            </g>
          )}
        </g>
        {/* braço tentando pegar o mouse */}
        {mao && exp === "alcancando" && (
          <g className="msc-braco">
            <path d={`M${mao.ox} 404 Q${(mao.ox + mao.x) / 2} ${Math.max(mao.y, 340) + 10} ${mao.x} ${mao.y}`} className="msc-braco-contorno" fill="none" />
            <path d={`M${mao.ox} 404 Q${(mao.ox + mao.x) / 2} ${Math.max(mao.y, 340) + 10} ${mao.x} ${mao.y}`} className="msc-braco-pele" fill="none" />
            <circle className="msc-pele msc-traco" cx={mao.x} cy={mao.y} r="19" />
            <path className="msc-traco" d={`M${mao.x - 9} ${mao.y - 14} L${mao.x - 12} ${mao.y - 26} M${mao.x} ${mao.y - 17} L${mao.x} ${mao.y - 30} M${mao.x + 9} ${mao.y - 14} L${mao.x + 12} ${mao.y - 26}`} fill="none" />
          </g>
        )}
      </svg>
      {fala && <div className="msc-balao" role="status">{fala}</div>}
      {exp === "sono" && <div className="msc-zzz"><span>z</span><span>z</span><span>Z</span></div>}
      {risadas.map((r) => <span key={r.id} className="msc-risada" style={{ left: `${r.x}%` }}>{r.t}</span>)}
    </div>
  );
}
