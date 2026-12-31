/* Ultimate USB web demo: a simulated remote desktop. Everything here is pretend; it only draws on the page.
   Menu, names, help text and wording come from demo-data.json, which is generated from the toolkit. */
(function () {
'use strict';
var D, root, screenEl, desk, area, task, runBar, live, wins = [], z = 10, state, tour = null, opener = null, clockT, popEl = null, inerted = [], onExit = null, stageToken = 0;
var side = 'pe', states = {}, WIN = null; // 'pe': the PC was started from the stick. 'win': the stick is plugged into a running Windows
var qs = new URLSearchParams(location.search), SPEED = Math.min(20, Math.max(1, Number(qs.get('demospeed')) || 1));
var calm = matchMedia('(prefers-reduced-motion:reduce)');
var CLOSED = { closed: true };

function h(tag, a) {
  var e = document.createElement(tag), i, c;
  if (tag === 'button' || a && a.type === 'checkbox') e.tabIndex = 0; // Safari's Tab key skips these unless it is set
  for (var k in a || {}) {
    var v = a[k];
    if (v == null || v === false) continue;
    if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v; // only ever our own constant markup
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  if (tag === 'button' && !e.hasAttribute('type')) e.type = 'button';
  for (i = 2; i < arguments.length; i++) { c = arguments[i]; if (c == null || c === false) continue; if (Array.isArray(c)) c.forEach(function (x) { if (x) e.append(x); }); else e.append(c); }
  return e;
}
var P = {
  drive: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 14h5M17 14h.01"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  down: '<rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M12 3v8M8.500 8l3.500 3.500L15.500 8"/>',
  up: '<rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M12 11.500V3M8.500 6.500 12 3l3.500 3.500"/>',
  shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  usb: '<rect x="8" y="9" width="8" height="12" rx="2"/><path d="M10 9V4h4v5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h6"/>',
  power: '<path d="M12 3v9M7 6.500a8 8 0 1 0 10 0"/>',
  again: '<path d="M20 11a8 8 0 1 0-2.500 6.500M20 5v6h-6"/>',
  grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', min: '<path d="M6 12h12"/>', max: '<rect x="6" y="6" width="12" height="12"/>',
  term: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10l2 2-2 2M12 14h4"/>',
  net: '<path d="M12 15H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v5M7 19h6M10 15v4"/><path class="nx" d="M16 15l5 5M21 15l-5 5"/>',
  start: '<circle cx="12" cy="12" r="9"/><path d="M8 10h8M8 14h5"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'
};
function ico(n, s) { s = s || 18; if (n === 'grid' && side === 'win') n = 'gear'; var t = document.createElement('span'); t.innerHTML = '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || P.gear) + '</svg>'; return t.firstChild; }
function img(src, cls) { return h('img', { src: src, alt: '', 'class': cls, draggable: 'false' }); }
function say(t) { if (live) { live.textContent = ''; setTimeout(function () { if (live) live.textContent = t; }, 40); } }
function phone() { return innerWidth <= 760 || innerHeight <= 480; }
function wait(ms, alive) { return new Promise(function (ok, no) { setTimeout(function () { (!alive || alive()) ? ok() : no(CLOSED); }, ms / SPEED); }); }
function quiet(p) { return Promise.resolve(p).catch(function (e) { if (e !== CLOSED) { console.error(e); } }); }
function focusIn(el) { if (el && el.isConnected) el.focus({ preventScroll: false }); }

/* ---------- simulated computer ---------- */
function freshState() {
  return {
    disks: [
      { n: 0, m: 'Sample NVMe SSD 512 GB', size: 512110190592, bus: 'NVMe', ser: 'DEMO-NVME-01', style: 'GPT', role: 'system', on: { win: 'users: Sample User', name: 'C: OS', used: '212 GB' } },
      { n: 1, m: 'Sample SATA SSD 1 TB', size: 1000204886016, bus: 'SATA', ser: 'DEMO-SSD-02', style: 'GPT', role: 'spare' },
      { n: 2, m: 'Sample hard drive 2 TB', size: 2000398934016, bus: 'SATA', ser: 'DEMO-HDD-03', style: 'GPT', role: 'failing', on: { name: 'D: Old backup', used: '1.1 TB' } },
      { n: 3, m: 'ULTUSB toolkit drive', size: 1000204886016, bus: 'USB', ser: 'DEMO-ULT-04', style: 'GPT', role: 'toolkit' },
      { n: 4, m: 'Sample USB stick 32 GB', size: 32015679488, bus: 'USB', ser: 'DEMO-USB-05', style: 'MBR', role: 'stick', on: { name: 'F: Photos', used: '12 GB' } }
    ],
    images: [{ n: 'SAMPLE-PC-Windows11', size: 512110190592, when: 'Yesterday 16:20' }],
    locked: true, logs: ['launcher: session started'], failed: {}
  };
}

/* ---------- open / close ---------- */
function open(data, opts) {
  if (root) return;
  D = data; opts = opts || {}; opener = document.activeElement; onExit = opts.onExit || null; side = opts.side === 'win' ? 'win' : 'pe'; states = {}; state = states[side] = freshState();
  root = h('div', { id: 'rd', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ultimate USB demo, simulated remote desktop' });
  root.classList.toggle('rd-anim', !calm.matches);
  var map = { bg: 'bg', surface: 'surface', surfaceRaised: 'raised', line: 'line', lineStrong: 'line2', text: 'text', textMuted: 'muted', brandSignalText: 'blue', primaryFill: 'fill', primaryFillHover: 'fill2', accentGold: 'gold', success: 'ok', warning: 'warn', danger: 'bad', successFill: 'okbg', warningFill: 'warnbg', dangerFill: 'badbg', infoFill: 'infobg', selection: 'sel', logBg: 'logbg', logText: 'logtx' };
  for (var k in map) if (D.theme[k]) root.style.setProperty('--' + map[k], D.theme[k]);
  WIN = WIN || window.UltusbWindows({ D: D, h: h, win: win, tool: tool, launcher: launcher, tools: tools, wait: wait, until: until, shut: shut, hl: hl, find: find, focusIn: focusIn, root: function () { return root; } });
  live = h('div', { 'class': 'vh', 'aria-live': 'polite' });
  var dot = h('span', { 'class': 'rd-dot' });
  screenEl = h('div', { 'class': 'rd-screen' });
  root.append(
    h('div', { 'class': 'rd-bar', role: 'toolbar', 'aria-label': 'Remote session' },
      h('span', { 'class': 'rd-host' }, dot, h('span', { 'class': 'nm', text: 'ULTUSB-DEMO' })),
      h('div', { 'class': 'rd-side', role: 'group', 'aria-label': 'How the stick is used' }, [['pe', 'From the stick'], ['win', 'In Windows']].map(function (x) { return h('button', { 'data-side': x[0], onclick: function () { swap(x[0]); }, text: x[1] }); })),
      h('span', { 'class': 'rd-note' }, 'Simulated. Nothing touches your PC.', h('span', { 'class': 'lg', text: ' Sample computer, sample data, faster than real life.' })),
      h('button', { 'class': 'rd-tour', onclick: function () { startTour(); } }, ico('play', 14), h('span', { 'class': 'lb' })),
      document.fullscreenEnabled && h('button', { 'class': 'rd-full', 'aria-label': 'Full screen', title: 'Full screen', onclick: function () { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(function () {}); } }, ico('full', 16)),
      h('button', { 'class': 'rd-x', 'aria-label': 'Disconnect and return to the page', title: 'Disconnect', onclick: function () { exit(); } }, ico('x', 18))),
    screenEl, live);
  document.body.append(root);
  Array.prototype.forEach.call(document.body.children, function (c) { if (c !== root && !c.inert && c.tagName !== 'SCRIPT') { c.inert = true; inerted.push(c); } });
  document.documentElement.style.overflow = 'hidden';
  root.addEventListener('keydown', keys);
  root.addEventListener('pointerdown', function (e) { if (popEl && !popEl.contains(e.target) && !e.target.closest('.rd-start')) closePop(); }, true);
  addEventListener('resize', refit);
  addEventListener('popstate', gone);
  if (!(history.state && history.state.usbDemo)) history.pushState({ usbDemo: 1 }, '');
  root.dot = dot; dress();
  opts.tour ? connect(true) : connect(false);
}
function dress() {
  var b = root.querySelector('.rd-tour'), n = (side === 'win' ? 50 : 60) + '-second tour';
  root.classList.toggle('rd-win', side === 'win'); b.setAttribute('aria-label', n); b.lastChild.textContent = n;
  root.querySelectorAll('[data-side]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.side === side)); });
}
/* change sides: same sample PC, its own windows and results on each side */
function swap(to) {
  if (!root || to === side) return;
  stopTour(); wins.slice().forEach(function (w) { w.kill(); }); L = null; root.dot.classList.remove('on');
  side = to; state = states[to] = states[to] || freshState(); dress(); connect(false);
}
function gone() { teardown(); }
function exit(after) { onExit = after || onExit; if (history.state && history.state.usbDemo) history.back(); else teardown(); }
function teardown() {
  if (!root) return;
  stopTour(); wins.slice().forEach(function (w) { w.kill(); });
  stageToken++; clearInterval(clockT); removeEventListener('resize', refit); removeEventListener('popstate', gone);
  if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  root.remove(); root = null; popEl = null; desk = null; live = null;
  inerted.forEach(function (c) { c.inert = false; }); inerted = [];
  document.documentElement.style.overflow = '';
  var f = onExit; onExit = null;
  if (typeof f === 'function') f(); else if (opener && opener.isConnected) opener.focus({ preventScroll: true });
}

/* ---------- connect and boot ---------- */
function stage(cls) { closePop(); stageToken++; screenEl.replaceChildren(); desk = null; var s = h('div', { 'class': 'rd-stage ' + (cls || '') }); screenEl.append(s); return s; }
function alive() { var t = stageToken; return function () { return root && t === stageToken; }; }
function skipBtn(fn) { return h('button', { 'class': 'rd-skip', onclick: fn, text: 'Skip' }); }
function connect(withTour) {
  if (calm.matches) { desktop(); if (withTour) startTour(); else focusIn(root.querySelector('.rd-start')); return; }
  var s = stage(), ok = alive(), msg = h('p', { text: 'Starting the remote session…' }), skip = skipBtn(go);
  function go() { if (ok()) { desktop(); if (withTour) startTour(); } }
  s.append(h('div', { 'class': 'rd-card', role: 'status' }, h('h2', { text: 'Remote session' }), h('div', {}, h('p', {}, h('b', { text: 'Connecting to ULTUSB-DEMO' })), msg), h('div', { 'class': 'rd-line' }, h('i'))), skip);
  skip.focus();
  quiet((async function () {
    if (side === 'win') {
      await wait(700, ok); msg.textContent = 'This sample PC is running Windows.';
      await wait(900, ok); msg.textContent = 'Plugging in the ULTUSB stick…'; await wait(900, ok); return go();
    }
    await wait(700, ok); msg.textContent = 'Opening the sample computer’s screen…';
    await wait(700, ok); s.replaceChildren(); s.classList.add('rd-boot');
    var bar = h('i', { 'class': 'pct' });
    s.append(h('img', { src: D.img.mark, alt: '', width: 84, height: 84 }), h('p', { text: 'Starting ULTUSB' }), h('div', { 'class': 'rd-line' }, bar), skip); skip.focus();
    for (var i = 1; i <= 5; i++) { await wait(230, ok); bar.style.width = i * 20 + '%'; }
    await wait(250, ok);
    s.replaceChildren(h('p', { text: 'Windows PE is ready. Opening Technician Tools…' }), skip); skip.focus();
    await wait(600, ok); go();
  })());
}
function bootMenu() {
  root.dot.classList.remove('on');
  var s = stage('rd-boot'), ok = alive();
  s.append(h('p', { text: 'Restarting…', role: 'status' }));
  quiet((async function () {
    await wait(900, ok);
    var note = h('p', { text: 'Use the arrow keys and Enter, or tap a line.' });
    var m = h('div', { 'class': 'rd-menu', role: 'menu', 'aria-label': 'One-time boot menu' }, h('h2', { text: 'One-time boot menu' }));
    [['UEFI: ULTUSB toolkit drive', function () { side === 'win' ? swap('pe') : connect(false); }],
     ['Windows Boot Manager (sample NVMe SSD)', function () { if (side === 'win') return connect(false); note.textContent = 'This sample PC has a Windows that will not start. That is the day you want the stick. Pick the ULTUSB line.'; say(note.textContent); m.children[1].focus(); }],
     ['Shut down', function () { off(); }]
    ].forEach(function (x) { m.append(h('button', { role: 'menuitem', onclick: x[1], text: x[0] })); });
    m.append(note); arrows(m); s.replaceChildren(m); m.children[1].focus();
  })());
}
function off() {
  root.dot.classList.remove('on');
  var s = stage('rd-off'), again = h('button', { 'class': 'b', text: 'Start it again', onclick: function () { state = states[side] = freshState(); connect(false); } });
  var first = h('button', { 'class': 'b pri', text: 'Request information', onclick: ask });
  s.append(img(D.img.mark), h('h2', { text: 'Session ended' }), h('p', { text: 'The sample PC is shut down and nothing was changed on yours. If this would help your bench, tell us what you work on.' }),
    h('div', { 'class': 'rd-acts' }, first, again, h('button', { 'class': 'b', text: 'Back to the page', onclick: function () { exit(); } })));
  s.querySelector('img').width = 84; first.focus(); say('Session ended.');
}
function ask() { exit(function () { var l = document.querySelector('main [data-usb-request=information]'); if (l) l.click(); }); }

/* ---------- desktop ---------- */
var ICONS = [
  ['Technician Tools', null, function () { launcher(); }], ['Drive health', 'pulse', 'disk.health'], ['Copy or image a disk', 'down', 'page.copy-disk'],
  ['Windows won\'t start', 'again', 'page.windows-startup'], ['Save files', 'down', 'disk.rescue-files'], ['BitLocker', 'lock', 'account.bitlocker'], ['Collect diagnostics', 'clip', 'usb.support']
];
function icons() { return side === 'win' ? WIN.icons : ICONS; }
function runIcon(x) { typeof x[2] === 'function' ? x[2]() : D.pages[x[2]] ? page(x[2], []) : tool(x[2]); }
function desktop() {
  stage(); screenEl.replaceChildren(); root.dot.classList.add('on');
  var wall = h('div', { 'class': 'rd-wall', 'aria-hidden': 'true', html: side === 'win' ? WIN.wall : '<svg viewBox="0 0 64 64" fill="none" stroke-linecap="round"><g stroke="#2f73dd" stroke-width="2.200"><path opacity=".9" d="M28.170 23.786A5 5 0 0 1 35.830 23.786"/><path opacity=".6" d="M23.957 20.251A10.500 10.500 0 0 1 40.043 20.251"/><path opacity=".35" d="M19.743 16.715A16 16 0 0 1 44.257 16.715"/></g><g stroke="#5f7da8" stroke-width=".8"><rect x="26" y="30" width="12" height="10" rx="1"/><rect x="22" y="39" width="20" height="19" rx="4.500"/></g></svg><p><b>ULT<i>USB</i></b>Technician Tools<br>Signal &amp; Shield Solutions</p>' });
  var grid = h('div', { 'class': 'rd-icons', role: 'group', 'aria-label': 'Desktop' });
  icons().forEach(function (x) { grid.append(h('button', { 'class': 'rd-ic', onclick: function () { runIcon(x); } }, h('span', { 'class': 'rd-tile' }, x[1] ? ico(x[1], 24) : img(D.img.mark)), x[0])); });
  area = h('div', { 'class': 'rd-area' }, grid);
  var start = h('button', { 'class': 'rd-start', 'aria-label': 'Start menu', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: function () { popEl && popEl.classList.contains('rd-sm') ? closePop(true) : startMenu(start); } }, side === 'win' ? ico('start', 26) : img(D.img.mark), h('span', { 'class': 'lb', text: 'Start' }));
  runBar = h('div', { 'class': 'rd-run', role: 'group', 'aria-label': 'Open windows' });
  var clock = h('div', { 'class': 'rd-clock' });
  function tick() { var d = new Date(); clock.replaceChildren(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), h('div', { 'class': 'dt', text: d.toLocaleDateString() })); }
  tick(); clearInterval(clockT); clockT = setInterval(tick, 10000);
  var net = side === 'pe' && h('button', { 'class': 'rd-net', onclick: function () { tool('net.online'); } }, ico('net', 20));
  task = h('div', { 'class': 'rd-task' }, start, runBar, net, clock);
  desk = h('div', { 'class': 'rd-desk' }, wall, area, task);
  desk.addEventListener('contextmenu', function (e) { if (e.target.closest('input,.t-log')) return; e.preventDefault(); if (!e.target.closest('.w')) ctxMenu(e.clientX, e.clientY); });
  screenEl.append(desk); netState();
  root.classList.toggle('rd-phone', phone());
  if (side === 'win') { WIN.drive(); say('Connected to the sample computer. Windows is running and the ULTUSB drive is open.'); return; }
  launcher(D.folders[4]); say('Connected to the sample computer. Technician Tools is open.');
}
function netState() { // the network icon beside the clock
  var b = root && root.querySelector('.rd-net'), s = 'Network: ' + (state.online ? 'connected' : 'not connected'); if (!b) return;
  b.classList.toggle('on', !!state.online); b.title = s; b.setAttribute('aria-label', s);
}
function closePop(back) { if (!popEl) return; var b = popEl.back; popEl.remove(); popEl = null; var s = root && root.querySelector('.rd-start'); if (s) s.setAttribute('aria-expanded', 'false'); if (back) focusIn(b); }
function arrows(m) {
  m.addEventListener('keydown', function (e) {
    var b = Array.prototype.slice.call(m.querySelectorAll('button')), i = b.indexOf(document.activeElement), j = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: b.length - 1 }[e.key];
    if (j === undefined) return; e.preventDefault(); e.stopPropagation(); b[(j + b.length) % b.length].focus();
  });
}
function pop(cls, label, back) { closePop(); popEl = h('div', { 'class': 'rd-pop ' + cls, role: 'menu', 'aria-label': label }); popEl.back = back; desk.append(popEl); arrows(popEl); return popEl; }
function mi(icon, text, fn) { return h('button', { role: 'menuitem', onclick: function () { closePop(); fn(); } }, ico(icon), text); }
function startMenu(btn) {
  var m = pop('rd-sm', 'Start menu', btn), a = h('div', { role: 'group', 'aria-label': 'Tools' }), b = h('div', { role: 'group', 'aria-label': 'Task folders' }), fi = ['shield', 'down', 'again', 'lock', 'drive', 'shield', 'gear', 'grid', 'usb', 'book'];
  a.append(h('div', { 'class': 'sub', 'aria-hidden': 'true', text: 'Tools' })); icons().forEach(function (x) { a.append(mi(x[1] || 'grid', x[0], function () { runIcon(x); })); });
  b.append(h('div', { 'class': 'sub', 'aria-hidden': 'true', text: 'Task folders' })); D.folders.forEach(function (f, i) { b.append(mi(fi[i] || 'grid', f, function () { launcher(f); })); });
  m.append(h('div', { 'class': 'cols', role: 'presentation' }, a, b), h('hr'), mi('book', 'Quick guide', guide), side === 'pe' ? mi('term', 'Command prompt', prompt) : '', mi('again', 'Restart PC', function () { power('Restart'); }), mi('power', 'Shut down PC', function () { power('Shut down'); }));
  btn.setAttribute('aria-expanded', 'true'); m.querySelector('button').focus();
}
function ctxMenu(x, y, back) {
  var m = pop('', 'Desktop menu', back || document.activeElement);
  m.append(mi('grid', 'Open Technician Tools', function () { launcher(); }), mi('drive', 'Drive health', function () { tool('disk.health'); }), h('hr'),
    mi('full', 'Tidy windows', tidy), mi('min', 'Show desktop', function () { wins.forEach(function (w) { w.minimize(); }); focusIn(root.querySelector('.rd-ic')); }), h('hr'), mi('book', 'About ULTUSB', about));
  var r = desk.getBoundingClientRect(); m.style.width = '230px';
  m.style.left = Math.max(4, Math.min(x - r.left, r.width - 236)) + 'px'; m.style.top = Math.max(4, Math.min(y - r.top, r.height - m.offsetHeight - 6)) + 'px';
  m.querySelector('button').focus();
}
function tidy() { wins.forEach(function (w, i) { w.restore(); w.set(110 + i * 34, 14 + i * 34, w.W, w.H); }); }

/* ---------- windows ---------- */
function top() { return wins.filter(function (w) { return !w.mini; }).sort(function (a, b) { return b.z - a.z; })[0]; }
function win(o) {
  var old = wins.find(function (w) { return w.id === o.id; });
  if (old) { old.restore(); old.front(); return old; }
  closePop();
  var w = { id: o.id, title: o.title, mini: false, max: false, dead: [], alive: true, guard: null, back: document.activeElement };
  var tid = 'w' + (++z), title = h('h2', { id: tid, text: o.title });
  w.body = h('div', { 'class': 'w-b' });
  var mv = h('button', { 'class': 'mv', 'aria-label': 'Move ' + o.title + '. Arrow keys move, Shift and arrow keys resize.', title: 'Arrow keys move, Shift + arrows resize' }, ico(o.icon || 'gear', 16));
  var bar = h('div', { 'class': 'w-t' }, mv, title,
    h('button', { 'class': 'mn', 'aria-label': 'Minimize', onclick: function () { w.minimize(); var t = top(); t ? t.focus() : focusIn(w.tb); } }, ico('min', 16)),
    h('button', { 'class': 'mm', 'aria-label': 'Maximize', onclick: function () { w.toggle(); } }, ico('max', 14)),
    h('button', { 'class': 'cl', 'aria-label': 'Close ' + o.title, onclick: function () { w.close(); } }, ico('x', 16)));
  w.el = h('section', { 'class': 'w', role: 'dialog', 'aria-labelledby': tid, tabindex: '-1' }, bar, w.body);
  ['n', 's', 'e', 'w', 'ne', 'nw', 'sw', 'se'].forEach(function (d) { w.el.append(h('div', { 'class': 'w-r', 'data-d': d })); });
  w.tb = h('button', { onclick: function () { if (!w.mini && top() === w) { w.minimize(); } else { w.restore(); w.front(); w.focus(); } } }, ico(o.icon || 'gear', 16), h('span', { text: o.title }));
  w.set = function (x, y, W, H) {
    var r = area.getBoundingClientRect(); W = Math.max(300, Math.min(W, r.width)); H = Math.max(200, Math.min(H, r.height));
    x = Math.max(80 - W, Math.min(x, r.width - 80)); y = Math.max(0, Math.min(y, r.height - 34));
    w.X = x; w.Y = y; w.W = W; w.H = H; w.paint();
  };
  w.paint = function () { var s = w.el.style, m = w.max || phone(); w.el.classList.toggle('max', m); s.left = m ? 0 : w.X + 'px'; s.top = m ? 0 : w.Y + 'px'; s.width = m ? '100%' : w.W + 'px'; s.height = m ? '100%' : w.H + 'px'; };
  w.front = function () { w.z = ++z; w.el.style.zIndex = z; mark(); };
  w.focus = function () { focusIn(w.last && w.last.isConnected && w.el.contains(w.last) && !w.last.disabled ? w.last : w.el); };
  w.minimize = function () { w.mini = true; w.el.hidden = true; mark(); };
  w.restore = function () { w.mini = false; w.el.hidden = false; mark(); };
  w.toggle = function () { w.max = !w.max; bar.querySelector('.mm').setAttribute('aria-label', w.max ? 'Restore size' : 'Maximize'); w.paint(); };
  w.kill = function () { if (!w.alive) return; w.alive = false; w.el.remove(); w.tb.remove(); wins.splice(wins.indexOf(w), 1); w.dead.splice(0).forEach(function (f) { f(CLOSED); }); if (desk) mark(); };
  w.close = async function () {
    if (w.guard && !(await w.guard())) return;
    var b = w.back; w.kill(); if (o.onclose) o.onclose();
    if (!root || !desk) return;
    if (b && b.isConnected && b.offsetParent && root.contains(b)) focusIn(b); else { var t = top(); t ? t.focus() : focusIn(root.querySelector('.rd-ic')); }
  };
  w.until = function (fn) { return new Promise(function (ok, no) { if (!w.alive) return no(CLOSED); w.dead.push(no); fn(ok); }); };
  w.live = function () { return w.alive; };
  w.el.addEventListener('pointerdown', function () { if (w.z !== z) w.front(); });
  w.el.addEventListener('focusin', function (e) { w.last = e.target; if (w.z !== z) w.front(); });
  bar.addEventListener('dblclick', function (e) { if (!e.target.closest('button') && !phone()) w.toggle(); });
  mv.addEventListener('keydown', function (e) {
    var d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (!d || phone()) return;
    e.preventDefault(); e.stopPropagation(); if (w.max) w.toggle(); e.shiftKey ? w.set(w.X, w.Y, w.W + d[0], w.H + d[1]) : w.set(w.X + d[0], w.Y + d[1], w.W, w.H);
  });
  drag(bar, function (e) { return !e.target.closest('.mn,.mm,.cl') && !phone(); }, function (s, dx, dy) { if (w.max) return; w.set(s.X + dx, s.Y + dy, s.W, s.H); }, w);
  w.el.querySelectorAll('.w-r').forEach(function (g) {
    var d = g.dataset.d;
    drag(g, function () { return !phone(); }, function (s, dx, dy) {
      var x = s.X, y = s.Y, W = s.W, H = s.H;
      if (d.includes('e')) W += dx; if (d.includes('s')) H += dy;
      if (d.includes('w')) { W = Math.max(300, W - dx); x = s.X + s.W - W; } if (d.includes('n')) { H = Math.max(200, H - dy); y = s.Y + s.H - H; }
      w.set(x, y, W, H);
    }, w);
  });
  area.append(w.el); runBar.append(w.tb); wins.push(w);
  var r = area.getBoundingClientRect(), n = wins.length - 1, W = Math.min(o.w || 760, r.width - 20), H = Math.min(o.h || 520, r.height - 16);
  var free = r.width > W + 120 ? 104 : 0;
  var x0 = free + Math.max(0, (r.width - free - W) / 2) * (o.id === 'launcher' ? .45 : .8) + (n % 5) * 14, y0 = Math.max(4, (r.height - H) / 3 + (n % 5) * 16);
  w.set(Math.min(x0, Math.max(0, r.width - W - 6)), Math.min(y0, Math.max(0, r.height - H - 6)), W, H);
  w.front(); return w;
}
function mark() { var t = top(); wins.forEach(function (w) { w.el.classList.toggle('top', w === t); w.tb.classList.toggle('on', w === t); w.tb.setAttribute('aria-pressed', String(w === t)); }); }
function drag(g, can, fn, w) {
  g.addEventListener('pointerdown', function (e) {
    if (e.button || !can(e)) return;
    var s = { X: w.X, Y: w.Y, W: w.W, H: w.H }, x = e.clientX, y = e.clientY;
    g.setPointerCapture(e.pointerId);
    function mv(ev) { fn(s, ev.clientX - x, ev.clientY - y); }
    function up() { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); }
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
}
function refit() { if (!root) return; root.classList.toggle('rd-phone', phone()); if (desk) wins.forEach(function (w) { w.mini ? w.paint() : w.set(w.X, w.Y, w.W, w.H); }); }

/* message box that belongs to a window; resolves with the pressed button's key */
/* What is on a disk, in the toolkit's words. A disk with .on holds Windows or files; without it the disk is empty. */
function holds(d) { return !d.on ? 'Nothing on it' : d.on.win ? 'Windows, ' + d.on.win + ', ' + d.on.used + ' used' : d.on.name + ', ' + d.on.used + ' used'; }
function holdsLine(d) { return d.on.name + (d.on.win ? ' holds a Windows, ' + d.on.win : ' holds files') + '. ' + d.on.used + ' used.'; }
/* A button that only works when it is held for two seconds: mouse, finger, or Enter. Letting go early does nothing. */
function holdButton(e, bar, done) {
  var label = e.textContent, by = '', t0 = 0, tick = 0;
  function stop() { clearInterval(tick); by = ''; bar.style.transform = ''; e.textContent = label; }
  function begin(k) {
    if (by) return; by = k; t0 = performance.now(); e.textContent = 'Keep holding…';
    tick = setInterval(function () { if (!e.isConnected) return stop(); var f = Math.min(1, (performance.now() - t0) / 2000); bar.style.transform = 'scaleX(' + f + ')'; if (f === 1) { stop(); done(); } }, 30);
  }
  e.addEventListener('pointerdown', function (x) { if (x.button === 0) { begin('hand'); if (e.setPointerCapture) try { e.setPointerCapture(x.pointerId); } catch (n) { /* gone already */ } } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { e.addEventListener(n, function () { if (by === 'hand') stop(); }); });
  e.addEventListener('keydown', function (x) { if (x.key === 'Enter' || x.key === ' ') { x.preventDefault(); begin('key'); } });
  e.addEventListener('keyup', function (x) { if ((x.key === 'Enter' || x.key === ' ') && by === 'key') stop(); });
  e.addEventListener('blur', function () { if (by !== 'tour') stop(); }); e.addEventListener('contextmenu', function (x) { x.preventDefault(); });
  e.hold = function () { begin('tour'); };
}
function box(w, o) {
  return w.until(function (ok) {
    var prev = document.activeElement, id = 'm' + (++z), under = Array.prototype.slice.call(w.body.children), m, err, inp, def, fill;
    under.forEach(function (c) { c.inert = true; });
    function done(v) { m.remove(); under.forEach(function (c) { c.inert = false; }); if (prev && prev.isConnected && w.el.contains(prev)) focusIn(prev); else focusIn(w.el); ok(v); }
    var row = h('div', { 'class': 'row' });
    if (o.sample) row.append(h('button', { 'class': 'b', text: o.sample[0], onclick: function () { inp.value = o.sample[1]; inp.focus(); } }));
    (o.buttons || [['ok', 'OK', 'pri']]).forEach(function (b) {
      var e = h('button', { 'class': 'b ' + (b[2] || ''), 'data-k': b[0], text: b[1], onclick: b[0] === o.hold ? null : function () {
        if (inp && b[0] === 'ok') { var bad = o.check && o.check(inp.value.trim()); if (bad) { err.textContent = bad; inp.focus(); return; } return done(inp.value.trim()); }
        done(inp ? null : b[0]);
      } });
      if (b[0] === o.hold) { fill = h('i'); e.classList.add('hold'); holdButton(e, fill, function () { done(b[0]); }); }
      if (b[0] === (o.def || 'ok')) def = e; row.append(e);
    });
    var box = h('div', { 'class': 'm' + (o.danger ? ' danger' : ''), role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': id, 'aria-describedby': id + 't' }, o.cap ? h('p', { 'class': 'cap', text: o.cap }) : '', h('h3', { id: id, text: o.title }), h('div', { 'class': 'tx', id: id + 't' }, o.red ? h('b', { 'class': 'on', text: o.red + '\n\n' }) : '', o.text));
    if (o.input !== undefined) { inp = h('input', { 'aria-label': o.title, value: o.input, autocomplete: 'off', spellcheck: 'false', onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); def.click(); } } }); err = h('div', { 'class': 'err', role: 'alert' }); box.append(inp, err); }
    box.append(row); if (fill) box.append(h('div', { 'class': 't-bar', 'aria-hidden': 'true' }, fill), h('p', { 'class': 'how', id: id + 'h', text: o.how || 'Hold the red button for two seconds, or Tab to it and hold Enter.' })); if (fill) row.querySelector('.hold').setAttribute('aria-describedby', id + 'h');
    m = h('div', { 'class': 'w-m' }, box); m.cancel = function () { done(o.esc === undefined ? null : o.esc); };
    m.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return; var f = m.querySelectorAll('.tx[tabindex],button,input'), a = f[0], b = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
    });
    w.body.append(m); var tx = m.querySelector('.tx'); if (tx.scrollHeight > tx.clientHeight + 1) { tx.tabIndex = 0; tx.setAttribute('role', 'group'); tx.setAttribute('aria-label', 'Details'); }
    focusIn(inp || def || row.lastChild);
  });
}

/* ---------- launcher ---------- */
function item(id) { return D.pages[id] || D.entries[id]; }
function cannot() { return side === 'win' ? 'Requires WinPE' : 'Requires full Windows'; }
function stateOf(id) { // same rules as the toolkit's launcher
  if (D.pages[id]) return runners(id).some(function (e) { return fit(e) === 'Ready'; }) ? 'Ready' : cannot();
  return fit(D.entries[id]);
}
function fit(e) { return side === 'win' && e.s === 'B' || e.s === 'L' ? 'Library only' : side === 'win' ? e.s === 'P' ? cannot() : 'Ready' : e.s === 'D' || e.s === 'B' ? cannot() : 'Ready'; }
function runners(id) { var p = D.pages[id]; if (!p) return [D.entries[id]]; return p.c.reduce(function (a, c) { return a.concat(c.x ? [] : runners(c.t)); }, []); }
function shown(id) { var s = stateOf(id); return state.failed[id] ? 'Failed last run' : s; }
function glyph(id) { return D.img[state.failed[id] ? 'F' : { 'Ready': 'R', 'Library only': 'L' }[stateOf(id)] || (side === 'win' ? 'B' : 'D')]; }
function works(id) { return stateOf(id) !== cannot(); }
function openable(id) { return !!D.pages[id] || stateOf(id) === 'Ready' || side === 'pe' && !!tools()[id]; }
function tools() { return window.UltusbTools || {}; }
function runOf(id) { return side === 'win' && WIN.tools[id] || tools()[id]; }
function text(id) { var o = item(id); return [o.n, o.d, o.k, o.f].concat(D.pages[id] ? D.pages[id].c.reduce(function (a, c) { return a.concat(c.l, c.d, c.x ? [] : text(c.t)); }, []) : []).join(' ').toLowerCase(); }
var L = null;
function launcher(folder) {
  var w = win({ id: 'launcher', title: 'ULTUSB Technician Tools', icon: 'grid', w: 1010, h: 640, onclose: function () { L = null; } });
  if (L && L.w === w) { if (folder) L.go(folder); L.focus(); return L; }
  var search = h('input', { type: 'search', 'aria-label': 'Search tools', placeholder: 'Search tools', autocomplete: 'off', spellcheck: 'false' });
  var sel = h('select', { 'aria-label': 'Task folder' }, D.folders.map(function (f) { return h('option', { text: f }); }));
  var only = h('input', { type: 'checkbox' }), list = h('div', { 'class': 'l-li', role: 'listbox', 'aria-label': 'Tools' });
  var ttl = h('h3', { text: 'Choose a tool' }), det = h('div', { 'class': 'l-d', tabindex: '0', role: 'group', 'aria-label': 'Details' }), go = h('button', { 'class': 'b pri l-op', disabled: true, text: 'Select an action' });
  var ed = D.edition.badge, main = h('div', { 'class': 'l-m' }), cur = null;
  var back = h('button', { 'class': 'l-bk', text: '‹ Back to the list', onclick: function () { main.classList.remove('det'); focusSel(); } });
  function focusSel() { focusIn(list.querySelector('[aria-selected=true]') || list.querySelector('button') || search); }
  function select(id, focus) {
    cur = id; var o = item(id), p = D.pages[id], st = shown(id);
    list.querySelectorAll('button').forEach(function (b) { var on = b.dataset.id === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on) { if (focus) b.focus(); b.scrollIntoView({ block: 'nearest' }); } });
    ttl.textContent = o.n; det.replaceChildren(o.d + '\n\nAvailability: ' + st + '\nFolder: ' + o.f); det.scrollTop = 0;
    if (p) det.append(h('ul', { 'aria-label': 'On this page' }, p.c.filter(function (c) { return !c.a; }).map(function (c) { return h('li', { text: c.l }); })));
    go.disabled = !openable(id); go.textContent = openable(id) ? (works(id) ? 'Open ' : 'Preview ') + o.n : st;
  }
  function row(id) {
    var o = item(id);
    var b = h('button', { role: 'option', 'aria-selected': 'false', tabindex: '-1', 'data-id': id, 'class': works(id) ? '' : 'off', title: o.n + ' | ' + o.f + ' | ' + shown(id) }, img(glyph(id)), h('span', { text: o.n }), h('em', { text: shown(id) }));
    b.addEventListener('click', function () { select(id, true); if (w.body.clientWidth <= 640) { main.classList.add('det'); (go.disabled ? back : go).focus(); } });
    b.addEventListener('dblclick', function () { launch(); });
    return b;
  }
  function fill() {
    var q = search.value.trim().toLowerCase(), terms = q.split(/\s+/), ids = D.list.filter(function (id) { return q ? terms.every(function (t) { return text(id).includes(t); }) : item(id).f === sel.value; });
    if (only.checked) ids = ids.filter(works);
    var a = ids.filter(works), b = ids.filter(function (i) { return !works(i); });
    list.replaceChildren(); a.forEach(function (i) { list.append(row(i)); });
    if (b.length) { if (side === 'pe') list.append(h('p', { role: 'presentation', text: 'Needs full Windows' })); b.forEach(function (i) { list.append(row(i)); }); }
    main.classList.remove('det');
    if (a[0] || b[0]) select(a[0] || b[0]); else { cur = null; ttl.textContent = q ? 'Search results' : sel.value; det.textContent = 'No tools match the current selection.'; go.disabled = true; go.textContent = 'Select an action'; }
    if (q) say(ids.length + ' tools found');
  }
  function launch() { if (!cur || !openable(cur)) return; go.focus(); D.pages[cur] ? page(cur, []) : tool(cur); }
  search.addEventListener('input', fill); sel.addEventListener('change', function () { search.value = ''; fill(); }); only.addEventListener('change', fill); go.addEventListener('click', launch);
  search.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); focusSel(); } else if (e.key === 'Enter') { e.preventDefault(); launch(); } });
  list.addEventListener('keydown', function (e) {
    var b = Array.prototype.slice.call(list.querySelectorAll('button')), i = b.indexOf(document.activeElement), j = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: b.length - 1 }[e.key];
    if (j !== undefined) { e.preventDefault(); j = Math.max(0, Math.min(b.length - 1, j)); select(b[j].dataset.id, true); } else if (e.key === 'Enter') { e.preventDefault(); launch(); }
  });
  main.append(h('div', { 'class': 'l-l' }, h('label', { 'class': 'l-lb', 'aria-hidden': 'true', text: 'Search tools' }), search, sel, h('label', { 'class': 'l-ck' }, only, 'Show only what works here'), list),
    h('div', { 'class': 'l-r' }, back, ttl, det, go, h('div', { 'class': 'l-nt' }, 'Ctrl+F search | Esc clear | Ctrl+1..9, Ctrl+0 folders', h('br'), 'Up/Down select | Enter open | Tab move focus | F1 guide')));
  w.body.append(
    h('div', { 'class': 'l-h' }, h('div', { 'class': 'l-h1' }, img(D.img.mark), h('span', { 'class': 'l-wm', html: 'ULT<b>USB</b><small>Technician Tools</small>' }), ed && h('span', { 'class': 'l-bd', text: ed }), h('span', { 'class': 'l-sp' }),
      h('span', { 'class': 'l-co' }, img(D.img.shield), h('span', { text: 'Signal & Shield Solutions' })), h('button', { text: 'About', onclick: about }), h('button', { 'class': 'gd', text: 'Quick guide', onclick: guide })),
      h('div', { 'class': 'l-env', text: (side === 'win' ? 'Windows desktop' : 'Windows PE') + '  |  Edition: ' + (D.edition.label || 'Demo') + '  |  ' + D.text.env })), main,
    h('div', { 'class': 'l-s' }, h('span', { text: D.text.status }), h('button', { 'class': 'b', text: 'Restart PC', onclick: function () { power('Restart'); } }), h('button', { 'class': 'b red', text: 'Shut down PC', onclick: function () { power('Shut down'); } })));
  L = { w: w, search: search, sel: sel, focus: function () { w.restore(); w.front(); focusSel(); }, go: function (f) { search.value = ''; sel.value = f; fill(); }, select: select, launch: launch, find: function (q) { search.value = q; fill(); }, redraw: function () { var c = cur; list.querySelectorAll('button').forEach(function (b) { b.querySelector('img').src = glyph(b.dataset.id); b.querySelector('em').textContent = shown(b.dataset.id); }); if (c) select(c); } };
  if (folder) sel.value = folder; fill(); L.focus(); return L;
}
function page(id, trail) {
  var p = D.pages[id], old = wins.find(function (x) { return x.id === 'page'; }), back = old ? old.back : document.activeElement; if (old) old.kill();
  var w = win({ id: 'page', title: p.n, icon: 'grid', w: 620, h: 530 }); w.back = back;
  var c = h('div', { 'class': 'c' }, h('p', { text: p.d })), adv = [];
  p.c.forEach(function (x) {
    var st = stateOf(x.t), can = openable(x.t);
    var b = h('button', { disabled: !can, onclick: function () { if (D.pages[x.t]) page(x.t, trail.concat(id)); else tool(x.t); } }, h('b', { text: x.l + (st !== 'Ready' && !D.pages[x.t] ? ' (' + st + ')' : '') }), x.d);
    if (x.a) { b.hidden = true; if (!adv.length) c.append(h('label', { 'class': 'l-ck' }, h('input', { type: 'checkbox', onchange: function (e) { adv.forEach(function (y) { y.hidden = !e.target.checked; }); } }), 'Advanced')); adv.push(b); }
    c.append(b);
  });
  w.body.append(c, h('div', { 'class': 'f' }, h('button', { 'class': 'b', text: trail.length ? 'Back' : 'Close', onclick: function () { trail.length ? page(trail[trail.length - 1], trail.slice(0, -1)) : w.close(); } })));
  focusIn(c.querySelector('button:not(:disabled)')); return w;
}
function paper(id, title, icon, lines, w0, h0) {
  var w = win({ id: id, title: title, icon: icon, w: w0 || 780, h: h0 || 560 }); if (w.body.firstChild) return w;
  w.body.append(h('pre', { 'class': 't-log', tabindex: '0', 'aria-label': title, text: lines }), h('div', { 'class': 'f' }, h('button', { 'class': 'b', text: 'Close', onclick: function () { w.close(); } })));
  focusIn(w.body.querySelector('pre')); return w;
}
function guide() { paper('guide', 'Toolkit quick guide', 'book', D.guide.join('\n\n')); }
function about() { paper('about', 'About ULTUSB', 'book', 'Product:      ULTUSB (Ultimate USB) - Technician Tools\nVersion:      ' + D.launcher + '\nEdition:      ' + D.edition.label + '\nSupport:      Signal & Shield Solutions  |  signalshieldsolutions.com\n\nThird-party tools keep their own publishers and signatures.\n\nThis is a simulation in your browser. The menu, names and help text come from the toolkit itself. The computer, its disks and every result are samples, and progress runs faster than real life.', 640, 400); }
function power(verb) {
  var l = launcher();
  quiet(box(l.w, { title: verb + '?', text: verb + ' ' + D.text.power, buttons: [['ok', 'OK', 'red'], ['no', 'Cancel']], def: 'no', esc: 'no' }).then(function (r) {
    if (r !== 'ok') return; stopTour(); wins.slice().forEach(function (w) { w.kill(); }); L = null;
    if (verb === 'Restart') bootMenu(); else { var s = stage('rd-boot'), ok = alive(); s.append(h('p', { text: 'Shutting down…', role: 'status' })); quiet(wait(1100, ok).then(off)); }
  }));
}

