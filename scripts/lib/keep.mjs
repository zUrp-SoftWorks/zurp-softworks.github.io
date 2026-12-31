// What the guards read twice is kept, for the time of the process: a page, a stylesheet, a value, a selector.

/** `read`, a pure function of one text, each text read once: what it gives is shared, and not to be changed. */
export function readOnce(read) {
  const known = new Map();
  return (text) => {
    if (!known.has(text)) known.set(text, read(text));
    return known.get(text);
  };
}

/** The pages, or the stylesheets, kept at a time: a check asks the same few, a test makes many. */
const KEPT = 8;
/** readOnce, for a whole page or a whole stylesheet: the last KEPT asked for are kept. */
export function readLately(read) {
  const known = new Map();
  return (text) => {
    const value = known.has(text) ? known.get(text) : read(text);
    known.delete(text);
    known.set(text, value);
    if (known.size > KEPT) known.delete(known.keys().next().value);
    return value;
  };
}
