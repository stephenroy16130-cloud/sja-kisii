import type { AttendanceStatus, EventType, Prisma } from "@prisma/client";
import { db } from "./db";
import { BAND_POINTS } from "./points";
import { displayName, socialPhoto } from "./profile";
import { currentWeek, lastFinalizableWeekStart, weekEndOf, weekLabel, weekStartOf, WEEK_MS } from "./weeks";

export const POINTS: Record<EventType, number> = { MEETING: 10, FIELD_OP: 15, TRAINING: 10 };
export const PERFECT_WEEK_BONUS = 5;
const MAX_LOOKBACK_WEEKS = 52;

export type Standing = {
  userId: string;
  fullName: string;
  name: string;
  photo: string | null;
  crewId: number | null;
  points: number;
  optional: number; // Field Ops + Training attended
  band: number; // band practice points: only used as the last tie-break
  perfect: boolean;
};

type Rec = { type: EventType; status: AttendanceStatus };

// Standings for one week, sorted: points, then optional activities, then band points.
// No further tiebreak — members equal on all three are a genuine tie.
export async function computeStandings(start: Date, end: Date): Promise<Standing[]> {
  const range = { gte: start, lt: end };
  const records = await db.attendanceRecord.findMany({
    where: {
      OR: [
        { meeting: { startsAt: range } },
        { fieldOp: { startsAt: range } },
        { training: { heldAt: range, status: "VERIFIED", type: { not: "BAND" } } }, // only verified, non-band training counts
      ],
    },
    select: {
      userId: true, crewId: true, eventType: true, status: true,
      meetingId: true, fieldOpId: true, trainingId: true,
    },
  });
  if (records.length === 0) return [];

  // Which events each crew had attendance taken for, and what each member's record says
  const crewEvents = new Map<number | null, Set<string>>();
  const byUser = new Map<string, Map<string, Rec>>();
  for (const r of records) {
    const id = r.meetingId ?? r.fieldOpId ?? r.trainingId;
    if (!id) continue;
    const key = `${r.eventType}:${id}`;

    let set = crewEvents.get(r.crewId);
    if (!set) { set = new Set(); crewEvents.set(r.crewId, set); }
    set.add(key);

    let mine = byUser.get(r.userId);
    if (!mine) { mine = new Map(); byUser.set(r.userId, mine); }
    mine.set(key, { type: r.eventType, status: r.status });
  }

  // Band practice points never add to the weekly score. They only break a tie.
  const bandRows = await db.attendanceRecord.groupBy({
    by: ["userId"],
    where: { eventType: "TRAINING", status: "PRESENT", training: { type: "BAND", status: "VERIFIED", heldAt: range } },
    _count: { _all: true },
  });
  const bandPts = new Map(bandRows.map((b) => [b.userId, b._count._all * BAND_POINTS]));

  const users = await db.user.findMany({
    where: { id: { in: [...byUser.keys()] }, status: "ACTIVE", isDeveloper: false },
    select: { id: true, fullName: true, preferredName: true, socialPhotoAt: true, crewId: true },
  });

  const out: Standing[] = [];
  for (const u of users) {
    const mine = byUser.get(u.id);
    if (!mine) continue;

    let points = 0;
    let optional = 0;
    for (const rec of mine.values()) {
      if (rec.status !== "PRESENT") continue;
      points += POINTS[rec.type];
      if (rec.type !== "MEETING") optional++;
    }
    if (points === 0) continue;

    // Perfect week: present at every event the crew had attendance taken for (excused ones skipped)
    let applicable = 0;
    let present = 0;
    for (const key of crewEvents.get(u.crewId) ?? []) {
      const rec = mine.get(key);
      if (rec?.status === "EXCUSED") continue;
      applicable++;
      if (rec?.status === "PRESENT") present++;
    }
    const perfect = applicable > 0 && present === applicable;
    if (perfect) points += PERFECT_WEEK_BONUS;

    out.push({
      userId: u.id, fullName: u.fullName, name: displayName(u), photo: socialPhoto(u), crewId: u.crewId,
      points, optional, perfect, band: bandPts.get(u.id) ?? 0,
    });
  }

  out.sort((a, b) => b.points - a.points || b.optional - a.optional || b.band - a.band);
  return out;
}

// Everyone tied at the very top of the week: equal on points, optional activities and band points.
// This is now the full set of Members of the Week for that week, not just the first one listed.
export function topGroup(standings: Standing[]): Standing[] {
  if (standings.length === 0) return [];
  const top = standings[0];
  return standings.filter((s) => s.points === top.points && s.optional === top.optional && s.band === top.band);
}

// Fair ranking: everyone tied shares the same rank number, and the next rank accounts for the group size.
export function rankOf(standings: Standing[], userId: string): { rank: number; tiedWith: number } | null {
  const mine = standings.find((s) => s.userId === userId);
  if (!mine) return null;
  let better = 0;
  let tiedCount = 0;
  for (const s of standings) {
    const ahead =
      s.points > mine.points ||
      (s.points === mine.points && s.optional > mine.optional) ||
      (s.points === mine.points && s.optional === mine.optional && s.band > mine.band);
    const equal = s.points === mine.points && s.optional === mine.optional && s.band === mine.band;
    if (ahead) better++;
    else if (equal) tiedCount++;
  }
  return { rank: better + 1, tiedWith: tiedCount - 1 };
}

