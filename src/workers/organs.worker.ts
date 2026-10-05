/// <reference lib="webworker" />
/**
 * Sculpts the heart and brain off the main thread.
 *
 * Both organs are signed distance fields — ellipsoids and tapered tubes
 * blended with smooth unions, carved with noise — polygonised with marching
 * cubes. Per-vertex extras are derived from the same field: normals from its
 * gradient (smoother than face normals on a marching-cubes mesh), ambient
 * occlusion from sampling along the normal, and anatomical region ids.
 */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, MeshBasicMaterial, Vector3 } from "three";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { createNoise3D } from "../lib/noise";

type SDF = (x: number, y: number, z: number) => number;

export type MeshPayload = {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  ao: Float32Array;
};

export type HeartPayload = MeshPayload & {
  color: Float32Array;
  /** 0 atria + right ventricle, 1 aorta, 2 pulmonary artery, 3 venae cavae, 4 pulmonary veins, 5 left ventricle. */
  region: Float32Array;
  arteries: Float32Array[];
  veins: Float32Array[];
};

export type BrainPayload = MeshPayload & { lobe: Float32Array };

export type OrganRequest = { heartRes: number; brainRes: number };
export type OrganResponse = { heart: HeartPayload; brain: BrainPayload; ms: number };

const noise = createNoise3D(11);

/* ——— SDF primitives ——— */

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (e0: number, e1: number, x: number) => {
  const t = sat((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** Ellipsoid (Inigo Quilez's bound), optionally rotated about z then y. */
function ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, rotZ = 0, rotY = 0): SDF {
  const cZ = Math.cos(rotZ), sZ = Math.sin(rotZ);
  const cY = Math.cos(rotY), sY = Math.sin(rotY);
  const minR = Math.min(rx, ry, rz);
  return (x, y, z) => {
    let px = x - cx;
    const py0 = y - cy;
    let pz = z - cz;
    // inverse Ry
    const tx = px * cY - pz * sY;
    pz = px * sY + pz * cY;
    px = tx;
    // inverse Rz
    const qx = px * cZ + py0 * sZ;
    const qy = -px * sZ + py0 * cZ;
    const ax = qx / rx, ay = qy / ry, az = pz / rz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = qx / (rx * rx), by = qy / (ry * ry), bz = pz / (rz * rz);
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    return k1 < 1e-9 ? -minR : (k0 * (k0 - 1)) / k1;
  };
}

/** Round cone between two points: a capsule whose radius tapers from ra to rb. */
function capsule(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb = ra): SDF {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const bb = bax * bax + bay * bay + baz * baz;
  return (x, y, z) => {
    const pax = x - ax, pay = y - ay, paz = z - az;
    const h = sat((pax * bax + pay * bay + paz * baz) / bb);
    const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
  };
}

/** A smooth tube through control points, as a chain of round cones behind a bounding sphere. */
function tube(points: [number, number, number][], r0: number, r1 = r0, segmentsPerSpan = 5): SDF {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, "centripetal");
  const n = (points.length - 1) * segmentsPerSpan;
  const pts = curve.getSpacedPoints(n);
  const parts: SDF[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1];
    parts.push(capsule(a.x, a.y, a.z, b.x, b.y, b.z, r0 + (r1 - r0) * (i / n), r0 + (r1 - r0) * ((i + 1) / n)));
  }
  const c = new Vector3();
  pts.forEach((p) => c.add(p));
  c.divideScalar(pts.length);
  let rad = 0;
  pts.forEach((p) => (rad = Math.max(rad, p.distanceTo(c))));
  rad += Math.max(r0, r1);
  return (x, y, z) => {
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    const bound = Math.sqrt(dx * dx + dy * dy + dz * dz) - rad;
    if (bound > 0.12) return bound;
    let d = Infinity;
    for (let i = 0; i < parts.length; i++) {
      const v = parts[i](x, y, z);
      if (v < d) d = v;
    }
    return d;
  };
}

const minOf = (...fs: SDF[]): SDF => (x, y, z) => {
  let d = Infinity;
  for (const f of fs) {
    const v = f(x, y, z);
    if (v < d) d = v;
  }
  return d;
};

/* ——— Field sampling, meshing and per-vertex attributes ——— */

/**
 * Fills the marching-cubes field. A coarse pass finds where the surface can be;
 * fine samples far from it reuse the coarse value, which only needs the right
 * sign there. Cuts evaluation cost by roughly an order of magnitude.
 */
function fillField(mc: MarchingCubes, sdf: SDF, margin: number) {
  const size = mc.size;
  const half = size / 2;
  const step = 4;
  const cs = Math.ceil(size / step) + 1;
  const coarse = new Float32Array(cs * cs * cs);
  for (let k = 0; k < cs; k++)
    for (let j = 0; j < cs; j++)
      for (let i = 0; i < cs; i++)
        coarse[i + j * cs + k * cs * cs] = sdf((i * step - half) / half, (j * step - half) / half, (k * step - half) / half);

  const voxel = 1 / half;
  const skip = margin + step * voxel * 1.25;
  const field = mc.field as Float32Array;
  for (let z = 0; z < size; z++) {
    const kz = Math.min(cs - 1, Math.round(z / step));
    const fz = (z - half) / half;
    for (let y = 0; y < size; y++) {
      const ky = Math.min(cs - 1, Math.round(y / step));
      const fy = (y - half) / half;
      const row = y * size + z * size * size;
      for (let x = 0; x < size; x++) {
        const kx = Math.min(cs - 1, Math.round(x / step));
        const dc = coarse[kx + ky * cs + kz * cs * cs];
        field[row + x] = Math.abs(dc) > skip ? -dc : -sdf((x - half) / half, fy, fz);
      }
    }
  }
}

function polygonise(sdf: SDF, res: number, maxPolys: number, margin: number) {
  const mc = new MarchingCubes(res, new MeshBasicMaterial(), false, false, maxPolys);
  mc.isolation = 0;
  fillField(mc, sdf, margin);
  mc.update();
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(mc.positionArray.slice(0, mc.count * 3), 3));
  const merged = mergeVertices(g, 1e-4);
  g.dispose();
  mc.geometry.dispose();
  return merged;
}

