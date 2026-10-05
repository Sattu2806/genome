"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { scrollToSelector } from "@/lib/lenis";
import { smoothstep, store } from "@/lib/store";
import { RollText } from "./Nav";
import Words from "./Words";

const TICKERS = [
  { k: "3.2B", v: "Base pairs decoded" },
  { k: "37T", v: "Cells modelled" },
  { k: "86B", v: "Neurons mapped" },
];

export default function Hero() {
  const root = useRef<HTMLElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onIntro = () => root.current?.querySelectorAll(".reveal, [data-hero-in]").forEach((el) => el.classList.add("is-in"));
    window.addEventListener("helixa:intro", onIntro);
    if (!document.documentElement.classList.contains("is-loading")) onIntro();

    const tick = () => {
      const c = store.chapters.hero;
      const p = smoothstep(0, 1, c.pin);
      if (inner.current) {
        inner.current.style.opacity = String(1 - smoothstep(0.1, 0.85, c.pin));
        inner.current.style.transform = `translate3d(0, ${-p * 90}px, 0) scale(${1 - p * 0.04})`;
        inner.current.style.filter = p > 0.01 ? `blur(${p * 6}px)` : "none";
      }
    };
    gsap.ticker.add(tick);
    return () => {
      window.removeEventListener("helixa:intro", onIntro);
      gsap.ticker.remove(tick);
    };
  }, []);

  return (
    <section ref={root} id="top" data-chapter="hero" className="relative h-[190vh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[70%] bg-gradient-to-r from-bg/70 via-bg/20 to-transparent md:w-[55%]" />
        <div ref={inner} className="relative mx-auto flex h-full max-w-[1600px] flex-col justify-between px-6 pb-8 pt-28 will-change-transform md:px-12 md:pb-10 md:pt-[17vh]">
          <div>
            <div data-hero-in className="fade-up eyebrow flex items-center gap-3" style={{ ["--d" as string]: "200ms" }}>
              <span className="text-teal">(00)</span>
              <span>Precision medicine platform</span>
              <span className="hidden h-px w-12 bg-line sm:block" />
              <span className="hidden sm:inline">Est. 2026</span>
            </div>
            <h1 className="display reveal mt-6 text-[clamp(3.6rem,11.2vw,12.5rem)]">
              <span className="block">
                <Words text="Medicine," />
              </span>
              <span className="block">
                <Words text="at every" start={1} />
              </span>
              <span className="block">
                <span className="w">
                  <span style={{ ["--i" as string]: 3 }}>
                    <em className="text-gradient pr-[0.08em]">scale.</em>
                  </span>
                </span>
              </span>
            </h1>
          </div>

          <div className="grid items-end gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <p data-hero-in className="fade-up max-w-md text-[15px] leading-relaxed text-ink-2 md:text-base" style={{ ["--d" as string]: "500ms" }}>
                Helixa models human biology from a single base pair to a beating heart, so care teams can see disease
                long before it becomes a symptom.
              </p>
              <div data-hero-in className="fade-up mt-7 flex flex-wrap gap-3" style={{ ["--d" as string]: "650ms" }}>
                <button
                  onClick={() => scrollToSelector("#genome", window.innerHeight)}
                  className="group flex items-center gap-3 rounded-full bg-ink py-3 pl-6 pr-3 text-sm font-medium text-bg transition-colors duration-500 hover:bg-teal"
                  data-cursor
                >
                  <RollText>Start the journey</RollText>
                  <span className="grid size-7 place-items-center rounded-full bg-bg text-ink">
                    <svg viewBox="0 0 12 12" className="size-3" fill="none">
                      <path d="M6 1v10M1.5 6.5 6 11l4.5-4.5" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                  </span>
                </button>
                <button
                  onClick={() => scrollToSelector("#platform")}
                  className="group rounded-full border border-line px-6 py-3 text-sm text-ink transition-colors duration-500 hover:border-ink/50"
                  data-cursor
                >
                  <RollText>Explore the platform</RollText>
                </button>
              </div>
            </div>

            <div className="hidden md:col-span-4 md:col-start-9 md:block">
              <div data-hero-in className="fade-up grid grid-cols-3 border-t border-line" style={{ ["--d" as string]: "800ms" }}>
                {TICKERS.map((t) => (
                  <div key={t.k} className="border-l border-line pl-4 pt-4 first:border-l-0 first:pl-0">
                    <div className="font-mono text-2xl tracking-tight text-ink">{t.k}</div>
                    <div className="eyebrow mt-1 text-[10px] leading-snug text-ink-3">{t.v}</div>
                  </div>
                ))}
              </div>
            </div>

            <div data-hero-in className="fade-up absolute bottom-10 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-3 lg:flex" style={{ ["--d" as string]: "1000ms" }}>
              <span className="eyebrow text-[10px]">Scroll to descend</span>
              <span className="relative block h-12 w-px overflow-hidden bg-line">
                <span className="scroll-cue absolute inset-0 bg-teal" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
