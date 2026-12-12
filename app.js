/* UI logic for the CPU scheduling simulator. Depends on sim.js (window.CPUSim). */
'use strict';

const A = {
  FCFS: ['FCFS', 'fcfs', 'First come, first served', 'Processes run in arrival order. Simple, but a long job can hold up everything behind it.'],
  SJF: ['SJF', 'bolt', 'Shortest job first', 'Of the ready processes, the shortest burst runs next, and it is never interrupted.'],
  SRTF: ['SRTF', 'timer', 'Shortest remaining time first', 'Preemptive SJF: a new arrival with less work left takes over the CPU.'],
  PRI: ['Priority', 'flag', 'Priority scheduling', 'The ready process with the highest priority runs until it finishes.'],
  PRIP: ['Priority (P)', 'layers', 'Preemptive priority', 'A newly arrived process with a higher priority interrupts the running one.'],
  RR: ['Round Robin', 'rr', 'Round robin', 'Each process gets one time quantum, then goes to the back of the queue.'],
  HRRN: ['HRRN', 'ratio', 'Highest response ratio next', 'Picks the ready process with the highest (waiting + burst) / burst ratio, so short jobs win without starving long ones.'],
  MLFQ: ['MLFQ', 'mlfq', 'Multilevel feedback queue', 'Three queues with 2/4/8 ms quanta. New processes start at the top; a full quantum drops a process one level, and aging promotes waiters every 20 ms.']
};
const C = ['#3b6df0', '#e5703a', '#1fa37a', '#c2489c', '#8a5cf0', '#d9a21b', '#0fa3b8', '#e0524f', '#5f8a2a', '#6b7280'];
const USES_PRIORITY = new Set(['PRI', 'PRIP']);
const STORE_KEY = 'cpu-sim-v2';
const THEME_KEY = 'cpu-sim-theme';
const DEFAULTS = [[0, 5, 2], [1, 3, 1], [2, 8, 4], [3, 6, 3]].map((p, i) => ({ id: 'P' + (i + 1), at: p[0], bt: p[1], pr: p[2] }));
const $ = s => document.querySelector(s);
const col = i => C[i % C.length];
const ic = n => `<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`;
const runSim = CPUSim.sim;

let procs = DEFAULTS.map(p => ({ ...p }));
let algo = 'FCFS';
let lastResult = null;
let renderTimer = null;
let playTimer = null;
let playIdx = 0;
let playBlocks = [];
let toastTimer = null;
let lastFocus = null;

/* ---------- state ---------- */
function normalizeState(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.p)) return null;
  return {
    p: d.p.slice(0, 10).map((x, i) => ({
      id: 'P' + (i + 1),
      at: Math.max(0, Number(x && x.at) || 0),
      bt: Math.max(0, Number(x && x.bt) || 0),
      pr: Math.max(0, Number(x && x.pr) || 0)
    })),
    a: A[d.a] ? d.a : 'FCFS',
    q: Math.max(1, Math.floor(Number(d.q) || 2))
  };
}
function readShare() {
  const m = location.hash.match(/^#s=(.+)$/);
  if (!m) return null;
  try { return normalizeState(JSON.parse(decodeURIComponent(m[1]))); } catch { return null; }
}
function loadState() {
  let s = readShare();
  if (!s) {
    try { s = normalizeState(JSON.parse(localStorage.getItem(STORE_KEY) || 'null')); } catch { /* ignore */ }
  }
  if (s) {
    procs = s.p;
    algo = s.a;
    $('#q').value = s.q;
  } else {
    procs = DEFAULTS.map(p => ({ ...p }));
    algo = 'FCFS';
    $('#q').value = 2;
  }
}
function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      p: procs.map(({ at, bt, pr }) => ({ at, bt, pr })),
      a: algo,
      q: Math.max(1, Number($('#q').value) || 1)
    }));
  } catch { /* storage may be unavailable */ }
}
function shareURL() {
  const data = encodeURIComponent(JSON.stringify({
    p: procs.map(({ at, bt, pr }) => ({ at, bt, pr })),
    a: algo,
    q: Math.max(1, Number($('#q').value) || 1)
  }));
  return location.href.split('#')[0] + '#s=' + data;
}

