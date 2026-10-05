"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "@/lib/gsap";
import { store } from "@/lib/store";

const STEPS = [
  { at: 0, label: "Initialising molecular engine" },
  { at: 22, label: "Sequencing double helix" },
  { at: 44, label: "Sculpting cardiac anatomy" },
  { at: 66, label: "Folding cortical gyri" },
  { at: 88, label: "Compiling shaders" },
];

/**
 * Holds the page while organs are sculpted in the worker and shaders compile.
 * Progress eases toward 90% on its own and only completes on the scene's ready
 * signal, so the reveal never lands on a half-built scene.
 */
export default function Preloader() {
  const root = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const state = { v: 0 };
    let ready = Boolean((window as unknown as { __helixaReady?: boolean }).__helixaReady);
    let finished = false;
    const started = performance.now();

    const render = () => {
      const v = Math.round(state.v);
      if (count.current) count.current.textContent = String(v).padStart(3, "0");
      if (bar.current) bar.current.style.transform = `scaleX(${state.v / 100})`;
      let s = 0;
      STEPS.forEach((st, i) => v >= st.at && (s = i));
      setStep((prev) => (prev === s ? prev : s));
    };

    const crawl = gsap.to(state, { v: 90, duration: 3.2, ease: "power2.out", onUpdate: render });

    const finish = () => {
      if (finished) return;
      finished = true;
      crawl.kill();
      const wait = Math.max(0, 1.6 - (performance.now() - started) / 1000);
      const tl = gsap.timeline({ delay: wait });
      tl.to(state, { v: 100, duration: 0.7, ease: "power3.inOut", onUpdate: render })
        .to("[data-pre-fade]", { opacity: 0, y: -12, duration: 0.5, stagger: 0.04, ease: "power2.in" }, "+=0.15")
        .add(() => {
          store.introAt = performance.now() / 1000;
          document.documentElement.classList.remove("is-loading");
          window.dispatchEvent(new Event("helixa:intro"));
        })
        .to(root.current, { clipPath: "inset(0 0 100% 0)", duration: 1.15, ease: "curtain" }, "<")
        .add(() => setGone(true));
    };

    const onReady = () => {
      ready = true;
      finish();
    };
    if (ready) finish();
    window.addEventListener("helixa:ready", onReady);
    const fallback = window.setTimeout(finish, 20000);
    return () => {
      window.removeEventListener("helixa:ready", onReady);
      window.clearTimeout(fallback);
      crawl.kill();
    };
  }, []);

  if (gone) return null;

  return (
    <div
      ref={root}
      className="fixed inset-0 z-[100] flex flex-col justify-between bg-bg px-6 py-6 md:px-12 md:py-10"
      style={{ clipPath: "inset(0 0 0% 0)" }}
      aria-live="polite"
      aria-label="Loading Helixa"
    >
      <div data-pre-fade className="flex items-center justify-between">
        <span className="eyebrow text-ink">Helixa</span>
        <span className="eyebrow">Medicine, at every scale</span>
      </div>

      <div className="relative">
        <div data-pre-fade className="eyebrow mb-4 flex items-center gap-3">
          <span className="inline-block size-1.5 animate-pulse rounded-full bg-teal shadow-[0_0_12px_var(--color-teal)]" />
          <span key={step} className="animate-[fadeIn_0.5s_ease]">
            {STEPS[step].label}
          </span>
        </div>
        <div data-pre-fade className="flex items-start leading-none">
          <span ref={count} className="display text-[clamp(6rem,24vw,22rem)] font-medium tabular-nums tracking-[-0.06em]">
            000
          </span>
          <span className="mt-[2vw] font-mono text-sm text-ink-2">%</span>
        </div>
      </div>

      <div data-pre-fade>
        <div className="mb-4 flex justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-ink-3">
          <span>Genome · Cell · Immune · Blood · Heart · Brain</span>
          <span className="hidden md:inline">WebGL · SDF · Marching cubes</span>
        </div>
        <div className="h-px w-full bg-line">
          <div ref={bar} className="h-px origin-left bg-teal shadow-[0_0_12px_var(--color-teal)]" style={{ transform: "scaleX(0)" }} />
        </div>
      </div>
    </div>
  );
}
