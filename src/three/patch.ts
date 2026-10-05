import * as THREE from "three";

/** Ashima Arts 3D simplex noise (MIT). */
export const SNOISE_GLSL = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

export type PatchOptions = {
  /** Noise dissolve driven by uVis (0 hidden, 1 solid), with a glowing burn edge. */
  dissolve?: { edge?: THREE.ColorRepresentation; scale?: number };
  /** Strength of the baked `aAO` vertex attribute. */
  ao?: number;
  /** Back faces render as a flat, textured cap — reads as a solid cross-section when clipped. */
  cap?: THREE.ColorRepresentation;
  fresnel?: { color: THREE.ColorRepresentation; power?: number; intensity?: number };
  /** Adds vertex/instance colour to emission so coloured parts glow under bloom. */
  colorGlow?: number;
  /** Region highlighting from an `aLobe` attribute (up to 6 regions). */
  regions?: THREE.ColorRepresentation[];
  /** Travelling electrical impulses along noise contours. */
  pulse?: THREE.ColorRepresentation;
  /** Animated surface undulation along the normal. */
  wobble?: { amp: number; freq: number; speed: number };
};

export type PatchUniforms = {
  uVis: { value: number };
  uTime: { value: number };
  uEdgeColor: { value: THREE.Color };
  uNoiseScale: { value: number };
  uAO: { value: number };
  uCapColor: { value: THREE.Color };
  uFresnelColor: { value: THREE.Color };
  uFresnelPow: { value: number };
  uFresnel: { value: number };
  uColorGlow: { value: number };
  uRegionW: { value: number[] };
  uRegionColors: { value: THREE.Color[] };
  uPulse: { value: number };
  uPulseColor: { value: THREE.Color };
  uWobble: { value: THREE.Vector3 };
};

let keySeq = 0;