/* a small command prompt: a handful of commands, nothing real behind it */
function prompt() {
  var w = win({ id: 'cmd', title: 'Command prompt', icon: 'term', w: 700, h: 400 }); if (w.body.firstChild) { w.focus(); return; }
  var log = h('pre', { 'class': 't-log', tabindex: '0', role: 'log', 'aria-label': 'Output', text: 'Command prompt, simulated for this demo. Type help and press Enter.\n' }), P0 = 'X:\\>';
  var line = h('input', { 'aria-label': 'Command', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }), SAY = {
    help: 'cls   dir   exit   help   hostname   ver', ver: 'Windows PE, started from the ULTUSB drive', hostname: 'SAMPLE-PE',
    dir: '<DIR>   Program Files\n<DIR>   Users\n<DIR>   Windows' };
  line.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return; e.preventDefault(); var c = line.value.trim(), k = c.toLowerCase(); line.value = '';
    if (k === 'exit') return w.close(); if (k === 'cls') return log.replaceChildren();
    log.append(P0 + c + '\n' + (c ? (Object.hasOwn(SAY, k) ? SAY[k] : '“' + c + '” does nothing in this demo. Type help to see what works.') + '\n\n' : '')); log.scrollTop = log.scrollHeight;
  });
  w.body.append(log, h('label', { 'class': 'cmd' }, P0, line)); focusIn(line);
}

