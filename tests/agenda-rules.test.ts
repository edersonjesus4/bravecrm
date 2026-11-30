import { test } from "node:test";
import assert from "node:assert/strict";
import { bloqueioNoHorario, horariosLivres, horarioTexto, instanteLocal, partesNoFuso, verificarHorario } from "../src/lib/agenda-rules.ts";
import type { CompanyData } from "../src/lib/types.ts";

const FUSO = "America/Sao_Paulo";
const agora = new Date("2026-11-27T12:00:00Z"); // sexta, 09:00 em Brasília

function empresa(extra: Partial<CompanyData> = {}): CompanyData {
  return {
    company: { id: "c1", nome: "Teste", segmento: "", fuso: FUSO, criadoEm: "" },
    members: [], services: [], stages: [], clients: [], opportunities: [], appointments: [], followUps: [], records: [],
    conversations: [], messages: [], knowledge: [], templates: [], timeline: [], audit: [], channels: [],
    aiBehavior: {} as CompanyData["aiBehavior"], aiModel: "", lembreteHorasAntes: 24, retornoPadraoDias: 30,
    availability: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ diaSemana: d, inicio: "09:00", fim: "18:00", folga: d === 0 })),
    ...extra,
  };
}

test("horário local de Brasília vira o instante UTC correto (servidor roda em UTC)", () => {
  const iso = instanteLocal(2026, 11, 28, 10, 0, FUSO);
  assert.equal(iso, "2026-11-28T13:00:00.000Z");
  const p = partesNoFuso(new Date(iso), FUSO);
  assert.deepEqual([p.dia, p.mes, p.hora, p.min, p.diaSemana], [28, 11, 10, 0, 6]);
  assert.equal(horarioTexto(iso, FUSO), "sáb., 28/11 às 10h");
});

test("horário com alguém marcado é recusado e a IA recebe alternativas livres", () => {
  const ocupado = instanteLocal(2026, 11, 28, 10, 0, FUSO);
  const d = empresa({ appointments: [{ id: "a1", companyId: "c1", clientId: "x", inicio: ocupado, itens: [{ serviceId: "s", nome: "Corte", preco: 50, duracaoMin: 60 }], status: "agendado", versao: 1 }] });
  const v = verificarHorario(d, ocupado, 60, agora);
  assert.equal(v.livre, false);
  assert.equal(!v.livre && v.motivo, "ocupado");
  const livre = verificarHorario(d, instanteLocal(2026, 11, 28, 11, 0, FUSO), 60, agora);
  assert.equal(livre.livre, true);
  const alt = horariosLivres(d, new Date(ocupado), 60, 3, agora);
  assert.equal(alt.length, 3);
  assert.ok(!alt.includes(ocupado));
});

test("indisponibilidade (férias e horário parcial) bloqueia a agenda", () => {
  const d = empresa({ indisponibilidades: [
    { id: "f", inicio: "2026-12-01", fim: "2026-12-05", motivo: "Férias" },
    { id: "p", inicio: "2026-11-30", fim: "2026-11-30", horaInicio: "12:00", horaFim: "14:00", motivo: "Almoço" },
  ] });
  const ferias = verificarHorario(d, instanteLocal(2026, 12, 3, 10, 0, FUSO), 60, agora);
  assert.equal(!ferias.livre && ferias.motivo, "indisponivel");
  assert.ok(bloqueioNoHorario(d.indisponibilidades, instanteLocal(2026, 11, 30, 13, 0, FUSO), 30, FUSO));
  assert.equal(bloqueioNoHorario(d.indisponibilidades, instanteLocal(2026, 11, 30, 15, 0, FUSO), 30, FUSO), undefined);
});

test("fora do expediente, domingo de folga e horário passado não são oferecidos", () => {
  const d = empresa();
  const r1 = verificarHorario(d, instanteLocal(2026, 11, 28, 19, 0, FUSO), 60, agora);
  const r2 = verificarHorario(d, instanteLocal(2026, 11, 29, 10, 0, FUSO), 60, agora);
  const r3 = verificarHorario(d, instanteLocal(2026, 11, 27, 8, 0, FUSO), 60, agora);
  assert.equal(!r1.livre && r1.motivo, "fora_expediente");
  assert.equal(!r2.livre && r2.motivo, "fora_expediente");
  assert.equal(!r3.livre && r3.motivo, "passado");
});
