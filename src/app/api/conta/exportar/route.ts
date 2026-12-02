import { NextResponse } from "next/server";
import { audit, getCurrentUser } from "@/server/auth";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { exportUserData } from "@/server/services/account";

/** Exportação dos dados da própria conta (LGPD art. 18, II e V). Só a pessoa logada, só os dela. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Entre na sua conta." }, { status: 401 });
  const rl = await rateLimit(`export:${user.id}`, LIMITS.accountDelete.limit, LIMITS.accountDelete.windowMs);
  if (!rl.ok) return NextResponse.json({ error: "Muitas exportações seguidas. Tente mais tarde." }, { status: 429 });
  const data = await exportUserData(user.id);
  if (!data) return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });
  await audit(user.id, "account.export", "user", user.id);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="planfest-meus-dados-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