/* ---------- tool windows ---------- */
function gb(b, d) { return (b / 1e9).toLocaleString('en-US', { minimumFractionDigits: d === undefined ? 1 : d, maximumFractionDigits: d === undefined ? 1 : d }); }
function tool(id) {
  var def = runOf(id), e = D.entries[id] || {}, title = (def && def.title) || e.n || 'Tool';
  var running = wins.find(function (x) { return x.id === 't:' + id; });
  if (running) { running.restore(); running.front(); running.focus(); return running; }
  if (D.entries[id] ? !openable(id) : side === 'win' || !def) return null;
  var w = win({ id: 't:' + id, title: title, icon: def && def.icon, w: (def && def.w) || 800, h: (def && def.h) || 540, onclose: function () { if (L) L.redraw(); } });
  quiet(go()); return w;
  async function go() {
    w.guard = null; w.body.replaceChildren(); state.failed[id] = 0;
    var t = kit(w, id);
    try { await (def ? def.run(t) : generic(t, e)); } catch (x) { if (x !== CLOSED) throw x; return; }
    if (!w.alive) return; w.guard = null; if (L) L.redraw(); netState();
    t.end(go);
  }
}
async function generic(t, e) {
  if (e.w && !(await t.warn(e.w))) return;
  t.note('This tool is on the stick. The web demo shows what it is for, not a full run.');
  t.log(e.n, 'h'); t.log(''); t.log(e.d); await t.wait(200);
}
function kit(w, id) {
  var T = h('div', { 'class': 't' }), foot = h('div', { 'class': 'f' }), logEl = null, pr = null;
  w.body.append(T, foot);
  function logBox() { if (!logEl || !logEl.isConnected) { logEl = h('pre', { 'class': 't-log', tabindex: '0', role: 'group', 'aria-label': w.title + ' output' }); T.append(logEl); if (w === top() && !w.body.querySelector('.w-m')) focusIn(logEl); } return logEl; }
  function clear() { T.replaceChildren(); foot.replaceChildren(); logEl = pr = null; }
  var t = {
    D: D, S: D.text, state: state, w: w, gb: gb, h: h, id: id, clear: clear,
    wait: function (ms) { return wait(ms, w.live); },
    log: function (s, c) { var b = logBox(), stick = b.scrollHeight - b.scrollTop - b.clientHeight < 40; b.append(h('span', { 'class': c ? 'c-' + c : null, text: s + '\n' })); if (stick) b.scrollTop = b.scrollHeight; },
    /* lines: 'c|text' where c is a colour letter or empty; each appears after the delay */
    lines: async function (a, ms) { for (var i = 0; i < a.length; i++) { var m = /^([hgyrdw]?)\|([\s\S]*)$/.exec(a[i]); t.log(m ? m[2] : a[i], m ? m[1] : ''); await t.wait(ms === undefined ? 110 : ms); } },
    note: function (s) { T.prepend(h('div', { 'class': 't-n', text: s })); },
    verdict: function (k, s) { var old = T.querySelector('.t-v'); if (old) old.remove(); T.prepend(h('div', { 'class': 't-v ' + k, role: 'status' }, img(D.img[{ ok: 'R', bad: 'F', warn: 'D', info: 'L' }[k]]), h('span', { text: s }))); if (k === 'bad') state.failed[id] = 1; state.logs.push(w.title + ': ' + s); },
    /* a progress pass. secs is demo time, rate is the pretend MB/s, stopAt (0..1) ends early */
    pass: async function (o) {
      if (!pr) { pr = { b: h('b'), i: h('i'), s: h('span') }; pr.bar = h('div', { 'class': 't-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': w.title }, pr.i); pr.el = h('div', { 'class': 't-p' }, pr.b, pr.bar, pr.s); var first = T.querySelector('.t-log'); T.insertBefore(pr.el, first); }
      pr.b.textContent = o.title; say(o.title);
      var t0 = performance.now(), f = 0, stop = o.stopAt || 1, told = 0, marks = (o.marks || []).slice();
      while (f < stop) {
        await t.wait(90); if (o.stopped && o.stopped()) return false;
        f = Math.min(stop, (performance.now() - t0) * SPEED / 1000 / o.secs);
        var rate = o.rate * (1 + .06 * Math.sin(f * 40)) * (o.dip && f > o.dip ? .35 : 1), left = Math.ceil(o.total * (1 - f) / (rate * 1e6) / 60);
        pr.i.style.transform = 'scaleX(' + f + ')'; pr.bar.setAttribute('aria-valuenow', Math.round(f * 100));
        pr.s.textContent = (f * 100).toFixed(1) + '%   ' + gb(o.total * f) + ' of ' + gb(o.total) + ' GB   ' + Math.round(rate) + ' MB/s   ' + (f >= 1 ? 'done' : left >= 60 ? 'about ' + Math.floor(left / 60) + ' h ' + left % 60 + ' min left' : 'about ' + left + ' min left');
        while (marks.length && f >= marks[0][0]) { var k = marks.shift(); t.log(k[1], k[2]); }
        if (f - told >= .5 && f < 1) { told = f; say(Math.round(f * 100) + ' percent'); }
      }
      return true;
    },
    ask: function (o) { return box(w, o); },
    /* The question before a disk is erased. Empty: one click. Windows or files on it: named in red, and the button must be held. */
    erase: function (d, title, details, act) {
      return box(w, { title: !d.on ? title : d.on.win ? 'This disk holds a Windows with files on it' : 'This disk holds files', danger: true, red: d.on && holdsLine(d), hold: d.on ? 'yes' : '',
        text: (d.on ? '' : 'On it now: Nothing on it.\n\n') + details, buttons: [['yes', d.on ? 'Hold to ' + act.charAt(0).toLowerCase() + act.slice(1) : act, 'red'], ['no', 'Cancel']], def: 'no', esc: 'no' }).then(function (r) { return r === 'yes'; });
    },
    /* The toolkit's own "Are you sure?": red words, a red button to hold for two seconds, Cancel in blue with the focus. */
    holdTo: function (o) {
      return box(w, { cap: 'Are you sure?', title: o.title, danger: true, red: o.red, text: o.text, hold: 'yes', how: 'To ' + o.what + ', hold the red button for two seconds. With the keyboard: Tab to it, then hold Enter.',
        buttons: [['yes', o.button, 'red'], ['no', 'Cancel', 'pri']], def: 'no', esc: 'no' }).then(function (r) { return r === 'yes'; });
    },
    warn: function (s, go) { return box(w, { title: 'Before you continue', text: s, danger: true, buttons: [['no', 'Cancel'], ['ok', go || 'Continue', 'red']], def: 'no', esc: 'no' }).then(function (r) { return r === 'ok'; }); },
    msg: function (title, s) { return box(w, { title: title, text: s }); },
    /* disk or image list. A row with .no can be looked at but not picked. */
    pick: function (o) {
      return w.until(function (ok) {
        clear(); var why = h('p', { 'class': 'why', role: 'status', text: o.hint || '' }), cur = null, more = [];
        var yes = h('button', { 'class': 'b pri', disabled: true, text: o.ok || 'Select', onclick: function () { clear(); ok(cur); } });
        var list = h('div', { 'class': 'p-l' + (o.two ? ' two' : ''), role: 'radiogroup', 'aria-label': o.prompt });
        function choose(r, b) {
          list.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
          cur = r.no ? null : r; yes.disabled = !cur; why.className = 'why' + (r.no ? ' no' : r.mark && r.on ? ' on' : ''); why.textContent = r.no ? D.text.rowBad + r.no : r.note || (o.two ? r.a : 'Disk ' + r.n + ': ' + r.m) + ' selected.';
        }
        o.rows.forEach(function (r, i) {
          var b = h('button', { role: 'radio', 'aria-checked': 'false', tabindex: i ? '-1' : '0', 'class': r.no ? 'no' : '', 'data-n': r.n });
          if (o.two) b.append(h('span', { text: r.a }), h('span', { text: r.b }), h('small', { text: r.c || '' }));
          else { b.append(h('span', { text: r.n }), h('span', { text: r.m }), h('span', { text: gb(r.size) + ' GB' }), h('span', { 'class': 'bs', text: r.bus }), h('span', { 'class': 'sr', text: r.ser })); if (r.no) b.append(h('small', { text: r.no })); if (r.mark) { b.append(h('small', {}, h('b', { text: r.mark }), '  ' + holds(r).replace(/^Windows, /, ''))); if (r.on) b.classList.add('on'); } }
          if (r.inside) { b.hidden = true; more.push(b); }
          b.addEventListener('click', function () { choose(r, b); }); b.addEventListener('dblclick', function () { if (!yes.disabled) yes.click(); });
          list.append(b);
        });
        list.addEventListener('keydown', function (e) {
          var b = Array.prototype.slice.call(list.children).filter(function (x) { return !x.hidden; }), i = b.indexOf(document.activeElement), j = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];
          if (j !== undefined && b[j]) { e.preventDefault(); b[j].focus(); b[j].click(); } else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); b[i].click(); if (!yes.disabled) yes.focus(); }
        });
        var tick = more.length ? h('label', { 'class': 'in' }, h('input', { type: 'checkbox', onchange: function (e) { more.forEach(function (b) { b.hidden = !e.target.checked; if (b.hidden && b.getAttribute('aria-checked') === 'true') { b.setAttribute('aria-checked', 'false'); b.tabIndex = -1; list.firstChild.tabIndex = 0; cur = null; yes.disabled = true; why.className = 'why'; why.textContent = ''; } }); } }), 'Also show the disks inside this PC (' + more.length + ')') : '';
        T.append(h('div', { 'class': 'p' }, h('p', { text: o.prompt }), tick, list, why));
        foot.append(yes, h('button', { 'class': 'b', text: 'Cancel', onclick: function () { clear(); ok(null); } }));
        focusIn(list.firstChild);
      });
    },
    choice: function (o) {
      return w.until(function (ok) {
        clear(); var c = h('div', { 'class': 'c' }, h('p', { text: o.prompt }));
        o.items.forEach(function (x) { c.append(h('button', { 'data-k': x[0], onclick: function () { clear(); ok(x[0]); } }, h('b', { text: x[1] }), x[2])); });
        T.append(c); foot.append(h('button', { 'class': 'b', text: 'Cancel', onclick: function () { clear(); ok(null); } })); focusIn(c.querySelector('button'));
      });
    },
    form: function (o) {
      return w.until(function (ok) {
        clear(); var f = h('div', { 'class': 'g-f' }), sel = {};
        o.fields.forEach(function (x) { sel[x[0]] = h('select', {}, x[2].map(function (v) { return h('option', { value: v[0], disabled: v[2], text: v[1] }); })); f.append(h('label', {}, x[1], sel[x[0]])); });
        T.append(f); foot.append(h('button', { 'class': 'b pri', text: o.ok, onclick: function () { var r = {}; for (var k in sel) r[k] = sel[k].value; clear(); ok(r); } }), h('button', { 'class': 'b', text: 'Close', onclick: function () { clear(); ok(null); } }));
        focusIn(f.querySelector('select'));
      });
    },
    disks: function (why) { return state.disks.map(function (d) { return Object.assign({}, d, { no: why ? why(d) : '' }); }); },
    /* the same list for a tool that erases: says what is on each disk, red when it holds Windows or files */
    targets: function (why) { return t.disks(function (d) { return d.role === 'toolkit' ? 'This toolkit runs from it' : side === 'win' && d.role === 'system' ? 'The Windows you are using now runs from it' : why ? why(d) : ''; }).map(function (d) { if (!d.no) { d.mark = !d.on ? 'Empty' : d.on.win ? 'WINDOWS' : 'FILES'; if (d.on) d.note = 'Disk ' + d.n + ', ' + d.m + ': ' + holdsLine(d) + ' You will be asked to hold the button before anything is erased.'; } return d; }); },
    put: function (d, on) { state.disks[d.n].on = on; },
    cancel: function (s) { t.verdict('info', s || 'Cancelled. Nothing was changed.'); },
    end: function (again) {
      if (!T.childElementCount) t.cancel();
      foot.replaceChildren(h('button', { 'class': 'b pri', text: 'Run again', onclick: function () { quiet(again()); } }), h('button', { 'class': 'b', text: 'Close', onclick: function () { w.close(); } }));
      if (w === top() && (document.activeElement === document.body || document.activeElement === w.el || !root.contains(document.activeElement))) focusIn(foot.lastChild);
    }
  };
  return t;
}

