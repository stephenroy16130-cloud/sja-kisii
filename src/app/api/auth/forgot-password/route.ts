import { createHash, randomInt } from "crypto";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
import { escapeHtml, mailConfigured, sendMail } from "@/lib/mail";
import { appUrl } from "@/lib/site";

// The same answer whether or not the email exists, so accounts cannot be probed
const GENERIC = { message: "If that email exists, a reset code has been sent." };

export const POST = route(async (req: Request) => {
  const { email } = z.object({ email: z.string().email() }).parse(await req.json());
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || user.isDeveloper) return Response.json(GENERIC);

  // At most 3 reset emails an hour for one account
  const recent = await db.passwordResetToken.count({
    where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
  });
  if (recent >= 3) return Response.json(GENERIC);

  // Generate 6-digit verification code
  const code = randomInt(100000, 999999).toString();
  const tokenHash = createHash("sha256").update(`${user.id}:${code}`).digest("hex");

  // Invalidate any active reset tokens for this user
  await db.passwordResetToken.deleteMany({
    where: { userId: user.id },
  });

  await db.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
    },
  });

  let link: string | null = null;
  try {
    link = `${await appUrl()}/reset-password?email=${encodeURIComponent(user.email)}&code=${code}`;
  } catch (e) {
    console.error(e);
  }

  // Sent after the response, so how long this takes never reveals whether the account exists
  after(async () => {
    try {
      if (process.env.NODE_ENV !== "production") {
        console.log(`[DEV] Reset code for ${user.email}: ${code}`);
        if (link) console.log(`[DEV] Reset link: ${link}`);
      }
      if (!mailConfigured()) {
        console.error("A password reset was requested but email is not set up");
        return;
      }
      // RESET_EMAIL_V2
      const text =
        `Hi ${user.fullName},\n\n` +
        `We got a request to reset your SJA Kisii password. Your code is:\n\n` +
        `${code}\n\n` +
        `This code expires in 15 minutes and works once.\n\n` +
        (link ? `Or reset it directly here:\n${link}\n\n` : "") +
        `Didn\u2019t request this? No action needed \u2014 your password is safe and nothing has changed.\n\n` +
        `Stay safe,\nSJA Kisii`;

      // RESET_EMAIL_V2
      const html =
        `<div style="font-family: -apple-system, Segoe UI, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 32px 24px; color: #e4e4e7; background-color: #0a0a0a;">` +
        `<p style="font-size: 11px; letter-spacing: 3px; text-transform: uppercase; color: #d4af37; margin: 0 0 16px;">St John Ambulance Kisii University</p>` +
        `<h2 style="margin: 0 0 16px; color: #fff; font-weight: 300; font-size: 24px;">Reset your password</h2>` +
        `<p style="color: #a1a1aa; line-height: 1.6;">Hi ${escapeHtml(user.fullName)}, we got a request to reset your account password. Use the code below, which works once and expires in 15 minutes:</p>` +
        `<div style="margin: 28px 0; padding: 24px; text-align: center; background-color: #18181b; border-radius: 16px; border: 1px solid #27272a;">` +
        `<span style="font-size: 34px; font-weight: 600; letter-spacing: 8px; color: #d4af37; font-family: monospace;">${code}</span>` +
        `</div>` +
        (link
          ? `<p style="text-align: center; margin: 0 0 28px;"><a href="${link}" style="background-color: #d4af37; color: #000; padding: 12px 24px; border-radius: 999px; text-decoration: none; display: inline-block; font-size: 13px; font-weight: 500;">Reset password directly</a></p>`
          : "") +
        `<hr style="border: none; border-top: 1px solid #27272a; margin: 24px 0;" />` +
        `<p style="font-size: 12px; color: #71717a; line-height: 1.6;">Didn\u2019t request this? No action is needed \u2014 your password has not changed.</p>` +
        `</div>`;

      await sendMail(user.email, "Your password reset code", text, html);
    } catch (e) {
      console.error("Reset email failed", e);
    }
  });

  return Response.json(GENERIC);
});
