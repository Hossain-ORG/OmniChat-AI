import type { Metadata } from "next";
import { LegalList, LegalSection, LegalShell } from "@/components/legal/legal-shell";
import { APP_NAME, LEGAL_OPERATOR, getLegalContact } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy for ${APP_NAME}: AI auto-replies and order booking for Messenger, Instagram, comments and web chat.`,
  alternates: { canonical: "/privacy" },
};
export const dynamic = "force-dynamic";

export default async function PrivacyPolicyPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const { email, phone } = await getLegalContact();
  const Mail = () =>
    email ? (
      <a href={`mailto:${email}`} className="font-medium text-primary hover:underline">
        {email}
      </a>
    ) : null;

  const en = (
    <>
      <LegalSection title="1. Overview">
        <p>
          {APP_NAME} (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the Service&rdquo;) helps e-commerce merchants automate customer support and order
          booking across Facebook Messenger, Instagram Direct Messages, post comments, and website chat widgets.
        </p>
      </LegalSection>
      <LegalSection title="2. Information We Collect">
        <LegalList>
          <li>
            <strong>Merchant Account Data:</strong> Name, email address, and profile image when you sign up or sign in with Google.
          </li>
          <li>
            <strong>Connected Meta Pages &amp; Instagram Accounts:</strong> Page ID, Page name, Instagram Business Account ID/username, and Page access
            tokens granted by you via Facebook Login.
          </li>
          <li>
            <strong>Customer Messages &amp; Comments:</strong> Messages, post comments, sender names, profile pictures, and platform user IDs (PSID/IGSID)
            received via Meta Webhooks so our AI or your team can reply.
          </li>
          <li>
            <strong>Order Details:</strong> Customer name, phone number, delivery address, and ordered items when an order is placed through chat.
          </li>
        </LegalList>
      </LegalSection>
      <LegalSection title="3. How We Use Information">
        <LegalList>
          <li>To generate automated AI replies and manage conversations in your merchant inbox.</li>
          <li>To record and manage customer orders for your store.</li>
          <li>To authenticate your workspace and keep your account secure.</li>
        </LegalList>
        <p>We do not sell, rent, or trade merchant or customer data to third parties.</p>
        <p>
          To write a reply, the text of the incoming message or comment and the merchant&apos;s own business information (products, prices, FAQs) are
          sent to our AI provider (Google Gemini or OpenAI), which processes it to generate that reply.
          Files and images are stored with our media host (Cloudinary).
        </p>
      </LegalSection>
      <LegalSection title="4. Data Retention & Deletion">
        <p>
          Merchants can disconnect any Facebook Page or Instagram account at any time from <strong>Dashboard → Channels</strong>, which immediately removes
          the stored access token and associated channel conversations. To request full account or data deletion,{" "}
          {email ? (
            <>
              contact us at <Mail />.
            </>
          ) : (
            <>contact us through the support options in your dashboard.</>
          )}
        </p>
        <p>
          You can also delete your account yourself from <strong>Dashboard → Account</strong>. The AI stops replying and Facebook / Instagram access
          tokens are removed at once. For 7 days you can restore the account by logging in; until day 30 our support team can restore it on request.
          After 30 days your business data (customers, conversations, orders, bookings, products, services and settings) is deleted permanently. We keep
          only credit and payment records, which we need for accounting, and a record that the email address has already received the free welcome
          credits.
        </p>
        <p>
          <strong>If you messaged or commented on a business that uses {APP_NAME}:</strong> you can ask us to delete the messages, comments, name,
          profile picture and order details we hold about you by emailing <Mail /> with your name and the Page or Instagram account you contacted. We
          delete them within 30 days. If you remove {APP_NAME} in Facebook Settings → Apps and Websites, Facebook sends us a deletion request and we
          delete the conversations stored under your account.
        </p>
      </LegalSection>
      <LegalSection title="5. Contact">
        <p>
          If you have questions about this Privacy Policy, please reach out to{" "}
          {email ? <Mail /> : <>us through the support options in your dashboard</>}.
        </p>
        <p>
          {APP_NAME} is an online service operated by <strong>{LEGAL_OPERATOR.name}</strong>, {LEGAL_OPERATOR.address}
          {phone ? <>. Phone: {phone}</> : null}.
        </p>
      </LegalSection>
    </>
  );

  const bn = (
    <>
      <LegalSection title="১. সংক্ষেপে">
        <p>
          {APP_NAME} (&ldquo;আমরা&rdquo; বা &ldquo;সার্ভিস&rdquo;) অনলাইন ব্যবসায়ীদের Facebook Messenger, Instagram মেসেজ, পোস্টের কমেন্ট আর ওয়েবসাইট
          চ্যাটে কাস্টমার সাপোর্ট ও অর্ডার নেওয়ার কাজ অটোমেটিক করতে সাহায্য করে।
        </p>
      </LegalSection>
      <LegalSection title="২. আমরা যে তথ্য সংগ্রহ করি">
        <LegalList>
          <li>
            <strong>মার্চেন্ট অ্যাকাউন্টের তথ্য:</strong> সাইনআপ বা Google দিয়ে লগইন করার সময় আপনার নাম, ইমেইল ঠিকানা আর প্রোফাইল ছবি।
          </li>
          <li>
            <strong>কানেক্ট করা Facebook পেজ ও Instagram অ্যাকাউন্ট:</strong> পেজ আইডি, পেজের নাম, Instagram Business অ্যাকাউন্টের আইডি/ইউজারনেম, আর Facebook
            Login-এর মাধ্যমে আপনার দেওয়া পেজ অ্যাক্সেস টোকেন।
          </li>
          <li>
            <strong>কাস্টমারের মেসেজ ও কমেন্ট:</strong> Meta Webhook-এর মাধ্যমে আসা মেসেজ, পোস্টের কমেন্ট, প্রেরকের নাম, প্রোফাইল ছবি আর প্ল্যাটফর্ম
            ইউজার আইডি (PSID/IGSID), যাতে আমাদের AI বা আপনার টিম উত্তর দিতে পারে।
          </li>
          <li>
            <strong>অর্ডারের তথ্য:</strong> চ্যাটে অর্ডার হলে কাস্টমারের নাম, ফোন নম্বর, ডেলিভারি ঠিকানা আর অর্ডার করা পণ্য।
          </li>
        </LegalList>
      </LegalSection>
      <LegalSection title="৩. তথ্য যেভাবে ব্যবহার করি">
        <LegalList>
          <li>AI দিয়ে অটোমেটিক উত্তর তৈরি করতে আর আপনার ইনবক্সের কথোপকথন সামলাতে।</li>
          <li>আপনার দোকানের কাস্টমার অর্ডার রেকর্ড ও ম্যানেজ করতে।</li>
          <li>আপনার ওয়ার্কস্পেস যাচাই করতে আর অ্যাকাউন্ট নিরাপদ রাখতে।</li>
        </LegalList>
        <p>আমরা মার্চেন্ট বা কাস্টমারের কোনো তথ্য তৃতীয় পক্ষের কাছে বিক্রি, ভাড়া বা বিনিময় করি না।</p>
        <p>
          উত্তর লেখার জন্য আসা মেসেজ বা কমেন্টের লেখা আর মার্চেন্টের নিজের ব্যবসার তথ্য (প্রোডাক্ট, দাম, FAQ) আমাদের AI প্রোভাইডারের (Google Gemini বা
          OpenAI) কাছে পাঠানো হয়, যারা এটা দিয়ে উত্তর তৈরি করে। ফাইল আর ছবি আমাদের মিডিয়া হোস্টে (Cloudinary) রাখা হয়।
        </p>
      </LegalSection>
      <LegalSection title="৪. তথ্য সংরক্ষণ ও মুছে ফেলা">
        <p>
          মার্চেন্টরা যেকোনো সময় <strong>ড্যাশবোর্ড → চ্যানেল</strong> থেকে Facebook পেজ বা Instagram অ্যাকাউন্ট ডিসকানেক্ট করতে পারেন। এতে সংরক্ষিত অ্যাক্সেস
          টোকেন আর সেই চ্যানেলের কথোপকথন সঙ্গে সঙ্গে মুছে যায়। পুরো অ্যাকাউন্ট বা সব তথ্য মুছে ফেলতে চাইলে{" "}
          {email ? (
            <>
              <Mail /> ঠিকানায় যোগাযোগ করুন।
            </>
          ) : (
            <>ড্যাশবোর্ডের সাপোর্ট অপশন থেকে আমাদের সাথে যোগাযোগ করুন।</>
          )}
        </p>
        <p>
          আপনি নিজেও <strong>ড্যাশবোর্ড → অ্যাকাউন্ট</strong> থেকে অ্যাকাউন্ট ডিলিট করতে পারেন। সাথে সাথে AI উত্তর দেওয়া বন্ধ হয় আর Facebook / Instagram-এর
          অ্যাক্সেস টোকেন মুছে যায়। ৭ দিনের মধ্যে লগইন করলে অ্যাকাউন্ট ফিরিয়ে আনা যায়, আর ৩০ দিন পর্যন্ত অনুরোধ করলে আমাদের সাপোর্ট টিম ফিরিয়ে দিতে পারে।
          ৩০ দিন পর আপনার ব্যবসার সব তথ্য (কাস্টমার, কথোপকথন, অর্ডার, বুকিং, প্রোডাক্ট, সার্ভিস ও সেটিংস) স্থায়ীভাবে মুছে ফেলা হয়। শুধু হিসাবের প্রয়োজনে ক্রেডিট ও
          পেমেন্টের রেকর্ড, আর এই ইমেইলে আগে ফ্রি ক্রেডিট দেওয়া হয়েছে কিনা সেই তথ্যটুকু রাখা হয়।
        </p>
        <p>
          <strong>আপনি যদি {APP_NAME} ব্যবহার করে এমন কোনো ব্যবসাকে মেসেজ বা কমেন্ট করে থাকেন:</strong> আপনার নাম আর যে পেজ বা Instagram অ্যাকাউন্টে
          যোগাযোগ করেছিলেন তা লিখে <Mail /> ঠিকানায় ইমেইল করুন। আপনার মেসেজ, কমেন্ট, নাম, প্রোফাইল ছবি আর অর্ডারের তথ্য ৩০ দিনের মধ্যে মুছে ফেলা হবে।
          Facebook Settings → Apps and Websites থেকে {APP_NAME} সরিয়ে দিলে Facebook আমাদের কাছে মুছে ফেলার অনুরোধ পাঠায়, আর আপনার অ্যাকাউন্টের
          কথোপকথন মুছে ফেলা হয়।
        </p>
      </LegalSection>
      <LegalSection title="৫. যোগাযোগ">
        <p>
          এই প্রাইভেসি পলিসি নিয়ে কোনো প্রশ্ন থাকলে{" "}
          {email ? (
            <>
              <Mail /> ঠিকানায় ইমেইল করুন।
            </>
          ) : (
            <>ড্যাশবোর্ডের সাপোর্ট অপশন থেকে আমাদের জানান।</>
          )}
        </p>
        <p>
          {APP_NAME} একটি অনলাইন সার্ভিস, পরিচালনা করেন <strong>{LEGAL_OPERATOR.name}</strong>, {LEGAL_OPERATOR.addressBn}
          {phone ? <>। ফোন: {phone}</> : null}।
        </p>
      </LegalSection>
    </>
  );

  return (
    <LegalShell
      initialLang={lang === "bn" ? "bn" : "en"}
      en={{ title: "Privacy Policy", updated: "Last updated: December 19, 2026", back: `Back to ${APP_NAME}`, body: en }}
      bn={{ title: "প্রাইভেসি পলিসি", updated: "সর্বশেষ আপডেট: ১৯ ডিসেম্বর, ২০২৬", back: `${APP_NAME}-এ ফিরে যান`, body: bn }}
    />
  );
}
