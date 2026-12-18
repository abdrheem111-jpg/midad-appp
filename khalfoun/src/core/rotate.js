// Khalfoun 5.5: steady wording. The short lines he says while he works (a reaction, a waiting
// phrase) come in a fixed order, never the same one twice in a row, instead of at random: the
// teacher hears the same Khalfoun every lesson. A random source can still be passed (tests, variety).

/**
 * The line after `last` in the list (the first one when `last` is not in it).
 * @param {string[]} list
 * @param {string|null} last
 * @param {(() => number)|undefined} [random] when given, a random pick (never `last` itself)
 * @returns {string|null}
 */
export function nextLine(list, last = null, random) {
  if (!list?.length) return null;
  if (typeof random === 'function') {
    const pool = list.length > 1 ? list.filter((l) => l !== last) : list;
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  }
  const i = list.indexOf(last);
  return list[(i + 1) % list.length];
}
