import { cookies } from "next/headers";
import { DEFAULT_LANG, LANG_COOKIE, getDict, isLang, type Lang } from "@/lib/i18n";

export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : DEFAULT_LANG;
}

export async function getI18n() {
  const lang = await getLang();
  return { lang, t: getDict(lang) };
}

/**
 * Browser-tab title in the reader's language. Use in a page as
 * `export const generateMetadata = pageTitle("Orders", "অর্ডার");`
 */
export function pageTitle(en: string, bn: string) {
  return async (): Promise<{ title: string }> => ({ title: (await getLang()) === "bn" ? bn : en });
}
