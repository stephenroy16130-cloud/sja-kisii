import { db } from "./db";

export type NamedMember = { id: string; name: string };
export type CompiledCrew = {
  crewId: number;
  label?: string; // overrides the crew name (e.g. "All members", "Band")
  submitted: { by: string; at: Date } | null;
  present: NamedMember[];
  absent: NamedMember[];
  excused: NamedMember[];
};
export type CompiledEvent = { id: string; title: string; date: Date; crews: CompiledCrew[]; hidden?: boolean };

const CREWS = [1, 2, 3, 4];

// Meetings whose Sergeant or Corporal has submitted, compiled crew by crew.
export async function compiledMeetings(includeHidden = false): Promise<CompiledEvent[]> {
  const meetings = await db.meeting.findMany({
    where: { archivedAt: null, qrToken: { not: null }, ...(includeHidden ? {} : { hiddenFromReview: false }) },
    orderBy: { startsAt: "desc" },
    take: 25,
    select: { id: true, title: true, startsAt: true, hiddenFromReview: true },
  });
  if (meetings.length === 0) return [];
  const ids = meetings.map((m) => m.id);

  const [submissions, records, apologies, members] = await Promise.all([
    db.crewAttendanceSubmission.findMany({
      where: { kind: "MEETING", eventId: { in: ids } },
      include: { submittedBy: { select: { fullName: true } } },
    }),
    db.attendanceRecord.findMany({ where: { meetingId: { in: ids } }, select: { meetingId: true, userId: true, status: true } }),
    db.apology.findMany({ where: { meetingId: { in: ids }, status: "APPROVED" }, select: { meetingId: true, userId: true } }),
    db.user.findMany({
      where: { status: "ACTIVE", isDeveloper: false, crewId: { not: null } },
      select: { id: true, fullName: true, crewId: true },
    }),
  ]);

  const subByKey = new Map(submissions.map((s) => [`${s.eventId}:${s.crewId}`, s]));
  const statusByKey = new Map(records.map((r) => [`${r.meetingId}:${r.userId}`, r.status]));
  const apologyKey = new Set(apologies.map((a) => `${a.meetingId}:${a.userId}`));
  const byCrew = new Map<number, NamedMember[]>();
  for (const m of members) {
    if (!m.crewId) continue;
    const arr = byCrew.get(m.crewId) ?? [];
    arr.push({ id: m.id, name: m.fullName });
    byCrew.set(m.crewId, arr);
  }

  const out: CompiledEvent[] = [];
  for (const m of meetings) {
    const crews: CompiledCrew[] = CREWS.map((crewId) => {
      const sub = subByKey.get(`${m.id}:${crewId}`);
      if (!sub) return { crewId, submitted: null, present: [], absent: [], excused: [] };
      const present: NamedMember[] = [];
      const absent: NamedMember[] = [];
      const excused: NamedMember[] = [];
      for (const u of byCrew.get(crewId) ?? []) {
        const status = statusByKey.get(`${m.id}:${u.id}`);
        if (status === "PRESENT") present.push(u);
        else if (status === "EXCUSED" || apologyKey.has(`${m.id}:${u.id}`)) excused.push(u);
        else absent.push(u);
      }
      return { crewId, submitted: { by: sub.submittedBy.fullName, at: sub.submittedAt }, present, absent, excused };
    });
    if (crews.some((c) => c.submitted)) out.push({ id: m.id, title: m.title, date: m.startsAt, crews, hidden: m.hiddenFromReview });
  }
  return out;
}

