import type Lenis from "lenis";

let instance: Lenis | null = null;

export const setLenis = (lenis: Lenis | null) => {
  instance = lenis;
};

export const getLenis = () => instance;

export function scrollToY(y: number, duration = 2) {
  if (instance) {
    instance.scrollTo(y, { duration, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
    return;
  }
  window.scrollTo({ top: y, behavior: "smooth" });
}

export function scrollToSelector(selector: string, offset = 0) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  scrollToY(el.getBoundingClientRect().top + window.scrollY + offset);
}
