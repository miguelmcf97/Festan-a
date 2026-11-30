/**
 * Leitura TOLERANTE dos dados do evento enviados pelo modelo nas ferramentas.
 *
 * Antes, um único campo fora do formato (ex.: data "14/03", convidados "80", preferências em texto)
 * fazia o zod rejeitar a chamada inteira — nada era gravado e a pessoa via uma resposta genérica.
 * Agora cada campo é lido separadamente: o que dá para aproveitar é gravado, o resto é ignorado
 * e devolvido em `ignored` para a IA saber o que não entrou.
 */
import { EVENT_TYPE_LABEL } from "@/lib/format";
import type { EventTypeKey } from "../services/planning";
import { parseDate } from "./extract";

export type EventUpdate = {
  tipo?: EventTypeKey;
  titulo?: string;
  data?: string; // YYYY-MM-DD
  data_flexivel?: boolean;
  bairro_ou_cidade?: string;
  convidados?: number;
  orcamento_total_reais?: number;
  ja_tem_local?: boolean;
  preferencias?: Record<string, unknown>;
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function toNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v !== "string") return null;
  const t = norm(v);
  const m = t.match(/(\d[\d.,]*)\s*(mil|k)?/);
  if (!m) return null;
  let raw = m[1];
  // "8.000" / "8.000,50" → milhar com ponto; "8,5" → decimal com vírgula
  raw = raw.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  let n = Number(raw);
  if (!Number.isFinite(n)) return null;
  if (m[2]) n *= 1000;
  return n;
}

function toBool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const t = norm(v);
    if (["true", "sim", "yes", "s", "1"].includes(t)) return true;
    if (["false", "nao", "no", "n", "0"].includes(t)) return false;
  }
  return null;
}

const TYPE_ALIASES: Record<string, EventTypeKey> = {
  aniversario: "ANIVERSARIO",
  "aniversario infantil": "ANIVERSARIO_INFANTIL",
  infantil: "ANIVERSARIO_INFANTIL",
  "15 anos": "QUINZE_ANOS",
  "quinze anos": "QUINZE_ANOS",
  debutante: "QUINZE_ANOS",
  casamento: "CASAMENTO",
  "cha de bebe": "CHA_DE_BEBE",
  "cha revelacao": "CHA_REVELACAO",
  formatura: "FORMATURA",
  corporativo: "CORPORATIVO",
  confraternizacao: "CORPORATIVO",
  familiar: "FAMILIAR",
  tematica: "TEMATICA",
};

function toType(v: unknown): EventTypeKey | null {
  if (typeof v !== "string") return null;
  const up = v.trim().toUpperCase();
  if (up in EVENT_TYPE_LABEL) return up as EventTypeKey;
  const t = norm(v).replace(/_/g, " ");
  return TYPE_ALIASES[t] ?? null;
}

function toDate(v: unknown, today: Date): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const d = new Date(`${iso[1]}-${iso[2]}-${iso[3]}T12:00:00Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== `${iso[1]}-${iso[2]}-${iso[3]}` ? null : `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  return parseDate(norm(s), today);
}

export function parseEventUpdate(raw: unknown, today = new Date()): { data: EventUpdate; ignored: string[] } {
  const data: EventUpdate = {};
  const ignored: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { data, ignored: raw == null ? [] : ["evento"] };
  const r = raw as Record<string, unknown>;
  const skip = (k: string) => ignored.push(k);

  if (r.tipo != null) {
    const v = toType(r.tipo);
    if (v) data.tipo = v;
    else skip("tipo");
  }
  if (typeof r.titulo === "string" && r.titulo.trim()) data.titulo = r.titulo.trim().slice(0, 120);
  if (r.data != null && r.data !== "") {
    const v = toDate(r.data, today);
    if (v) data.data = v;
    else skip("data");
  }
  if (r.data_flexivel != null) {
    const v = toBool(r.data_flexivel);
    if (v != null) data.data_flexivel = v;
    else skip("data_flexivel");
  }
  const loc = r.bairro_ou_cidade ?? r.bairro ?? r.local ?? r.cidade;
  if (typeof loc === "string" && loc.trim()) data.bairro_ou_cidade = loc.trim().slice(0, 80);
  else if (loc != null) skip("bairro_ou_cidade");
  if (r.convidados != null) {
    const n = toNumber(r.convidados);
    if (n != null && n >= 1 && n <= 5000) data.convidados = Math.round(n);
    else skip("convidados");
  }
  const budget = r.orcamento_total_reais ?? r.orcamento;
  if (budget != null) {
    const n = toNumber(budget);
    if (n != null && n >= 0 && n <= 10_000_000) data.orcamento_total_reais = n;
    else skip("orcamento_total_reais");
  }
  if (r.ja_tem_local != null) {
    const v = toBool(r.ja_tem_local);
    if (v != null) data.ja_tem_local = v;
    else skip("ja_tem_local");
  }
  if (r.preferencias != null) {
    const p = r.preferencias;
    if (typeof p === "object" && !Array.isArray(p)) data.preferencias = p as Record<string, unknown>;
    else if (typeof p === "string" && p.trim()) data.preferencias = { observacoes: p.trim().slice(0, 500) };
    else if (Array.isArray(p)) data.preferencias = { observacoes: p.map(String).join(", ").slice(0, 500) };
    else skip("preferencias");
  }
  return { data, ignored };
}
