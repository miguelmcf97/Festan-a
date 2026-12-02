import "server-only";
import { and, eq } from "drizzle-orm";
import { eventTypeLabel, formatBRL } from "@/lib/format";
import { makeT, type Lang, type T } from "@/lib/i18n";
import { db } from "../db";
import { events, locations } from "../db/schema";
import { defaultPlanItems, latestPlan, type EventTypeKey } from "../services/planning";
import type { EngineResult, EngineRun, PlannerEngine } from "./engines";
import { extractEventInfo, matchLocation } from "./extract";
import { eventSnapshot, executeTool } from "./tools";

/**
 * MODO DEMONSTRAÇÃO — funciona sem chave de API.
 * Extrai dados por regras, chama as MESMAS ferramentas do agente com LLM (mesmo catálogo real,
 * mesmo cálculo de estimativas). Serve para desenvolvimento, testes automatizados e fallback.
 */
export class RulesEngine implements PlannerEngine {
  id = "demo-rules";
  model = "demo-rules";

  async run({ userMessage, ctx, ui, events: progress }: EngineRun): Promise<EngineResult> {
    const lang: Lang = ctx.lang ?? "pt";
    const t = makeT(lang);
    const last = Boolean(ctx.lastMessage);
    const toolCalls: EngineResult["toolCalls"] = [];
    const call = async (name: string, input: unknown) => {
      progress?.onStatus?.(`tool:${name}`);
      const r = await executeTool(name, input, ctx, ui);
      toolCalls.push({ name, input, result: r.result });
      return r.result as Record<string, unknown>;
    };

    const before = await eventSnapshot(ctx.eventId);
    const ex = extractEventInfo(userMessage);
    const msgNorm = userMessage.trim();

    // Respostas curtas a perguntas anteriores ("80", "Tijuca", "12 mil")
    if (!ex.guests && /^\d{1,4}$/.test(msgNorm) && !before.convidados) ex.guests = Number(msgNorm);
    if (!ex.budgetCents && /^\s*r?\$?\s*[\d.,]+\s*(mil|k)?\s*$/i.test(msgNorm) && before.convidados && !before.orcamento_total_reais) {
      const m = msgNorm.toLowerCase().match(/([\d.,]+)\s*(mil|k)?/);
      if (m) ex.budgetCents = Math.round(Number(m[1].replace(/\.(?=\d{3})/g, "").replace(",", ".")) * (m[2] ? 1000 : 1) * 100);
    }
    let locationName: string | undefined = ex.locationHint;
    if (!locationName) {
      const all = await db.select({ id: locations.id, name: locations.name, city: locations.city }).from(locations).where(and(eq(locations.active, true), eq(locations.curated, true)));
      locationName = findLocationInText(msgNorm, all) ?? undefined;
    }

    const prefs = (before.preferencias ?? {}) as Record<string, unknown>;
    const desired = new Set<string>([...((prefs.servicos_desejados as string[]) ?? []), ...ex.serviceKeywords]);
    const removed = new Set<string>([...((prefs.servicos_removidos as string[]) ?? []), ...ex.removeKeywords]);
    for (const r of ex.removeKeywords) desired.delete(r);
    for (const d of ex.serviceKeywords) if (!ex.removeKeywords.includes(d)) removed.delete(d);

    const update: Record<string, unknown> = {};
    if (ex.type) update.tipo = ex.type;
    if (ex.guests) update.convidados = ex.guests;
    if (ex.budgetCents) update.orcamento_total_reais = ex.budgetCents / 100;
    if (ex.date) update.data = ex.date;
    if (/data (ainda )?(a definir|flexivel|em aberto)|nao sei a data|sem data/i.test(userMessage.normalize("NFD").replace(/[̀-ͯ]/g, ""))) update.data_flexivel = true;
    if (locationName) update.bairro_ou_cidade = locationName;
    if (ex.hasVenue != null) update.ja_tem_local = ex.hasVenue;
    update.preferencias = { servicos_desejados: [...desired], servicos_removidos: [...removed] };
    const upd = await call("atualizar_evento", update);
    const snap = (upd.evento ?? before) as Awaited<ReturnType<typeof eventSnapshot>>;

    // Pedido de "mais opções" de uma categoria já planejada
    const wantsMore = /(mais|outras|outros)\s+(opcoes|opções|fornecedores|sugest)/i.test(userMessage);
    const plan = await latestPlan(ctx.eventId);
    if (wantsMore && plan && ex.serviceKeywords.length) {
      const slug = ex.serviceKeywords[0];
      const item = plan.items.find((i) => i.category.slug === slug);
      await call("buscar_fornecedores", { categoria_slug: slug, budget_max_reais: item ? item.allocated / 100 : undefined, limite: 6 });
      return this.finish(toolCalls, ui, t("Aqui estão mais opções cadastradas para essa categoria, já filtradas pela sua região, data e número de convidados.", "Here are more registered options for that category, already filtered by your area, date and guest count."));
    }

    // Última mensagem: sem convidados, assume 50 (e avisa) para conseguir entregar o planejamento
    let assumedGuests = false;
    if (last && !snap.convidados && snap.tipo !== "OUTRO" && snap.local_reconhecido) {
      const r = await call("atualizar_evento", { convidados: 50 });
      Object.assign(snap, (r.evento ?? {}) as object);
      assumedGuests = true;
    }

    // Perguntas naturais quando faltam dados essenciais (máx. 3)
    const questions: string[] = [];
    if (snap.tipo === "OUTRO" && !ex.type) questions.push(t("que tipo de festa você está planejando (aniversário, casamento, 15 anos, chá de bebê…)?", "what kind of party are you planning (birthday, wedding, sweet fifteen, baby shower…)?"));
    if (!snap.local_reconhecido) {
      const aviso = String(upd.aviso_local ?? "");
      questions.push(
        aviso.startsWith("Cidade reconhecida")
          ? t("em qual bairro do Rio vai ser? Assim eu encontro fornecedores que atendem perto de você.", "which Rio neighborhood will it be in? That way I can find vendors near you.")
          : aviso
            ? t("em qual bairro ou cidade da Região Metropolitana do Rio vai ser? (por enquanto atendemos só essa região)", "which neighborhood or city in the Rio metro area will it be in? (for now we only cover this region)")
            : t("em qual bairro ou cidade vai ser a festa?", "which neighborhood or city will the party be in?"),
      );
    }
    if (!snap.convidados) questions.push(t("quantas pessoas você pretende convidar?", "how many people do you plan to invite?"));
    if (!snap.orcamento_total_reais && questions.length < 3) questions.push(t("qual é o orçamento total que você quer investir?", "what total budget do you have in mind?"));
    if (!snap.data && !snap.data_flexivel && questions.length < 3) questions.push(t("já tem uma data em mente? (se ainda não, tudo bem)", "do you have a date in mind? (it's fine if not yet)"));
    if (snap.ja_tem_local == null && snap.tipo !== "OUTRO" && questions.length < 3 && !removed.has("espaco-de-festas")) questions.push(t("você já tem um local definido ou quer sugestões de espaço?", "do you already have a venue or would you like venue suggestions?"));

    // Tipo + bairro + convidados bastam para montar o planejamento; o orçamento é opcional.
    const essentialMissing = snap.tipo === "OUTRO" || !snap.local_reconhecido || !snap.convidados;
    if (essentialMissing) {
      const intro = before.convidados || before.local_reconhecido ? t("Anotado!", "Got it!") : t("Que legal, vamos planejar juntos!", "Great, let's plan it together!");
      const known = describeKnown(snap, lang);
      const knownTxt = known ? ` ${t("Até aqui tenho", "So far I have")}: ${known}.` : "";
      if (last) {
        const missing = [snap.tipo === "OUTRO" && t("o tipo de festa", "the type of party"), !snap.local_reconhecido && t("o bairro", "the neighborhood"), !snap.convidados && t("o número de convidados", "the guest count")].filter((x): x is string => Boolean(x));
        return this.finish(toolCalls, ui, `${intro}${knownTxt} ${t(`Para montar o planejamento, eu ainda precisaria saber ${listJoin(missing, t)}.`, `To build the plan, I would still need ${listJoin(missing, t)}.`)}`);
      }
      return this.finish(toolCalls, ui, `${intro}${knownTxt} ${t("Antes de montar o planejamento e procurar fornecedores, me conta:", "Before I build the plan and look for vendors, tell me:")} ${joinQuestions(questions.slice(0, 3), t)}`);
    }

    // Monta o planejamento
    const final = defaultPlanItems({ type: snap.tipo as EventTypeKey, desired, removed, hasVenue: snap.ja_tem_local, lang });
    const planRes = await call("montar_planejamento", { itens: final, buscar_fornecedores: false });
    const planItems = (planRes.itens as { categoria: string; nome: string; prioridade: string; verba_sugerida_reais: number }[]) ?? [];

    // Busca fornecedores: pedidos explícitos primeiro, depois essenciais (até 4)
    const toSearch = [
      ...planItems.filter((i) => desired.has(i.categoria)),
      ...planItems.filter((i) => !desired.has(i.categoria) && i.prioridade === "ESSENTIAL"),
    ].slice(0, 4);
    const found: string[] = [];
    const empty: string[] = [];
    let anyDemo = false;
    for (const it of toSearch) {
      const r = await call("buscar_fornecedores", { categoria_slug: it.categoria, budget_max_reais: it.verba_sugerida_reais, limite: 4 });
      const n = Number(r.encontrados ?? 0);
      if ((r.fornecedores as { is_demo: boolean }[] | undefined)?.some((f) => f.is_demo)) anyDemo = true;
      (n > 0 ? found : empty).push(`${it.nome}${n > 0 ? ` (${n})` : ""}`);
    }

    const ev = await db.query.events.findFirst({ where: eq(events.id, ctx.eventId) });
    const finalSnap = await eventSnapshot(ctx.eventId);
    const parts: string[] = [];
    const opening = t(`Montei um planejamento para ${describeKnown(finalSnap, lang)}.`, `I built a plan for ${describeKnown(finalSnap, lang)}.`);
    if (ev?.budgetTotal) parts.push(`${opening} ${t(`Distribuí os ${formatBRL(ev.budgetTotal)} entre os serviços e deixei uma reserva para imprevistos — os valores são estimativas de referência, não orçamentos.`, `I split the ${formatBRL(ev.budgetTotal)} across the services and set aside a contingency reserve — amounts are reference estimates, not quotes.`)}`);
    else parts.push(`${opening} ${last ? t("Os valores são estimativas de referência.", "Amounts are reference estimates.") : t("Os valores são estimativas de referência. Se me disser o orçamento total, eu distribuo a verba entre os serviços.", "Amounts are reference estimates. Tell me your total budget and I will split it across the services.")}`);
    if (assumedGuests) parts.push(t("Considerei 50 convidados porque esse número não foi informado.", "I assumed 50 guests because the number was not given."));
    const warnings = (planRes.alertas as string[]) ?? [];
    if (warnings.length) parts.push(`⚠️ ${warnings[0]}`);
    if (found.length) parts.push(t(`Encontrei fornecedores cadastrados que atendem sua região para: ${found.join(", ")}.`, `I found registered vendors serving your area for: ${found.join(", ")}.`));
    if (empty.length)
      parts.push(
        last
          ? t(`Ainda não temos fornecedores compatíveis para ${empty.join(", ")} nessa região/data. Veja bairros vizinhos no catálogo.`, `We don't have matching vendors for ${empty.join(", ")} in that area/date yet. Check nearby neighborhoods in the catalog.`)
          : t(`Ainda não temos fornecedores compatíveis para ${empty.join(", ")} nessa região/data. Posso procurar em bairros vizinhos ou você pode deixar essa categoria para depois.`, `We don't have matching vendors for ${empty.join(", ")} in that area/date yet. I can look in nearby neighborhoods or you can leave that category for later.`),
      );
    if (anyDemo) parts.push(t("Atenção: os fornecedores exibidos nesta versão de teste são exemplos de demonstração.", "Note: the vendors shown in this test version are demo examples."));
    parts.push(
      last
        ? t('Revise os cards e toque em "Solicitar orçamento" nos que te interessarem.', 'Review the cards and tap "Request a quote" on the ones you like.')
        : t('Revise os cards e toque em "Solicitar orçamento" nos que te interessarem. Quer tirar algum serviço ou mudar o orçamento?', 'Review the cards and tap "Request a quote" on the ones you like. Want to remove a service or change the budget?'),
    );

    return this.finish(toolCalls, ui, parts.join("\n\n"));
  }

