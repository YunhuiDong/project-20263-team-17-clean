import {isNumber, routeMinutes} from './cityAnalysis.js';
import {encodingBin, mapLegend, TIME_COLORS} from './mapEncoding.js';

export const ROUTE_TIME_MISSING = [116,123,133,255];
export const ROUTE_OUTLINE = [66,94,118,255];
export const BUILDING_ROUTE_COLORS = [[0,104,217,255],[0,113,143,255],[36,51,127,255]];

export function routeTimeBin(minutes) {
  return isNumber(minutes) && minutes >= 0 ? encodingBin(minutes, 'time') : null;
}

export function routeTimeMinutes(route, waitSeconds = 0) {
  if (!isNumber(waitSeconds) || waitSeconds < 0) return null;
  const minutes = routeMinutes(route, waitSeconds);
  return isNumber(minutes) && minutes >= 0 ? minutes : null;
}

export function routeTimeLegend() {
  return mapLegend('time');
}

export function routeTimeColor(route, waitSeconds = 0) {
  const bin = routeTimeBin(routeTimeMinutes(route, waitSeconds));
  return bin === null ? ROUTE_TIME_MISSING : [...TIME_COLORS[bin],255];
}
