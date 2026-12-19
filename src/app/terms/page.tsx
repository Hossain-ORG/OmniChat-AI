import type { Metadata } from "next";
import Link from "next/link";
import { LegalList, LegalSection, LegalShell } from "@/components/legal/legal-shell";
import { APP_NAME, LEGAL_OPERATOR, getLegalContact } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `Terms of Service for ${APP_NAME}: AI auto-replies and order booking for Messenger, Instagram, comments and web chat.`,
  alternates: { canonical: "/terms" },
};
export const dynamic = "force-dynamic";

export default async function TermsOfServicePage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const { email, phone } = await getLegalContact();
  const privacy = (label: string) => (
    <Link href={`/privacy${lang === "bn" ? "?lang=bn" : ""}`} className="font-medium text-primary hover:underline">
      {label}
    </Link>
  );
  const Mail = () =>
    email ? (
      <a href={`mailto:${email}`} className="font-medium text-primary hover:underline">
        {email}
      </a>
    ) : null;

  const en = (
    <>
      <LegalSection title="1. Acceptance of Terms">
        <p>
          By creating an account or connecting a Facebook Page, Instagram Business Account, or website chat widget to {APP_NAME} (&ldquo;the
          Service&rdquo;), you agree to these Terms of Service and our {privacy("Privacy Policy")}.
        </p>
      </LegalSection>
      <LegalSection title="2. Merchant Responsibilities">
        <LegalList>
          <li>You are responsible for the accuracy of your product/service catalog, pricing, and delivery/booking policies.</li>
          <li>You must comply with Meta&apos;s Platform Terms, Messenger Policy, and Instagram Terms when messaging customers or replying to comments.</li>
          <li>You must not use the Service for spam, fraud, harassment, or unlawful activities.</li>
        </LegalList>
      </LegalSection>
      <LegalSection title="3. AI Credits & Payments">
        <LegalList>
          <li>Automated AI replies consume credits based on message type (text, image processing, and voice messages).</li>
          <li>Purchased credit top-ups are verified and credited to your workspace upon payment confirmation.</li>
          <li>Unused credits remain in your workspace unless the account is terminated for policy violations.</li>
        </LegalList>
      </LegalSection>
      <LegalSection title="4. Disconnecting & Data Deletion">
        <p>
          You may disconnect your Facebook Page or Instagram account at any time from your dashboard Channels page or via your Facebook/Instagram Business
          Integrations settings. You may also request full data deletion in accordance with our {privacy("Privacy Policy")}.
        </p>
      </LegalSection>
      <LegalSection title="5. Service Availability & Liability">
        <p>
          We strive to keep {APP_NAME} available 24/7, but uninterrupted operation depends on third-party APIs including Meta Graph API and AI
          providers. To the maximum extent permitted by law, {APP_NAME} is provided &ldquo;as is&rdquo; without warranties of any kind.
        </p>
      </LegalSection>
      <LegalSection title="6. Contact">
        <p>
          {APP_NAME} is an online service operated by <strong>{LEGAL_OPERATOR.name}</strong>, {LEGAL_OPERATOR.address}
          {phone ? <>. Phone: {phone}</> : null}.
        </p>
        <p>
          Questions about these Terms? Email us at <Mail />.
        </p>
      </LegalSection>
    </>
  );

  const bn = (
    <>
      <LegalSection title="১. শর্তাবলী মেনে নেওয়া">
        <p>
          {APP_NAME}-এ (&ldquo;সার্ভিস&rdquo;) অ্যাকাউন্ট খুললে অথবা Facebook পেজ, Instagram Business অ্যাকাউন্ট বা ওয়েবসাইট চ্যাট উইজেট কানেক্ট করলে আপনি এই
          শর্তাবলী এবং আমাদের {privacy("প্রাইভেসি পলিসি")} মেনে নিচ্ছেন।
        </p>
      </LegalSection>
      <LegalSection title="২. মার্চেন্টের দায়িত্ব">
        <LegalList>
          <li>আপনার পণ্য/সার্ভিসের তালিকা, দাম আর ডেলিভারি/বুকিং নীতির তথ্য সঠিক রাখার দায়িত্ব আপনার।</li>
          <li>কাস্টমারকে মেসেজ পাঠাতে বা কমেন্টের উত্তর দিতে Meta-র Platform Terms, Messenger Policy আর Instagram Terms মেনে চলতে হবে।</li>
          <li>স্প্যাম, প্রতারণা, হয়রানি বা কোনো বেআইনি কাজে সার্ভিসটি ব্যবহার করা যাবে না।</li>
        </LegalList>
      </LegalSection>
      <LegalSection title="৩. AI ক্রেডিট ও পেমেন্ট">
        <LegalList>
          <li>অটোমেটিক AI উত্তরে মেসেজের ধরন (টেক্সট, ছবি প্রসেসিং আর ভয়েস মেসেজ) অনুযায়ী ক্রেডিট খরচ হয়।</li>
          <li>কেনা ক্রেডিট টপ-আপ যাচাইয়ের পর পেমেন্ট কনফার্ম হলে আপনার ওয়ার্কস্পেসে যোগ হয়।</li>
          <li>নীতিমালা ভঙ্গের কারণে অ্যাকাউন্ট বন্ধ না হলে অব্যবহৃত ক্রেডিট আপনার ওয়ার্কস্পেসেই থেকে যায়।</li>
        </LegalList>
      </LegalSection>
      <LegalSection title="৪. ডিসকানেক্ট ও তথ্য মুছে ফেলা">
        <p>
          ড্যাশবোর্ডের চ্যানেল পেজ অথবা Facebook/Instagram-এর Business Integrations সেটিংস থেকে যেকোনো সময় আপনার পেজ বা Instagram অ্যাকাউন্ট ডিসকানেক্ট করতে
          পারবেন। আমাদের {privacy("প্রাইভেসি পলিসি")} অনুযায়ী সব তথ্য মুছে ফেলার অনুরোধও করতে পারবেন।
        </p>
      </LegalSection>
      <LegalSection title="৫. সার্ভিসের প্রাপ্যতা ও দায়">
        <p>
          আমরা {APP_NAME} ২৪/৭ চালু রাখার চেষ্টা করি, তবে নিরবচ্ছিন্ন সেবা Meta Graph API আর AI প্রোভাইডারের মতো তৃতীয় পক্ষের সার্ভিসের ওপর নির্ভর করে। আইনে
          যতটুকু অনুমতি আছে, সেই পর্যন্ত {APP_NAME} &ldquo;যেমন আছে&rdquo; ভিত্তিতে দেওয়া হয়, কোনো ধরনের ওয়ারেন্টি ছাড়া।
        </p>
      </LegalSection>
      <LegalSection title="৬. যোগাযোগ">
        <p>
          {APP_NAME} একটি অনলাইন সার্ভিস, পরিচালনা করেন <strong>{LEGAL_OPERATOR.name}</strong>, {LEGAL_OPERATOR.addressBn}
          {phone ? <>। ফোন: {phone}</> : null}।
        </p>
        <p>
          শর্তাবলী নিয়ে প্রশ্ন থাকলে <Mail /> ঠিকানায় ইমেইল করুন।
        </p>
      </LegalSection>
    </>
  );

  return (
    <LegalShell
      initialLang={lang === "bn" ? "bn" : "en"}
      en={{ title: "Terms of Service", updated: "Last updated: December 19, 2026", back: `Back to ${APP_NAME}`, body: en }}
      bn={{ title: "শর্তাবলী", updated: "সর্বশেষ আপডেট: ১৯ ডিসেম্বর, ২০২৬", back: `${APP_NAME}-এ ফিরে যান`, body: bn }}
    />
  );
}
