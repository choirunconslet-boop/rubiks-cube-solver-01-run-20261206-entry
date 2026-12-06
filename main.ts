// Rubik's Cube solver for make.fun rubiks-cube-solver-01-run-20261206.
// Own implementation of Kociemba's two-phase algorithm, written in this session.
// Reads /input/<id>/cube.txt (54-letter facelet string), writes
// /output/<id>/solution.txt for every instance. Deterministic: all search
// budgets are node counts, never the wall clock. No network, no env variation.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------- cube model
// Faces U,R,F,D,L,B (0..5). Move m = face*3 + power, power 0 = 90 CW, 1 = 180,
// 2 = 90 CCW. A quarter turn of face f is BASIC[f]; applying move m applies
// BASIC[f] (power+1) times. Cubie state: cp/co (8 corners), ep/eo (12 edges).
const FACES = 'URFDLB';
const BASIC_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const BASIC_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const BASIC_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const BASIC_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

// Facelet indices: face f occupies 9*f..9*f+8, rows as seen from outside.
const F = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [F('U', 9), F('R', 1), F('F', 3)], [F('U', 7), F('F', 1), F('L', 3)],
  [F('U', 1), F('L', 1), F('B', 3)], [F('U', 3), F('B', 1), F('R', 3)],
  [F('D', 3), F('F', 9), F('R', 7)], [F('D', 1), F('L', 9), F('F', 7)],
  [F('D', 7), F('B', 9), F('L', 7)], [F('D', 9), F('R', 9), F('B', 7)],
];
const EDGE_FACELET = [
  [F('U', 6), F('R', 2)], [F('U', 8), F('F', 2)], [F('U', 4), F('L', 2)], [F('U', 2), F('B', 2)],
  [F('D', 6), F('R', 8)], [F('D', 2), F('F', 8)], [F('D', 4), F('L', 8)], [F('D', 8), F('B', 8)],
  [F('F', 6), F('R', 4)], [F('F', 4), F('L', 6)], [F('B', 6), F('L', 4)], [F('B', 4), F('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

function faceletsToCubie(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const cp = new Array(8); const co = new Array(8);
  const ep = new Array(12); const eo = new Array(12);
  const seenC = new Set(); const seenE = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j); cp[i] = j; co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]]; const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j); ep[i] = j; eo[i] = o;
  }
  return { cp, co, ep, eo };
}

// Compose cubie cubes: out = a * b (apply b, then a), the same convention as
// the kit's checker (state.turn multiplies the state by the face turn).
function multiply(a, b) {
  const cp = new Array(8); const co = new Array(8);
  const ep = new Array(12); const eo = new Array(12);
  for (let i = 0; i < 8; i++) { const f = b.cp[i]; cp[i] = a.cp[f]; co[i] = (a.co[f] + b.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const f = b.ep[i]; ep[i] = a.ep[f]; eo[i] = (a.eo[f] + b.eo[i]) % 2; }
  return { cp, co, ep, eo };
}
const IDENTITY = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
function basicCube(face) {
  return { cp: BASIC_CP[face].slice(), co: BASIC_CO[face].slice(), ep: BASIC_EP[face].slice(), eo: BASIC_EO[face].slice() };
}
// The 18 moves as cubie cubes: MOVE[m] = BASIC[face]^(power+1).
const MOVE = [];
for (let f = 0; f < 6; f++) {
  let acc = IDENTITY;
  for (let p = 0; p < 3; p++) { acc = multiply(acc, basicCube(f)); MOVE.push(acc); }
}
function applyMove(c, m) { return multiply(c, MOVE[m]); }
function applyMoves(c, moves) { let r = c; for (const m of moves) r = multiply(r, MOVE[m]); return r; }
function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

// ---------------------------------------------------------------- coordinates
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const BINOM = [];
for (let n = 0; n <= 12; n++) { BINOM.push([]); for (let k = 0; k <= 12; k++) BINOM[n][k] = (k < 0 || k > n) ? 0 : (k === 0 || k === n) ? 1 : BINOM[n - 1][k - 1] + BINOM[n - 1][k]; }
const Cnk = (n, k) => (n < 0 || k < 0 || k > n) ? 0 : BINOM[n][k];

function permRank(p) {
  let r = 0;
  for (let i = 0; i < p.length; i++) {
    let c = 0;
    for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) c++;
    r = r * (p.length - i) + c;
  }
  return r;
}
function permUnrank(r, n) {
  const a = []; for (let i = 0; i < n; i++) a.push(i);
  const p = [];
  for (let i = 0; i < n; i++) { const f = FACT[n - 1 - i]; const k = (r / f) | 0; r %= f; p.push(a.splice(k, 1)[0]); }
  return p;
}
// Twist: base-3 digits co[0..6] (co[7] is forced). Flip: base-2 digits eo[0..10].
function twistOf(c) { let t = 0; for (let i = 0; i < 7; i++) t = t * 3 + c.co[i]; return t; }
function flipOf(c) { let f = 0; for (let i = 0; i < 11; i++) f = f * 2 + c.eo[i]; return f; }
// Slice: combinadic rank of the 4 slots holding slice edges (ep >= 8),
// complemented so the solved state (slice edges home) is 0, not 494.
function sliceOf(c) {
  const pos = [];
  for (let s = 0; s < 12; s++) if (c.ep[s] >= 8) pos.push(s);
  return 494 - (Cnk(pos[0], 1) + Cnk(pos[1], 2) + Cnk(pos[2], 3) + Cnk(pos[3], 4));
}
function slicePositions(idx) {
  const pos = [0, 0, 0, 0];
  let rem = idx;
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (Cnk(p + 1, k) <= rem) p++;
    pos[k - 1] = p; rem -= Cnk(p, k);
  }
  return pos;
}
function cornerPermOf(c) { return permRank(c.cp); }
function edgePermUDOf(c) { return permRank(c.ep.slice(0, 8)); }
function slicePermOf(c) { return permRank(c.ep.slice(8, 12).map((v) => v - 8)); }

