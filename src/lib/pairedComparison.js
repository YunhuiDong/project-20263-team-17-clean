/** Ranked paired estimates are a display view; they never change routing budgets. */
const validMinutes = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const compareIds = (a, b) => a.id === b.id ? 0 : a.id < b.id ? -1 : 1;

export function pairedComparisonView(metrics, group, {
  sort = 'extra', page = 0, pageSize = 12, selectedId = null,
} = {}) {
  const source = Array.isArray(metrics) ? metrics : [];
  const paired = source
    .filter(metric => validMinutes(metric[group]?.minutes) && validMinutes(metric[group]?.directMinutes))
    .map(metric => {
      const directMinutes = metric[group].directMinutes;
      const networkMinutes = metric[group].minutes;
      const ratio = directMinutes > 0 ? networkMinutes / directMinutes : null;
      return {id: String(metric.id), metric, directMinutes, networkMinutes,
        extraMinutes: networkMinutes - directMinutes,
        ratio: Number.isFinite(ratio) ? ratio : null};
    })
    .sort((a, b) => {
      if (sort === 'ratio') {
        if (a.ratio === null && b.ratio !== null) return 1;
        if (b.ratio === null && a.ratio !== null) return -1;
        return (a.ratio !== null && b.ratio !== null ? b.ratio - a.ratio : 0) || compareIds(a, b);
      }
      return b.extraMinutes - a.extraMinutes || compareIds(a, b);
    })
    .map((row, index) => ({...row, rank: index + 1, index}));
  const size = Number.isFinite(pageSize) && pageSize >= 1 ? Math.floor(pageSize) : 12;
  const pageCount = Math.ceil(paired.length / size);
  const requestedPage = Number.isNaN(page) ? 0 : Math.floor(Number(page) || 0);
  const currentPage = Math.max(0, Math.min(Math.max(0, pageCount - 1), requestedPage));
  const rows = paired.slice(currentPage * size, (currentPage + 1) * size);
  const selectionId = selectedId === null || selectedId === undefined ? null : String(selectedId);
  const selected = selectionId === null ? null : paired.find(row => row.id === selectionId) || null;
  const selectedVisible = Boolean(selected && rows.some(row => row.id === selectionId));
  const largestEndpoint = rows.reduce((maximum, row) => Math.max(maximum, row.directMinutes, row.networkMinutes), 0);
  const maximum = Math.max(10, Math.ceil(largestEndpoint / 10) * 10);
  return {paired, rows, currentPage, pageCount, totalCount: paired.length,
    incompleteCount: source.length - paired.length, selected,
    selectedIncomplete: selectionId !== null && !selected && source.some(metric => String(metric.id) === selectionId),
    selectedPage: selected ? Math.floor(selected.index / size) : null,
    selectedVisible, maximum,
    tabStopId: selectedVisible ? selected.id : rows[0]?.id || null};
}

export function pairedComparisonKeyboardIndex(key, index, length) {
  if (!length) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[key];
  return step ? (index + step + length) % length : null;
}
