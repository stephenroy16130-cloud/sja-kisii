import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { route } from "@/lib/http";

const schema = z.object({ resultId: z.string().min(1) });

export const POST = route(async (req: Request) => {
  const actor = await requireUser();
  const { resultId } = schema.parse(await req.json());
  await db.motwSeen.upsert({
    where: { resultId_userId: { resultId, userId: actor.id } },
    update: {},
    create: { resultId, userId: actor.id },
  });
  return Response.json({ ok: true });
});
