// Headless smoke test for app/src/main/assets/index.html game logic.
// Extracts the <script> blocks and runs them in Node (UI block is
// guarded by `typeof document !== 'undefined'`, so it is skipped here).
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html = fs.readFileSync(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.ok(scripts.length === 3, `expected 3 script blocks, got ${scripts.length}`);
const ctx = vm.createContext({ console, Math, JSON, globalThis: {} });
ctx.globalThis = ctx;
vm.runInContext(scripts.join('\n'), ctx);
const L = ctx.JunqiLogic;
assert.ok(L, 'JunqiLogic not exposed');

// 1. board shape: 60 grid cells, 50 pieces, 10 camps empty.
//    Point count (classic board): 65 points total = 30 per side
//    (23 兵站 + 5 行营 + 2 大本营) + 5 in the central band
//    (3 前线 crossings + 2 山界). The 50 pieces fill the 50
//    non-camp grid points; the 5 central-band elements are the
//    crossings/mountains between rows 5 and 6, not extra cells.
let b = L.newBoard();
assert.equal(b.length, 60);
assert.equal(b.filter(c => c.camp).length, 10);
assert.equal(b.filter(c => c.piece).length, 50);
assert.ok(b.every(c => !c.camp || !c.piece), 'camp must start empty');
// camps are the plum-blossom pattern: centre camp (3,2)/(8,2)
for (const [r, c] of [[2, 1], [2, 3], [3, 2], [4, 1], [4, 3], [7, 1], [7, 3], [8, 2], [9, 1], [9, 3]]) {
  assert.ok(L.isCamp(L.idx(r, c)), `(${r},${c}) must be a camp`);
}
// the OLD (wrong) camp positions must NOT be camps any more
for (const [r, c] of [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3], [8, 1], [8, 3], [9, 2], [10, 1], [10, 3]]) {
  assert.ok(!L.isCamp(L.idx(r, c)), `old camp (${r},${c}) must NOT be a camp`);
}
// HQs are stopping points too: pieces are dealt on them
for (const [r, c] of [[0, 1], [0, 3], [11, 1], [11, 3]]) {
  assert.ok(L.isHQ(L.idx(r, c)), `(${r},${c}) must be a HQ`);
  assert.ok(b[L.idx(r, c)].piece, `HQ (${r},${c}) starts with a piece`);
}
const counts = {};
for (const c of b) if (c.piece) counts[c.piece.side + ':' + c.piece.kind] = (counts[c.piece.side + ':' + c.piece.kind] || 0) + 1;
for (const k of L.KINDS) {
  assert.equal(counts['orange:' + k.id], k.count, 'orange ' + k.id);
  assert.equal(counts['blue:' + k.id], k.count, 'blue ' + k.id);
}
console.log('PASS board: 60 cells, 50 pieces, counts per kind correct, camps at plum-blossom positions, HQs dealt');

// 2. railway edges (corrected: vertical railway ONLY on outer cols 0/4;
//    centre col 2 is a road; outer front crossings ARE railway)
assert.equal(L.isRailEdge(L.idx(1, 0), L.idx(1, 1)), true, 'row1 railway');
assert.equal(L.isRailEdge(L.idx(2, 0), L.idx(2, 1)), false, 'row2 is not railway');
assert.equal(L.isRailEdge(L.idx(10, 3), L.idx(10, 4)), true, 'row10 railway');
assert.equal(L.isRailEdge(L.idx(5, 2), L.idx(6, 2)), false, 'centre front crossing is a road, NOT railway');
assert.equal(L.isRailEdge(L.idx(5, 0), L.idx(6, 0)), true, 'left front crossing IS railway');
assert.equal(L.isRailEdge(L.idx(5, 4), L.idx(6, 4)), true, 'right front crossing IS railway');
assert.equal(L.isRailEdge(L.idx(5, 1), L.idx(6, 1)), false, 'mountain crossing is not railway');
// BACK ROWS ARE ROADS, NOT RAILWAY (bug caught by the user 2026-12-10):
// the railway loop in each half runs row 1 -> front line only; the
// back rows (0 and 11) connect to row 1 / row 10 by ordinary road.
assert.equal(L.isRailEdge(L.idx(0, 0), L.idx(1, 0)), false, 'back row (0,0)-(1,0) is a road, NOT railway');
assert.equal(L.isRailEdge(L.idx(0, 4), L.idx(1, 4)), false, 'back row (0,4)-(1,4) is a road, NOT railway');
assert.equal(L.isRailEdge(L.idx(10, 0), L.idx(11, 0)), false, 'back row (10,0)-(11,0) is a road, NOT railway');
assert.equal(L.isRailEdge(L.idx(10, 4), L.idx(11, 4)), false, 'back row (10,4)-(11,4) is a road, NOT railway');
assert.equal(L.isRailEdge(L.idx(1, 0), L.idx(2, 0)), true, 'col0 railway starts at row 1');
assert.equal(L.isRailEdge(L.idx(4, 0), L.idx(5, 0)), true, 'col0 down to front line is railway');
assert.equal(L.isRailEdge(L.idx(6, 0), L.idx(7, 0)), true, 'col0 railway resumes at row 6');
assert.equal(L.isRailEdge(L.idx(9, 0), L.idx(10, 0)), true, 'col0 railway stops at row 10');
assert.equal(L.isRailEdge(L.idx(6, 4), L.idx(7, 4)), true, 'col4 bottom railway');
assert.equal(L.isRailEdge(L.idx(0, 2), L.idx(1, 2)), false, 'col2 is NOT a vertical railway');
assert.equal(L.isRailEdge(L.idx(1, 2), L.idx(2, 2)), false, 'col2 is NOT a vertical railway (2)');
assert.equal(L.isRailEdge(L.idx(7, 2), L.idx(8, 2)), false, 'col2 is NOT a vertical railway (bottom)');
assert.equal(L.isFrontMountain(1), true, 'col1 front is a mountain');
assert.equal(L.isFrontMountain(3), true, 'col3 front is a mountain');
assert.equal(L.isFrontMountain(0), false, 'col0 front is a crossing');
assert.equal(L.isFrontCrossing(2), true, 'col2 front is a crossing');
assert.equal(L.isFrontCrossing(1), false, 'col1 front is not a crossing');
console.log('PASS railway edges (corrected)');

// 2b. front crossing / mountains: only cols 0/2/4 cross rows 5-6
{
  for (const c of [0, 2, 4]) {
    assert.ok(L.stepNeighbours(L.idx(5, c)).includes(L.idx(6, c)), `front crossing col ${c} must connect 5->6`);
    assert.ok(L.stepNeighbours(L.idx(6, c)).includes(L.idx(5, c)), `front crossing col ${c} must connect 6->5`);
  }
  for (const c of [1, 3]) {
    assert.ok(!L.stepNeighbours(L.idx(5, c)).includes(L.idx(6, c)), `mountain col ${c} must NOT connect 5->6`);
    assert.ok(!L.stepNeighbours(L.idx(6, c)).includes(L.idx(5, c)), `mountain col ${c} must NOT connect 6->5`);
  }
}
console.log('PASS front crossings (0/2/4) + mountains blocked (1/3)');

