import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { redirect } from "next/navigation";
import ContextualTooltip from "@/components/contextual-tooltip";
import CrewTargets from "@/components/crew-targets";
import EventArchiveButton from "@/components/event-archive-button";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { opPhase, targetCrewIds, type OpPhase } from "@/lib/fieldops";
import { fmt } from "@/lib/meetings";
import { can } from "@/lib/rbac";
import CreateFieldOpForm from "./create-fieldop-form";

export const dynamic = "force-dynamic";

const phaseTone: Record<OpPhase, string> = {
  UPCOMING: "border-gold/50 text-gold",
  LIVE: "border-ok/50 text-ok",
  PAST: "border-white/20 text-white/50",
};
const phaseWord: Record<OpPhase, string> = { UPCOMING: "Upcoming", LIVE: "Happening now", PAST: "Completed" };

type Op = {
  id: string;
  title: string;
  location: string | null;
  startsAt: Date;
  endsAt: Date | null;
  allCrews: boolean;
  crews: { id: number }[];
};

function Row({ op, now, canManage, archived = false }: { op: Op; now: Date; canManage: boolean; archived?: boolean }) {
  const phase = opPhase(op.startsAt, op.endsAt, now);
  return (
    <div
      className={`rounded-2xl border border-white/10 bg-card p-5 transition hover:border-white/30 ${archived ? "opacity-70" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link href={`/dashboard/fieldops/${op.id}`} className="min-w-0 flex-1">
          <p className="text-lg font-light">{op.title}</p>
          <p className="mt-1 text-sm text-white/60">
            {fmt(op.startsAt)}
            {op.location ? ` · ${op.location}` : ""}
          </p>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {!archived && (
            <span className={`rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.12em] ${phaseTone[phase]}`}>
              {phaseWord[phase]}
            </span>
          )}
          {canManage && archived && <EventArchiveButton kind="fieldop" id={op.id} title={op.title} archived />}
          {canManage && !archived && phase === "PAST" && (
            <EventArchiveButton kind="fieldop" id={op.id} title={op.title} archived={false} />
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <CrewTargets allCrews={op.allCrews} crewIds={targetCrewIds(op)} />
      </div>
    </div>
  );
}

export default async function FieldOpsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage = can(user, "fieldop:manage");
  const canCreate = can(user, "fieldop:create");
  const mine: Prisma.FieldOpWhereInput = canManage
    ? {}
    : { OR: [{ allCrews: true }, ...(user.crewId ? [{ crews: { some: { id: user.crewId } } }] : [])] };

  const include = { crews: { select: { id: true } } };
  const [ops, archivedOps] = await Promise.all([
    db.fieldOp.findMany({ where: { AND: [mine, { archivedAt: null }] }, orderBy: { startsAt: "desc" }, take: 100, include }),
    canManage
      ? db.fieldOp.findMany({ where: { archivedAt: { not: null } }, orderBy: { startsAt: "desc" }, take: 50, include })
      : Promise.resolve([] as Op[]),
  ]);

  const now = new Date();
  const active = ops
    .filter((o) => opPhase(o.startsAt, o.endsAt, now) !== "PAST")
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const past = ops.filter((o) => opPhase(o.startsAt, o.endsAt, now) === "PAST");

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-light tracking-tight">Field operations</h1>
        <p className="mt-1 text-sm text-white/50">Service in the field. Every attendance earns 15 points.</p>
      </div>

      {canCreate && (
        <section>
          <h2 className="mb-4 text-xl font-light">Create an operation</h2>
          <CreateFieldOpForm />
        </section>
      )}

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-light">Upcoming and live</h2>
          <ContextualTooltip
            id="hasSeenFieldOpsTooltip"
            title="Field Ops · +15 PTS"
            position="bottom"
            align="end"
            content="Field Operations represent major division service missions. Checking into an operation earns 15 points toward Member of the Week!"
          >
            <span className="cursor-pointer text-xs uppercase tracking-[0.18em] text-gold/80 hover:text-gold">
              Mission Guide ⓘ
            </span>
          </ContextualTooltip>
        </div>
        {active.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-card p-6 text-sm text-white/50">Nothing scheduled.</div>
        ) : (
          <div className="space-y-3">
            {active.map((o) => (
              <Row key={o.id} op={o} now={now} canManage={canManage} />
            ))}
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-light">Past</h2>
          <div className="space-y-3">
            {past.map((o) => (
              <Row key={o.id} op={o} now={now} canManage={canManage} />
            ))}
          </div>
        </section>
      )}

      {canManage && archivedOps.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xl font-light text-white/60 hover:text-white">
            Archived ({archivedOps.length})
          </summary>
          <div className="mt-4 space-y-3">
            {archivedOps.map((o) => (
              <Row key={o.id} op={o} now={now} canManage={canManage} archived />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
