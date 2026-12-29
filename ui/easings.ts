/** Makes a CSS easing out of a function, for curves that a cubic-bezier can't describe */
function toLinear(fn: (t: number) => number): string {
  const steps = 50;
  const points = Array.from({ length: steps + 1 }, (_, i) => Number(fn(i / steps).toFixed(4)));
  return `linear(${points.join(', ')})`;
}

function bounceOut(t: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75;
  if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375;
  return n * (t - 2.625 / d) ** 2 + 0.984375;
}

function elasticOut(t: number): number {
  if (t === 0 || t === 1) return t;
  return 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * 2 * Math.PI) / 3) + 1;
}

const reverse = (fn: (t: number) => number) => (t: number) => 1 - fn(1 - t);
const inThenOut = (fn: (t: number) => number) => (t: number) =>
  t < 0.5 ? reverse(fn)(2 * t) / 2 : (1 + fn(2 * t - 1)) / 2;

export const DEFAULT_EASING = 'Ease in-out';

/** CSS easings by name, in groups. The curves are the standard ones from easings.net. */
export const EASING_GROUPS: Record<string, Record<string, string>> = {
  Basic: {
    [DEFAULT_EASING]: 'ease-in-out',
    Soft: 'cubic-bezier(0.3, 0, 0.3, 1)',
    Linear: 'linear',
    Ease: 'ease',
    'Ease in': 'ease-in',
    'Ease out': 'ease-out',
  },
  'Out (starts fast, slows down)': {
    'Sine out': 'cubic-bezier(0.61, 1, 0.88, 1)',
    'Quad out': 'cubic-bezier(0.5, 1, 0.89, 1)',
    'Cubic out': 'cubic-bezier(0.33, 1, 0.68, 1)',
    'Quart out': 'cubic-bezier(0.25, 1, 0.5, 1)',
    'Quint out': 'cubic-bezier(0.22, 1, 0.36, 1)',
    'Expo out': 'cubic-bezier(0.16, 1, 0.3, 1)',
    'Circ out': 'cubic-bezier(0, 0.55, 0.45, 1)',
    'Back out (overshoots)': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    'Elastic out (wobbles)': toLinear(elasticOut),
    'Bounce out': toLinear(bounceOut),
  },
  'In (starts slow, speeds up)': {
    'Sine in': 'cubic-bezier(0.12, 0, 0.39, 0)',
    'Quad in': 'cubic-bezier(0.11, 0, 0.5, 0)',
    'Cubic in': 'cubic-bezier(0.32, 0, 0.67, 0)',
    'Quart in': 'cubic-bezier(0.5, 0, 0.75, 0)',
    'Quint in': 'cubic-bezier(0.64, 0, 0.78, 0)',
    'Expo in': 'cubic-bezier(0.7, 0, 0.84, 0)',
    'Circ in': 'cubic-bezier(0.55, 0, 1, 0.45)',
    'Back in (winds up)': 'cubic-bezier(0.36, 0, 0.66, -0.56)',
    'Elastic in': toLinear(reverse(elasticOut)),
    'Bounce in': toLinear(reverse(bounceOut)),
  },
  'In-out (slow at both ends)': {
    'Sine in-out': 'cubic-bezier(0.37, 0, 0.63, 1)',
    'Quad in-out': 'cubic-bezier(0.45, 0, 0.55, 1)',
    'Cubic in-out': 'cubic-bezier(0.65, 0, 0.35, 1)',
    'Quart in-out': 'cubic-bezier(0.76, 0, 0.24, 1)',
    'Quint in-out': 'cubic-bezier(0.83, 0, 0.17, 1)',
    'Expo in-out': 'cubic-bezier(0.87, 0, 0.13, 1)',
    'Circ in-out': 'cubic-bezier(0.85, 0, 0.15, 1)',
    'Back in-out': 'cubic-bezier(0.68, -0.6, 0.32, 1.6)',
    'Elastic in-out': toLinear(inThenOut(elasticOut)),
    'Bounce in-out': toLinear(inThenOut(bounceOut)),
  },
};

const EASINGS: Record<string, string> = Object.assign({}, ...Object.values(EASING_GROUPS));

export function isEasingName(name: string | null): name is string {
  return name !== null && Object.hasOwn(EASINGS, name);
}

/** The CSS easing with the given name, or the default one if there's no such easing. */
export function getEasing(name: string): string {
  return EASINGS[name] ?? EASINGS[DEFAULT_EASING]!;
}
