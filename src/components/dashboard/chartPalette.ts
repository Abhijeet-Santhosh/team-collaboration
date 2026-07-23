// Validated categorical palette (fixed hue order — CVD/contrast-checked against this
// app's white card surface via the dataviz skill's validator). Used for per-project
// identity in stacked bars. Never reorder or cycle; fold anything past slot 6 into "Other".
export const CATEGORICAL_PALETTE = [
    '#2a78d6', // blue
    '#eb6834', // orange
    '#1baf7a', // aqua
    '#eda100', // yellow
    '#e87ba4', // magenta
    '#008300', // green
] as const;

export const OTHER_SLOT_COLOR = '#a8a29e'; // neutral gray — the folded "Other" bucket, not a real series
