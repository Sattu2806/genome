"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";

const METRICS = [
  { value: 340, suffix: "+", label: "Partner care sites" },
  { value: 12, suffix: "M", label: "Variants interpreted" },
  { value: 2.1, decimals: 1, suffix: "B", label: "Simulations run" },
  { value: 48, suffix: "", label: "Peer-reviewed studies" },
];

const NETWORK = [
  "Academic medical centres",
  "Cardiac institutes",
  "Oncology networks",
  "Neuroscience labs",
  "Biopharma R&D",
  "Public health agencies",
  "Children's hospitals",
  "Genomics cores",
];

export default function Metrics() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      root.current?.querySelectorAll<HTMLElement>("[data-metric]").forEach((node, i) => {
        const m = METRICS[i];
        const o = { v: 0 };
        ScrollTrigger.create({
          trigger: node,
          start: "top 85%",
          once: true,
          onEnter: () =>
            gsap.to(o, { v: m.value, duration: 2.4, delay: i * 0.1, ease: "expo.out", onUpdate: () => (node.textContent = `${o.v.toFixed(m.decimals ?? 0)}${m.suffix}`) }),
        });
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} className="relative">
      <div className="mx-auto grid max-w-[1600px] grid-cols-2 border-y border-line md:grid-cols-4">
        {METRICS.map((m) => (
          <div key={m.label} className="border-line px-6 py-12 [&:not(:first-child)]:border-l max-md:[&:nth-child(3)]:border-l-0 max-md:[&:nth-child(n+3)]:border-t md:px-12 md:py-16">
            <div data-metric className="display text-[clamp(3rem,6vw,6rem)] tabular-nums">
              0{m.suffix}
            </div>
            <div className="eyebrow mt-3 text-[10px]">{m.label}</div>
          </div>
        ))}
      </div>
      <div className="overflow-hidden border-b border-line py-7">
        <div className="marquee-track flex w-max gap-12">
          {[...NETWORK, ...NETWORK].map((n, i) => (
            <span key={i} className="flex items-center gap-12 whitespace-nowrap text-2xl tracking-[-0.02em] text-ink-3 md:text-4xl">
              {n}
              <svg viewBox="0 0 16 16" className="size-4 text-teal" fill="none" aria-hidden>
                <path d="M8 0v16M0 8h16" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
