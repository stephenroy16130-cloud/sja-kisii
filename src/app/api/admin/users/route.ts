import { Title } from "@prisma/client";
import { after } from "next/server";
import { z } from "zod";
import { audit, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { leadershipLocked } from "@/lib/leadership";
import { notifyUsers } from "@/lib/push";
import { hashPassword } from "@/lib/password";
import { can } from "@/lib/rbac";
import { registerSchema } from "@/lib/validation";

const schema = registerSchema.extend({
  crewId: z.number().int().min(1).max(4).optional(),
  titles: z.array(z.nativeEnum(Title)).default([]),
});

export const POST = route(async (req: Request) => {
  const actor = await requireUser();
  const admin = can(actor, "user:provision"); // the DO Admin
  const appointer = can(actor, "user:appoint_admin"); // the Superintendent
  if (!admin && !appointer) throw new HttpError(403, "You do not have permission to do this");

  const data = schema.parse(await req.json());
  const titles = [...new Set(data.titles)];

  if (titles.includes("CORPORAL") && titles.includes("SERGEANT")) throw new HttpError(400, "Cannot be both Corporal and Sergeant");
  if (titles.length > 0 && !data.crewId) throw new HttpError(400, "Every leader must belong to a crew. Choose a crew.");

  if (admin) {
    if (titles.includes("DO_ADMIN")) throw new HttpError(403, "Only the Divisional Superintendent creates the DO Admin account");
    if (await leadershipLocked()) throw new HttpError(409, "Leadership is locked. Reopen promotions on the People page first.");
  } else if (titles.length !== 1 || titles[0] !== "DO_ADMIN") {
    throw new HttpError(403, "The Superintendent creates the DO Admin account only");
  }

  // ONLY_ONE_DO_ADMIN: creating a new one replaces whoever currently holds it
  let replaced: { id: string; fullName: string } | null = null;
  if (titles.includes("DO_ADMIN")) {
    const current = await db.user.findFirst({
      where: { titles: { has: "DO_ADMIN" }, status: "ACTIVE" },
      select: { id: true, fullName: true, titles: true },
    });
    if (current) {
      await db.user.update({ where: { id: current.id }, data: { titles: current.titles.filter((x) => x !== "DO_ADMIN") } });
      await audit(actor.id, "TITLES_CHANGED", "User", current.id, {
        before: current.titles,
        after: current.titles.filter((x) => x !== "DO_ADMIN"),
        reason: "Replaced as DO Admin",
      });
      replaced = { id: current.id, fullName: current.fullName };
    }
  }

  const user = await db.user.create({
    data: {
      username: data.username,
      email: data.email,
      phone: data.phone,
      fullName: data.fullName,
      crewId: data.crewId,
      titles,
      passwordHash: await hashPassword(data.password),
      status: "ACTIVE",
      mustChangePassword: true,
      approvedById: actor.id,
      crewApprovedById: actor.id,
    },
    select: { id: true, username: true, titles: true },
  });
  await audit(actor.id, "ACCOUNT_PROVISIONED", "User", user.id, { titles });
  if (replaced) {
    after(() =>
      notifyUsers([replaced!.id], { title: "Your role changed", body: "You are no longer DO Admin.", url: "/dashboard", tag: "role-" + replaced!.id })
    );
  }
  return Response.json(user, { status: 201 });
});
