"use client";
// Ícones dos tipos de negócio no traço da identidade Brave (no lugar de emojis).
import { Briefcase, GraduationCap, Megaphone, Scissors, Shapes, ShoppingBag, Stethoscope, Wrench } from "lucide-react";

const ICONES = { estetica: Scissors, saude: Stethoscope, marketing: Megaphone, loja: ShoppingBag, cursos: GraduationCap, servicos: Wrench, consultoria: Briefcase, outro: Shapes } as const;

export function SegmentoIcone({ id, size = 22 }: { id: string; size?: number }) {
  const Ico = ICONES[id as keyof typeof ICONES] ?? Shapes;
  return <span className="seg-icone" aria-hidden="true"><Ico size={size} strokeWidth={1.9} /></span>;
}
