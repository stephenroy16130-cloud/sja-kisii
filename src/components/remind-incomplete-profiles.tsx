"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { btnGhostCls } from "@/lib/ui";

export default function RemindIncompleteProfiles() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function go() {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      const r = (await api("/api/admin/members/remind-incomplete", "POST")) as { reminded: number };
      setMsg(r.reminded === 0 ? "Everyone's profile is already complete." : `Reminded ${r.reminded} member${r.reminded === 1 ? "" : "s"}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button onClick={go} disabled={busy} className={btnGhostCls}>
        {busy ? "Sending..." : "Remind incomplete profiles"}
      </button>
      {msg && <span className="text-xs text-ok">{msg}</span>}
      {error && <span className="text-xs text-bad">{error}</span>}
    </div>
  );
}
