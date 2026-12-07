"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { crewName } from "@/lib/crews";
import type { CompiledEvent, NamedMember } from "@/lib/attendance-compiled";

function NameList({ names, empty, showCrew }: { names: (NamedMember & { crewId?: number })[]; empty: string; showCrew?: boolean }) {
  if (names.length === 0) return <p className="text-xs text-white/30">{empty}</p>;
  return (
    <ul className="space-y-0.5 text-xs text-white/70">
      {names.map((n) => (
        <li key={n.id}>
          {n.name}
          {showCrew && n.crewId ? <span className="text-white/30"> · {crewName(n.crewId)}</span> : null}
        </li>
      ))}
    </ul>
  );
}


function HideButton({ id, hidden }: { id: string; hidden?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    try {
      await api(`/api/meetings/${id}/hide`, "PUT", { hidden: !hidden });
      router.refresh();
    } catch {
      // the button stays as is; the person can try again
    }
    setBusy(false);
  }
  return (
    <button onClick={toggle} disabled={busy} className="text-[11px] text-white/40 hover:text-white">
      {busy ? "..." : hidden ? "Show" : "Hide"}
    </button>
  );
}

function EventCard({ e }: { e: CompiledEvent }) {
  const [combined, setCombined] = useState(false);
  const submittedCrews = e.crews.filter((c) => c.submitted);

  const allPresent = submittedCrews.flatMap((c) => c.present.map((p) => ({ ...p, crewId: c.crewId })));
  const allAbsent = submittedCrews.flatMap((c) => c.absent.map((p) => ({ ...p, crewId: c.crewId })));
  const allExcused = submittedCrews.flatMap((c) => c.excused.map((p) => ({ ...p, crewId: c.crewId })));

  return (
    <section className="rounded-3xl border border-white/10 bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold">Meeting</p>
          <p className="mt-1 text-xl font-light">{e.title}</p>
        </div>
        <HideButton id={e.id} hidden={e.hidden} />
        {submittedCrews.length > 1 && (
          <button
            onClick={() => setCombined((c) => !c)}
            className="rounded-full border border-white/20 px-4 py-2 text-xs text-white/80 transition hover:border-white hover:text-white"
          >
            {combined ? "Show by crew" : "Compile all crews"}
          </button>
        )}
      </div>

      {combined ? (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="mb-1 text-[11px] uppercase tracking-wide text-ok">Present ({allPresent.length})</p>
            <NameList names={allPresent} empty="None" showCrew />
          </div>
          <div>
            <p className="mb-1 text-[11px] uppercase tracking-wide text-bad">Absent ({allAbsent.length})</p>
            <NameList names={allAbsent} empty="None" showCrew />
          </div>
          <div>
            <p className="mb-1 text-[11px] uppercase tracking-wide text-warn">Excused ({allExcused.length})</p>
            <NameList names={allExcused} empty="None" showCrew />
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {e.crews.map((c) => (
            <div key={c.crewId} className="rounded-2xl border border-white/10 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm uppercase tracking-wide">{crewName(c.crewId)}</p>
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
                    {c.submitted.at.toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" })}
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
      )}
    </section>
  );
}

export default function CompiledAttendance({
  events,
  hideToggle,
}: {
  events: CompiledEvent[];
  hideToggle?: { kind: "meeting"; showingHidden: boolean };
}) {
  const router = useRouter();
  const params = useSearchParams();
  if (events.length === 0 && !hideToggle?.showingHidden) return null;
  function toggleShowHidden() {
    const next = new URLSearchParams(params.toString());
    if (hideToggle?.showingHidden) next.delete("showHidden");
    else next.set("showHidden", "1");
    router.push("?" + next.toString());
  }
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-light">Attendance by crew</h2>
          <p className="mt-1 text-sm text-white/50">Fills in once a crew's Sergeant or Corporal submits.</p>
        </div>
        {hideToggle && (
          <button onClick={toggleShowHidden} className="text-xs text-white/50 hover:text-white">
            {hideToggle.showingHidden ? "Hide collapsed meetings" : "Show hidden meetings"}
          </button>
        )}
      </div>
      {events.map((e) => (
        <EventCard key={e.id} e={e} />
      ))}
    </div>
  );
}
