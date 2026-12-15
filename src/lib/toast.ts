"use client";

import type { ReactNode } from "react";
import { toast as sonnerToast, type ExternalToast } from "sonner";
import { DEFAULT_LANG, isLang, LANG_COOKIE, type Lang } from "@/lib/i18n";
import { localizeMessage } from "@/lib/ui-messages";

/** The language the page is shown in: the `lang` cookie, or the app default when it is not set. */
export function currentLang(): Lang {
  if (typeof document === "undefined") return DEFAULT_LANG;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([^;]*)`));
  const value = match ? decodeURIComponent(match[1]) : undefined;
  return isLang(value) ? value : DEFAULT_LANG;
}

const fix = <T extends ReactNode | (() => ReactNode)>(value: T): T =>
  (typeof value === "string" ? localizeMessage(value, currentLang()) : value) as T;

const fixData = (data?: ExternalToast): ExternalToast | undefined =>
  data && typeof data.description === "string" ? { ...data, description: fix(data.description) } : data;

type Message = Parameters<typeof sonnerToast>[0];

/**
 * Drop-in replacement for sonner's `toast`: every message is shown in the page's language, even when
 * it came from code that only knows one language (see `localizeMessage`). Import toasts from here.
 */
export const toast: typeof sonnerToast = Object.assign(
  (message: Message, data?: ExternalToast) => sonnerToast(fix(message), fixData(data)),
  sonnerToast,
  {
    success: (message: Message, data?: ExternalToast) => sonnerToast.success(fix(message), fixData(data)),
    error: (message: Message, data?: ExternalToast) => sonnerToast.error(fix(message), fixData(data)),
    info: (message: Message, data?: ExternalToast) => sonnerToast.info(fix(message), fixData(data)),
    warning: (message: Message, data?: ExternalToast) => sonnerToast.warning(fix(message), fixData(data)),
    message: (message: Message, data?: ExternalToast) => sonnerToast.message(fix(message), fixData(data)),
    loading: (message: Message, data?: ExternalToast) => sonnerToast.loading(fix(message), fixData(data)),
  },
);
