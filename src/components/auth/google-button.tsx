import { GoogleIcon } from "@/components/shared/brand-icons";
import { Button } from "@/components/ui/button";

/** Full page navigation (not fetch) so the OAuth redirect chain works. */
export function GoogleButton({ enabled, label = "Continue with Google" }: { enabled: boolean; label?: string }) {
  if (!enabled) {
    return (
      <Button type="button" variant="outline" className="h-10 w-full" disabled title="Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable">
        <GoogleIcon /> Google sign-in not configured
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" className="h-10 w-full font-medium">
      <a href="/api/auth/google">
        <GoogleIcon /> {label}
      </a>
    </Button>
  );
}
