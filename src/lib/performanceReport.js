/** Opt-in local measurements; normal visits do not log or send telemetry. */
export function reportPerformance(event, measurement) {
  if (new URLSearchParams(window.location.search).get('perf') !== '1') return;
  const resources = performance.getEntriesByType('resource').filter(entry => entry.name.includes('/data/')).map(entry => ({
    name:entry.name, decodedBodySize:entry.decodedBodySize, encodedBodySize:entry.encodedBodySize,
    transferSize:entry.transferSize, duration:entry.duration, startTime:entry.startTime, responseEnd:entry.responseEnd,
  }));
  console.info('[foodprint-performance]'+JSON.stringify({event,measurement:{name:measurement.name,startTime:measurement.startTime,duration:measurement.duration},resources,
    userAgent:navigator.userAgent,viewport:{width:window.innerWidth,height:window.innerHeight,devicePixelRatio:window.devicePixelRatio}}));
}
