import {formatMinutes, isNumber} from './cityAnalysis.js';

export function tractTooltipValue(entry, mode) {
  if (mode === 'choices') return isNumber(entry?.choices)
    ? `${entry.choices.toFixed(1)} mean nearby choices` : 'Incomplete choice estimates';
  if (mode === 'detour') return isNumber(entry?.detourRatio)
    ? `${entry.detourRatio.toFixed(2)}× modeled / direct time` : 'Incomplete paired estimates';
  return formatMinutes(entry?.minutes, entry?.status);
}
