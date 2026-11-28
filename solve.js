// solve.js — a fast drop-in for makefun-diff 1.0.0 (see its vendor index.js for the exact rule).
// Same output, faster: lines are mapped to ints once, Myers's greedy search runs on flat Int32
// arrays (a snapshot of the furthest-reaching x per diagonal, per d) and the edit script is
// reconstructed by walking the snapshots back — no per-step path objects, no sliced token arrays.

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;
const KEEP = '=';
const DELETE = '-';
const INSERT = '+';

/** No path on this diagonal (a V value can never reach it). */
const SENT = 0x7ffffffe;

/** A text's lines, each with its "\n" (the last one without, when the text does not end in one). */
function tokenize(text) {
  const parts = text.split('\n');
  const lines = new Array(parts.length);
  const last = parts.length - 1;
  let n = 0;
  for (let i = 0; i < last; i++) lines[n++] = parts[i] + '\n';
  if (parts[last] !== '') lines[n++] = parts[last];
  lines.length = n;
  return lines;
}

/** The runs of the edit script of ai[0..oldLen) into bi[0..newLen): [kind, count, ...] in order. */
function editRuns(ai, bi, oldLen, newLen) {
  if (oldLen === 0 && newLen === 0) return [];
  const maxEdit = oldLen + newLen;
  const off = maxEdit + 1;
  // Slots outside [-d, d] are never read before being written, so no SENT fill is needed;
  // untouched entries stay 0 but every read index was written at the previous step.
  const V = new Int32Array(2 * maxEdit + 3);
  const xs = []; // xs[d]: Int32Array of the furthest x per k = -d..d
  let kEnd = 0;
  let xEnd = -1;
  let D = -1;
  { // d = 0
    let x = -1;
    let y = -1;
    while (x + 1 < oldLen && y + 1 < newLen && ai[x + 1] === bi[y + 1]) { x++; y++; }
    V[off] = x;
    xs.push(Int32Array.of(x));
    if (x + 1 >= oldLen && y + 1 >= newLen) { D = 0; xEnd = x; }
  }
  for (let d = 1; D < 0 && d <= maxEdit; d++) {
    for (let k = -d; k <= d; k += 2) {
      const i = off + k;
      const delVal = k > -d ? V[i - 1] : SENT;
      const canRemove = delVal !== SENT && delVal + 1 < oldLen;
      const insVal = k < d ? V[i + 1] : SENT;
      const canAdd = insVal !== SENT && insVal - k < newLen;
      if (!canRemove && !canAdd) {
        V[i] = SENT;
        continue;
      }
      let x = canRemove && (!canAdd || delVal + 1 >= insVal) ? delVal + 1 : insVal;
      let y = x - k;
      while (x + 1 < oldLen && y + 1 < newLen && ai[x + 1] === bi[y + 1]) { x++; y++; }
      V[i] = x;
      if (x + 1 >= oldLen && y + 1 >= newLen) { D = d; kEnd = k; xEnd = x; break; }
    }
    xs.push(V.slice(off - d, off + d + 1));
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  // Walk the snapshots back to the runs (in backward order; pairs of kind, count).
  const kinds = [];
  const counts = [];
  let k = kEnd;
  let d = D;
  let xe = xEnd;
  while (d > 0) {
    const prev = xs[d - 1];
    const delVal = k > -d ? prev[k - 1 + (d - 1)] : SENT;
    const insVal = k < d ? prev[k + 1 + (d - 1)] : SENT;
    const canRemove = delVal !== SENT && delVal + 1 < oldLen;
    const canAdd = insVal !== SENT && insVal - k < newLen;
    if (canRemove && (!canAdd || delVal + 1 >= insVal)) {
      const common = xe - delVal - 1;
      if (common > 0) { kinds.push(KEEP); counts.push(common); }
      kinds.push(DELETE);
      counts.push(1);
      xe = delVal;
      k--;
    } else if (canAdd) {
      const common = xe - insVal;
      if (common > 0) { kinds.push(KEEP); counts.push(common); }
      kinds.push(INSERT);
      counts.push(1);
      xe = insVal;
      k++;
    } else {
      throw new Error('makefun-diff: the backtracking lost the path');
    }
    d--;
  }
  const common = xe + 1;
  if (common > 0) { kinds.push(KEEP); counts.push(common); }
  // To forward order, merging runs of one kind.
  const runs = [];
  for (let i = kinds.length - 1; i >= 0; i--) {
    const kind = kinds[i];
    const count = counts[i];
    const j = runs.length;
    if (j >= 2 && runs[j - 2] === kind) runs[j - 1] += count;
    else runs.push(kind, count);
  }
  return runs;
}

/** make.fun's own patch of input.old into input.new (the header's rule). */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push(KEEP, prefix);
  const midOld = n - prefix - suffix;
  const midNew = m - prefix - suffix;
  if (midOld > 0 || midNew > 0) {
    // Lines to ints: equal lines share an int, across both texts. Only the middles are mapped.
    const map = new Map();
    const ai = new Int32Array(midOld);
    const bi = new Int32Array(midNew);
    for (let i = 0; i < midOld; i++) {
      const line = a[prefix + i];
      let v = map.get(line);
      if (v === undefined) map.set(line, (v = map.size));
      ai[i] = v;
    }
    for (let i = 0; i < midNew; i++) {
      const line = b[prefix + i];
      let v = map.get(line);
      if (v === undefined) map.set(line, (v = map.size));
      bi[i] = v;
    }
    runs.push(...editRuns(ai, bi, midOld, midNew));
  }
  if (suffix > 0) runs.push(KEEP, suffix);

  // The change runs: each a stretch of deletions and insertions between two kept lines.
  const changes = []; // o, p, dels, ins flattened in fours
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const kind = runs[i];
    const count = runs[i + 1];
    if (kind === KEEP) {
      o += count;
      p += count;
      continue;
    }
    let ci = changes.length - 4;
    if (ci < 0 || changes[ci] + changes[ci + 2] !== o || changes[ci + 1] + changes[ci + 3] !== p) {
      changes.push(o, p, 0, 0);
      ci = changes.length - 4;
    }
    if (kind === DELETE) {
      changes[ci + 2] += count;
      o += count;
      deleted += count;
    } else {
      changes[ci + 3] += count;
      p += count;
      inserted += count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const NC = changes.length / 4;
  const hunkFirst = []; // first change index of each hunk
  let prevEnd = -1000;
  for (let c = 0; c < NC; c++) {
    const co = changes[4 * c];
    if (hunkFirst.length === 0 || co - prevEnd > 2 * CONTEXT) hunkFirst.push(c);
    prevEnd = co + changes[4 * c + 2];
  }

  // The patch text. Only a text's last line can lack its "\n".
  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunkFirst.length} deleted=${deleted} inserted=${inserted}\n`];
  const aLastNoNL = n > 0 && (n === 0 || a[n - 1].charCodeAt(a[n - 1].length - 1) !== 10);
  const bLastNoNL = m > 0 && b[m - 1].charCodeAt(b[m - 1].length - 1) !== 10;
  for (let h = 0; h < hunkFirst.length; h++) {
    const first = hunkFirst[h];
    const last = h + 1 < hunkFirst.length ? hunkFirst[h + 1] - 1 : NC - 1;
    const fo = changes[4 * first];
    const lo = changes[4 * last] + changes[4 * last + 2];
    const oldStart = Math.max(0, fo - CONTEXT);
    const newStart = changes[4 * first + 1] - (fo - oldStart);
    const after = Math.min(CONTEXT, n - lo);
    const oldEnd = lo + after;
    const newEnd = changes[4 * last + 1] + changes[4 * last + 3] + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let c = first; c <= last; c++) {
      const co = changes[4 * c];
      const cd = changes[4 * c + 2];
      const ci = changes[4 * c + 3];
      for (; at < co; at++) {
        if (at === n - 1 && aLastNoNL) out.push(KEEP, a[at], '\n%\n');
        else out.push(KEEP, a[at]);
      }
      for (let i = 0; i < cd; i++) {
        const idx = co + i;
        if (idx === n - 1 && aLastNoNL) out.push(DELETE, a[idx], '\n%\n');
        else out.push(DELETE, a[idx]);
      }
      for (let i = 0; i < ci; i++) {
        const idx = changes[4 * c + 1] + i;
        if (idx === m - 1 && bLastNoNL) out.push(INSERT, b[idx], '\n%\n');
        else out.push(INSERT, b[idx]);
      }
      at = co + cd;
    }
    for (; at < oldEnd; at++) {
      if (at === n - 1 && aLastNoNL) out.push(KEEP, a[at], '\n%\n');
      else out.push(KEEP, a[at]);
    }
  }
  return out.join('');
}
