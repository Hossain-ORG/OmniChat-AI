import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSystemPrompt, cardIdsShownRecently, finalizeReply, unansweredText } from "../src/lib/ai-engine";

type Params = Parameters<typeof finalizeReply>[0];

const product = (id: string, title: string) =>
  ({ id, title, price: 900, stock: 5, variants: "M | L", imageUrl: null, productUrl: null }) as unknown as Params["products"][number];
const products = [product("p1", "Premium Cotton Hoodie"), product("p2", "Smart Watch Ultra"), product("p3", "Leather Wallet")];
const card = (id: string) => ({ id, title: products.find((p) => p.id === id)!.title, priceText: "", stock: 5, imageUrl: null }) as Params["productCards"][number];

type Opts = { chosen?: string[]; shown?: string[]; orders?: string[] };
/** Card ids that would go out with this reply. */
const cardsFor = (userText: string, rawReply: string, opts: Opts = {}) => run(userText, rawReply, opts).productCards.map((c) => c.id);

function run(userText: string, rawReply: string, opts: Opts = {}) {
  return finalizeReply({
    rawReply,
    userText,
    conversation: { customerName: null, channel: { type: "MESSENGER" } },
    workspace: { businessType: "PRODUCT_STORE", language: "BANGLA", name: "Shop", currency: "BDT", customerTone: "FRIENDLY" } as Params["workspace"],
    products,
    services: [],
    createdOrderIds: opts.orders ?? [],
    createdBookingCount: 0,
    handoffRequested: false,
    productCards: (opts.chosen ?? []).map(card),
    imageUrls: [],
    quickReplies: [],
    model: "test",
    recentlyShownCardIds: new Set(opts.shown ?? []),
  });
}
const all = ["p1", "p2", "p3"];

test("cards already shown are not sent again for ordinary questions", () => {
  for (const q of [
    "stock e ki ache?", "ki ki color ache?", "কি কি সাইজ আছে?", "khabar kobe pabo", "dam koto?", "delivery koto din lagbe",
    "আবার বলেন দাম কত", "abar bolen", "card e payment kora jabe?", "price list ta bolen", "eta nibo",
    "আর কালার কি কি আছে? ফ্রেম কি কি আছে", "ফ্রেম কি কি আছে", "ডেলিভারি চার্জ সহ??",
  ]) {
    assert.deepEqual(cardsFor(q, "জি, আছে।", { chosen: all, shown: all }), [], q);
  }
});

test("cards come back when the customer asks to see items", () => {
  for (const q of ["abar dekhao", "product gulo dekhan", "আবার দেখান", "ki ki ache?", "আর কি কি আছে"]) {
    assert.deepEqual(cardsFor(q, "দেখুন", { chosen: ["p2"], shown: all }), ["p2"], q);
  }
});

test("a reply that only mentions a product does not attach its card", () => {
  assert.deepEqual(cardsFor("delivery charge koto?", "Smart Watch Ultra এর ডেলিভারি চার্জ ৬০ টাকা।"), []);
  assert.deepEqual(cardsFor("M size den", "Premium Cotton Hoodie M সাইজ নোট করলাম।"), []);
});

test("the first question about a named item still gets its card", () => {
  assert.deepEqual(cardsFor("smart watch ultra ache?", "জি, Smart Watch Ultra আছে।"), ["p2"]);
  assert.deepEqual(cardsFor("ki ki product ache?", "আমাদের পণ্যগুলো নিচে দেখানো হলো:"), all);
});

test("asking for order details 'below' does not attach the catalog", () => {
  assert.deepEqual(cardsFor("order korbo", "অর্ডার করতে নিচে দেওয়া তথ্যগুলো দিন: নাম, ফোন, ঠিকানা"), []);
});

test("an order confirmation never carries cards", () => {
  assert.deepEqual(cardsFor("01712345678 Mirpur", "অর্ডার নেওয়া হয়েছে।", { chosen: ["p1"], orders: ["o1"] }), []);
});

test("shown cards are remembered for the whole recent history, but not for a day-old chat", () => {
  const msg = (minutesAgo: number, ids?: string[]) => ({
    role: ids ? ("AI" as const) : ("CUSTOMER" as const),
    metadata: ids ? { productCards: ids.map((id) => ({ id })) } : null,
    createdAt: new Date(Date.now() - minutesAgo * 60_000),
  });
  const chat = [...Array.from({ length: 14 }, (_, i) => msg(i)), msg(20, ["p1"])];
  assert.deepEqual([...cardIdsShownRecently(chat)], ["p1"]);
  assert.deepEqual([...cardIdsShownRecently([msg(0), msg(26 * 60, ["p1"])])], []);
});

test("the AI is told which cards the customer already has", () => {
  const base = { workspace: { businessType: "PRODUCT_STORE", language: "BANGLA", name: "Shop", currency: "BDT", customerTone: "FRIENDLY" } as Params["workspace"], products, channelType: "MESSENGER" as const, customerName: null, recentOrders: [] };
  assert.match(buildSystemPrompt({ ...base, shownCardTitles: ["Smart Watch Ultra"] }), /ALREADY sent in this chat.*Smart Watch Ultra/);
  assert.doesNotMatch(buildSystemPrompt(base), /ALREADY sent in this chat/);
});

// From a real Messenger chat (17 Dec 2026): the list WAS the answer, and the clean-up deleted it.
test("cards never delete the answer to a price or delivery question", () => {
  const answer = "আমাদের কাছে দুটি পণ্য আছে:\n- Smart Watch Ultra: ৳900\n- Leather Wallet: ৳900\n- ডেলিভারি চার্জ ঢাকার বাইরে ৳130";
  assert.equal(run("ডেলিভারি চার্জ সহ??", answer, { chosen: ["p2"] }).reply, answer);
  // Browsing: the cards show names and prices, so those lines go, but nothing else does.
  const browse = run("ki ki ache?", `${answer}\nকোনটি নেবেন?`, { chosen: ["p2", "p3"] });
  assert.doesNotMatch(browse.reply, /Smart Watch|Wallet/);
  assert.match(browse.reply, /৳130/);
  assert.equal(browse.followUpText, "কোনটি নেবেন?");
});

test("no leftover 'shown above' line when the reply already answers", () => {
  const { reply } = run("দাম কত", "- Smart Watch Ultra – ৳900\n\nআমাদের পণ্যগুলো নিচে দেখানো হলো:", { chosen: ["p2"], shown: ["p2"] });
  assert.equal(reply, "- Smart Watch Ultra – ৳900");
});

test("random products are offered as buttons only to a bare greeting", () => {
  const hello = "আসসালামু আলাইকুম! কীভাবে আপনাকে সাহায্য করতে পারি?";
  assert.equal(run("সানগ্লাসের দাম কত", hello).quickReplies.length, 0);
  assert.equal(run("hello", hello).quickReplies.length, 3);
});

test("messages sent in a row are read as one question", () => {
  const at = (s: number) => new Date(Date.now() - s * 1000);
  const m = (role: "CUSTOMER" | "AI" | "SYSTEM", content: string, s: number) => ({ role, content, createdAt: at(s) });
  assert.equal(unansweredText([m("CUSTOMER", "ডেলিভারি চার্জ সহ??", 1), m("SYSTEM", "AI reply failed", 100), m("CUSTOMER", "দাম কত", 120), m("AI", "হ্যালো", 200), m("CUSTOMER", "hi", 210)]), "দাম কত\nডেলিভারি চার্জ সহ??");
});
