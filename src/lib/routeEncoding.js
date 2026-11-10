import {isNumber, routeMinutes} from './cityAnalysis.js';

// This is a separate scale for whole retained paths, not tract means, segment
// costs or cumulative time along a line. Higher travel time has lower lightness.
export const ROUTE_TIME_COLORS = [
  [166,118,190], [146,95,173], [128,74,154], [111,56,135],
  [94,39,115], [76,25,94], [58,14,74],
];
export const ROUTE_TIME_MISSING = [116,123,133,255];
const LABELS = ['0–<5','5–<10','10–<15','15–<20','20–<25','25–<30','30+'];

export function routeTimeBin(minutes) {
  return isNumber(minutes) && minutes >= 0 ? Math.min(6, Math.floor(minutes / 5)) : null;
}

export function routeTimeMinutes(route, waitSeconds = 0) {
  if (!isNumber(waitSeconds) || waitSeconds < 0) return null;
  const minutes = routeMinutes(route, waitSeconds);
  return isNumber(minutes) && minutes >= 0 ? minutes : null;
}

export function routeTimeLegend() {
  return ROUTE_TIME_COLORS.map((color, index) => ({color, label:LABELS[index]}));
}

export function routeTimeColor(route, waitSeconds = 0) {
  const bin = routeTimeBin(routeTimeMinutes(route, waitSeconds));
  return bin === null ? ROUTE_TIME_MISSING : [...ROUTE_TIME_COLORS[bin],255];
}
