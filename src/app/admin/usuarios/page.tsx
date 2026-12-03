import type { Metadata } from "next";
import { and, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { Pager, pageParam } from "@/components/pager";
import { requireUser } from "@/server/auth";
import { Flash } from "@/components/status";
import { Badge, Button, Input, PageTitle, Select } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { db } from "@/server/db";
import { complaints, users } from "@/server/db/schema";
import { complaintAction, userRoleAction, userStatusAction } from "../actions";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Usuários e reclamações", "Users and complaints") };
}

const PAGE = 30;
type SP = { ok?: string; erro?: string; q?: string; tipo?: string; status?: string; pagina?: string };

export default async function AdminUsers({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const page = pageParam(sp.pagina);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const role = (["CONSUMER", "PROVIDER", "ADMIN"] as const).find((r) => r === sp.tipo) ?? null;
  const status = (["ACTIVE", "SUSPENDED", "ANONYMIZED"] as const).find((r) => r === sp.status) ?? null;
  const conds: SQL[] = [];
  if (q) conds.push(or(ilike(users.name, `%${q}%`), ilike(users.email, `%${q}%`))!);
  if (role) conds.push(eq(users.role, role));
  if (status) conds.push(eq(users.status, status));
  const where = conds.length ? and(...conds) : undefined;
  const { lang, t } = await getT();
  const ROLE = { CONSUMER: t("Cliente", "Customer"), PROVIDER: t("Fornecedor", "Vendor"), ADMIN: "Admin" } as const;
  const CSTATUS: Record<string, string> = { OPEN: t("Aberta", "Open"), IN_REVIEW: t("Em análise", "Under review"), RESOLVED: t("Resolvida", "Resolved"), DISMISSED: t("Improcedente", "Dismissed") };
  const [list, [{ n: total }], comps] = await Promise.all([
    db.query.users.findMany({ where, orderBy: desc(users.createdAt), limit: PAGE, offset: (page - 1) * PAGE, columns: { passwordHash: false } }),
    db.select({ n: count() }).from(users).where(where),
    db.query.complaints.findMany({ with: { reporter: { columns: { name: true } }, provider: { columns: { tradeName: true } } }, orderBy: desc(complaints.createdAt) }),
  ]);
  return (
    <>
      <Flash {...sp} />
      <PageTitle title={t("Reclamações", "Complaints")} />
      {comps.length === 0 ? <p className="text-ink-soft">{t("Nenhuma reclamação registrada.", "No complaints filed.")}</p> : (
        <ul className="space-y-3">
          {comps.map((c) => (
            <li key={c.id} className="rounded-2xl border border-line p-4">
              <p className="text-sm text-ink-soft">{c.reporter.name}{c.provider && ` ${t("sobre", "about")} ${c.provider.tradeName}`} · {formatDate(c.createdAt, lang)} · <Badge tone={c.status === "RESOLVED" ? "green" : c.status === "DISMISSED" ? "neutral" : "yellow"}>{CSTATUS[c.status] ?? c.status}</Badge></p>
              <p className="mt-1 font-semibold">{c.subject}</p>
              <p className="text-sm">{c.body}</p>
              {(c.status === "OPEN" || c.status === "IN_REVIEW") && (
                <form action={complaintAction} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="complaintId" value={c.id} />
                  <Input name="resolution" placeholder={t("Resposta / resolução", "Reply / resolution")} aria-label={t("Resposta / resolução", "Reply / resolution")} className="md:max-w-md" />
                  <select name="status" aria-label={t("Status", "Status")} className="rounded-xl border border-line px-3 max-md:h-11 max-md:flex-1 max-md:bg-white max-md:text-[1rem]"><option value="IN_REVIEW">{CSTATUS.IN_REVIEW}</option><option value="RESOLVED">{CSTATUS.RESOLVED}</option><option value="DISMISSED">{CSTATUS.DISMISSED}</option></select>
                  <Button size="sm" variant="dark">{t("Atualizar", "Update")}</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <h2 id="usuarios" className="mt-10 text-2xl font-bold">{t("Usuários", "Users")}</h2>
      <form className="mt-3 grid gap-2 rounded-2xl bg-surface p-3 sm:grid-cols-[1.6fr_1fr_1fr_auto]" role="search" aria-label={t("Buscar usuários", "Search users")} action="/admin/usuarios#usuarios">
        <div>
          <label htmlFor="uq" className="text-xs font-semibold">{t("Nome ou e-mail", "Name or email")}</label>
          <Input id="uq" name="q" defaultValue={q} placeholder={t("Ex.: marina ou @gmail.com", "E.g. marina or @gmail.com")} />
        </div>
        <div>
          <label htmlFor="ut" className="text-xs font-semibold">{t("Tipo", "Type")}</label>
          <Select id="ut" name="tipo" defaultValue={role ?? ""}>
            <option value="">{t("Todos", "All")}</option>
            <option value="CONSUMER">{ROLE.CONSUMER}</option>
            <option value="PROVIDER">{ROLE.PROVIDER}</option>
            <option value="ADMIN">{ROLE.ADMIN}</option>
          </Select>
        </div>
        <div>
          <label htmlFor="us" className="text-xs font-semibold">{t("Status", "Status")}</label>
          <Select id="us" name="status" defaultValue={status ?? ""}>
            <option value="">{t("Todos", "All")}</option>
            <option value="ACTIVE">{t("Ativo", "Active")}</option>
            <option value="SUSPENDED">{t("Suspenso", "Suspended")}</option>
            <option value="ANONYMIZED">{t("Anonimizado", "Anonymized")}</option>
          </Select>
        </div>
        <div className="flex items-end"><Button size="sm" variant="dark" className="w-full">{t("Buscar", "Search")}</Button></div>
      </form>
      {list.length === 0 && <p className="mt-4 text-sm text-ink-soft">{t("Nenhum usuário com esses filtros.", "No users match these filters.")}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="table-cards w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="py-2">{t("Nome", "Name")}</th><th>{t("E-mail", "Email")}</th><th>{t("Tipo", "Type")}</th><th>{t("Desde", "Since")}</th><th>{t("Status", "Status")}</th><th /></tr></thead>
          <tbody className="divide-y divide-line">
            {list.map((u) => (
              <tr key={u.id} className="max-md:relative">
                <td className="py-2 max-md:pr-24 max-md:font-semibold">{u.name}{u.isDemo && <span className="ml-1 text-xs font-normal text-ink-soft">(demo)</span>}</td>
                <td className="max-md:break-all max-md:text-ink-soft">{u.email}{!u.emailVerifiedAt && u.status !== "ANONYMIZED" && <span className="ml-1 text-xs text-pitanga-dark">({t("não confirmado", "unconfirmed")})</span>}</td>
                <td className="max-md:inline-block max-md:pr-3 max-md:text-xs max-md:text-ink-soft">{ROLE[u.role]}</td>
                <td className="max-md:inline-block max-md:text-xs max-md:text-ink-soft"><span className="md:hidden">{t("desde", "since")} </span>{formatDate(u.createdAt, lang)}</td>
                <td className="max-md:absolute max-md:right-4 max-md:top-3.5"><Badge tone={u.status === "ACTIVE" ? "green" : "red"}>{u.status === "ACTIVE" ? t("Ativo", "Active") : u.status === "SUSPENDED" ? t("Suspenso", "Suspended") : t("Anonimizado", "Anonymized")}</Badge></td>
                <td className="text-right">
                  <div className="flex flex-wrap justify-end gap-1 max-md:mt-1 max-md:justify-start">
                    {/* contas reais de cliente podem virar administradoras (ex.: a sua, antes de remover os dados demo) */}
                    {u.role === "CONSUMER" && u.status === "ACTIVE" && !u.isDemo && (
                      <form action={userRoleAction}>
                        <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="role" value="ADMIN" />
                        <Button size="sm" variant="outline" aria-label={`${t("Tornar administrador", "Make administrator")}: ${u.email}`}>{t("Tornar administrador", "Make administrator")}</Button>
                      </form>
                    )}
                    {u.role === "ADMIN" && !u.isDemo && u.id !== me.id && (
                      <form action={userRoleAction}>
                        <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="role" value="CONSUMER" />
                        <Button size="sm" variant="ghost">{t("Tirar acesso de admin", "Remove admin access")}</Button>
                      </form>
                    )}
                    {u.id !== me.id && u.status !== "ANONYMIZED" && (
                      <form action={userStatusAction}>
                        <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value={u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} />
                        <Button size="sm" variant="ghost">{u.status === "ACTIVE" ? t("Suspender", "Suspend") : t("Reativar", "Reactivate")}</Button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager
        basePath="/admin/usuarios"
        params={{ q: q || undefined, tipo: role ?? undefined, status: status ?? undefined }}
        page={page}
        pageSize={PAGE}
        total={total}
        labels={{ prev: t("Anterior", "Previous"), next: t("Próxima", "Next"), nav: t("Paginação de usuários", "Users pagination"), of: (a, b, n) => t(`${a}–${b} de ${n}`, `${a}–${b} of ${n}`) }}
      />
    </>
  );
}
