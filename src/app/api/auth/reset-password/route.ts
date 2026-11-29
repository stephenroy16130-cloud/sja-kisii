import { createHash } from "crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { hashPassword } from "@/lib/password";
import { passwordSchema } from "@/lib/validation";

export const POST = route(async (req: Request) => {
  const { email, code, password } = z
    .object({
      email: z.string().email(),
      code: z.string().trim().min(6, "Code must be 6 digits").max(6, "Code must be 6 digits"),
      password: passwordSchema,
    })
    .parse(await req.json());

  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!user) {
    throw new HttpError(400, "Invalid email or verification code");
  }

  const tokenHash = createHash("sha256").update(`${user.id}:${code}`).digest("hex");

  const MAX_CODE_FAILS = 8;
  const row = await db.passwordResetToken.findFirst({ where: { userId: user.id } });
  if (!row || row.usedAt || row.expiresAt < new Date() || (row.fails ?? 0) >= MAX_CODE_FAILS) {
    throw new HttpError(400, "This reset code is invalid or has expired. Please request a new one.");
  }
  if (row.tokenHash !== tokenHash) {
    await db.passwordResetToken.update({ where: { id: row.id }, data: { fails: { increment: 1 } } });
    throw new HttpError(400, "This reset code is invalid or has expired. Please request a new one.");
  }
  const record = row;

  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password), mustChangePassword: false },
    }),
    db.passwordResetToken.deleteMany({
      where: { userId: user.id },
    }),
  ]);

  return Response.json({ message: "Password updated successfully. You can now log in." });
});
