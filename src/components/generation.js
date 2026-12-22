// Five shades are defined; later generations keep the last one.
export const generationClass = generation => `gen-${Math.min(generation, 5)}`;
