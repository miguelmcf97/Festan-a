import { NextResponse } from "next/server";
import { processBookingReminders } from "@/server/services/quotes";
import { runRetention } from "@/server/services/account";

/**
 * Agendador opcional (VPS: cron a cada hora) para os avisos de prazo das reservas e os prazos de guarda (LGPD).
 * curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/lembretes
 * Sem CRON_SECRET configurado, a rota fica desligada; os avisos continuam saindo após as páginas.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Não encontrado", { status: 404 });
  return NextResponse.json({ ...(await processBookingReminders(true)), retencao: await runRetention() });
}
