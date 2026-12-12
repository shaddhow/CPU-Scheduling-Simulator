/* Run with: node sim.test.js */
'use strict';
const { sim } = require('./sim.js');

let failures = 0;
function ok(cond, msg) {
  if (cond) console.log('ok   - ' + msg);
  else { failures++; console.error('FAIL - ' + msg); }
}
function eq(actual, expected, msg) {
  ok(JSON.stringify(actual) === JSON.stringify(expected), msg + ' (got ' + JSON.stringify(actual) + ')');
}
function proc(r, id) { return r.P.find(p => p.id === id); }
function tl(r) { return r.tl.map(s => s.id + ':' + s.s + '-' + s.e).join(', '); }
function P(id, at, bt, pr) { return { id, at, bt, pr: pr || 0 }; }

/* ---------- Known examples ---------- */
(function () {
  const r = sim([P('P1', 0, 5), P('P2', 1, 3), P('P3', 2, 8)], 'FCFS');
  eq(tl(r), 'P1:0-5, P2:5-8, P3:8-16', 'FCFS timeline');
  eq([proc(r, 'P1').tat, proc(r, 'P1').wt, proc(r, 'P1').rt], [5, 0, 0], 'FCFS P1 metrics');
  eq([proc(r, 'P2').tat, proc(r, 'P2').wt, proc(r, 'P2').rt], [7, 4, 4], 'FCFS P2 metrics');
  eq(r.end, 16, 'FCFS end');
})();

(function () {
  const r = sim([P('P1', 0, 7), P('P2', 1, 2), P('P3', 2, 1)], 'SJF');
  eq(tl(r), 'P1:0-7, P3:7-8, P2:8-10', 'SJF timeline');
  eq([proc(r, 'P2').tat, proc(r, 'P2').wt], [9, 7], 'SJF P2 metrics');
  eq([proc(r, 'P3').tat, proc(r, 'P3').wt], [6, 5], 'SJF P3 metrics');
})();

(function () {
  const r = sim([P('P1', 0, 7), P('P2', 1, 2), P('P3', 2, 1)], 'SRTF');
  eq(tl(r), 'P1:0-1, P2:1-3, P3:3-4, P1:4-10', 'SRTF timeline');
  eq([proc(r, 'P1').tat, proc(r, 'P1').wt, proc(r, 'P1').rt], [10, 3, 0], 'SRTF P1 metrics');
  eq([proc(r, 'P2').tat, proc(r, 'P2').wt], [2, 0], 'SRTF P2 metrics');
  eq([proc(r, 'P3').tat, proc(r, 'P3').wt, proc(r, 'P3').rt], [2, 1, 1], 'SRTF P3 metrics');
})();

(function () {
  const input = [P('P1', 0, 5, 2), P('P2', 1, 3, 1)];
  const rn = sim(input, 'PRI');
  eq(tl(rn), 'P1:0-5, P2:5-8', 'Priority non-preemptive timeline');
  const rp = sim(input, 'PRIP');
  eq(tl(rp), 'P1:0-1, P2:1-4, P1:4-8', 'Priority preemptive timeline');
  eq([proc(rp, 'P1').tat, proc(rp, 'P1').wt], [8, 3], 'Priority preemptive P1 metrics');
})();

(function () {
  const r = sim([P('P1', 0, 5), P('P2', 1, 4)], 'RR', 2);
  eq(tl(r), 'P1:0-2, P2:2-4, P1:4-6, P2:6-8, P1:8-9', 'RR q=2 timeline');
  eq([proc(r, 'P1').tat, proc(r, 'P1').wt, proc(r, 'P1').rt], [9, 4, 0], 'RR P1 metrics');
  eq([proc(r, 'P2').tat, proc(r, 'P2').wt, proc(r, 'P2').rt], [7, 3, 1], 'RR P2 metrics');
})();

(function () {
  const r = sim([P('P1', 0, 5), P('P2', 1, 2), P('P3', 2, 1)], 'HRRN');
  eq(tl(r), 'P1:0-5, P3:5-6, P2:6-8', 'HRRN timeline');
  eq([proc(r, 'P2').wt, proc(r, 'P3').wt], [5, 3], 'HRRN waiting times');
})();

(function () {
  const r = sim([P('P1', 0, 5), P('P2', 0, 1)], 'MLFQ');
  eq(tl(r), 'P1:0-2, P2:2-3, P1:3-6', 'MLFQ timeline');
  eq([proc(r, 'P1').tat, proc(r, 'P1').wt], [6, 1], 'MLFQ P1 metrics');
  eq([proc(r, 'P2').tat, proc(r, 'P2').wt], [3, 2], 'MLFQ P2 metrics');
})();

(function () {
  const r = sim([P('P1', 3, 2), P('P2', 0, 1)], 'FCFS');
  eq(tl(r), 'P2:0-1, idle:1-3, P1:3-5', 'idle gap timeline');
  eq(r.end, 5, 'idle gap end');
})();

(function () {
  const r = sim([P('P1', 0, 0), P('P2', 1, 2)], 'FCFS');
  eq(r.P.length, 1, 'zero-burst process is ignored');
  eq(tl(r), 'idle:0-1, P2:1-3', 'zero-burst leaves the rest intact');
})();

/* ---------- Event-driven preemptive engine vs a 1-unit reference ---------- */
function merge(parts) {
  const out = [];
  parts.forEach(p => {
    const last = out[out.length - 1];
    if (last && last.id === p.id && last.e === p.s) last.e = p.e;
    else out.push({ ...p });
  });
  return out;
}
function reference(ps, algo) {
  const P = ps.map(p => ({ ...p, rem: p.bt, st: null, ct: 0 }));
  const parts = [];
  let t = 0, done = 0;
  const n = P.length;
  while (done < n) {
    const ready = P.filter(p => p.at <= t && p.rem > 0);
    if (!ready.length) {
      const next = Math.min(...P.filter(p => p.rem > 0).map(p => p.at));
      parts.push({ id: 'idle', s: t, e: next });
      t = next;
      continue;
    }
    ready.sort((a, b) => {
      const v = algo === 'SRTF' ? a.rem - b.rem : a.pr - b.pr;
      return v || (a.at - b.at) || a.id.localeCompare(b.id);
    });
    const p = ready[0];
    if (p.st === null) p.st = t;
    parts.push({ id: p.id, s: t, e: t + 1 });
    t += 1;
    p.rem -= 1;
    if (p.rem === 0) { p.ct = t; done++; }
  }
  return { tl: merge(parts), P };
}
let seed = 12345;
function rnd(n) { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; }
for (const algo of ['SRTF', 'PRIP']) {
  let allGood = true;
  for (let c = 0; c < 120; c++) {
    const count = 1 + rnd(5);
    const ps = Array.from({ length: count }, (_, i) => P('P' + (i + 1), rnd(8), 1 + rnd(9), 1 + rnd(4)));
    const a = sim(ps, algo);
    const b = reference(ps, algo);
    const sameTl = JSON.stringify(a.tl) === JSON.stringify(b.tl);
    const sameCt = a.P.every(p => p.ct === b.P.find(x => x.id === p.id).ct);
    if (!sameTl || !sameCt) {
      allGood = false;
      console.error('Mismatch', algo, JSON.stringify(ps), tl(a), 'vs', b.tl.map(s => s.id + ':' + s.s + '-' + s.e).join(', '));
      break;
    }
  }
  ok(allGood, algo + ' event-driven matches 1-unit reference on 120 random cases');
}

console.log(failures ? '\n' + failures + ' test(s) failed.' : '\nAll tests passed.');
process.exitCode = failures ? 1 : 0;
