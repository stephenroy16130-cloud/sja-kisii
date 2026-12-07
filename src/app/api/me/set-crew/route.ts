import { z } from "zod";
import { audit, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";

// The Superintendent has no crew (they are above the crew structure) but still needs one to
// check in to activities. Unlike every other member, they choose their own and can change it
// freely, with no approval step.
export const PUT = route(async (req: Request) => {
  const actor = await requireUser();
  if (!actor.isSuperintendent) throw new HttpError(403, "Only the Divisional Superintendent can set their own crew this way.");

  const { crewId } = z.object({ crewId: z.number().int().min(1).max(4) }).parse(await req.json());
  const before = actor.crewId;
  await db.user.update({ where: { id: actor.id }, data: { crewId } });
  await audit(actor.id, "SUPERINTENDENT_CREW_SET", "User", actor.id, { before, after: crewId });
  return Response.json({ crewId });
});
