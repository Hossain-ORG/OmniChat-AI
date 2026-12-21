/** Turns a browser User-Agent into "Chrome · Windows" for Account → Devices. Good enough, not exhaustive. */
export function describeUserAgent(ua: string | null | undefined): { browser: string; os: string; mobile: boolean } {
  const s = ua ?? "";
  const browser = /FBAN|FBAV|FB_IAB/.test(s)
    ? "Facebook"
    : /Instagram/.test(s)
      ? "Instagram"
      : /Edg(A|iOS)?\//.test(s)
        ? "Edge"
        : /OPR\/|Opera/.test(s)
          ? "Opera"
          : /SamsungBrowser/.test(s)
            ? "Samsung Internet"
            : /Firefox\/|FxiOS/.test(s)
              ? "Firefox"
              : /Chrome\/|CriOS/.test(s)
                ? "Chrome"
                : /Safari\//.test(s)
                  ? "Safari"
                  : "";
  const os = /Android/.test(s)
    ? "Android"
    : /iPhone|iPod/.test(s)
      ? "iPhone"
      : /iPad/.test(s)
        ? "iPad"
        : /Windows/.test(s)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(s)
            ? "Mac"
            : /CrOS/.test(s)
              ? "ChromeOS"
              : /Linux/.test(s)
                ? "Linux"
                : "";
  return { browser, os, mobile: /Mobi|Android|iPhone|iPod/.test(s) };
}
