import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";
import { aiChat } from "@/lib/ai-keys";
import { CREDIT_COSTS, IMAGE_AND_VOICE_COST, MODERATION_CHECKS_PER_CREDIT } from "@/lib/credit-costs";
import { prisma } from "@/lib/prisma";

const SUPPORT_TOOLS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "handoverToAdmin",
      description:
        "Hand over this support conversation to a human Super Admin. Call this when the merchant explicitly asks to talk to a human/admin, reports a payment/TrxID problem, bug, account suspension, or asks something you are not sure about.",
      parameters: {
        type: "object",
        properties: {
          reason: {
            type: "string",
            description: "Short clear summary of why admin attention is needed",
          },
        },
        required: ["reason"],
        additionalProperties: false,
      },
    },
  },
];

export async function runSupportAi(params: {
  threadId: string;
  workspaceName: string;
  userName: string;
}): Promise<{ reply: string; handover: boolean; handoverReason?: string }> {
  const [setting, packages, history, thread] = await Promise.all([
    prisma.platformBillingSetting.findUnique({ where: { id: "default" } }),
    prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }],
      select: { name: true, amountBdt: true, credits: true },
    }),
    prisma.supportMessage.findMany({
      where: { threadId: params.threadId, role: { in: ["USER", "AI", "ADMIN"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.supportThread.findUnique({
      where: { id: params.threadId },
      select: {
        workspace: {
          select: {
            freeCredits: true,
            paidCredits: true,
            status: true,
            aiEnabled: true,
            _count: { select: { products: true, channels: true, orders: true } },
            topupRequests: {
              orderBy: { createdAt: "desc" },
              take: 3,
              select: { packageName: true, amountBdt: true, credits: true, status: true, transactionId: true },
            },
          },
        },
      },
    }),
  ]);

  const ws = thread?.workspace;
  const totalCredits = ws ? ws.freeCredits + ws.paidCredits : null;
  const recentTopupsText =
    ws && ws.topupRequests.length > 0
      ? ws.topupRequests
          .map((t) => `${t.packageName} (${t.amountBdt} BDT / +${t.credits} credits, TrxID: ${t.transactionId}) -> ${t.status}`)
          .join("; ")
      : "None";

  const orderedHistory = history.reverse();
  const packageText =
    packages.length > 0
      ? packages.map((p) => `- ${p.name}: ${p.amountBdt} BDT = ${p.credits} credits`).join("\n")
      : "No active credit packages configured yet.";

  const contactLines = [
    setting?.supportPhone ? `Phone: ${setting.supportPhone}` : null,
    setting?.whatsappNumber ? `WhatsApp: ${setting.whatsappNumber}` : null,
    setting?.telegramHandle ? `Telegram: @${setting.telegramHandle.replace(/^@/, "")}` : null,
    setting?.supportEmail ? `Email: ${setting.supportEmail}` : null,
    setting?.supportNote ? `Hours: ${setting.supportNote}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const systemPrompt = `You are the helpful Platform Support AI for Aialap (a multi-channel AI sales & inbox automation SaaS for e-commerce/f-commerce merchants in Bangladesh).
You are chatting with merchant "${params.userName}" from workspace "${params.workspaceName}".

Language & brevity rule:
- Always reply in the same language/style the merchant uses (Bangla in Bengali script, Banglish if they write Banglish, or English if they write English).
- ALWAYS keep replies short, direct, and friendly — strictly 1 to 3 short sentences max. Never write long multi-paragraph explanations or extra fluff unless the merchant specifically asks for detailed steps.

Built-in platform knowledge:
- Channels: Facebook Messenger & Instagram (connected via Facebook OAuth in /dashboard/channels; Instagram must be linked to the Facebook Page), plus Website Chat Widget.
- Inbox & AI: AI automatically replies to customer DMs, processes images & voice messages, shows product cards, and books orders. Merchants can pause AI per chat ("AI অটো-রিপ্লাই") and reply manually with text, images, or emojis.
- Comments: Auto-replies publicly on Facebook/Instagram post comments and sends a private DM.
- Comment settings (/dashboard/settings → Comments): turn public reply / inbox message on or off, reply to casual comments ("nice", emojis) or skip them to save credits, like comments (Facebook only), and auto-hide abusive / fraud-claim / spam comments (the merchant is notified and can unhide them from /dashboard/comments, filter "Hidden"). Spotting abusive or casual comments uses a tiny AI check billed at 1 credit per ${MODERATION_CHECKS_PER_CREDIT} checks; emoji-only or obvious praise like "nice" is detected for free.
- Cost controls (/dashboard/settings → Support & AI): turn off reading customer photos or voice messages to save credits; those messages then wait for the team.
- Notifications (/dashboard/settings → Notifications): per type, turn sound + system (push) alerts on or off. Turned-off ones still show in the app.
- Products: Supports manual add/edit (with multi-image & variant-wise stock) and bulk import via CSV/Excel (.xlsx/.xls/.csv) in /dashboard/products.
- Credits: Text reply = ${CREDIT_COSTS.TEXT} credits, Image processing = ${CREDIT_COSTS.IMAGE} credits, Voice message = ${CREDIT_COSTS.VOICE} credits (Voice + Image = ${IMAGE_AND_VOICE_COST}).
- Billing & Top-up: Merchants can buy credits in /dashboard/topup with bKash, Nagad or Rocket: press "Buy credits", choose a package, payment method and sender number, then pay on the RFC Pay page. Credits are added automatically once the payment is confirmed, usually within a minute; no Transaction ID has to be submitted here. Credit usage & history is in /dashboard/credits. If money was sent but no credits came after a few minutes, tell them not to pay again and hand over to the Super Admin with the TrxID.
- Announcements: Platform updates, new features, bug fixes & maintenance notices are in /dashboard/announcements.
- Active Credit Packages:
${packageText}
${contactLines ? `- Platform Support Contacts: ${contactLines}` : ""}

${
  ws
    ? `Live Workspace Account Info (use this to directly answer questions about their credits, status, products, orders, or recent top-ups):
- Total Remaining Credits: ${totalCredits} (Free: ${ws.freeCredits}, Paid: ${ws.paidCredits})
- Workspace Status: ${ws.status} | AI Auto-Reply: ${ws.aiEnabled ? "Enabled" : "Paused"}
- Products: ${ws._count.products} | Connected Channels: ${ws._count.channels} | Total Orders: ${ws._count.orders}
- Recent Top-up Requests: ${recentTopupsText}
`
    : ""
}

${setting?.supportAiPrompt?.trim() ? `Custom instructions from Super Admin (ALWAYS follow these):\n${setting.supportAiPrompt.trim()}\n` : ""}
Handover rule:
- If the merchant asks to speak to an admin/human, has a payment/TrxID verification issue, technical bug, account issue, or anything you cannot confidently answer from the info above, call the \`handoverToAdmin\` tool and tell the merchant politely that you have forwarded their message to the Super Admin who will reply shortly.`;

  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt },
    ...orderedHistory.map((m) => ({
      role: (m.role === "USER" ? "user" : "assistant") as "user" | "assistant",
      content: m.role === "ADMIN" ? `[Super Admin]: ${m.content}` : m.content,
    })),
  ];

  const completion = await aiChat("TEXT", {
    messages,
    tools: SUPPORT_TOOLS,
    tool_choice: "auto",
    temperature: 0.4,
    max_tokens: 220,
  });

  const choice = completion.choices[0]?.message;
  const toolCall = choice?.tool_calls?.[0];

  if (toolCall && toolCall.type === "function" && toolCall.function.name === "handoverToAdmin") {
    let reason = "Merchant requested admin assistance";
    try {
      const parsed = JSON.parse(toolCall.function.arguments || "{}") as { reason?: string };
      if (parsed.reason?.trim()) reason = parsed.reason.trim();
    } catch {
      // ignore parse error
    }

    const followUp = await aiChat("TEXT", {
      messages: [
        ...messages,
        choice,
        {
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify({ ok: true, handedOver: true }),
        },
      ],
      temperature: 0.4,
      max_tokens: 300,
    });

    const replyText =
      followUp.choices[0]?.message?.content?.trim() ||
      "আপনার মেসেজটি আমাদের অ্যাডমিনের কাছে পাঠানো হয়েছে। খুব শীঘ্রই অ্যাডমিন আপনাকে উত্তর দেবেন।";
    return { reply: replyText, handover: true, handoverReason: reason };
  }

  return {
    reply:
      choice?.content?.trim() ||
      "দুঃখিত, এই মুহূর্তে উত্তর দিতে পারছি না। আমি আপনার মেসেজটি অ্যাডমিনের কাছে পাঠিয়ে দিচ্ছি।",
    handover: !choice?.content?.trim(),
    handoverReason: !choice?.content?.trim() ? "AI could not generate response" : undefined,
  };
}
