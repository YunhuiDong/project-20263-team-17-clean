import {useEffect, useMemo, useState} from 'react';
import {ArrowRight, Info, X} from 'lucide-react';
import {assetUrl} from '../lib/cityAnalysis';
import {cityInfo} from '../lib/cityConfig';
import {summarizeMethods} from '../lib/methodSummary';
import './MethodologyDialog.css';

const count = value => typeof value === 'number' ? value.toLocaleString('en-US') : 'Not recorded';
const metres = value => typeof value === 'number' ? `${value.toFixed(2)} m` : 'Not recorded';
const date = value => value ? String(value).slice(0, 10) : 'Not recorded';
const research = [
  ['https://doi.org/10.1553/giscience2016_01_s217', 'Graser (2016): obstacles and open-space routing'],
  ['https://doi.org/10.3141/1636-06', 'Virkler (1998): walking and intersection waiting'],
  ['https://doi.org/10.1186/1476-072X-6-4', 'Apparicio et al. (2007): supermarket access measures'],
  ['https://doi.org/10.1186/s12942-017-0105-9', 'Apparicio et al. (2017): distance and aggregation uncertainty'],
];

export default function MethodologyDialog({atlas, onClose}) {
  const city = cityInfo(atlas), meta = atlas.meta || {};
  const [benchmark, setBenchmark] = useState(null);
  const summary = useMemo(() => summarizeMethods(atlas, benchmark), [atlas, benchmark]);
  useEffect(() => {
    const controller = new AbortController();
    setBenchmark(null);
    fetch(assetUrl('benchmark.json', city.id), {signal:controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(value => {if (!controller.signal.aborted) setBenchmark(value);})
      .catch(() => {});
    return () => controller.abort();
  }, [city.id]);
  useEffect(() => {
    const previous = document.activeElement, oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = document.querySelector('.fp-method-dialog');
    dialog?.querySelector('button')?.focus();
    const close = event => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !dialog) return;
      const items = [...dialog.querySelectorAll('button,a[href],input,select,summary,[tabindex="0"]')]
        .filter(item => !item.disabled && item.getClientRects().length > 0);
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault();last?.focus();}
      else if (!event.shiftKey && document.activeElement === last) {event.preventDefault();first?.focus();}
    };
    document.addEventListener('keydown', close);
    return () => {document.body.style.overflow = oldOverflow;document.removeEventListener('keydown', close);previous?.focus();};
  }, [onClose]);
  const sourceList = [...(meta.sources || []), ...(meta.networkSource ? [meta.networkSource] : [])];
  return <div className="fp-dialog-shade" onClick={onClose}>
    <section className="fp-method-dialog fp-method-expanded" role="dialog" aria-modal="true" aria-labelledby="method-title" onClick={event => event.stopPropagation()}>
      <button className="fp-icon-button fp-close" onClick={onClose} aria-label="Close methodology"><X/></button>
      <span className="fp-eyebrow">METHODS & UNCERTAINTY</span>
      <h2 id="method-title">What the map measures</h2>
      <p className="fp-dialog-lead">Estimated walking access across {city.name}{meta.boroughs?.length ? `’s ${meta.boroughs.length} boroughs` : ''}, displayed over {count(summary.tractCount)} Census tracts. The results represent geographic population proxies and included SNAP retailers.</p>
      <div className="fp-method-scope"><Info size={18}/><p>These are model estimates. Building and graph checks establish consistency with the supplied geometry; they do not certify public entrances, observed walking times, or individual accessibility.</p></div>

      <div className="fp-method-sections">
        <article><b>01</b><div><h3>Population origins and source dates</h3>
          <p>{count(summary.originCount)} origins represent {count(summary.representedWeight)} assigned Census {meta.populationVintage || '2020'} population weights. Each populated tract uses up to {summary.originClustersPerTract} spatial clusters. An actual populated-block internal point represents each cluster, and every assigned block contributes its population to the cluster weight. These are not surveyed home entrances or current resident counts.</p>
          <p>{summary.clusterRadiusPopulationWeightedMeanM !== null && <>Population-weighted block-to-proxy separation averages {summary.clusterRadiusPopulationWeightedMeanM.toFixed(1)} m in this source build. </>}Clustering compresses within-tract variation; this radius does not measure travel-time accuracy. {count(summary.noOriginTractCount)} tracts have no residential proxy and remain no-data.</p>
          <p className="fp-method-dates">Snapshot dates (UTC): population geography {meta.populationVintage || '2020'}; SNAP {date(summary.dates.retailers)}; OSM {date(summary.dates.network)}; municipal buildings {date(summary.dates.buildings)}.</p>
        </div></article>
        <article><b>02</b><div><h3>Pedestrian network and building checks</h3>
          <p>Routes use the mapped pedestrian network with way permissions and node barriers. {meta.networkSource?.buildingFootprints ? <>Inside NYC, official building and garage Polygon/MultiPolygon footprints guide checks; closed OSM building ways supplement them outside the city.</> : <>Available OSM building footprints guide the approach checks.</>} Buildings, walls and blocked-node buffers constrain newly introduced origin/store access segments. Existing mapped walking topology, including tunnels and covered ways, is retained; this is not a new free-space routing network around every building.</p>
          <p>Mapped entrance associations are spatial and unverified. When needed, the model infers a building-edge approach or relocates an origin to a disclosed network proxy. The original coordinate and shift remain recorded. For a relocated origin, timing starts at the access proxy; the straight-line shift is not added as a walking segment. A geometry-cleared approach is a hypothesis of access, not proof of a publicly open door.</p>
        </div></article>
        <article><b>03</b><div><h3>C1 computation: network distance to walking time</h3>
          <p>For each retailer group, an offline multi-source Dijkstra search runs on the reversed directed graph. A virtual source connects to eligible store access nodes with their accepted approach distances; tracing predecessors recovers the nearest destination and network path. Add each origin’s accepted approach to obtain its total distance. This computes access through mapped walking connections, rather than drawing a radius or treating every basemap road as an access route.</p>
          <p>Baseline time is the legal shortest-distance network path plus accepted approaches, divided by {summary.speedKph} km/h ({(summary.speedKph * 1000 / 60).toFixed(0)} m/min). The signal scenario adds 0, 15 or 30 seconds per mapped traffic signal to each stored path. Speed and waiting are uncalibrated assumptions; waiting can change the preferred destination among candidates, but does not trigger a new fastest-path search.</p>
          <p>The default {summary.defaultThresholdMinutes}-minute budget is an exploratory comparison setting that makes the two retailer groups comparable on one time scale. It is not an empirically established NYC accessibility cutoff. Test 10, 15, 20 and 30 minutes, and all three waiting settings, before treating a pattern as robust.</p>
          <p>Slope, stair-specific speeds, crowding, live signal phases, opening hours and individual mobility are not modeled. Exact baseline nearest results refer to the retained graph and destinations; sparse alternatives and catchments are complete only through {summary.sparseBudgetMinutes} baseline minutes.</p>
        </div></article>
        <article><b>04</b><div><h3>C1 aggregation: origins to administrative areas</h3>
          <p>Census tracts are the reporting units for comparing walking access across areas. Block populations determine the weights of representative origins. Several blocks can share one routed origin, so individual block shading would imply precision that this model does not estimate. Tract means summarize the represented population and can mask differences within the tract. Inspect a local route to see the access conditions behind a particular trip.</p>
          <p>Calculate each origin’s nearest included retailer first, then take the population-weighted mean for its tract. The minute mean is withheld if any represented origin lacks a finite time. Conditional means over known origins are a different statistic. Zero-population tracts do not receive invented travel values.</p>
          <p>For origin i, baseline time tᵢ = minⱼ dᵢⱼ / 80, with distance in metres and time in minutes. The tract mean is Σ(wᵢ × tᵢ) / Σwᵢ. The map’s calculation panel exposes each selected tract’s weights, times and products so the displayed mean can be checked. One inspected origin path is not a route representing that mean.</p>
          <p>Coverage is the weight of origins reaching an included store within budget, divided by all represented weight. Unknown weights stay in that denominator; when unknown weight is present, the known coverage is a modeled lower bound. A selected store’s catchment uses the same calculation for that store alone, so a tract can be partly reached. The maximum 20 displayed destination paths are representative geometry; they do not determine the computed catchment.</p>
        </div></article>
        <article><b>05</b><div><h3>C1 layers and encodings: overview to local evidence</h3>
          <p>Blue tract fills use ordered five-minute bins of the population-weighted mean, with constant transparency and explicit no-data states. In the walking-time view, the selected tract’s up to five representatives each connect to their current nearest included store. These are the same origin-level times aggregated into its fill value. Selecting an origin highlights its path while retaining the other available nearest-store paths.</p>
          <p>The same six blue time intervals encode both the tract mean and each whole trip’s current time, including accepted approaches and the assumed signal wait. A line has one color for its whole-route total; it does not encode elapsed time along individual segments. Store point color identifies retailer category, the gold point marks the selected origin, orange marks accepted approaches, and red marks a rejected obstacle-intersecting shortcut. These are computed access connections, not observed trip flows.</p>
          <p>Selecting a destination with its catchment enabled switches to that fixed store’s reached-population percentage scale and representative paths. Those paths need not lead to each origin’s nearest store. Turning catchment shading off returns the map to the selected tract’s nearest-store paths and tract measure; the selected destination remains a marked point and a detail record, rather than supplying the route target.</p>
          <p>Muted basemap roads supply context. Computed paths sit above tract fills with dark outlines; buildings and approach detail appear locally rather than covering the city overview. Up to five tract representatives keep the nearest-store explanation bounded. A fixed destination’s budget-filtered path sample is capped at 20 and does not determine its catchment statistics. Legends sit below the canvas so they do not obscure route endpoints. Zoom changes point size and displayed detail, not the analysis or population denominator.</p>
        </div></article>
        <article><b>06</b><div><h3>C2: linked direct–network comparison</h3>
          <p>Direct and network estimates use the same modeled destination for each origin. Direct lines are geometric references, not traversable paths. A network/direct gap alone does not identify its physical cause. A hypothetical closure removes one candidate without simulating demand redistribution.</p>
          <p>Thousands of tract pairs are difficult to compare individually, and overlapping marks can hide large differences. Aligned rows put both estimates on a common minute axis, so endpoint position supports direct time comparison and the connecting segment exposes the gap. Sorting by extra minutes prioritizes absolute walking burdens; sorting by network mean divided by direct mean emphasizes relative detours. The ratio is undefined when the direct mean is zero.</p>
          <p>Pagination preserves all complete pairs, including times above 30 minutes, while missing pairs remain separate. A page-fitted axis makes the visible differences readable, but segment lengths on different pages are not directly comparable; Keep citywide scale provides that comparison with less detail for short trips. Row selection links a tract to individual-origin route evidence. C2’s map inspection focuses on one origin and its matched destination, which remains distinct from the tract average. A time gap identifies a case to inspect rather than proving a building effect.</p>
        </div></article>
      </div>

      <h3>Endpoint uncertainty in this frozen build</h3>
      <p className="fp-method-table-note">Counts below describe modeled records, not measured residents or verified entrances.</p>
      <div className="fp-method-table-wrap"><table className="fp-method-table"><caption>Origin access and conditional shift distribution</caption><tbody>
        <tr><th scope="row">Relocated origins / all origins</th><td>{count(summary.relocatedOriginCount)} / {count(summary.originCount)} ({summary.relocatedOriginFraction === null ? '—' : `${(summary.relocatedOriginFraction * 100).toFixed(1)}%`})</td></tr>
        <tr><th scope="row">Median / 95th-percentile shift</th><td>{metres(summary.relocatedShiftMedianM)} / {metres(summary.relocatedShiftP95M)}</td></tr>
        <tr><th scope="row">Largest shift / origins shifted more than 100 m</th><td>{metres(summary.relocatedShiftMaxM)} / {count(summary.shiftedOver100MCount)}</td></tr>
        <tr><th scope="row">Origins with unresolved access</th><td>{count(summary.unresolvedOriginCount)}</td></tr>
        <tr><th scope="row">Origins disconnected from any included supermarket / convenience store</th><td>{count(summary.disconnectedOriginsByGroup.supermarket)} / {count(summary.disconnectedOriginsByGroup.convenience)}</td></tr>
      </tbody></table></div>
      <p className="fp-method-table-note">Shift statistics include only origins with a positive recorded shift, with one observation per relocated origin. They are unweighted by population. Median and p95 use linear interpolation at (n − 1) × p. An unresolved approach and a resolved origin with no connected destination are different states.</p>
      <div className="fp-method-table-wrap"><table className="fp-method-table"><caption>Store approach status — {count(summary.storeCount)} included destinations</caption><tbody>
        <tr><th scope="row">Inferred building-edge approach</th><td>{count(summary.storeStatusCounts['inferred-building-edge'] || 0)}</td></tr>
        <tr><th scope="row">Geometry-cleared approach</th><td>{count(summary.storeStatusCounts['geometry-cleared-approach'] || 0)}</td></tr>
        <tr><th scope="row">Spatial association with a mapped entrance</th><td>{count(summary.storeStatusCounts['mapped-entrance'] || 0)}</td></tr>
        <tr><th scope="row">Unresolved access</th><td>{count(summary.storeStatusCounts['unresolved-access'] || 0)}</td></tr>
      </tbody></table></div>
      <p className="fp-method-table-note">A resolved status is not measured access accuracy. Longer relocations and inferred entrances can change the modeled nearest store and time; inspect those records and test the assumptions before making stronger claims.</p>

      <h3>What has been checked</h3>
      <p className="fp-method-checks">{count(summary.validation.nearestPathsChecked)} nearest paths were checked; retained approaches have {count(summary.validation.retainedApproachConflicts)} intersections with the tested obstacles. This validates consistency with available inputs, not complete real-world passability.</p>
      {benchmark && summary.validation.referenceMeanAbsoluteDifferenceMinutes !== null ? <p className="fp-method-checks">The bounded Valhalla comparison returned {count(summary.validation.referenceSucceeded)} / {count(summary.validation.referenceAttempted)} pedestrian routes, with a {summary.validation.referenceMeanAbsoluteDifferenceMinutes.toFixed(3)}-minute mean absolute difference using matched modeled endpoints and speed. Both engines use OSM. This is an independent-engine plausibility comparison, not field timing or measured prediction error.</p> : <p className="fp-method-checks">The independent-engine record is available below. Its comparison shares OSM and does not supply observed walking times.</p>}
      <p className="fp-method-checks">No field walking-time observations are supplied. Recommended next checks include high-shift origins, inferred store approaches, and threshold/wait sensitivity; report actual observations separately if collected.</p>

      <div className="fp-method-note"><Info size={20}/><p>Retailer scope: Supermarket + Super Store, versus Convenience Store, in the city plus a 3 km destination buffer. Grocery Store, other source categories and non-SNAP retailers are excluded. This does not represent all bodegas or food shops. The map does not establish food prices, quality, stock, household food insecurity or wheelchair access.</p></div>
      <details className="fp-method-references"><summary>Sources, validation records and research</summary>
        <h3>Source snapshots</h3><ul className="fp-sources">{sourceList.map((source, index) => <li key={index}><a href={source.url || source.dataUrl} target="_blank" rel="noreferrer">{source.name || source.title || 'Data source'} ↗</a>{source.license && <span>{source.license}</span>}</li>)}</ul>
        <h3>Research behind the choices</h3><ul className="fp-sources">{research.map(([url, label]) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{label} ↗</a></li>)}</ul>
        <p className="fp-method-checks">These readings support method choices and uncertainty discussion. Their fitted parameters or intervention effects have not been transferred as NYC time calibration.</p>
        <ul className="fp-sources"><li><a href={assetUrl('validation.json', city.id)} target="_blank" rel="noreferrer">Computational validation record ↗</a></li><li><a href={assetUrl('benchmark.json', city.id)} target="_blank" rel="noreferrer">Independent-engine comparison record ↗</a></li></ul>
      </details>
      <button className="fp-primary-button" onClick={onClose}>Back to the atlas <ArrowRight size={16}/></button>
    </section>
  </div>;
}
