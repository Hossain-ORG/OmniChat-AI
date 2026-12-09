import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ href = "/", className, dark = false }: { href?: string; className?: string; dark?: boolean }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-glow transition-transform group-hover:scale-105">
        <MessagesSquare className="h-4 w-4" />
      </span>
      <span className={cn("text-[15px] font-semibold tracking-tight", dark ? "text-white" : "text-white")}>
        OmniChat<span className="text-brand-500"> AI</span>
      </span>
    </Link>
  );
}
