import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Check, X } from "lucide-react";
import { AdminThread } from "@/components/admin-thread";
import { BackLink } from "@/components/mobile-ui";
import { Flash } from "@/components/status";
import { Badge, DemoBadge, Panel } from "@/components/ui";
import { formatCep } from "@/lib/cep";
import { maskDocument } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { providers } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { adminThreadMessageAction } from "../../actions";
import { openThread } from "@/server/services/admin-messages";
import { coverageOf, MISSING_LABEL, providerMissing, type MissingKey } from "@/server/services/provider-profile";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Conversa com fornecedor", "Conversation with vendor") };
}

const ALL: MissingKey[] = ["address", "coverage", "photos", "document", "price"];

export default async function AdminThreadPage({ params, searchParams }: { params: Promise<{ providerId: string }>; searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const admin = await requireUser(["ADMIN"], "/admin/mensagens");
  const { providerId } = await params;
  const sp = await searchParams;
  const { lang, t } = await getT();
  const p = await db.query.providers.findFirst({ where: eq(providers.id, providerId), with: { location: true, owner: { columns: { name: true, email: true, status: true } } } });
  if (!p) notFound();
  const [messages, missing, coverage] = await Promise.all([openThread(p.id, { id: admin.id, side: "admin" }), providerMissing(p), coverageOf(p.id)]);
  // Texto pronto para pedir o que falta (a pessoa ainda pode editar antes de enviar)
  const prefill = missing.length
    ? `Olá, ${p.responsibleName.split(" ")[0]}! Para concluir a análise do seu cadastro na Planfest, falta:\n${missing.map((k) => `• ${MISSING_LABEL[k][0]}`).join("\n")}\n\nVocê pode completar em Perfil e serviços. Qualquer dúvida, responda por aqui.`
    : "";

  return (
    <>
      <BackLink href="/admin/mensagens">{t("Mensagens", "Messages")}</BackLink>
      <div className="mt-2 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{p.tradeName}</h1>
          <p className="mb-4 text-sm text-ink-soft">{t("Conversa privada entre a equipe Planfest e o fornecedor.", "Private conversation between the Planfest team and the vendor.")}</p>
          <Flash ok={sp.ok} erro={sp.erro} />
          <AdminThread
            messages={messages}
            viewer="admin"
            action={adminThreadMessageAction}
            providerId={p.id}
            lang={lang}
            t={t}
            prefill={messages.length === 0 ? prefill : undefined}
            placeholder={t("Escreva o que o fornecedor precisa enviar ou corrigir.", "Write what the vendor needs to send or fix.")}
          />
        </div>
        <aside className="space-y-4">
          <Panel>
            <h2 className="font-bold">{t("Cadastro", "Profile")}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone={p.status === "APPROVED" ? "green" : p.status === "PENDING_REVIEW" ? "yellow" : "red"}>{p.status === "APPROVED" ? t("Aprovado", "Approved") : p.status === "PENDING_REVIEW" ? t("Aguardando aprovação", "Waiting for approval") : t("Fora do catálogo", "Hidden from catalog")}</Badge>
              {p.verification === "VERIFIED" && <Badge tone="green">{t("Verificado", "Verified")}</Badge>}
              {p.isDemo && <DemoBadge />}
            </div>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div><dt className="inline font-semibold">{t("Responsável: ", "Contact: ")}</dt><dd className="inline">{p.responsibleName} · {p.owner.email} · {p.phone}</dd></div>
              <div><dt className="inline font-semibold">{p.docType}: </dt><dd className="inline">{maskDocument(p.document)}</dd></div>
              <div>
                <dt className="inline font-semibold">{t("Endereço: ", "Address: ")}</dt>
                <dd className="inline">{p.cep ? `${p.addressLine ?? ""}, ${p.addressNumber ?? "S/N"}${p.addressComplement ? ` (${p.addressComplement})` : ""} · ${p.location.name}, ${p.location.city} · CEP ${formatCep(p.cep)}` : t("não informado", "not provided")}</dd>
              </div>
              <div>
                <dt className="inline font-semibold">{t("Atende: ", "Serves: ")}</dt>
                <dd className="inline">{coverage.length ? coverage.map((c) => c.city).join(", ") : t(`não informado (raio de ${p.serviceRadiusKm} km)`, `not provided (${p.serviceRadiusKm} km radius)`)}</dd>
              </div>
            </dl>
          </Panel>
          <Panel>
            <h2 className="font-bold">{t("O que falta", "What is missing")}</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {ALL.map((k) => (
                <li key={k} className="flex items-start gap-2">
                  {missing.includes(k) ? <X className="mt-0.5 size-4 shrink-0 text-pitanga" aria-label={t("falta", "missing")} /> : <Check className="mt-0.5 size-4 shrink-0 text-folha" aria-label={t("ok", "ok")} />}
                  {t(...MISSING_LABEL[k])}
                </li>
              ))}
            </ul>
            {missing.length > 0 && messages.length > 0 && (
              <p className="mt-3 text-xs text-ink-soft">{t("Dica: liste esses itens na sua mensagem.", "Tip: list these items in your message.")}</p>
            )}
            <p className="mt-3 text-sm"><Link href={`/admin/fornecedores?aba=${p.status === "PENDING_REVIEW" ? "aprovar" : "verificar"}`} className="font-semibold underline">{t("Voltar à análise do fornecedor", "Back to the vendor review")}</Link></p>
          </Panel>
        </aside>
      </div>
    </>
  );
}
