import { isNumber } from './cityAnalysis.js';
export const TIME_COLORS = [[239,243,255],[198,219,239],[158,202,225],[107,174,214],[49,130,189],[8,81,156]];
const CHOICE_COLORS = [[176,104,79],[208,156,112],[223,212,164],[169,197,158],[100,158,132],[33,109,91]];
export const DETOUR_COLORS = [[214,224,191],[206,200,169],[198,175,146],[189,151,124],[181,126,101],[173,102,79]];
const TIME_LABELS = ['0–<5','5–<10','10–<15','15–<20','20–<25','25+'];
const CHOICE_LABELS = ['0–<1','1–<2','2–<3','3–<4','4–<5','5+'];
const DETOUR_LABELS = ['1–1.4×','1.4–1.8×','1.8–2.2×','2.2–2.6×','2.6–3×','3×+'];
export function mapLegend(mode) {
  const colors = mode === 'detour' ? DETOUR_COLORS : mode === 'choices' ? CHOICE_COLORS : TIME_COLORS;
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
  // Censored or incomplete means are unavailable values, not a known last bin.
  if (bin === null) return [166,171,164,100];
  // A constant alpha avoids a second, undisclosed budget-dependent time scale.
  return [...mapLegend(mode)[bin].color, 195];
}

// Opaque bins keep the destination coverage scale independent of the basemap or
// an underlying travel-time choropleth. The same bins supply map and legend.
export const CATCHMENT_NO_ORIGINS = [190, 195, 187, 255];
export const CATCHMENT_NOT_ASSESSED = [226, 229, 222, 255];
const CATCHMENT_LABELS = ['0%', '>0–25%', '>25–50%', '>50–75%', '>75–100%'];
const CATCHMENT_COLORS = {
  supermarket: [[245, 247, 241], [211, 232, 218], [160, 205, 179], [88, 163, 129], [21, 105, 82]],
  convenience: [[248, 245, 239], [244, 220, 202], [232, 182, 150], [215, 132, 94], [181, 76, 39]],
};
export function catchmentLegend(group = 'supermarket') {
  const colors = CATCHMENT_COLORS[group] || CATCHMENT_COLORS.supermarket;
  return colors.map((color, index) => ({ label: CATCHMENT_LABELS[index], color, darkText: index < 4 }));
}
export function catchmentBin(share) {
  if (!isNumber(share) || share < 0 || share > 1) return null;
  return share === 0 ? 0 : share <= .25 ? 1 : share <= .5 ? 2 : share <= .75 ? 3 : 4;
}
export function catchmentState(store, enabled, excludedStoreId = null) {
  if (!enabled || !store) return 'hidden';
  if (store.id === excludedStoreId) return 'unavailable';
  if (!store.routingStatus && !store.connectorStatus) return 'unassessed';
  if (/unresolved|unverified|invalid|missing/i.test(`${store.routingStatus || ''} ${store.connectorStatus || ''}`)) return 'unassessed';
  return 'active';
}
export function catchmentColor(metric, group, state = 'active') {
  if (!metric || !metric.originCount || !(metric.totalWeight > 0)) return CATCHMENT_NO_ORIGINS;
  if (state !== 'active') return CATCHMENT_NOT_ASSESSED;
  const bin = catchmentBin(metric.catchmentShare);
  return bin === null ? CATCHMENT_NOT_ASSESSED : [...catchmentLegend(group)[bin].color, 255];
}
