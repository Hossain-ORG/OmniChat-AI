/**
 * Realistic demo data for OmniChat AI.
 *  - 1 Super Admin (platform-level, no workspace)
 *  - 4 merchant workspaces with products, Messenger/Instagram/Web channels, Bangla/Banglish/English
 *    conversations, AI-booked orders, human takeovers and a consistent credit ledger.
 * Idempotent: re-running removes and recreates only the demo users/workspaces below.
 * Deterministic: a seeded PRNG keeps names, phones and dates stable between runs.
 */
import { PrismaClient, type ChannelType, type DeliveryArea, type Language, type MessageRole, type OrderStatus, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const SUPER_ADMIN = {
  name: "Platform Admin",
  email: process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || "admin@omnichat.ai",
  password: process.env.SUPER_ADMIN_PASSWORD?.trim() || "OmniAdmin@2026",
};
const MERCHANT_PASSWORD = "password123";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// ---------------------------------------------------------------------------
// Deterministic helpers
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261208);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const bn = (value: number | string) => String(value).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const taka = (n: number) => `৳${new Intl.NumberFormat("en-IN").format(n)}`;
const takaBn = (n: number) => `৳${bn(new Intl.NumberFormat("en-IN").format(n))}`;
const phone = () => `01${pick(["3", "5", "6", "7", "8", "9"])}${String(int(10_000_000, 99_999_999))}`;

const NAMES = [
  "Sadia Islam", "Tanvir Ahmed", "Farhana Akter", "Mehedi Hasan", "Nusrat Jahan", "Arif Hossain", "Sumaiya Rahman", "Imran Khan",
  "Tasnim Chowdhury", "Rafiq Uddin", "Jannatul Ferdous", "Shakil Ahmed", "Maliha Tabassum", "Rezaul Karim", "Anika Tahsin", "Fahim Faysal",
  "Sharmin Sultana", "Rakibul Islam", "Afsana Mimi", "Sabbir Hossain", "Lamia Haque", "Nayeem Hasan", "Ruma Begum", "Jubayer Alam",
];
const DHAKA = [
  "House 12, Road 5, Dhanmondi, Dhaka",
  "Flat 4B, Shewrapara, Mirpur, Dhaka",
  "House 31, Road 18, Sector 7, Uttara, Dhaka",
  "Block C, Road 9, Bashundhara R/A, Dhaka",
  "Tajmahal Road, Mohammadpur, Dhaka",
  "Banasree Block E, Road 3, Rampura, Dhaka",
  "Mirpur 10, Senpara Parbata, Dhaka",
];
const OUTSIDE = [
  "Agrabad C/A, Chattogram",
  "Zindabazar, Sylhet Sadar, Sylhet",
  "Shaheb Bazar, Boalia, Rajshahi",
  "Sonadanga R/A, Khulna",
  "Kandirpar, Cumilla Sadar, Cumilla",
  "Notun Bazar, Barishal Sadar, Barishal",
  "Station Road, Rangpur Sadar, Rangpur",
];

// ---------------------------------------------------------------------------
// Workspace specifications
// ---------------------------------------------------------------------------

interface ProductSpec {
  key: string;
  title: string;
  price: number;
  stock: number;
  description: string;
  variants?: string;
  imageUrl?: string;
  isActive?: boolean;
}

interface WorkspaceSpec {
  slug: string;
  name: string;
  owner: { name: string; email: string };
  language: Language;
  description: string;
  inside: number;
  outside: number;
  paymentPolicy: string;
  returnPolicy: string;
  aiInstructions: string;
  publicKey: string;
  welcomeCredits: number;
  topUps: Array<{ amount: number; note: string; daysAgo: number }>;
  status?: { suspendedReason: string; daysAgo: number };
  products: ProductSpec[];
  channels: Array<{ type: ChannelType; name: string; externalId: string | null }>;
  generatedOrders: number;
  scripted: ScriptedConversation[];
}

interface ScriptedConversation {
  channel: ChannelType;
  customer: string;
  daysAgo: number;
  unread?: number;
  takeover?: string;
  /** Use {ORDER} / {ORDER_BN} placeholders for the order number in message text. */
  messages: Array<{ role: MessageRole; text: string }>;
  order?: { items: Array<{ key: string; qty: number; variant?: string }>; phone: string; address: string; area: DeliveryArea; status: OrderStatus; note?: string };
}

const img = (id: string) => `https://images.unsplash.com/${id}?w=600&auto=format&fit=crop`;

