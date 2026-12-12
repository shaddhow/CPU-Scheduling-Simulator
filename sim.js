/* CPU scheduling engine. Works as a plain browser script and as a Node module. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CPUSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 1e-9;
  var ALGORITHMS = ['FCFS', 'SJF', 'SRTF', 'PRI', 'PRIP', 'RR', 'HRRN', 'MLFQ'];
  var MLFQ_QUANTA = [2, 4, 8];
  var MLFQ_AGING = 20;

  function num(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function responseRatio(p, t) {
    return (p.bt + (t - p.at)) / p.bt;
  }

  function compareReady(algo, a, b, t) {
    var v = 0;
    switch (algo) {
      case 'FCFS': v = a.at - b.at; break;
      case 'SJF': v = a.bt - b.bt; break;
      case 'SRTF': v = a.rem - b.rem; break;
      case 'PRI':
      case 'PRIP': v = a.pr - b.pr; break;
      case 'HRRN': v = responseRatio(b, t) - responseRatio(a, t); break;
    }
    return v || (a.at - b.at) || String(a.id).localeCompare(String(b.id));
  }

  function sim(processes, algo, quantum) {
    var list = Array.isArray(processes) ? processes : [];
    var ps = list
      .filter(function (p) { return num(p.bt, 0) > 0; })
      .map(function (p, i) {
        return {
          id: p.id || ('P' + (i + 1)),
          at: Math.max(0, num(p.at, 0)),
          bt: Math.max(0, num(p.bt, 0)),
          pr: Math.max(0, num(p.pr, 0)),
          rem: Math.max(0, num(p.bt, 0)),
          st: null,
          ct: 0,
          tat: 0,
          wt: 0,
          rt: 0
        };
      });
    var n = ps.length;
    var tl = [];
    var t = 0;
    var done = 0;

    function push(id, s, e) {
      if (!(e - s > EPS)) return;
      var last = tl[tl.length - 1];
      if (last && last.id === id && Math.abs(last.e - s) < EPS) last.e = e;
      else tl.push({ id: id, s: s, e: e });
    }

    if (n) {
      if (algo === 'RR') {
        var q = Math.max(0.1, num(quantum, 1));
        var qu = [];
        var seen = new Set();
        var enqueue = function () {
          ps.filter(function (p) { return p.at <= t + EPS && !seen.has(p.id); })
            .sort(function (a, b) { return (a.at - b.at) || String(a.id).localeCompare(String(b.id)); })
            .forEach(function (p) { qu.push(p); seen.add(p.id); });
        };
        enqueue();
        while (done < n) {
          if (!qu.length) {
            var next = Math.min.apply(null, ps.filter(function (p) { return !seen.has(p.id); }).map(function (p) { return p.at; }));
            push('idle', t, next);
            t = Math.max(t, next);
            enqueue();
            continue;
          }
          var rp = qu.shift();
          if (rp.st === null) rp.st = t;
          var rd = Math.min(q, rp.rem);
          push(rp.id, t, t + rd);
          t += rd;
          rp.rem -= rd;
          enqueue();
          if (rp.rem > EPS) qu.push(rp);
          else { rp.rem = 0; rp.ct = t; done++; }
        }
      } else if (algo === 'MLFQ') {
        var queues = [[], [], []];
        var seenM = new Set();
        var agingAt = MLFQ_AGING;
        var enqueueM = function () {
          ps.filter(function (p) { return p.at <= t + EPS && !seenM.has(p.id); })
            .sort(function (a, b) { return (a.at - b.at) || String(a.id).localeCompare(String(b.id)); })
            .forEach(function (p) { p.level = 0; queues[0].push(p); seenM.add(p.id); });
        };
        enqueueM();
        while (done < n) {
          while (t >= agingAt - EPS) {
            for (var lv = 1; lv <= 2; lv++) {
              if (queues[lv].length) {
                queues[lv - 1] = queues[lv - 1].concat(queues[lv]);
                queues[lv] = [];
              }
            }
            agingAt += MLFQ_AGING;
          }
          var qi = queues.findIndex(function (q) { return q.length; });
          if (qi < 0) {
            var nx = Math.min.apply(null, ps.filter(function (p) { return !seenM.has(p.id); }).map(function (p) { return p.at; }));
            push('idle', t, nx);
            t = Math.max(t, nx);
            enqueueM();
            continue;
          }
          var mp = queues[qi].shift();
          if (mp.st === null) mp.st = t;
          var md = Math.min(MLFQ_QUANTA[qi], mp.rem);
          push(mp.id, t, t + md);
          t += md;
          mp.rem -= md;
          enqueueM();
          if (mp.rem > EPS) {
            mp.level = Math.min(qi + 1, 2);
            queues[mp.level].push(mp);
          } else {
            mp.rem = 0;
            mp.ct = t;
            done++;
          }
        }
      } else {
        var pre = algo === 'SRTF' || algo === 'PRIP';
        var cur = null;
        while (done < n) {
          var ready = ps.filter(function (p) { return p.at <= t + EPS && p.rem > EPS; });
          if (!ready.length) {
            var nextAt = Math.min.apply(null, ps.filter(function (p) { return p.rem > EPS; }).map(function (p) { return p.at; }));
            push('idle', t, nextAt);
            t = Math.max(t, nextAt);
            cur = null;
            continue;
          }
          var p;
          if (!pre && cur && cur.rem > EPS) p = cur;
          else {
            ready.sort(function (a, b) { return compareReady(algo, a, b, t); });
            p = ready[0];
          }
          cur = p;
          if (p.st === null) p.st = t;
          var d;
          if (pre) {
            var future = ps.filter(function (x) { return x.rem > EPS && x.at > t + EPS; }).map(function (x) { return x.at; });
            var nextArrival = future.length ? Math.min.apply(null, future) : Infinity;
            d = Math.min(p.rem, nextArrival - t);
          } else {
            d = p.rem;
          }
          if (!(d > EPS)) { d = p.rem; }
          push(p.id, t, t + d);
          t += d;
          p.rem -= d;
          if (p.rem <= EPS) { p.rem = 0; p.ct = t; done++; cur = null; }
        }
      }
    }

    ps.forEach(function (p) {
      p.tat = p.ct - p.at;
      p.wt = p.tat - p.bt;
      p.rt = p.st === null ? 0 : p.st - p.at;
    });

    return { P: ps, tl: tl, end: t };
  }

  return { sim: sim, ALGORITHMS: ALGORITHMS, MLFQ_QUANTA: MLFQ_QUANTA, MLFQ_AGING: MLFQ_AGING };
});
