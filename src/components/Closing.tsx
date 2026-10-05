"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { store } from "@/lib/store";
import { RollText } from "./Nav";
import Words from "./Words";

/** The final chapter: the helix returns, laid horizontal behind the call to action. */
export default function Closing() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const sticky = root.current?.querySelector("[data-sticky]");
    let on = false;
    const tick = () => {
      const c = store.chapters.cta;
      const v = c.enter > 0.6 && c.exit < 0.5;
      if (v !== on) {
        on = v;
        sticky?.classList.toggle("is-in", v);
      }
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  return (
    <section ref={root} id="contact" data-chapter="cta" className="relative h-[170vh]">
      <div data-sticky className="sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden px-6 text-center">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(46%_38%_at_50%_58%,rgb(3_6_10/0.9),rgb(3_6_10/0.35)_70%,transparent)]" />
        <div className="relative">
          <div className="fade-up eyebrow mb-7 flex items-center justify-center gap-3">
            <span className="text-teal">(09)</span> Begin
          </div>
          <h2 className="display reveal text-[clamp(3rem,9.5vw,10.5rem)]">
            <span className="block">
              <Words text="The future of care" />
            </span>
            <span className="block">
              <Words text="is" start={4} />
              <span className="w">
                <span style={{ ["--i" as string]: 5 }}>
                  <em className="text-gradient pr-[0.08em]">visible.</em>
                </span>
              </span>
            </span>
          </h2>
          <p className="fade-up mx-auto mt-8 max-w-lg text-[15px] leading-relaxed text-ink-2 md:text-base" style={{ ["--d" as string]: "300ms" }}>
            See how Helixa fits your clinical workflows. A 30-minute walkthrough with our clinical science team, tailored
            to your specialty.
          </p>
          <div className="fade-up mt-10 flex flex-wrap justify-center gap-3" style={{ ["--d" as string]: "450ms" }}>
            <a
              href="mailto:hello@helixa.example?subject=Helixa%20demo"
              className="group flex items-center gap-3 rounded-full bg-teal py-3.5 pl-7 pr-3.5 text-sm font-medium text-[#02110e] transition-colors duration-500 hover:bg-ink"
            >
              <RollText>Book a demo</RollText>
              <span className="grid size-8 place-items-center rounded-full bg-[#02110e] text-teal">
                <svg viewBox="0 0 12 12" className="size-3" fill="none">
                  <path d="M2 10 10 2M4 2h6v6" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </span>
            </a>
            <a href="#platform" className="group rounded-full border border-line px-7 py-3.5 text-sm text-ink transition-colors duration-500 hover:border-ink/50">
              <RollText>Read the research</RollText>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