function cubeFromTwist(t) {
  const co = new Array(8).fill(0); let s = 0;
  for (let i = 6; i >= 0; i--) { co[i] = t % 3; s += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (s % 3)) % 3;
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co, ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: new Array(12).fill(0) };
}
function cubeFromFlip(f) {
  const eo = new Array(12).fill(0); let s = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = f % 2; s += eo[i]; f = (f / 2) | 0; }
  eo[11] = s % 2;
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo };
}
function cubeFromSlice(idx) {
  const pos = slicePositions(494 - idx);
  const ep = new Array(12); const rest = [0, 1, 2, 3, 4, 5, 6, 7];
  let si = 0; let ri = 0;
  for (let s = 0; s < 12; s++) { if (si < 4 && pos[si] === s) { ep[s] = 8 + si; si++; } else { ep[s] = rest[ri]; ri++; } }
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep, eo: new Array(12).fill(0) };
}

// Move tables, built once from representative cubes.
function buildMoveTables() {
  const twistMove = new Uint16Array(2187 * 18);
  for (let t = 0; t < 2187; t++) { const c = cubeFromTwist(t); for (let m = 0; m < 18; m++) twistMove[t * 18 + m] = twistOf(applyMove(c, m)); }
  const flipMove = new Uint16Array(2048 * 18);
  for (let f = 0; f < 2048; f++) { const c = cubeFromFlip(f); for (let m = 0; m < 18; m++) flipMove[f * 18 + m] = flipOf(applyMove(c, m)); }
  const sliceMove = new Uint16Array(495 * 18);
  for (let s = 0; s < 495; s++) { const c = cubeFromSlice(s); for (let m = 0; m < 18; m++) sliceMove[s * 18 + m] = sliceOf(applyMove(c, m)); }
  // Phase-2 moves: U,U2,U',D,D2,D',R2,L2,F2,B2 (indices into the 18 moves).
  const P2 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
  const cpMove = new Uint16Array(40320 * 10);
  for (let r = 0; r < 40320; r++) {
    const c = { cp: permUnrank(r, 8), co: new Array(8).fill(0), ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: new Array(12).fill(0) };
    for (let k = 0; k < 10; k++) cpMove[r * 10 + k] = cornerPermOf(applyMove(c, P2[k]));
  }
  const epMove = new Uint16Array(40320 * 10);
  for (let r = 0; r < 40320; r++) {
    const c = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep: permUnrank(r, 8).concat([8, 9, 10, 11]), eo: new Array(12).fill(0) };
    for (let k = 0; k < 10; k++) epMove[r * 10 + k] = edgePermUDOf(applyMove(c, P2[k]));
  }
  const spMove = new Uint16Array(24 * 10);
  for (let r = 0; r < 24; r++) {
    const c = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep: [0, 1, 2, 3, 4, 5, 6, 7].concat(permUnrank(r, 4).map((v) => v + 8)), eo: new Array(12).fill(0) };
    for (let k = 0; k < 10; k++) spMove[r * 10 + k] = slicePermOf(applyMove(c, P2[k]));
  }
  return { twistMove, flipMove, sliceMove, cpMove, epMove, spMove, P2 };
}

// Pruning tables by breadth-first search from the solved coordinate.
// -1 = unvisited; values are exact distances in the move set used.
function buildPrune(size, coordA, coordB, moveA, moveB, nMoves) {
  const dist = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0; let tail = 0;
  dist[0] = 0; queue[tail++] = 0;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / coordB) | 0; const b = cur % coordB;
    const d = dist[cur];
    for (let m = 0; m < nMoves; m++) {
      const na = moveA[a * nMoves + m]; const nb = moveB[b * nMoves + m];
      const idx = na * coordB + nb;
      if (dist[idx] < 0) { dist[idx] = d + 1; queue[tail++] = idx; }
    }
  }
  return dist;
}

