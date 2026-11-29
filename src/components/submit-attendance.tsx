"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { btnCls } from "@/lib/ui";

export default function SubmitAttendance({
  path,
  disabled,
  submittedAt,
  submittedBy,
}: {
  path: string;
  disabled: boolean;
  submittedAt: string | null;
  submittedBy: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await api(path, "POST");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
    setBusy(false);
  }

  return (
    <div className="mt-5 border-t border-white/10 pt-4">
      {submittedAt && (
        <p className="mb-3 text-xs text-white/50">
          Already submitted{submittedBy ? ` by ${submittedBy}` : ""} at{" "}
          {new Date(submittedAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" })}.
          You can submit again if something changed.
        </p>
      )}
      <button disabled={busy || disabled} onClick={submit} className={btnCls}>
        {busy ? "Submitting..." : submittedAt ? "Submit again" : "Submit to DO Admin"}
      </button>
      {disabled && !busy && <p className="mt-2 text-xs text-warn">Decide every pending scan first.</p>}
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
    </div>
  );
}
