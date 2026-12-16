import { cn } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";

export function Logo({
  href = "/",
  className,
  full = false,
}: {
  href?: string;
  className?: string;
  dark?: boolean;
  /** Full wordmark logo (icon + "Aialap" + tagline), white text for dark backgrounds. */
  full?: boolean;
}) {
  if (full) {
    return (
      <Link href={href} className={cn("inline-flex items-center", className)}>
        <Image
          src="/main-logo-light.png"
          alt="Aialap — Auto Reply. More Sales."
          width={2196}
          height={608}
          priority
          className="theme-dark-only h-8 w-auto object-contain"
        />
        <Image
          src="/main-logo-on-light.png"
          alt="Aialap — Auto Reply. More Sales."
          width={1335}
          height={359}
          priority
          className="theme-light-only h-8 w-auto object-contain"
        />
      </Link>
    );
  }
  return (
    <Link
      href={href}
      className={cn("group inline-flex items-center gap-2", className)}
    >
      <span className="flex h-8 w-8 items-center justify-center transition-transform group-hover:scale-105">
        <Image
          src="/mini-logo.png"
          alt="Aialap"
          width={32}
          height={32}
          priority
          className="h-8 w-8 object-contain"
        />
      </span>
      <span className="text-[17px] font-bold tracking-tight text-white">
        Aialap
      </span>
    </Link>
  );
}
