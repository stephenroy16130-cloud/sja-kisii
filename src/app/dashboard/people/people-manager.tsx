"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import PasswordInput from "@/components/password-input";
import { api } from "@/lib/client";
import { crewColor, crewName } from "@/lib/crews";
import { btnCls, btnGhostCls, inputCls, labelCls } from "@/lib/ui";

type Mode = "admin" | "appoint";

const RANKS = ["SERGEANT", "CORPORAL"];
const OTHERS = ["DSM", "BAND_LEAD", "BAND_MEMBER", "DO_OPERATIONS", "DO_TRAINING", "DO_FINANCE"];
const pretty = (t: string) => t.replace(/_/g, " ");

export type Person = { id: string; fullName: string; username: string; crewId: number | null; titles: string[] };
export type Leaders = {
  crews: { crewId: number; sergeants: string[]; corporals: string[] }[];
  divisional: { label: string; holders: string[] }[];
};

// A person is a Sergeant or a Corporal, never both
function flip(cur: string[], t: string): string[] {
  if (cur.includes(t)) return cur.filter((x) => x !== t);
  const next = [...cur, t];
  if (t === "SERGEANT") return next.filter((x) => x !== "CORPORAL");
  if (t === "CORPORAL") return next.filter((x) => x !== "SERGEANT");
  return next;
}

function TitleChecks({
  value,
  onToggle,
  blockNew,
  held,
  mode,
}: {
  value: string[];
  onToggle: (t: string) => void;
  blockNew?: boolean;
  held?: string[];
  mode: Mode;
}) {
  const box = (t: string) => {
    const blocked = Boolean(blockNew) && !(held ?? []).includes(t);
    return (
      <label key={t} className={`flex items-center gap-2 text-sm ${blocked ? "opacity-40" : ""}`}>
        <input type="checkbox" checked={value.includes(t)} disabled={blocked} onChange={() => onToggle(t)} className="accent-white" />
        {pretty(t)}
      </label>
    );
  };
  if (mode === "appoint") {
    return (
      <div>
        <p className="mb-2 text-[11px] uppercase tracking-[0.15em] text-white/40">Divisional post</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">{box("DO_ADMIN")}</div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-2 text-[11px] uppercase tracking-[0.15em] text-white/40">Crew rank (one or the other)</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">{RANKS.map(box)}</div>
      </div>
      <div>
        <p className="mb-2 text-[11px] uppercase tracking-[0.15em] text-white/40">Other posts</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">{OTHERS.map(box)}</div>
      </div>
    </div>
  );
}

function PostRow({ label, names }: { label: string; names: string[] }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-t border-white/10 py-2.5 text-sm first:border-0">
      <span className="text-[11px] uppercase tracking-[0.15em] text-white/50">{label}</span>
      {names.length === 0 ? (
        <span className="text-warn">Vacant</span>
      ) : (
        <span className="text-right uppercase tracking-wide">{names.join(", ")}</span>
      )}
    </div>
  );
}