function gradient(sdf: SDF, x: number, y: number, z: number, e: number, out: Float32Array, o: number) {
  let nx = sdf(x + e, y, z) - sdf(x - e, y, z);
  let ny = sdf(x, y + e, z) - sdf(x, y - e, z);
  let nz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  out[o] = nx; out[o + 1] = ny; out[o + 2] = nz;
}

function finish(geom: BufferGeometry, sdf: SDF, res: number, aoScale: number): MeshPayload {
  const position = geom.getAttribute("position").array as Float32Array;
  const count = position.length / 3;
  let index = geom.getIndex()!.array as Uint32Array;
  if (!(index instanceof Uint32Array)) index = Uint32Array.from(index);

  const normal = new Float32Array(count * 3);
  const e = 0.6 / res;
  for (let i = 0; i < count; i++) gradient(sdf, position[i * 3], position[i * 3 + 1], position[i * 3 + 2], e, normal, i * 3);

  // Marching cubes' winding depends on the field's sign convention; make it agree with the gradient.
  let agree = 0;
  for (let t = 0; t < index.length; t += Math.max(3, Math.floor(index.length / 3000) * 3)) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    agree += cx * normal[a] + cy * normal[a + 1] + cz * normal[a + 2] > 0 ? 1 : -1;
  }
  if (agree < 0) {
    for (let t = 0; t < index.length; t += 3) {
      const tmp = index[t + 1];
      index[t + 1] = index[t + 2];
      index[t + 2] = tmp;
    }
  }

  // Classic SDF occlusion: how much closer the surface is than the probe distance.
  const ao = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2];
    const nx = normal[i * 3], ny = normal[i * 3 + 1], nz = normal[i * 3 + 2];
    let occ = 0;
    let w = 1;
    for (let s = 1; s <= 5; s++) {
      const h = 0.012 * s * s * aoScale + 0.01;
      occ += (h - sdf(x + nx * h, y + ny * h, z + nz * h)) * w;
      w *= 0.62;
    }
    ao[i] = sat(1 - occ * 3.2);
  }

  return { position, normal, index, ao };
}

