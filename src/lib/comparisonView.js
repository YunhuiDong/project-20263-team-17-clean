/** Display windows never alter the paired estimates or the reachability budget. */
export const COMPARISON_FOCUS_MAX = 30;

const validMinutes = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function comparisonView(metrics, group, {range = 'focus', selectedId = null} = {}) {
  const paired = metrics.filter(metric => validMinutes(metric[group]?.minutes) && validMinutes(metric[group]?.directMinutes));
  const fullMaximum = Math.max(10, Math.ceil(paired.reduce((maximum, metric) => Math.max(maximum,
    metric[group].minutes, metric[group].directMinutes), 0) / 10) * 10);
  const maximum = range === 'all' ? fullMaximum : COMPARISON_FOCUS_MAX;
  const points = paired.filter(metric => metric[group].minutes <= maximum && metric[group].directMinutes <= maximum);
  const selected = paired.find(metric => metric.id === selectedId) || null;
  const selectedVisible = Boolean(selected && points.some(metric => metric.id === selectedId));
  return {paired, points, maximum, fullMaximum, incompleteCount: metrics.length - paired.length,
    outsideCount: paired.length - points.length, selected, selectedVisible,
    selectedIncomplete: !selected && metrics.some(metric => metric.id === selectedId),
    tabStopId: points.find(metric => metric.id === selectedId)?.id || points[0]?.id || null};
}

export function comparisonKeyboardIndex(key, index, length) {
  if (!length) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[key];
  return step ? (index + step + length) % length : null;
}
