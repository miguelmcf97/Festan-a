"use client";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Rocket,
  UserCog,
  BadgeCheck, Bell, CalendarDays, CalendarHeart, Camera, ChevronRight, ClipboardList, FileText, House, Inbox, LayoutDashboard, LogIn, LogOut, Menu, MessagesSquare,
  PartyPopper, Search, Shapes, ShieldCheck, Sparkles, Star, Store, UserPlus, UserRound, Users, type LucideIcon,
} from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { LangSwitch } from "./lang-switch";
import { useLang } from "./i18n-client";
import { ResponsiveSheet, SheetTrigger } from "./mobile-sheet";

export type NavRole = "ANON" | "CONSUMER" | "PROVIDER" | "ADMIN";
type Badges = { unread: number; todo: number; approvals: number; moderation: number; messages: number };
type Tab = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean; badge?: number; featured?: boolean };
type MenuItem = { href: string; label: string; icon: LucideIcon; hint?: string; badge?: number };

const MORE_ID = "menu-mais";
/** "/fornecedor" casa com "/fornecedor/..." mas não com "/fornecedores". */
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/**
 * Navegação de aplicativo no celular: barra inferior com 5 destinos por perfil
 * (a do meio em destaque quando é a ação principal) + menu "Mais" em folha inferior.
 * No desktop (md+) nada disso aparece: o cabeçalho original continua valendo.
 */
