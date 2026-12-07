import { z } from "zod";
import { audit, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";

export const PUT = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const actor = await requirePermission("meeting:manage");
  const { id } = await ctx.params;
  const { hidden } = z.object({ hidden: z.boolean() }).parse(await req.json());

  const m = await db.meeting.findUnique({ where: { id }, select: { title: true } });
  if (!m) throw new HttpError(404, "Meeting not found");

  await db.meeting.update({ where: { id }, data: { hiddenFromReview: hidden } });
  await audit(actor.id, hidden ? "MEETING_HIDDEN_FROM_REVIEW" : "MEETING_SHOWN_IN_REVIEW", "Meeting", id, { title: m.title });
  return Response.json({ hidden });
});
