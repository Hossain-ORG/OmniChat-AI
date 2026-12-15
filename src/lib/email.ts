import { env } from "@/lib/env";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  /** Plain-text alternative. Always send one: HTML-only mail is a common spam signal. */
  text: string;
  /** Stable id for this email; stops Gmail from collapsing separate resets into one thread. */
  refId?: string;
}

/**
 * Send a transactional email through Resend (https://resend.com, free tier: 3,000/month, 100/day).
 * Without RESEND_API_KEY the email is printed to the server console instead, so local dev still works.
 * Returns false when sending failed; never throws.
 */
export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  const apiKey = env.resendApiKey;
  if (!apiKey) {
    console.warn(`[email] RESEND_API_KEY not set — not sending. To: ${msg.to} · Subject: ${msg.subject}\n${msg.text}`);
    return process.env.NODE_ENV !== "production";
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(env.emailReplyTo ? { reply_to: env.emailReplyTo } : {}),
        ...(msg.refId ? { headers: { "X-Entity-Ref-ID": msg.refId } } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`[email] Resend rejected the email (${res.status}):`, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.error("[email] Failed to reach Resend:", err);
    return false;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

interface ActionEmailParams {
  name: string;
  subject: string;
  intro: string;
  button: string;
  link: string;
  validity: string;
  ignoreNote: string;
}

/**
 * One-button transactional email. Kept deliberately plain (no images, one link, real text and a matching
 * plain-text part) because that is what inbox providers trust most.
 */
function actionEmail(p: ActionEmailParams): Pick<EmailMessage, "subject" | "html" | "text"> {
  const first = p.name.split(" ")[0] || p.name;
  const name = escapeHtml(first);
  const link = escapeHtml(p.link);
  const subject = p.subject;

  const text = [first ? `হ্যালো ${first},` : "হ্যালো,", "", p.intro, "", p.link, "", p.validity, p.ignoreNote, "", "— Aialap টিম"].join("\n");

  const html = `<!doctype html>
<html lang="bn">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f6fb;font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fb;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #e5e9f2;">
            <tr>
              <td style="padding:28px 32px 8px;font-size:22px;font-weight:700;color:#1f5bff;">Aialap</td>
            </tr>
            <tr>
              <td style="padding:8px 32px 0;font-size:16px;line-height:1.7;">
                <p style="margin:0 0 12px;">${name ? `হ্যালো ${name},` : "হ্যালো,"}</p>
                <p style="margin:0 0 20px;">${escapeHtml(p.intro)}</p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:4px 32px 20px;">
                <a href="${link}" style="display:inline-block;background:#1f5bff;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:13px 28px;border-radius:999px;">${escapeHtml(p.button)}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 8px;font-size:13px;line-height:1.7;color:#475569;">
                <p style="margin:0 0 8px;">বাটন কাজ না করলে এই লিংকটি ব্রাউজারে কপি করে খুলুন:</p>
                <p style="margin:0 0 16px;word-break:break-all;"><a href="${link}" style="color:#1f5bff;">${link}</a></p>
                <p style="margin:0 0 8px;">${escapeHtml(p.validity)}</p>
                <p style="margin:0 0 24px;">${escapeHtml(p.ignoreNote)}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 24px;border-top:1px solid #eef1f7;font-size:12px;color:#94a3b8;">— Aialap টিম</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
}

export function passwordResetEmail(params: { name: string; link: string; minutes: number }) {
  return actionEmail({
    name: params.name,
    subject: "আপনার Aialap পাসওয়ার্ড রিসেট করুন",
    intro: "আপনার Aialap অ্যাকাউন্টের পাসওয়ার্ড রিসেট করার অনুরোধ পেয়েছি। নিচের বাটনে ক্লিক করে নতুন পাসওয়ার্ড সেট করুন।",
    button: "নতুন পাসওয়ার্ড সেট করুন",
    link: params.link,
    validity: `লিংকটি ${params.minutes} মিনিট পর্যন্ত কাজ করবে এবং একবারই ব্যবহার করা যাবে।`,
    ignoreNote: "আপনি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন, আপনার পাসওয়ার্ড বদলাবে না।",
  });
}

export function verifyEmailEmail(params: { name: string; link: string; hours: number }) {
  return actionEmail({
    name: params.name,
    subject: "আপনার Aialap অ্যাকাউন্টের ইমেইল কনফার্ম করুন",
    intro: "Aialap-এ অ্যাকাউন্ট খোলার জন্য ধন্যবাদ! অ্যাকাউন্ট চালু করতে নিচের বাটনে ক্লিক করে আপনার ইমেইল কনফার্ম করুন।",
    button: "ইমেইল কনফার্ম করুন",
    link: params.link,
    validity: `লিংকটি ${params.hours} ঘণ্টা পর্যন্ত কাজ করবে।`,
    ignoreNote: "আপনি Aialap-এ অ্যাকাউন্ট না খুলে থাকলে ইমেইলটি উপেক্ষা করুন।",
  });
}

export function teamInviteEmail(params: { inviterName: string; workspaceName: string; link: string; days: number }) {
  return actionEmail({
    name: "",
    subject: `${params.workspaceName} আপনাকে Aialap-এ মডারেটর হিসেবে যুক্ত করতে চায়`,
    intro: `${params.inviterName} আপনাকে “${params.workspaceName}”-এর টিমে মডারেটর হিসেবে আমন্ত্রণ জানিয়েছেন। যোগ দিতে নিচের বাটনে ক্লিক করুন।`,
    button: "ইনভাইট গ্রহণ করুন",
    link: params.link,
    validity: `লিংকটি ${params.days} দিন পর্যন্ত কাজ করবে এবং একবারই ব্যবহার করা যাবে।`,
    ignoreNote: "আপনি এই ব্যবসাকে না চিনলে ইমেইলটি উপেক্ষা করুন।",
  });
}
