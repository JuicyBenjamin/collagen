/** A length on the page's spacing scale (--spacing, a quarter rem), as CSS. */
export const space = (steps: number): string => `calc(var(--spacing) * ${steps})`;

/** The same length in pixels as the page stands now, for code that measures or moves by numbers. */
export const spacePx = (steps: number): number => steps * 0.25 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
