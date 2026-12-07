import { audit, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { notifyUsers } from "@/lib/push";
import { route } from "@/lib/http";

// Same completeness test as getCurrentUser(): dateOfBirth, gender, idType, idNumber
export const POST = route(async () => {
  const actor = await requirePermission("user:manage_accounts");

  const incomplete = await db.user.findMany({
    where: {
      status: "ACTIVE",
      isDeveloper: false,
      OR: [{ dateOfBirth: null }, { gender: null }, { idType: null }, { idNumber: null }],
    },
    select: { id: true },
  });
  if (incomplete.length === 0) return Response.json({ reminded: 0 });

  await notifyUsers(incomplete.map((u) => u.id), {
    title: "Complete your profile",
    body: "Please add your date of birth, gender and ID details in My profile.",
    url: "/dashboard/profile",
    tag: "profile-incomplete",
  });
  await audit(actor.id, "PROFILE_REMINDERS_SENT", "User", undefined, { count: incomplete.length });
  return Response.json({ reminded: incomplete.length });
});