const WORKSPACES: WorkspaceSpec[] = [
  {
    slug: "rakibs-gadget-hub",
    name: "Rakib's Gadget Hub",
    owner: { name: "Rakib Hasan", email: "rakib@example.com" },
    language: "AUTO",
    description: "Rakib's Gadget Hub sells 100% original mobile accessories and smart gadgets with home delivery all over Bangladesh. Shop: Mirpur-10, Dhaka.",
    inside: 60,
    outside: 120,
    paymentPolicy: "Cash on delivery all over Bangladesh. bKash/Nagad accepted (01700-112233, merchant). Customer can check the product in front of the delivery man before paying.",
    returnPolicy: "7-day replacement for manufacturing defects. Product must be unused and in the original box. No change-of-mind returns.",
    aiInstructions: "Greet with 'Assalamu Alaikum' on the first message. Delivery: 1-2 days inside Dhaka, 2-4 days outside. If someone buys 2+ items, say they can ask the team about a combo discount (never promise one yourself).",
    publicKey: "pk_demo_rakib_gadget_hub",
    welcomeCredits: 100,
    topUps: [{ amount: 500, note: "bKash payment TrxID 9KJ7HD2LQ1 — 500 credit pack", daysAgo: 12 }],
    products: [
      { key: "neckband", title: "Wireless Neckband Pro", price: 1850, stock: 42, description: "Bluetooth 5.3 neckband, 40 hours battery, ENC dual mic, magnetic earbuds, IPX5 sweat resistant.", variants: "Colors: Black, Navy Blue | Warranty: 6 months", imageUrl: img("photo-1590658268037-6bf12165a8df") },
      { key: "earbuds", title: "Wireless Earbuds Pro (ANC)", price: 2490, stock: 35, description: "Active noise cancellation, 30h battery with case, touch control, low-latency game mode.", variants: "Colors: Black, White | Warranty: 6 months", imageUrl: img("photo-1606220588913-b3aacb4d2f46") },
      { key: "watch", title: "Smart Watch Ultra 2", price: 3850, stock: 18, description: "1.96\" AMOLED display, Bluetooth calling, heart-rate & SpO2, 100+ sport modes, 7 days battery.", variants: "Colors: Orange, Black, Titanium | Warranty: 6 months", imageUrl: img("photo-1523275335684-37898b6baf30") },
      { key: "powerbank", title: "20000mAh Power Bank (22.5W)", price: 1990, stock: 50, description: "22.5W fast charging, Type-C in/out + 2 USB ports, digital display, airline safe.", variants: "Color: Black | Warranty: 1 year", imageUrl: img("photo-1609091839311-d5365f9ff1c5") },
      { key: "charger", title: "65W GaN Fast Charger", price: 1650, stock: 4, description: "3-port GaN charger (2× Type-C, 1× USB-A). Charges laptop and phone together. 1m Type-C cable included.", variants: "Plug: BD 3-pin | Warranty: 1 year", imageUrl: img("photo-1583863788434-e58a36330cf0") },
      { key: "speaker", title: "Mini Bluetooth Speaker", price: 1250, stock: 0, description: "5W speaker with deep bass, 8h playtime, TF card and FM radio.", variants: "Colors: Blue, Red", imageUrl: img("photo-1608043152269-423dbba4e7e1") },
      { key: "tripod", title: "Phone Tripod with 10\" Ring Light", price: 950, stock: 25, description: "Adjustable up to 160cm, 3 light modes, Bluetooth remote shutter. Perfect for live selling.", imageUrl: img("photo-1598300042247-d088f8ab3a91") },
      { key: "cable", title: "Braided Type-C Cable (1.5m)", price: 350, stock: 120, description: "60W fast charging nylon braided cable, 10,000+ bend tested.", isActive: false },
    ],
    channels: [
      { type: "WEB", name: "Website Chat", externalId: null },
      { type: "MESSENGER", name: "Rakib's Gadget Hub (Facebook Page)", externalId: "104582736451928" },
      { type: "INSTAGRAM", name: "@rakibsgadgethub", externalId: "17841405822304914" },
    ],
    generatedOrders: 14,
    scripted: [
      {
        channel: "MESSENGER",
        customer: "Tanvir Ahmed",
        daysAgo: 0,
        unread: 1,
        messages: [
          { role: "CUSTOMER", text: "Neckband ta koto taka? Dhaka te delivery koto din lagbe?" },
          { role: "AI", text: "Assalamu Alaikum! Wireless Neckband Pro এর দাম ৳১,৮৫০। Black আর Navy Blue কালার আছে, ৬ মাস ওয়ারেন্টি। ঢাকার ভিতরে ডেলিভারি চার্জ ৳৬০, ১-২ দিনে পৌঁছে যাবে। অর্ডার করতে নাম, ফোন নম্বর আর ঠিকানা দিন 😊" },
          { role: "CUSTOMER", text: "Tanvir Ahmed, 01812345678, House 7, Road 3, Mirpur 10, Dhaka. Black ta dien" },
          { role: "SYSTEM", text: "Order #{ORDER} booked by AI — total ৳1,910" },
          { role: "AI", text: "ধন্যবাদ তানভীর ভাই! আপনার অর্ডার #{ORDER_BN} কনফার্ম হয়েছে: Wireless Neckband Pro (Black) × ১ = ৳১,৮৫০, ডেলিভারি ৳৬০, মোট ৳১,৯১০। ক্যাশ অন ডেলিভারি। আমাদের টিম শীঘ্রই কল করে কনফার্ম করবে।" },
          { role: "CUSTOMER", text: "Ok thanks bhai 👍" },
        ],
        order: { items: [{ key: "neckband", qty: 1, variant: "Black" }], phone: "01812345678", address: "House 7, Road 3, Mirpur 10, Dhaka", area: "INSIDE_DHAKA", status: "PENDING" },
      },
      {
        channel: "WEB",
        customer: "Sadia Islam",
        daysAgo: 1,
        messages: [
          { role: "CUSTOMER", text: "Earbuds er dam koto? White color ache?" },
          { role: "AI", text: "Assalamu Alaikum! Wireless Earbuds Pro (ANC) er dam ৳2,490. White ar Black duitai stock e ache, 6 mash warranty. Order korte chaile apnar nam, phone number ar full address diben please." },
          { role: "CUSTOMER", text: "1 ta white nibo. Sadia Islam, 01712345678, House 12, Road 5, Dhanmondi, Dhaka" },
          { role: "SYSTEM", text: "Order #{ORDER} booked by AI — total ৳2,550" },
          { role: "AI", text: "Dhonnobad Sadia apu! Apnar order #{ORDER} confirm hoyeche: Wireless Earbuds Pro (White) x1 = ৳2,490, delivery charge ৳60, total ৳2,550. Cash on delivery. Amader team shighroi call kore confirm korbe." },
        ],
        order: { items: [{ key: "earbuds", qty: 1, variant: "White" }], phone: "01712345678", address: "House 12, Road 5, Dhanmondi, Dhaka", area: "INSIDE_DHAKA", status: "CONFIRMED" },
      },
      {
        channel: "INSTAGRAM",
        customer: "Farhana Akter",
        daysAgo: 0,
        unread: 2,
        messages: [
          { role: "CUSTOMER", text: "Hi! Is the Smart Watch Ultra 2 waterproof? Can I take calls on it?" },
          { role: "AI", text: "Hi Farhana! Yes — Smart Watch Ultra 2 supports Bluetooth calling, so you can take and make calls right from your wrist. It's splash and sweat resistant for workouts and rain. It's ৳3,850 with a 6-month warranty, in Orange, Black and Titanium. Would you like to order one?" },
          { role: "CUSTOMER", text: "Do you deliver to Chattogram? How much is delivery?" },
          { role: "AI", text: "Yes, we deliver all over Bangladesh! Delivery to Chattogram is ৳120 and takes 2-4 days. Cash on delivery is available. Just share your name, phone number and full address when you're ready." },
        ],
      },
      {
        channel: "MESSENGER",
        customer: "Mehedi Hasan",
        daysAgo: 2,
        takeover: "Customer reports a defective product and wants a replacement",
        messages: [
          { role: "CUSTOMER", text: "Bhai power bank ta 3 din por theke charge nicche na. Eta ki replace hobe?" },
          { role: "AI", text: "Dukkhito Mehedi bhai, ei osubidhar jonno. Manufacturing defect hole 7 diner moddhe replacement hoy. Ami apnake amader team er sathe connect kore dicchi, tara ekhoni dekhe nibe." },
          { role: "SYSTEM", text: "AI handed over to a human: Customer reports a defective product and wants a replacement" },
          { role: "AGENT", text: "Mehedi bhai, ami Rakib. Apnar order number ta din, kal e courier diye replacement pathiye dibo in sha Allah." },
          { role: "CUSTOMER", text: "Order ta last week e Messenger theke diyechilam, 01911223344 number e. Thank you bhai" },
        ],
      },
    ],
  },
  {
    slug: "nadias-boutique",
    name: "Nadia's Boutique",
    owner: { name: "Nadia Rahman", email: "nadia@example.com" },
    language: "BANGLA",
    description: "Nadia's Boutique — হাতে বাছাই করা জামদানি, সুতি শাড়ি, থ্রি-পিস ও হিজাব। Dhaka-based online boutique since 2019.",
    inside: 70,
    outside: 130,
    paymentPolicy: "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি। ঢাকার বাইরে ডেলিভারি চার্জ bKash এ অগ্রিম দিতে হবে (01811-445566)।",
    returnPolicy: "পণ্য হাতে পেয়ে কালার/সাইজ সমস্যা হলে ৩ দিনের মধ্যে এক্সচেঞ্জ করা যাবে। ব্যবহৃত বা ধোয়া পণ্য ফেরত নেওয়া হয় না।",
    aiInstructions: "Address customers as 'আপু' politely. Mention that colours may vary slightly from photos. For bulk/wholesale (5+ pieces) hand over to a human.",
    publicKey: "pk_demo_nadias_boutique",
    welcomeCredits: 100,
    topUps: [],
    products: [
      { key: "jamdani", title: "Dhakai Jamdani Saree (Half Silk)", price: 6500, stock: 9, description: "হাফ সিল্ক ঢাকাই জামদানি, ৬ হাত বহর, ব্লাউজ পিস সহ। Hand-woven in Rupganj.", variants: "Colors: Maroon, Royal Blue, Off-white", imageUrl: img("photo-1610030469983-98e550d6193c") },
      { key: "cotton", title: "Tangail Cotton Saree", price: 1450, stock: 30, description: "আরামদায়ক টাঙ্গাইল সুতি শাড়ি, প্রতিদিনের ব্যবহারের জন্য পারফেক্ট।", variants: "Colors: Mustard, Teal, Peach", imageUrl: img("photo-1583391733956-3750e0ff4e8b") },
      { key: "threepiece", title: "Embroidered Lawn Three-Piece", price: 2350, stock: 22, description: "Unstitched lawn three-piece with embroidered front, chiffon dupatta. ৩ গজ কামিজ, ২.৫ গজ সালোয়ার।", variants: "Colors: Mint, Lavender, Pink", imageUrl: img("photo-1594938298603-c8148c4dae35") },
      { key: "kurti", title: "Block Print Kurti", price: 990, stock: 40, description: "হ্যান্ড ব্লক প্রিন্ট সুতি কুর্তি।", variants: "Sizes: M, L, XL", imageUrl: img("photo-1617627143750-d86bc21e42bb") },
      { key: "hijab", title: "Premium Jersey Hijab", price: 450, stock: 75, description: "Soft stretchable jersey hijab, non-transparent.", variants: "Colors: Black, Beige, Navy, Dusty Pink" },
    ],
    channels: [
      { type: "WEB", name: "Website Chat", externalId: null },
      { type: "MESSENGER", name: "Nadia's Boutique (Facebook Page)", externalId: "109876543210987" },
      { type: "INSTAGRAM", name: "@nadias.boutique", externalId: "17841409876543210" },
    ],
    generatedOrders: 11,
    scripted: [
      {
        channel: "INSTAGRAM",
        customer: "Nusrat Jahan",
        daysAgo: 0,
        unread: 1,
        messages: [
          { role: "CUSTOMER", text: "আপু জামদানি শাড়িটা কি মেরুন কালারে আছে? দাম কত?" },
          { role: "AI", text: "জ্বি আপু, ঢাকাই জামদানি (হাফ সিল্ক) মেরুন কালারে আছে! দাম ৳৬,৫০০, ব্লাউজ পিস সহ। ছবির সাথে কালার সামান্য ভিন্ন হতে পারে। অর্ডার করতে আপনার নাম, ফোন নম্বর আর ঠিকানা দিন আপু 🌸" },
          { role: "CUSTOMER", text: "নুসরাত জাহান, ০১৯১২৩৪৫৬৭৮, আগ্রাবাদ সি/এ, চট্টগ্রাম" },
          { role: "SYSTEM", text: "Order #{ORDER} booked by AI — total ৳6,630" },
          { role: "AI", text: "ধন্যবাদ আপু! আপনার অর্ডার #{ORDER_BN} কনফার্ম হয়েছে — ঢাকাই জামদানি (মেরুন) × ১ = ৳৬,৫০০, ডেলিভারি চার্জ ৳১৩০, মোট ৳৬,৬৩০। ঢাকার বাইরে তাই ডেলিভারি চার্জ ৳১৩০ bKash এ অগ্রিম পাঠাতে হবে (01811-445566)।" },
        ],
        order: { items: [{ key: "jamdani", qty: 1, variant: "Maroon" }], phone: "01912345678", address: "Agrabad C/A, Chattogram", area: "OUTSIDE_DHAKA", status: "PENDING" },
      },
      {
        channel: "MESSENGER",
        customer: "Jannatul Ferdous",
        daysAgo: 1,
        takeover: "Wholesale enquiry for 20 pieces",
        messages: [
          { role: "CUSTOMER", text: "Apu ami 20 ta three-piece nite chai wholesale e, price koto porbe?" },
          { role: "AI", text: "আপু, পাইকারি অর্ডারের জন্য আমাদের টিম আপনাকে আলাদা রেট জানাবে। আমি এখনই আপনাকে টিমের সাথে কানেক্ট করে দিচ্ছি 🌸" },
          { role: "SYSTEM", text: "AI handed over to a human: Wholesale enquiry for 20 pieces" },
          { role: "AGENT", text: "আসসালামু আলাইকুম আপু, আমি নাদিয়া। ২০ পিসে প্রতি পিস ৳১,৯৫০ পড়বে, ডেলিভারি ফ্রি। কোন কোন কালার লাগবে জানাবেন?" },
        ],
      },
      {
        channel: "WEB",
        customer: "Maliha Tabassum",
        daysAgo: 3,
        messages: [
          { role: "CUSTOMER", text: "Kurti L size ache? 2 ta nibo, ar ekta beige hijab" },
          { role: "AI", text: "জ্বি আপু, Block Print Kurti L সাইজে আছে (৳৯৯০ করে) আর Premium Jersey Hijab বেইজ কালারে আছে (৳৪৫০)। আপনার নাম, ফোন নম্বর আর ঠিকানা দিলে অর্ডার কনফার্ম করে দিচ্ছি।" },
          { role: "CUSTOMER", text: "Maliha Tabassum, 01556677889, Banasree Block E, Road 3, Rampura, Dhaka" },
          { role: "SYSTEM", text: "Order #{ORDER} booked by AI — total ৳2,500" },
          { role: "AI", text: "ধন্যবাদ মালিহা আপু! অর্ডার #{ORDER_BN}: Block Print Kurti (L) × ২ = ৳১,৯৮০, Premium Jersey Hijab (Beige) × ১ = ৳৪৫০, ডেলিভারি ৳৭০, মোট ৳২,৫০০। ক্যাশ অন ডেলিভারি 💐" },
        ],
        order: { items: [{ key: "kurti", qty: 2, variant: "L" }, { key: "hijab", qty: 1, variant: "Beige" }], phone: "01556677889", address: "Banasree Block E, Road 3, Rampura, Dhaka", area: "INSIDE_DHAKA", status: "CONFIRMED" },
      },
    ],
  },
  {
    slug: "tanvirs-organic-bazar",
    name: "Tanvir's Organic Bazar",
    owner: { name: "Tanvir Hossain", email: "tanvir@example.com" },
    language: "BANGLISH",
    description: "Khanti organic khabar — Sundarbaner chaker modhu, ghani bhanga sorishar tel, gawa ghee. Direct from farmers.",
    inside: 80,
    outside: 150,
    paymentPolicy: "Cash on delivery. Product check kore taka diben.",
    returnPolicy: "Quality te somossa hole 48 ghontar moddhe janale full refund.",
    aiInstructions: "Mention that honey may crystallise in winter and that this is a sign of purity.",
    publicKey: "pk_demo_tanvirs_organic",
    welcomeCredits: 30,
    topUps: [],
    products: [
      { key: "honey", title: "Sundarban Chaker Modhu (1kg)", price: 1200, stock: 60, description: "Sundarbaner khalisha fuler chaker modhu. No sugar, no preservative.", variants: "Sizes: 500g, 1kg" },
      { key: "oil", title: "Ghani Bhanga Sorishar Tel (2L)", price: 640, stock: 80, description: "Kather ghanite bhanga khati sorishar tel." },
      { key: "ghee", title: "Pabna Gawa Ghee (500g)", price: 850, stock: 35, description: "Pabnar gorur dudher khati gawa ghee." },
      { key: "dates", title: "Ajwa Dates (500g)", price: 1100, stock: 0, description: "Premium Madinah Ajwa khejur." },
    ],
    channels: [
      { type: "WEB", name: "Website Chat", externalId: null },
      { type: "MESSENGER", name: "Tanvir's Organic Bazar (Facebook Page)", externalId: "112233445566778" },
    ],
    generatedOrders: 7,
    scripted: [
      {
        channel: "MESSENGER",
        customer: "Arif Hossain",
        daysAgo: 1,
        messages: [
          { role: "CUSTOMER", text: "Modhu jome gese keno? Eta ki vejal?" },
          { role: "AI", text: "Arif bhai, shiter somoy khati modhu jome jawa ekdom shabhabik — eta purity r lokkhon! Halka gorom panite boyam ta rakhle abar torol hoye jabe. Amader Sundarban Chaker Modhu 100% khati, kono chini ba preservative nai." },
        ],
      },
    ],
  },
  {
    slug: "shuvo-electronics",
    name: "Shuvo Electronics",
    owner: { name: "Shuvo Das", email: "shuvo@example.com" },
    language: "ENGLISH",
    description: "Budget chargers, cables and phone accessories.",
    inside: 50,
    outside: 100,
    paymentPolicy: "Cash on delivery.",
    returnPolicy: "No returns on sale items.",
    aiInstructions: "",
    publicKey: "pk_demo_shuvo_electronics",
    welcomeCredits: 20,
    topUps: [],
    status: { suspendedReason: "Repeated customer complaints about counterfeit chargers — under review by Trust & Safety", daysAgo: 2 },
    products: [
      { key: "fastcharger", title: "25W Fast Charger", price: 450, stock: 100, description: "25W PD charger with Type-C port." },
      { key: "cable2", title: "Type-C to Lightning Cable", price: 300, stock: 80, description: "1m charging cable." },
    ],
    channels: [
      { type: "WEB", name: "Website Chat", externalId: null },
      { type: "MESSENGER", name: "Shuvo Electronics (Facebook Page)", externalId: "198765432109876" },
    ],
    generatedOrders: 9,
    scripted: [],
  },
];

