import { crewName } from "@/lib/crews";
import type { CompiledEvent, NamedMember } from "@/lib/attendance-compiled";

function NameList({ names, empty }: { names: NamedMember[]; empty: string }) {
  if (names.length === 0) return <p className="text-xs text-white/30">{empty}</p>;
  return (
    <ul className="space-y-0.5 text-xs text-white/70">
      {names.map((n) => (
        <li key={n.id}>{n.name}</li>
      ))}
    </ul>
  );
}

export default function CompiledAttendance({ events }: { events: CompiledEvent[] }) {
  if (events.length === 0) return null;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-light">Attendance by crew</h2>
        <p className="mt-1 text-sm text-white/50">Fills in once a crew's Sergeant or Corporal submits.</p>
      </div>
      {events.map((e) => (
        <section key={e.id} className="rounded-3xl border border-white/10 bg-card p-6">
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold">Meeting</p>
          <p className="mt-1 text-xl font-light">{e.title}</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {e.crews.map((c) => (
              <div key={c.crewId} className="rounded-2xl border border-white/10 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm uppercase tracking-wide">{c.label ?? crewName(c.crewId)}</p>
                  {c.submitted ? (
                    <span className="text-[10px] text-ok">Submitted</span>
                  ) : (
                    <span className="text-[10px] text-warn">Not yet submitted</span>
                  )}
                </div>
                {c.submitted && (
                  <>
                    <p className="mt-1 text-[10px] text-white/30">
                      by {c.submitted.by} ·{" "}
                      {c.submitted.at.toLocaleString("en-KE", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Africa/Nairobi",
                      })}
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <p className="mb-1 text-[10px] uppercase tracking-wide text-ok">Present ({c.present.length})</p>
                        <NameList names={c.present} empty="None" />
                      </div>
                      <div>
                        <p className="mb-1 text-[10px] uppercase tracking-wide text-bad">Absent ({c.absent.length})</p>
                        <NameList names={c.absent} empty="None" />
                      </div>
                      <div>
                        <p className="mb-1 text-[10px] uppercase tracking-wide text-warn">Excused ({c.excused.length})</p>
                        <NameList names={c.excused} empty="None" />
                      </div>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
