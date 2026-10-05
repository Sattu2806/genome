"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";

/** A dot that tracks exactly and a ring that trails, swelling over anything interactive. */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    document.documentElement.classList.add("has-cursor");
    const target = { x: -100, y: -100 };
    const pos = { x: -100, y: -100 };

    const move = (e: PointerEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
      if (dot.current) dot.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    };
    const over = (e: PointerEvent) => {
      const hit = (e.target as HTMLElement).closest("a, button, [data-cursor]");
      ring.current?.classList.toggle("is-hover", Boolean(hit));
    };
    const down = () => ring.current?.classList.add("is-down");
    const up = () => ring.current?.classList.remove("is-down");

    const tick = () => {
      pos.x += (target.x - pos.x) * 0.16;
      pos.y += (target.y - pos.y) * 0.16;
      if (ring.current) ring.current.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
    };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerover", over, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    gsap.ticker.add(tick);
    return () => {
      document.documentElement.classList.remove("has-cursor");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerover", over);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      gsap.ticker.remove(tick);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed left-0 top-0 z-[120] hidden mix-blend-difference [@media(pointer:fine)]:block" aria-hidden>
      <div ref={dot} className="absolute left-0 top-0">
        <i className="absolute -left-[3px] -top-[3px] block size-1.5 rounded-full bg-white" />
      </div>
      <div ref={ring} className="group absolute left-0 top-0">
        <i className="absolute -left-5 -top-5 block size-10 rounded-full border border-white/70 transition-transform duration-500 ease-[var(--ease-smooth)] group-[.is-hover]:scale-[1.7] group-[.is-hover]:border-white group-[.is-down]:scale-75" />
      </div>
    </div>
  );
}
