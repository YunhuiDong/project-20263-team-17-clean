import { isNumber } from './laAnalysis.js';
export const TIME_COLORS = [[33,109,91],[100,158,132],[169,197,158],[223,212,164],[208,156,112],[176,104,79]];
export const DETOUR_COLORS = [[214,224,191],[206,200,169],[198,175,146],[189,151,124],[181,126,101],[173,102,79]];
const TIME_LABELS = ['0–5','5–10','10–15','15–20','20–25','25+'];
const CHOICE_LABELS = ['0–<1','1–<2','2–<3','3–<4','4–<5','5+'];
const DETOUR_LABELS = ['1–1.4×','1.4–1.8×','1.8–2.2×','2.2–2.6×','2.6–3×','3×+'];
export function mapLegend(mode) {
  const colors = mode === 'detour' ? DETOUR_COLORS : mode === 'choices' ? [...TIME_COLORS].reverse() : TIME_COLORS;
  const labels = mode === 'detour' ? DETOUR_LABELS : mode === 'choices' ? CHOICE_LABELS : TIME_LABELS;
  return colors.map((color, index) => ({ color, label: labels[index], darkText: color[0] * .299 + color[1] * .587 + color[2] * .114 > 160 }));
}
export function encodingBin(value, mode) {
  if (!isNumber(value)) return null;
  if (mode === 'choices') return Math.max(0, Math.min(5, Math.floor(value)));
  if (mode === 'detour') {
    // Explicit boundaries avoid floating-point rounding at values such as 1.4.
    return value < 1.4 ? 0 : value < 1.8 ? 1 : value < 2.2 ? 2 : value < 2.6 ? 3 : value < 3 ? 4 : 5;
  }
  return Math.max(0, Math.min(5, Math.floor(value / 5)));
}
export function tractColor(metric, group, mode, threshold) {
  const entry = metric?.[group];
  if (!entry || entry.status === 'no-origins') return [178,183,175,90];
  const value = mode === 'choices' ? entry.choices : mode === 'detour' ? entry.detourRatio : entry.minutes;
  const bin = encodingBin(value, mode);
  if (bin === null) return mode === 'time' && entry.status === 'over-budget' ? [143,84,66,185] : [166,171,164,100];
  return [...mapLegend(mode)[bin].color, mode === 'time' && entry.minutes > threshold ? 155 : 195];
}
