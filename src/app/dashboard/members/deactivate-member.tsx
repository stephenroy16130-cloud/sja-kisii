"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { btnGhostCls } from "@/lib/ui";

export default function DeactivateMember({ memberId, active: initialActive }: { memberId: string; active: boolean }) {
  const [active, setActive] = useState(initialActive);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    const msg = active
      ? "Deactivate this account? They will not be able to sign in until reactivated."
      : "Reactivate this account? They will be able to sign in again.";
    if (!window.confirm(msg)) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/members/${memberId}/status`, "PUT", { active: !active });
      setActive(!active);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
    setBusy(false);
  }

  return (
    <div className="mt-5 border-t border-white/10 pt-4">
      <button disabled={busy} onClick={go} className={active ? btnGhostCls : "rounded-full border border-ok/50 px-4 py-2 text-xs text-ok"}>
        {busy ? "Working..." : active ? "Deactivate account" : "Reactivate account"}
      </button>
      {!active && <p className="mt-2 text-xs text-warn">This account cannot sign in.</p>}
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
    </div>
  );
}
