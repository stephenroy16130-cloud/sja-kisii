import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/auth";
import { BAND_TITLES } from "@/lib/band";
import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { can } from "@/lib/rbac";

// Training has no fixed one-crew-per-leader shape (drills can cover everyone, band practice
// covers band members only), so the recorder here is whoever could record attendance on the
// page itself: the session's creator, DO Training, or the Band Lead for band sessions.
// Sentinel crewId 0 marks "the whole roster for this session" rather than one real crew.
export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const actor = await requireUser();
  const { id } = await ctx.params;

  const training = await db.training.findUnique({ where: { id } });
  if (!training) throw new HttpError(404, "Training record not found");

  const verifier = can(actor, "training:verify");
  const band = training.type === "BAND";
  const bandLead = band && can(actor, "band:issue_instruments");
  if (training.createdById !== actor.id && !verifier && !bandLead) {
    throw new HttpError(403, "Only the creator of this record or DO Training can submit attendance");
  }
  if (training.status === "REJECTED") throw new HttpError(409, "This record was rejected");
  if (training.status === "VERIFIED" && !verifier && !band) {
    throw new HttpError(409, "Verified records are locked. Ask DO Training to change them.");
  }

  const stillPending = await db.checkIn.count({ where: { kind: "TRAINING", eventId: id, status: "PENDING" } });
  if (stillPending > 0) throw new HttpError(409, `${stillPending} scan(s) still need a decision before you submit.`);

  const subCrewId = training.crewId ?? 0;
  const existing = await db.crewAttendanceSubmission.findUnique({
    where: { kind_eventId_crewId: { kind: "TRAINING", eventId: id, crewId: subCrewId } },
    select: { submittedById: true },
  });
  const row = await db.crewAttendanceSubmission.upsert({
    where: { kind_eventId_crewId: { kind: "TRAINING", eventId: id, crewId: subCrewId } },
    update: { submittedById: actor.id, submittedAt: new Date() },
    create: { kind: "TRAINING", eventId: id, crewId: subCrewId, submittedById: actor.id },
  });

  await audit(actor.id, "ATTENDANCE_SUBMITTED", "Training", id, { crewId: subCrewId, updated: Boolean(existing) });
  return Response.json({ submittedAt: row.submittedAt });
});
