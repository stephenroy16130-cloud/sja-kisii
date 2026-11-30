import { after } from "next/server";
import { audit, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { targetCrewIds } from "@/lib/fieldops";
import { HttpError, route } from "@/lib/http";
import { notifyUsers } from "@/lib/push";

// A crew's own Sergeant or Corporal submits their crew's reviewed scans. No cross-crew override.
export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const actor = await requirePermission("crew:record_attendance");
  const crewId = actor.crewId;
  if (!crewId) throw new HttpError(400, "You are not assigned to a crew");

  const { id } = await ctx.params;
  const op = await db.fieldOp.findUnique({ where: { id }, include: { crews: { select: { id: true } } } });
  if (!op) throw new HttpError(404, "Operation not found");
  if (op.archivedAt) throw new HttpError(409, "This operation is archived");
  if (!targetCrewIds(op).includes(crewId)) throw new HttpError(400, "This operation does not include your crew");

  const stillPending = await db.checkIn.count({ where: { kind: "FIELD_OP", eventId: id, crewId, status: "PENDING" } });
  if (stillPending > 0) throw new HttpError(409, `${stillPending} scan(s) in your crew still need a decision before you submit.`);

  const existing = await db.crewAttendanceSubmission.findUnique({
    where: { kind_eventId_crewId: { kind: "FIELD_OP", eventId: id, crewId } },
    select: { submittedById: true },
  });
  const row = await db.crewAttendanceSubmission.upsert({
    where: { kind_eventId_crewId: { kind: "FIELD_OP", eventId: id, crewId } },
    update: { submittedById: actor.id, submittedAt: new Date() },
    create: { kind: "FIELD_OP", eventId: id, crewId, submittedById: actor.id },
  });

  await audit(actor.id, "ATTENDANCE_SUBMITTED", "FieldOp", id, { crewId, updated: Boolean(existing) });
  if (existing && existing.submittedById !== actor.id) {
    after(() =>
      notifyUsers([existing.submittedById], {
        title: "Attendance submission updated",
        body: `${actor.fullName} updated your submission for ${op.title}.`,
        url: "/dashboard/fieldops/" + id,
        tag: "submit-" + id + "-" + crewId,
      })
    );
  }
  return Response.json({ submittedAt: row.submittedAt });
});