/* ---------- theme ---------- */
function applyTheme(mode, persist) {
  document.documentElement.dataset.theme = mode;
  $('#tl').setAttribute('aria-pressed', String(mode === 'light'));
  $('#td').setAttribute('aria-pressed', String(mode === 'dark'));
  if (persist) { try { localStorage.setItem(THEME_KEY, mode); } catch { /* ignore */ } }
}
function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
  const mq = matchMedia('(prefers-color-scheme: dark)');
  applyTheme(saved || (mq.matches ? 'dark' : 'light'), false);
  mq.addEventListener('change', e => {
    let hasSaved = null;
    try { hasSaved = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
    if (!hasSaved) applyTheme(e.matches ? 'dark' : 'light', false);
  });
}

/* ---------- process editor ---------- */
function rows() {
  const showPr = USES_PRIORITY.has(algo);
  $('#rows').innerHTML = procs.map((p, i) => {
    const fields = [['at', 'Arrival time'], ['bt', 'Burst time']];
    if (showPr) fields.push(['pr', 'Priority']);
    const cells = fields.map(([k, label]) =>
      `<td><input type="number" min="0" value="${p[k]}" data-i="${i}" data-k="${k}" aria-label="${p.id} ${label}" aria-invalid="${k === 'bt' && p.bt <= 0}"></td>`
    ).join('');
    return `<tr><td class="pid"><span class="dot" style="background:${col(i)}"></span>${p.id}</td>${cells}` +
      `<td><button class="x" data-del="${i}" aria-label="Remove ${p.id}">${ic('x')}</button></td></tr>`;
  }).join('');
}
function updateWarnings() {
  const bad = procs.filter(p => !(p.bt > 0));
  const w = $('#warn');
  if (bad.length) {
    w.hidden = false;
    w.textContent = bad.map(p => p.id).join(', ') + (bad.length > 1 ? ' have' : ' has') + ' burst 0 and ' + (bad.length > 1 ? 'are' : 'is') + ' excluded from the simulation.';
  } else {
    w.hidden = true;
    w.textContent = '';
  }
}
function updateAddState() {
  const full = procs.length >= 10;
  $('#add').disabled = full;
  $('#add').title = full ? 'Maximum 10 processes' : 'Add a process';
}
function updatePriorityUI() {
  const on = USES_PRIORITY.has(algo);
  $('#pnote').hidden = !on;
  document.querySelectorAll('.pr-col').forEach(el => { el.hidden = !on; });
}

/* ---------- rendering ---------- */
function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => render(false), 110);
}
function fmt(v) { return Math.round(v * 100) / 100; }
function avgOf(list, key) { return list.reduce((a, p) => a + p[key], 0) / (list.length || 1); }

