import {useMemo} from 'react';
import {ArrowRight} from 'lucide-react';
import {formatMinutes, isNumber} from '../lib/cityAnalysis';
import {mapConstructionEvidence} from '../lib/mapConstructionEvidence';
import './MapConstruction.css';

const count = value => isNumber(value) ? value.toLocaleString('en-US') : '—';
const decimal = (value, digits=1) => isNumber(value) ? value.toLocaleString('en-US', {minimumFractionDigits:digits,maximumFractionDigits:digits}) : '—';
const groupLabel = group => group === 'supermarket' ? 'Supermarkets & large stores' : 'Convenience stores';

export default function MapConstruction({atlas, analysis, group, selectedTractId, selectedOriginId,
  threshold=15, waitSeconds=0, scenarioPending=false, scenarioError=null,
  tractLoading=false, tractError=null, onSelectOrigin, onOpenMethod}) {
  const metric = analysis?.byId?.get(String(selectedTractId));
  const evidence = useMemo(() => mapConstructionEvidence(metric, group), [metric,group]);
  const speed = (atlas?.meta?.speedKph || 4.8) * 1000 / 60;
  const maximumOrigins = atlas?.meta?.originsPerTractMaximum || 5;
  const steps = [
    {title:'Place weighted origins', text:`Assign Census block population to up to ${maximumOrigins} representative locations per tract. Keep several origins to retain local variation rather than use one tract centre.`},
    {title:'Compute mapped walking paths', text:'Check new access segments against available obstacles. Dijkstra searches the permitted pedestrian graph, including accepted origin and store approaches.'},
    {title:'Calculate, then aggregate', text:`Divide path distance by ${decimal(speed,0)} m/min; add ${waitSeconds}s per mapped signal. Find each origin’s nearest included store, then population-weight its tract mean.`},
    {title:'Compose and inspect layers', text:'Tract fills and representative-origin paths share a blue minute scale. In building mode, each numbered route has its own color and the list shows its minutes. Store catchments use a percentage scale.'},
  ];
  const pending = scenarioPending || !analysis?.ready;

  return <section className="fp-construction" id="map-construction" aria-labelledby="map-construction-title">
    <div className="fp-construction-heading"><div><span className="fp-eyebrow">C1 · Computed travel-time map</span><h2 id="map-construction-title">How the map is calculated</h2></div>
      {onOpenMethod && <button type="button" className="fp-construction-method" onClick={onOpenMethod}>Method & assumptions <ArrowRight size={14}/></button>}
    </div>
    <p className="fp-construction-lead">In the walking-time view, inspect up to five representative origins and each origin’s current nearest-store path. Those origin times feed the tract mean; the gold point identifies the selected origin. A selected store’s catchment is a separate, fixed-destination view.</p>
    <ol className="fp-construction-steps">{steps.map((step,index) => <li key={step.title}><span className="fp-construction-number" aria-hidden="true">{String(index + 1).padStart(2,'0')}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></li>)}</ol>
    <p className="fp-construction-assumptions"><strong>Why Census tracts?</strong> The citywide map compares walking access across areas. Block populations determine the weights of representative origins, and several blocks may share one modeled origin. Tract fills show the population-weighted result at the level it was computed. A mean can hide variation within a tract, so the map links it to individual route evidence.</p>
    <p className="fp-construction-assumptions">Routes and summaries are precomputed offline; the browser loads the current scenario and local details. Speed and waiting are assumptions, and signal waits modify stored paths without a new fastest-path search. Geometry checks do not verify public doors or observed walking times.</p>

    <details className="fp-construction-details">
      <summary><span>Inspect the aggregation{metric ? ` · ${metric.name}` : ' for a selected tract'}</span><small>Origins → weights → tract value</small></summary>
      <div className="fp-construction-detail-body" aria-busy={pending || tractLoading}>
        <div className="fp-construction-formulas">
          <div><strong>Tract mean walking time</strong><code>Σ (population weight × nearest time) ÷ Σ population weight</code><span>Calculate each origin’s nearest destination first, rather than averaging store locations.</span></div>
          <div><strong>Access within {threshold} minutes</strong><code>reached population weight ÷ all represented weight</code><span>Unresolved access stays in the denominator; affected coverage is a lower bound.</span></div>
        </div>
        {pending ? <p className="fp-construction-status" role="status">{scenarioError ? 'Current scenario estimates could not be loaded. Retry above the map to inspect its aggregation.' : 'Updating the current scenario. Earlier values are hidden until the new estimates are ready.'}</p>
          : !metric ? <p className="fp-construction-status">Select a tract on the map or the comparison chart to inspect its weighted origins.</p>
          : evidence.state === 'no-population' ? <p className="fp-construction-status">This tract has no represented population. Its mean time and coverage are not assigned a zero value.</p>
          : tractLoading ? <p className="fp-construction-status" role="status">Loading the selected tract’s origin details…</p>
          : tractError ? <p className="fp-construction-status" role="status">Local origin details could not be loaded. The citywide tract summary is still available above the map.</p>
          : evidence.state !== 'ready' ? <p className="fp-construction-status" role="status">Complete local origin weights have not loaded for this tract. No partial table is substituted for its population-weighted calculation.</p>
          : <>
            <div className="fp-construction-selected"><strong>{metric.name}</strong><span>{groupLabel(group)} · {threshold}-minute access budget · {waitSeconds}s per mapped signal</span></div>
            <div className="fp-construction-table-scroll" role="region" aria-label="Selected tract weighted-origin calculation" tabIndex={0}>
              <table className="fp-construction-table"><caption>{evidence.rows.length} origin representatives · {count(evidence.totalWeight)} represented Census {atlas?.meta?.populationVintage || '2020'} population weight</caption>
                <thead><tr><th scope="col">Origin / nearest destination</th><th scope="col">Weight <i>w</i></th><th scope="col">Network time <i>t</i></th><th scope="col">Weight × minutes</th></tr></thead>
                <tbody>{evidence.rows.map(row => <tr key={row.id} className={String(selectedOriginId) === String(row.id) ? 'is-selected' : ''}>
                  <th scope="row"><button type="button" onClick={() => onSelectOrigin?.(row.id)} aria-pressed={String(selectedOriginId) === String(row.id)} disabled={!onSelectOrigin}>Representative {row.index}<span className="fp-construction-origin-action">Inspect route <ArrowRight size={12}/></span></button><span className="fp-construction-store">{row.storeName || (row.minutes === null ? 'Destination not assessed as an exact nearest in this scenario' : 'Nearest included retailer')}</span></th>
                  <td>{count(row.weight)}</td><td>{isNumber(row.minutes) ? `${decimal(row.minutes,2)} min` : formatMinutes(null,row.status)}</td><td>{decimal(row.weightedMinutes)}</td>
                </tr>)}</tbody>
              </table>
            </div>
            <div className="fp-construction-results" aria-live="polite">
              <div><span>Recomputed tract mean</span>{isNumber(evidence.mean) ? <><strong>{decimal(evidence.mean,2)} min</strong><small>{decimal(evidence.numerator)} weighted minutes ÷ {count(evidence.totalWeight)} population weight</small></> : <><strong>Mean withheld</strong><small>{count(evidence.missingWeight)} represented weight has no finite time in this scenario.</small></>}</div>
              <div><span>Access within {threshold} minutes</span><strong>{evidence.unknownWeight > 0 ? '≥ ' : ''}{isNumber(evidence.coverage) ? `${decimal(evidence.coverage * 100)}%` : 'Not assessed'}</strong><small>{count(evidence.reachedWeight)} reached weight ÷ {count(evidence.totalWeight)} total{evidence.unknownWeight > 0 ? ` · ${count(evidence.unknownWeight)} unresolved weight retained` : ''}</small></div>
            </div>
            <p className="fp-construction-rounding">Calculations use unrounded values; labels are rounded. These weights represent Census locations, not observed trips. Selecting a representative highlights its nearest-store path in the walking-time view; C2’s route inspection focuses on that one origin. Individual path times contribute to the weighted mean, which is not itself a single route.</p>
          </>}
      </div>
    </details>
  </section>;
}
