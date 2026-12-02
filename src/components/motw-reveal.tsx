import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import MotwRevealClient from "./motw-reveal-client";

const WINDOW_MS = 28 * 86_400_000; // a result older than four weeks is no longer shown

type StoredWinner = { userId: string; name: string; photo: string | null; crewId: number | null; points: number };

// Shown to every member once per finalised week — whether or not they're a winner.
export default async function MotwReveal() {
  try {
    const user = await getCurrentUser();
    if (!user || user.isDeveloper || !user.hasCompletedOnboarding) return null;

    const recent = await db.weeklyResult.findMany({
      where: { weekStart: { gte: new Date(Date.now() - WINDOW_MS) }, winnerIds: { isEmpty: false } },
      orderBy: { weekStart: "desc" },
      take: 5,
      select: { id: true, weekStart: true, winners: true },
    });
    if (recent.length === 0) return null;

    const seen = await db.motwSeen.findMany({
      where: { userId: user.id, resultId: { in: recent.map((r) => r.id) } },
      select: { resultId: true },
    });
    const seenIds = new Set(seen.map((s) => s.resultId));
    const row = recent.find((r) => !seenIds.has(r.id));
    if (!row) return null;

    const winners = (Array.isArray(row.winners) ? (row.winners as unknown as StoredWinner[]) : []).filter(
      (w) => w && typeof w.userId === "string"
    );
    if (winners.length === 0) return null;

    const week = new Date(row.weekStart).toLocaleDateString("en-KE", {
      day: "numeric",
      month: "short",
      timeZone: "Africa/Nairobi",
    });

    return <MotwRevealClient resultId={row.id} week={week} winners={winners} meId={user.id} />;
  } catch (err) {
    console.error("[MotwReveal] Error loading reveal modal:", err);
    return null;
  }
}
