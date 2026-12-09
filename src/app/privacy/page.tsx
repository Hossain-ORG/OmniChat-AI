import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy for OmniChat AI (ChatFlow AI) — omnichannel Messenger, Instagram, and web chat automation.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#050608] px-4 py-12 text-slate-200 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-10">
        <div className="space-y-2 border-b border-white/10 pb-6">
          <Link href="/" className="text-sm font-medium text-indigo-400 hover:underline">
            ← Back to OmniChat AI
          </Link>
          <h1 className="text-3xl font-bold tracking-tight text-white">Privacy Policy</h1>
          <p className="text-sm text-slate-400">Last updated: December 9, 2026</p>
        </div>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">1. Overview</h2>
          <p>
            OmniChat AI (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the Service&rdquo;) helps e-commerce merchants
            automate customer support and order booking across Facebook Messenger, Instagram Direct Messages, post
            comments, and website chat widgets.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">2. Information We Collect</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Merchant Account Data:</strong> Name, email address, and profile image when you sign up or sign
              in with Google.
            </li>
            <li>
              <strong>Connected Meta Pages &amp; Instagram Accounts:</strong> Page ID, Page name, Instagram Business
              Account ID/username, and Page access tokens granted by you via Facebook Login.
            </li>
            <li>
              <strong>Customer Messages &amp; Comments:</strong> Messages, post comments, sender names, and platform user
              IDs (PSID/IGSID) received via Meta Webhooks so our AI or your team can reply.
            </li>
            <li>
              <strong>Order Details:</strong> Customer name, phone number, delivery address, and ordered items when an
              order is placed through chat.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">3. How We Use Information</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>To generate automated AI replies and manage conversations in your merchant inbox.</li>
            <li>To record and manage customer orders for your store.</li>
            <li>To authenticate your workspace and keep your account secure.</li>
          </ul>
          <p>We do not sell, rent, or trade merchant or customer data to third parties.</p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">4. Data Retention &amp; Deletion</h2>
          <p>
            Merchants can disconnect any Facebook Page or Instagram account at any time from{" "}
            <strong>Dashboard → Channels</strong>, which immediately removes the stored access token and associated
            channel conversations. To request full account or data deletion, contact us at{" "}
            <a href="mailto:support@omnichat.ai" className="text-indigo-400 hover:underline">
              support@omnichat.ai
            </a>
            .
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">5. Contact</h2>
          <p>
            If you have questions about this Privacy Policy, please reach out to{" "}
            <a href="mailto:support@omnichat.ai" className="text-indigo-400 hover:underline">
              support@omnichat.ai
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