// ---------------------------------------------------------------------------
// Generated (templated) order conversations in mixed languages
// ---------------------------------------------------------------------------

function generatedConversation(ws: WorkspaceSpec, index: number): ScriptedConversation {
  const active = ws.products.filter((p) => (p.isActive ?? true) && p.stock > 0);
  const product = pick(active);
  const variants = product.variants?.split("|")[0]?.split(":")[1]?.split(",").map((v) => v.trim()).filter(Boolean) ?? [];
  const variant = variants.length ? pick(variants) : undefined;
  const qty = rand() < 0.8 ? 1 : 2;
  const name = pick(NAMES);
  const inside = rand() < 0.6;
  const address = inside ? pick(DHAKA) : pick(OUTSIDE);
  const ph = phone();
  const delivery = inside ? ws.inside : ws.outside;
  const total = product.price * qty + delivery;
  const daysAgo = index < 3 ? int(0, 2) : int(3, 28);
  const status: OrderStatus = daysAgo <= 2 ? (rand() < 0.7 ? "PENDING" : "CONFIRMED") : rand() < 0.82 ? "CONFIRMED" : "CANCELLED";
  const channel = pick(ws.channels.map((c) => c.type));
  const lang = ws.language === "AUTO" ? pick(["banglish", "bangla", "english"] as const) : ws.language === "BANGLA" ? "bangla" : ws.language === "BANGLISH" ? "banglish" : "english";
  const first = name.split(" ")[0];
  const v = variant ? ` (${variant})` : "";

  const scripts = {
    banglish: [
      { role: "CUSTOMER" as const, text: `${product.title} ache? dam koto?` },
      { role: "AI" as const, text: `Ji ache! ${product.title} er dam ${taka(product.price)}.${variant ? ` ${variants.join(", ")} available.` : ""} Order korte nam, phone number ar full address diben please.` },
      { role: "CUSTOMER" as const, text: `${qty} ta${variant ? ` ${variant}` : ""} nibo. ${name}, ${ph}, ${address}` },
      { role: "SYSTEM" as const, text: `Order #{ORDER} booked by AI — total ${taka(total)}` },
      { role: "AI" as const, text: `Dhonnobad ${first}! Order #{ORDER} confirm: ${product.title}${v} x${qty}, delivery ${taka(delivery)}, total ${taka(total)}. Cash on delivery. Team shighroi call korbe.` },
    ],
    bangla: [
      { role: "CUSTOMER" as const, text: `${product.title} এর দাম কত? স্টকে আছে?` },
      { role: "AI" as const, text: `জ্বি, স্টকে আছে! ${product.title} এর দাম ${takaBn(product.price)}। অর্ডার করতে আপনার নাম, ফোন নম্বর আর পূর্ণ ঠিকানা দিন।` },
      { role: "CUSTOMER" as const, text: `${bn(qty)}টা নিব। ${name}, ${bn(ph)}, ${address}` },
      { role: "SYSTEM" as const, text: `Order #{ORDER} booked by AI — total ${taka(total)}` },
      { role: "AI" as const, text: `ধন্যবাদ! আপনার অর্ডার #{ORDER_BN} কনফার্ম হয়েছে — ${product.title}${v} × ${bn(qty)}, ডেলিভারি ${takaBn(delivery)}, মোট ${takaBn(total)}। ক্যাশ অন ডেলিভারি।` },
    ],
    english: [
      { role: "CUSTOMER" as const, text: `Hi, is the ${product.title} available? Price?` },
      { role: "AI" as const, text: `Hi! Yes, ${product.title} is in stock at ${taka(product.price)}. To order, please share your name, phone number and full delivery address.` },
      { role: "CUSTOMER" as const, text: `I'll take ${qty}${variant ? ` in ${variant}` : ""}. ${name}, ${ph}, ${address}` },
      { role: "SYSTEM" as const, text: `Order #{ORDER} booked by AI — total ${taka(total)}` },
      { role: "AI" as const, text: `Thank you ${first}! Order #{ORDER} is confirmed: ${product.title}${v} × ${qty}, delivery ${taka(delivery)}, total ${taka(total)}. Cash on delivery — our team will call you shortly.` },
    ],
  } as const;

  return {
    channel,
    customer: name,
    daysAgo,
    messages: [...scripts[lang]],
    order: { items: [{ key: product.key, qty, variant }], phone: ph, address, area: inside ? "INSIDE_DHAKA" : "OUTSIDE_DHAKA", status },
  };
}