// Field operations: each target crew's own Sergeant or Corporal submits. No excused concept here.
export async function compiledFieldOps(): Promise<CompiledEvent[]> {
  const ops = await db.fieldOp.findMany({
    where: { archivedAt: null, qrToken: { not: null } },
    orderBy: { startsAt: "desc" },
    take: 25,
    select: { id: true, title: true, startsAt: true, allCrews: true, crews: { select: { id: true } } },
  });
  if (ops.length === 0) return [];
  const ids = ops.map((o) => o.id);

  const [submissions, records, members] = await Promise.all([
    db.crewAttendanceSubmission.findMany({
      where: { kind: "FIELD_OP", eventId: { in: ids } },
      include: { submittedBy: { select: { fullName: true } } },
    }),
    db.attendanceRecord.findMany({ where: { fieldOpId: { in: ids } }, select: { fieldOpId: true, userId: true, status: true } }),
    db.user.findMany({
      where: { status: "ACTIVE", isDeveloper: false, crewId: { not: null } },
      select: { id: true, fullName: true, crewId: true },
    }),
  ]);

  const subByKey = new Map(submissions.map((s) => [`${s.eventId}:${s.crewId}`, s]));
  const statusByKey = new Map(records.map((r) => [`${r.fieldOpId}:${r.userId}`, r.status]));
  const byCrew = new Map<number, NamedMember[]>();
  for (const m of members) {
    if (!m.crewId) continue;
    const arr = byCrew.get(m.crewId) ?? [];
    arr.push({ id: m.id, name: m.fullName });
    byCrew.set(m.crewId, arr);
  }

  const out: CompiledEvent[] = [];
  for (const o of ops) {
    const targets = o.allCrews ? CREWS : o.crews.map((c) => c.id);
    const crews: CompiledCrew[] = targets.map((crewId) => {
      const sub = subByKey.get(`${o.id}:${crewId}`);
      if (!sub) return { crewId, submitted: null, present: [], absent: [], excused: [] };
      const present: NamedMember[] = [];
      const absent: NamedMember[] = [];
      for (const u of byCrew.get(crewId) ?? []) {
        if (statusByKey.get(`${o.id}:${u.id}`) === "PRESENT") present.push(u);
        else absent.push(u);
      }
      return { crewId, submitted: { by: sub.submittedBy.fullName, at: sub.submittedAt }, present, absent, excused: [] };
    });
    if (crews.some((c) => c.submitted)) out.push({ id: o.id, title: o.title, date: o.startsAt, crews });
  }
  return out;
}

// Training: one submission per session (sentinel crewId 0 for "the whole roster"), since
// a session's recorder is the creator (DSM, a crew leader, or the Band Lead), not one per crew.
export async function compiledTrainings(): Promise<CompiledEvent[]> {
  const sessions = await db.training.findMany({
    where: { archivedAt: null, qrToken: { not: null }, status: { not: "REJECTED" } },
    orderBy: { heldAt: "desc" },
    take: 25,
    select: { id: true, title: true, heldAt: true, crewId: true, type: true },
  });
  if (sessions.length === 0) return [];
  const ids = sessions.map((s) => s.id);

  const [submissions, records] = await Promise.all([
    db.crewAttendanceSubmission.findMany({
      where: { kind: "TRAINING", eventId: { in: ids } },
      include: { submittedBy: { select: { fullName: true } } },
    }),
    db.attendanceRecord.findMany({ where: { trainingId: { in: ids } }, select: { trainingId: true, userId: true, status: true, user: { select: { fullName: true } } } }),
  ]);
  const subByEvent = new Map(submissions.map((s) => [s.eventId, s]));

  const out: CompiledEvent[] = [];
  for (const s of sessions) {
    const sub = subByEvent.get(s.id);
    if (!sub) continue; // only show sessions that have been submitted
    const mine = records.filter((r) => r.trainingId === s.id);
    const present = mine.filter((r) => r.status === "PRESENT").map((r) => ({ id: r.userId, name: r.user.fullName }));
    const absent = mine.filter((r) => r.status !== "PRESENT").map((r) => ({ id: r.userId, name: r.user.fullName }));
    const label = s.type === "BAND" ? "Band" : s.crewId === null ? "All members" : undefined;
    out.push({
      id: s.id,
      title: s.title,
      date: s.heldAt,
      crews: [{ crewId: s.crewId ?? 0, label, submitted: { by: sub.submittedBy.fullName, at: sub.submittedAt }, present, absent, excused: [] }],
    });
  }
  return out;
}
