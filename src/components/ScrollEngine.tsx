"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { gsap, reducedMotion, ScrollTrigger } from "@/lib/gsap";
import { setLenis } from "@/lib/lenis";
import { measureChapters, store, updateChapters } from "@/lib/store";

/**
 * Lenis smooths the native scroll; every scroll frame updates the chapter
 * store that the canvas and the HTML both read. GSAP's ticker drives Lenis so
 * there is a single animation loop on the page.
 */
export default function ScrollEngine() {
  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

    const pointerTarget = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      pointerTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerTarget.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    let lenis: Lenis | null = null;
    if (!reducedMotion()) {
      lenis = new Lenis({ lerp: 0.075, wheelMultiplier: 0.85, touchMultiplier: 1.3 });
      setLenis(lenis);
      lenis.stop();
      lenis.on("scroll", (l: Lenis) => {
        store.velocity = l.velocity;
        updateChapters(l.scroll);
        ScrollTrigger.update();
      });
    }

    const onNativeScroll = () => {
      if (!lenis) updateChapters(window.scrollY);
    };
    window.addEventListener("scroll", onNativeScroll, { passive: true });

    const tick = (time: number) => {
      lenis?.raf(time * 1000);
      store.pointer.x += (pointerTarget.x - store.pointer.x) * 0.05;
      store.pointer.y += (pointerTarget.y - store.pointer.y) * 0.05;
      if (!lenis || !lenis.isScrolling) store.velocity *= 0.9;
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const measure = () => {
      measureChapters();
      ScrollTrigger.refresh();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("resize", measure);

    const onIntro = () => {
      measure();
      lenis?.start();
    };
    window.addEventListener("helixa:intro", onIntro);

    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onNativeScroll);
      window.removeEventListener("resize", measure);
      window.removeEventListener("helixa:intro", onIntro);
      ro.disconnect();
      gsap.ticker.remove(tick);
      lenis?.destroy();
      setLenis(null);
    };
  }, []);

  return null;
}