/* ---------- keyboard ---------- */
function keys(e) {
  var k = e.key;
  if (k === 'Escape') {
    e.preventDefault();
    if (popEl) return closePop(true);
    var t = desk && top(); if (!t) return tour && stopTour(true);
    var m = t.body.querySelector('.w-m'); if (m) return m.cancel();
    if (tour && document.activeElement.closest('.tr')) return stopTour(true);
    if (t.id === 'launcher') { if (L.search.value) { L.find(''); L.search.focus(); } else if (t.body.querySelector('.det')) t.body.querySelector('.l-bk').click(); return; }
    return t.close();
  }
  if (!desk || root.querySelector('.w-m')) return;
  if (e.ctrlKey && !e.altKey && k.toLowerCase() === 'f') { e.preventDefault(); launcher(); L.search.focus(); L.search.select(); }
  else if (e.ctrlKey && !e.altKey && /^[0-9]$/.test(k)) { var f = D.folders[(Number(k) + 9) % 10]; if (f) { e.preventDefault(); launcher(f); } }
  else if (k === 'F1') { e.preventDefault(); guide(); }
  else if ((k === 'F10' && e.shiftKey || k === 'ContextMenu') && !document.activeElement.closest('.w,input')) { e.preventDefault(); var r = document.activeElement.getBoundingClientRect(); ctxMenu(r.left + 30, r.top + 30); }
}

