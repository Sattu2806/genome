"use client";

import { useRef, type PointerEvent } from "react";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import Words from "./Words";

const PRODUCTS = [
  {
    name: "Helixa Genome",
    tag: "Interpretation",
    body: "Whole-genome variant calling and interpretation with evidence traced to every classification.",
    points: ["Germline + somatic", "Pharmacogenomics", "Guided CRISPR design"],
    accent: "#5cf2d8",
    art: "helix",
  },
  {
    name: "Helixa Twin",
    tag: "Simulation",
    body: "Patient-specific organ twins built from routine imaging, simulating flow, pressure and electrical timing.",
    points: ["Cardiac + neuro twins", "Therapy what-ifs", "Surgical planning"],
    accent: "#ff4d6d",
    art: "pulse",
  },
  {
    name: "Helixa Deliver",
    tag: "Therapeutics",
    body: "Design and route targeted nanocarriers that release their payload only at the diseased tissue.",
    points: ["Carrier design", "Biodistribution models", "Dose optimisation"],
    accent: "#6fb2ff",
    art: "orbit",
  },
] as const;

function Art({ kind }: { kind: (typeof PRODUCTS)[number]["art"] }) {
  if (kind === "helix")
    return (
      <svg viewBox="0 0 240 120" className="h-full w-full" fill="none">
        {Array.from({ length: 13 }, (_, i) => {
          const x = 12 + i * 18;
          const y1 = +(60 + Math.sin(i * 0.62) * 36).toFixed(2);
          const y2 = +(60 - Math.sin(i * 0.62) * 36).toFixed(2);
          return <line key={i} x1={x} x2={x} y1={y1} y2={y2} stroke="var(--accent)" strokeOpacity={+(0.25 + 0.5 * Math.abs(Math.cos(i * 0.62))).toFixed(3)} strokeWidth="2" />;
        })}
        <path d={`M12 60 ${Array.from({ length: 49 }, (_, i) => `L${12 + i * 4.5} ${(60 + Math.sin(i * 0.155) * 36).toFixed(2)}`).join(" ")}`} stroke="var(--color-ink)" strokeWidth="1.5" className="[stroke-dasharray:420] [stroke-dashoffset:420] transition-[stroke-dashoffset] duration-[1600ms] group-hover:[stroke-dashoffset:0]" />
        <path d={`M12 60 ${Array.from({ length: 49 }, (_, i) => `L${12 + i * 4.5} ${(60 - Math.sin(i * 0.155) * 36).toFixed(2)}`).join(" ")}`} stroke="var(--accent)" strokeWidth="1.5" />
      </svg>
    );
  if (kind === "pulse")
    return (
      <svg viewBox="0 0 240 120" className="h-full w-full" fill="none">
        <path d="M0 70h60l10-18 12 36 16-78 14 90 10-30h118" stroke="var(--color-line)" strokeWidth="1.5" />
        <path d="M0 70h60l10-18 12 36 16-78 14 90 10-30h118" stroke="var(--accent)" strokeWidth="2" className="[stroke-dasharray:420] [stroke-dashoffset:420] animate-[dash_2.4s_linear_infinite]" />
      </svg>
    );
  return (
    <svg viewBox="0 0 240 120" className="h-full w-full" fill="none">
      <ellipse cx="120" cy="60" rx="92" ry="34" stroke="var(--color-line)" />
      <ellipse cx="120" cy="60" rx="56" ry="20" stroke="var(--color-line)" />
      <circle cx="120" cy="60" r="10" fill="var(--accent)" fillOpacity=".25" stroke="var(--accent)" />
      <g className="origin-[120px_60px] animate-[spin_9s_linear_infinite]">
        <circle cx="212" cy="60" r="4" fill="var(--accent)" />
        <circle cx="64" cy="60" r="3" fill="var(--color-ink)" />
      </g>
    </svg>
  );
}

export default function Platform() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const reveal = root.current?.querySelector(".reveal");
      ScrollTrigger.create({ trigger: root.current, start: "top 65%", once: true, onEnter: () => reveal?.classList.add("is-in") });
      gsap.from("[data-card]", {
        y: 80,
        opacity: 0,
        duration: 1.4,
        stagger: 0.12,
        scrollTrigger: { trigger: "[data-cards]", start: "top 80%", once: true },
      });
    },
    { scope: root },
  );

  const track = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  return (
    <section ref={root} id="platform" className="relative px-6 py-32 md:px-12 md:py-44">
      <div className="mx-auto max-w-[1600px]">
        <div className="grid items-end gap-8 md:grid-cols-12">
          <div className="md:col-span-8">
            <div className="eyebrow mb-6 flex items-center gap-3">
              <span className="text-teal">(08)</span> The platform
            </div>
            <h2 className="display reveal text-[clamp(2.6rem,6.2vw,6.8rem)]">
              <span className="block">
                <Words text="One platform." />
              </span>
              <span className="block">
                <span className="w">
                  <span style={{ ["--i" as string]: 2 }}>
                    <em className="text-teal">Every scale</em>
                  </span>
                </span>{" "}
                <Words text="of the body." start={3} />
              </span>
            </h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-ink-2 md:col-span-4">
            Genomic, cellular and imaging data flow into a single model of each patient. Three products sit on top of it
            — each one validated, auditable and built to work inside existing clinical systems.
          </p>
        </div>

        <div data-cards className="mt-16 grid gap-4 md:mt-24 md:grid-cols-3">
          {PRODUCTS.map((p, i) => (
            <article
              key={p.name}
              data-card
              data-cursor
              onPointerMove={track}
              className="group glass relative flex min-h-[520px] flex-col overflow-hidden rounded-lg p-7 transition-[border-color,transform] duration-700 ease-[var(--ease-smooth)] hover:-translate-y-1.5 hover:border-[color-mix(in_srgb,var(--accent)_45%,transparent)] md:p-9"
              style={{ ["--accent" as string]: p.accent }}
            >
              <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 [background:radial-gradient(420px_circle_at_var(--mx)_var(--my),color-mix(in_srgb,var(--accent)_16%,transparent),transparent_60%)]" />
              <div className="relative flex items-center justify-between">
                <span className="font-mono text-xs text-ink-3">0{i + 1}</span>
                <span className="eyebrow rounded-full border border-line px-3 py-1 text-[10px]">{p.tag}</span>
              </div>
              <div className="relative my-10 h-32">
                <Art kind={p.art} />
              </div>
              <div className="relative mt-auto">
                <h3 className="text-3xl font-medium tracking-[-0.03em]">{p.name}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{p.body}</p>
                <ul className="mt-6 space-y-2 border-t border-line pt-5">
                  {p.points.map((pt) => (
                    <li key={pt} className="flex items-center gap-3 text-sm text-ink-2">
                      <i className="block size-1 rounded-full bg-[var(--accent)]" />
                      {pt}
                    </li>
                  ))}
                </ul>
                <div className="mt-7 flex items-center gap-2 text-sm text-ink">
                  Learn more
                  <svg viewBox="0 0 12 12" className="size-3 transition-transform duration-500 group-hover:translate-x-1" fill="none">
                    <path d="M1 6h10M6.5 1.5 11 6l-4.5 4.5" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