function render(animate) {
  resetPlay();
  const q = Math.max(1, Number($('#q').value) || 1);
  const valid = procs.filter(p => p.bt > 0);
  updateWarnings();
  updateAddState();
  updatePriorityUI();
  const meta = A[algo] || A.FCFS;
  $('#gt').textContent = meta[2] + (algo === 'RR' ? ' (quantum ' + fmt(q) + ')' : '');
  $('#desc').textContent = meta[3];

  if (!valid.length) {
    lastResult = null;
    $('#gw').style.width = '100%';
    $('#track').innerHTML = '<div class="empty">No processes yet — click <b>+ Add process</b> or pick a preset below to start.</div>';
    $('#axis').innerHTML = '';
    $('#order').style.display = 'none';
    $('#order').innerHTML = '';
    $('#metrics').innerHTML = '';
    $('#rtab').innerHTML = '<tbody><tr><td style="text-align:left;color:var(--mute);padding:16px 0">Add at least one process with Burst &gt; 0 to view metrics.</td></tr></tbody>';
    $('#cmp').innerHTML = '';
    $('#csv').disabled = true;
    $('#playbtn').disabled = true;
    return;
  }

  $('#csv').disabled = false;
  $('#playbtn').disabled = false;
  $('#order').style.display = 'flex';
  compare(valid, q, animate);
  const r = runSim(valid, algo, q);
  lastResult = r;
  const N = r.P.length;
  const avg = key => avgOf(r.P, key);
  const busy = r.tl.filter(s => s.id !== 'idle').reduce((a, s) => a + (s.e - s.s), 0);
  const t0 = r.tl[0].s;
  const total = r.end - t0;
  const runs = r.tl.filter(s => s.id !== 'idle').length;
  const switches = Math.max(0, runs - 1);
  const throughput = total > 0 ? N / (total / 1000) : 0;

  $('#metrics').innerHTML = [
    ['clock', 'Average waiting', avg('wt').toFixed(2) + '<small>ms</small>'],
    ['loop', 'Average turnaround', avg('tat').toFixed(2) + '<small>ms</small>'],
    ['bolt', 'Average response', avg('rt').toFixed(2) + '<small>ms</small>'],
    ['gauge', 'CPU utilization', Math.round(busy / total * 100) + '%'],
    ['shuffle', 'Context switches', String(switches)],
    ['timer', 'Throughput', throughput.toFixed(2) + '<small>proc/s</small>']
  ].map(m => `<div class="stat"><div class="tile">${ic(m[0])}</div><div><b>${m[2]}</b><span>${m[1]}</span></div></div>`).join('');

  const idx = id => procs.findIndex(p => p.id === id);
  const pxWidth = Math.max(total * 34, 320);
  $('#gw').style.width = `max(100%, ${pxWidth}px)`;
  $('#track').classList.toggle('noanim', !animate);
  $('#track').innerHTML = r.tl.map((s, i) => {
    const idle = s.id === 'idle';
    const c = idle ? '' : col(idx(s.id));
    return `<div class="blk ${idle ? 'idle' : ''}" data-i="${i}" data-id="${s.id}" data-s="${fmt(s.s)}" data-e="${fmt(s.e)}" data-c="${c}" tabindex="0" role="img" aria-label="${idle ? 'CPU idle' : s.id} from ${fmt(s.s)} to ${fmt(s.e)} milliseconds" style="left:${(s.s - t0) / total * 100}%;width:${(s.e - s.s) / total * 100}%;${idle ? '' : 'background-color:' + c + ';background-image:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0))'}">${idle ? 'idle' : s.id}</div>`;
  }).join('');

  const trackWidth = $('#track').clientWidth || pxWidth;
  const ticks = [...new Set([t0, ...r.tl.map(s => s.e)])];
  let lastX = -Infinity;
  $('#axis').innerHTML = ticks.map((v, i) => {
    const x = (v - t0) / total * trackWidth;
    if (i !== 0 && i !== ticks.length - 1 && x - lastX < 46) return '';
    lastX = x;
    return `<i style="left:${(v - t0) / total * 100}%">${fmt(v)}</i>`;
  }).join('');

  $('#order').innerHTML = '<span class="ol">Execution order</span>' + r.tl.map(s =>
    s.id === 'idle' ? '<span class="op idle">IDLE</span>' : `<span class="op" style="--c:${col(idx(s.id))}">${s.id}</span>`
  ).join('<span class="oa" aria-hidden="true">→</span>');

  const showPr = USES_PRIORITY.has(algo);
  const head = ['Process', 'Arrival', 'Burst', ...(showPr ? ['Priority'] : []), 'Finish', 'Turnaround', 'Waiting', 'Response'];
  const body = r.P.map(p => {
    const vals = [p.at, p.bt, ...(showPr ? [p.pr] : []), p.ct, p.tat, p.wt, p.rt].map(v => `<td>${fmt(v)}</td>`).join('');
    return `<tr><td class="pid"><span class="dot" style="background:${col(idx(p.id))}"></span>${p.id}</td>${vals}</tr>`;
  }).join('');
  const blanks = '<td></td>'.repeat(showPr ? 4 : 3);
  $('#rtab').innerHTML = `<thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody>` +
    `<tfoot><tr><td>Average</td>${blanks}<td>${avg('tat').toFixed(2)}</td><td>${avg('wt').toFixed(2)}</td><td>${avg('rt').toFixed(2)}</td></tr></tfoot>`;
}

