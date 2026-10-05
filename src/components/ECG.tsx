"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";
import { BPM, beatPhase, ecg } from "@/lib/heartbeat";
import { store } from "@/lib/store";

/**
 * A sweeping bedside-monitor trace, drawn from the same clock as the heart
 * model's contraction so the spike and the squeeze coincide.
 */
export default function ECG() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bpm = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const W = 320;
    const H = 72;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.scale(dpr, dpr);

    const SWEEP = 3.2;
    const samples = new Float32Array(W);
    let lastX = -1;

    const tick = () => {
      const c = store.chapters.heart;
      if (c.enter < 0.3 || c.exit > 0.9) return;
      const now = performance.now() / 1000;
      const x = Math.floor(((now % SWEEP) / SWEEP) * W);
      if (lastX < 0) lastX = x;
      let i = lastX;
      while (i !== x) {
        i = (i + 1) % W;
        const tt = now - ((x - i + W) % W) * (SWEEP / W);
        samples[i] = ecg(beatPhase(tt));
      }
      lastX = x;

      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(190,225,240,0.08)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= W; gx += 16) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, H);
        ctx.stroke();
      }
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      const head = x / W;
      grad.addColorStop(0, "rgba(255,77,109,0.15)");
      grad.addColorStop(Math.max(0, head - 0.02), "rgba(255,77,109,1)");
      grad.addColorStop(Math.min(1, head + 0.001), "rgba(255,77,109,0)");
      grad.addColorStop(Math.min(1, head + 0.08), "rgba(255,77,109,0.15)");
      grad.addColorStop(1, "rgba(255,77,109,0.35)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.shadowColor = "rgba(255,77,109,0.9)";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      let pen = false;
      for (let k = 0; k < W; k++) {
        if (k > x && k <= x + 8) {
          pen = false;
          continue;
        }
        const y = H * 0.68 - samples[k] * H * 0.55;
        if (pen) ctx.lineTo(k, y);
        else {
          ctx.moveTo(k, y);
          pen = true;
        }
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff4d6d";
      ctx.beginPath();
      ctx.arc(x, H * 0.68 - samples[x] * H * 0.55, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (bpm.current) bpm.current.textContent = String(BPM + Math.round(Math.sin(now * 0.3) * 1.2));
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  return (
    <div className="glass w-[340px] max-w-full rounded-md px-3 pb-2 pt-3">
      <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-ink-3">
        <span className="flex items-center gap-2">
          <i className="block size-1.5 animate-pulse rounded-full bg-coral" /> Lead II · Twin sync
        </span>
        <span className="text-coral">
          <span ref={bpm}>{BPM}</span> bpm
        </span>
      </div>
      <canvas ref={canvas} className="h-[72px] w-[320px] max-w-full" />
    </div>
  );
}
