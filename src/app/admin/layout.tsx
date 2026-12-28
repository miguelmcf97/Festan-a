import { requireUser } from "@/server/auth";
import { navBadges } from "@/server/services/nav-badges";
import { AdminNav } from "./admin-nav";

const NAV: { href: string; pt: string; en: string; badge?: "approvals" | "moderation" | "messages" }[] = [
  { href: "/admin", pt: "Indicadores", en: "Metrics" },
  { href: "/admin/fornecedores", pt: "Fornecedores", en: "Vendors", badge: "approvals" },
  { href: "/admin/mensagens", pt: "Mensagens", en: "Messages", badge: "messages" },
  { href: "/admin/solicitacoes", pt: "Solicitações e contratações", en: "Requests and bookings" },
  { href: "/admin/avaliacoes", pt: "Avaliações", en: "Reviews" },
  { href: "/admin/categorias", pt: "Categorias", en: "Categories" },
  { href: "/admin/ia", pt: "Assistente de IA", en: "AI assistant" },
  { href: "/admin/usuarios", pt: "Usuários e reclamações", en: "Users and complaints", badge: "moderation" },
  { href: "/admin/lancamento", pt: "Lançamento", en: "Launch" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser(["ADMIN"], "/admin");
  const badges = await navBadges(user);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-3 md:pt-6">
      <AdminNav items={NAV.map(({ badge, ...x }) => ({ ...x, count: badge ? badges[badge] : undefined }))} />
      {children}
    </div>
  );
}
