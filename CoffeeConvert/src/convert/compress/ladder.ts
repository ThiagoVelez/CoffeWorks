// Escalera de compresión: de menos a más agresiva. El paso 0 solo reempaqueta.
// Hasta PISO no se nota a simple vista; 5 y 6 solo con «Comprimir más».

export interface Step {
  /** Lado mayor máximo de cada imagen, en píxeles. */
  maxSide: number;
  /** Calidad JPEG (0–1). */
  quality: number;
}

export const STEPS: (Step | null)[] = [
  null,
  { maxSide: 3000, quality: 0.85 },
  { maxSide: 2400, quality: 0.82 },
  { maxSide: 2000, quality: 0.8 },
  { maxSide: 1600, quality: 0.75 },
  { maxSide: 1280, quality: 0.65 },
  { maxSide: 1000, quality: 0.55 },
];

export const PISO = 4;
export const ULTIMO = 6;
