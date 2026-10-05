/**
 * One clock for the heart model and the ECG trace, so the contraction you see
 * lands on the QRS spike you read.
 */
export const BPM = 64;

const gauss = (x: number, mu: number, sigma: number) => Math.exp(-Math.pow((x - mu) / sigma, 2));

/** Beat phase 0..1 at time t (seconds). */
export const beatPhase = (t: number) => ((t * BPM) / 60) % 1;

/** Mechanical contraction: a strong ventricular "lub" and a softer "dub". */
export const contraction = (t: number) => {
  const ph = beatPhase(t);
  return gauss(ph, 0.2, 0.05) + 0.45 * gauss(ph, 0.44, 0.06);
};

/** A stylised lead-II ECG sample in roughly -0.3..1. */
export const ecg = (ph: number) =>
  0.12 * gauss(ph, 0.06, 0.025) - // P wave
  0.12 * gauss(ph, 0.155, 0.008) + // Q
  1.0 * gauss(ph, 0.17, 0.009) - // R
  0.26 * gauss(ph, 0.188, 0.01) + // S
  0.24 * gauss(ph, 0.4, 0.045); // T wave