// ---------------------------------------------------------------------------
// Seeding
// ---------------------------------------------------------------------------

async function seedWorkspace(spec: WorkspaceSpec, passwordHash: string, adminId: string) {
  const owner = await prisma.user.create({
    data: { name: spec.owner.name, email: spec.owner.email, passwordHash, lastLoginAt: new Date(Date.now() - int(1, 30) * 60 * MINUTE) },
  });

  const workspace = await prisma.workspace.create({
    data: {
      name: spec.name,
      slug: spec.slug,
      publicKey: spec.publicKey,
      language: spec.language,
      businessDescription: spec.description,
      deliveryChargeInsideDhaka: spec.inside,
      deliveryChargeOutsideDhaka: spec.outside,
      deliveryTimeInsideDhaka: "1-2 days",
      deliveryTimeOutsideDhaka: "2-4 days",
      supportPhone: "01700-112233",
      paymentPolicy: spec.paymentPolicy,
      returnPolicy: spec.returnPolicy,
      aiInstructions: spec.aiInstructions || null,
      freeCredits: spec.welcomeCredits,
      paidCredits: 0,
      createdAt: new Date(Date.now() - 45 * DAY),
      ...(spec.status ? { status: "SUSPENDED" as const, suspendedReason: spec.status.suspendedReason, suspendedAt: new Date(Date.now() - spec.status.daysAgo * DAY) } : {}),
      memberships: { create: { userId: owner.id, role: "OWNER" } },
    },
  });

  const products = new Map<string, { id: string; title: string; price: number }>();
  for (const p of spec.products) {
    const created = await prisma.product.create({
      data: {
        workspaceId: workspace.id,
        title: p.title,
        price: p.price,
        stock: p.stock,
        description: p.description,
        variants: p.variants ?? null,
        imageUrl: p.imageUrl ?? null,
        isActive: p.isActive ?? true,
      },
    });
    products.set(p.key, created);
  }

  const channels = new Map<ChannelType, string>();
  for (const c of spec.channels) {
    const created = await prisma.channel.create({ data: { workspaceId: workspace.id, type: c.type, name: c.name, externalId: c.externalId } });
    channels.set(c.type, created.id);
  }

  const ledger: Prisma.CreditTransactionCreateManyInput[] = [
    { workspaceId: workspace.id, type: "GRANT", bucket: "FREE", amount: spec.welcomeCredits, note: "Welcome free credits", createdAt: new Date(Date.now() - 45 * DAY) },
  ];
  let freeLeft = spec.welcomeCredits;
  let paidLeft = 0;
  for (const t of spec.topUps) {
    paidLeft += t.amount;
    ledger.push({ workspaceId: workspace.id, type: "TOPUP", bucket: "PAID", amount: t.amount, note: t.note, createdAt: new Date(Date.now() - t.daysAgo * DAY) });
  }

  const conversations = [...spec.scripted, ...Array.from({ length: spec.generatedOrders }, (_, i) => generatedConversation(spec, i))];
  // Oldest first so autoincrement order numbers follow chronology.
  conversations.sort((a, b) => b.daysAgo - a.daysAgo);

  const usedExternalIds = new Set<string>();
  let orderCount = 0;
  for (const conv of conversations) {
    const channelId = channels.get(conv.channel) ?? channels.get("WEB");
    if (!channelId) throw new Error(`No channel for ${conv.channel}`);
    let externalUserId = conv.channel === "WEB" ? `v_${Math.floor(rand() * 1e12).toString(36)}` : String(int(2_000_000_000, 9_999_999_999)) + String(int(100000, 999999));
    while (usedExternalIds.has(externalUserId)) externalUserId += "1";
    usedExternalIds.add(externalUserId);

    const start = Date.now() - conv.daysAgo * DAY - int(20, 600) * MINUTE;
    const timeline = conv.messages.map((_, i) => new Date(start + i * int(1, 4) * MINUTE + i * 30_000));
    const lastAt = timeline[timeline.length - 1];

    const conversation = await prisma.conversation.create({
      data: {
        workspaceId: workspace.id,
        channelId,
        externalUserId,
        customerName: conv.customer,
        humanTakeover: Boolean(conv.takeover),
        takeoverReason: conv.takeover ?? null,
        unreadCount: conv.unread ?? 0,
        lastMessageAt: lastAt,
        createdAt: timeline[0],
      },
    });

    let orderNumber: number | null = null;
    if (conv.order) {
      const items = conv.order.items.map((i) => {
        const p = products.get(i.key);
        if (!p) throw new Error(`Unknown product ${i.key}`);
        return { productId: p.id, productTitle: p.title, unitPrice: p.price, quantity: i.qty, variant: i.variant ?? null, lineTotal: p.price * i.qty };
      });
      const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
      const deliveryCharge = conv.order.area === "INSIDE_DHAKA" ? spec.inside : spec.outside;
      const bookedAt = timeline[Math.max(0, conv.messages.findIndex((m) => m.role === "SYSTEM"))];
      const order = await prisma.order.create({
        data: {
          orderNumber: orderCount + 1,
          workspaceId: workspace.id,
          conversationId: conversation.id,
          channelType: conv.channel,
          customerName: conv.customer,
          phone: conv.order.phone,
          address: conv.order.address,
          deliveryArea: conv.order.area,
          subtotal,
          deliveryCharge,
          total: subtotal + deliveryCharge,
          status: conv.order.status,
          note: conv.order.note ?? null,
          createdAt: bookedAt,
          updatedAt: bookedAt,
          items: { create: items },
        },
      });
      orderNumber = order.orderNumber;
      orderCount++;
    }

    const messages: Prisma.MessageCreateManyInput[] = conv.messages.map((m, i) => ({
      workspaceId: workspace.id,
      conversationId: conversation.id,
      role: m.role,
      content: m.text.replaceAll("{ORDER_BN}", bn(orderNumber ?? 0)).replaceAll("{ORDER}", String(orderNumber ?? 0)),
      deliveryStatus: m.role === "AI" || m.role === "AGENT" ? "SENT" : null,
      createdAt: timeline[i],
    }));
    await prisma.message.createMany({ data: messages });

    // Ledger: 1 credit per AI reply, drawn from free credits first, then paid (same rule as production).
    conv.messages.forEach((m, i) => {
      if (m.role !== "AI") return;
      const bucket = freeLeft > 0 ? "FREE" : "PAID";
      if (bucket === "FREE") freeLeft--;
      else paidLeft--;
      ledger.push({ workspaceId: workspace.id, type: "USAGE", bucket, amount: -1, note: "AI reply", createdAt: timeline[i] });
    });
  }

  // Exhaust the suspended workspace's credits through historical usage so the admin view shows 0.
  if (spec.status) {
    while (freeLeft > 0) {
      freeLeft--;
      ledger.push({ workspaceId: workspace.id, type: "USAGE", bucket: "FREE", amount: -1, note: "AI reply", createdAt: new Date(Date.now() - int(3, 20) * DAY) });
    }
  }

  // Admin adjustments (with the Super Admin as actor) for a realistic audit log.
  if (spec.slug === "nadias-boutique") {
    paidLeft += 250;
    ledger.push({ workspaceId: workspace.id, type: "ADMIN_GRANT", bucket: "PAID", amount: 250, note: "Pohela Boishakh campaign promo credits", actorUserId: adminId, createdAt: new Date(Date.now() - 6 * DAY) });
  }
  if (spec.slug === "rakibs-gadget-hub") {
    paidLeft -= 20;
    ledger.push({ workspaceId: workspace.id, type: "ADMIN_DEDUCT", bucket: "PAID", amount: -20, note: "Reversal: duplicate bKash top-up credited twice", actorUserId: adminId, createdAt: new Date(Date.now() - 11 * DAY) });
  }

  if (freeLeft < 0 || paidLeft < 0) throw new Error(`Credit ledger for ${spec.name} went negative — adjust seed data`);
  await prisma.creditTransaction.createMany({ data: ledger });
  await prisma.workspace.update({
    where: { id: workspace.id },
    data: { freeCredits: freeLeft, paidCredits: paidLeft, needsCreditTopUp: freeLeft + paidLeft === 0 },
  });

  return { name: spec.name, email: spec.owner.email, conversations: conversations.length, orders: orderCount, credits: freeLeft + paidLeft, suspended: Boolean(spec.status) };
}

