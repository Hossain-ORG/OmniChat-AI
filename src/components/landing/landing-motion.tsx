"use client";

import { useRef, type ReactNode } from "react";
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from "./gsap";
import { toBn } from "./primitives";

/**
 * Page-wide scroll choreography for the landing page. Sections only add data attributes:
 *  - `data-split`    heading whose `[data-split-word]` children rise into view word by word
 *  - `data-reveal`   fades + lifts in when it enters the viewport (batched, so grids stagger)
 *  - `data-counter`  counts up to its value (`data-counter="1910"`, optional `data-bn`, `data-group`, `data-prefix`, `data-suffix`)
 *  - `data-parallax` drifts vertically while scrolling (`data-parallax="-60"` = px over the viewport)
 * Everything is skipped for visitors who prefer reduced motion – content is simply visible.
 */
export function LandingMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const scope = root.current;
        if (!scope) return;

        // Headings: word-by-word rise
        gsap.utils.toArray<HTMLElement>("[data-split]", scope).forEach((heading) => {
          const words = heading.querySelectorAll("[data-split-word]");
          gsap.fromTo(
            words,
            { yPercent: 115, rotate: 3 },
            {
              yPercent: 0,
              rotate: 0,
              duration: 1,
              ease: "expo.out",
              stagger: 0.045,
              scrollTrigger: { trigger: heading, start: "top 88%", once: true },
            },
          );
        });

        // Generic reveals, batched so siblings entering together stagger nicely
        const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]", scope);
        gsap.set(reveals, { autoAlpha: 0, y: 28 });
        ScrollTrigger.batch(reveals, {
          start: "top 90%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.08, overwrite: true }),
        });

        // Count-ups
        gsap.utils.toArray<HTMLElement>("[data-counter]", scope).forEach((el) => {
          const target = Number(el.dataset.counter ?? "0");
          const bn = el.dataset.bn !== undefined;
          const group = el.dataset.group !== undefined;
          const prefix = el.dataset.prefix ?? "";
          const suffix = el.dataset.suffix ?? "";
          const state = { v: 0 };
          const render = () => {
            const n = Math.round(state.v);
            const text = group ? n.toLocaleString("en-US") : String(n);
            el.textContent = `${prefix}${bn ? toBn(text) : text}${suffix}`;
          };
          render();
          gsap.to(state, {
            v: target,
            duration: 1.8,
            ease: "power2.out",
            onUpdate: render,
            scrollTrigger: { trigger: el, start: "top 92%", once: true },
          });
        });

        // Progress lines drawn by scroll position
        gsap.utils.toArray<HTMLElement>("[data-scrub-x]", scope).forEach((el) => {
          gsap.fromTo(
            el,
            { scaleX: 0 },
            { scaleX: 1, ease: "none", scrollTrigger: { trigger: el.parentElement ?? el, start: "top 80%", end: "bottom 45%", scrub: 0.6 } },
          );
        });

        // Parallax drift
        gsap.utils.toArray<HTMLElement>("[data-parallax]", scope).forEach((el) => {
          const distance = Number(el.dataset.parallax ?? "-60");
          gsap.fromTo(
            el,
            { y: -distance / 2 },
            { y: distance / 2, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } },
          );
        });
      });

      // Web fonts change line heights → re-measure trigger positions once they are in.
      let cancelled = false;
      void document.fonts?.ready.then(() => {
        if (!cancelled) ScrollTrigger.refresh();
      });
      return () => {
        cancelled = true;
        mm.revert();
      };
    },
    { scope: root },
  );

  return <div ref={root}>{children}</div>;
}
