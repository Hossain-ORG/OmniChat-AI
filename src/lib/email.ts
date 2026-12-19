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

export type EmailLang = "bn" | "en";

/** The language saved on the account ("bn" | "en"); anything else falls back to Bangla, the default. */
export function emailLang(value: string | null | undefined): EmailLang {
  return value === "en" ? "en" : "bn";
}

interface ActionEmailParams {
  lang: EmailLang;
  name: string;
  subject: string;
  /** Short line above the greeting, e.g. "Password reset". */
  eyebrow: string;
  heading: string;
  intro: string;
  button: string;
  link: string;
  validity: string;
  ignoreNote: string;
}

const BRAND = "#1f5bff";
const SUPPORT_EMAIL = "support@aialap.com";

/**
 * One-button transactional email: logo, heading, short text, one button, the link as text, and a
 * matching plain-text part. Table layout with inline styles so it looks the same in Gmail, Outlook
 * and phone mail apps; one small hosted logo image, which inbox providers accept.
 */
function actionEmail(p: ActionEmailParams): Pick<EmailMessage, "subject" | "html" | "text"> {
  const en = p.lang === "en";
  const first = p.name.split(" ")[0] || p.name;
  const name = escapeHtml(first);
  const link = escapeHtml(p.link);
  const subject = p.subject;
  const appUrl = env.appUrl;
  const logo = `${appUrl}/main-logo-on-light.png`;
  const hello = en ? (first ? `Hi ${first},` : "Hi,") : first ? `হ্যালো ${first},` : "হ্যালো,";
  const helloHtml = en ? (name ? `Hi ${name},` : "Hi,") : name ? `হ্যালো ${name},` : "হ্যালো,";
  const fallbackLine = en ? "Button not working? Copy this link into your browser:" : "বাটন কাজ না করলে এই লিংকটি ব্রাউজারে কপি করে খুলুন:";
  const signOff = en ? "— The Aialap team" : "— Aialap টিম";
  const tagline = en ? "AI sales agent for Messenger, Instagram and comments" : "Messenger, Instagram আর কমেন্টের AI সেলস এজেন্ট";
  const helpLine = en ? "Questions? Just reply to this email or write to" : "কোনো প্রশ্ন? এই ইমেইলের উত্তর দিন বা লিখুন";
  const font = en
    ? "'Nunito','Segoe UI',Roboto,Helvetica,Arial,sans-serif"
    : "'Hind Siliguri','Noto Sans Bengali','Segoe UI',Arial,sans-serif";

  const text = [hello, "", p.heading, "", p.intro, "", `${p.button}: ${p.link}`, "", p.validity, p.ignoreNote, "", signOff, `${helpLine} ${SUPPORT_EMAIL}`].join("\n");

  const html = `<!doctype html>
<html lang="${p.lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#eef2fb;font-family:${font};color:#0f172a;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(p.intro)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2fb;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td align="center" style="padding:0 0 20px;">
                <a href="${appUrl}" style="text-decoration:none;"><img src="${logo}" width="148" height="40" alt="Aialap" style="display:block;border:0;width:148px;height:auto;" /></a>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff;border-radius:20px;border:1px solid #e3e8f4;overflow:hidden;box-shadow:0 8px 30px rgba(15,23,42,0.06);">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td height="6" style="height:6px;line-height:6px;font-size:0;background:${BRAND};background-image:linear-gradient(90deg,#1f5bff,#9b1cff,#ff4f8b);">&nbsp;</td>
                  </tr>
                  <tr>
                    <td style="padding:32px 36px 0;">
                      <p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${BRAND};">${escapeHtml(p.eyebrow)}</p>
                      <h1 style="margin:0 0 18px;font-size:24px;line-height:1.35;font-weight:800;color:#0b1430;">${escapeHtml(p.heading)}</h1>
                      <p style="margin:0 0 10px;font-size:16px;line-height:1.7;color:#1e293b;">${helloHtml}</p>
                      <p style="margin:0 0 26px;font-size:16px;line-height:1.7;color:#334155;">${escapeHtml(p.intro)}</p>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:0 36px 26px;">
                      <table role="presentation" cellpadding="0" cellspacing="0">
                        <tr>
                          <td align="center" bgcolor="${BRAND}" style="border-radius:999px;background:${BRAND};background-image:linear-gradient(90deg,#1f5bff,#6d3bff);">
                            <a href="${link}" style="display:inline-block;padding:15px 34px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(p.button)} &rarr;</a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:0 36px 8px;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f8ff;border:1px solid #e3eaff;border-radius:14px;">
                        <tr>
                          <td style="padding:14px 16px;font-size:13px;line-height:1.7;color:#334155;">
                            &#9201;&nbsp; ${escapeHtml(p.validity)}<br />
                            &#128274;&nbsp; ${escapeHtml(p.ignoreNote)}
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:18px 36px 30px;font-size:12px;line-height:1.7;color:#64748b;">
                      <p style="margin:0 0 6px;">${fallbackLine}</p>
                      <p style="margin:0;word-break:break-all;"><a href="${link}" style="color:${BRAND};">${link}</a></p>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:18px 36px 24px;border-top:1px solid #eef1f7;font-size:14px;color:#334155;">${signOff}</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:22px 20px 0;font-size:12px;line-height:1.8;color:#7c8aa5;">
                <p style="margin:0;font-weight:700;color:#475569;">Aialap</p>
                <p style="margin:0;">${tagline}</p>
                <p style="margin:6px 0 0;">${helpLine} <a href="mailto:${SUPPORT_EMAIL}" style="color:${BRAND};text-decoration:none;">${SUPPORT_EMAIL}</a></p>
                <p style="margin:6px 0 0;"><a href="${appUrl}" style="color:#7c8aa5;text-decoration:underline;">${appUrl.replace(/^https?:\/\//, "")}</a></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
}

export function passwordResetEmail(params: { name: string; link: string; minutes: number; lang?: EmailLang }) {
  const en = params.lang === "en";
  return actionEmail({
    lang: params.lang ?? "bn",
    name: params.name,
    subject: en ? "Reset your Aialap password" : "আপনার Aialap পাসওয়ার্ড রিসেট করুন",
    eyebrow: en ? "Password reset" : "পাসওয়ার্ড রিসেট",
    heading: en ? "Set a new password" : "নতুন পাসওয়ার্ড সেট করুন",
    intro: en
      ? "We got a request to reset the password of your Aialap account. Tap the button below to choose a new one."
      : "আপনার Aialap অ্যাকাউন্টের পাসওয়ার্ড রিসেট করার অনুরোধ পেয়েছি। নিচের বাটনে ক্লিক করে নতুন পাসওয়ার্ড সেট করুন।",
    button: en ? "Set new password" : "নতুন পাসওয়ার্ড সেট করুন",
    link: params.link,
    validity: en
      ? `The link works for ${params.minutes} minutes and only once.`
      : `লিংকটি ${toBnDigits(params.minutes)} মিনিট পর্যন্ত কাজ করবে এবং একবারই ব্যবহার করা যাবে।`,
    ignoreNote: en
      ? "Didn't ask for this? Ignore this email; your password stays the same."
      : "আপনি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন, আপনার পাসওয়ার্ড বদলাবে না।",
  });
}

export function verifyEmailEmail(params: { name: string; link: string; hours: number; lang?: EmailLang }) {
  const en = params.lang === "en";
  return actionEmail({
    lang: params.lang ?? "bn",
    name: params.name,
    subject: en ? "Confirm your Aialap email" : "আপনার Aialap অ্যাকাউন্টের ইমেইল কনফার্ম করুন",
    eyebrow: en ? "Welcome to Aialap" : "Aialap-এ স্বাগতম",
    heading: en ? "One step left: confirm your email" : "আর এক ধাপ: ইমেইল কনফার্ম করুন",
    intro: en
      ? "Thanks for signing up! Confirm your email with the button below to switch on your account."
      : "Aialap-এ অ্যাকাউন্ট খোলার জন্য ধন্যবাদ! অ্যাকাউন্ট চালু করতে নিচের বাটনে ক্লিক করে আপনার ইমেইল কনফার্ম করুন।",
    button: en ? "Confirm email" : "ইমেইল কনফার্ম করুন",
    link: params.link,
    validity: en ? `The link works for ${params.hours} hours.` : `লিংকটি ${toBnDigits(params.hours)} ঘণ্টা পর্যন্ত কাজ করবে।`,
    ignoreNote: en
      ? "Didn't sign up for Aialap? Just ignore this email."
      : "আপনি Aialap-এ অ্যাকাউন্ট না খুলে থাকলে ইমেইলটি উপেক্ষা করুন।",
  });
}

export function teamInviteEmail(params: { inviterName: string; workspaceName: string; link: string; days: number; lang?: EmailLang }) {
  const en = params.lang === "en";
  return actionEmail({
    lang: params.lang ?? "bn",
    name: "",
    subject: en
      ? `${params.workspaceName} invited you to its team on Aialap`
      : `${params.workspaceName} আপনাকে Aialap-এ মডারেটর হিসেবে যুক্ত করতে চায়`,
    eyebrow: en ? "Team invite" : "টিম ইনভাইট",
    heading: en ? `Join ${params.workspaceName} on Aialap` : `${params.workspaceName}-এর টিমে যোগ দিন`,
    intro: en
      ? `${params.inviterName} invited you to the “${params.workspaceName}” team as a moderator. Tap the button below to join.`
      : `${params.inviterName} আপনাকে “${params.workspaceName}”-এর টিমে মডারেটর হিসেবে আমন্ত্রণ জানিয়েছেন। যোগ দিতে নিচের বাটনে ক্লিক করুন।`,
    button: en ? "Accept invite" : "ইনভাইট গ্রহণ করুন",
    link: params.link,
    validity: en
      ? `The link works for ${params.days} days and only once.`
      : `লিংকটি ${toBnDigits(params.days)} দিন পর্যন্ত কাজ করবে এবং একবারই ব্যবহার করা যাবে।`,
    ignoreNote: en ? "Don't know this business? Just ignore this email." : "আপনি এই ব্যবসাকে না চিনলে ইমেইলটি উপেক্ষা করুন।",
  });
}

function toBnDigits(n: number): string {
  return String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
}
