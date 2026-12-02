import { crewColor, crewName } from "@/lib/crews";
import Avatar from "./avatar";
import TrophyBadge from "./trophy-badge";

export type HallEntry = {
  userId: string;
  name: string;
  photo: string | null;
  crewId: number | null;
  points: number;
  wins: number;
  tied?: boolean;
};
export type HallData = {
  weekLabel: string;
  leaders: HallEntry[];
  last: { weekLabel: string; winners: HallEntry[] } | null;
};

function CrewTag({ id }: { id: number | null }) {
  if (!id) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-white/50">
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: crewColor(id) }} />
      {crewName(id)}
    </span>
  );
}

function WinnerTile({ e, meId }: { e: HallEntry; meId: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
      <Avatar name={e.name} src={e.photo} size={56} />
      <p className="flex flex-wrap items-center justify-center gap-2 text-sm font-light">
        {e.name}
        {e.userId === meId && <span className="text-xs text-gold">You</span>}
      </p>
      <TrophyBadge count={e.wins} size={28} />
      <CrewTag id={e.crewId} />
      <span className="text-xs text-gold">{e.points} pts</span>
    </div>
  );
}

export default function HallOfFame({ data, meId }: { data: HallData; meId: string }) {
  const tiedLeaders = data.leaders.filter((l) => l.tied);
  const restLeaders = data.leaders.filter((l) => !l.tied);

  return (
    <section className="vignette-dark relative overflow-hidden rounded-3xl border border-gold/30 p-6 md:p-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.25em] text-gold">Hall of Fame</p>
          <h2 className="mt-1 text-2xl font-light">Member of the Week</h2>
        </div>
        <p className="text-xs text-white/40">{data.weekLabel}</p>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="text-xs text-white/50">Leading this week{tiedLeaders.length > 1 ? " · tied" : ""}</p>
          {tiedLeaders.length === 0 ? (
            <p className="mt-3 text-sm text-white/50">No attendance recorded yet this week. Be the first on the board.</p>
          ) : tiedLeaders.length === 1 ? (
            <div className="mt-3 flex items-center gap-4">
              <Avatar name={tiedLeaders[0].name} src={tiedLeaders[0].photo} size={56} />
              <div>
                <p className="flex items-center gap-3 text-xl font-light">
                  {tiedLeaders[0].name}
                  <TrophyBadge count={tiedLeaders[0].wins} size={34} />
                  {tiedLeaders[0].userId === meId && <span className="text-xs text-gold">You</span>}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <span className="text-sm text-gold">{tiedLeaders[0].points} pts</span>
                  <CrewTag id={tiedLeaders[0].crewId} />
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {tiedLeaders.map((l) => (
                <WinnerTile key={l.userId} e={l} meId={meId} />
              ))}
            </div>
          )}

          {restLeaders.length > 0 && (
            <ol className="mt-5 space-y-2">
              {restLeaders.map((r, i) => (
                <li key={r.userId} className="flex items-center justify-between gap-3 text-sm text-white/70">
                  <span className="flex items-center gap-3">
                    <span className="w-4 text-white/40">{tiedLeaders.length + i + 1}</span>
                    <Avatar name={r.name} src={r.photo} size={28} />
                    {r.name}
                    {r.userId === meId && <span className="text-xs text-gold">You</span>}
                    <TrophyBadge count={r.wins} size={22} />
                  </span>
                  <span className="text-white/50">{r.points} pts</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="border-t border-white/10 pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
          <p className="text-xs text-white/50">Last crowned{data.last && data.last.winners.length > 1 ? " · tied" : ""}</p>
          {!data.last || data.last.winners.length === 0 ? (
            <p className="mt-3 text-sm text-white/50">No winner crowned yet.</p>
          ) : data.last.winners.length === 1 ? (
            <div className="mt-3 flex items-center gap-4">
              <Avatar name={data.last.winners[0].name} src={data.last.winners[0].photo} size={56} />
              <div>
                <p className="flex items-center gap-3 text-lg font-light">
                  {data.last.winners[0].name}
                  <TrophyBadge count={data.last.winners[0].wins} size={30} />
                  {data.last.winners[0].userId === meId && <span className="text-xs text-gold">You</span>}
                </p>
                <p className="mt-1 text-sm text-white/50">
                  {data.last.winners[0].points} pts · {data.last.weekLabel}
                </p>
                <div className="mt-1">
                  <CrewTag id={data.last.winners[0].crewId} />
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-white/40">{data.last.weekLabel}</p>
              <div className="grid grid-cols-2 gap-2">
                {data.last.winners.map((w) => (
                  <div key={w.userId} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5">
                    <Avatar name={w.name} src={w.photo} size={34} />
                    <div className="min-w-0">
                      <p className="truncate text-xs">
                        {w.name}
                        {w.userId === meId ? " · You" : ""}
                      </p>
                      <p className="text-[11px] text-white/40">{w.points} pts</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="mt-6 text-[11px] text-white/35">
        Meeting 10 pts · Field Ops 15 · Training 10 · +5 for a perfect week. The week runs Monday to Sunday. Members equal
        on points, optional activities and band points share the same place — all tied members are crowned together.
      </p>
    </section>
  );
}
