// Login da versão leve: formulário comum (funciona em navegadores antigos, sem JavaScript).
export const dynamic = "force-dynamic";

const AVISOS: Record<string, [string, string]> = {
  credenciais: ["erro", "E-mail ou senha incorretos. Confira e tente novamente."],
  conexao: ["erro", "Não foi possível falar com o servidor. Tente de novo em instantes."],
  teste: ["info", "Seu período de teste terminou. Obrigado por conhecer o Brave CRM!"],
  "sem-empresa": ["info", "Sua conta ainda não tem um negócio. Crie o negócio pela versão completa em um aparelho atualizado."],
  erro: ["erro", "Não foi possível abrir sua empresa. Entre novamente."],
  saiu: ["ok", "Você saiu com segurança."],
};

export default async function EntrarLeve({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const aviso = sp.aviso ? AVISOS[sp.aviso] : undefined;
  return (
    <div className="lv-entrar">
      <p className="lv-marca" style={{ color: "#201d26", fontSize: 34, margin: "0 0 4px" }}>Brave<span style={{ color: "#674788" }}>.</span></p>
      <h1>Boas-vindas de volta!</h1>
      <p className="lv-pequeno" style={{ marginBottom: 16 }}>Versão leve, feita para aparelhos mais antigos (como o iPad mini 1). Seus dados são os mesmos da versão completa.</p>
      {aviso && <p className={`lv-aviso ${aviso[0]}`}>{aviso[1]}</p>}
      <form className="lv-card" method="post" action="/leve/acao">
        <input type="hidden" name="op" value="entrar" />
        <label className="lv-campo"><span>E-mail</span><input type="email" name="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" required /></label>
        <label className="lv-campo"><span>Senha</span><input type="password" name="senha" autoComplete="current-password" required /></label>
        <button className="lv-btn escuro" type="submit" style={{ width: "100%" }}>Entrar</button>
      </form>
      <p className="lv-pequeno" style={{ textAlign: "center" }}>Esqueceu a senha? Use “Esqueci a senha” na versão completa em outro aparelho ou peça ao dono da conta.</p>
      <p className="lv-pequeno" style={{ textAlign: "center", marginTop: 10 }}><a href="/entrar">Ir para a versão completa</a></p>
    </div>
  );
}
