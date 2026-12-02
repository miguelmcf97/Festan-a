import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { safeInternalPath } from "@/lib/safe-path";

/** GET /notificacoes/{id}: marca a notificação como lida e abre o item vinculado. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const base = new URL(req.url);
  if (!user) return NextResponse.redirect(new URL(`/entrar?next=${encodeURIComponent("/notificacoes")}`, base));
  const n = await db.query.notifications.findFirst({ where: and(eq(notifications.id, id), eq(notifications.userId, user.id)) });
  if (!n) return NextResponse.redirect(new URL("/notificacoes", base));
  if (!n.readAt) await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, n.id), isNull(notifications.readAt)));
  revalidatePath("/", "layout");
  const link = safeInternalPath(n.link) ?? "/notificacoes";
  return NextResponse.redirect(new URL(link, base), 303);
}
