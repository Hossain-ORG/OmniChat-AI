import { WIDGET_SCRIPT } from "@/lib/widget-script";

export const dynamic = "force-static";

/** Embeddable chat widget: <script src="https://YOUR_APP/widget.js" data-key="pk_..." async></script> */
export function GET() {
  return new Response(WIDGET_SCRIPT, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