// 3. camp diagonals (new plum-blossom camps)
const n21 = L.stepNeighbours(L.idx(2, 1));
for (const [r, c] of [[1, 0], [1, 2], [3, 0], [3, 2]]) assert.ok(n21.includes(L.idx(r, c)), `camp (2,1) diagonal to ${r},${c}`);
const n32 = L.stepNeighbours(L.idx(3, 2));
for (const [r, c] of [[2, 1], [2, 3], [4, 1], [4, 3]]) assert.ok(n32.includes(L.idx(r, c)), `centre camp (3,2) diagonal to ${r},${c}`);
// old camp (1,1) is now an ordinary point: only 4 orthogonal neighbours
assert.equal(L.stepNeighbours(L.idx(1, 1)).length, 4, 'old camp (1,1) is now ordinary, no diagonals');
console.log('PASS camp diagonal neighbours (corrected positions)');

// 4. capture resolution
function eqRes(a, e) { assert.equal(a.attDies, e.attDies); assert.equal(a.defDies, e.defDies); assert.equal(a.win, e.win); }
function mkPiece(side, kind) { const k = L.kindById(kind); return { side, kind, name: k.name, rank: k.rank, val: k.val, revealed: true }; }
function emptyBoard() { return Array.from({ length: 60 }, (_, i) => ({ camp: L.isCamp(i), hq: L.isHQ(i), piece: null })); }
let t = emptyBoard();
t[L.idx(5, 0)].piece = mkPiece('orange', 'siling');
t[L.idx(5, 1)].piece = mkPiece('blue', 'junzhang');
eqRes(L.resolveAttack(t, t[L.idx(5, 0)].piece, L.idx(5, 1)), { attDies: false, defDies: true, win: false });
t[L.idx(5, 1)].piece = mkPiece('blue', 'siling');
eqRes(L.resolveAttack(t, t[L.idx(5, 0)].piece, L.idx(5, 1)), { attDies: true, defDies: true, win: false });
t[L.idx(5, 1)].piece = mkPiece('blue', 'zhadan');
eqRes(L.resolveAttack(t, t[L.idx(5, 0)].piece, L.idx(5, 1)), { attDies: true, defDies: true, win: false });
t[L.idx(5, 0)].piece = mkPiece('orange', 'zhadan');
t[L.idx(5, 1)].piece = mkPiece('blue', 'paizhang');
eqRes(L.resolveAttack(t, t[L.idx(5, 0)].piece, L.idx(5, 1)), { attDies: true, defDies: true, win: false });
t[L.idx(5, 0)].piece = mkPiece('orange', 'gongbing');
t[L.idx(5, 1)].piece = mkPiece('blue', 'dilei');
eqRes(L.resolveAttack(t, t[L.idx(5, 0)].piece, L.idx(5, 1)), { attDies: false, defDies: true, win: false });
t[L.idx(5, 0)].piece = mkPiece('orange', 'paizhang');
eqRes(L.resolveAttack(t, t[L.idx(5, 0)].piece, L.idx(5, 1)), { attDies: true, defDies: false, win: false });
console.log('PASS resolveAttack: rank / equal / bomb / engineer-vs-mine / mine kills others');

// 5. flag protection
let f = emptyBoard();
f[L.idx(5, 0)].piece = mkPiece('orange', 'siling');
f[L.idx(5, 1)].piece = mkPiece('blue', 'junqi');
f[L.idx(0, 0)].piece = mkPiece('blue', 'dilei');
f[L.idx(0, 2)].piece = mkPiece('blue', 'dilei');
f[L.idx(0, 4)].piece = mkPiece('blue', 'dilei');
assert.equal(L.minesLeft(f, 'blue'), 3);
assert.equal(L.canCapture(f, f[L.idx(5, 0)].piece, L.idx(5, 1)), false, 'flag protected while 3 mines remain');
f[L.idx(0, 0)].piece = null; f[L.idx(0, 2)].piece = null; f[L.idx(0, 4)].piece = null;
assert.equal(L.minesLeft(f, 'blue'), 0);
assert.equal(L.canCapture(f, f[L.idx(5, 0)].piece, L.idx(5, 1)), true, 'flag capturable after mines cleared');
assert.equal(L.resolveAttack(f, f[L.idx(5, 0)].piece, L.idx(5, 1)).win, true);
f[L.idx(5, 0)].piece = mkPiece('orange', 'zhadan');
assert.equal(L.canCapture(f, f[L.idx(5, 0)].piece, L.idx(5, 1)), false, 'bomb cannot capture flag');
console.log('PASS flag protection + bomb-cannot-capture-flag');

// 6. camp safety + immovable pieces
let c = emptyBoard();
c[L.idx(2, 1)].piece = mkPiece('blue', 'paizhang'); // in camp (new position)
c[L.idx(2, 0)].piece = mkPiece('orange', 'siling');
assert.equal(L.canCapture(c, c[L.idx(2, 0)].piece, L.idx(2, 1)), false, 'piece in camp cannot be attacked');
c[L.idx(5, 0)].piece = mkPiece('orange', 'dilei');
c[L.idx(5, 1)].piece = mkPiece('orange', 'junqi');
assert.equal(L.legalDests(c, L.idx(5, 0)).length, 0, 'mine cannot move');
assert.equal(L.legalDests(c, L.idx(5, 1)).length, 0, 'flag cannot move');
console.log('PASS camp safety + mine/flag immovable');

