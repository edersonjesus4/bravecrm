// Versão leve do Brave CRM: páginas montadas no servidor que funcionam sem JavaScript,
// para aparelhos antigos (iPad mini 1 / iOS 9) que não rodam a versão completa.
import "./leve.css";

export const metadata = { title: "Versão leve" };

export default function LeveLayout({ children }: { children: React.ReactNode }) {
  return <div className="lv">{children}</div>;
}
