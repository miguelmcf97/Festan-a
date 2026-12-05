import Link from "next/link";
import { BadgeCheck, ChevronRight, MessageCircle, PartyPopper, PiggyBank, ShieldCheck } from "lucide-react";
import { HeroPrompt } from "@/components/hero-prompt";
import { Flash } from "@/components/status";
import { ProviderCard } from "@/components/provider-card";
import { CategoryIcon, LinkButton } from "@/components/ui";
import { listActiveCategories, providerCountByCategory, searchProviders } from "@/server/services/search";
import { categoryName, groupName } from "@/lib/i18n";
import { getT } from "@/server/i18n";
import { getCurrentUser } from "@/server/auth";
import { getAiUsage } from "@/server/services/ai-usage";
import { navBadges } from "@/server/services/nav-badges";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const { lang, t } = await getT();
  const user = await getCurrentUser();
  const [cats, counts, featured, usage, badges] = await Promise.all([
    listActiveCategories(),
    providerCountByCategory(),
    searchProviders({ verifiedOnly: true, limit: 6, lang }),
    user ? getAiUsage({ userId: user.id, anonKey: null, role: user.role }) : Promise.resolve({ used: 0, limit: null, remaining: null }),
    user?.role === "CONSUMER" ? navBadges(user) : Promise.resolve(null),
  ]);
  const groups = [...new Set(cats.map((c) => c.group))];
  const available = cats.filter((c) => (counts.get(c.id) ?? 0) > 0);
  const soon = cats.filter((c) => !(counts.get(c.id) ?? 0));

  return (
    <>
      {ok && <div className="mx-auto max-w-6xl px-4 pt-4"><Flash ok={ok} /></div>}
      <section className="scallop-bottom bg-pitanga pb-12 text-white md:pb-16">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pb-6 pt-7 sm:gap-10 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <div>
            <h1 className="text-[2rem] font-extrabold leading-[1.04] sm:text-6xl sm:leading-[1.02]">
              {t("Conta como vai ser a festa. A gente monta o plano e acha quem faz.", "Tell us about your party. We build the plan and find who can make it happen.")}
            </h1>
            <p className="mt-3 max-w-xl text-base text-white/90 sm:mt-5 sm:text-lg">
              {t(
                "A IA da Planfest transforma sua ideia em um planejamento com o orçamento dividido por serviço e mostra fornecedores que atendem o seu bairro na Região Metropolitana do Rio.",
                "Planfest's AI turns your idea into a plan with the budget split by service and shows vendors that serve your neighborhood in the Rio de Janeiro metro area.",
              )}
            </p>
            <p className="mt-6 hidden text-sm text-white/85 lg:block">
              {t("Já sabe o que precisa?", "Already know what you need?")}{" "}
              <Link href="/fornecedores" className="font-semibold text-white underline underline-offset-4">{t("Quero encontrar fornecedores", "Find vendors")}</Link>
            </p>
          </div>
          <HeroPrompt usage={usage} loggedIn={Boolean(user)} />
        </div>
      </section>

      {badges && (
        <section className="mx-auto max-w-6xl px-4 pt-6 md:hidden" aria-label={t("Suas festas", "Your parties")}>
          <Link href="/painel" className="flex items-center gap-3 rounded-2xl bg-ink p-4 text-white">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15"><PartyPopper className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{t(`Olá, ${user!.name.split(" ")[0]}`, `Hi, ${user!.name.split(" ")[0]}`)}</span>
              <span className="block text-sm text-white/80">
                {badges.todo > 0
                  ? t(`${badges.todo} ${badges.todo === 1 ? "pedido precisa" : "pedidos precisam"} de você`, `${badges.todo} ${badges.todo === 1 ? "request needs" : "requests need"} you`)
                  : t("Acompanhe suas festas e propostas", "Track your parties and proposals")}
              </span>
            </span>
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pt-8 md:pt-14" aria-labelledby="cats-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="cats-title" className="text-2xl font-bold sm:text-3xl">{t("O que você precisa para a festa", "What you need for the party")}</h2>
          <Link href="/fornecedores" className="hidden text-sm font-semibold text-pitanga hover:underline md:inline">{t("Ver todos os fornecedores", "See all vendors")}</Link>
        </div>

        {/* Celular: categorias com fornecedor viram blocos de toque; as "em breve" ficam recolhidas */}
        <ul className="mt-4 grid grid-cols-3 gap-2 md:hidden">
          {available.map((c) => (
            <li key={c.id}>
              <Link href={`/fornecedores?categoria=${c.slug}`} className="flex h-full min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface p-2 text-center active:scale-[0.97]">
                <span className="grid size-10 place-items-center rounded-xl bg-white"><CategoryIcon name={c.icon} className="size-5" /></span>
                <span className="line-clamp-2 text-[0.8rem] font-semibold leading-tight">{categoryName(c, lang)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {soon.length > 0 && (
          <details className="mt-3 rounded-2xl border border-line px-4 text-sm md:hidden">
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-ink-soft">{t(`Em breve: mais ${soon.length} categorias`, `Coming soon: ${soon.length} more categories`)}</summary>
            <p className="pb-4 text-ink-soft">{soon.map((c) => categoryName(c, lang)).join(" · ")}</p>
          </details>
        )}
        <Link href="/fornecedores" className="mt-3 flex min-h-12 items-center justify-center rounded-full border border-line font-semibold md:hidden">{t("Ver todos os fornecedores", "See all vendors")}</Link>

        <div className="mt-6 hidden gap-8 md:grid md:grid-cols-2 lg:grid-cols-4">
          {groups.map((g) => (
            <div key={g}>
              <h3 className="text-base font-bold text-ink-soft">{groupName(g, lang)}</h3>
              <ul className="mt-3 space-y-1">
                {cats.filter((c) => c.group === g).map((c) => {
                  const n = counts.get(c.id) ?? 0;
                  // Categoria sem fornecedor no catálogo: aparece como "em breve", sem link para uma lista vazia
                  return (
                    <li key={c.id}>
                      {n > 0 ? (
                        <Link href={`/fornecedores?categoria=${c.slug}`} className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface">
                          <span className="grid size-9 place-items-center rounded-lg bg-surface group-hover:bg-white"><CategoryIcon name={c.icon} className="size-[18px]" /></span>
                          <span className="flex-1 text-[0.95rem] font-medium">{categoryName(c, lang)}</span>
                          <span className="text-xs text-ink-soft" aria-label={t(`${n} fornecedores`, `${n} vendors`)}>{n}</span>
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3 rounded-xl px-2 py-2 text-ink-soft">
                          <span className="grid size-9 place-items-center rounded-lg bg-surface opacity-60"><CategoryIcon name={c.icon} className="size-[18px]" /></span>
                          <span className="flex-1 text-[0.95rem]">{categoryName(c, lang)}</span>
                          <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold">{t("em breve", "coming soon")}</span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-12 md:pt-20" aria-labelledby="how-title">
        <h2 id="how-title" className="text-2xl font-bold sm:text-3xl">{t("Como funciona", "How it works")}</h2>
        <ol className="mt-4 grid gap-3 md:mt-8 md:grid-cols-3 md:gap-6">
          {[
            { t: t("Descreva a festa do seu jeito", "Describe the party your way"), b: t("Tipo, bairro, convidados, data e quanto quer gastar — tudo numa mensagem. Se faltar algo, a IA assume valores razoáveis e avisa.", "Type, neighborhood, guests, date and how much you want to spend — all in one message. If something is missing, the AI assumes sensible values and tells you.") },
            { t: t("Receba o planejamento", "Get the plan"), b: t("Serviços essenciais e opcionais, estimativa de custo por item, sugestão de divisão do orçamento e dicas para economizar.", "Essential and optional services, a cost estimate per item, a suggested budget split and tips to save.") },
            { t: t("Peça orçamentos e compare", "Request quotes and compare"), b: t("Escolha fornecedores reais que atendem sua região e data. Eles respondem com propostas e você compara antes de fechar.", "Pick real vendors that serve your area and date. They reply with proposals and you compare before booking.") },
          ].map((s, i) => (
            <li key={s.t} className="relative flex gap-4 rounded-2xl bg-surface p-4 md:block md:p-6">
              <span className="font-display text-3xl font-extrabold text-pitanga/80 md:text-5xl">{i + 1}</span>
              <div>
                <h3 className="text-lg font-bold md:mt-3 md:text-xl">{s.t}</h3>
                <p className="mt-1 text-ink-soft max-md:text-[0.95rem] md:mt-2">{s.b}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {featured.providers.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-12 md:pt-20" aria-labelledby="feat-title">
          <h2 id="feat-title" className="text-2xl font-bold sm:text-3xl">{t("Fornecedores verificados", "Verified vendors")}</h2>
          <p className="mt-1 text-ink-soft">{t("Documento e contato conferidos pela equipe Planfest.", "ID and contact details checked by the Planfest team.")}</p>
          {/* Celular: carrossel com rolagem lateral; desktop: grade */}
          <ul className="no-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:mt-6 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {featured.providers.map((p) => (
              <li key={p.id} className="flex w-[80%] shrink-0 snap-start sm:w-auto">
                <ProviderCard p={p} action={<LinkButton href={`/fornecedores/${p.slug}#orcamento`} variant="outline" size="sm" className="w-full">{t("Solicitar orçamento", "Request a quote")}</LinkButton>} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pt-12 md:pt-20" aria-labelledby="why-title">
        <h2 id="why-title" className="text-2xl font-bold sm:text-3xl">{t("Por que planejar pela Planfest", "Why plan with Planfest")}</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 md:mt-8 md:gap-6 lg:grid-cols-4">
          {[
            { I: MessageCircle, t: t("Você não precisa saber o que contratar", "You don't need to know what to book"), b: t("A IA lista o que festas como a sua costumam precisar e explica as prioridades.", "The AI lists what parties like yours usually need and explains the priorities.") },
            { I: PiggyBank, t: t("Orçamento sob controle", "Budget under control"), b: t("Estimativas por serviço e reserva para imprevistos antes de falar com qualquer fornecedor.", "Estimates per service and a contingency reserve before you talk to any vendor.") },
            { I: BadgeCheck, t: t("Avaliações só de quem contratou", "Reviews only from real customers"), b: t("Só quem concluiu uma contratação pela plataforma pode avaliar.", "Only people who completed a booking through the platform can leave a review.") },
            { I: ShieldCheck, t: t("Seus dados protegidos", "Your data protected"), b: t("Seu contato só é compartilhado com os fornecedores para quem você pedir orçamento.", "Your contact details are only shared with vendors you request quotes from.") },
          ].map(({ I, t: title, b }) => (
            <div key={title} className="flex gap-3 sm:block">
              <I className="size-7 shrink-0 text-pitanga" aria-hidden />
              <div>
                <h3 className="text-lg font-bold sm:mt-3">{title}</h3>
                <p className="mt-1 text-ink-soft max-sm:text-[0.95rem] sm:mt-1.5">{b}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-12 max-w-6xl px-4 md:mt-20">
        <div className="grid gap-5 rounded-3xl bg-ink p-6 text-white sm:p-12 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <h2 className="text-2xl font-bold sm:text-4xl">{t("Você trabalha com festas no Rio?", "Do you work with parties in Rio?")}</h2>
            <p className="mt-3 max-w-xl text-white/80">
              {t(
                "Cadastre sua empresa e receba pedidos de orçamento de clientes que já sabem o que querem, com data, bairro, número de convidados e verba definidos. Na fase de lançamento, o cadastro é gratuito.",
                "Register your business and get quote requests from customers who already know what they want, with date, neighborhood, guest count and budget defined. Sign-up is free during launch.",
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <LinkButton href="/seja-fornecedor" size="lg" className="w-full sm:w-auto">{t("Cadastrar minha empresa", "List my business")}</LinkButton>
          </div>
        </div>
      </section>
    </>
  );
}