function compare(valid, q, animate) {
  const rs = Object.keys(A).map(k => {
    const r = runSim(valid, k, q);
    const n = r.P.length || 1;
    return { k, wt: r.P.reduce((a, p) => a + p.wt, 0) / n, tat: r.P.reduce((a, p) => a + p.tat, 0) / n };
  });
  const max = Math.max(...rs.map(r => r.tat)) || 1;
  const minWt = Math.min(...rs.map(r => r.wt));
  const minTat = Math.min(...rs.map(r => r.tat));
  const nm = k => A[k][0] + (k === 'RR' ? ' (q=' + fmt(q) + ')' : '');
  $('#cmp').innerHTML = '<div class="ch"><div><h2>Compare algorithms</h2><p class="sub2">Waiting &amp; Turnaround time on the same scale. Shorter is better. Select a row to view it above.</p></div><div class="cleg" aria-label="Legend"><span><i class="wt"></i>Waiting time</span><span><i class="tat"></i>Turnaround time</span></div></div>' +
    rs.map(r => `<button class="cr ${r.k === algo ? 'on' : ''}" data-a="${r.k}"><span class="cn">${ic(A[r.k][1])}${nm(r.k)}</span><span class="bars"><span class="ct"><i style="width:${Math.max(r.wt / max * 100, 2)}%"></i></span><span class="ct tat"><i style="width:${Math.max(r.tat / max * 100, 2)}%"></i></span></span><span class="cv"><span class="cvr">${r.wt === minWt ? '<em>Lowest</em>' : ''}<span>WT</span><b>${r.wt.toFixed(2)} ms</b></span><span class="cvr">${r.tat === minTat ? '<em>Lowest</em>' : ''}<span>TAT</span><b>${r.tat.toFixed(2)} ms</b></span></span></button>`).join('');
  $('#cmp').classList.toggle('noanim', !animate);
}

/* ---------- tabs ---------- */
function tabs() {
  $('#tabs').innerHTML = Object.entries(A).map(([k, v]) =>
    `<button data-a="${k}" aria-pressed="${k === algo}" title="${v[3]}">${ic(v[1])}${v[0]}</button>`
  ).join('');
  $('#qrow').style.display = algo === 'RR' ? 'flex' : 'none';
}

/* ---------- playback ---------- */
function setPlayButton(on) {
  $('#playbtn').innerHTML = ic(on ? 'pause' : 'play') + (on ? 'Pause' : 'Play');
  $('#playbtn').setAttribute('aria-pressed', String(on));
}
function resetPlay() {
  clearInterval(playTimer);
  playTimer = null;
  playIdx = 0;
  playBlocks = [];
  document.querySelectorAll('#track .blk').forEach(b => b.classList.remove('pending', 'active'));
  $('#playcap').textContent = '';
  setPlayButton(false);
}
function togglePlay() {
  const blocks = [...document.querySelectorAll('#track .blk')];
  if (!blocks.length) return;
  if (playTimer) {
    clearInterval(playTimer);
    playTimer = null;
    setPlayButton(false);
    return;
  }
  if (playIdx >= blocks.length || playBlocks.length !== blocks.length) {
    blocks.forEach(b => { b.classList.remove('active'); b.classList.add('pending'); });
    playIdx = 0;
    playBlocks = blocks;
  }
  setPlayButton(true);
  const tick = () => {
    if (playIdx >= playBlocks.length) {
      clearInterval(playTimer);
      playTimer = null;
      setPlayButton(false);
      $('#playcap').textContent = 'Playback complete';
      return;
    }
    const b = playBlocks[playIdx];
    if (playIdx > 0) playBlocks[playIdx - 1].classList.remove('active');
    b.classList.remove('pending');
    b.classList.add('active');
    $('#playcap').textContent = `${playIdx + 1}/${playBlocks.length}: ${b.dataset.id === 'idle' ? 'CPU idle' : b.dataset.id} ${b.dataset.s}–${b.dataset.e} ms`;
    playIdx++;
  };
  tick();
  playTimer = setInterval(tick, 700);
}

