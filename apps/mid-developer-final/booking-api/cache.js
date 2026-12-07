// A small in-memory cache: each value lives for `seconds`, then the next read misses.
// One server only. With several servers, use a shared cache (for example Redis) instead.
export function ttlCache({ seconds, now = () => new Date(), maxEntries = 1000 }) {
  const entries = new Map();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (now().getTime() >= entry.expires) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      if (seconds <= 0) return;                                        // 0 turns the cache off
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value); // never grow without limit
      entries.set(key, { value, expires: now().getTime() + seconds * 1000 });
    },
    clear() {
      entries.clear();
    },
  };
}