export function AppNav({ role, lang, user, badges }: { role: NavRole; lang: Lang; user: { name: string; email: string } | null; badges: Badges }) {
  const { t } = useLang();
  const path = usePathname();

  const tabs: Tab[] =
    role === "PROVIDER"
      ? [
          { href: "/fornecedor", label: t("Pedidos", "Requests"), icon: Inbox, match: (p) => p === "/fornecedor" || under(p, "/fornecedor/oportunidades"), badge: badges.todo },
          { href: "/fornecedor/agenda", label: t("Agenda", "Calendar"), icon: CalendarDays, match: (p) => under(p, "/fornecedor/agenda") },
          { href: "/fornecedor/perfil", label: t("Perfil", "Profile"), icon: Store, match: (p) => under(p, "/fornecedor/perfil") },
          { href: "/notificacoes", label: t("Avisos", "Alerts"), icon: Bell, match: (p) => under(p, "/notificacoes"), badge: badges.unread },
        ]
      : role === "ADMIN"
        ? [
            { href: "/admin", label: t("Painel", "Overview"), icon: LayoutDashboard, match: (p) => p === "/admin" },
            { href: "/admin/fornecedores", label: t("Fornecedores", "Vendors"), icon: BadgeCheck, match: (p) => under(p, "/admin/fornecedores"), badge: badges.approvals },
            { href: "/admin/solicitacoes", label: t("Pedidos", "Requests"), icon: ClipboardList, match: (p) => under(p, "/admin/solicitacoes") },
            { href: "/admin/usuarios", label: t("Usuários", "Users"), icon: Users, match: (p) => under(p, "/admin/usuarios") },
          ]
        : [
            { href: "/", label: t("Início", "Home"), icon: House, match: (p) => p === "/" },
            { href: "/fornecedores", label: t("Buscar", "Search"), icon: Search, match: (p) => under(p, "/fornecedores") },
            { href: "/planejar", label: t("Planejar", "Plan"), icon: Sparkles, match: (p) => under(p, "/planejar"), featured: true },
            role === "CONSUMER"
              ? { href: "/painel", label: t("Festas", "Parties"), icon: PartyPopper, match: (p) => under(p, "/painel"), badge: badges.todo }
              : { href: "/entrar", label: t("Entrar", "Sign in"), icon: LogIn, match: (p) => under(p, "/entrar") || under(p, "/cadastrar") },
          ];

  const menu: MenuItem[] =
    role === "PROVIDER"
      ? [
          { href: "/fornecedor/mensagens", label: t("Mensagens da equipe Planfest", "Messages from the Planfest team"), icon: MessagesSquare, hint: t("Pendências do cadastro e avisos", "Profile follow-ups and notices"), badge: badges.messages },
          { href: "/fornecedor/perfil#fotos", label: t("Fotos do trabalho", "Work photos"), icon: Camera },
          { href: "/fornecedor/perfil#servicos", label: t("Serviços e preços", "Services and prices"), icon: FileText },
          { href: "/fornecedor?aba=reservas", label: t("Reservas e contratações", "Reservations and bookings"), icon: CalendarDays },
          { href: "/fornecedores", label: t("Ver o catálogo", "Browse the catalog"), icon: Search },
          { href: "/conta", label: t("Minha conta e meus dados", "My account and data"), icon: UserCog },
        ]
      : role === "ADMIN"
        ? [
            { href: "/admin/mensagens", label: t("Mensagens com fornecedores", "Messages with vendors"), icon: MessagesSquare, hint: t("Pendências de cadastro", "Profile follow-ups"), badge: badges.messages },
            { href: "/admin/avaliacoes", label: t("Avaliações", "Reviews"), icon: Star, hint: t("Moderar antes de publicar", "Moderate before publishing") },
            { href: "/admin/usuarios", label: t("Reclamações", "Complaints"), icon: ShieldCheck, badge: badges.moderation },
            { href: "/admin/categorias", label: t("Categorias", "Categories"), icon: Shapes },
            { href: "/admin/ia", label: t("Assistente de IA", "AI assistant"), icon: Sparkles, hint: t("Uso, custo e avaliações", "Usage, cost and ratings") },
            { href: "/admin/lancamento", label: t("Lançamento", "Launch"), icon: Rocket },
            { href: "/notificacoes", label: t("Notificações", "Notifications"), icon: Bell, badge: badges.unread },
            { href: "/", label: t("Ver o site", "View the site"), icon: House },
          ]
        : role === "CONSUMER"
          ? [
              { href: "/notificacoes", label: t("Notificações", "Notifications"), icon: Bell, badge: badges.unread },
              { href: "/painel", label: t("Pedidos e propostas", "Requests and proposals"), icon: Inbox, badge: badges.todo },
              { href: "/painel/paginas", label: t("Página do evento e convites", "Event page and invitations"), icon: CalendarHeart, hint: t("Confirmações e presentes por Pix", "RSVPs and Pix gifts") },
              { href: "/seja-fornecedor", label: t("Cadastrar minha empresa", "List my business"), icon: Store },
              { href: "/conta", label: t("Minha conta e meus dados", "My account and data"), icon: UserCog },
            ]
          : [
              { href: "/seja-fornecedor", label: t("Para fornecedores", "For vendors"), icon: Store, hint: t("Receba pedidos de orçamento", "Get quote requests") },
            ];

  const moreBadge = role === "ADMIN" ? badges.moderation + badges.messages : role === "CONSUMER" ? badges.unread : role === "PROVIDER" ? badges.messages : 0;
  const roleLabel = role === "ADMIN" ? t("Administrador", "Admin") : role === "PROVIDER" ? t("Fornecedor", "Vendor") : t("Cliente", "Customer");
  const inMoreSection = !tabs.some((x) => x.match(path)) && menu.some((m) => under(path, m.href.split(/[?#]/)[0]));

  return (
    <>
      <nav aria-label={t("Navegação principal", "Main navigation")} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
        <ul className="mx-auto grid h-16 max-w-md grid-cols-5">
          {tabs.map((x) => {
            const active = x.match(path);
            const I = x.icon;
            return (
              <li key={x.href}>
                <Link href={x.href} aria-current={active ? "page" : undefined} className={clsx("relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", active ? "text-pitanga" : "text-ink-soft")}>
                  {x.featured ? (
                    <span className={clsx("-mt-5 grid size-12 place-items-center rounded-2xl shadow-[0_6px_16px_-6px_rgba(229,56,79,0.8)] ring-4 ring-white", active ? "bg-pitanga-dark text-white" : "bg-pitanga text-white")}>
                      <I className="size-6" aria-hidden />
                    </span>
                  ) : (
                    <span className="relative">
                      <I className="size-6" strokeWidth={active ? 2.4 : 1.9} aria-hidden />
                      <Dot n={x.badge} t={t} />
                    </span>
                  )}
                  <span className={x.featured ? "text-ink" : undefined}>{x.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <SheetTrigger target={MORE_ID} className={clsx("relative flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", inMoreSection ? "text-pitanga" : "text-ink-soft")}>
              <span className="relative">
                <Menu className="size-6" strokeWidth={1.9} aria-hidden />
                <Dot n={moreBadge} t={t} />
              </span>
              {t("Mais", "More")}
            </SheetTrigger>
          </li>
        </ul>
      </nav>

      <ResponsiveSheet id={MORE_ID} title={t("Menu", "Menu")} mode="mobile">
        {user ? (
          <div className="flex items-center gap-3 rounded-2xl bg-surface p-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink font-display text-lg font-bold text-white" aria-hidden>{user.name.trim().charAt(0).toUpperCase()}</span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-sm text-ink-soft">{roleLabel} · {user.email}</p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-surface p-4">
            <p className="font-semibold">{t("Crie sua conta grátis", "Create a free account")}</p>
            <p className="mt-0.5 text-sm text-ink-soft">{t("Com a conta você conversa com a assistente de IA e pede orçamentos.", "With an account you can chat with the AI assistant and request quotes.")}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/cadastrar" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-pitanga text-sm font-semibold text-white"><UserPlus className="size-4" aria-hidden />{t("Criar conta", "Sign up")}</Link>
              <Link href="/entrar" className="inline-flex h-11 items-center justify-center rounded-full border border-line bg-white text-sm font-semibold">{t("Entrar", "Sign in")}</Link>
            </div>
          </div>
        )}

        <ul className="mt-3 divide-y divide-line">
          {menu.map((m) => (
            <li key={m.href}>
              <Link href={m.href} className="flex min-h-14 items-center gap-3 py-2">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface"><m.icon className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{m.label}</span>
                  {m.hint && <span className="block text-xs text-ink-soft">{m.hint}</span>}
                </span>
                {m.badge ? <span className="rounded-full bg-pitanga px-2 py-0.5 text-xs font-bold text-white">{m.badge}<span className="sr-only"> {t("pendentes", "pending")}</span></span> : null}
                <ChevronRight className="size-5 text-ink-soft" aria-hidden />
              </Link>
            </li>
          ))}
          <li className="flex min-h-14 items-center justify-between gap-3 py-2">
            <span className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-surface"><UserRound className="size-5" aria-hidden /></span>
              <span className="font-semibold">{t("Idioma", "Language")}</span>
            </span>
            <LangSwitch lang={lang} />
          </li>
        </ul>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
          <Link href="/privacidade" className="inline-flex min-h-11 items-center">{t("Privacidade e LGPD", "Privacy (LGPD)")}</Link>
          <Link href="/termos" className="inline-flex min-h-11 items-center">{t("Termos de uso", "Terms of use")}</Link>
        </div>
        {user && (
          <form action="/sair" method="post" className="mt-2">
            <button className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-line font-semibold text-ink-soft">
              <LogOut className="size-4" aria-hidden /> {t("Sair da conta", "Sign out")}
            </button>
          </form>
        )}
      </ResponsiveSheet>
    </>
  );
}

function Dot({ n, t }: { n?: number; t: (pt: string, en: string) => string }) {
  if (!n) return null;
  return (
    <span className="absolute -right-2 -top-1 grid min-w-[18px] place-items-center rounded-full bg-pitanga px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
      {n > 9 ? "9+" : n}
      <span className="sr-only"> {t("pendentes", "pending")}</span>
    </span>
  );
}
