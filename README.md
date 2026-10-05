# Helixa — Medicine, at every scale

A scroll-driven 3D site for a fictional precision-medicine company. One continuous descent from
molecule to organ: every chapter pins a live 3D specimen, and as you scroll the model turns, cuts
itself open and labels its parts in sync with the copy.

| Chapter | Scale | What the scroll does |
| --- | --- | --- |
| Genomics | 2 nm | Double helix turns; Cas9 slides down the strand, the edit site opens and is rewritten |
| Cell biology | 20 µm | Iridescent membrane cuts open to reveal nucleus, mitochondria, ER and Golgi |
| Immunology | 100 nm | Coronavirus-style virion; antibodies fly in and dock on its spikes |
| Targeted delivery | 7.5 µm | Camera travels inside a blood vessel with red cells, a white cell and nanocarriers |
| Cardiology | 12 cm | Anatomical beating heart, synced to a live ECG; a cross-section exposes the chambers |
| Neurology | 15 cm | Brain turns lobe by lobe with highlighted regions and connectome impulses |

After the specimens: a pinned horizontal process track, product cards, metrics, a CTA where the
helix returns, and the footer.

## Run

```bash
npm install
npm run dev -- --port 3300
```

`npm run build && npm start` for production.

## How it's built

- **Next.js 16 + React 19**, Tailwind v4, **GSAP** (ScrollTrigger) and **Lenis** smooth scroll.
- **react-three-fiber** with a single fixed canvas behind the HTML, post-processed with bloom,
  ACES tone mapping, chromatic aberration and vignette. Resolution adapts to the GPU.
- **No downloaded models.** Everything is generated in code:
  - The heart and brain are signed distance fields (ellipsoids, tapered vessels, noise-carved gyri)
    polygonised with marching cubes in a Web Worker (`src/workers/organs.worker.ts`), with normals,
    ambient occlusion and anatomical region ids baked per vertex.
  - DNA, cell, virus and bloodstream are procedural geometry and instancing.
- **One shader patch** (`src/three/patch.ts`) extends Three's physical material with noise dissolve
  transitions, baked AO, cross-section caps for clipped meshes, rim light, region highlighting and
  neural pulses.
- **One scroll store** (`src/lib/store.ts`) reports each section's enter / pin / exit progress.
  The 3D models, hotspot labels, parts lists, HUD and ECG all read it, so the label on a model and
  the row in the text always change together.

## Where things live

```
src/content/chapters.ts   copy, parts, stats and accent per chapter
src/lib/store.ts          scroll phases and part progress
src/three/                scene, models, shader patch, hotspots
src/workers/              heart + brain sculpting
src/components/           preloader, nav, HUD, chapter sections, process, platform, footer
```

Helixa is a fictional company; product figures on the site are illustrative.
