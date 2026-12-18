# Meta App Review: Aialap

App Review-এ জমা দেওয়ার সব লেখা এক জায়গায়। **ইংরেজি অংশগুলো Meta-র ফর্মে হুবহু কপি-পেস্ট করবেন।** বাংলা অংশ শুধু আপনার জন্য নির্দেশনা।

জমা দেওয়ার আগে লাগবে:
- **Business Verification** পাস হওয়া (Business portfolio)
- App icon আপলোড করা
- App settings → Basic-এ Privacy, Terms আর Data deletion URL বসানো

---

## ১. জমার আগে চেকলিস্ট

- [ ] App settings → Basic: icon, Privacy `https://aialap.com/privacy`, Terms `https://aialap.com/terms`, Data deletion callback `https://aialap.com/api/meta/data-deletion`, Category, App domains `aialap.com`
- [ ] Unified login-এ redirect URL: `https://aialap.com/api/meta/callback`
- [ ] Webhooks (Page আর Instagram): `https://aialap.com/api/webhooks/meta`
- [ ] Production-এর Admin → Settings-এ support email দিন `support@aialap.com`। Privacy পেজ এই ঠিকানাই দেখায়।
- [ ] রিভিউয়ার অ্যাকাউন্টে লগইন করে একবার দেখে নিন, ঠিকমতো ঢোকা যায় কিনা।
- [ ] নিজের একটা টেস্ট Facebook পেজ আর তার সাথে লিংক করা Instagram Business অ্যাকাউন্ট রাখুন। ভিডিওতে এগুলো ব্যবহার করবেন।
- [ ] Facebook আর Instagram-এর ভাষা ইংরেজি করে নিন। ভিডিওর সময় Aialap-এর ভাষাও **English** রাখবেন (নিচে বাঁ দিকের English বাটন)।

---

## ২. App-এর বর্ণনা (যেখানে "Tell us how your app works" জাতীয় প্রশ্ন আসে)

```
Aialap is a customer-support and sales inbox for small online businesses in Bangladesh.
A merchant signs up at https://aialap.com, clicks "Connect Facebook", logs in with Facebook
Login for Business and chooses which of their own Facebook Pages (and the Instagram
professional account linked to each Page) to connect.

After that, messages sent to the Page on Messenger, Instagram Direct messages, and comments
on the Page's Facebook and Instagram posts arrive in Aialap through webhooks. Aialap's AI
writes a reply from the merchant's own product list, prices and FAQ, and sends it back
through the Messenger / Instagram Messaging API, or the merchant replies by hand from the
Aialap inbox. Comments can get a public reply, a private reply in Messenger/Instagram
Direct, or be hidden. The merchant can see each customer's name and profile picture in the
inbox and can take over a conversation from the AI at any time.

Aialap only acts on Pages and Instagram accounts that the merchant has connected
themselves. We never send promotional or unsolicited messages: every message is a
response to a message or comment from the customer, within the standard messaging window.
Merchants can disconnect a Page at any time in Dashboard → Channels, which deletes the
stored access token.
```

---

## ৩. প্রতিটা permission-এর লেখা

প্রতিটা permission-এ **Request advanced access** চাপুন। তারপর নিচের লেখা পেস্ট করুন আর ভিডিও আপলোড করুন। একটা ভিডিওতেই সব দেখানো যায়, প্রতিটা permission-এ সেই একই ভিডিও দেবেন। লেখায় ভিডিওর কোন মিনিটে কী দেখা যাবে, সেটা বলে দিন।

### pages_show_list
```
After the merchant logs in with Facebook Login for Business, Aialap lists the Facebook
Pages the merchant manages so they can choose which Page(s) to connect to their Aialap
inbox. We read only the Page id, name and picture, and the Instagram professional account
linked to the Page. Without this permission the merchant cannot pick a Page.
Screencast: 0:20-0:50 (Connect Facebook → choose Page).
```

### pages_manage_metadata
```
When the merchant connects a Page, Aialap subscribes our app to the Page's webhooks
(messages, messaging_postbacks, message_echoes and feed) so that new Messenger messages and
new comments on the Page's posts are delivered to the merchant's Aialap inbox. When the
merchant disconnects the Page we stop processing its events.
Screencast: 0:50-1:00 (Page connected, status "Connected").
```

