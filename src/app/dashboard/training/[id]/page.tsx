import EventManage from "@/components/event-manage";
import { inBand } from "@/lib/band";
import EventLinks from "@/components/event-links";
import PendingCheckins from "@/components/pending-checkins";
import QrPanel from "@/components/qr-panel";
import SubmitAttendance from "@/components/submit-attendance";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import CrewTargets from "@/components/crew-targets";
import { getCurrentUser } from "@/lib/auth";
import { crewColor, crewName } from "@/lib/crews";
import { db } from "@/lib/db";
import { fmt } from "@/lib/meetings";
import { can } from "@/lib/rbac";
import { statusTone, statusWord, typeLabel } from "@/lib/training";
import VerifyButtons from "../verify-buttons";

export const dynamic = "force-dynamic";

const card = "rounded-3xl border border-white/10 bg-card p-6";
const h2 = "text-xl font-light";
const chip = "rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.12em]";

export default async function TrainingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  const t = await db.training.findUnique({
    where: { id },
    include: { createdBy: { select: { fullName: true } }, verifiedBy: { select: { fullName: true } } },
  });
  if (!t) notFound();
  if (t.archivedAt && !can(user, "training:verify")) notFound();

  const verifier = can(user, "training:verify");
  const isCreator = t.createdById === user.id;
  const bandSession = t.type === "BAND";
  const inAudience = bandSession ? inBand(user) : t.crewId === null ? user.crewId !== null : t.crewId === user.crewId;
  if (!verifier && !isCreator && !(t.status === "VERIFIED" && inAudience)) notFound();

  const bandLead = bandSession && can(user, "band:issue_instruments");
  const canRecord = (isCreator || verifier || bandLead) && t.status !== "REJECTED" && (t.status !== "VERIFIED" || verifier || bandSession);

  const myRecord = await db.attendanceRecord.findUnique({
    where: { userId_trainingId: { userId: user.id, trainingId: id } },
    select: { status: true },
  });

  const subCrewId = t.crewId ?? 0;
  const submission = canRecord
    ? await db.crewAttendanceSubmission.findUnique({
        where: { kind_eventId_crewId: { kind: "TRAINING", eventId: id, crewId: subCrewId } },
        select: { submittedAt: true, submittedBy: { select: { fullName: true } } },
      })
    : null;

  const summary =
    isCreator || verifier
      ? await db.attendanceRecord.groupBy({ by: ["crewId", "status"], where: { trainingId: id }, _count: { _all: true } })
      : null;
  const crewsInSummary = [1, 2, 3, 4].filter((c) => t.crewId === null || t.crewId === c);
  const count = (crew: number, s: string) => summary?.find((r) => r.crewId === crew && r.status === s)?._count._all ?? 0;

  return (
    <div className="space-y-4">
      <Link href="/dashboard/training" className="text-sm text-white/50 hover:text-white">
        ← All training
      </Link>

      <section className="vignette-dark rounded-3xl border border-white/10 p-7 md:p-10">
        <div className="flex flex-wrap gap-2">
          <span className={`${chip} border-white/30 text-white/80`}>{typeLabel[t.type]}</span>
          <span className={`${chip} ${statusTone[t.status]}`}>{statusWord[t.status]}</span>
        </div>
        <h1 className="mt-4 text-3xl font-light tracking-tight md:text-4xl">{t.title}</h1>
        <p className="mt-3 text-white/70">{fmt(t.heldAt)}</p>
        <p className="mt-1 text-sm text-white/50">Recorded by {t.createdBy.fullName}</p>
        {t.verifiedBy && t.status !== "PENDING" && (
          <p className="mt-1 text-sm text-white/50">
            {t.status === "VERIFIED" ? "Verified" : "Rejected"} by {t.verifiedBy.fullName}
          </p>
        )}
        {t.description && <p className="font-copy mt-5 text-sm leading-relaxed text-white/70">{t.description}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          <CrewTargets allCrews={t.crewId === null} crewIds={t.crewId ? [t.crewId] : []} />
        </div>
      </section>

      <EventManage kind="training" id={id} />
      <QrPanel kind="training" id={id} />
      <PendingCheckins kind="training" id={id} />
      <EventLinks kind="training" id={id} />

      {verifier && t.status === "PENDING" && (
        <section className={card}>
          <h2 className={h2}>Verification</h2>
          <p className="mb-5 mt-1 text-sm text-white/50">
            Verifying makes this session and its attendance count towards points and analytics.
          </p>
          <VerifyButtons id={t.id} />
        </section>
      )}

      {inAudience && (
        <section className={card}>
          <h2 className={h2}>Your attendance</h2>
          <p className="mt-4">
            {myRecord?.status === "PRESENT" ? (
              t.status === "VERIFIED" ? (
                <span className={`${chip} border-ok/50 text-ok`}>{bandSession ? "Present · +10 band points" : "Present · +10 points"}</span>
              ) : (
                <span className={`${chip} border-warn/50 text-warn`}>Present · counts once verified</span>
              )
            ) : myRecord?.status === "ABSENT" ? (
              <span className={`${chip} border-bad/50 text-bad`}>Marked absent</span>
            ) : (
              <span className={`${chip} border-white/20 text-white/50`}>Not recorded yet</span>
            )}
          </p>
        </section>
      )}

      {canRecord && (
        <section className={card}>
          <h2 className={h2}>Submit attendance</h2>
          <p className="mb-5 mt-1 text-sm text-white/50">
            {t.status === "VERIFIED"
              ? "This record is verified. Only DO Training can change it."
              : "Confirm scans above (Pending verification), then submit this session to DO Training."}
          </p>
          <SubmitAttendance
            path={`/api/training/${id}/submit-attendance`}
            disabled={false}
            submittedAt={submission?.submittedAt.toISOString() ?? null}
            submittedBy={submission?.submittedBy.fullName ?? null}
          />
        </section>
      )}

      {summary && (
        <section className={card}>
          <h2 className={h2}>Attendance summary</h2>
          <div className="mt-5 space-y-3">
            {crewsInSummary.map((c) => {
              const present = count(c, "PRESENT");
              const absent = count(c, "ABSENT");
              return (
                <div key={c} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 text-sm last:border-0 last:pb-0">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: crewColor(c) }} />
                    {crewName(c)}
                  </span>
                  <span className="text-white/60">
                    {present + absent === 0 ? (
                      <span className="text-warn">Not recorded yet</span>
                    ) : (
                      <>
                        <span className="text-ok">{present}</span> present ·{" "}
                        <span className="text-bad">{absent}</span> absent
                      </>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
