import type { EventType } from "@prisma/client";
import { db } from "./db";
import { BAND_POINTS, FIELD_OP_POINTS, MEETING_POINTS, TRAINING_POINTS } from "./points";
import { displayName, socialPhoto } from "./profile";

export type ServicePointsData = {
  total: number;
  meetings: number;
  fieldOps: number;
  training: number;
  band: number;
};

// Everything a member has earned by attending, since they joined. Two cheap queries.
export async function servicePoints(userId: string): Promise<ServicePointsData> {
  const [rows, bandCount] = await Promise.all([
    db.attendanceRecord.groupBy({
      by: ["eventType"],
      where: {
        userId,
        status: "PRESENT",
        OR: [
          { eventType: "MEETING" },
          { eventType: "FIELD_OP" },
          { eventType: "TRAINING", training: { status: "VERIFIED", type: { not: "BAND" } } },
        ],
      },
      _count: { _all: true },
    }),
    db.attendanceRecord.count({
      where: { userId, status: "PRESENT", eventType: "TRAINING", training: { type: "BAND", status: "VERIFIED" } },
    }),
  ]);
  const n = (t: EventType) => rows.find((r) => r.eventType === t)?._count._all ?? 0;
  const meetings = n("MEETING") * MEETING_POINTS;
  const fieldOps = n("FIELD_OP") * FIELD_OP_POINTS;
  const training = n("TRAINING") * TRAINING_POINTS;
  const band = bandCount * BAND_POINTS;
  return { total: meetings + fieldOps + training + band, meetings, fieldOps, training, band };
}

export type AllTimeEntry = { userId: string; name: string; photo: string | null; crewId: number | null; total: number };

// Every active member, ranked by lifetime service points, highest first.
export async function allTimeLeaderboard(): Promise<AllTimeEntry[]> {
  const [meetingRows, fieldOpRows, trainingRows, bandRows, users] = await Promise.all([
    db.attendanceRecord.groupBy({ by: ["userId"], where: { status: "PRESENT", eventType: "MEETING" }, _count: { _all: true } }),
    db.attendanceRecord.groupBy({ by: ["userId"], where: { status: "PRESENT", eventType: "FIELD_OP" }, _count: { _all: true } }),
    db.attendanceRecord.groupBy({
      by: ["userId"],
      where: { status: "PRESENT", eventType: "TRAINING", training: { status: "VERIFIED", type: { not: "BAND" } } },
      _count: { _all: true },
    }),
    db.attendanceRecord.groupBy({
      by: ["userId"],
      where: { status: "PRESENT", eventType: "TRAINING", training: { status: "VERIFIED", type: "BAND" } },
      _count: { _all: true },
    }),
    db.user.findMany({
      where: { status: "ACTIVE", isDeveloper: false },
      select: { id: true, fullName: true, preferredName: true, socialPhotoAt: true, crewId: true },
    }),
  ]);

  const totals = new Map<string, number>();
  const add = (rows: { userId: string; _count: { _all: number } }[], perEvent: number) => {
    for (const r of rows) totals.set(r.userId, (totals.get(r.userId) ?? 0) + r._count._all * perEvent);
  };
  add(meetingRows, MEETING_POINTS);
  add(fieldOpRows, FIELD_OP_POINTS);
  add(trainingRows, TRAINING_POINTS);
  add(bandRows, BAND_POINTS);

  return users
    .map((u) => ({ userId: u.id, name: displayName(u), photo: socialPhoto(u), crewId: u.crewId, total: totals.get(u.id) ?? 0 }))
    .sort((a, b) => b.total - a.total);
}
