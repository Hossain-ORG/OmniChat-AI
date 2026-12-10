import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";
import { getLlm } from "@/lib/ai-engine";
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
  const [setting, packages, history] = await Promise.all([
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
  ]);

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

  const systemPrompt = `You are the helpful Platform Support AI for OmniChat AI (a multi-channel AI sales & inbox automation SaaS for e-commerce/f-commerce merchants in Bangladesh).
You are chatting with merchant "${params.userName}" from workspace "${params.workspaceName}".

Language rule:
- Always reply in the same language/style the merchant uses (Bangla in Bengali script, Banglish if they write Banglish, or English if they write English). Keep replies concise, friendly, and clear.

Built-in platform knowledge:
- Channels: Facebook Messenger & Instagram (connected via Facebook OAuth in /dashboard/channels; Instagram must be linked to the Facebook Page), plus Website Chat Widget.
- Inbox & AI: AI automatically replies to customer DMs, processes images & voice messages, shows product cards, and books orders. Merchants can pause AI per chat ("AI অটো-রিপ্লাই") and reply manually with text, images, or emojis.
- Comments: Auto-replies publicly on Facebook/Instagram post comments and sends a private DM.
- Products: Supports manual add/edit and bulk import via CSV/Excel (.xlsx/.xls/.csv) in /dashboard/products.
- Credits: Text reply = 1 credit, Image processing = 2 credits, Voice message = 3 credits (Voice + Image = 4).
- Billing & Top-up: Merchants can buy credits in /dashboard/credits by doing bKash Send Money to ${setting?.bkashNumber ?? "(not configured yet)"} and submitting the Transaction ID (TrxID). Super Admin verifies & approves it.
- Active Credit Packages:
${packageText}
${contactLines ? `- Platform Support Contacts: ${contactLines}` : ""}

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

  const { client, model } = getLlm();
  const completion = await client.chat.completions.create({
    model,
    messages,
    tools: SUPPORT_TOOLS,
    tool_choice: "auto",
    temperature: 0.4,
    max_tokens: 500,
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

    const followUp = await client.chat.completions.create({
      model,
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
