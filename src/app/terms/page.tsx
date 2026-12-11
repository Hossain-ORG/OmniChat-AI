import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for OmniChat AI — omnichannel Messenger, Instagram, and web chat automation.",
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[#050608] px-4 py-12 text-slate-200 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-10">
        <div className="space-y-2 border-b border-white/10 pb-6">
          <Link href="/" className="text-sm font-medium text-indigo-400 hover:underline">
            ← Back to OmniChat AI
          </Link>
          <h1 className="text-3xl font-bold tracking-tight text-white">Terms of Service</h1>
          <p className="text-sm text-slate-400">Last updated: December 11, 2026</p>
        </div>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">1. Acceptance of Terms</h2>
          <p>
            By creating an account or connecting a Facebook Page, Instagram Business Account, or website chat widget to
            OmniChat AI (&ldquo;the Service&rdquo;), you agree to these Terms of Service and our{" "}
            <Link href="/privacy" className="text-indigo-400 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">2. Merchant Responsibilities</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>You are responsible for the accuracy of your product/service catalog, pricing, and delivery/booking policies.</li>
            <li>
              You must comply with Meta&apos;s Platform Terms, Messenger Policy, and Instagram Terms when messaging
              customers or replying to comments.
            </li>
            <li>You must not use the Service for spam, fraud, harassment, or unlawful activities.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">3. AI Credits &amp; Payments</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Automated AI replies consume credits based on message type (text, image processing, and voice messages).</li>
            <li>Purchased credit top-ups are verified and credited to your workspace upon payment confirmation.</li>
            <li>Unused credits remain in your workspace unless the account is terminated for policy violations.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">4. Disconnecting &amp; Data Deletion</h2>
          <p>
            You may disconnect your Facebook Page or Instagram account at any time from your dashboard Channels page or
            via your Facebook/Instagram Business Integrations settings. You may also request full data deletion in
            accordance with our{" "}
            <Link href="/privacy" className="text-indigo-400 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300">
          <h2 className="text-lg font-semibold text-white">5. Service Availability &amp; Liability</h2>
          <p>
            We strive to keep OmniChat AI available 24/7, but uninterrupted operation depends on third-party APIs
            including Meta Graph API and AI providers. To the maximum extent permitted by law, OmniChat AI is provided
            &ldquo;as is&rdquo; without warranties of any kind.
          </p>
        </section>
      </div>
    </div>
  );
}
