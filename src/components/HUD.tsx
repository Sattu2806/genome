"use client";

import { useEffect, useRef } from "react";
import { chapters, heroScale, type ChapterId } from "@/content/chapters";
import { gsap } from "@/lib/gsap";
import { scrollToY } from "@/lib/lenis";
import { activeChapter, store } from "@/lib/store";

const LABELS: Partial<Record<ChapterId, { index: string; name: string; scale: string }>> = {
  hero: { index: "00", name: "Overview", scale: heroScale },
  ...Object.fromEntries(chapters.map((c) => [c.id, { index: c.index, name: c.eyebrow, scale: c.scale }])),
  cta: { index: "07", name: "Begin", scale: "1.8 m" },
};

/** Fixed instrument chrome: scroll progress, a chapter rail and a live scale readout. */
export default function HUD() {
  const progress = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLOListElement>(null);
  const scale = useRef<HTMLSpanElement>(null);
  const specimen = useRef<HTMLSpanElement>(null);
  const hud = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: ChapterId | null = null;
    const items = rail.current ? [...rail.current.querySelectorAll<HTMLLIElement>("[data-rail]")] : [];

    const tick = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress.current) progress.current.style.transform = `scaleX(${max > 0 ? store.scrollY / max : 0})`;

      items.forEach((li) => {
        const c = store.chapters[li.dataset.rail as ChapterId];
        const fill = li.querySelector<HTMLElement>("[data-fill]");
        if (fill) fill.style.transform = `scaleY(${c.enter >= 1 ? Math.min(1, c.pin + c.exit) : 0})`;
      });

      const id = activeChapter();
      const hide = id === null || (id === "hero" && store.chapters.hero.pin < 0.4);
      hud.current?.classList.toggle("opacity-0", hide);
      if (id === null || id === current) return;
      current = id;
      items.forEach((li) => li.classList.toggle("is-active", li.dataset.rail === id));
      const info = LABELS[id];
      if (!info) return;
      [scale.current, specimen.current].forEach((el, i) => {
        if (!el) return;
        gsap.to(el, {
          yPercent: -100,
          opacity: 0,
          duration: 0.35,
          ease: "power2.in",
          onComplete: () => {
            el.textContent = i === 0 ? info.scale : `${info.index} — ${info.name}`;
            gsap.fromTo(el, { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.6, ease: "smooth" });
          },
        });
      });
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  const jump = (id: ChapterId) => {
    const c = store.chapters[id];
    scrollToY(c.top + (id === "hero" ? 0 : window.innerHeight * 0.02), 2.2);
  };

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-[55] h-px">
        <div ref={progress} className="h-px origin-left bg-teal/80 shadow-[0_0_10px_var(--color-teal)]" style={{ transform: "scaleX(0)" }} />
      </div>

      <div ref={hud} className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-700">
        <ol ref={rail} className="pointer-events-auto absolute right-6 top-1/2 hidden -translate-y-1/2 flex-col gap-1 lg:flex">
          {chapters.map((c) => (
            <li key={c.id} data-rail={c.id} className="group/rail relative flex items-center justify-end gap-3" style={{ ["--accent" as string]: c.accent }}>
              <button onClick={() => jump(c.id)} className="flex items-center gap-3 py-1.5" data-cursor aria-label={`Go to ${c.eyebrow}`}>
                <span className="eyebrow translate-x-2 text-[10px] opacity-0 transition-all duration-500 group-hover/rail:translate-x-0 group-hover/rail:opacity-100">
                  {c.eyebrow}
                </span>
                <span className="font-mono text-[10px] text-ink-3 transition-colors group-[.is-active]/rail:text-[var(--accent)]">{c.index}</span>
                <span className="relative block h-7 w-px overflow-hidden bg-line">
                  <span data-fill className="absolute inset-0 origin-top bg-[var(--accent)]" style={{ transform: "scaleY(0)" }} />
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="absolute bottom-6 left-6 hidden items-end gap-5 md:flex md:left-12 md:bottom-8">
          <div>
            <div className="eyebrow mb-1 text-[10px] text-ink-3">Scale</div>
            <div className="h-7 overflow-hidden">
              <span ref={scale} className="block font-mono text-xl tracking-tight text-ink">
                {heroScale}
              </span>
            </div>
          </div>
          <div className="mb-1 flex h-6 items-end gap-[3px]" aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <i key={i} className="block w-px bg-ink-3" style={{ height: i % 5 === 0 ? 18 : i % 5 === 2 ? 10 : 6, opacity: i % 5 === 0 ? 0.9 : 0.5 }} />
            ))}
          </div>
          <div className="mb-1">
            <div className="eyebrow flex items-center gap-2 text-[10px] text-ink-3">
              <i className="block size-1.5 animate-pulse rounded-full bg-coral shadow-[0_0_10px_var(--color-coral)]" />
              Live specimen
            </div>
            <div className="h-5 overflow-hidden">
              <span ref={specimen} className="eyebrow block text-[11px] text-ink">
                00 — Overview
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
