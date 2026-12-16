# Server-এ deploy করা (Ubuntu VPS)

DigitalOcean, Azure বা যেকোনো Ubuntu 22.04/24.04 VPS-এ কাজ করবে। কমপক্ষে ১GB RAM লাগবে, ২GB হলে ভালো।

## ১. প্রথমবার: server প্রস্তুত করা

```bash
# server-এ SSH দিয়ে ঢুকে
git clone https://github.com/<your-username>/<repo>.git aialap
cd aialap
sudo bash deploy/setup-server.sh
```

এই script swap, Node.js 24, PM2, Caddy (HTTPS) আর firewall সেট করে দেয়।

## ২. `.env` বানানো

```bash
cp .env.example .env
nano .env
```

যেগুলো অবশ্যই দিতে হবে:
- `DATABASE_URL`: Neon-এর **pooled** URL (host-এ `-pooler` থাকে)
- `DIRECT_URL`: একই URL, কিন্তু `-pooler` ছাড়া
- `NEXT_PUBLIC_APP_URL`: `https://yourdomain.com`
- `AUTH_SECRET`: `openssl rand -base64 48` চালিয়ে যা আসে
- `AI_PROVIDER`, `GEMINI_API_KEY`
- `META_*`, `CLOUDINARY_*`, `VAPID_*` (local `.env` থেকে কপি করুন)
- `ALLOW_TEST_CREDITS="false"`: production-এ এটা অবশ্যই `false` রাখবেন
- `CRON_SECRET`: `openssl rand -hex 32` চালিয়ে যা আসে (নিচের দৈনিক কাজের জন্য)

## ৩. App চালু করা

```bash
bash deploy/deploy.sh
pm2 logs aialap        # log দেখতে, বের হতে Ctrl+C
```

## ৪. Domain আর HTTPS

1. Domain-এর DNS-এ **A record** যোগ করুন: `@` আর `www`, দুইটাই server-এর IP-তে।
2. Caddyfile বসান:
   ```bash
   sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
   sudo nano /etc/caddy/Caddyfile     # yourdomain.com বদলে নিজের domain দিন
   sudo systemctl reload caddy
   ```
3. ১–২ মিনিট পর `https://yourdomain.com` খুলুন। Certificate Caddy নিজেই নিয়ে নেবে।

## ৫. Domain পাওয়ার পর বাইরের setting আপডেট

- **Meta App:** OAuth redirect হবে `https://yourdomain.com/api/meta/callback`, আর Webhook URL হবে `https://yourdomain.com/api/webhooks/meta`।
- **Google OAuth** (ব্যবহার করলে): `https://yourdomain.com/api/auth/google/callback`

## ৩.১ দৈনিক কাজ: ৩০ দিন পুরনো ডিলিট করা অ্যাকাউন্ট মোছা

যারা অ্যাকাউন্ট ডিলিট করেছেন, ৩০ দিন পর তাদের ডেটা স্থায়ীভাবে মোছা হয়। Super admin-এর "ইউজার" পেজ খুললেও এটা চলে, তবে নিয়মিত চালাতে server-এ একবার `crontab -e` দিয়ে এই লাইনটা যোগ করুন (`CRON_SECRET` হবে `.env`-এর মান):

```bash
30 3 * * * curl -fsS -X POST -H "Authorization: Bearer CRON_SECRET" http://127.0.0.1:3000/api/cron/purge-accounts > /dev/null
```

## ৩.২ ঘণ্টায় একবার: রিনিউয়ের রিমাইন্ডার

"হিসাব" পেজে যে খরচের রিনিউয়ের তারিখ দেওয়া আছে, তার ৭ দিন আগে আর ১ দিন আগে অ্যাডমিন বেলে নোটিফিকেশন যায়। অ্যাডমিন প্যানেল খোলা থাকলে এটা নিজেই চলে, তবে প্যানেল বন্ধ থাকলেও সময়মতো পাঠাতে `crontab -e` দিয়ে এই লাইনটাও যোগ করুন:

```bash
5 * * * * curl -fsS -X POST -H "Authorization: Bearer CRON_SECRET" http://127.0.0.1:3000/api/cron/finance-reminders > /dev/null
```

## পরে code আপডেট করা

Local-এ commit করে push করুন, তারপর server-এ:

```bash
cd ~/aialap && bash deploy/deploy.sh
```

নতুন build আলাদা folder-এ তৈরি হয়, তাই build চলার সময়ও site চালু থাকে। শুধু restart-এর সময় কয়েক সেকেন্ড বন্ধ থাকে।

## দরকারি command

| কাজ | Command |
|---|---|
| Log দেখা | `pm2 logs aialap` |
| অবস্থা দেখা | `pm2 status` |
| Restart | `pm2 restart aialap` |
| RAM/CPU দেখা | `pm2 monit` |

> PM2-তে app একটাই process হিসেবে চলে (cluster mode নয়)। কারণ comment queue memory-তে থাকে। এটা বদলাবেন না।