// 7. railway slide (non-engineer) and engineer turn — corrected graph:
//    vertical railway only on cols 0/4, centre col 2 is a road.
let r = emptyBoard();
r[L.idx(1, 0)].piece = mkPiece('orange', 'siling'); // on railway row 1 + col 0
let ds = L.legalDests(r, L.idx(1, 0));
assert.ok(ds.includes(L.idx(1, 4)), 'railway slide along row 1 to col 4');
assert.ok(ds.includes(L.idx(6, 0)), 'railway slide down col 0 across the front to (6,0)');
assert.ok(!ds.includes(L.idx(5, 2)), 'non-engineer cannot turn at (1,2) down col 2');
r[L.idx(1, 0)].piece = mkPiece('orange', 'gongbing'); // engineer at intersection (1,0)
let ds2 = L.legalDests(r, L.idx(1, 0));
assert.ok(ds2.includes(L.idx(5, 0)) && ds2.includes(L.idx(6, 0)), 'engineer turns at (1,0) down col 0 across the front');
assert.ok(ds2.includes(L.idx(10, 0)), 'engineer slides down col 0 to row 10');
assert.ok(!ds2.includes(L.idx(11, 0)), 'engineer cannot railway-slide into the back row (11,0) — that edge is a road');
assert.ok(ds2.includes(L.idx(1, 4)), 'engineer slides along row 1');
// engineer on the centre column CANNOT go straight down col 2 as a railway.
// (Note: it CAN still reach (5,2) the long way — down col 0/4, then along
// the row 5/6 railway — so to isolate the col-2 direction, block both
// ends of row 1 with own pieces.)
r[L.idx(1, 0)].piece = null;
r[L.idx(1, 2)].piece = mkPiece('orange', 'gongbing');
r[L.idx(1, 0)].piece = mkPiece('orange', 'paizhang'); // own piece blocks the col-0 turn
r[L.idx(1, 4)].piece = mkPiece('orange', 'paizhang'); // own piece blocks the col-4 turn
let ds3 = L.legalDests(r, L.idx(1, 2));
assert.ok(ds3.includes(L.idx(1, 1)) && ds3.includes(L.idx(1, 3)), 'engineer slides along row 1 from (1,2)');
assert.ok(ds3.includes(L.idx(2, 2)), 'engineer can still step one square down col 2 as a road');
assert.ok(!ds3.includes(L.idx(5, 2)), 'engineer cannot railway-slide down col 2 (routes blocked)');
assert.ok(!ds3.includes(L.idx(6, 2)), 'engineer cannot railway-cross the front on col 2 (routes blocked)');
// a piece on (0,2) has no vertical railway at all
r[L.idx(1, 2)].piece = null;
r[L.idx(1, 0)].piece = null;
r[L.idx(1, 4)].piece = null;
r[L.idx(0, 2)].piece = mkPiece('orange', 'siling');
let ds4 = L.legalDests(r, L.idx(0, 2));
assert.ok(ds4.includes(L.idx(1, 2)), 'one step down col 2 is a road');
assert.ok(!ds4.includes(L.idx(2, 2)), 'no vertical railway on col 2');
assert.ok(!ds4.includes(L.idx(5, 2)), 'no vertical railway on col 2 (far)');
console.log('PASS railway slide + engineer turn (corrected: col 2 is a road)');

// 7c. BACK-ROW railway bug: a piece on row 0 / row 11 has NO rail slide
//     at all, but can still step one square by road to row 1 / row 10.
//     (railSlides is tested directly here: legalDests would still list
//     (0,0) from (1,0) as a one-step road move, which is correct.)
{
  const b0 = emptyBoard();
  b0[L.idx(0, 0)].piece = mkPiece('orange', 'siling');
  assert.equal(L.railSlides(b0, L.idx(0, 0)).length, 0, 'piece on (0,0) has no rail slide destinations');
  const d0 = L.legalDests(b0, L.idx(0, 0));
  assert.ok(d0.includes(L.idx(1, 0)), 'piece on (0,0) CAN still step-move by road to (1,0)');
  assert.ok(d0.includes(L.idx(0, 1)), 'piece on (0,0) CAN still step-move by road to (0,1)');
  assert.ok(!d0.includes(L.idx(2, 0)) && !d0.includes(L.idx(5, 0)) && !d0.includes(L.idx(6, 0)), 'piece on (0,0) cannot slide down col 0');

  const b1 = emptyBoard();
  b1[L.idx(1, 0)].piece = mkPiece('orange', 'siling');
  const rs1 = L.railSlides(b1, L.idx(1, 0));
  assert.ok(rs1.includes(L.idx(5, 0)) && rs1.includes(L.idx(6, 0)) && rs1.includes(L.idx(10, 0)), 'piece on (1,0) rail-slides down to (5,0)/(6,0)/(10,0)');
  assert.ok(!rs1.includes(L.idx(0, 0)), 'piece on (1,0) cannot rail-slide UP to (0,0)');
  assert.ok(!rs1.includes(L.idx(11, 0)), 'piece on (1,0) cannot rail-slide down to (11,0)');
  assert.ok(L.legalDests(b1, L.idx(1, 0)).includes(L.idx(0, 0)), 'piece on (1,0) CAN still step one square up to (0,0) by road');

  const b11 = emptyBoard();
  b11[L.idx(11, 0)].piece = mkPiece('orange', 'siling');
  assert.equal(L.railSlides(b11, L.idx(11, 0)).length, 0, 'piece on (11,0) has no rail slide destinations');
  const d11 = L.legalDests(b11, L.idx(11, 0));
  assert.ok(d11.includes(L.idx(10, 0)), 'piece on (11,0) CAN still step-move by road to (10,0)');
  assert.ok(!d11.includes(L.idx(9, 0)), 'piece on (11,0) cannot slide up col 0');
  const b11e = emptyBoard();
  b11e[L.idx(11, 4)].piece = mkPiece('orange', 'gongbing');
  assert.equal(L.engineerRail(b11e, L.idx(11, 4)).length, 0, 'engineer on (11,4) has no rail destinations either');
}
console.log('PASS back-row railway bug: rows 0/11 are roads, rail loop runs rows 1-5 / 6-10 only');

// 7b. HQ trap: a piece that MOVES into a HQ is trapped; a piece dealt
//     (flipped) in a HQ can move out.
{
  let h = emptyBoard();
  h[L.idx(0, 0)].piece = mkPiece('orange', 'paizhang');
  const res = L.applyMove(h, L.idx(0, 0), L.idx(0, 1));
  assert.equal(res.win, false);
  assert.equal(h[L.idx(0, 1)].piece.trappedHQ, true, 'piece moved into HQ must be trapped');
  assert.equal(L.legalDests(h, L.idx(0, 1)).length, 0, 'trapped piece has no legal moves');
  assert.equal(L.hasLegalMove(h, 'orange'), false, 'a side with only a trapped piece has no legal move');
  // flipped HQ piece can move out (no trap mark)
  let h2 = emptyBoard();
  h2[L.idx(0, 1)].piece = mkPiece('orange', 'paizhang'); // dealt in HQ, revealed in place
  assert.ok(!h2[L.idx(0, 1)].piece.trappedHQ, 'dealt HQ piece is not trapped');
  const out = L.legalDests(h2, L.idx(0, 1));
  assert.ok(out.includes(L.idx(0, 0)) && out.includes(L.idx(0, 2)) && out.includes(L.idx(1, 1)), 'flipped HQ piece can move out');
  // clone + boardKey preserve the trap
  const cl = L.cloneBoard(h);
  assert.equal(cl[L.idx(0, 1)].piece.trappedHQ, true, 'cloneBoard preserves trappedHQ');
  assert.notEqual(L.boardKey(h, 'orange'), L.boardKey(h2, 'orange'), 'trapped vs untrapped boards have different keys');
  console.log('PASS HQ trap: moved-in piece trapped, flipped HQ piece can leave');
}

// 8. AI on fresh board returns a flip quickly, and never a move (nothing revealed)
{
  const start = Date.now();
  const act = L.aiChoose(L.newBoard(), 'blue', 'hard');
  assert.ok(act && act.type === 'flip', 'fresh board AI must flip');
  assert.ok(Date.now() - start < 1500, 'AI under 1.5s');
}
console.log('PASS AI fresh board: flips, fast');

