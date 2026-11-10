import {useCallback, useEffect, useState} from 'react';
import {jsonResources} from './jsonResource';

/** URL-keyed state prevents one render of stale paths or estimates after selection. */
export function useJSONResource(url) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({url: null, attempt: 0, data: null, error: null});
  useEffect(() => {
    if (!url) return;
    let active = true;
    const resource = jsonResources.acquire(url);
    resource.promise.then(data => {
      if (active) setState({url, attempt, data, error: null});
    }).catch(error => {
      if (active && error.name !== 'AbortError') setState({url, attempt, data: null, error: error.message});
    });
    return () => { active = false; resource.release(); };
  }, [url, attempt]);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  if (!url) return {data: null, loading: false, error: null, retry};
  const current = state.url === url && state.attempt === attempt ? state : null;
  const data = current?.data || jsonResources.peek(url) || null;
  return {data, loading: !data && !current?.error, error: data ? null : current?.error || null, retry};
}
