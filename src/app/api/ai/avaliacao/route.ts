import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { clientIp, getAnonKey, getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { aiConversations, aiMessages } from "@/server/db/schema";
import { rateLimit } from "@/server/security/rate-limit";
import { sameOrigin } from "@/server/security/origin";

/**
 * POST /api/ai/avaliacao  { messageId, value: 1 | -1, note? }
 * A pessoa avalia uma resposta da IA ("ajudou" / "não ajudou"). Só a dona da conversa avalia.
 * As avaliações aparecem em Administração → IA e orientam as próximas versões do prompt.
 */
const schema = z.object({
  messageId: z.string().min(1).max(64),
  value: z.union([z.literal(1), z.literal(-1)]),
  note: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Origem não permitida." }, { status: 403 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Avaliação inválida." }, { status: 400 });
  const rl = await rateLimit(`ai-fb:${await clientIp()}`, 60, 60 * 60_000);
  if (!rl.ok) return Response.json({ error: "Muitas avaliações seguidas." }, { status: 429 });

  const user = await getCurrentUser();
  const anon = user ? null : await getAnonKey(false);
  const [row] = await db
    .select({ id: aiMessages.id })
    .from(aiMessages)
    .innerJoin(aiConversations, eq(aiConversations.id, aiMessages.conversationId))
    .where(
      and(
        eq(aiMessages.id, parsed.data.messageId),
        eq(aiMessages.role, "ASSISTANT"),
        user ? eq(aiConversations.userId, user.id) : eq(aiConversations.anonymousKey, anon ?? "__none__"),
      ),
    );
  if (!row) return Response.json({ error: "Resposta não encontrada." }, { status: 404 });
  await db
    .update(aiMessages)
    .set({ feedback: parsed.data.value, feedbackNote: parsed.data.value === -1 ? parsed.data.note || null : null, feedbackAt: new Date() })
    .where(eq(aiMessages.id, row.id));
  return Response.json({ ok: true });
}
