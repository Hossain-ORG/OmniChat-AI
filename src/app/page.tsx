import type { Metadata } from "next";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { CommentsFeature } from "@/components/home/comments";
import { ChatToOrder, Features, HandoffAndTeach, Stats } from "@/components/home/features";
import { Hero, HomeNav } from "@/components/home/hero";
import { Compare, Faq, FinalCta, HomeFooter, Pricing, Security, Setup } from "@/components/home/info";
import { HomeMotion } from "@/components/home/motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "OmniChat AI: Messenger, Instagram আর কমেন্টে AI সেলস এজেন্ট",
  description:
    "Messenger ও Instagram ইনবক্সে বাংলা, Banglish বা English-এ উত্তর দেয়, পোস্টের কমেন্টে নাম ধরে রিপ্লাই করে, তারপর চ্যাটেই অর্ডার কনফার্ম করে। মাসিক ফি নেই, খরচ শুধু পাঠানো উত্তরে।",
};

export default async function LandingPage() {
  const [user, packages] = await Promise.all([
    getCurrentUser(),
    prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }],
      select: { id: true, name: true, amountBdt: true, credits: true },
    }),
  ]);
  const home = user ? await homePathFor(user) : null;
  const freeCredits = env.defaultFreeCredits;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#050608] font-sans text-slate-200 selection:bg-[#0A7CFF]/40 selection:text-white">
      <HomeNav home={home} />
      <HomeMotion>
        <main>
          <Hero freeCredits={freeCredits} home={home} />
          <Stats freeCredits={freeCredits} />
          <CommentsFeature />
          <ChatToOrder />
          <Features />
          <HandoffAndTeach />
          <Compare />
          <Pricing freeCredits={freeCredits} packages={packages} home={home} />
          <Setup />
          <Security />
          <Faq freeCredits={freeCredits} />
          <FinalCta freeCredits={freeCredits} home={home} />
        </main>
        <HomeFooter />
      </HomeMotion>
    </div>
  );
}