### pages_messaging
```
Aialap's core feature: replying to customers who message the merchant's Facebook Page.
When a customer sends a message to the Page, Aialap's AI writes an answer from the
merchant's own product and FAQ information and sends it through the Send API, or the
merchant types a reply in the Aialap inbox. All messages are responses to the customer
(messaging_type RESPONSE) inside the 24-hour window; we do not send promotional or
unsolicited messages. We also send a private reply to a customer who commented on the
Page's post when the merchant enables it.
Screencast: 1:00-2:00 (customer sends message → AI replies → merchant replies by hand).
```

### pages_read_engagement
```
When a customer comments on one of the merchant's Page posts, Aialap reads that post's
text and image so the AI understands which product the comment is asking about and can
answer correctly. The merchant also sees the post next to the comment in the Aialap inbox.
Screencast: 2:00-2:40 (comment on a post → shown with the post in Aialap → Comments).
```

### pages_manage_engagement
```
Aialap replies to comments on the merchant's Facebook Page posts (a public reply under the
comment) and lets the merchant hide spam or abusive comments, from Aialap → Comments. The AI
only replies to comments on the merchant's own Page.
Screencast: 2:00-2:40 (AI replies to the comment publicly; merchant hides a comment).
```

### business_management
```
Many of our merchants manage their Facebook Page through a Business portfolio. Facebook
Login for Business needs business_management so that Pages owned by the merchant's
Business portfolio appear in the Page list during onboarding. We do not create, edit or
manage any business assets, ad accounts or users.
Screencast: 0:20-0:50 (Page list during Connect Facebook).
```
> এটা রিজেক্ট হলে আমাকে বলবেন। এই permission বাদ দিয়ে Page লিস্ট ঠিকমতো আসে কিনা পরীক্ষা করে দেখব।

### instagram_basic
```
When the merchant connects a Facebook Page, Aialap reads the Instagram professional account
linked to that Page (id, username, profile picture) to connect it as an Instagram channel,
and reads the caption and image of the merchant's Instagram post when a customer comments
on it, so the AI knows which product the customer is asking about.
Screencast: 2:40-3:00 (Instagram account appears as connected channel).
```

### instagram_manage_messages
```
Customers send Instagram Direct messages to the merchant's Instagram professional account.
Aialap receives them through webhooks, shows them in the merchant's inbox, and replies with
the AI or with the merchant's own reply, always as a response to the customer's message
within the messaging window. We never send unsolicited messages.
Screencast: 3:00-3:40 (customer DMs the Instagram account → AI replies).
```

### instagram_manage_comments
```
When a customer comments on the merchant's Instagram post, Aialap receives the comment,
replies publicly under it with the AI (or the merchant replies), can send a private reply
to the commenter, and lets the merchant hide abusive comments, all from Aialap → Comments.
Screencast: 3:40-4:20 (comment on Instagram post → reply / hide).
```

### Business Asset User Profile Access (feature)
```
In the Aialap inbox the merchant sees the name and profile picture of the customer who
messaged their Page, so they know who they are talking to and can take orders (name,
delivery address). We read only name and profile_pic for users who messaged the Page, and
show them only to that Page's merchant.
Screencast: 1:00-1:20 (customer name and picture shown in the inbox).
```

### Data handling (যদি জিজ্ঞেস করে)
```
Data is stored in our PostgreSQL database (Neon, Singapore region) and our app runs on
Microsoft Azure. Message text and the merchant's business information are sent to our AI
provider (Google Gemini or OpenAI) only to generate the reply. We do not sell or share
data with anyone else. Merchants can disconnect Pages or delete their account at any time;
data deletion requests from Facebook users are handled at
https://aialap.com/api/meta/data-deletion.
```

---

## ৪. রিভিউয়ারের জন্য নির্দেশনা ("Test instructions" ঘরে)

