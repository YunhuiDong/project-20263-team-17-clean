import test from 'node:test';
import assert from 'node:assert/strict';
import {
  catchmentBin, catchmentColor, catchmentLegend, catchmentState,
  CATCHMENT_NO_ORIGINS, CATCHMENT_NOT_ASSESSED,
} from '../src/lib/mapEncoding.js';

const populated = share => ({originCount: 2, totalWeight: 100, catchmentShare: share});

test('catchment coverage bins include their exact percentage boundaries and preserve a separate zero', () => {
  for (const [share, expected] of [[0,0], [.00001,1], [.25,1], [.25001,2], [.5,2], [.50001,3], [.75,3], [.75001,4], [1,4]]) {
    assert.equal(catchmentBin(share), expected, String(share));
  }
  for (const invalid of [undefined, null, NaN, Infinity, -.1, 1.01, '0.5']) assert.equal(catchmentBin(invalid), null);
});

test('catchment map fills exactly match the displayed group scale without alpha blending another measure', () => {
  for (const group of ['supermarket', 'convenience']) {
    const legend = catchmentLegend(group);
    assert.deepEqual(legend.map(item => item.label), ['0%', '>0–25%', '>25–50%', '>50–75%', '>75–100%']);
    for (const [index, share] of [0,.125,.375,.625,.875].entries()) {
      assert.deepEqual(catchmentColor(populated(share), group), [...legend[index].color, 255]);
    }
    assert.notDeepEqual(legend[0].color, legend[4].color);
  }
  assert.notDeepEqual(catchmentColor(populated(1), 'supermarket'), catchmentColor(populated(1), 'convenience'));
});

test('zero modeled catchment, no population and unassessed access are visually distinct', () => {
  const zero = catchmentColor(populated(0), 'supermarket');
  assert.notDeepEqual(zero, CATCHMENT_NO_ORIGINS);
  assert.notDeepEqual(zero, CATCHMENT_NOT_ASSESSED);
  assert.notDeepEqual(CATCHMENT_NO_ORIGINS, CATCHMENT_NOT_ASSESSED);
  assert.deepEqual(catchmentColor({originCount:0,totalWeight:0,catchmentShare:0}, 'supermarket'), CATCHMENT_NO_ORIGINS);
  assert.deepEqual(catchmentColor(populated(undefined), 'supermarket'), CATCHMENT_NOT_ASSESSED);
  assert.deepEqual(catchmentColor(populated(0), 'supermarket', 'unassessed'), CATCHMENT_NOT_ASSESSED);
  assert.deepEqual(catchmentColor(populated(0), 'supermarket', 'unavailable'), CATCHMENT_NOT_ASSESSED);
});

test('small catchment legend labels retain at least 4.5 to 1 text contrast in both palettes', () => {
  const luminance = rgb => rgb.map(v => v/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
    .reduce((sum,v,i) => sum + v*[.2126,.7152,.0722][i], 0);
  for (const group of ['supermarket','convenience']) for (const bin of catchmentLegend(group)) {
    const a=luminance(bin.color),b=luminance(bin.darkText?[24,42,32]:[255,255,255]);
    assert((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5, `${group} ${bin.label}`);
  }
});

test('destination and layer state prevent unresolved or excluded shops from receiving a percentage scale', () => {
  const modeled = {id:'s',routingStatus:'ok',connectorStatus:'geometry-cleared-approach'};
  assert.equal(catchmentState(modeled, true), 'active');
  assert.equal(catchmentState({...modeled,connectorStatus:'inferred-building-edge'}, true), 'active');
  assert.equal(catchmentState({...modeled,connectorStatus:'mapped-entrance'}, true), 'active');
  assert.equal(catchmentState(modeled, false), 'hidden');
  assert.equal(catchmentState(null, true), 'hidden');
  assert.equal(catchmentState(modeled, true, 's'), 'unavailable');
  assert.equal(catchmentState({...modeled,routingStatus:'unresolved-access'}, true), 'unassessed');
  assert.equal(catchmentState({...modeled,routingStatus:'unresolved-access'}, true, 's'), 'unavailable');
  assert.equal(catchmentState({...modeled,connectorStatus:'unverified-connector'}, true), 'unassessed');
  assert.equal(catchmentState({id:'missing'}, true), 'unassessed');
});