// ---------------------------------------------------------------- two-phase search
const P2MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16]; // U,U2,U',D,D2,D',R2,L2,F2,B2
const opp = (f) => (f + 3) % 6;

let T = null;          // move tables
let sliceTwist = null; // phase-1 pruning: slice x twist
let sliceFlip = null;  // phase-1 pruning: slice x flip
let cornSlice = null;  // phase-2 pruning: corner perm x slice perm
let edgeSlice = null;  // phase-2 pruning: UD edge perm x slice perm

let nodes = 0;
let nodeLimit = 12000000; // per cube, deterministic budget (never the clock)
let attemptDeadline = 0; // per phase-2 attempt cap
let attemptAborted = false;
let aborted = false;
let bestMoves = null;
let bestLen = 23;
let startCube = null;

function h1(tw, fl, sl) {
  const a = sliceTwist[sl * 2187 + tw];
  const b = sliceFlip[sl * 2048 + fl];
  return a > b ? a : b;
}
function h2(cp, ep, sp) {
  const a = cornSlice[cp * 24 + sp];
  const b = edgeSlice[ep * 24 + sp];
  return a > b ? a : b;
}

// Phase-2 depth-first search for a solution of length <= maxDepth (first found).
function dfs2(cp, ep, sp, depth, maxDepth, prevFace, path) {
  if (++nodes > nodeLimit) { aborted = true; return false; }
  if (nodes > attemptDeadline) { attemptAborted = true; return false; }
  if (cp === 0 && ep === 0 && sp === 0) return true;
  if (depth + h2(cp, ep, sp) > maxDepth) return false;
  for (let k = 0; k < 10; k++) {
    const m = P2MOVES[k];
    const f = (m / 3) | 0;
    if (f === prevFace) continue;
    if (opp(f) === prevFace && f < prevFace) continue; // canonical opposite order
    path.push(m);
    if (dfs2(T.cpMove[cp * 10 + k], T.epMove[ep * 10 + k], T.spMove[sp * 10 + k], depth + 1, maxDepth, f, path)) return true;
    path.pop();
    if (aborted || attemptAborted) return false;
  }
  return false;
}

function tryPhase2(path1) {
  const c1 = applyMoves(startCube, path1);
  const cp = cornerPermOf(c1); const ep = edgePermUDOf(c1); const sp = slicePermOf(c1);
  const h = h2(cp, ep, sp);
  const d1 = path1.length;
  if (d1 + h >= bestLen) return;
  // One bounded depth-first search for any phase-2 finish under the cap.
  attemptAborted = false;
  attemptDeadline = nodes + 200000;
  const path2 = [];
  if (dfs2(cp, ep, sp, 0, bestLen - 1 - d1, -1, path2)) {
    bestMoves = path1.concat(path2);
    bestLen = bestMoves.length;
  }
}

// Phase-1 depth-first search for solutions of exactly maxDepth moves.
function dfs1(tw, fl, sl, depth, maxDepth, prevFace, path) {
  if (++nodes > nodeLimit) { aborted = true; return; }
  if (depth + h1(tw, fl, sl) > maxDepth) return;
  if (depth === maxDepth) {
    if (tw === 0 && fl === 0 && sl === 0) tryPhase2(path);
    return;
  }
  for (let m = 0; m < 18; m++) {
    const f = (m / 3) | 0;
    if (f === prevFace) continue;
    if (opp(f) === prevFace && f < prevFace) continue; // canonical opposite order
    path.push(m);
    dfs1(T.twistMove[tw * 18 + m], T.flipMove[fl * 18 + m], T.sliceMove[sl * 18 + m], depth + 1, maxDepth, f, path);
    path.pop();
    if (aborted) return;
  }
}

function solveCube(cube) {
  startCube = cube;
  nodes = 0; aborted = false; bestMoves = null; bestLen = 23;
  if (isSolved(cube)) return [];
  const h = h1(twistOf(cube), flipOf(cube), sliceOf(cube));
  for (let d1 = h; d1 <= 12; d1++) {
    if (d1 >= bestLen) break;
    dfs1(twistOf(cube), flipOf(cube), sliceOf(cube), 0, d1, -1, []);
    if (aborted) break;
  }
  return bestMoves;
}

// ---------------------------------------------------------------- main
const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

function main() {
  T = buildMoveTables();
  sliceTwist = buildPrune(495 * 2187, 495, 2187, T.sliceMove, T.twistMove, 18);
  sliceFlip = buildPrune(495 * 2048, 495, 2048, T.sliceMove, T.flipMove, 18);
  cornSlice = buildPrune(40320 * 24, 40320, 24, T.cpMove, T.spMove, 10);
  edgeSlice = buildPrune(40320 * 24, 40320, 24, T.epMove, T.spMove, 10);
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const id of readdirSync(I).sort()) {
    const s = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
    const cube = faceletsToCubie(s);
    let moves = [];
    if (cube) { const sol = solveCube(cube); if (sol) moves = sol; }
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
  }
}
main();