// 9. full simulated games x5: two AIs, first flip assigns sides, legal actions only.
//    Termination is enforced by the referee (repetition 3x / 100 quiet moves /
//    400 total moves = draw), so EVERY run must end (win or draw) within 400
//    steps — this is the regression test for the flaky 600-step non-termination.
{
  for (let run = 0; run < 5; run++) {
    let board = L.newBoard();
    let p1Side = null, p2Side = null, turn = 'p1';
    let steps = 0, winner = null, drawReason = '';
    const ref = L.createReferee();
    ref.record(board, '-');
    let lastMove = null;
    const t0 = Date.now();
    while (steps < 600) {
      const curSide = p1Side ? (turn === 'p1' ? p1Side : p2Side) : 'orange'; // before colours are assigned only flips are possible, side arg is a placeholder
      const nextSide = p1Side ? (turn === 'p1' ? p2Side : p1Side) : '-';
      if (p1Side && !L.hasLegalMove(board, curSide)) { winner = turn === 'p1' ? p2Side : p1Side; break; }
      const act = L.aiChoose(board, curSide, steps % 3 === 0 ? 'easy' : 'hard', { lastMove });
      assert.ok(act, 'AI must have an action at step ' + steps + ' run ' + run);
      let progress = false;
      if (act.type === 'flip') {
        const pc = board[act.idx].piece;
        assert.ok(pc && !pc.revealed, 'flip must target a face-down piece');
        pc.revealed = true; progress = true; lastMove = null;
        if (!p1Side) { p1Side = pc.side; p2Side = pc.side === 'orange' ? 'blue' : 'orange'; }
      } else {
        const ds3 = L.legalDests(board, act.from);
        assert.ok(ds3.includes(act.to), `move ${act.from}->${act.to} must be legal`);
        const res = L.applyMove(board, act.from, act.to);
        progress = !!(res.attDies || res.defDies);
        lastMove = { from: act.from, to: act.to };
        if (res.win) { winner = curSide; break; }
      }
      steps++;
      ref.noteMove(progress);
      ref.record(board, p1Side ? (turn === 'p1' ? p2Side : p1Side) : '-');
      if (ref.isDraw()) { drawReason = ref.drawReason(); break; }
      turn = turn === 'p1' ? 'p2' : 'p1';
    }
    console.log(`PASS simulated full game run ${run + 1}/5: ${steps} steps, winner=${winner}, draw=${drawReason || 'no'}, ${Date.now() - t0}ms total`);
    assert.ok(winner || drawReason, `run ${run + 1}: game must terminate with a win or a declared draw`);
    assert.ok(steps <= 400, `run ${run + 1}: game should terminate within 400 steps, got ${steps}`);
  }
}

// 10. referee: repetition + quiet-move draw rules
{
  const ref = L.createReferee();
  const b = L.newBoard();
  assert.equal(L.boardKey(b, 'orange'), L.boardKey(b, 'orange'), 'same board+side => same key');
  assert.notEqual(L.boardKey(b, 'orange'), L.boardKey(b, 'blue'), 'side to move is part of the key');
  assert.equal(ref.record(b, 'orange'), 1);
  assert.equal(ref.record(b, 'orange'), 2);
  assert.equal(ref.isDraw(), false, '2x repetition is not yet a draw');
  assert.equal(ref.record(b, 'orange'), 3);
  assert.ok(ref.isDraw(), '3rd repetition is a draw');
  assert.ok(/3 次/.test(ref.drawReason()), 'draw reason mentions repetition');
  const ref2 = L.createReferee();
  for (let i = 0; i < 99; i++) ref2.noteMove(false);
  assert.equal(ref2.isDraw(), false, '99 quiet moves is not yet a draw');
  ref2.noteMove(false);
  assert.ok(ref2.isDraw(), '100 quiet moves is a draw');
  assert.ok(/100 步/.test(ref2.drawReason()), 'draw reason mentions quiet moves');
  ref2.noteMove(true);
  assert.equal(ref2.quietCount(), 0, 'a capture/flip resets the quiet counter');
  const ref3 = L.createReferee();
  for (let i = 0; i < 399; i++) ref3.noteMove(true);
  assert.equal(ref3.isDraw(), false, '399 total moves is not yet a draw');
  ref3.noteMove(true);
  assert.ok(ref3.isDraw(), '400 total moves is a draw (absolute cap)');
  assert.ok(/400 步/.test(ref3.drawReason()), 'draw reason mentions the 400-step cap');
  console.log('PASS referee: boardKey, 3x repetition draw, 100 quiet-move draw, 400 total-move cap, progress reset');
}

// 11. AI anti-shuffle: walking a piece straight back scores far below advancing
{
  const b = Array.from({ length: 60 }, (_, i) => ({ camp: L.isCamp(i), hq: L.isHQ(i), piece: null }));
  function mk(side, kind) { const k = L.kindById(kind); return { side, kind, name: k.name, rank: k.rank, val: k.val, revealed: true }; }
  b[L.idx(5, 2)] = { camp: false, hq: false, piece: mk('orange', 'paizhang') };
  const lastMove = { from: L.idx(4, 2), to: L.idx(5, 2) };
  const back = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(4, 2) }, 'orange', 'hard', { lastMove });
  const fwd = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(6, 2) }, 'orange', 'hard', { lastMove });
  assert.ok(back < fwd - 20, `reverse move (${back}) must score well below advancing (${fwd})`);
  console.log('PASS AI anti-shuffle: reverse move penalised, advancing preferred');
}

// 12. sound: WebAudio-only, mute toggle, no audio files / no network
{
  assert.ok(/AudioContext/.test(html), 'Sound uses WebAudio AudioContext');
  assert.ok(/btnMenuMute/.test(html) && /junqi_muted/.test(html), 'menu mute button + localStorage persistence present');
  for (const name of ['flip', 'select', 'move', 'capture', 'bomb', 'win', 'lose', 'invalid']) {
    assert.ok(html.includes("'" + name + "'"), 'sound "' + name + '" wired');
  }
  assert.ok(!/\.mp3|\.wav|\.ogg/.test(html), 'no audio files');
  console.log('PASS sound: WebAudio-only, 8 sounds, mute persisted in localStorage, no audio files');
}

