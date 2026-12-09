import { Check, X } from "lucide-react";
import { SectionHeading } from "./primitives";

const ROWS = [
  ["নির্দিষ্ট বাটনে চাপ না দিলে কিছুই বোঝে না", "সাধারণ কথাবার্তার মতো প্রশ্ন বোঝে, বানান ভুল হলেও"],
  ["Banglish দেখলে বোঝে না", "বাংলা, Banglish, English — তিনটাই বোঝে, তিনটাতেই উত্তর দেয়"],
  ["দাম জিজ্ঞেস করলে “ইনবক্স চেক করুন”", "ক্যাটালগ থেকে আসল দাম, স্টক আর সাইজ বলে"],
  ["অর্ডারের জন্য গ্রাহককে ফর্মে পাঠায়", "চ্যাটেই নাম-ফোন-ঠিকানা নিয়ে, ডেলিভারি চার্জসহ অর্ডার কনফার্ম করে"],
  ["প্রতিবার নতুন করে শুরু, আগের কিছু জানে না", "আগের কথোপকথন আর অর্ডার দেখে উত্তর দেয়"],
  ["অভিযোগ এলেও একই রেডিমেড উত্তর দিতে থাকে", "টিমকে ডাকে, কারণ লিখে রাখে, নিজে থেমে যায়"],
  ["প্রতিটা চ্যানেলের আলাদা অ্যাপ", "Messenger, Instagram আর ওয়েবসাইট — এক ইনবক্সে"],
  ["ব্যবহার না করলেও প্রতি মাসে সাবস্ক্রিপশন", "সাবস্ক্রিপশন নেই — খরচ শুধু পাঠানো উত্তরে"],
];

export function Compare() {
  return (
    <section className="relative py-24 sm:py-32">
      <div className="container">
        <SectionHeading
          eyebrow="The difference"
          title="মেনু-বাটনের বট নয় —"
          accent="অর্ডার নেওয়া সেলস এজেন্ট"
          description="কিওয়ার্ড-নির্ভর বট প্রশ্ন একটু ঘুরলেই আটকে যায়। OmniChat প্রশ্ন বোঝে, ক্যাটালগ দেখে হিসাব করে, তারপর অর্ডারটা শেষ করে।"
        />

        <div data-reveal className="mt-14 overflow-hidden rounded-3xl border border-white/[0.07]">
          <div className="grid grid-cols-2 border-b border-white/[0.07] bg-white/[0.02] text-sm">
            <div className="px-4 py-4 text-slate-400 sm:px-6">কিওয়ার্ড-নির্ভর বট</div>
            <div className="relative border-l border-white/[0.07] bg-gradient-to-r from-brand-500/15 to-fuchsia-500/10 px-4 py-4 sm:px-6">
              <span className="inline-flex items-center gap-2 rounded-lg bg-white px-2.5 py-1 text-[13px] font-bold text-slate-900">OmniChat AI</span>
            </div>
          </div>
          {ROWS.map(([bad, good]) => (
            <div key={good} data-reveal className="grid grid-cols-2 border-b border-white/[0.05] text-[13.5px] last:border-b-0 sm:text-[15px]">
              <div className="flex gap-2.5 px-4 py-3.5 text-slate-500 sm:px-6">
                <X className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-600" />
                {bad}
              </div>
              <div className="flex gap-2.5 border-l border-white/[0.07] bg-brand-500/[0.04] px-4 py-3.5 font-medium text-white sm:px-6">
                <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                {good}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
