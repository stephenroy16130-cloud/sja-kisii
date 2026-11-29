import { z } from "zod";
import { audit, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = route(async (req: Request, ctx: Ctx) => {
  const actor = await requirePermission("user:manage_accounts");
  const { id } = await ctx.params;
  const { active } = z.object({ active: z.boolean() }).parse(await req.json());
  if (id === actor.id) throw new HttpError(400, "You cannot deactivate your own account.");

  const target = await db.user.findUnique({
    where: { id },
    select: { id: true, fullName: true, isSuperintendent: true, isDeveloper: true, status: true },
  });
  if (!target || target.isDeveloper) throw new HttpError(404, "Member not found");
  if (target.isSuperintendent) throw new HttpError(403, "The Superintendent's account cannot be deactivated here.");
  if (!active && !["ACTIVE"].includes(target.status)) throw new HttpError(400, "This account is not active.");
  if (active && target.status !== "SUSPENDED") throw new HttpError(400, "This account is not deactivated.");

  await db.user.update({ where: { id }, data: { status: active ? "ACTIVE" : "SUSPENDED" } });
  await audit(actor.id, active ? "MEMBER_REACTIVATED" : "MEMBER_DEACTIVATED", "User", id, { name: target.fullName });
  return Response.json({ status: active ? "ACTIVE" : "SUSPENDED" });
});