function LeadersBoard({ leaders, mode }: { leaders: Leaders; mode: Mode }) {
  if (mode === "appoint") {
    const d = leaders.divisional.find((x) => x.label === "DO Admin");
    return (
      <section className="rounded-2xl border border-white/10 bg-card p-5">
        <PostRow label="DO Admin" names={d?.holders ?? []} />
      </section>
    );
  }
  return (
    <section>
      <h2 className="mb-4 text-xl font-light">Leaders</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {leaders.crews.map((c) => (
          <div key={c.crewId} className="rounded-2xl border border-white/10 bg-card p-5">
            <p className="mb-2 flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: crewColor(c.crewId) }} />
              {crewName(c.crewId)}
            </p>
            <PostRow label="Sergeant" names={c.sergeants} />
            <PostRow label="Corporal" names={c.corporals} />
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border border-white/10 bg-card p-5">
        <p className="mb-2 text-sm">Divisional posts</p>
        {leaders.divisional.map((d) => (
          <PostRow key={d.label} label={d.label} names={d.holders} />
        ))}
      </div>
    </section>
  );
}

function LeadershipLock({ locked, vacant }: { locked: boolean; vacant: string[] }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function apply() {
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/settings/leadership", "PUT", { locked: !locked });
      setAsk(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
    setBusy(false);
  }

  return (
    <section className={`rounded-3xl border p-6 ${locked ? "border-bad/40" : "border-gold/40"} bg-card`}>
      <p className="flex items-center gap-2 text-sm">
        <span className={`h-2 w-2 rounded-full ${locked ? "bg-bad" : "bg-ok"}`} />
        {locked ? "Promotions are locked" : "Promotions are open"}
      </p>
      {locked ? (
        <p className="mt-2 text-sm text-white/60">
          You can no longer add titles or create leader accounts. You can still demote leaders. Reopen promotions when
          you need to replace someone.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-white/60">When every leadership post is filled, finish the setup to shut promotions.</p>
          {vacant.length > 0 ? (
            <div className="mt-3 rounded-2xl bg-white/5 p-4 text-sm">
              <p className="text-warn">Still vacant ({vacant.length})</p>
              <ul className="mt-2 space-y-1 text-white/70">
                {vacant.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-sm text-ok">Every post has a holder.</p>
          )}
        </>
      )}
      <div className="mt-4">
        {!ask ? (
          <button onClick={() => setAsk(true)} className={btnGhostCls}>
            {locked ? "Reopen promotions" : "Finish leadership setup"}
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-white/70">
              {locked ? "Reopen promotions?" : vacant.length > 0 ? "Lock with vacant posts?" : "Lock promotions?"}
            </span>
            <button
              disabled={busy}
              onClick={apply}
              className="rounded-full bg-white px-5 py-2.5 text-xs font-medium text-black transition hover:bg-neutral-200 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Yes"}
            </button>
            <button disabled={busy} onClick={() => setAsk(false)} className={btnGhostCls}>
              Cancel
            </button>
          </div>
        )}
        {error && <p className="mt-2 text-sm text-bad">{error}</p>}
      </div>
    </section>
  );
}

function PersonRow({ person, locked, mode, meId, currentDoAdmin }: { person: Person; locked: boolean; mode: Mode; meId: string; currentDoAdmin?: string }) {
  const router = useRouter();
  const [titles, setTitles] = useState<string[]>(person.titles);
  const [crew, setCrew] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const mine = mode === "admin" && person.id === meId;
  const toggle = (t: string) => setTitles((cur) => flip(cur, t));

  async function save() {
    const addingDoAdmin = titles.includes("DO_ADMIN") && !person.titles.includes("DO_ADMIN");
    if (addingDoAdmin && currentDoAdmin && currentDoAdmin !== person.fullName) {
      if (!window.confirm(`${currentDoAdmin} is currently DO Admin. Appointing ${person.fullName} will remove their title. Are you sure?`)) return;
    }
    setBusy(true);
    setMsg("");
    try {
      await api(`/api/admin/users/${person.id}/titles`, "PUT", { titles, ...(crew ? { crewId: Number(crew) } : {}) });
      setMsg("Saved");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    }
    setBusy(false);
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          {person.fullName} <span className="font-normal text-white/50">@{person.username}</span>
          {person.crewId && <span className="ml-2 text-xs text-white/50">{crewName(person.crewId)}</span>}
          {mode === "admin" && person.titles.includes("DO_ADMIN") && (
            <span className="ml-2 rounded-full border border-gold/50 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-gold">DO Admin</span>
          )}
        </p>
        {!mine && (
          <div className="flex items-center gap-3">
            {msg && <span className="text-xs text-white/50">{msg}</span>}
            <button onClick={save} disabled={busy} className={btnGhostCls}>Save titles</button>
          </div>
        )}
      </div>
      {mine ? (
        <p className="text-xs text-white/40">Your own titles are managed by the Superintendent.</p>
      ) : (
        <>
          {!person.crewId && (
            <div className="mb-4 max-w-xs">
              <label className={labelCls}>Choose this leader&apos;s crew</label>
              <select value={crew} onChange={(e) => setCrew(e.target.value)} className={inputCls}>
                <option value="">No crew yet</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{crewName(n)}</option>
                ))}
              </select>
            </div>
          )}
          <TitleChecks value={titles} onToggle={toggle} blockNew={mode === "admin" && locked} held={person.titles} mode={mode} />
        </>
      )}
    </div>
  );
}

function ProvisionForm({ mode, currentDoAdmin }: { mode: Mode; currentDoAdmin?: string }) {
  // CONFIRM_DO_ADMIN
  const router = useRouter();
  const [titles, setTitles] = useState<string[]>(mode === "appoint" ? ["DO_ADMIN"] : []);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = (t: string) => setTitles((cur) => flip(cur, t));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mode === "appoint" && titles.includes("DO_ADMIN") && currentDoAdmin) {
      if (!window.confirm(`${currentDoAdmin} is currently DO Admin. Appointing a new account will remove their title. Are you sure?`)) return;
    }
    setError("");
    setMsg("");
    setBusy(true);
    const form = e.currentTarget;
    const f = new FormData(form);
    const crew = String(f.get("crewId") || "");
    try {
      const res = await api("/api/admin/users", "POST", {
        fullName: f.get("fullName"),
        username: f.get("username"),
        email: f.get("email"),
        phone: f.get("phone"),
        password: f.get("password"),
        ...(crew ? { crewId: Number(crew) } : {}),
        titles,
      });
      setMsg(`Created ${res.username}. They will choose their own password when they first sign in.`);
      form.reset();
      setTitles(mode === "appoint" ? ["DO_ADMIN"] : []);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 rounded-3xl border border-white/10 bg-card p-6 sm:grid-cols-2">
      <div><label className={labelCls}>Full name</label><input name="fullName" required className={inputCls} /></div>
      <div><label className={labelCls}>Username</label><input name="username" required className={inputCls} /></div>
      <div><label className={labelCls}>Email</label><input name="email" type="email" required className={inputCls} /></div>
      <div><label className={labelCls}>Phone</label><input name="phone" required className={inputCls} /></div>
      <div><label className={labelCls}>Temporary password</label><PasswordInput name="password" /></div>
      <div>
        <label className={labelCls}>Crew (required for every leader)</label>
        <select name="crewId" defaultValue="" required={titles.length > 0} className={inputCls}>
          <option value="">Choose a crew</option>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>{crewName(n)}</option>
          ))}
        </select>
      </div>
      {mode === "admin" && (
        <div className="sm:col-span-2">
          <label className={labelCls}>Titles</label>
          <TitleChecks value={titles} onToggle={toggle} mode="admin" />
        </div>
      )}
      {error && <p className="text-sm text-bad sm:col-span-2">{error}</p>}
      {msg && <p className="text-sm sm:col-span-2">{msg}</p>}
      <div className="sm:col-span-2">
        <button disabled={busy} className={btnCls}>
          {busy ? "Creating..." : mode === "appoint" ? "Create the DO Admin account" : "Create account"}
        </button>
      </div>
    </form>
  );
}

