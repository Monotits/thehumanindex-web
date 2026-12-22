/**
 * The two entity colours of a comparison (first country blue, second amber).
 * Deliberately not band or domain tokens: those carry meaning of their own.
 * Checked for colour-vision separation and contrast on both surfaces.
 */
export const SERIES = [
  { bg: 'bg-[#2B62A8] dark:bg-[#5B93D6]', stroke: 'stroke-[#2B62A8] dark:stroke-[#5B93D6]', fill: 'fill-[#2B62A8] dark:fill-[#5B93D6]' },
  { bg: 'bg-[#B45309] dark:bg-[#C9772B]', stroke: 'stroke-[#B45309] dark:stroke-[#C9772B]', fill: 'fill-[#B45309] dark:fill-[#C9772B]' },
] as const;