/* ---------- 60-second tour ---------- */
function find(id) { return wins.find(function (w) { return w.id === id; }); }
async function until(fn, ms, ok) { var t = performance.now(); while (!fn()) { if (performance.now() - t > ms / Math.min(SPEED, 4)) return false; await wait(120, ok); } return true; }
function hl(el) { root.querySelectorAll('.tr-hl').forEach(function (x) { x.classList.remove('tr-hl'); }); if (el) { el.classList.add('tr-hl'); el.scrollIntoView({ block: 'nearest' }); } }
function shut() { wins.slice().forEach(function (w) { if (w.id !== 'launcher') w.kill(); }); }
var PE_STEPS = [
  [7, 'You are on the stick', 'This is the desktop a technician sees after starting a PC from Ultimate USB. The installed Windows is not running.', async function () { shut(); launcher(D.folders[4]); hl(L.w.el.querySelector('.l-li')); }],
  [6, 'Find a tool by the problem', 'Type what is wrong. “Slow disk” finds the drive checks.', async function (ok) { shut(); launcher(); hl(L.search); var q = 'slow disk'; for (var i = 1; i <= q.length; i++) { L.find(q.slice(0, i)); await wait(120, ok); } }],
  [9, 'Check the drives first', 'One report for every disk. Here the hard drive has read errors, so the verdict is REPLACE.', async function (ok) { shut(); var w = tool('disk.health'); hl(w.body); await until(function () { return w.body.querySelector('.t-v'); }, 8000, ok); hl(w.body.querySelector('.t-v')); }],
  [9, 'It will not let you pick the wrong disk', 'Restoring an image erases the target. Disks that must not be written to stay grey, with the reason.', async function (ok) { shut(); var w = tool('demo.restore'); await until(function () { return w.body.querySelector('.p-l button'); }, 3000, ok); await wait(900, ok); w.body.querySelector('.p-l button').click(); w.body.querySelector('.f .pri').click(); await until(function () { return w.body.querySelector('[data-n="0"]'); }, 3000, ok); await wait(500, ok); w.body.querySelector('[data-n="0"]').click(); hl(w.body.querySelector('.why')); }],
  [14, 'Restore, then prove it', 'Before anything is overwritten, you hold the red button for two seconds. Then it checks the image, writes it and reads it back.', async function (ok) {
    var w = find('t:demo.restore'); if (!w || !w.body.querySelector('[data-n="1"]')) { shut(); w = tool('demo.restore'); await until(function () { return w.body.querySelector('.p-l button'); }, 3000, ok); w.body.querySelector('.p-l button').click(); w.body.querySelector('.f .pri').click(); await until(function () { return w.body.querySelector('[data-n="1"]'); }, 3000, ok); }
    w.body.querySelector('[data-n="1"]').click(); w.body.querySelector('.f .pri').click(); await until(function () { return w.body.querySelector('.m'); }, 3000, ok); hl(w.body.querySelector('.m')); await wait(2600, ok); w.body.querySelector('.m [data-k=yes]').hold(); await until(function () { return !w.body.querySelector('.m'); }, 4000, ok); hl(w.body);
  }],
  [8, 'Secure Boot in plain words', 'Which certificates this PC trusts, when they expire and what to do about it.', async function (ok) { shut(); var w = tool('sb.full-report'); hl(w.body); await until(function () { return w.body.querySelector('.t-v'); }, 7000, ok); hl(w.body.querySelector('.t-v')); }],
  [6, 'Leave with the evidence', 'One read-only bundle of system, disk and network facts, saved on the stick.', async function () { shut(); var w = tool('usb.support'); hl(w.body); }],
  [0, 'Your turn', 'Open anything. It is all simulated, so you cannot break it. Want it on your bench?', async function () { shut(); launcher(D.folders[4]); hl(null); }]
];
function startTour() {
  var STEPS = side === 'win' ? WIN.steps : PE_STEPS;
  stopTour(); if (!desk) desktop(); closePop();
  var i = 0, paused = calm.matches, spent = 0, tok = 0, bar = h('i'), ttl = h('h3'), txt = h('p'), cnt = h('span');
  var pause = h('button', { onclick: function () { paused = !paused; label(); } }), next = h('button', { 'class': 'nx', onclick: function () { i < STEPS.length - 1 ? show(i + 1) : (stopTour(), ask()); } });
  var prev = h('button', { text: 'Back', onclick: function () { show(Math.max(0, i - 1)); } }), end = h('button', { text: 'End tour', onclick: function () { stopTour(true); } });
  var el = h('div', { 'class': 'tr', role: 'region', 'aria-label': 'Guided tour' }, h('div', { 'class': 'tr-b' }, bar), h('div', { 'aria-live': 'polite' }, ttl, txt), h('div', { 'class': 'row' }, cnt, end, prev, pause, next));
  function label() { pause.textContent = paused ? 'Play' : 'Pause'; }
  function show(n) {
    i = n; spent = 0; var my = ++tok, s = STEPS[i], last = i === STEPS.length - 1, had = el.contains(document.activeElement) || i === 0 && !el.done; el.done = 1;
    ttl.textContent = s[1]; txt.textContent = s[2]; cnt.textContent = (i + 1) + ' of ' + STEPS.length; next.textContent = last ? 'Request information' : 'Next'; pause.hidden = last; prev.disabled = !i; bar.style.transform = 'scaleX(0)';
    var ok = function () { return tour && tour.el === el && my === tok; };
    quiet(s[3](ok)).then(function () { if (ok() && had) next.focus({ preventScroll: true }); });
  }
  tour = { el: el, timer: setInterval(function () { var s = STEPS[i][0]; if (paused || !s || document.hidden) return; spent += .1 * SPEED; bar.style.transform = 'scaleX(' + Math.min(1, spent / s) + ')'; if (spent >= s) show(i + 1); }, 100), stop: function () { tok++; } };
  desk.append(el); label(); show(0); next.focus({ preventScroll: true });
}
function stopTour(back) { if (!tour) return; clearInterval(tour.timer); tour.stop(); tour.el.remove(); tour = null; if (root) hl(null); if (back && desk) { var t = top(); t ? t.focus() : focusIn(root.querySelector('.rd-start')); } }

window.UltusbDemo = { open: open, tool: tool, side: swap, marks: function () { return Object.keys(D.entries).map(function (i) { return [i, stateOf(i), openable(i)]; }); }, isOpen: function () { return !!root; } };
})();
