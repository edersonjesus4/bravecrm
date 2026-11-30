"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

// Remove caracteres invisíveis (BOM, quebras de linha) que podem vir ao colar valores no painel.
const limpar = (v?: string) => (v ?? "").replace(/[^\x21-\x7E]/g, "");
const URL = limpar(process.env.NEXT_PUBLIC_SUPABASE_URL);
const KEY = limpar(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

/** Com as variáveis do Supabase o app usa dados reais; sem elas, roda em demonstração. */
export const REMOTE = Boolean(URL && KEY);

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!REMOTE) throw new Error("Supabase não configurado.");
  client ??= createBrowserClient(URL, KEY);
  return client;
}
