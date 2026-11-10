import test from 'node:test';
import assert from 'node:assert/strict';
import {pairedComparisonView, pairedComparisonKeyboardIndex} from '../src/lib/pairedComparison.js';

const metric = (id, direct, network) => ({id, name: `Tract ${id}`,
  supermarket: {minutes: network, directMinutes: direct}});

test('paired ranking compares added minutes by default, preserves negative gaps and ties deterministically', () => {
  const metrics = [metric('b', 3, 9), metric('a', 10, 16), metric('far', 50, 93.78), metric('shorter', 9, 8)];
  const original = structuredClone(metrics);
  const view = pairedComparisonView(metrics, 'supermarket');
  assert.deepEqual(view.rows.map(row => row.id), ['far', 'a', 'b', 'shorter']);
  assert.deepEqual(view.rows.map(row => row.rank), [1, 2, 3, 4]);
  assert.equal(view.rows[3].extraMinutes, -1);
  assert.equal(view.maximum, 100);
  assert.deepEqual(metrics, original);
  assert.equal(view.rows[1].metric, metrics[1]);
});

test('ratio ranking is independently computed and keeps zero baselines explicit without infinite ratios', () => {
  const metrics = [metric('extra', 10, 19), metric('ratio', 1, 5), metric('zero-positive', 0, 3),
    metric('zero-zero', 0, 0), metric('zero-network', 3, 0)];
  const view = pairedComparisonView(metrics, 'supermarket', {sort: 'ratio'});
  assert.deepEqual(view.rows.map(row => row.id), ['ratio', 'extra', 'zero-network', 'zero-positive', 'zero-zero']);
  assert.equal(view.rows[0].ratio, 5);
  assert.equal(view.rows[2].ratio, 0);
  assert.equal(view.rows[3].ratio, null);
  assert.equal(view.rows[4].ratio, null);
  assert.equal(view.totalCount, 5);
  const overflow = pairedComparisonView([metric('huge-ratio', Number.MIN_VALUE, 1)], 'supermarket');
  assert.equal(overflow.rows[0].ratio, null);
});

test('pagination keeps every complete pair and preserves a map selection outside the visible page', () => {
  const metrics = Array.from({length: 26}, (_, index) => metric(String(index).padStart(2, '0'), 1, 40 - index));
  const first = pairedComparisonView(metrics, 'supermarket', {selectedId: '25'});
  assert.equal(first.pageCount, 3);
  assert.equal(first.rows.length, 12);
  assert.equal(first.selected.rank, 26);
  assert.equal(first.selected.index, 25);
  assert.equal(first.selectedPage, 2);
  assert.equal(first.selectedVisible, false);
  assert.equal(first.tabStopId, '00');
  const last = pairedComparisonView(metrics, 'supermarket', {page: first.selectedPage, selectedId: '25'});
  assert.deepEqual(last.rows.map(row => row.id), ['24', '25']);
  assert.equal(last.selectedVisible, true);
  assert.equal(last.tabStopId, '25');
  assert.equal(last.maximum, 20);
  assert.equal(first.maximum, 40);
  const ids = Array.from({length: first.pageCount}, (_, page) =>
    pairedComparisonView(metrics, 'supermarket', {page}).rows.map(row => row.id)).flat();
  assert.equal(new Set(ids).size, metrics.length);
  assert.equal(first.rows[0].networkMinutes, 40);
  assert.deepEqual(pairedComparisonView(metrics, 'supermarket', {page: 999}).rows, last.rows);
  assert.equal(pairedComparisonView(metrics, 'supermarket', {page: -3}).currentPage, 0);
  assert.equal(pairedComparisonView(metrics, 'supermarket', {page: Infinity}).currentPage, 2);
});

test('missing pairs stay separate from zero-valued pairs and an incomplete selected tract remains explicit', () => {
  const metrics = [metric('zero', 0, 0), metric('missing', null, 5), metric('network-missing', 2, null),
    metric('negative', -1, 5), metric('infinite', 1, Infinity), metric('nan', NaN, 2)];
  const view = pairedComparisonView(metrics, 'supermarket', {selectedId: 'missing'});
  assert.equal(view.totalCount, 1);
  assert.equal(view.incompleteCount, 5);
  assert.equal(view.rows[0].id, 'zero');
  assert.equal(view.selectedIncomplete, true);
  assert.equal(view.selected, null);
  assert.equal(view.selectedPage, null);
  assert.equal(view.maximum, 10);
  assert.equal(pairedComparisonView(metrics, 'supermarket', {selectedId: 'absent'}).selectedIncomplete, false);
});

test('empty or unavailable groups have a usable axis, no phantom rows, and clamped pagination', () => {
  for (const metrics of [[], [metric('supermarket-only', 3, 7)]]) {
    const view = pairedComparisonView(metrics, 'convenience', {page: 8});
    assert.equal(view.maximum, 10);
    assert.equal(view.pageCount, 0);
    assert.equal(view.currentPage, 0);
    assert.equal(view.totalCount, 0);
    assert.equal(view.incompleteCount, metrics.length);
    assert.equal(view.selectedVisible, false);
    assert.equal(view.tabStopId, null);
  }
});

test('paired-row keyboard navigation traverses only visible rows and handles an empty page', () => {
  assert.equal(pairedComparisonKeyboardIndex('ArrowLeft', 0, 3), 2);
  assert.equal(pairedComparisonKeyboardIndex('ArrowRight', 2, 3), 0);
  assert.equal(pairedComparisonKeyboardIndex('Home', 2, 3), 0);
  assert.equal(pairedComparisonKeyboardIndex('End', 0, 3), 2);
  assert.equal(pairedComparisonKeyboardIndex('ArrowDown', 0, 1), 0);
  assert.equal(pairedComparisonKeyboardIndex('Escape', 0, 3), null);
  assert.equal(pairedComparisonKeyboardIndex('End', 0, 0), null);
});