async function main() {
  console.log("🌱 Seeding OmniChat AI demo data…");

  const emails = [SUPER_ADMIN.email, ...WORKSPACES.map((w) => w.owner.email)];
  await prisma.workspace.deleteMany({ where: { slug: { in: WORKSPACES.map((w) => w.slug) } } });
  await prisma.user.deleteMany({ where: { email: { in: emails } } });

  const admin = await prisma.user.create({
    data: { name: SUPER_ADMIN.name, email: SUPER_ADMIN.email, passwordHash: await bcrypt.hash(SUPER_ADMIN.password, 12), platformRole: "SUPER_ADMIN" },
  });

  const merchantHash = await bcrypt.hash(MERCHANT_PASSWORD, 12);
  const results = [];
  for (const spec of WORKSPACES) {
    results.push(await seedWorkspace(spec, merchantHash, admin.id));
    console.log(`   ✓ ${spec.name}`);
  }

  console.log("\n✅ Seed complete\n");
  console.log("   SUPER ADMIN  →  /admin");
  console.log(`     email:    ${SUPER_ADMIN.email}`);
  console.log(`     password: ${SUPER_ADMIN.password}\n`);
  console.log(`   MERCHANTS (password for all: ${MERCHANT_PASSWORD})`);
  for (const r of results) {
    console.log(`     ${r.email.padEnd(22)} ${r.name.padEnd(26)} ${String(r.conversations).padStart(3)} chats  ${String(r.orders).padStart(3)} orders  ${String(r.credits).padStart(4)} credits${r.suspended ? "  [SUSPENDED]" : ""}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
