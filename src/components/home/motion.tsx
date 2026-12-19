"use client";

import { useRef, type ReactNode } from "react";
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from "./gsap";
import type { Lang } from "./ui";

const BN = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const bn = (s: string) => s.replace(/\d/g, (d) => BN[Number(d)]);

/**
 * Scroll choreography for the whole landing page. Sections only add data attributes:
 *  - `data-words`      heading whose `[data-word]` children rise in word by word
 *  - `data-reveal`     fades + lifts in when it enters the viewport (batched → grids stagger)
 *  - `data-count`      counts up to its number (`data-count="100"`, optional `data-prefix` / `data-suffix`)
 *  - `data-drift`      parallax drift while scrolling (px over the viewport)
 *  - `data-line`       horizontal line drawn by scroll position
 */
export function HomeMotion({ children, lang }: { children: ReactNode; lang: Lang }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const scope = root.current!;

        gsap.utils.toArray<HTMLElement>("[data-words]", scope).forEach((h) => {
          gsap.fromTo(
            h.querySelectorAll("[data-word]"),
            { yPercent: 120, rotate: 4 },
            { yPercent: 0, rotate: 0, duration: 1.1, ease: "expo.out", stagger: 0.05, scrollTrigger: { trigger: h, start: "top 88%", once: true } },
          );
        });

        const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]", scope);
        gsap.set(reveals, { autoAlpha: 0, y: 36 });
        ScrollTrigger.batch(reveals, {
          start: "top 90%",
          once: true,
          onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 1, ease: "power3.out", stagger: 0.09, overwrite: true }),
        });

        gsap.utils.toArray<HTMLElement>("[data-count]", scope).forEach((el) => {
          const target = Number(el.dataset.count ?? 0);
          const state = { v: 0 };
          const render = () => (el.textContent = `${el.dataset.prefix ?? ""}${lang === "en" ? Math.round(state.v) : bn(String(Math.round(state.v)))}${el.dataset.suffix ?? ""}`);
          render();
          gsap.to(state, { v: target, duration: 2, ease: "power2.out", onUpdate: render, scrollTrigger: { trigger: el, start: "top 92%", once: true } });
        });

        gsap.utils.toArray<HTMLElement>("[data-drift]", scope).forEach((el) => {
          const d = Number(el.dataset.drift ?? 60);
          gsap.fromTo(el, { y: -d / 2 }, { y: d / 2, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
        });

        gsap.utils.toArray<HTMLElement>("[data-line]", scope).forEach((el) => {
          gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: el, start: "top 85%", end: "top 40%", scrub: 0.6 } });
        });
      });

      let cancelled = false;
      void document.fonts?.ready.then(() => !cancelled && ScrollTrigger.refresh());
      return () => {
        cancelled = true;
        mm.revert();
      };
    },
    // Language switch swaps every heading and counter, so start the choreography again.
    { scope: root, dependencies: [lang], revertOnUpdate: true },
  );

  return <div ref={root}>{children}</div>;
}
