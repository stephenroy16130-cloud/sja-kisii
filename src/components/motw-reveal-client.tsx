"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type KeyboardEvent } from "react";
import Avatar from "@/components/avatar";
import { crewColor, crewName } from "@/lib/crews";
import { api } from "@/lib/client";

type Winner = { userId: string; name: string; photo: string | null; crewId: number | null; points: number };
type Phase = "suspense" | "flipping" | "revealed";

const SIZE = { width: "min(78vw, 18rem)", height: "min(112vw, 26rem)" };

function Trophy({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5c0 3 1.2 4.6 3.2 5M16 6h3c0 3-1.2 4.6-3.2 5" />
      <path d="M12 13v4M9 20h6M10 17h4" />
    </svg>
  );
}

async function confettiBurst() {
  try {
    const confetti = (await import("canvas-confetti")).default;
    const colors = ["#d4af5a", "#ffffff", "#f1d98f"];
    const base = { colors, disableForReducedMotion: true };
    confetti({ ...base, particleCount: 130, spread: 100, startVelocity: 45, origin: { y: 0.55 } });
    const end = Date.now() + 2400;
    const frame = () => {
      confetti({ ...base, particleCount: 4, angle: 60, spread: 60, origin: { x: 0, y: 0.8 } });
      confetti({ ...base, particleCount: 4, angle: 120, spread: 60, origin: { x: 1, y: 0.8 } });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
  } catch {
    // no confetti is fine: the reveal still works
  }
}

export default function MotwRevealClient({
  resultId,
  week,
  winners,
  meId,
}: {
  resultId: string;
  week: string;
  winners: Winner[];
  meId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [phase, setPhase] = useState<Phase>("suspense");
  const [busy, setBusy] = useState(false);

  const solo = winners.length === 1;
  const iAmWinner = winners.some((w) => w.userId === meId);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // Closing the tab after the card has been seen still counts as seen
  useEffect(() => {
    if (phase !== "revealed") return;
    const send = () => {
      navigator.sendBeacon?.("/api/me/motw-reveal", new Blob([JSON.stringify({ resultId })], { type: "application/json" }));
    };
    window.addEventListener("pagehide", send);
    return () => window.removeEventListener("pagehide", send);
  }, [phase, resultId]);

  function reveal() {
    if (phase !== "suspense") return;
    setPhase("flipping");
    navigator.vibrate?.([40, 60, 40]);
    setTimeout(() => void confettiBurst(), 550);
    setTimeout(() => setPhase("revealed"), 1000);
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      reveal();
    }
  }

  async function close() {
    setBusy(true);
    try {
      await api("/api/me/motw-reveal", "POST", { resultId });
    } catch {
      // if the network fails, it simply shows again next time
    }
    document.body.style.overflow = "";
    setOpen(false);
    setTimeout(() => document.getElementById("hall-of-fame")?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    router.refresh();
  }

  if (!open) return null;
  const flipped = phase !== "suspense";

  const headline =
    phase === "revealed"
      ? solo
        ? iAmWinner
          ? "Congratulations!"
          : "Member of the Week"
        : "This week's Members of the Week"
      : "The Member of the Week is...";

  const sub =
    phase === "suspense"
      ? "Tap to reveal!"
      : phase === "revealed"
        ? solo
          ? iAmWinner
            ? "You are the Member of the Week."
            : `${winners[0].name} is the Member of the Week.`
          : iAmWinner
            ? "You tied for the title this week — congratulations!"
            : "Several members tied for the title this week."
        : "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Member of the Week reveal"
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-y-auto bg-black px-6 py-10"
    >
      <div className="mb-8 text-center">
        <p className="text-[11px] uppercase tracking-[0.3em] text-gold">Week of {week}</p>
        <h2 className="mt-3 text-2xl font-light md:text-3xl">{headline}</h2>
        <p className="font-copy mt-2 min-h-5 text-sm italic text-white/60">{sub}</p>
      </div>

      <div className={phase === "suspense" ? "reveal-float" : ""}>
        <div
          role="button"
          tabIndex={0}
          aria-label={phase === "suspense" ? "Tap to reveal the Member of the Week" : "Member of the Week"}
          onClick={reveal}
          onKeyDown={onKey}
          className={`reveal-scene rounded-3xl outline-none ${phase === "suspense" ? "reveal-glow cursor-pointer" : ""}`}
          style={SIZE}
        >
          <div className={`reveal-card h-full w-full ${flipped ? "flipped" : ""}`}>
            {/* Front: the mystery card */}
            <div className="reveal-face flex flex-col items-center justify-center rounded-3xl border-2 border-gold bg-black text-gold">
              <div className="pointer-events-none absolute inset-3 rounded-2xl border border-gold/30" />
              <p className="text-[10px] uppercase tracking-[0.35em] text-gold/80">St. John Ambulance</p>
              <div className="my-8">
                <Trophy size={104} />
              </div>
              <p className="text-sm uppercase tracking-[0.3em]">Member of the Week</p>
              <p className="mt-6 text-[10px] uppercase tracking-[0.3em] text-white/40">Kisii University</p>
            </div>

            {/* Back: solo winner, exactly as before */}
            {solo ? (
              <div className="reveal-face reveal-back flex flex-col items-center justify-center rounded-3xl border-2 border-gold bg-card px-5 text-center">
                <div className="rounded-full p-1" style={{ border: `3px solid ${crewColor(winners[0].crewId)}` }}>
                  <Avatar name={winners[0].name} src={winners[0].photo} size={112} />
                </div>
                <p className="mt-5 text-2xl uppercase leading-tight tracking-wide">{winners[0].name}</p>
                {winners[0].crewId && (
                  <p className="mt-3 flex items-center gap-2 text-sm text-white/70">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: crewColor(winners[0].crewId) }} />
                    {crewName(winners[0].crewId)}
                  </p>
                )}
                <div className="mt-6 flex items-center gap-2 text-gold">
                  <Trophy size={20} />
                  <span className="text-[11px] uppercase tracking-[0.25em]">Member of the Week</span>
                </div>
              </div>
            ) : (
              /* Back: a tie — everyone's photo and name together, same style as a social profile */
              <div className="reveal-face reveal-back flex flex-col items-center overflow-y-auto rounded-3xl border-2 border-gold bg-card p-6 text-center">
                <div className="flex items-center gap-2 text-gold">
                  <Trophy size={26} />
                  <span className="text-xs uppercase tracking-[0.25em]">Tied at the top</span>
                </div>
                <div className="mt-5 grid w-full grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                  {winners.map((w) => (
                    <div key={w.userId} className="flex flex-col items-center gap-1.5">
                      <div className="rounded-full p-1" style={{ border: `3px solid ${crewColor(w.crewId)}` }}>
                        <Avatar name={w.name} src={w.photo} size={56} />
                      </div>
                      <p className="text-xs uppercase leading-tight tracking-wide">
                        {w.name}
                        {w.userId === meId && <span className="ml-1 text-gold">· You</span>}
                      </p>
                      {w.crewId && <p className="text-[10px] text-white/50">{crewName(w.crewId)}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 h-12">
        {phase === "revealed" && (
          <button
            onClick={close}
            disabled={busy}
            className="rounded-full bg-white px-7 py-3 text-sm font-medium text-black transition hover:bg-neutral-200 disabled:opacity-50"
          >
            {busy ? "One moment..." : "View on Hall of Fame"}
          </button>
        )}
      </div>
    </div>
  );
}
