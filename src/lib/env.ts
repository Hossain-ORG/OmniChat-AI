export type AiProvider = "openai" | "gemini";

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

function required(name: string): string {
  const value = optional(name);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** Lazily-read, validated environment configuration. */
export const env = {
  get authSecret(): string {
    const secret = required("AUTH_SECRET");
    if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters long");
    return secret;
  },
  get appUrl(): string {
    return (optional("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
  },
  /** Resend API key (https://resend.com). Without it, emails are only logged to the server console. */
  get resendApiKey(): string | undefined {
    return optional("RESEND_API_KEY");
  },
  /** From address, e.g. "Aialap <no-reply@mail.yourdomain.com>". Must be on a domain verified in Resend. */
  get emailFrom(): string {
    return optional("EMAIL_FROM") ?? "Aialap <onboarding@resend.dev>";
  },
  /** Where replies to system emails go (your support inbox). */
  get emailReplyTo(): string | undefined {
    return optional("EMAIL_REPLY_TO");
  },
  get aiProvider(): AiProvider {
    const provider = (optional("AI_PROVIDER") ?? "openai").toLowerCase();
    if (provider !== "openai" && provider !== "gemini") {
      throw new Error(`AI_PROVIDER must be "openai" or "gemini", got "${provider}"`);
    }
    return provider;
  },
  get openaiApiKey(): string | undefined {
    return optional("OPENAI_API_KEY");
  },
  get openaiModel(): string {
    return optional("OPENAI_MODEL") ?? "gpt-4o-mini";
  },
  get geminiApiKey(): string | undefined {
    return optional("GEMINI_API_KEY");
  },
  get geminiModel(): string {
    return optional("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
  },
  get metaVerifyToken(): string | undefined {
    return optional("META_VERIFY_TOKEN");
  },
  get metaAppId(): string | undefined {
    return optional("META_APP_ID");
  },
  /** Bearer secret for /api/cron/* (scheduled jobs). Unset = those routes refuse every call. */
  get cronSecret(): string | undefined {
    return optional("CRON_SECRET");
  },
  get metaAppSecret(): string | undefined {
    return optional("META_APP_SECRET");
  },
  get metaOAuthEnabled(): boolean {
    return Boolean(optional("META_APP_ID") && optional("META_APP_SECRET"));
  },
  get metaRedirectUri(): string {
    return `${this.appUrl}/api/meta/callback`;
  },
  get metaGraphVersion(): string {
    return optional("META_GRAPH_VERSION") ?? "v21.0";
  },
  get metaOAuthScopes(): string {
    return (
      optional("META_OAUTH_SCOPES") ??
      "pages_show_list,pages_messaging,pages_manage_metadata,pages_read_engagement,pages_manage_engagement,business_management,instagram_basic,instagram_manage_messages,instagram_manage_comments"
    );
  },
  get instagramAppId(): string | undefined {
    return optional("INSTAGRAM_APP_ID");
  },
  get instagramAppSecret(): string | undefined {
    return optional("INSTAGRAM_APP_SECRET");
  },
  get instagramLoginConfigId(): string | undefined {
    return optional("INSTAGRAM_LOGIN_CONFIG_ID");
  },
  get instagramOAuthEnabled(): boolean {
    return Boolean((this.instagramAppId && this.instagramAppSecret) || this.metaOAuthEnabled);
  },
  get instagramRedirectUri(): string {
    return `${this.appUrl}/api/instagram/callback`;
  },
  get instagramOAuthScopes(): string {
    return (
      optional("INSTAGRAM_OAUTH_SCOPES") ??
      "instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments"
    );
  },
  get googleClientId(): string | undefined {
    return optional("GOOGLE_CLIENT_ID");
  },
  get googleClientSecret(): string | undefined {
    return optional("GOOGLE_CLIENT_SECRET");
  },
  get googleOAuthEnabled(): boolean {
    return Boolean(optional("GOOGLE_CLIENT_ID") && optional("GOOGLE_CLIENT_SECRET"));
  },
  /** Must be registered in Google Cloud Console → Credentials → Authorized redirect URIs. */
  get googleRedirectUri(): string {
    return `${this.appUrl}/api/auth/google/callback`;
  },
  /**
   * Max prompt tokens one AI reply may use per credit charged (all tool rounds together). Bounds our
   * worst-case cost per credit; raise it only if replies are being cut short (usage.budgetCapped).
   */
  get aiReplyTokenBudget(): number {
    const n = Number(optional("AI_REPLY_TOKEN_BUDGET") ?? "40000");
    return Number.isFinite(n) && n >= 5000 ? Math.floor(n) : 40000;
  },
  get defaultFreeCredits(): number {
    const n = Number(optional("DEFAULT_FREE_CREDITS") ?? "30");
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 30;
  },
  get allowTestCredits(): boolean {
    return optional("ALLOW_TEST_CREDITS") !== "false";
  },
  get cloudinaryCloudName(): string | undefined {
    return optional("CLOUDINARY_CLOUD_NAME");
  },
  get cloudinaryApiKey(): string | undefined {
    return optional("CLOUDINARY_API_KEY");
  },
  get cloudinaryApiSecret(): string | undefined {
    return optional("CLOUDINARY_API_SECRET");
  },
  get cloudinaryEnabled(): boolean {
    return Boolean(optional("CLOUDINARY_CLOUD_NAME") && optional("CLOUDINARY_API_KEY") && optional("CLOUDINARY_API_SECRET"));
  },
  get pusherAppId(): string | undefined {
    return optional("PUSHER_APP_ID");
  },
  get pusherKey(): string | undefined {
    return optional("NEXT_PUBLIC_PUSHER_KEY");
  },
  get pusherSecret(): string | undefined {
    return optional("PUSHER_SECRET");
  },
  get pusherCluster(): string | undefined {
    return optional("NEXT_PUBLIC_PUSHER_CLUSTER");
  },
  get pusherEnabled(): boolean {
    return Boolean(optional("PUSHER_APP_ID") && optional("NEXT_PUBLIC_PUSHER_KEY") && optional("PUSHER_SECRET") && optional("NEXT_PUBLIC_PUSHER_CLUSTER"));
  },
  /** Optional Upstash Redis (REST) for rate limiting across instances; Postgres is used when unset. */
  get upstashRedisUrl(): string | undefined {
    return optional("UPSTASH_REDIS_REST_URL")?.replace(/\/+$/, "");
  },
  get upstashRedisToken(): string | undefined {
    return optional("UPSTASH_REDIS_REST_TOKEN");
  },
  get vapidPublicKey(): string | undefined {
    return optional("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  },
  get vapidPrivateKey(): string | undefined {
    return optional("VAPID_PRIVATE_KEY");
  },
  get vapidSubject(): string {
    return optional("VAPID_SUBJECT") ?? "mailto:support@omnichat.ai";
  },
  /** RFC Pay, our bKash / Nagad / Rocket gateway (src/lib/rfcpay.ts). */
  get rfcpayUrl(): string | undefined {
    return optional("RFCPAY_URL")?.replace(/\/+$/, "");
  },
  get rfcpayApiKey(): string | undefined {
    return optional("RFCPAY_API_KEY");
  },
  get rfcpayWebhookSecret(): string | undefined {
    return optional("RFCPAY_WEBHOOK_SECRET");
  },
  /** All three are needed: without the webhook secret a payment would never be confirmed. */
  get rfcpayEnabled(): boolean {
    return Boolean(this.rfcpayUrl && this.rfcpayApiKey && this.rfcpayWebhookSecret);
  },
  get webPushEnabled(): boolean {
    return Boolean(optional("NEXT_PUBLIC_VAPID_PUBLIC_KEY") && optional("VAPID_PRIVATE_KEY"));
  },
};