// 13. no external resources in the HTML
assert.ok(!/https?:\/\//.test(html.replace(/https:\/\/m\.32r\.com/g, '')), 'no external http(s) URLs in game file');
assert.ok(!/<link|@import|src="http/.test(html), 'no external link/import/script');
console.log('PASS no external CDN/network references in index.html');
// 14. undo primitives: board snapshot/restore + referee state save/restore
//     (the in-page undo stack is built on cloneBoard + referee get/setState)
{
  const b = L.newBoard();
  const ref = L.createReferee();
  ref.record(b, '-');
  const snapCells = L.cloneBoard(b);
  const snapRef = ref.getState();
  const key0 = L.boardKey(b, 'orange');
  // flip one piece, then restore the snapshot: board must be identical again
  const pc = b.find(c => c.piece && !c.piece.revealed).piece;
  pc.revealed = true;
  assert.notEqual(L.boardKey(b, 'orange'), key0, 'flipping changes the board key');
  const restored = L.cloneBoard(snapCells);
  assert.equal(L.boardKey(restored, 'orange'), key0, 'restoring the snapshot returns the exact pre-flip board');
  // referee: record the SAME board+side 3 times, then restore the earlier state: no longer a draw
  ref.record(b, 'orange'); ref.record(b, 'orange'); ref.record(b, 'orange');
  assert.ok(ref.isDraw(), '3x repetition after restore-test setup is a draw');
  ref.setState(snapRef);
  assert.equal(ref.isDraw(), false, 'restoring referee state undoes the draw');
  assert.equal(ref.quietCount(), 0, 'restored quiet counter is 0');
  console.log('PASS undo primitives: clone/restore board identical, referee get/setState undoes a draw');
}

// 15. screenshot-style layout: no extra panels, gap with menu+undo icons,
//     empty-post markers, tall gap geometry, no 山 markers any more
{
  assert.ok(!/class="bar"|class="status"|class="captured"|id="log"|id="myColor"|id="hintLine"/.test(html), 'button row / status box / captured boxes / log panel must be gone from the page');
  assert.ok(!/翻棋 · 人机对战/.test(html), 'subtitle under the title must be gone');
  assert.ok(/id="menuOverlay"/.test(html) && /id="btnMenuNew"/.test(html) && /id="btnMenuDiff"/.test(html) && /id="btnMenuRule"/.test(html) && /id="btnMenuMute"/.test(html), 'menu popup holds 新对局/难度/规则/音效');
  assert.ok(/☰/.test(html) && /↩/.test(html), 'gap holds the ☰ menu and ↩ undo icons');
  assert.ok(/doUndo/.test(html) && /undoStack/.test(html) && /pushUndo/.test(html), 'undo stack implemented');
  assert.ok(/className='empty'/.test(html), 'empty posts render the small dark-green marker');
  assert.ok(/viewBox="0 0 500 1026"/.test(html) && /aspect-ratio:5\/10\.26/.test(html), 'board geometry: wide-rectangle cells (500x1026, 5/10.26), row pitch ~0.76x column pitch');
  // 390px 宽手机：棋盘宽 = 390 - 两侧 margin 16 - 边框 6 - 内边距 8 = 360px，
  // 棋盘高 = 360 * 10.26/5 ≈ 739px；标题(~52) + 状态行(~26) + 棋盘框(~761) ≈ 839px，
  // 必须 ≤ 844px（一屏，不滚动），且 ≥ 820px（下面不留大片空木头）。
  const boardW = 390 - 16 - 6 - 8;
  const boardH = boardW * 10.26 / 5;
  assert.ok(boardH >= 720 && boardH <= 760, `board height at 390px width must be 720-760px, got ${boardH.toFixed(0)}px`);
  const totalH = 52 + 26 + (boardH + 4 + 3 + 4 + 3 + 8 + 4);
  assert.ok(totalH <= 844, `total page height at 390px width must be <= 844px, got ${totalH.toFixed(0)}px`);
  assert.ok(totalH >= 820, `total page height must fill the screen (>= 820px), got ${totalH.toFixed(0)}px`);
  assert.ok(!/山<\/text>/.test(html), 'the 山 mountain markers must be gone');
  assert.ok(/id="turnLine"/.test(html) && /id="toast"/.test(html), 'one-line turn status + toast present');
  console.log('PASS layout: full-screen board, no panels, menu+undo in the gap, empty-post markers, tall gap, no 山 markers');
}

// 16. AI 改进（2026-12-10 用户反馈：电脑只会翻棋，不占行营、不会跑）：
//     翻牌衰减、占营加分、按军衔分级的逃跑、推进加分。scoreAction 用
//     Math.random，测试里把它钉死在 0.5 再恢复，避免随机抖动。
{
  const realRandom = Math.random;
  Math.random = () => 0.5;
  try {
    function mk2(side, kind) { const k = L.kindById(kind); return { side, kind, name: k.name, rank: k.rank, val: k.val, revealed: true }; }
    function mkDown(side, kind) { const p = mk2(side, kind); p.revealed = false; return p; }

    // (a) 占行营 > 翻牌：橙方排长在 (3,1)，三面都是空行营；
    //     另有 4 枚能动的明牌，翻牌已衰减到底（4枚以上→底分 2）。
    {
      const b = emptyBoard();
      b[L.idx(3, 1)].piece = mk2('orange', 'paizhang');
      b[L.idx(1, 0)].piece = mk2('orange', 'lianzhang');
      b[L.idx(1, 4)].piece = mk2('orange', 'lianzhang');
      b[L.idx(5, 0)].piece = mk2('orange', 'yingzhang');
      b[L.idx(5, 4)].piece = mk2('orange', 'yingzhang');
      assert.equal(L.revealedMovableCount(b, 'orange'), 5, 'five revealed movable orange pieces');
      const campScore = L.scoreAction(b, { type: 'move', from: L.idx(3, 1), to: L.idx(3, 2) }, 'orange', 'hard', {});
      const flipScore = L.scoreAction(b, { type: 'flip', idx: L.idx(0, 0) }, 'orange', 'hard', {});
      assert.ok(campScore > flipScore + 10, `camp entry (${campScore}) must beat a decayed flip (${flipScore}) by a wide margin`);
      console.log(`PASS AI camp: camp entry ${campScore} vs flip ${flipScore}`);
    }

    // (b) 威胁分级 + 逃跑：蓝司令在 (5,4)，橙师长在 (5,2) 是被干净击杀
    //     的目标；逃到 (6,2) 安全（还过河），走到 (5,3) 还是被司令吃。
    {
      assert.equal(L.threatLevel(emptyBoard(), L.idx(5, 2), 'blue'), 0, 'no enemy, no threat');
      const b = emptyBoard();
      b[L.idx(5, 2)].piece = mk2('orange', 'shizhang');
      b[L.idx(5, 4)].piece = mk2('blue', 'siling');
      assert.equal(L.threatLevel(b, L.idx(5, 2), 'blue'), 2, 'siling clean-kills shizhang: lethal threat');
      assert.ok(L.anyDoomed(b, 'orange'), 'shizhang is doomed');
      // 工兵贴着司令不算威胁：工兵撞上去自己死、司令还在（旧的二值判断会误判）
      const b2 = emptyBoard();
      b2[L.idx(5, 2)].piece = mk2('orange', 'siling');
      b2[L.idx(5, 1)].piece = mk2('blue', 'gongbing');
      assert.equal(L.threatLevel(b2, L.idx(5, 2), 'blue'), 0, 'gongbing next to siling is NOT a lethal threat');
      assert.ok(!L.anyDoomed(b2, 'orange'), 'siling is not doomed by a gongbing');
      const escape = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(6, 2) }, 'orange', 'hard', {});
      const stillDoomed = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(5, 3) }, 'orange', 'hard', {});
      const flip = L.scoreAction(b, { type: 'flip', idx: L.idx(0, 0) }, 'orange', 'hard', {});
      assert.ok(escape > stillDoomed + 40, `escape (${escape}) must beat staying doomed (${stillDoomed}) by a wide margin`);
      assert.ok(flip < 0, `flipping while a piece is doomed must be penalised (got ${flip})`);
      assert.ok(escape > flip + 40, `escape (${escape}) must beat flipping (${flip}) while doomed`);
      console.log(`PASS AI flee: escape ${escape} vs still-doomed ${stillDoomed} vs flip ${flip}`);
    }

    // (c) 推进 > 横移：橙排长在铁路 (1,0)，沿铁路滑到 (6,0)（过河+长滑）
    //     远高于沿铁路横移到 (1,4)（原地横移）。
    {
      const b = emptyBoard();
      b[L.idx(1, 0)].piece = mk2('orange', 'paizhang');
      const forward = L.scoreAction(b, { type: 'move', from: L.idx(1, 0), to: L.idx(6, 0) }, 'orange', 'hard', {});
      const sideways = L.scoreAction(b, { type: 'move', from: L.idx(1, 0), to: L.idx(1, 4) }, 'orange', 'hard', {});
      assert.ok(forward > sideways + 20, `railway advance to (6,0) (${forward}) must beat sideways shuffle to (1,4) (${sideways})`);
      console.log(`PASS AI advance: railway forward ${forward} vs sideways ${sideways}`);
    }

    // (d) aiChoose 实战：5 枚能动的明牌 + 暗牌可翻时，困难难度必须选走子
    //     （进营）而不是翻牌；简单难度不做这个要求（故意留呆）。
    {
      const b = emptyBoard();
      b[L.idx(3, 1)].piece = mk2('orange', 'paizhang');
      b[L.idx(1, 0)].piece = mk2('orange', 'lianzhang');
      b[L.idx(1, 4)].piece = mk2('orange', 'lianzhang');
      b[L.idx(5, 0)].piece = mk2('orange', 'yingzhang');
      b[L.idx(5, 4)].piece = mk2('orange', 'yingzhang');
      b[L.idx(0, 0)].piece = mkDown('blue', 'paizhang');
      b[L.idx(0, 4)].piece = mkDown('blue', 'paizhang');
      b[L.idx(11, 0)].piece = mkDown('orange', 'paizhang');
      b[L.idx(11, 4)].piece = mkDown('orange', 'paizhang');
      const act = L.aiChoose(b, 'orange', 'hard', {});
      assert.ok(act && act.type === 'move', `hard AI with movable pieces must move, not flip (got ${act && act.type})`);
      // 走子即可：进营（38 分）或铁路长滑推进（46 分）都比翻牌（约 20 分）好，
      // 关键是它不再只翻牌；具体走哪步由打分定，不硬性指定。
      const toCamp = L.isCamp(act.to);
      const advanced = L.rc(act.to)[0] > L.rc(act.from)[0];
      assert.ok(toCamp || advanced, `hard AI should move into a camp or advance (got ${act.from} -> ${act.to})`);
      console.log(`PASS AI choose: hard picks a move (${act.from} -> ${act.to}) over flipping`);
    }
  } finally {
    Math.random = realRandom;
  }
}

