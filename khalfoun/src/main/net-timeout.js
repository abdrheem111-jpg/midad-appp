// 3.22: a time limit that covers the WHOLE download, not only the wait for the first byte.
// Before, the timer stopped as soon as the server answered; a school connection that stalled
// half way through the audio then left Khalfoun silent for ever (and the microphone paused).

/** An error that reads like fetch's own abort. */
function abortError() {
  const err = new Error('aborted');
  err.name = 'AbortError';
  return err;
}

/** Rejects with AbortError as soon as the signal fires (fakes and old bodies ignore the signal). */
export function raceAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(promise).then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
    );
  });
}

/**
 * Fetches and reads the answer under two limits: `firstMs` for the server to start answering and
 * `totalMs` for everything, the body included. `read` is only called for an ok answer.
 * Throws AbortError when a limit passes (callers already name it «timeout»).
 * @template T
 * @param {typeof fetch} fetchFn
 * @param {string} url
 * @param {RequestInit} init
 * @param {{firstMs: number, totalMs?: number, read: (res: Response) => Promise<T>}} o
 * @returns {Promise<{res: Response, body?: T}>}
 */
export async function fetchWhole(fetchFn, url, init, { firstMs, totalMs, read }) {
  const ctrl = new AbortController();
  const total = Math.max(firstMs, Number(totalMs) || firstMs * 3);
  const first = setTimeout(() => ctrl.abort(), firstMs);
  const all = setTimeout(() => ctrl.abort(), total);
  try {
    const res = await raceAbort(fetchFn(url, { ...init, signal: ctrl.signal }), ctrl.signal);
    clearTimeout(first);
    if (!res.ok) return { res };
    const body = await raceAbort(read(res), ctrl.signal);
    return { res, body };
  } finally {
    clearTimeout(first);
    clearTimeout(all);
  }
}
