import { crewColor, crewName } from "@/lib/crews";
import Avatar from "./avatar";

type Entry = { userId: string; name: string; photo: string | null; crewId: number | null; total: number };

export default function AllTimeLeaderboard({ entries, meId }: { entries: Entry[]; meId: string }) {
  const top = entries.slice(0, 10);
  const myIdx = entries.findIndex((e) => e.userId === meId);
  const meInTop = myIdx > -1 && myIdx < 10;
  const me = myIdx > -1 ? entries[myIdx] : null;

  return (
    <section className="rounded-3xl border border-white/10 bg-card p-6 md:p-8">
      <p className="text-[11px] uppercase tracking-[0.25em] text-gold">All time</p>
      <h2 className="mt-1 text-2xl font-light">Points in service</h2>
      <p className="mt-1 text-sm text-white/50">Lifetime attendance points, highest first.</p>

      {top.length === 0 ? (
        <p className="mt-5 text-sm text-white/50">Nothing recorded yet.</p>
      ) : (
        <ol className="mt-5 space-y-2">
          {top.map((e, i) => (
            <li key={e.userId} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-3">
                <span className="w-5 text-white/40">{i + 1}</span>
                <Avatar name={e.name} src={e.photo} size={32} />
                <span className="truncate">
                  {e.name}
                  {e.userId === meId && <span className="ml-2 text-xs text-gold">You</span>}
                </span>
                {e.crewId && (
                  <span className="hidden items-center gap-1.5 text-xs text-white/40 sm:flex">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: crewColor(e.crewId) }} />
                    {crewName(e.crewId)}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-white/60">{e.total} pts</span>
            </li>
          ))}
        </ol>
      )}

      {!meInTop && me && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-gold/30 bg-white/5 p-3 text-sm">
          <span className="flex items-center gap-3">
            <span className="w-5 text-gold">{myIdx + 1}</span>
            <Avatar name={me.name} src={me.photo} size={32} />
            <span>
              {me.name} <span className="text-xs text-gold">You</span>
            </span>
          </span>
          <span className="text-white/60">{me.total} pts</span>
        </div>
      )}
    </section>
  );
}
