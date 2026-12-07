"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { crewColor, crewName } from "@/lib/crews";
import { btnCls } from "@/lib/ui";

export default function SuperintendentCrewPicker({ currentCrewId }: { currentCrewId: number | null }) {
  const router = useRouter();
  const [crewId, setCrewId] = useState<number | null>(currentCrewId);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function save() {
    if (!crewId) return;
    setBusy(true);
    setMsg("");
    setError("");
    try {
      await api("/api/me/set-crew", "PUT", { crewId });
      setMsg("Saved.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
    setBusy(false);
  }

  return (
    <section className="rounded-3xl border border-gold/40 bg-card p-6">
      <p className="text-[11px] uppercase tracking-[0.2em] text-gold">Your crew</p>
      <p className="mt-2 text-sm text-white/60">
        As Divisional Superintendent you are not assigned to a crew by a leader. Choose one so you can check in to
        meetings, field operations and training. You can change this at any time.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {[1, 2, 3, 4].map((n) => (
          <button
            key={n}
            onClick={() => setCrewId(n)}
            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
              crewId === n ? "border-white bg-white text-black" : "border-white/20 text-white/70 hover:border-white/50"
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: crewColor(n) }} />
            {crewName(n)}
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button disabled={busy || crewId === currentCrewId} onClick={save} className={`${btnCls} w-auto px-6`}>
          {busy ? "Saving..." : "Save"}
        </button>
        {msg && <span className="text-xs text-ok">{msg}</span>}
        {error && <span className="text-xs text-bad">{error}</span>}
      </div>
    </section>
  );
}
