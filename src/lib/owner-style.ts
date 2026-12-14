import { prisma } from "@/lib/prisma";

/**
 * Learns the shop owner's reply style from their own past replies (role AGENT: dashboard inbox replies,
 * and replies sent straight from Facebook/Instagram, stored from echo webhooks). Pairs each reply with
 * the customer message it answered and gives the AI a handful as style examples.
 *
 * Only the TONE is learned: the prompt tells the AI never to take prices, stock, delivery times or
 * promises from these examples (old chats can be outdated), and the owner's training rules win.
 */

export interface OwnerStyleExample {
  customer: string;
  owner: string;
}

const MAX_EXAMPLES = 15;
const MIN_EXAMPLES = 3;
const SCAN_AGENT_MESSAGES = 150;
const MAX_TEXT = 280;
const CACHE_MS = 10 * 60 * 1000;

const cache = new Map<string, { at: number; examples: OwnerStyleExample[] }>();

/** Removes what must never be copied into another customer's chat: numbers, emails, links, names. */
export function redactPersonalInfo(text: string, names: string[] = []): string {
  let out = text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[ইমেইল]")
    .replace(/https?:\/\/\S+/gi, "[লিংক]")
    // Phone numbers and other long numbers (order codes, TrxIDs), in Latin or Bangla digits, also when
    // written with spaces/dashes or a +880 prefix. Short numbers (prices, quantities) are kept.
    .replace(/\+?[0-9০-৯][0-9০-৯\s-]{5,}[0-9০-৯]/g, (match) =>
      (match.match(/[0-9০-৯]/g)?.length ?? 0) >= 7 ? "[নম্বর]" : match,
    )
    .replace(/\b[A-Z0-9]{8,12}\b/g, "[কোড]");
  for (const name of names) {
    for (const part of name.split(/\s+/).filter((p) => p.length >= 3)) {
      out = out.replace(new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "[নাম]");
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

function usable(text: string): boolean {
  const t = text.trim();
  if (t.length < 6 || t.length > 600) return false;
  if (t === ".") return false;
  // Attachment placeholders and system-ish lines teach nothing about tone.
  if (/^\[(Image|Voice message|Audio|File|Customer sent[^\]]*)\]$/i.test(t)) return false;
  return true;
}

function clip(text: string): string {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;
}

export async function getOwnerStyleExamples(workspaceId: string): Promise<OwnerStyleExample[]> {
  const hit = cache.get(workspaceId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.examples;

  const agentMessages = await prisma.message.findMany({
    where: { workspaceId, role: "AGENT", conversation: { NOT: { externalUserId: { startsWith: "sandbox_" } } } },
    orderBy: { createdAt: "desc" },
    take: SCAN_AGENT_MESSAGES,
    select: { id: true, conversationId: true, content: true, createdAt: true },
  });

  const examples: OwnerStyleExample[] = [];
  if (agentMessages.length > 0) {
    const conversationIds = [...new Set(agentMessages.map((m) => m.conversationId))];
    const oldest = agentMessages[agentMessages.length - 1].createdAt;
    const [thread, conversations] = await Promise.all([
      prisma.message.findMany({
        where: {
          conversationId: { in: conversationIds },
          role: { in: ["CUSTOMER", "AGENT", "AI"] },
          createdAt: { gte: new Date(oldest.getTime() - 24 * 60 * 60 * 1000) },
        },
        orderBy: { createdAt: "asc" },
        take: 3000,
        select: { id: true, conversationId: true, role: true, content: true },
      }),
      prisma.conversation.findMany({ where: { id: { in: conversationIds } }, select: { id: true, customerName: true } }),
    ]);
    const nameOf = new Map(conversations.map((c) => [c.id, c.customerName]));

    // The customer message each owner reply answers: the last customer message before it, as long as
    // no AI/owner reply came in between (otherwise the owner was continuing, not answering).
    const answered = new Map<string, string>();
    const lastCustomer = new Map<string, string | null>();
    for (const m of thread) {
      if (m.role === "CUSTOMER") {
        lastCustomer.set(m.conversationId, m.content);
      } else {
        const question = lastCustomer.get(m.conversationId);
        if (m.role === "AGENT" && question) answered.set(m.id, question);
        lastCustomer.set(m.conversationId, null);
      }
    }

    const seen = new Set<string>();
    for (const m of agentMessages) {
      const question = answered.get(m.id);
      if (!question || !usable(question) || !usable(m.content)) continue;
      const names = [nameOf.get(m.conversationId) ?? ""].filter(Boolean);
      const owner = clip(redactPersonalInfo(m.content, names));
      const key = owner.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      examples.push({ customer: clip(redactPersonalInfo(question, names)), owner });
      if (examples.length >= MAX_EXAMPLES) break;
    }
  }

  const result = examples.length >= MIN_EXAMPLES ? examples : [];
  cache.set(workspaceId, { at: Date.now(), examples: result });
  return result;
}

/** Drop the cached examples (e.g. right after the owner replies) so the next AI reply sees them. */
export function forgetOwnerStyle(workspaceId: string): void {
  cache.delete(workspaceId);
}

/** System-prompt section; empty when there are too few owner replies to learn from. */
export function formatOwnerStyleSection(examples: OwnerStyleExample[]): string[] {
  if (examples.length === 0) return [];
  return [
    "",
    "## THE OWNER'S OWN REPLY STYLE (learned from their past chats)",
    "Below are real replies the shop owner personally wrote to earlier customers. Write the way the owner writes: same language mix (Bangla/Banglish/English), greeting and address style, reply length, warmth, wording habits and emoji use.",
    "Learn ONLY the tone and wording from these. NEVER take facts from them: prices, stock, offers, discounts, delivery times/charges or promises there can be outdated; always use the catalog, business rules and training rules above. If an example conflicts with a training rule or the catalog, follow the rule/catalog. Never repeat placeholders like [নাম], [নম্বর], [লিংক].",
    ...examples.flatMap((e, i) => [`${i + 1}. Customer: ${e.customer}`, `   Owner: ${e.owner}`]),
  ];
}
