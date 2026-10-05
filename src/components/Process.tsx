"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import Words from "./Words";

const STEPS = [
  {
    n: "01",
    title: "Capture",
    body: "Sequencing, CT and MRI, EEG, labs and wearables arrive in one encrypted patient graph within hours.",
    tags: ["WGS · 30×", "DICOM", "HL7 FHIR"],
    accent: "#5cf2d8",
  },
  {
    n: "02",
    title: "Model",
    body: "Every scale of the patient is rebuilt as a living digital twin, from variant to cell state to organ mechanics.",
    tags: ["Multi-scale twin", "Cell atlas", "Organ physics"],
    accent: "#a295ff",
  },
  {
    n: "03",
    title: "Simulate",
    body: "Thousands of candidate therapies run against the twin overnight, ranked by efficacy and off-target risk.",
    tags: ["1.8B poses", "In-silico trials", "Risk scoring"],
    accent: "#ff6b5e",
  },
  {
    n: "04",
    title: "Deliver",
    body: "Care teams get an explainable plan, and targeted therapeutics reach exactly the tissue that needs them.",
    tags: ["Clinical report", "Nanocarriers", "Follow-up loop"],
    accent: "#6fb2ff",
  },
];

/** A pinned horizontal track: vertical scroll drives the four-step pipeline sideways. */
export default function Process() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 900px)", () => {
        const el = track.current!;
        const distance = () => el.scrollWidth - window.innerWidth + 96;
        const tween = gsap.to(el, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: root.current,
            start: "top top",
            end: () => `+=${distance()}`,
            scrub: true,
            pin: true,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });
        gsap.utils.toArray<HTMLElement>("[data-step]").forEach((card) => {
          gsap.fromTo(
            card.querySelectorAll("[data-step-in]"),
            { y: 40, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              stagger: 0.06,
              ease: "smooth",
              scrollTrigger: { trigger: card, containerAnimation: tween, start: "left 85%", end: "left 45%", scrub: true },
            },
          );
          const line = card.querySelector("[data-step-line]");
          if (line)
            gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: card, containerAnimation: tween, start: "left 80%", end: "right 60%", scrub: true } });
        });
        return () => ScrollTrigger.refresh();
      });
      const reveal = root.current?.querySelector(".reveal");
      ScrollTrigger.create({ trigger: root.current, start: "top 70%", onToggle: (s) => reveal?.classList.toggle("is-in", s.isActive || s.progress > 0) });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="process" className="relative overflow-hidden md:h-svh">
      <div className="flex h-full flex-col justify-center py-24 md:py-0">
        <div className="mx-auto mb-12 flex w-full max-w-[1600px] items-end justify-between gap-8 px-6 md:mb-14 md:px-12">
          <h2 className="display reveal text-[clamp(2.4rem,5vw,5.4rem)]">
            <span className="block">
              <Words text="From sample" />
            </span>
            <span className="block">
              <Words text="to" start={2} />
              <span className="w">
                <span style={{ ["--i" as string]: 3 }}>
                  <em className="text-teal">treatment.</em>
                </span>
              </span>
            </span>
          </h2>
          <p className="hidden max-w-sm text-[15px] leading-relaxed text-ink-2 md:block">
            Four steps, one continuous model. What used to take a care team months now runs in days, and it gets
            sharper with every patient.
          </p>
        </div>

        <div ref={track} className="flex w-max flex-col gap-4 px-6 will-change-transform max-md:w-full md:flex-row md:px-12">
          {STEPS.map((s) => (
            <article
              key={s.n}
              data-step
              className="glass group relative flex min-h-[380px] w-full flex-col justify-between overflow-hidden rounded-lg p-7 md:h-[58vh] md:w-[38vw] md:min-w-[420px] md:p-10"
              style={{ ["--accent" as string]: s.accent }}
            >
              <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[var(--accent)] opacity-[0.07] blur-3xl transition-opacity duration-700 group-hover:opacity-20" />
              <div data-step-in className="flex items-start justify-between">
                <span className="font-mono text-sm text-[var(--accent)]">{s.n}</span>
                <span className="eyebrow text-[10px]">Step {s.n} / 04</span>
              </div>
              <span
                aria-hidden
                className="pointer-events-none absolute right-6 top-10 select-none text-[clamp(8rem,14vw,15rem)] font-semibold leading-none tracking-[-0.08em] text-transparent opacity-40 transition-opacity duration-700 [-webkit-text-stroke:1px_color-mix(in_srgb,var(--accent)_45%,transparent)] group-hover:opacity-90"
              >
                {s.n}
              </span>
              <div>
                <h3 data-step-in className="display text-[clamp(3rem,6vw,6.5rem)]">
                  {s.title}
                </h3>
                <div className="my-6 h-px bg-line">
                  <div data-step-line className="h-px origin-left bg-[var(--accent)] shadow-[0_0_12px_var(--accent)]" />
                </div>
                <p data-step-in className="max-w-md text-[15px] leading-relaxed text-ink-2">
                  {s.body}
                </p>
                <ul data-step-in className="mt-6 flex flex-wrap gap-2">
                  {s.tags.map((t) => (
                    <li key={t} className="rounded-full border border-line px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-2">
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
