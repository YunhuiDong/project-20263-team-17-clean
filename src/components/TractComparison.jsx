import {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, ChevronLeft, ChevronRight} from 'lucide-react';
import {pairedComparisonKeyboardIndex, pairedComparisonView} from '../lib/pairedComparison';
import './TractComparison.css';

const groupLabel = group => group === 'supermarket' ? 'Supermarkets & large stores' : 'Convenience stores';
const minutes = value => value.toFixed(1);
const extraLabel = value => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(1)}`;

export default function TractComparison({metrics, group, selectedId, selectionToken=0, scenarioLabel='', onSelect, onGroupChange, onInspect, loading=false, loadError=null}) {
  const [sort, setSort] = useState('extra');
  const [page, setPage] = useState(0);
  const [fixedScale, setFixedScale] = useState(false);
  const followedSelection = useRef(null);
  const view = useMemo(() => pairedComparisonView(metrics, group, {sort, page, selectedId}), [metrics, group, sort, page, selectedId]);
  const citywideMaximum = useMemo(() => Math.max(10, Math.ceil(view.paired.reduce((max, row) => Math.max(max, row.directMinutes, row.networkMinutes), 0) / 10) * 10), [view.paired]);
  const maximum = fixedScale ? citywideMaximum : view.maximum;
  const ticks = Array.from({length:5}, (_, i) => i * maximum / 4);
  const position = value => `${100 * value / maximum}%`;
  const selected = view.selected;

  useEffect(() => { setPage(0); }, [group]);
  // Follow a new map selection once; manual pagination still works afterwards.
  useEffect(() => {
    if (!selectionToken) { followedSelection.current = selectedId; return; }
    if (loading || selectedId === followedSelection.current) return;
    if (view.selectedPage !== null) {
      followedSelection.current = selectedId;
      setPage(view.selectedPage);
    } else if (view.selectedIncomplete || selectedId == null) {
      followedSelection.current = selectedId;
    }
  }, [selectedId, selectionToken, view.selectedPage, view.selectedIncomplete, loading]);

  const keyboardSelect = (event, index) => {
    const next = pairedComparisonKeyboardIndex(event.key, index, view.rows.length);
    if (next === null) return;
    event.preventDefault();
    onSelect(view.rows[next].id);
    event.currentTarget.parentElement.querySelectorAll('[data-paired-row]')[next]?.focus();
  };

  return <section className="fp-comparison fp-paired-comparison" aria-labelledby="comparison-title" aria-busy={loading}>
    <div className="fp-section-title">
      <div><span className="fp-eyebrow">C2 · Paired tract comparison</span><h2 id="comparison-title">Where does the walk get longer?</h2></div>
      <span className="fp-paired-unit">One row = one tract</span>
    </div>
    <p className="fp-comparison-description">Compare direct-line and network walking time to the same destinations. The connecting segment shows the extra modeled time. Select a row to link the map and route evidence.</p>
    {scenarioLabel&&<p className="fp-paired-scenario">{scenarioLabel}</p>}
    <div className="fp-paired-controls">
      <label>Destination group<select aria-label="Comparison destination group" value={group} onChange={event => onGroupChange(event.target.value)}>
        <option value="supermarket">Supermarkets & large stores</option><option value="convenience">Convenience stores</option>
      </select></label>
      <label>Largest detours first<select aria-label="Sort paired tracts by" value={sort} onChange={event => {setSort(event.target.value);setPage(0);}}>
        <option value="extra">Extra walking minutes</option><option value="ratio">Network / direct ratio</option>
      </select></label>
    </div>
    <div className="fp-paired-legend" aria-label="Paired comparison legend">
      <span><i className="fp-paired-direct-key"/> Direct baseline</span><span><i className="fp-paired-network-key"/> Network walk</span><span><i className="fp-paired-gap-key"/> Time difference</span>
    </div>
    <p className="fp-paired-scroll-hint">Scroll horizontally to see the full time axis.</p>
    <div className="fp-paired-status" id="paired-comparison-summary" aria-live="polite">
      <strong>{loading ? (loadError ? 'Estimates not loaded' : 'Loading tract estimates…') : `${view.rows.length ? view.rows[0].rank.toLocaleString() : 0}–${view.rows.at(-1)?.rank.toLocaleString() || 0} of ${view.totalCount.toLocaleString()} paired tracts`}</strong>
      {!loading && <span>{view.incompleteCount.toLocaleString()} without complete paired estimates</span>}
    </div>
    {!loading && selected && !view.selectedVisible && <div className="fp-paired-offpage" role="status">
      <span>Selected: <strong>{selected.metric.name}</strong> · rank {selected.rank.toLocaleString()}</span>
      <button type="button" onClick={() => setPage(view.selectedPage)}>Show selected row</button>
    </div>}
    <div className="fp-paired-scroll" role="region" aria-label="Ranked paired walking-time chart" tabIndex={0} aria-describedby="paired-comparison-summary">
      <div className="fp-paired-plot">
        <div className="fp-paired-axis fp-paired-grid" aria-hidden="true">
          <span>Tract / borough</span>
          <div className="fp-paired-track">{ticks.map(tick => <span key={tick} className="fp-paired-tick" style={{left:position(tick)}}>{Number.isInteger(tick) ? tick : tick.toFixed(1)}</span>)}</div>
          <span className="fp-paired-value-heading">Extra min / ratio</span>
        </div>
        <div className="fp-paired-rows" role="group" aria-label={`${groupLabel(group)} sorted by ${sort === 'extra' ? 'extra walking minutes' : 'network to direct ratio'}, descending`}>
          {!loading && view.rows.map((row, index) => <button type="button" key={row.id} data-paired-row={row.id} className={`fp-paired-row fp-paired-grid${row.id === String(selectedId) ? ' is-selected' : ''}`} aria-pressed={row.id === String(selectedId)}
            aria-label={`Rank ${row.rank}. ${row.metric.name}, ${row.metric.feature?.properties?.borough || 'New York City'}. Direct ${minutes(row.directMinutes)} minutes, network ${minutes(row.networkMinutes)} minutes, ${extraLabel(row.extraMinutes)} extra minutes, ${row.ratio === null ? 'ratio undefined for a zero direct baseline' : `${row.ratio.toFixed(2)} times the direct time`}. Select tract.`}
            onClick={() => onSelect(row.id)} onKeyDown={event => keyboardSelect(event, index)}>
            <span className="fp-paired-label"><span className="fp-paired-rank">{row.rank}</span><span><strong>{row.metric.name.replace(/^Census tract /i, 'Tract ')}</strong><small>{row.metric.feature?.properties?.borough || 'New York City'}</small></span></span>
            <span className="fp-paired-track" aria-hidden="true">
              {ticks.map(tick => <i className="fp-paired-gridline" key={tick} style={{left:position(tick)}}/>)}
              <i className="fp-paired-segment" style={{left:position(Math.min(row.directMinutes, row.networkMinutes)), width:position(Math.abs(row.extraMinutes))}}/>
              <i className="fp-paired-endpoint is-direct" style={{left:position(row.directMinutes)}}/>
              <i className="fp-paired-endpoint is-network" style={{left:position(row.networkMinutes)}}/>
            </span>
            <span className="fp-paired-value"><strong>{extraLabel(row.extraMinutes)} <small>min</small></strong><span>{row.ratio === null ? 'Ratio undefined' : `${row.ratio.toFixed(2)}×`}</span></span>
            <span className="fp-paired-row-tooltip" aria-hidden="true">{minutes(row.directMinutes)} min direct → {minutes(row.networkMinutes)} min network</span>
          </button>)}
          {(loading || !view.rows.length) && <div className="fp-paired-empty">{loading ? (loadError ? 'Current scenario could not be loaded. Use Try again above the map.' : 'Loading paired estimates for the current scenario…') : 'No complete paired estimates for this destination group.'}</div>}
        </div>
      </div>
    </div>
    <div className="fp-paired-axis-note"><span>Walking time (minutes) · {fixedScale ? 'same citywide scale across pages' : 'scale fitted to this page'}</span><label><input type="checkbox" checked={fixedScale} onChange={event => setFixedScale(event.target.checked)}/> Keep citywide scale</label></div>
    <div className="fp-paired-pagination" aria-label="Paired tract pages">
      <button type="button" onClick={() => setPage(0)} disabled={loading || view.currentPage === 0}>Largest detours</button>
      <div><button type="button" aria-label="Previous paired tracts" onClick={() => setPage(view.currentPage - 1)} disabled={loading || view.currentPage === 0}><ChevronLeft size={15}/></button><span>Page {view.pageCount ? view.currentPage + 1 : 0} / {view.pageCount}</span><button type="button" aria-label="Next paired tracts" onClick={() => setPage(view.currentPage + 1)} disabled={loading || view.currentPage + 1 >= view.pageCount}><ChevronRight size={15}/></button></div>
    </div>
    <div className="fp-paired-selection" aria-live="polite">
      {loading ? <span>{loadError ? 'Current estimates could not be loaded.' : 'Updating paired estimates…'}</span> : selected ? <>
        <div><strong>{selected.metric.name}</strong><span>{minutes(selected.directMinutes)} min direct <span aria-hidden="true">→</span> {minutes(selected.networkMinutes)} min network · {extraLabel(selected.extraMinutes)} extra min</span></div>
        <button type="button" onClick={() => onInspect(selected.id)}>Inspect on map <ArrowRight size={15}/></button>
      </> : <span>{view.selectedIncomplete ? 'The selected tract has no complete pair for this scenario. Its available evidence remains on the map.' : 'Select a row to inspect its tract, origin representatives and route details.'}</span>}
    </div>
    <p className="fp-paired-footnote">Population-weighted tract means, not individual trips. The direct baseline uses each origin’s network-selected destination. All complete estimates remain available, including times above 30 minutes. Sorting and pagination do not change the walking budget.</p>
  </section>;
}
