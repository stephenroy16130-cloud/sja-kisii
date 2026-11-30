import { after } from "next/server";
import { audit, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { notifyUsers } from "@/lib/push";

// Submitting means: my crew's scans for this meeting are reviewed and ready for DO Admin.
// Can be submitted again later (e.g. a late scan came in) — it just updates who/when.
// Members with an approved apology are marked Excused automatically, same as the old manual form did.
export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const actor = await requirePermission("crew:record_attendance");
  const crewId = actor.crewId;
  if (!crewId) throw new HttpError(400, "You are not assigned to a crew");

  const { id } = await ctx.params;
  const meeting = await db.meeting.findUnique({ where: { id }, select: { title: true, archivedAt: true } });
  if (!meeting) throw new HttpError(404, "Meeting not found");
  if (meeting.archivedAt) throw new HttpError(409, "This meeting is archived");

  const stillPending = await db.checkIn.count({ where: { kind: "MEETING", eventId: id, crewId, status: "PENDING" } });
  if (stillPending > 0) throw new HttpError(409, `${stillPending} scan(s) in your crew still need a decision before you submit.`);

  const excusedRows = await db.apology.findMany({
    where: { meetingId: id, status: "APPROVED", user: { crewId } },
    select: { userId: true },
  });
  if (excusedRows.length > 0) {
    const existing = await db.attendanceRecord.findMany({
      where: { meetingId: id, userId: { in: excusedRows.map((e) => e.userId) } },
      select: { userId: true },
    });
    const already = new Set(existing.map((e) => e.userId));
    const toCreate = excusedRows.filter((e) => !already.has(e.userId));
    if (toCreate.length > 0) {
      await db.attendanceRecord.createMany({
        data: toCreate.map((e) => ({
          eventType: "MEETING" as const,
          meetingId: id,
          userId: e.userId,
          crewId,
          status: "EXCUSED" as const,
          recordedById: actor.id,
        })),
      });
    }
  }

  const existingSub = await db.crewAttendanceSubmission.findUnique({
    where: { kind_eventId_crewId: { kind: "MEETING", eventId: id, crewId } },
    select: { submittedById: true },
  });

  const row = await db.crewAttendanceSubmission.upsert({
    where: { kind_eventId_crewId: { kind: "MEETING", eventId: id, crewId } },
    update: { submittedById: actor.id, submittedAt: new Date() },
    create: { kind: "MEETING", eventId: id, crewId, submittedById: actor.id },
  });

  await audit(actor.id, "ATTENDANCE_SUBMITTED", "Meeting", id, { crewId, updated: Boolean(existingSub) });

  if (existingSub && existingSub.submittedById !== actor.id) {
    after(() =>
      notifyUsers([existingSub.submittedById], {
        title: "Attendance submission updated",
        body: `${actor.fullName} updated your submission for ${meeting.title}.`,
        url: "/dashboard/meetings/" + id,
        tag: "submit-" + id + "-" + crewId,
      })
    );
  }
  return Response.json({ submittedAt: row.submittedAt });
});