export function patchMaterial<T extends THREE.Material>(material: T, opts: PatchOptions): T & { userData: { u: PatchUniforms } } {
  const u: PatchUniforms = {
    uVis: { value: 1 },
    uTime: { value: 0 },
    uEdgeColor: { value: new THREE.Color(opts.dissolve?.edge ?? "#7ffff0") },
    uNoiseScale: { value: opts.dissolve?.scale ?? 1.4 },
    uAO: { value: opts.ao ?? 0 },
    uCapColor: { value: new THREE.Color(opts.cap ?? "#000000") },
    uFresnelColor: { value: new THREE.Color(opts.fresnel?.color ?? "#ffffff") },
    uFresnelPow: { value: opts.fresnel?.power ?? 3 },
    uFresnel: { value: opts.fresnel?.intensity ?? 0 },
    uColorGlow: { value: opts.colorGlow ?? 0 },
    uRegionW: { value: [0, 0, 0, 0, 0, 0] },
    uRegionColors: {
      value: Array.from({ length: 6 }, (_, i) => new THREE.Color(opts.regions?.[i] ?? "#ffffff")),
    },
    uPulse: { value: 0 },
    uPulseColor: { value: new THREE.Color(opts.pulse ?? "#7fc8ff") },
    uWobble: { value: new THREE.Vector3(opts.wobble?.amp ?? 0, opts.wobble?.freq ?? 1, opts.wobble?.speed ?? 0) },
  };

  const defines: Record<string, string> = {};
  if (opts.dissolve) defines.USE_DISSOLVE = "";
  if (opts.ao !== undefined) defines.USE_AO_ATTR = "";
  if (opts.cap !== undefined) defines.USE_CAP = "";
  if (opts.fresnel) defines.USE_FRESNEL = "";
  if (opts.colorGlow !== undefined) defines.USE_COLOR_GLOW = "";
  if (opts.regions) defines.USE_REGIONS = "";
  if (opts.pulse !== undefined) defines.USE_PULSE = "";
  if (opts.wobble) defines.USE_WOBBLE = "";

  const key = `helixa-${Object.keys(defines).sort().join("-")}-${keySeq++}`;

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.defines = { ...(shader.defines ?? {}), ...defines };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
uniform float uTime;
uniform vec3 uWobble;
varying vec3 vObjPos;
#ifdef USE_AO_ATTR
attribute float aAO;
varying float vAO;
#endif
#ifdef USE_REGIONS
attribute float aLobe;
uniform float uRegionW[6];
uniform vec3 uRegionColors[6];
varying float vRegionW;
varying vec3 vRegionCol;
#endif
#ifdef USE_WOBBLE
${SNOISE_GLSL}
#endif
`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
#ifdef USE_WOBBLE
  transformed += objectNormal * snoise(position * uWobble.y + vec3(0.0, uTime * uWobble.z, uTime * uWobble.z * 0.6)) * uWobble.x;
#endif
  vObjPos = transformed;
#ifdef USE_INSTANCING
  vObjPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
#endif
#ifdef USE_AO_ATTR
  vAO = aAO;
#endif
#ifdef USE_REGIONS
  int regionIndex = int(aLobe + 0.5);
  vRegionW = uRegionW[regionIndex];
  vRegionCol = uRegionColors[regionIndex];
#endif
`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
uniform float uVis;
uniform float uTime;
uniform vec3 uEdgeColor;
uniform float uNoiseScale;
uniform float uAO;
uniform vec3 uCapColor;
uniform vec3 uFresnelColor;
uniform float uFresnelPow;
uniform float uFresnel;
uniform float uColorGlow;
uniform float uPulse;
uniform vec3 uPulseColor;
varying vec3 vObjPos;
#ifdef USE_AO_ATTR
varying float vAO;
#endif
#ifdef USE_REGIONS
varying float vRegionW;
varying vec3 vRegionCol;
#endif
${SNOISE_GLSL}
float helixaEdge = 0.0;
`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        /* glsl */ `#include <clipping_planes_fragment>
#ifdef USE_DISSOLVE
  if (uVis < 0.999) {
    float dn = snoise(vObjPos * uNoiseScale) * 0.42 + 0.5;
    dn += snoise(vObjPos * uNoiseScale * 4.3) * 0.08;
    float threshold = uVis * 1.2 - 0.1;
    if (dn > threshold) discard;
    helixaEdge = 1.0 - smoothstep(0.0, 0.06, threshold - dn);
  }
#endif
`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
#ifdef USE_AO_ATTR
  diffuseColor.rgb *= mix(1.0, 0.25 + 0.75 * vAO, uAO);
#endif
#ifdef USE_REGIONS
  diffuseColor.rgb = mix(diffuseColor.rgb, vRegionCol, vRegionW * 0.4);
#endif
`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += uEdgeColor * helixaEdge * 6.0;
  float helixaFacing = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
#ifdef USE_FRESNEL
  totalEmissiveRadiance += uFresnelColor * pow(helixaFacing, uFresnelPow) * uFresnel;
#endif
#if defined(USE_COLOR_GLOW) && defined(USE_COLOR)
  totalEmissiveRadiance += vColor.rgb * uColorGlow;
#endif
#ifdef USE_REGIONS
  totalEmissiveRadiance += vRegionCol * vRegionW * (0.18 + 1.4 * helixaFacing * helixaFacing);
#endif
#ifdef USE_PULSE
  {
    float contour = snoise(vObjPos * 3.4 + vec3(0.0, uTime * 0.05, 0.0));
    float line = 1.0 - smoothstep(0.0, 0.035, abs(contour));
    float travel = pow(0.5 + 0.5 * sin(dot(vObjPos, vec3(5.0, 3.5, 4.0)) * 1.2 - uTime * 2.0), 24.0);
    totalEmissiveRadiance += uPulseColor * line * travel * uPulse;
  }
#endif
`,
      )
      .replace(
        "#include <aomap_fragment>",
        /* glsl */ `#include <aomap_fragment>
#ifdef USE_AO_ATTR
  reflectedLight.indirectDiffuse *= mix(1.0, vAO, uAO);
  reflectedLight.indirectSpecular *= mix(1.0, vAO * vAO, uAO);
  reflectedLight.directSpecular *= mix(1.0, 0.3 + 0.7 * vAO, uAO);
#endif
`,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `#include <opaque_fragment>
#ifdef USE_CAP
  if (!gl_FrontFacing) {
    float fibre = snoise(vObjPos * vec3(10.0, 26.0, 10.0)) * 0.5 + 0.5;
    float grain = snoise(vObjPos * 42.0) * 0.5 + 0.5;
    gl_FragColor = vec4(uCapColor * (0.62 + 0.3 * fibre + 0.18 * grain) + uEdgeColor * helixaEdge * 4.0, 1.0);
  }
#endif
`,
      );
  };
  material.customProgramCacheKey = () => key;
  material.userData.u = u;
  return material as T & { userData: { u: PatchUniforms } };
}

/** Pushes shared per-frame values into a set of patched materials. */
export function syncMaterials(materials: THREE.Material[], vis: number, time: number) {
  for (const m of materials) {
    const u = m.userData.u as PatchUniforms | undefined;
    if (!u) continue;
    u.uVis.value = vis;
    u.uTime.value = time;
  }
}

/** Frame-rate independent exponential smoothing. */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