// Crowns every finished week that has no result yet. Safe to call often (one cheap query when up to date).
export async function finalizeCompletedWeeks() {
  const lastFinal = lastFinalizableWeekStart();
  const latest = await db.weeklyResult.findFirst({ orderBy: { weekStart: "desc" }, select: { weekStart: true } });
  if (latest && latest.weekStart.getTime() >= lastFinal.getTime()) return;

  let from: Date;
  if (latest) {
    from = new Date(latest.weekStart.getTime() + WEEK_MS);
  } else {
    const [m, f, t] = await Promise.all([
      db.meeting.aggregate({ _min: { startsAt: true } }),
      db.fieldOp.aggregate({ _min: { startsAt: true } }),
      db.training.aggregate({ _min: { heldAt: true } }),
    ]);
    const dates = [m._min.startsAt, f._min.startsAt, t._min.heldAt].filter((d): d is Date => d !== null);
    if (dates.length === 0) return;
    from = weekStartOf(new Date(Math.min(...dates.map((d) => d.getTime()))));
  }
  const floor = new Date(lastFinal.getTime() - MAX_LOOKBACK_WEEKS * WEEK_MS);
  if (from.getTime() < floor.getTime()) from = floor;

  for (let ws = from; ws.getTime() <= lastFinal.getTime(); ws = new Date(ws.getTime() + WEEK_MS)) {
    const standings = await computeStandings(ws, weekEndOf(ws));
    const winners = topGroup(standings);
    await db.weeklyResult.upsert({
      where: { weekStart: ws },
      update: {},
      create: {
        weekStart: ws,
        weekEnd: weekEndOf(ws),
        winnerId: winners[0]?.userId ?? null, // kept only so very old reports reading this field still work
        winnerIds: winners.map((w) => w.userId),
        winners: winners.map((w) => ({
          userId: w.userId, name: w.name, photo: w.photo, crewId: w.crewId, points: w.points,
        })) as unknown as Prisma.InputJsonValue,
        points: winners[0]?.points ?? 0,
        optionalCount: winners[0]?.optional ?? 0,
        perfectWeek: winners.some((w) => w.perfect),
        topFive: standings.slice(0, 5).map((s) => ({
          userId: s.userId, name: s.fullName, points: s.points, optional: s.optional, perfect: s.perfect,
        })),
      },
    });
  }
}

type StoredWinner = { userId: string; name: string; photo: string | null; crewId: number | null; points: number };

// Everything the dashboard needs for Hall of Fame and the Trophy Case
export async function loadMotw(userId: string) {
  try {
    await finalizeCompletedWeeks();
  } catch (e) {
    console.error("Member of the Week finalize failed", e);
  }

  const { start, end } = currentWeek();
  try {
    const [standings, lastResult, allResults, myHistory] = await Promise.all([
      computeStandings(start, end),
      db.weeklyResult.findFirst({
        where: { winnerIds: { isEmpty: false } },
        orderBy: { weekStart: "desc" },
        select: { weekStart: true, winners: true },
      }),
      db.weeklyResult.findMany({ where: { winnerIds: { isEmpty: false } }, select: { winnerIds: true } }),
      db.weeklyResult.findMany({
        where: { winnerIds: { has: userId } },
        orderBy: { weekStart: "desc" },
        take: 5,
        select: { weekStart: true, points: true },
      }),
    ]);

    const wins = new Map<string, number>();
    for (const r of allResults) for (const id of r.winnerIds) wins.set(id, (wins.get(id) ?? 0) + 1);

    const group = topGroup(standings);
    const groupIds = new Set(group.map((g) => g.userId));
    const leaders = standings.slice(0, Math.max(3, group.length)).map((s) => ({
      userId: s.userId, name: s.name, photo: s.photo, crewId: s.crewId, points: s.points,
      wins: wins.get(s.userId) ?? 0, tied: groupIds.has(s.userId),
    }));

    const lastWinnersRaw = Array.isArray(lastResult?.winners) ? (lastResult.winners as unknown as StoredWinner[]) : [];
    const lastWinners = lastWinnersRaw
      .filter((w) => w && typeof w.userId === "string")
      .map((w) => ({ userId: w.userId, name: w.name, photo: w.photo, crewId: w.crewId, points: w.points, wins: wins.get(w.userId) ?? 0 }));

    const myRank = rankOf(standings, userId);
    const mine = standings.find((s) => s.userId === userId);

    return {
      hall: {
        weekLabel: weekLabel(start),
        leaders,
        last: lastResult ? { weekLabel: weekLabel(lastResult.weekStart), winners: lastWinners } : null,
      },
      myWins: wins.get(userId) ?? 0,
      myHistory: myHistory.map((h) => ({ weekLabel: weekLabel(h.weekStart), points: h.points })),
      myWeek: {
        points: mine?.points ?? 0,
        rank: myRank?.rank ?? null,
        tiedWith: myRank?.tiedWith ?? 0,
        perfect: mine?.perfect ?? false,
      },
    };
  } catch (err) {
    console.error("[loadMotw] Error loading MOTW data:", err);
    return {
      hall: { weekLabel: weekLabel(start), leaders: [], last: null },
      myWins: 0,
      myHistory: [],
      myWeek: { points: 0, rank: null, tiedWith: 0, perfect: false },
    };
  }
}
