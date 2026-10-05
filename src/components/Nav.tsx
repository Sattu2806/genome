"use client";

import { useEffect, useState } from "react";
import { scrollToSelector } from "@/lib/lenis";

const LINKS = [
  { label: "Science", target: "#genome" },
  { label: "Process", target: "#process" },
  { label: "Platform", target: "#platform" },
  { label: "Research", target: "#brain" },
];

export function HelixMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden>
      <path d="M8 2c0 6 12 6 12 12S8 20 8 26" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20 2c0 6-12 6-12 12s12 6 12 12" stroke="var(--color-teal)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10.5 6h7M10.5 22h7M12 14h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

export function RollText({ children }: { children: string }) {
  return (
    <span className="relative inline-flex overflow-hidden">
      <span className="transition-transform duration-500 ease-[var(--ease-smooth)] group-hover:-translate-y-full">{children}</span>
      <span className="absolute inset-0 translate-y-full transition-transform duration-500 ease-[var(--ease-smooth)] group-hover:translate-y-0" aria-hidden>
        {children}
      </span>
    </span>
  );
}

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const go = (target: string) => {
    setOpen(false);
    scrollToSelector(target, target === "#genome" || target === "#brain" ? window.innerHeight : 0);
  };

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-[background,backdrop-filter,border-color] duration-700 ${
          scrolled ? "border-b border-line bg-bg/30 backdrop-blur-xl" : "border-b border-transparent"
        }`}
      >
        <nav className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-6 md:h-[72px] md:px-12">
          <a href="#top" onClick={(e) => (e.preventDefault(), go("#top"))} className="flex items-center gap-2.5" data-cursor>
            <HelixMark className="size-7 text-ink" />
            <span className="text-[15px] font-semibold tracking-[0.22em]">HELIXA</span>
          </a>

          <ul className="hidden items-center gap-9 md:flex">
            {LINKS.map((l) => (
              <li key={l.label}>
                <button onClick={() => go(l.target)} className="group text-[13px] text-ink-2 transition-colors hover:text-ink" data-cursor>
                  <RollText>{l.label}</RollText>
                </button>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-3">
            <button
              onClick={() => go("#contact")}
              className="group hidden items-center gap-2 rounded-full border border-line bg-white/[0.03] py-2 pl-4 pr-2 text-[13px] transition-colors duration-500 hover:border-teal/60 hover:bg-teal hover:text-[#02110e] md:flex"
              data-cursor
            >
              <RollText>Book a demo</RollText>
              <span className="grid size-6 place-items-center rounded-full bg-teal text-[#02110e] transition-colors duration-500 group-hover:bg-[#02110e] group-hover:text-teal">
                <svg viewBox="0 0 12 12" className="size-3" fill="none">
                  <path d="M2 10 10 2M4 2h6v6" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </span>
            </button>
            <button onClick={() => setOpen((o) => !o)} className="eyebrow flex items-center gap-2 text-ink md:hidden" aria-expanded={open}>
              {open ? "Close" : "Menu"}
              <span className="relative block h-2 w-5">
                <i className={`absolute inset-x-0 top-0 h-px bg-ink transition-transform duration-500 ${open ? "translate-y-1 rotate-45" : ""}`} />
                <i className={`absolute inset-x-0 bottom-0 h-px bg-ink transition-transform duration-500 ${open ? "-translate-y-1 -rotate-45" : ""}`} />
              </span>
            </button>
          </div>
        </nav>
      </header>

      <div
        className={`fixed inset-0 z-40 flex flex-col justify-end bg-bg/95 px-6 pb-12 backdrop-blur-2xl transition-[clip-path] duration-700 ease-[var(--ease-curtain)] md:hidden ${
          open ? "[clip-path:inset(0_0_0_0)]" : "[clip-path:inset(0_0_100%_0)]"
        }`}
      >
        {[...LINKS, { label: "Contact", target: "#contact" }].map((l, i) => (
          <button key={l.label} onClick={() => go(l.target)} className="display flex items-baseline gap-4 border-t border-line py-4 text-left text-5xl">
            <span className="font-mono text-xs text-ink-3">0{i + 1}</span>
            {l.label}
          </button>
        ))}
      </div>
    </>
  );
}