```
1. Open https://aialap.com/login and log in:
   Email: reviewer@aialap.com
   Password: (see the password field / provided credentials)
   Use the "English" switch at the bottom of the sidebar to see the app in English.
2. Go to Dashboard → Channels and click "Connect Facebook". Log in with your test Facebook
   user and select a test Page (with a linked Instagram professional account).
3. From another Facebook account, send a message to the Page. Within a few seconds the
   message appears in Dashboard → Inbox and the AI replies in Messenger.
4. Comment on one of the Page's posts. The comment appears in Dashboard → Comments with
   the post; the AI replies under the comment. You can also hide the comment there.
5. Repeat steps 3-4 on Instagram: send a Direct message to the linked Instagram account
   and comment on one of its posts.
The demo account has credits for AI replies. Products can be added under
Dashboard → Products, and business details under Dashboard → Settings, so the AI has
something to answer from.
```
> পাসওয়ার্ড এই ফাইলে লেখা নেই, এটা Git-এ যায়। পাসওয়ার্ড আলাদাভাবে দেওয়া হয়েছে। ফর্মে পাসওয়ার্ডের আলাদা ঘর থাকলে সেখানে দেবেন।

---

## ৫. ভিডিওর স্ক্রিপ্ট (প্রায় ৫ মিনিট)

রেকর্ড করবেন স্ক্রিন রেকর্ডার দিয়ে, 1080p-তে, কোনো এডিটিং ছাড়া একটানা। দুটো ব্রাউজার উইন্ডো পাশাপাশি রাখুন: বাঁয়ে Aialap, ডানে কাস্টমারের Facebook/Instagram (অন্য অ্যাকাউন্ট, বা ফোনের স্ক্রিন মিরর)।

| সময় | কী দেখাবেন |
|---|---|
| 0:00-0:20 | `https://aialap.com/login`-এ লগইন। ভাষা English। Dashboard দেখান। |
| 0:20-0:50 | Channels → **Connect Facebook** → Facebook-এর login আর permission স্ক্রিন **পুরোটা ধীরে** দেখান → Page বাছাই। |
| 0:50-1:00 | Page আর Instagram দুটোই "Connected" দেখাচ্ছে। |
| 1:00-1:20 | কাস্টমার অ্যাকাউন্ট থেকে Page-এ Messenger মেসেজ: "Do you have this shirt in size L?" → Aialap Inbox-এ কাস্টমারের নাম আর ছবি সহ মেসেজ আসছে। |
| 1:20-1:40 | AI-এর উত্তর Aialap-এ আর কাস্টমারের Messenger-এ, দুই জায়গায় দেখান। |
| 1:40-2:00 | Merchant নিজে Inbox থেকে একটা উত্তর টাইপ করে পাঠাচ্ছে → কাস্টমারের Messenger-এ পৌঁছাচ্ছে। |
| 2:00-2:40 | কাস্টমার Page-এর একটা পোস্টে কমেন্ট করল → Aialap-এর **Comments** পেজে পোস্ট সহ কমেন্ট → AI পাবলিক উত্তর দিল (Facebook-এ দেখান) → আরেকটা কমেন্ট Comments পেজ থেকে **Hide** করে দেখান। |
| 2:40-3:00 | Instagram অ্যাকাউন্ট connected channel হিসেবে দেখান। |
| 3:00-3:40 | কাস্টমার Instagram-এ DM করল → Aialap-এ এল → AI উত্তর দিল → Instagram-এ দেখান। |
| 3:40-4:20 | Instagram পোস্টে কমেন্ট → AI উত্তর → একটা কমেন্ট Hide। |
| 4:20-4:40 | Channels থেকে Page **Disconnect** করে দেখান (ডেটা নিয়ন্ত্রণ)। |

ভিডিও বানানোর পর উপরের "Screencast:" লাইনের সময়গুলো আসল ভিডিওর সাথে মিলিয়ে নেবেন।

---

## ৬. রিজেক্ট হলে
- Meta কারণ লিখে দেয়। কারণটা আমাকে দেখালে লেখা বা ভিডিও ঠিক করে দেব।
- সাধারণ কারণগুলো হলো: ভিডিওতে permission স্ক্রিন দেখা যায়নি, কোনো permission-এর ব্যবহার ভিডিওতে নেই, রিভিউয়ার লগইন করতে পারেনি, অথবা Business verification বাকি।