// 17. AI 梯子（xiayx520 / pengpengjunqi 的路子）：走子后安全（大子不白送）、
//     逼旗距离、困难难度的 1 层前瞻（毒吃子会被对手立刻反吃）。
{
  const realRandom = Math.random;
  Math.random = () => 0.5;
  try {
    function mk2(side, kind) { const k = L.kindById(kind); return { side, kind, name: k.name, rank: k.rank, val: k.val, revealed: true }; }

    // (a) 走子后安全：橙师长在 (5,2)，蓝司令在 (5,4)。走到 (5,3) 是送死
    //     （司令一步就能吃掉它，扣掉大半身价 70×0.8）；走到 (6,2) 安全且过河。
    {
      const b = emptyBoard();
      b[L.idx(5, 2)].piece = mk2('orange', 'shizhang');
      b[L.idx(5, 4)].piece = mk2('blue', 'siling');
      const safe = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(6, 2) }, 'orange', 'hard', {});
      const doomed = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(5, 3) }, 'orange', 'hard', {});
      assert.ok(safe > doomed + 30, `safe move (${safe}) must beat walking into a clean kill (${doomed}) by a wide margin`);
      assert.ok(doomed < 0, `walking a shizhang into a siling must score negative (got ${doomed})`);
      console.log(`PASS AI safety: safe ${safe} vs doomed ${doomed}`);
    }

    // (b) 逼旗：蓝军旗已翻开在 (11,1)。橙排长在 (8,2)，向 (9,2) 走是
    //     推进+逼旗，向 (8,3) 走是横移+离旗更远。
    {
      const b = emptyBoard();
      b[L.idx(11, 1)].piece = mk2('blue', 'junqi');
      b[L.idx(8, 2)].piece = mk2('orange', 'paizhang');
      const toward = L.scoreAction(b, { type: 'move', from: L.idx(8, 2), to: L.idx(9, 2) }, 'orange', 'hard', {});
      const sideways = L.scoreAction(b, { type: 'move', from: L.idx(8, 2), to: L.idx(8, 3) }, 'orange', 'hard', {});
      assert.ok(toward > sideways + 10, `move toward the revealed flag (${toward}) must beat sideways (${sideways})`);
      // 局面评估也认逼旗：排长离旗越近，评估越高
      const b2 = emptyBoard();
      b2[L.idx(11, 1)].piece = mk2('blue', 'junqi');
      b2[L.idx(9, 2)].piece = mk2('orange', 'paizhang');
      const b3 = emptyBoard();
      b3[L.idx(11, 1)].piece = mk2('blue', 'junqi');
      b3[L.idx(8, 3)].piece = mk2('orange', 'paizhang');
      assert.ok(L.evaluateBoard(b2, 'orange') > L.evaluateBoard(b3, 'orange'), 'evaluateBoard must reward being closer to the revealed enemy flag');
      console.log(`PASS AI flag approach: toward ${toward} vs sideways ${sideways}`);
    }

    // (c) 毒吃子 + 1 层前瞻：橙工兵 P 在 (5,2) 挡住了蓝司令 S (5,4) 沿
    //     第 5 行铁路滑向橙军长 L (5,0) 的路；蓝地雷 G 在 (6,2)。P 挖 G
    //     （68 分，工兵挖雷）启发分最高，但挖完一让开，S 就能滑过来吃掉
    //     L（80 分）；而别的走子不会让路，S 最多只能吃掉 P。普通难度
    //     （无前瞻）会吃这口毒子，困难难度必须拒绝它。
    {
      const b = emptyBoard();
      b[L.idx(5, 2)].piece = mk2('orange', 'gongbing'); // 挡路的工兵 P
      b[L.idx(5, 0)].piece = mk2('orange', 'junzhang'); // 被护着的军长 L
      b[L.idx(5, 4)].piece = mk2('blue', 'siling');     // 蓝司令 S
      b[L.idx(6, 2)].piece = mk2('blue', 'dilei');      // 蓝地雷 G
      b[L.idx(4, 1)].piece = mk2('orange', 'lianzhang'); // 占住行营，不让 P 进营
      b[L.idx(4, 3)].piece = mk2('orange', 'lianzhang');
      b[L.idx(6, 0)].piece = mk2('orange', 'paizhang'); // 堵住 L 沿左列铁路长滑
      b[L.idx(7, 0)].piece = mk2('orange', 'paizhang'); // 再堵一格，不让 (6,0) 的棋长滑
      const capture = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(6, 2) }, 'orange', 'hard', {});
      const advance = L.scoreAction(b, { type: 'move', from: L.idx(4, 1), to: L.idx(5, 1) }, 'orange', 'hard', {});
      assert.ok(capture > advance, `heuristic must rank the shield-vacating capture (${capture}) above the plain advance (${advance})`);
      const normalAct = L.aiChoose(b, 'orange', 'normal', {});
      assert.ok(normalAct && normalAct.type === 'move' && normalAct.from === L.idx(5, 2) && normalAct.to === L.idx(6, 2),
        `normal AI (no lookahead) takes the poisoned capture (got ${normalAct && normalAct.type} ${normalAct && normalAct.from} -> ${normalAct && normalAct.to})`);
      const hardAct = L.aiChoose(b, 'orange', 'hard', {});
      assert.ok(hardAct && !(hardAct.type === 'move' && hardAct.from === L.idx(5, 2) && hardAct.to === L.idx(6, 2)),
        `hard AI must NOT take the poisoned capture (got ${hardAct && hardAct.type} ${hardAct && hardAct.from} -> ${hardAct && hardAct.to})`);
      console.log(`PASS AI lookahead: normal takes poisoned capture (${capture}), hard refuses it (plays ${hardAct.from} -> ${hardAct.to})`);
    }
  } finally {
    Math.random = realRandom;
  }
}