/** Walks points onto the surface along the field gradient, then lifts them by `lift`. */
function projectPath(sdf: SDF, pts: [number, number, number][], lift: number, samples = 48) {
  const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(...p)), false, "centripetal");
  const out = new Float32Array(samples * 3);
  const n = new Float32Array(3);
  curve.getSpacedPoints(samples - 1).forEach((p, i) => {
    let { x, y, z } = p;
    for (let it = 0; it < 8; it++) {
      const d = sdf(x, y, z);
      gradient(sdf, x, y, z, 0.004, n, 0);
      x -= n[0] * d;
      y -= n[1] * d;
      z -= n[2] * d;
    }
    gradient(sdf, x, y, z, 0.004, n, 0);
    out[i * 3] = x + n[0] * lift;
    out[i * 3 + 1] = y + n[1] * lift;
    out[i * 3 + 2] = z + n[2] * lift;
  });
  return out;
}

const srgb = (hex: number): [number, number, number] => {
  const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return c as [number, number, number];
};

/* ——— Heart ——— */

function buildHeart(res: number): HeartPayload {
  const S = 0.86;

  const lv = ellipsoid(0.1, -0.2, -0.06, 0.4, 0.6, 0.42, 0.5);
  const rv = ellipsoid(-0.2, -0.1, 0.14, 0.38, 0.5, 0.34, 0.58);
  const ra = ellipsoid(-0.44, 0.28, 0.02, 0.26, 0.28, 0.26);
  const raApp = ellipsoid(-0.3, 0.46, 0.24, 0.17, 0.09, 0.12, -0.45);
  const la = ellipsoid(0.12, 0.34, -0.34, 0.34, 0.22, 0.24);
  const laApp = ellipsoid(0.42, 0.36, 0.12, 0.16, 0.08, 0.13, 0.5);

  const aorta = minOf(
    tube([[-0.02, 0.1, -0.02], [-0.07, 0.52, 0.03], [-0.02, 0.8, -0.1], [0.16, 0.88, -0.3], [0.3, 0.72, -0.5], [0.32, 0.36, -0.62], [0.3, -0.12, -0.64]], 0.14, 0.11, 4),
    tube([[0.0, 0.8, -0.13], [-0.1, 0.95, -0.12], [-0.14, 1.08, -0.1]], 0.055, 0.045, 3),
    tube([[0.1, 0.86, -0.22], [0.12, 0.98, -0.22], [0.12, 1.1, -0.22]], 0.045, 0.04, 3),
    tube([[0.22, 0.82, -0.36], [0.3, 0.94, -0.38], [0.38, 1.05, -0.4]], 0.05, 0.042, 3),
  );
  const pulmonary = minOf(
    tube([[-0.1, 0.06, 0.3], [0.0, 0.42, 0.26], [0.12, 0.62, 0.06]], 0.125, 0.11, 4),
    tube([[0.12, 0.62, 0.06], [0.36, 0.64, -0.04], [0.6, 0.56, -0.16]], 0.09, 0.075, 4),
    tube([[0.12, 0.62, 0.06], [-0.1, 0.64, -0.2], [-0.34, 0.62, -0.28], [-0.62, 0.56, -0.3]], 0.09, 0.075, 4),
  );
  const cava = minOf(
    tube([[-0.46, 0.3, -0.02], [-0.47, 0.7, -0.04], [-0.47, 1.06, -0.06]], 0.105, 0.1, 3),
    tube([[-0.42, 0.12, -0.06], [-0.41, -0.2, -0.12], [-0.4, -0.46, -0.14]], 0.115, 0.11, 3),
  );
  const pulmVeins = minOf(
    tube([[-0.02, 0.38, -0.44], [-0.24, 0.44, -0.62], [-0.44, 0.48, -0.68]], 0.06, 0.05, 3),
    tube([[-0.02, 0.26, -0.46], [-0.22, 0.2, -0.66], [-0.4, 0.16, -0.72]], 0.06, 0.05, 3),
    tube([[0.3, 0.38, -0.42], [0.54, 0.44, -0.6], [0.72, 0.48, -0.64]], 0.06, 0.05, 3),
    tube([[0.3, 0.26, -0.44], [0.52, 0.18, -0.64], [0.7, 0.14, -0.68]], 0.06, 0.05, 3),
  );

  const lvCav = ellipsoid(0.11, -0.13, -0.03, 0.2, 0.4, 0.22, 0.5);
  const rvCav = ellipsoid(-0.25, -0.06, 0.13, 0.22, 0.36, 0.19, 0.58);
  const raCav = ellipsoid(-0.44, 0.28, 0.02, 0.18, 0.2, 0.18);
  const laCav = ellipsoid(0.12, 0.34, -0.34, 0.25, 0.14, 0.16);

  const ventricles: SDF = (x, y, z) => smin(lv(x, y, z), rv(x, y, z), 0.16);
  const atria: SDF = (x, y, z) => smin(smin(ra(x, y, z), raApp(x, y, z), 0.07), smin(la(x, y, z), laApp(x, y, z), 0.07), 0.1);
  const muscle: SDF = (x, y, z) => smin(ventricles(x, y, z), atria(x, y, z), 0.06);
  const cavities: SDF = (x, y, z) => Math.min(lvCav(x, y, z), rvCav(x, y, z), raCav(x, y, z), laCav(x, y, z));

  const local: SDF = (x, y, z) => {
    let d = muscle(x, y, z);
    d = smin(d, aorta(x, y, z), 0.06);
    d = smin(d, pulmonary(x, y, z), 0.05);
    d = smin(d, cava(x, y, z), 0.05);
    d = smin(d, pulmVeins(x, y, z), 0.035);
    d = smax(d, -cavities(x, y, z), 0.03);
    if (d < 0.05 && d > -0.05) d += 0.0035 * noise(x * 7, y * 7, z * 7) + 0.0008 * noise(x * 19, y * 19, z * 19);
    return d;
  };
  const sdf: SDF = (x, y, z) => local(x / S, y / S, z / S) * S;

  const geom = polygonise(sdf, res, 260000, 0.02);
  const base = finish(geom, sdf, res, 1);
  const count = base.position.length / 3;

  // Region colours: textbook anatomy in believable tissue tones.
  const cMuscleA = srgb(0x8c1b2b), cMuscleB = srgb(0x5e0f1c);
  const cFat = srgb(0xc9a15f);
  const cAorta = srgb(0xc5384a);
  const cPulm = srgb(0x3f56b5);
  const cCava = srgb(0x2c3d94);
  const cPV = srgb(0xa63344);
  const cCavity = srgb(0x3d0a12);
  const color = new Float32Array(count * 3);
  const region = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const x = base.position[i * 3] / S, y = base.position[i * 3 + 1] / S, z = base.position[i * 3 + 2] / S;
    const dm = muscle(x, y, z), dAo = aorta(x, y, z), dP = pulmonary(x, y, z), dC = cava(x, y, z), dV = pulmVeins(x, y, z);
    const dCav = cavities(x, y, z);
    {
      const dLV = lv(x, y, z);
      const cands = [Math.min(rv(x, y, z), atria(x, y, z)), dAo, dP, dC, dV, dLV + 0.02];
      let best = 0;
      for (let k = 1; k < cands.length; k++) if (cands[k] < cands[best]) best = k;
      region[i] = best;
    }

    const n = noise(x * 5, y * 5, z * 5) * 0.5 + 0.5;
    let r = cMuscleA[0] + (cMuscleB[0] - cMuscleA[0]) * n;
    let g = cMuscleA[1] + (cMuscleB[1] - cMuscleA[1]) * n;
    let b = cMuscleA[2] + (cMuscleB[2] - cMuscleA[2]) * n;

    // Epicardial fat gathers in the groove between atria and ventricles.
    const groove = sstep(0.09, 0.0, Math.abs(ventricles(x, y, z) - atria(x, y, z))) * sstep(0.1, 0.0, dm) * (0.55 + 0.45 * noise(x * 14, y * 14, z * 14));
    const fat = sat(groove) * 0.8;
    r += (cFat[0] - r) * fat; g += (cFat[1] - g) * fat; b += (cFat[2] - b) * fat;

    const vessels: [number, [number, number, number]][] = [[dAo, cAorta], [dP, cPulm], [dC, cCava], [dV, cPV]];
    for (const [dv, cv] of vessels) {
      const t = sstep(0.035, -0.02, dv - dm);
      r += (cv[0] - r) * t; g += (cv[1] - g) * t; b += (cv[2] - b) * t;
    }

    // Surfaces lining the chambers read darker, like the inside of the muscle.
    const inner = sstep(0.02, -0.01, Math.abs(dCav) - 0.01) * (dCav > -0.05 ? 1 : 0);
    r += (cCavity[0] - r) * inner; g += (cCavity[1] - g) * inner; b += (cCavity[2] - b) * inner;

    color[i * 3] = r; color[i * 3 + 1] = g; color[i * 3 + 2] = b;
  }

  const P = (pts: [number, number, number][]) => pts.map(([x, y, z]) => [x * S, y * S, z * S] as [number, number, number]);
  const arteries = [
    // LAD down the anterior interventricular groove, with a diagonal branch
    projectPath(sdf, P([[-0.02, 0.2, 0.42], [0.04, 0.0, 0.5], [0.12, -0.28, 0.46], [0.22, -0.56, 0.32], [0.3, -0.76, 0.12]]), 0.012),
    projectPath(sdf, P([[0.06, -0.08, 0.5], [0.3, -0.18, 0.44], [0.46, -0.34, 0.3], [0.52, -0.5, 0.14]]), 0.01, 32),
    // RCA along the right atrioventricular groove
    projectPath(sdf, P([[-0.14, 0.14, 0.4], [-0.38, 0.06, 0.38], [-0.58, -0.04, 0.16], [-0.64, -0.12, -0.14]]), 0.012),
    projectPath(sdf, P([[-0.46, 0.02, 0.34], [-0.4, -0.22, 0.34], [-0.28, -0.46, 0.3]]), 0.01, 32),
    // Circumflex around the left side
    projectPath(sdf, P([[0.14, 0.18, 0.34], [0.4, 0.12, 0.2], [0.56, 0.0, -0.06], [0.54, -0.1, -0.34]]), 0.012),
    projectPath(sdf, P([[0.48, 0.06, 0.12], [0.6, -0.2, 0.08], [0.58, -0.44, 0.0]]), 0.01, 32),
  ];
  const veins = [
    projectPath(sdf, P([[0.06, 0.16, 0.42], [0.12, -0.04, 0.5], [0.2, -0.32, 0.44], [0.28, -0.6, 0.28]]), 0.01),
    projectPath(sdf, P([[-0.3, -0.02, 0.4], [-0.1, -0.36, 0.44], [0.08, -0.62, 0.34]]), 0.009, 32),
  ];

  return { ...base, color, region, arteries, veins };
}

