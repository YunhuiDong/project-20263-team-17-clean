import test from 'node:test';
import assert from 'node:assert/strict';
import {TIME_COLORS, encodingBin, mapLegend, tractColor} from '../src/lib/mapEncoding.js';

test('tract minute classes have explicit lower-inclusive boundaries', () => {
  assert.deepEqual([0,4.99,5,10,15,20,25,300].map(v => encodingBin(v,'time')), [0,0,1,2,3,4,5,5]);
  assert.deepEqual(mapLegend('time').map(d=>d.label), ['0–<5','5–<10','10–<15','15–<20','20–<25','25+']);
});
test('tract time darkness is ordered and budget cannot alter its quantitative encoding', () => {
  const luminance = color => color.reduce((sum,c,i) => sum+c*[.2126,.7152,.0722][i],0);
  TIME_COLORS.slice(1).forEach((color,index)=>assert.ok(luminance(color)<luminance(TIME_COLORS[index])));
  const metric={supermarket:{status:'ok',minutes:18}};
  assert.deepEqual(tractColor(metric,'supermarket','time',10), tractColor(metric,'supermarket','time',30));
  assert.deepEqual(tractColor(metric,'supermarket','time',15).slice(0,3), mapLegend('time')[3].color);
});
test('a censored mean is unavailable rather than a known high-time class', () => {
  const censored={supermarket:{status:'over-budget',minutes:null}};
  const partial={supermarket:{status:'partial',minutes:null}};
  assert.deepEqual(tractColor(censored,'supermarket','time',15), tractColor(partial,'supermarket','time',15));
  assert.notDeepEqual(tractColor(censored,'supermarket','time',15).slice(0,3), TIME_COLORS[5]);
});