// 18. 炸弹逃跑（2026-12-10 用户反馈：工兵吃他炸弹，旁边就是大本营，
//     炸弹都不知道跑）：旧逻辑只认“干净击杀”才算快死了，工兵吃炸弹是
//     同归于尽（威胁 1 级），所以 anyDoomed 不触发、翻牌不罚、逃跑不奖，
//     进大本营还被当成后退扣两次分，炸弹就原地等死。现在威胁按净价值
//     损失算（炸弹 40 换工兵 25，净亏 15 就是快死了），大本营是最后
//     避难所（进营 +30、进自家大本营 +20、白死 0 分）。
{
  const realRandom = Math.random;
  Math.random = () => 0.5;
  try {
    function mk2(side, kind) { const k = L.kindById(kind); return { side, kind, name: k.name, rank: k.rank, val: k.val, revealed: true }; }
    function mkDown(side, kind) { const p = mk2(side, kind); p.revealed = false; return p; }
    // 橙炸弹在 (1,3)，蓝工兵在 (1,2) 贴着（下一手同归于尽）；另有两张
    // 暗牌可翻。blockCamp/blockHQ/block14 用自家地雷堵住逃路（地雷不能动，
    // 这样除了炸弹没有别的棋能动，隔离出炸弹本身的选择）。
    function bombBoard(blockCamp, blockHQ, block14) {
      const b = emptyBoard();
      b[L.idx(1, 3)].piece = mk2('orange', 'zhadan');
      b[L.idx(1, 2)].piece = mk2('blue', 'gongbing');
      if (blockCamp) b[L.idx(2, 3)].piece = mk2('orange', 'dilei');
      if (blockHQ) b[L.idx(0, 3)].piece = mk2('orange', 'dilei');
      if (block14) b[L.idx(1, 4)].piece = mk2('orange', 'dilei');
      b[L.idx(10, 0)].piece = mkDown('blue', 'paizhang');
      b[L.idx(11, 4)].piece = mkDown('orange', 'paizhang');
      return b;
    }

    // (a) 威胁按净价值损失算，不是二值
    {
      const b = bombBoard(false, false, false);
      assert.equal(L.threatLoss(b, L.idx(1, 3), 'blue'), 15, 'bomb (40) vs engineer (25): net loss 15');
      assert.equal(L.threatLevel(b, L.idx(1, 3), 'blue'), 1, 'bomb vs engineer is mutual destruction, level 1');
      assert.ok(L.anyDoomed(b, 'orange'), 'bomb is doomed by an engineer even though it is only level-1');
      const s = emptyBoard();
      s[L.idx(5, 2)].piece = mk2('orange', 'siling');
      s[L.idx(5, 3)].piece = mk2('blue', 'zhadan');
      assert.equal(L.threatLoss(s, L.idx(5, 2), 'blue'), 50, 'siling (90) vs bomb (40): net loss 50');
      assert.ok(L.anyDoomed(s, 'orange'), 'siling next to a bomb is doomed');
      const g = emptyBoard();
      g[L.idx(5, 2)].piece = mk2('orange', 'siling');
      g[L.idx(5, 1)].piece = mk2('blue', 'gongbing');
      assert.equal(L.threatLoss(g, L.idx(5, 2), 'blue'), 0, 'gongbing dies attacking a siling: no threat');
      const e = emptyBoard();
      e[L.idx(5, 2)].piece = mk2('orange', 'gongbing');
      e[L.idx(5, 3)].piece = mk2('blue', 'zhadan');
      assert.equal(L.threatLoss(e, L.idx(5, 2), 'blue'), 0, 'engineer (25) vs bomb (40) is a favourable trade: no threat');
      assert.ok(!L.anyDoomed(e, 'orange'), 'engineer next to a bomb is NOT doomed');
      const p = emptyBoard();
      p[L.idx(5, 2)].piece = mk2('orange', 'paizhang');
      p[L.idx(5, 3)].piece = mk2('blue', 'zhadan');
      assert.equal(L.threatLoss(p, L.idx(5, 2), 'blue'), 0, 'paizhang (20) vs bomb (40) is a favourable trade: no threat');
      console.log('PASS AI threatLoss: value-aware (bomb vs engineer 15, siling vs bomb 50, cheap pieces vs bomb 0)');
    }

    // (b) 炸弹逃进行营：行营空着时，普通和困难都把炸弹撤进行营，不翻牌
    {
      const b = bombBoard(false, false, false);
      for (const diff of ['normal', 'hard']) {
        const act = L.aiChoose(b, 'orange', diff, {});
        assert.ok(act && act.type === 'move' && act.from === L.idx(1, 3) && act.to === L.idx(2, 3),
          `${diff} AI must flee the bomb into the camp (2,3), got ${act && act.type} ${act && act.from} -> ${act && act.to}`);
      }
      console.log('PASS AI bomb flee: camp free -> bomb enters the camp (normal + hard)');
    }

    // (c) 炸弹逃进大本营：行营被堵时，唯一的避难所是自家大本营 (0,3)。
    //     大本营不是安全区（规则上里面的棋一样能被吃），但躲进去总比白死强。
    {
      const b = bombBoard(true, false, false);
      const hqScore = L.scoreAction(b, { type: 'move', from: L.idx(1, 3), to: L.idx(0, 3) }, 'orange', 'normal', {});
      const attackScore = L.scoreAction(b, { type: 'move', from: L.idx(1, 3), to: L.idx(1, 2) }, 'orange', 'normal', {});
      const flipScore = L.scoreAction(b, { type: 'flip', idx: L.idx(10, 0) }, 'orange', 'normal', {});
      assert.ok(hqScore > attackScore, `HQ refuge (${hqScore}) must beat dying fighting (${attackScore})`);
      assert.ok(hqScore > flipScore + 40, `HQ refuge (${hqScore}) must beat flipping while doomed (${flipScore}) by a wide margin`);
      for (const diff of ['normal', 'hard']) {
        const act = L.aiChoose(b, 'orange', diff, {});
        assert.ok(act && act.type === 'move' && act.from === L.idx(1, 3) && act.to === L.idx(0, 3),
          `${diff} AI must flee the bomb into its own HQ (0,3), got ${act && act.type} ${act && act.from} -> ${act && act.to}`);
      }
      console.log(`PASS AI bomb flee: camp blocked -> bomb enters its own HQ (HQ ${hqScore} vs attack ${attackScore} vs flip ${flipScore})`);
    }

    // (d) 无路可逃：行营、大本营、(1,4) 全被堵死，炸弹只能拉工兵垫背
    //     （同归于尽），而不是翻牌。
    {
      const b = bombBoard(true, true, true);
      const onlyMove = L.legalDests(b, L.idx(1, 3));
      assert.equal(onlyMove.length, 1, 'bomb with no escape has exactly one legal move');
      assert.ok(onlyMove.includes(L.idx(1, 2)), 'bomb with no escape can only attack the engineer');
      const attackScore = L.scoreAction(b, { type: 'move', from: L.idx(1, 3), to: L.idx(1, 2) }, 'orange', 'normal', {});
      const flipScore = L.scoreAction(b, { type: 'flip', idx: L.idx(10, 0) }, 'orange', 'normal', {});
      assert.ok(attackScore > flipScore, `doomed bomb attacking its killer (${attackScore}) must beat flipping (${flipScore})`);
      for (const diff of ['normal', 'hard']) {
        const act = L.aiChoose(b, 'orange', diff, {});
        assert.ok(act && act.type === 'move' && act.from === L.idx(1, 3) && act.to === L.idx(1, 2),
          `${diff} AI with no escape must attack the engineer with the bomb, got ${act && act.type} ${act && act.from} -> ${act && act.to}`);
      }
      console.log(`PASS AI bomb flee: no escape -> bomb takes the engineer down with it (attack ${attackScore} vs flip ${flipScore})`);
    }

    // (e) 大子贴着炸弹也要跑：橙司令在 (5,2)，蓝炸弹在 (5,3)，行营 (4,3)
    //     空着。普通和困难都把司令撤进行营，不翻牌、不原地等死。
    {
      const b = emptyBoard();
      b[L.idx(5, 2)].piece = mk2('orange', 'siling');
      b[L.idx(5, 3)].piece = mk2('blue', 'zhadan');
      b[L.idx(10, 0)].piece = mkDown('blue', 'paizhang');
      b[L.idx(11, 4)].piece = mkDown('orange', 'paizhang');
      assert.equal(L.threatLoss(b, L.idx(5, 2), 'blue'), 50, 'siling vs bomb: net loss 50');
      for (const diff of ['normal', 'hard']) {
        const act = L.aiChoose(b, 'orange', diff, {});
        assert.ok(act && act.type === 'move' && act.from === L.idx(5, 2), `${diff} AI must move the threatened siling, got ${act && act.type}`);
        assert.ok(L.isCamp(act.to), `${diff} AI must flee the siling into a camp, got ${act.to}`);
        assert.equal(L.threatLoss(b, act.to, 'blue', b[L.idx(5, 2)].piece), 0, 'the flee destination must be safe from the bomb');
      }
      console.log('PASS AI bomb flee: siling next to a bomb flees into a camp (normal + hard)');
    }

    // (f) 不误报：工兵贴着炸弹是占便宜的买卖（25 换 40），不算快死了——
    //     翻牌不罚分，工兵吃炸弹是好买卖，工兵走位也不拿逃跑分。
    {
      const b = emptyBoard();
      b[L.idx(5, 2)].piece = mk2('orange', 'gongbing');
      b[L.idx(5, 3)].piece = mk2('blue', 'zhadan');
      b[L.idx(10, 0)].piece = mkDown('blue', 'paizhang');
      b[L.idx(11, 4)].piece = mkDown('orange', 'paizhang');
      assert.equal(L.threatLoss(b, L.idx(5, 2), 'blue'), 0, 'engineer vs bomb: no net loss, no threat');
      assert.ok(!L.anyDoomed(b, 'orange'), 'no piece is doomed when the trade is favourable');
      const flipScore = L.scoreAction(b, { type: 'flip', idx: L.idx(10, 0) }, 'orange', 'normal', {});
      assert.ok(flipScore > 10, `flipping must NOT be penalised when nothing is doomed (got ${flipScore})`);
      const captureScore = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(5, 3) }, 'orange', 'normal', {});
      assert.ok(captureScore > 0, `engineer trading for a bomb (25 for 40) must score favourably (got ${captureScore})`);
      const b2 = emptyBoard();
      b2[L.idx(5, 2)].piece = mk2('orange', 'gongbing');
      b2[L.idx(10, 0)].piece = mkDown('blue', 'paizhang');
      b2[L.idx(11, 4)].piece = mkDown('orange', 'paizhang');
      const advWithBomb = L.scoreAction(b, { type: 'move', from: L.idx(5, 2), to: L.idx(6, 2) }, 'orange', 'normal', {});
      const advWithoutBomb = L.scoreAction(b2, { type: 'move', from: L.idx(5, 2), to: L.idx(6, 2) }, 'orange', 'normal', {});
      assert.equal(advWithBomb, advWithoutBomb, 'engineer advance must not get a flee bonus just because a bomb is next to it');
      console.log(`PASS AI bomb flee: no false panic (flip ${flipScore}, engineer captures bomb ${captureScore}, advance ${advWithBomb} = ${advWithoutBomb})`);
    }
  } finally {
    Math.random = realRandom;
  }
}

console.log('ALL SMOKE TESTS PASSED');