/* ---------- tooltip ---------- */
const tip = $('#tip');
function hideTip() { tip.classList.remove('on'); }
function showTipAt(b, x, y) {
  const id = b.dataset.id, s = b.dataset.s, f = b.dataset.e, idle = id === 'idle';
  tip.innerHTML = `<div class="th"><span class="dot" style="background:${idle ? 'var(--mute)' : b.dataset.c}"></span>${idle ? 'CPU idle' : id}</div><div class="tr"><span>Start</span><b>${s} ms</b></div><div class="tr"><span>Finish</span><b>${f} ms</b></div><div class="tr"><span>Duration</span><b>${fmt(+f - +s)} ms</b></div>`;
  tip.classList.add('on');
  const hw = tip.offsetWidth / 2 + 12;
  const flip = y - tip.offsetHeight - 18 < 8;
  tip.classList.toggle('flip', flip);
  tip.style.left = Math.min(Math.max(x, hw), innerWidth - hw) + 'px';
  tip.style.top = y + 'px';
}

/* ---------- export / share / toast ---------- */
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
}
function csvCell(v) {
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function exportCSV() {
  if (!lastResult) { toast('Nothing to export yet'); return; }
  const showPr = USES_PRIORITY.has(algo);
  const head = ['Process', 'Arrival', 'Burst', ...(showPr ? ['Priority'] : []), 'Finish', 'Turnaround', 'Waiting', 'Response'];
  const lines = [head].concat(lastResult.P.map(p => [p.id, p.at, p.bt, ...(showPr ? [p.pr] : []), p.ct, p.tat, p.wt, p.rt]));
  lines.push(['Average', '', '', ...(showPr ? [''] : []), '', avgOf(lastResult.P, 'tat').toFixed(2), avgOf(lastResult.P, 'wt').toFixed(2), avgOf(lastResult.P, 'rt').toFixed(2)]);
  const csv = lines.map(r => r.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `cpu-schedule-${algo.toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('CSV downloaded');
}
function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}
function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopy(text));
  }
  return Promise.resolve(legacyCopy(text));
}
function share() {
  const url = shareURL();
  copyText(url).then(ok => {
    if (ok) toast('Share link copied');
    else prompt('Copy this link:', url);
  });
}

/* ---------- guide ---------- */
const gd = $('#guide');
function toggleGuide(on) {
  if (on) lastFocus = document.activeElement;
  gd.classList.toggle('on', on);
  gd.setAttribute('aria-hidden', String(!on));
  document.querySelectorAll('.wrap > :not(#guide):not(.tip):not(.toast)').forEach(el => { el.inert = on; });
  if (on) $('#gclose').focus();
  else if (lastFocus && lastFocus.focus) lastFocus.focus();
}

/* ---------- events ---------- */
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  algo = b.dataset.a;
  tabs();
  rows();
  render(true);
  saveState();
});
$('#tabs').addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  const btns = [...$('#tabs').querySelectorAll('button')];
  const i = btns.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  const j = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
  btns[j].focus();
});
$('#cmp').addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  algo = b.dataset.a;
  tabs();
  rows();
  render(true);
  saveState();
  $('#gantt').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#rows').addEventListener('input', e => {
  const t = e.target;
  if (!t.dataset.k) return;
  const i = +t.dataset.i, k = t.dataset.k;
  if (!procs[i]) return;
  let v = +t.value;
  if (!Number.isFinite(v)) v = 0;
  v = Math.max(0, v);
  procs[i][k] = v;
  if (t.value !== '' && +t.value !== v) t.value = v;
  t.setAttribute('aria-invalid', String(k === 'bt' && v <= 0));
  updateWarnings();
  scheduleRender();
  saveState();
});
$('#rows').addEventListener('click', e => {
  const d = e.target.closest('[data-del]');
  if (!d) return;
  procs.splice(+d.dataset.del, 1);
  procs.forEach((p, i) => { p.id = 'P' + (i + 1); });
  rows();
  render(true);
  saveState();
});
$('#clr').addEventListener('click', () => {
  procs = [];
  rows();
  render(true);
  saveState();
});
$('#add').addEventListener('click', () => {
  if (procs.length >= 10) { toast('Maximum 10 processes'); return; }
  procs.push({ id: 'P' + (procs.length + 1), at: 0, bt: 3, pr: 1 });
  rows();
  render(true);
  saveState();
});
$('#rand').addEventListener('click', () => {
  const n = 4 + Math.floor(Math.random() * 3);
  procs = Array.from({ length: n }, (_, i) => ({
    id: 'P' + (i + 1),
    at: Math.floor(Math.random() * 7),
    bt: 1 + Math.floor(Math.random() * 9),
    pr: 1 + Math.floor(Math.random() * 5)
  }));
  rows();
  render(true);
  saveState();
});
$('.presets').addEventListener('click', e => {
  const b = e.target.closest('[data-p]');
  if (!b) return;
  const PRESETS = { bal: [[0, 6, 2], [1, 4, 1], [2, 2, 4], [3, 3, 3]], conv: [[0, 12, 3], [1, 2, 1], [2, 1, 2], [3, 2, 4]], idle: [[2, 2, 2], [5, 3, 1], [10, 4, 3]] };
  procs = PRESETS[b.dataset.p].map((p, i) => ({ id: 'P' + (i + 1), at: p[0], bt: p[1], pr: p[2] }));
  rows();
  render(true);
  saveState();
});
$('#q').addEventListener('input', () => {
  scheduleRender();
  saveState();
});
$('#playbtn').addEventListener('click', togglePlay);
$('#csv').addEventListener('click', exportCSV);
$('#share').addEventListener('click', share);
$('#hbtn').addEventListener('click', () => toggleGuide(true));
$('#gclose').addEventListener('click', () => toggleGuide(false));
gd.addEventListener('click', e => { if (e.target === gd) toggleGuide(false); });
gd.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const f = [...gd.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && gd.classList.contains('on')) toggleGuide(false); });
$('#tl').addEventListener('click', () => applyTheme('light', true));
$('#td').addEventListener('click', () => applyTheme('dark', true));

const trk = $('#track');
trk.addEventListener('pointermove', e => {
  const b = e.target.closest('.blk');
  if (b) showTipAt(b, e.clientX, e.clientY);
  else hideTip();
});
trk.addEventListener('pointerdown', e => {
  const b = e.target.closest('.blk');
  if (b) showTipAt(b, e.clientX, e.clientY);
});
trk.addEventListener('pointerleave', hideTip);
trk.addEventListener('focusin', e => {
  const b = e.target.closest('.blk');
  if (!b) return;
  const r = b.getBoundingClientRect();
  showTipAt(b, r.left + r.width / 2, r.top);
});
trk.addEventListener('focusout', hideTip);
document.addEventListener('pointerdown', e => { if (!trk.contains(e.target)) hideTip(); });
addEventListener('scroll', () => {
  const a = document.activeElement;
  if (a && a.classList && a.classList.contains('blk') && trk.contains(a)) {
    const r = a.getBoundingClientRect();
    showTipAt(a, r.left + r.width / 2, r.top);
  } else hideTip();
}, { passive: true });
addEventListener('hashchange', () => {
  const s = readShare();
  if (!s) return;
  procs = s.p;
  algo = s.a;
  $('#q').value = s.q;
  tabs();
  rows();
  render(true);
  saveState();
});

/* ---------- init ---------- */
initTheme();
loadState();
tabs();
rows();
render(true);
saveState();