/* ——— Brain ——— */

function buildBrain(res: number): BrainPayload {
  const S = 0.9;

  const main = ellipsoid(0.0, 0.1, 0.3, 0.8, 0.54, 0.36);
  const front = ellipsoid(0.36, 0.06, 0.29, 0.48, 0.48, 0.35);
  const occ = ellipsoid(-0.48, 0.07, 0.26, 0.4, 0.42, 0.3);
  const temporal = ellipsoid(0.1, -0.24, 0.4, 0.46, 0.22, 0.24, -0.12);
  const cerebellumLobe = ellipsoid(-0.5, -0.4, 0.2, 0.3, 0.21, 0.28);
  const cerebellumBase: SDF = (x, y, z) => smin(cerebellumLobe(x, y, Math.abs(z)), ellipsoid(-0.52, -0.42, 0, 0.2, 0.17, 0.14)(x, y, z), 0.08);
  const stemBase = capsule(-0.14, -0.3, 0, -0.24, -0.8, 0, 0.115, 0.075);
  const pons = ellipsoid(-0.11, -0.5, 0, 0.14, 0.13, 0.15);

  // Landmark sulci in the sagittal (x, y) projection; lobe boundaries follow them.
  const seg2 = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
    const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay;
    const h = sat((px * dx + py * dy) / (dx * dx + dy * dy));
    return Math.hypot(px - dx * h, py - dy * h);
  };
  const sylvianY = (x: number) => -0.14 + (0.42 - x) * 0.27;
  const centralX = (y: number) => 0.12 - (y + 0.04) * 0.32;
  const parietoOccX = (y: number) => -0.5 - (0.55 - y) * 0.2;

  const hemisphere: SDF = (x, y, zAbs) => {
    let d = smin(smin(main(x, y, zAbs), front(x, y, zAbs), 0.16), occ(x, y, zAbs), 0.16);
    d = smin(d, temporal(x, y, zAbs), 0.045);
    d = smax(d, 0.012 - zAbs, 0.05);
    d = smax(d, -(y + 0.43), 0.1);
    return d;
  };

  const cerebrum: SDF = (x, y, z) => {
    const zAbs = Math.abs(z);
    let d = hemisphere(x, y, zAbs);
    if (d > 0.09 || d < -0.12) return d;
    // Gyri: warp space, then crease the surface wherever the noise crosses zero.
    const wx = x + 0.13 * noise(x * 1.6 + 11.3, y * 1.6, z * 1.6);
    const wy = y + 0.13 * noise(x * 1.6, y * 1.6 + 5.7, z * 1.6);
    const wz = z + 0.13 * noise(x * 1.6, y * 1.6, z * 1.6 + 3.1);
    const n = noise(wx * 7.2, wy * 7.2, wz * 7.2);
    // Distance from the noise zero-set, shaped into a rounded crown: narrow sulci, full gyri, no plateaus.
    const g = sat(Math.abs(n) / 0.7);
    const crown = Math.sin(g * Math.PI * 0.5);
    d += 0.042 * (1 - crown) - 0.016;
    // Landmark fissures, deeper than ordinary sulci.
    const syl = x > -0.28 ? seg2(x, y, 0.46, sylvianY(0.46), -0.28, sylvianY(-0.28)) : 1;
    const cen = y > -0.06 ? seg2(x, y, centralX(-0.04), -0.04, centralX(0.66), 0.66) : 1;
    const po = seg2(x, y, parietoOccX(0.6), 0.6, parietoOccX(0.1), 0.1);
    d += 0.05 * (1 - sstep(0.0, 0.035, syl)) + 0.04 * (1 - sstep(0.0, 0.03, cen)) + 0.035 * (1 - sstep(0.0, 0.03, po));
    return d;
  };

  const cerebellum: SDF = (x, y, z) => {
    const d = cerebellumBase(x, y, z);
    if (d > 0.06 || d < -0.06) return d;
    const folia = 0.5 + 0.5 * Math.sin((y + 0.3 * x) * 120 + 2.2 * noise(x * 4, y * 4, z * 4));
    return d + 0.013 * folia * folia;
  };

  const stem: SDF = (x, y, z) => smin(stemBase(x, y, z), pons(x, y, z), 0.08);

  const local: SDF = (x, y, z) => {
    const c = cerebrum(x, y, z);
    const hind = smin(cerebellum(x, y, z), stem(x, y, z), 0.06);
    return smin(c, hind, 0.02);
  };
  const sdf: SDF = (x, y, z) => local(x / S, y / S, z / S) * S;

  const geom = polygonise(sdf, res, 520000, 0.12);
  const base = finish(geom, sdf, res, 0.8);
  const count = base.position.length / 3;

  const lobe = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = base.position[i * 3] / S, y = base.position[i * 3 + 1] / S, z = base.position[i * 3 + 2] / S;
    const dc = hemisphere(x, y, Math.abs(z));
    const dcb = cerebellumBase(x, y, z);
    const ds = stem(x, y, z);
    let id: number;
    if (ds < dc - 0.02 && ds < dcb - 0.01) id = 5;
    else if (dcb < dc - 0.015) id = 4;
    else if (y < sylvianY(x) && x > -0.52) id = 2;
    else if (x < parietoOccX(y)) id = 3;
    else if (x > centralX(y)) id = 0;
    else id = 1;
    lobe[i] = id;
  }

  return { ...base, lobe };
}

self.onmessage = (e: MessageEvent<OrganRequest>) => {
  const t0 = performance.now();
  const heart = buildHeart(e.data.heartRes);
  const brain = buildBrain(e.data.brainRes);
  const res: OrganResponse = { heart, brain, ms: performance.now() - t0 };
  const transfer: Transferable[] = [
    heart.position.buffer, heart.normal.buffer, heart.index.buffer, heart.ao.buffer, heart.color.buffer, heart.region.buffer,
    ...heart.arteries.map((a) => a.buffer), ...heart.veins.map((a) => a.buffer),
    brain.position.buffer, brain.normal.buffer, brain.index.buffer, brain.ao.buffer, brain.lobe.buffer,
  ];
  (self as unknown as Worker).postMessage(res, transfer);
};
