import {isNumber} from '../lib/cityAnalysis';
const groups=[['supermarket','Supermarkets & large stores','#156952'],['convenience','Convenience stores','#cb6847']];
const percentage=summary=>isNumber(summary.coverage)?`${summary.unknownWeight>0?'≥':''}${(summary.coverage*100).toFixed(1)}%`:'Not assessed';
export default function BoroughComparison({boroughs,threshold,waitSeconds,hasClosure}){
  if(!boroughs.length)return null;
  const plot={left:135,top:25,width:510,rowHeight:48},height=boroughs.length*plot.rowHeight+60;
  return <section className="fp-borough-comparison" aria-labelledby="borough-comparison-title">
    <div className="fp-section-title"><div><span className="fp-eyebrow">COMPARE DESTINATION GROUPS</span><h2 id="borough-comparison-title">Supermarkets and convenience stores</h2></div><span className="fp-borough-scenario">{threshold}-minute budget · {waitSeconds}s per mapped signal{hasClosure?' · one destination excluded':''}</span></div>
    <p>Compare both groups within each borough using the same represented 2020 population weights.</p>
    <div className="fp-borough-key">{groups.map(([id,label,color])=><span key={id}><i style={{background:color}}/>{label}</span>)}</div>
    <svg viewBox={`0 0 740 ${height}`} role="img" aria-label={`Paired borough access shares for supermarkets and convenience stores within ${threshold} modeled minutes. Exact values are available in the accompanying table.`}>
      {[0,25,50,75,100].map(t=><g key={t}><line x1={plot.left+t/100*plot.width} x2={plot.left+t/100*plot.width} y1={plot.top-8} y2={height-30} stroke="#e2e7dc"/><text x={plot.left+t/100*plot.width} y={height-10} textAnchor="middle" fill="#75816f" fontSize="10">{t}%</text></g>)}
      {boroughs.map((b,index)=><g key={b.borough}><text x="120" y={plot.top+index*plot.rowHeight+16} textAnchor="end" fill="#4c6648" fontSize="12">{b.borough}</text>{groups.map(([group,label,color],offset)=>{
        const summary=b[group],y=plot.top+index*plot.rowHeight+offset*16,value=isNumber(summary.coverage)?summary.coverage:0;
        return <g key={group}><rect x={plot.left} y={y} width={value*plot.width} height="11" rx="2" fill={color}/><text x={plot.left+value*plot.width+7} y={y+9} fill={color} fontSize="10">{percentage(summary)}</text><title>{b.borough}, {label}: {percentage(summary)}; {summary.unknownWeight.toLocaleString()} unknown population weight</title></g>;
      })}</g>)}
    </svg>
    <table className="fp-borough-table"><caption className="visually-hidden">Modeled {threshold}-minute borough coverage, {waitSeconds} seconds per mapped signal</caption><thead><tr><th scope="col">Borough</th><th scope="col">Supermarkets</th><th scope="col">Convenience</th></tr></thead><tbody>{boroughs.map(b=><tr key={b.borough}><th scope="row">{b.borough}<small>{b.totalWeight.toLocaleString()} represented weight</small></th>{groups.map(([group])=><td key={group}>{percentage(b[group])}<small>{b[group].unknownWeight.toLocaleString()} unknown weight</small></td>)}</tr>)}</tbody></table>
    <div className="fp-chart-caption"><span>Unknown access remains in each borough’s denominator. ≥ indicates a modeled lower bound.</span><span>Included SNAP categories only; Grocery Store and other retailer classes are excluded.</span></div>
  </section>;
}
