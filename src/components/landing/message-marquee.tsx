import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";

type Channel = "messenger" | "instagram" | "web";

const ROW_A: { text: string; channel: Channel }[] = [
  { text: "Neckband ta koto taka?", channel: "messenger" },
  { text: "ঢাকার বাইরে ডেলিভারি চার্জ কত?", channel: "instagram" },
  { text: "XL size ase apu?", channel: "instagram" },
  { text: "Is the Smart Watch S9 in stock?", channel: "web" },
  { text: "Cash on delivery hobe?", channel: "messenger" },
  { text: "অর্ডার করতে চাই, কী লাগবে?", channel: "messenger" },
  { text: "Return policy ta ki?", channel: "web" },
];

const ROW_B: { text: string; channel: Channel }[] = [
  { text: "bKash e advance dite hobe?", channel: "messenger" },
  { text: "লাল রঙেরটা আছে?", channel: "instagram" },
  { text: "Power bank 20000mAh er dam?", channel: "web" },
  { text: "কালকের মধ্যে পাবো?", channel: "messenger" },
  { text: "Do you deliver to Chattogram?", channel: "web" },
  { text: "2 ta nile discount hobe?", channel: "instagram" },
  { text: "Kurti ta M size e ase?", channel: "instagram" },
];

function ChannelDot({ channel }: { channel: Channel }) {
  if (channel === "messenger") return <FacebookIcon className="h-3.5 w-3.5 text-[#1877F2]" />;
  if (channel === "instagram") return <InstagramIcon className="h-3.5 w-3.5 text-pink-400" />;
  return <Globe className="h-3.5 w-3.5 text-brand-300" />;
}

function Row({ items, reverse }: { items: typeof ROW_A; reverse?: boolean }) {
  const doubled = [...items, ...items];
  return (
    <div className="marquee-mask flex overflow-hidden">
      <div
        className={cn("flex shrink-0 gap-3 pr-3 hover:[animation-play-state:paused] motion-reduce:animate-none", reverse ? "animate-marquee-reverse" : "animate-marquee")}
        style={{ ["--marquee-duration" as string]: "55s" }}
      >
        {doubled.map((m, i) => (
          <span
            key={i}
            aria-hidden={i >= items.length}
            className="flex shrink-0 items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-4 py-2 text-sm text-slate-300"
          >
            <ChannelDot channel={m.channel} />
            {m.text}
          </span>
        ))}
      </div>
    </div>
  );
}

export function MessageMarquee() {
  return (
    <section aria-label="গ্রাহকরা যা জিজ্ঞেস করেন" className="relative py-10">
      <p data-reveal className="mb-6 text-center text-sm text-slate-500">
        প্রতিদিন যে প্রশ্নগুলো আসে — সবগুলোর উত্তর এখন AI দেয়
      </p>
      <div className="space-y-3">
        <Row items={ROW_A} />
        <Row items={ROW_B} reverse />
      </div>
    </section>
  );
}
