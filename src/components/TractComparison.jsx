import { isNumber } from '../lib/laAnalysis';
export default function TractComparison({metrics,group,selectedId,onSelect}) {
  const points=metrics.filter(m=>isNumber(m[group].minutes)&&isNumber(m[group].directMinutes));
  const max=Math.max(10,Math.ceil(points.reduce((v,m)=>Math.max(v,m[group].minutes,m[group].directMinutes),0)/10)*10);
  const plot={left:52,top:20,width:490,height:222};
  const sx=x=>plot.left+x/max*plot.width,sy=y=>plot.top+plot.height-y/max*plot.height;
  const ticks=Array.from({length:6},(_,i)=>i*max/5);
  const selected=points.find(p=>p.id===selectedId);
  return <section className="la-comparison" aria-labelledby="comparison-title">
    <div className="la-section-title"><div><span className="la-eyebrow">PRIMARY VISUALIZATION CHALLENGE</span><h2 id="comparison-title">A nearby store can still be a longer walk.</h2></div><span className="la-dot-key"><i/> One dot = one tract</span></div>
    <p>The same destination, compared two ways. Dots above the diagonal need more time on the modeled pedestrian network than a direct line suggests. Select a tract to inspect its route.</p>
    <svg viewBox="0 0 580 290" role="img" aria-label="Linked scatterplot of tract mean direct walking baseline against modeled network walking time">
      {ticks.map(t=><g key={t}><line x1={sx(t)} x2={sx(t)} y1={plot.top} y2={sy(0)} stroke="#e1e6db"/><line x1={sx(0)} x2={sx(max)} y1={sy(t)} y2={sy(t)} stroke="#e1e6db"/><text x={sx(t)} y={sy(0)+17} textAnchor="middle" fontSize="10" fill="#687b69">{Math.round(t)}</text><text x={sx(0)-10} y={sy(t)+3} textAnchor="end" fontSize="10" fill="#687b69">{Math.round(t)}</text></g>)}
      <line x1={sx(0)} x2={sx(max)} y1={sy(0)} y2={sy(max)} stroke="#9da897" strokeDasharray="4 4"/>
      <text x={sx(max*0.66)} y={sy(max*0.66)+16} fontSize="9" fill="#7c8775">Equal time</text>
      {points.map(m=><circle key={m.id} cx={sx(m[group].directMinutes)} cy={sy(m[group].minutes)} r={m.id===selectedId?5.2:2.7} fill={m.id===selectedId?'#183e2b':m[group].detourRatio>1.8?'#bb7651':'#47816a'} fillOpacity={m.id===selectedId?1:.4} stroke={m.id===selectedId?'#fff':'none'} strokeWidth="1.5" onClick={()=>onSelect(m.id)} style={{cursor:'pointer'}}><title>{m.name}: direct {m[group].directMinutes.toFixed(1)} min; modeled {m[group].minutes.toFixed(1)} min</title></circle>)}
      {selected&&<circle cx={sx(selected[group].directMinutes)} cy={sy(selected[group].minutes)} r="8" stroke="#25472e" strokeWidth="1.1" fill="none" pointerEvents="none"/>}
      <text x={plot.left+plot.width/2} y="282" textAnchor="middle" fontSize="11" fill="#4e6451">Direct-line walking baseline (minutes)</text>
      <text transform={`translate(14 ${plot.top+plot.height/2}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="#4e6451">Modeled network walk (minutes)</text>
    </svg>
    <div className="la-chart-caption"><span>{points.length.toLocaleString()} tracts with complete paired estimates{metrics.length-points.length>0?` · ${(metrics.length-points.length).toLocaleString()} omitted for incomplete estimates`:''}</span><span>Direct lines are a comparison baseline, not walkable paths.</span></div>
  </section>;
}
