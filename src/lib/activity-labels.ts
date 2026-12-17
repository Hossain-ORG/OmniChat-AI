/**
 * Activity log actions and their labels. Pure (safe in client code). The stored `summary` holds only
 * details (codes, names, statuses), so the label can be shown in either language.
 */
export const ACTIVITY_LABELS = {
  "order.create": { bn: "ম্যানুয়াল অর্ডার তৈরি", en: "Created a manual order" },
  "order.edit": { bn: "অর্ডার এডিট", en: "Edited an order" },
  "order.status": { bn: "অর্ডারের স্ট্যাটাস বদল", en: "Changed order status" },
  "booking.create": { bn: "ম্যানুয়াল বুকিং তৈরি", en: "Created a manual booking" },
  "booking.edit": { bn: "বুকিং এডিট", en: "Edited a booking" },
  "booking.status": { bn: "বুকিংয়ের স্ট্যাটাস বদল", en: "Changed booking status" },
  "product.create": { bn: "প্রোডাক্ট যোগ", en: "Added a product" },
  "product.update": { bn: "প্রোডাক্ট এডিট", en: "Edited a product" },
  "product.delete": { bn: "প্রোডাক্ট মুছে ফেলা", en: "Deleted a product" },
  "product.import": { bn: "প্রোডাক্ট ইমপোর্ট", en: "Imported products" },
  "service.create": { bn: "সার্ভিস যোগ", en: "Added a service" },
  "service.update": { bn: "সার্ভিস এডিট", en: "Edited a service" },
  "service.delete": { bn: "সার্ভিস মুছে ফেলা", en: "Deleted a service" },
  "settings.update": { bn: "বিজনেস সেটিংস বদল", en: "Changed business settings" },
  "channel.connect": { bn: "চ্যানেল কানেক্ট", en: "Connected a channel" },
  "channel.toggle": { bn: "চ্যানেল চালু/বন্ধ", en: "Turned a channel on/off" },
  "channel.delete": { bn: "চ্যানেল মুছে ফেলা", en: "Removed a channel" },
  "channel.key": { bn: "উইজেট কী বদল", en: "Regenerated the widget key" },
  "apikey.create": { bn: "API কী তৈরি", en: "Created an API key" },
  "apikey.revoke": { bn: "API কী বাতিল", en: "Revoked an API key" },
  "inbox.assign": { bn: "চ্যাট অ্যাসাইন", en: "Assigned a chat" },
  "inbox.takeover": { bn: "হিউম্যান মোড চালু/বন্ধ", en: "Turned human mode on/off" },
  "comment.reply": { bn: "কমেন্টে রিপ্লাই", en: "Replied to a comment" },
  "comment.hide": { bn: "কমেন্ট হাইড/আনহাইড", en: "Hid/unhid a comment" },
  "billing.topup": { bn: "টপ-আপ রিকোয়েস্ট", en: "Requested a top-up" },
  "billing.paid": { bn: "ক্রেডিট কেনা", en: "Bought credits" },
  "billing.cancel": { bn: "টপ-আপ রিকোয়েস্ট বাতিল", en: "Cancelled a top-up request" },
  "team.invite": { bn: "মডারেটর ইনভাইট", en: "Invited a moderator" },
  "team.update": { bn: "মডারেটরের অনুমতি বদল", en: "Changed a moderator's access" },
  "team.remove": { bn: "মডারেটর সরানো", en: "Removed a moderator" },
  "team.revoke": { bn: "ইনভাইট বাতিল", en: "Revoked an invite" },
  "team.join": { bn: "টিমে যোগ দিয়েছেন", en: "Joined the team" },
  "team.leave": { bn: "টিম ছেড়েছেন", en: "Left the team" },
  "team.transfer": { bn: "মালিকানা হস্তান্তর", en: "Transferred ownership" },
  "workspace.create": { bn: "ব্যবসা খোলা হয়েছে", en: "Opened the business" },
  "account.delete": { bn: "অ্যাকাউন্ট ডিলিটের অনুরোধ", en: "Asked to delete the account" },
  "account.restore": { bn: "অ্যাকাউন্ট ফিরিয়ে আনা হয়েছে", en: "Restored the account" },
  "credits.page_claimed": { bn: "পেজটি আগে ফ্রি ক্রেডিট পেয়েছে", en: "Page already used its free credits" },
} as const;

export type ActivityAction = keyof typeof ACTIVITY_LABELS;

export function activityLabel(action: string, lang: "bn" | "en"): string {
  const l = (ACTIVITY_LABELS as Record<string, { bn: string; en: string }>)[action];
  return l ? l[lang] : action;
}
