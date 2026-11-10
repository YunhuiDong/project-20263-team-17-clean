import {useMemo, useState} from 'react';
import {comparisonKeyboardIndex, comparisonView} from '../lib/comparisonView';
import './TractComparison.css';

export default function TractComparison({metrics,group,selectedId,onSelect,loading=false,loadError=null}) {
  const [range,setRange]=useState('focus');
  const view=useMemo(()=>comparisonView(metrics,group,{range,selectedId}),[metrics,group,range,selectedId]);
  const {points,maximum,selected}=view;
  const plot={left:60,top:20,width:490,height:260};
  const sx=x=>plot.left+x/maximum*plot.width,sy=y=>plot.top+plot.height-y/maximum*plot.height;
  const tickCount=range==='focus'?6:5;
  const ticks=Array.from({length:tickCount+1},(_,i)=>i*maximum/tickCount);
  const formatTick=value=>Number.isInteger(value)?value:value.toFixed(1);
  const keyboardSelect=(event,index)=>{
    if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(points[index].id);return;}
    const next=comparisonKeyboardIndex(event.key,index,points.length);
    if(next===null)return;
    event.preventDefault();onSelect(points[next].id);
    event.currentTarget.ownerSVGElement.querySelectorAll('[data-tract-point]')[next]?.focus();
  };
  return <section className="fp-comparison" aria-labelledby="comparison-title">
    <div className="fp-section-title"><h2 id="comparison-title">Direct-line baseline vs. network walk</h2><span className="fp-dot-key"><i/> One dot = one tract</span></div>
    <p className="fp-comparison-description">Population-weighted tract estimates for the same destinations. Points above the diagonal indicate a longer network walk. Select a tract to inspect its route.</p>
    <div className="fp-comparison-tools">
      <div className="fp-comparison-range" role="group" aria-label="Comparison display range">
        <button type="button" aria-pressed={range==='focus'} onClick={()=>setRange('focus')}>Focus: 0–30 min</button>
        <button type="button" aria-pressed={range==='all'} onClick={()=>setRange('all')}>Full range</button>
      </div>
      <span>Display range only · walking budget stays unchanged</span>
    </div>
    <div className="fp-comparison-window" id="comparison-window-summary" aria-live="polite">
      <strong>{loading?(loadError?'Estimates not loaded':'Loading tract estimates…'):`${points.length.toLocaleString()} shown`}</strong>
      {!loading&&<><span>{view.outsideCount.toLocaleString()} outside {range==='focus'?'the 0–30 min window':'the displayed range'}</span><span>{view.incompleteCount.toLocaleString()} without complete paired estimates</span></>}
    </div>
    {selected&&!view.selectedVisible&&<div className="fp-comparison-outside" role="status">
      <span><strong>{selected.name}</strong> is outside this window: {selected[group].directMinutes.toFixed(1)} min direct, {selected[group].minutes.toFixed(1)} min network.</span>
      <button type="button" onClick={()=>setRange('all')}>Show selected tract in full range</button>
    </div>}
    <svg viewBox="0 0 590 330" role="group" aria-label={`Linked direct versus network walking-time scatterplot, both axes 0 to ${maximum} minutes. Use arrow keys between visible tract points.`} aria-describedby="comparison-window-summary">
      {ticks.map(t=><g key={t}><line x1={sx(t)} x2={sx(t)} y1={plot.top} y2={sy(0)} stroke="#e2e6e9"/><line x1={sx(0)} x2={sx(maximum)} y1={sy(t)} y2={sy(t)} stroke="#e2e6e9"/><text className="fp-comparison-tick" x={sx(t)} y={sy(0)+19} textAnchor="middle">{formatTick(t)}</text><text className="fp-comparison-tick" x={sx(0)-10} y={sy(t)+4} textAnchor="end">{formatTick(t)}</text></g>)}
      <line x1={sx(0)} x2={sx(maximum)} y1={sy(0)} y2={sy(maximum)} stroke="#737d87" strokeWidth="1.2" strokeDasharray="5 4"/>
      <text className="fp-comparison-equal" x={sx(maximum*.66)} y={sy(maximum*.66)+19}>Equal time</text>
      {points.map((m,index)=><circle key={m.id} data-tract-point role="button" tabIndex={m.id===view.tabStopId?0:-1} aria-label={`${m.name}: direct ${m[group].directMinutes.toFixed(1)} minutes, modeled ${m[group].minutes.toFixed(1)} minutes. Select tract.`} onKeyDown={event=>keyboardSelect(event,index)} cx={sx(m[group].directMinutes)} cy={sy(m[group].minutes)} r={m.id===selectedId?5.4:2.4} fill={m.id===selectedId?'#183e2b':m[group].detourRatio>1.8?'#a95c34':'#26725b'} fillOpacity={m.id===selectedId?1:.45} stroke={m.id===selectedId?'#fff':'none'} strokeWidth="1.5" onClick={()=>onSelect(m.id)} style={{cursor:'pointer'}}><title>{m.name}: direct {m[group].directMinutes.toFixed(1)} min; modeled {m[group].minutes.toFixed(1)} min</title></circle>)}
      {view.selectedVisible&&<circle cx={sx(selected[group].directMinutes)} cy={sy(selected[group].minutes)} r="8.5" stroke="#25472e" strokeWidth="1.3" fill="none" pointerEvents="none"/>}
      {!points.length&&<text className="fp-comparison-empty" x={sx(maximum/2)} y={sy(maximum/2)} textAnchor="middle">{loading?(loadError?'Current scenario could not be loaded':'Loading current scenario…'):view.paired.length?'No paired estimates in this window':'No complete paired estimates'}.</text>}
      <text className="fp-comparison-axis" x={plot.left+plot.width/2} y="323" textAnchor="middle">Direct-line walking baseline (minutes)</text>
      <text className="fp-comparison-axis" transform={`translate(15 ${plot.top+plot.height/2}) rotate(-90)`} textAnchor="middle">Modeled network walk (minutes)</text>
    </svg>
    <div className="fp-comparison-colors"><span><i/> Other complete pairs</span><span><i/> Network/direct &gt;1.8×</span></div>
    <div className="fp-comparison-selection" aria-live="polite">{loading?(loadError?'Current scenario estimates could not be loaded.':'Current scenario estimates are loading.') :selected?<><strong>{selected.name}</strong><span>{selected[group].directMinutes.toFixed(1)} min direct → {selected[group].minutes.toFixed(1)} min network</span><span>{(selected[group].minutes-selected[group].directMinutes).toFixed(1)} additional modeled minutes</span></>:view.selectedIncomplete?'Selected tract has incomplete paired estimates. Its access details remain available on the map.':'Select a dot to link the comparison with the map and route evidence.'}</div>
    <div className="fp-chart-caption fp-comparison-caption"><span>{view.paired.length.toLocaleString()} complete pairs in total. Windowed points remain available in Full range.</span><span>Direct lines are a comparison baseline, not walkable paths.</span></div>
  </section>;
}
