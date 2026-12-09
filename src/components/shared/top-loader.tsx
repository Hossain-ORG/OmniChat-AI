"use client";

import NextTopLoader from "nextjs-toploader";
import NProgress from "nprogress";

/** Start the global top progress bar for form submissions, filters, and async actions. */
export function startTopLoader(): void {
  if (typeof window !== "undefined") {
    NProgress.start();
  }
}

/** Finish the global top progress bar. */
export function doneTopLoader(): void {
  if (typeof window !== "undefined") {
    NProgress.done();
  }
}

/** Run an async callback while showing the top loader bar. */
export async function withTopLoader<T>(fn: () => Promise<T>): Promise<T> {
  startTopLoader();
  try {
    return await fn();
  } finally {
    doneTopLoader();
  }
}

export function TopLoader() {
  return (
    <NextTopLoader
      color="#4F46E5"
      initialPosition={0.12}
      crawlSpeed={180}
      height={3}
      crawl
      showSpinner={false}
      easing="ease"
      speed={220}
      shadow="0 0 10px #4F46E5, 0 0 5px #818CF8"
      zIndex={1600}
    />
  );
}
