// Mantém a sessão do Supabase renovada na versão leve (/leve), que funciona sem JavaScript
// (aparelhos antigos, como o iPad mini 1). As páginas do servidor não conseguem gravar cookies sozinhas.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const clean = (v?: string) => (v ?? "").replace(/[^\x21-\x7E]/g, "");

export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL), key = clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (!url || !key) return res;
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  await sb.auth.getUser();
  return res;
}

export const config = { matcher: ["/leve/:path*"] };
