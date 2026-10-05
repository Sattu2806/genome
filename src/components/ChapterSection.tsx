"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { Chapter, Stat } from "@/content/chapters";
import { gsap } from "@/lib/gsap";
import { partProgress, store } from "@/lib/store";
import Words from "./Words";

const format = (s: Stat, v: number) => `${s.prefix ?? ""}${v.toFixed(s.decimals ?? 0)}${s.suffix}`;

/**
 * A pinned chapter. Its copy reveals as the section arrives, and the parts
 * list follows the same scroll progress the 3D model uses for its labels.
 */
export default function ChapterSection({ chapter, extra }: { chapter: Chapter; extra?: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const left = chapter.align === "left";

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const content = el.querySelector<HTMLElement>("[data-sticky]");
    const items = [...el.querySelectorAll<HTMLLIElement>("[data-part]")];
    const stats = [...el.querySelectorAll<HTMLElement>("[data-stat]")];
    let inView = false;
    let last = -2;

    const countUp = () =>
      stats.forEach((node, i) => {
        const s = chapter.stats[i];
        const o = { v: 0 };
        gsap.to(o, { v: s.value, duration: 2, delay: 0.25 + i * 0.12, ease: "expo.out", onUpdate: () => (node.textContent = format(s, o.v)) });
      });

    const tick = () => {
      const c = store.chapters[chapter.id];
      const v = c.enter > 0.55 && c.exit < 0.45;
      if (v !== inView) {
        inView = v;
        content?.classList.toggle("is-in", v);
        if (v) countUp();
      }
      const { index, local } = partProgress(chapter.id, chapter.parts.length);
      const shown = inView ? index : -1;
      if (shown !== last) {
        last = shown;
        items.forEach((li, i) => {
          li.classList.toggle("on", i === shown);
          li.classList.toggle("done", shown >= 0 && i < shown);
        });
      }
      if (shown >= 0) items[shown]?.style.setProperty("--p", local.toFixed(3));
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [chapter]);

  return (
    <section
      ref={root}
      id={chapter.id}
      data-chapter={chapter.id}
      className="relative"
      style={{ height: `${chapter.length * 100}vh`, ["--accent" as string]: chapter.accent }}
    >
      <div data-sticky className="sticky top-0 h-svh overflow-hidden">
        <div
          className={`pointer-events-none absolute inset-y-0 w-full [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)] md:w-[62%] ${
            left ? "left-0 bg-gradient-to-r" : "right-0 bg-gradient-to-l"
          } from-bg/85 via-bg/45 to-transparent max-md:top-[38%] max-md:bg-gradient-to-t max-md:from-bg max-md:via-bg/60 max-md:[mask-image:none]`}
        />

        <div
          aria-hidden
          className={`pointer-events-none absolute top-[9vh] select-none font-sans text-[26vw] font-semibold leading-none tracking-[-0.08em] text-transparent opacity-[0.07] [-webkit-text-stroke:1px_var(--color-ink)] ${
            left ? "right-[3vw]" : "left-[3vw]"
          }`}
        >
          {chapter.index}
        </div>

        <div data-content className="relative mx-auto grid h-full max-w-[1600px] grid-cols-12 items-end px-6 pb-10 md:items-center md:px-12 md:pb-0 lg:pr-24">
          <div className={`col-span-12 md:col-span-6 lg:col-span-5 ${left ? "" : "md:col-start-7 lg:col-start-8"}`}>
            <div className="fade-up eyebrow flex items-center gap-3">
              <span className="text-[var(--accent)]">({chapter.index})</span>
              <span className="text-ink">{chapter.eyebrow}</span>
              <span className="h-px w-8 bg-line" />
              <span>Scale · {chapter.scale}</span>
            </div>
            <h2 className="display reveal mt-4 text-[clamp(2.3rem,4.9vw,5.2rem)] md:mt-5">
              {chapter.title.map((line, i) => (
                <span key={i} className="block">
                  <Words text={line} start={chapter.title.slice(0, i).join(" ").split(" ").filter(Boolean).length} />
                </span>
              ))}
              <span className="block">
                <span className="w">
                  <span style={{ ["--i" as string]: chapter.title.join(" ").split(" ").length }}>
                    <em className="text-[var(--accent)]">{chapter.emphasis}</em>
                  </span>
                </span>
              </span>
            </h2>
            <p className="fade-up mt-4 max-w-md text-[14px] leading-relaxed text-ink-2 max-md:hidden md:mt-6 md:text-[15px]" style={{ ["--d" as string]: "250ms" }}>
              {chapter.body}
            </p>

            <ol className="parts fade-up mt-5 md:mt-8" style={{ ["--d" as string]: "400ms" }}>
              {chapter.parts.map((p, i) => (
                <li key={p.name} data-part className="py-2.5 md:py-3">
                  <div className="flex items-center gap-4">
                    <span className="dot block size-2 shrink-0 rounded-full" />
                    <span className="font-mono text-[10px] tracking-[0.14em]">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-[15px] font-medium tracking-tight md:text-[17px]">{p.name}</span>
                    <span className="eyebrow ml-auto hidden text-[10px] text-inherit sm:inline">{p.tag}</span>
                  </div>
                  <div className="desc">
                    <p className="max-w-sm pl-[3.75rem] pt-1.5 text-[13px] leading-relaxed text-ink-2 md:text-sm">{p.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {extra && (
          <div className={`fade-up absolute bottom-8 hidden lg:block ${left ? "right-[46rem]" : "left-[25rem]"}`} style={{ ["--d" as string]: "600ms" }}>
            {extra}
          </div>
        )}

        <dl
          className="fade-up absolute bottom-8 right-24 hidden gap-8 before:absolute before:-inset-x-10 before:-inset-y-8 before:-z-10 before:rounded-full before:bg-bg/55 before:blur-2xl lg:flex [@media(max-height:820px)]:!hidden"
          style={{ ["--d" as string]: "500ms" }}
        >
          {chapter.stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse border-l border-line pl-4">
              <dt className="eyebrow mt-1 max-w-[9rem] text-[10px] leading-snug text-ink-3">{s.label}</dt>
              <dd data-stat className="font-mono text-2xl tracking-tight text-ink">
                {format(s, 0)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