  private finish(toolCalls: EngineResult["toolCalls"], _ui: unknown, text: string): EngineResult {
    return { text, inputTokens: 0, outputTokens: 0, toolCalls };
  }
}

export function describeKnown(s: Awaited<ReturnType<typeof eventSnapshot>>, lang: Lang = "pt"): string {
  const t = makeT(lang);
  const bits: string[] = [];
  if (s.tipo !== "OUTRO") bits.push(eventTypeLabel(s.tipo, lang).toLowerCase());
  if (s.convidados) bits.push(t(`${s.convidados} pessoas`, `${s.convidados} people`));
  if (s.local_reconhecido && s.local) bits.push(t(`em ${s.local}`, `in ${s.local}`));
  if (s.orcamento_total_reais) bits.push(t(`orçamento de ${formatBRL(s.orcamento_total_reais * 100)}`, `a ${formatBRL(s.orcamento_total_reais * 100)} budget`));
  if (s.data) bits.push(t(`no dia ${new Date(`${s.data}T12:00:00`).toLocaleDateString("pt-BR")}`, `on ${new Date(`${s.data}T12:00:00`).toLocaleDateString("en-US")}`));
  return bits.join(", ");
}

export function listJoin(items: string[], t: T): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${t("e", "and")} ${items[items.length - 1]}`;
}

function joinQuestions(qs: string[], t: T): string {
  const cap = (q: string) => q.charAt(0).toUpperCase() + q.slice(1);
  const and = t("E", "And");
  return qs.map((q, i) => (i === 0 ? q : i === qs.length - 1 ? `${and} ${q}` : cap(q))).join(" ");
}

/** Procura um bairro ou município cadastrado citado no texto. */
export function findLocationInText(message: string, all: { name: string; city: string }[]): string | null {
  const msg = message.trim();
  const hit = msg.length <= 40 ? matchLocation(msg, all.map((l, i) => ({ ...l, id: String(i) }))) : null;
  if (hit) return hit.precision === "city" ? hit.loc.city : hit.loc.name;
  // compara sem acentos: \b não funciona com letras acentuadas
  const plain = ` ${stripAccents(msg).toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const sorted = [...all].sort((a, b) => b.name.length - a.name.length);
  const byName = sorted.find((l) => l.name !== "Centro" && plain.includes(` ${stripAccents(l.name).toLowerCase()} `));
  if (byName) return byName.name;
  const byCity = sorted.find((l) => l.city !== "Rio de Janeiro" && plain.includes(` ${stripAccents(l.city).toLowerCase()} `));
  return byCity ? byCity.city : null;
}

function stripAccents(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