export default function PeopleManager({
  people,
  locked,
  vacant,
  leaders,
  mode,
  meId,
}: {
  people: Person[];
  locked: boolean;
  vacant: string[];
  leaders: Leaders;
  mode: Mode;
  meId: string;
}) {
  return (
    <div className="space-y-10">
      {mode === "admin" && <LeadershipLock locked={locked} vacant={vacant} />}

      <LeadersBoard leaders={leaders} mode={mode} />

      {(mode === "appoint" || !locked) && (
        <section>
          <h2 className="mb-4 text-xl font-light">
            {mode === "appoint" ? "Create a DO Admin account" : "Create a leader account"}
          </h2>
          <ProvisionForm mode={mode} currentDoAdmin={leaders.divisional.find((d) => d.label === "DO Admin")?.holders[0]} />
        </section>
      )}

      <section>
        <h2 className="mb-4 text-xl font-light">
          {mode === "appoint" ? "Or appoint an existing member" : `Active members (${people.length})`}
        </h2>
        {people.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-card p-6 text-sm text-white/50">No other active members yet.</div>
        ) : (
          <div className="space-y-3">
            {people.map((p) => (
              <PersonRow key={p.id + p.titles.join()} person={p} locked={locked} mode={mode} meId={meId} currentDoAdmin={leaders.divisional.find((d) => d.label === "DO Admin")?.holders[0]} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
