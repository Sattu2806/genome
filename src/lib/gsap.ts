"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CustomEase } from "gsap/CustomEase";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(useGSAP, ScrollTrigger, CustomEase);
  CustomEase.create("smooth", "0.16,1,0.3,1");
  CustomEase.create("curtain", "0.77,0,0.175,1");
  gsap.defaults({ ease: "smooth", duration: 1 });
  ScrollTrigger.config({ ignoreMobileResize: true });
}

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export { gsap, ScrollTrigger, useGSAP };
