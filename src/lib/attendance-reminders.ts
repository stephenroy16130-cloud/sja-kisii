import { after } from "next/server";
import { audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { notifyUsers } from "@/lib/push";

const CREWS = [1, 2, 3, 4];
const GRACE_MS = 60 * 60_000; // only remind once the check-in window has been closed this long

type Candidate = {
  kind: "MEETING" | "FIELD_OP" | "TRAINING";
  eventId: string;
  crewId: number; // 0 means "no specific crew" for a training session
  title: string;
  path: string;
  createdById?: string; // training only, used when crewId is 0
};

async function findUnsubmitted(): Promise<Candidate[]> {
  const cutoff = new Date(Date.now() - GRACE_MS);
  const out: Candidate[] = [];

  const meetings = await db.meeting.findMany({
    where: { archivedAt: null, qrToken: { not: null }, qrExpiresAt: { lte: cutoff } },
    select: { id: true, title: true },
  });
  if (meetings.length > 0) {
    const subs = await db.crewAttendanceSubmission.findMany({
      where: { kind: "MEETING", eventId: { in: meetings.map((m) => m.id) } },
      select: { eventId: true, crewId: true },
    });
    const submitted = new Set(subs.map((s) => `${s.eventId}:${s.crewId}`));
    for (const m of meetings) {
      for (const crewId of CREWS) {
        if (!submitted.has(`${m.id}:${crewId}`)) {
          out.push({ kind: "MEETING", eventId: m.id, crewId, title: m.title, path: "/dashboard/meetings/" + m.id });
        }
      }
    }
  }

  const ops = await db.fieldOp.findMany({
    where: { archivedAt: null, qrToken: { not: null }, qrExpiresAt: { lte: cutoff } },
    select: { id: true, title: true, allCrews: true, crews: { select: { id: true } } },
  });
  if (ops.length > 0) {
    const subs = await db.crewAttendanceSubmission.findMany({
      where: { kind: "FIELD_OP", eventId: { in: ops.map((o) => o.id) } },
      select: { eventId: true, crewId: true },
    });
    const submitted = new Set(subs.map((s) => `${s.eventId}:${s.crewId}`));
    for (const o of ops) {
      const targets = o.allCrews ? CREWS : o.crews.map((c) => c.id);
      for (const crewId of targets) {
        if (!submitted.has(`${o.id}:${crewId}`)) {
          out.push({ kind: "FIELD_OP", eventId: o.id, crewId, title: o.title, path: "/dashboard/fieldops/" + o.id });
        }
      }
    }
  }

  const trainings = await db.training.findMany({
    where: { archivedAt: null, qrToken: { not: null }, status: { not: "REJECTED" }, qrExpiresAt: { lte: cutoff } },
    select: { id: true, title: true, crewId: true, createdById: true },
  });
  if (trainings.length > 0) {
    const subs = await db.crewAttendanceSubmission.findMany({
      where: { kind: "TRAINING", eventId: { in: trainings.map((t) => t.id) } },
      select: { eventId: true },
    });
    const submitted = new Set(subs.map((s) => s.eventId));
    for (const t of trainings) {
      if (!submitted.has(t.id)) {
        out.push({
          kind: "TRAINING",
          eventId: t.id,
          crewId: t.crewId ?? 0,
          title: t.title,
          path: "/dashboard/training/" + t.id,
          createdById: t.createdById,
        });
      }
    }
  }

  return out;
}

// Called (fire-and-forget) whenever a DO-level approver opens Approve attendance.
// No schedule needed: the check just rides along on a page view that already happens routinely.
export function remindUnsubmittedCrews() {
  after(async () => {
    try {
      const candidates = await findUnsubmitted();
      if (candidates.length === 0) return;

      const already = await db.auditLog.findMany({
        where: {
          action: "ATTENDANCE_REMINDER_SENT",
          entity: "Attendance",
          entityId: { in: candidates.map((c) => `${c.kind}:${c.eventId}:${c.crewId}`) },
        },
        select: { entityId: true },
      });
      const remindedSet = new Set(already.map((a) => a.entityId));
      const fresh = candidates.filter((c) => !remindedSet.has(`${c.kind}:${c.eventId}:${c.crewId}`));
      if (fresh.length === 0) return;

      for (const c of fresh) {
        let recipients: string[] = [];
        if (c.kind === "TRAINING" && c.crewId === 0) {
          if (c.createdById) recipients = [c.createdById];
        } else {
          const leaders = await db.user.findMany({
            where: { status: "ACTIVE", isDeveloper: false, crewId: c.crewId, titles: { hasSome: ["SERGEANT", "CORPORAL"] } },
            select: { id: true },
          });
          recipients = leaders.map((l) => l.id);
        }
        if (recipients.length > 0) {
          await notifyUsers(recipients, {
            title: "Attendance not yet submitted",
            body: `${c.title}: please confirm your crew's scans and submit.`,
            url: c.path,
            tag: "attendance-reminder-" + c.eventId + "-" + c.crewId,
          });
        }
        await audit(null, "ATTENDANCE_REMINDER_SENT", "Attendance", `${c.kind}:${c.eventId}:${c.crewId}`, { crewId: c.crewId });
      }
    } catch (e) {
      console.error("attendance reminder failed", e);
    }
  });
}
