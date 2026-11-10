/** A small, shared cache for the overview, scenarios and selected local details. */
export function createJSONResourceCache(fetcher = (...args) => fetch(...args), maximumEntries = 64) {
  const entries = new Map();
  function trim() {
    for (const [key, entry] of entries) {
      if (entries.size <= maximumEntries) break;
      if (entry.data !== undefined && !entry.users) entries.delete(key);
    }
  }
  return {
    peek(url) { return entries.get(url)?.data; },
    acquire(url) {
      let entry = entries.get(url);
      if (!entry) {
        const controller = new AbortController();
        entry = {controller, users: 0, data: undefined};
        entries.set(url, entry);
        entry.promise = Promise.resolve().then(() => fetcher(url, {signal: controller.signal})).then(response => {
          if (!response.ok) throw new Error(`Data could not be loaded (${response.status}).`);
          return response.json();
        }).then(data => {
          // A cancelled request must never replace the result of a later retry.
          if (controller.signal.aborted) throw new DOMException('Request cancelled', 'AbortError');
          entry.data = data;
          trim();
          return data;
        }).catch(error => {
          if (entries.get(url) === entry) entries.delete(url);
          throw error;
        });
      } else {
        // Keep recently used fulfilled resources at the end of the bounded cache.
        entries.delete(url); entries.set(url, entry);
      }
      entry.users++;
      let released = false;
      return {promise: entry.promise, release() {
        if (released) return;
        released = true; entry.users--;
        if (!entry.users && entry.data === undefined) {
          if (entries.get(url) === entry) entries.delete(url);
          entry.controller.abort();
        }
        trim();
      }};
    },
  };
}

export const jsonResources = createJSONResourceCache();
