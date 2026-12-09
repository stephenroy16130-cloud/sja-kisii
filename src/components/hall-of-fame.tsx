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

export default function HallOfFame({ data, meId }: { data: HallData; meId: string }) {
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
          <p className="text-xs text-white/50">This week</p>
          <div className="mt-3 flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-black text-gold">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
                <path d="M8 6H5c0 3 1.2 4.6 3.2 5M16 6h3c0 3-1.2 4.6-3.2 5" />
                <path d="M12 13v4M9 20h6M10 17h4" />
              </svg>
            </div>
            <div>
              <p className="text-base font-light text-white">Leaders kept secret</p>
              <p className="mt-1 text-xs leading-relaxed text-white/50">
                Current leading members stay hidden until a Member of the Week is crowned on Monday at 12:00.
              </p>
            </div>
          </div>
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
