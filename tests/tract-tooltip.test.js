import test from 'node:test';
import assert from 'node:assert/strict';
import {tractTooltipValue} from '../src/lib/tractTooltip.js';

test('the hovered tract reports the quantity actually encoded by the active map',()=>{
  const metric={minutes:4.4,choices:0,detourRatio:1.75,status:'ok'};
  assert.equal(tractTooltipValue(metric,'time'),'4.4 min');
  assert.equal(tractTooltipValue(metric,'choices'),'0.0 mean nearby choices');
  assert.equal(tractTooltipValue(metric,'detour'),'1.75× modeled / direct time');
  assert.equal(tractTooltipValue({minutes:null,status:'partial'},'time'),'Mixed / incomplete routes');
  assert.equal(tractTooltipValue({},'choices'),'Incomplete choice estimates');
  assert.equal(tractTooltipValue({},'detour'),'Incomplete paired estimates');
});
