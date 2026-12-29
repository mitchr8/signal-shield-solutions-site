/* The "In Windows" side of the Ultimate USB web demo: the stick plugged into a PC that is running Windows.
   Sample data only. The desktop is an original drawing, not a copy of anyone's. */
window.UltusbWindows = function (A) {
'use strict';
var D = A.D, h = A.h, F = D.folders;
/* a table inside a tool window; a cell may start with a colour letter, as in 'r|96' */
function put(td, v) { var m = /^([gyrd])\|(.*)$/.exec(v); td.className = m ? 'c-' + m[1] : ''; td.textContent = (m ? m[2] : v).replace(/ (?=\S{1,3}$)/, '\u00a0'); }
function grid(t, name, head, rows) {
  var body = h('tbody'), box = h('div', { 'class': 'g-t', tabindex: '0', role: 'group', 'aria-label': name }, h('table', {}, h('thead', {}, h('tr', {}, head.map(function (x) { return h('th', { scope: 'col', text: x }); }))), body));
  rows.forEach(function (r) { body.append(h('tr', {}, r.map(function (v) { var c = h('td'); put(c, v); return c; }))); });
  t.w.body.querySelector('.t').append(box);
  var on = document.activeElement; if (on === document.body || t.w.el.contains(on)) A.focusIn(box);
  return body;
}
async function sure(t) { var w = D.entries[t.id].w; return !w || await t.warn(w); }
function run(icon, lines, v, ms) { return { icon: icon, run: async function (t) { if (!await sure(t)) return t.cancel(); await t.lines(lines, ms || 260); t.verdict(v[0], v[1]); } }; }
function two(t, prompt, rows, ok) { return t.pick({ two: true, prompt: prompt, ok: ok, rows: rows.map(function (r) { return { n: r[0], a: r[1], b: r[2], c: r[3], no: r[4] }; }) }); }

var T = {
  'hw.hwinfo': { icon: 'pulse', w: 760, h: 500, run: async function (t) {
    var c = await t.choice({ prompt: 'What do you want to see?', items: [['s', 'Sensors', 'Live temperatures, fan speed and clocks.'], ['i', 'Summary', 'What is inside this PC.']] }); if (!c) return t.cancel();
    if (c === 'i') { grid(t, 'Hardware summary', ['Part', 'Found'], [['Processor', 'Sample 8-core, 3.4 GHz'], ['Memory', '16 GB, 2 x 8 GB'], ['Graphics', 'Sample graphics, 4 GB'], ['System disk', 'Sample NVMe SSD 512 GB'], ['Firmware', 'UEFI, sample 1.14']]); await t.wait(500); return t.verdict('info', 'Hardware listed. Nothing was changed.'); }
    var S = [['Processor', 71, 25, ' °C', 90], ['Graphics', 52, 6, ' °C', 90], ['System disk', 38, 3, ' °C', 70], ['Processor clock', 3400, -1500, ' MHz'], ['Processor fan', 1480, 60, ' rpm']], hi = S.map(function (s) { return s[1]; });
    var b = grid(t, 'Sensors', ['Sensor', 'Now', 'Highest'], S.map(function (s) { return [s[0], s[1] + s[3], s[1] + s[3]]; }));
    for (var i = 1; i <= 14; i++) { await t.wait(280); S.forEach(function (s, n) { var v = Math.round(s[1] + s[2] * Math.min(1, i / 10) - (i % 3) * Math.abs(s[2]) / 30), hot = s[4] && v > s[4] ? 'r|' : ''; hi[n] = Math.max(hi[n], v); put(b.rows[n].cells[1], hot + v + s[3]); put(b.rows[n].cells[2], (s[4] && hi[n] > s[4] ? 'r|' : '') + hi[n] + s[3]); }); }
    t.verdict('warn', 'The processor passes 90 °C and slows itself down. Clean the fan and check the cooler.');
  } },
  'hw.prime95': run('pulse', ['h|Torture test, 8 workers', '|  1 min   processor 78 °C   no errors', 'y|  3 min   processor 91 °C   no errors', 'r|  4 min   processor 97 °C   worker 5: rounding error', '|Workers stopped.'], ['bad', 'Worker 5 failed as the processor got hot. Fix the cooling, then test again.'], 520),
  'disk.wiztree': { icon: 'drive', w: 760, h: 480, run: async function (t) {
    await t.lines(['|Reading the file table of C: ...'], 500); t.clear();
    grid(t, 'Largest folders on C:', ['Folder', 'Share', 'Size'], [['Users', '▇▇▇▇▇▇▇▇ 75 %', '357 GB'], ['   Videos (old camera backup)', 'y|▇▇▇▇▇▇ 60 %', 'y|284 GB'], ['   Downloads', '▇ 9 %', '44 GB'], ['Windows', '▇ 8 %', '38 GB'], ['Program files', '▇ 7 %', '31 GB']]); await t.wait(500);
    t.verdict('info', 'C: is nearly full. One old video folder takes 284 GB. Move it to another drive, then look again.');
  } },
  'tools.procexp': { icon: 'gear', w: 760, h: 520, run: async function (t) {
    if (!await sure(t)) return t.cancel();
    var p = await two(t, 'Running now, busiest first. Pick one.', [['1', 'sample-updater.exe', '61 % CPU', 'Unsigned. Started from a temporary folder.'], ['2', 'browser.exe', '7 % CPU', 'Signed. 14 tabs.'], ['3', 'explorer.exe', '1 % CPU', 'Signed. The desktop.'], ['4', 'System', '1 % CPU', '', 'Windows needs it to keep running']], 'Look closer'); if (!p) return t.cancel();
    var c = await t.choice({ prompt: p.a + ': ' + p.c, items: [['k', 'End this process', 'Unsaved work in it is lost.'], ['l', 'Leave it running', 'Change nothing.']] }); if (c !== 'k') return t.cancel('Left running. Nothing was changed.');
    t.log(p.a + ' ended', 'g'); p.n === '1' ? t.verdict('warn', 'CPU use fell from 71 % to 10 %. It may start again: check Autoruns next.') : t.verdict('ok', p.a + ' was ended.');
  } },
  'sec.autoruns': { icon: 'play', w: 760, h: 520, run: async function (t) {
    if (!await sure(t)) return t.cancel();
    var s = t.state, rows = [['1', 'Sample Updater', s.off ? 'Off' : 'On', 'Not signed. Points to a temporary folder.'], ['2', 'Sample Audio Manager', 'On', 'Signed by its maker.'], ['3', 'Cloud backup', 'On', 'Signed by its maker.']];
    var p = await two(t, 'These start with Windows. Pick one to look at.', rows, 'Look closer'); if (!p) return t.cancel();
    if (p.n !== '1' || s.off) return t.verdict('info', p.a + (s.off && p.n === '1' ? ' is already turned off.' : ' looks normal. Nothing was changed.'));
    var c = await t.choice({ prompt: p.a + '. ' + p.c, items: [['o', 'Turn it off', 'The entry stays in the list, so it can be turned on again.'], ['l', 'Leave it', 'Change nothing.']] }); if (c !== 'o') return t.cancel();
    s.off = true; t.log('Sample Updater: off', 'g'); t.verdict('ok', 'It no longer starts with Windows. Restart and see if the problem stays away.');
  } },
  'tools.procmon': { icon: 'clip', w: 780, h: 480, run: async function (t) {
    var f = await t.form({ ok: 'Start capture', fields: [['p', 'Show only', [['a', 'sample-app.exe'], ['b', 'Everything']]]] }); if (!f) return t.cancel();
    var x = 'sample-app.exe', b = grid(t, 'Captured events', ['Process', 'Action', 'Target', 'Result'], (f.p === 'b' ? [['explorer.exe', 'Read', 'desktop.ini', 'Success']] : []).concat([[x, 'Open', 'settings.ini', 'Success'], [x, 'Read', 'settings.ini', 'Success'], [x, 'Write', 'output folder', 'r|Access denied'], [x, 'Write', 'output folder', 'r|Access denied'], [x, 'Exit', '', 'd|Closed itself']]));
    for (var i = 0; i < b.rows.length; i++) b.rows[i].hidden = true;
    for (i = 0; i < b.rows.length; i++) { await t.wait(330); b.rows[i].hidden = false; }
    t.verdict('warn', 'The program closes because it may not write to its output folder. Fix that folder’s permissions.');
  } },
  'disk.bleachbit': { icon: 'drive', run: async function (t) {
    if (!await sure(t)) return t.cancel();
    await t.lines(['w|PREVIEW (nothing deleted yet)', '|  Temporary files      6.2 GB', '|  Browser cache        3.1 GB', '|  Old update files     4.4 GB', '|'], 300);
    if (await t.ask({ title: 'Delete these files?', danger: true, text: '13.7 GB of caches and temporary files. This cannot be undone.', buttons: [['yes', 'Delete', 'red'], ['no', 'Cancel']], def: 'no', esc: 'no' }) !== 'yes') return t.cancel('Preview only. Nothing was deleted.');
    await t.lines(['|Deleting...', 'g|Done'], 600); t.verdict('ok', '13.7 GB freed.');
  } },
  'net.anydesk': { icon: 'full', run: async function (t) {
    if (await t.ask({ title: 'Incoming session', text: 'Sample Technician wants to view and control this PC. The person at this PC decides.', buttons: [['yes', 'Accept', 'pri'], ['no', 'Decline']], def: 'no', esc: 'no' }) !== 'yes') return t.cancel('Declined. Nobody connected.');
    await t.lines(['g|Connected to Sample Technician', '|  Screen, mouse and keyboard shared', '|  Session closed by the technician'], 600); t.verdict('ok', 'Session ended. Nobody is connected now.');
  } },
  'disk.veracrypt': { icon: 'lock', run: async function (t) {
    if (!await sure(t)) return t.cancel();
    var k = await t.ask({ title: 'Open sample-vault', text: 'Enter its passphrase. This is a demo, so please don’t type a real one.', input: '', sample: ['Use the sample', 'open sesame'], buttons: [['no', 'Cancel'], ['ok', 'Mount', 'pri']], check: function (v) { return v ? '' : 'Enter a passphrase, or use the sample.'; } }); if (k === null) return t.cancel();
    await t.lines(['|Trying the passphrase...'], 600); if (k !== 'open sesame') return t.verdict('bad', 'Wrong passphrase. Nothing was opened.');
    t.log('sample-vault is open as drive V:', 'g'); t.verdict('ok', 'Mounted. Dismount it before you unplug the drive it is on.');
  } },
  'net.getdrivers': run('down', ['h|Drivers this stick does not carry yet: 3', '|Downloading from Microsoft...', '|  33%  Sample Wi-Fi driver', '|  67%  Sample Ethernet driver', '|100%  Sample USB network driver', 'g|Every file matches its hash and signature'], ['ok', '3 of 3 network drivers added to the stick. 0 skipped.'], 520),
  'hw.sdio': { icon: 'gear', run: async function (t) {
    if (!await sure(t)) return t.cancel();
    var p = await two(t, 'Devices with a driver to offer. Pick one.', [['1', 'Sample Wi-Fi', 'Missing', 'No driver installed.'], ['2', 'Sample graphics', 'Newer found', 'The installed one works.'], ['3', 'Sample Ethernet', 'Up to date', '', 'nothing to install']], 'Install driver'); if (!p) return t.cancel();
    await t.lines(['|Making a restore point...', '|Installing the driver for ' + p.a + '...', 'g|Installed'], 520); t.verdict('ok', p.a + ' has a driver now. Restart if Windows asks.');
  } },
  'sec.velociraptor': run('shield', ['h|Local console opened, this PC only', '|  Programs that start with Windows   41 checked', '|  Scheduled tasks                    88 checked', 'y|  Hit: sample-updater.exe, unsigned, in a temporary folder'], ['warn', 'One hit to look at. The hunt only read from this PC.'], 420),
  'sec.kape': { icon: 'shield', run: async function (t) {
    if (!await sure(t)) return t.cancel();
    var f = await t.form({ ok: 'Collect', fields: [['a', 'Collect', [['q', 'Quick triage set'], ['e', 'Event logs only']]], ['d', 'Save to', [['e', 'ULTUSB toolkit drive'], ['c', 'C: - same drive as the source', true]]]] }); if (!f) return t.cancel();
    var n = f.a === 'q' ? 2.4e9 : .3e9; await t.pass({ title: 'Copying artifacts', secs: 4, total: n, rate: 180 }); t.log(f.a === 'q' ? '1,206 files copied, times kept' : '142 event logs copied, times kept', 'g'); t.verdict('ok', 'Collected on the toolkit drive.');
  } },
  'sec.msert': { icon: 'shield', run: async function (t) {
    if (!await sure(t)) return t.cancel();
    var c = await t.choice({ prompt: 'Pick a scan.', items: [['q', 'Quick scan', 'The places malware usually hides.'], ['f', 'Full scan', 'Every file on this PC.']] }); if (!c) return t.cancel();
    await t.pass({ title: c === 'q' ? 'Quick scan' : 'Full scan', secs: c === 'q' ? 4 : 7, total: c === 'q' ? 21e9 : 430e9, rate: 320, marks: [[.6, 'Found: sample test file', 'y']] });
    t.log('Sample test file removed', 'g'); t.verdict('warn', '1 item found and removed. Scan again after a restart.');
  } },
  'media.rufus': { title: 'Write an ISO to a USB stick', icon: 'usb', w: 600, h: 520, run: function (t) { return A.tools()['media.rufus'].run(t); } },
  'win.printerfix': run('clip', ['y|Printing is stopped: 3 jobs are stuck', '|Clearing the queue...', '|Starting printing again...', 'g|The queue is empty'], ['ok', 'Printing works again. Print the 3 documents once more.'], 480),
  'phone.wontstart': run('pulse', ['g|A sample phone is on the USB port', '|  State      stuck on its logo', '|  Step 1     force a restart with the buttons', '|  Step 2     open its repair mode, then the maker’s repair tool', 'r|  Last step  a factory reset. ERASES THE PHONE'], ['info', 'Start with step 1. The red step comes last, because it erases the phone.'], 420),
  'drivers.helper': run('gear', ['h|Looking at every device in this PC...', 'y|  Sample Wi-Fi      no driver', 'y|  BIOS              a newer file is on the maker’s website', '|Getting both files from the maker...', 'g|Both files checked and kept'], ['warn', '1 driver is missing and ready to install. No BIOS update was started.'], 450),
  'tools.cleanup': run('gear', ['|Removing Sample Toolbar with its own uninstaller...', 'y|  Left behind: 1 folder and 6 registry entries', '|  Leftovers moved away, they can be put back', 'g|  Temporary files cleared: 6.2 GB'], ['ok', 'Sample Toolbar is gone and 6.2 GB is free again.'], 480),
  'net.sendfiles': run('up', ['h|Sharing is on. The code is on the screen.', '|  Sample phone asks to join', 'g|  Allowed', '|  Receiving: 24 pictures, 96 MB', 'g|  Done'], ['ok', '24 pictures arrived from the phone. Sharing is off and the code no longer works.'], 480),
  'office.scanpdf': run('clip', ['g|Sample scanner ready', '|  Page 1 scanned', '|  Page 2 scanned', '|  Page 3 scanned'], ['ok', '3 pages saved as one PDF.'], 520),
  'office.mailopen': run('book', ['h|Opening old-mail (sample).pst for reading only...', '|  Inbox        3,412 messages', '|  Sent         1,077 messages', '|  Contacts       214', '|Saving the ticked folders...'], ['ok', '4,489 messages saved. The old file was not changed.'], 450),
  'net.console': run('term', ['|Trying the usual speeds on the console cable...', 'g|  9600 gives readable text', '|', 'w|  sample-switch>', '|  Model    Sample 24-port switch', '|  Uptime   41 days'], ['ok', 'Connected to the switch. Nothing on it was changed.'], 430),
  'diag.recorder': run('clip', ['h|Recording what programs do...', '|  Files      318 steps', '|  Registry    46 steps', '|  Network      3 steps', '|', 'y|  sample-app.exe added itself to the programs that start with Windows'], ['warn', '1 change stands out: a new startup entry. Nothing was changed by the recorder.'], 430),
    'sec.stig': run('shield', ['h|STIG compliance scan (sample report)', '|  Checks run        241', 'g|  Pass             198', 'y|  Needs review      31', 'r|  Open             12', '|Examples of open items:', 'y|  Screen lock timeout longer than the baseline', 'y|  Audit logging not fully enabled', 'y|  Guest account not disabled', '|A full list is saved as a sample report.'], ['warn', 'Sample results only, not a real scan of this PC. 12 open, 31 to review.'], 360),
  'diag.checkin': run('pulse', ['h|Check-in test (sample device)', '|  Name       SAMPLE-PC-01', '|  Model      Sample business laptop', '|  Windows    Sample build 26100', '|  Storage    512 GB SSD, 38% used', '|  Network    Wi-Fi, connected', '|Sending check-in to the sample dashboard...', 'g|  Check-in received'], ['ok', 'This PC checked in. Sample data only; nothing left this demo.'], 320),
  /* tools that work on both sides but find something else in a running Windows */
  'account.bitlocker': run('lock', ['w|BITLOCKER STATUS', '|', 'g|  C:  Protection On / Unlocked / Used Space Only Encrypted', 'd|       protectors: TPM, Numerical Password', '|  D:  Protection Off / Unlocked / Fully Decrypted'], ['ok', 'C: is encrypted, and unlocked while Windows runs. Started from the stick, this PC would ask for the recovery key.']),
  'boot.repair': run('again', ['h|Looking for a Windows to repair...', 'y|  C:  this running Windows, not offered'], ['info', 'This tool repairs a Windows that is not running. Start the PC from the stick to use it here.'], 450),
  'boot.advisor': run('again', ['h|Checking this running Windows...', 'g|  EFI partition        found', 'g|  Boot files           present', 'g|  Boot manager         newer than this PC’s minimum'], ['ok', 'Nothing here would stop this PC from starting.'], 330),
  'sb.repair': run('shield', ['w|STAGE 1: DIAGNOSE (changes nothing)', '|  Secure Boot                 Enabled', 'g|  Windows UEFI CA 2023        present', 'g|  Boot manager on the disk    above the floor'], ['ok', 'Nothing to repair, so it stops here. Nothing was changed.'], 330),
  'net.diagnostics': run('pulse', ['g|  Adapter    Sample Ethernet, link up, 1 Gbps', 'g|  Address    assigned by DHCP', 'g|  Gateway    answers in 1 ms', 'g|  Internet   reachable', 'g|  DNS        names resolve'], ['ok', 'The network works from this PC.'], 330),
  'net.adapter': run('pulse', ['h|Looking for network adapters...', '|  Sample Ethernet   driver loaded, link up', 'y|  Sample Wi-Fi      no driver installed'], ['warn', 'Wired works. Wi-Fi needs a driver: try Snappy Driver Installer.'], 350),
  'usb.support': run('clip', ['h|Collecting a read-only snapshot. No repairs, no user files.', 'g|  System, firmware, Windows     Succeeded', 'g|  Disks and BitLocker status    Succeeded', 'g|  Network                       Succeeded', 'g|  Secure Boot and TPM           Succeeded', 'g|  Recent logs                   Succeeded'], ['ok', 'All checks collected and saved on the stick, under Logs.'], 330),
  'sec.cyber': run('down', ['|Raw capture and restore need the disk to be at rest.'], ['info', 'Not while Windows runs. Start from the stick: choose “From the stick” at the top to try it.'])
};

function drive() {
  var w = A.win({ id: 'drive', title: 'ULTUSB (E:)', icon: 'usb', w: 560, h: 330 }); if (w.body.firstChild) { w.focus(); return w; }
  w.body.append(h('div', { 'class': 'c' }, h('p', { text: 'The stick is plugged into this running PC. Open the tools from here.' }),
    h('button', { 'class': 'go', onclick: function () { A.launcher(F[4]); } }, h('b', { text: 'ULTUSB Technician Tools' }), 'Opens the same menu, with the full-Windows tools ready.'),
    h('button', { onclick: function () { A.tool('usb.logs'); } }, h('b', { text: 'Logs' }), 'Reports the tools have saved on the stick.')));
  A.focusIn(w.body.querySelector('button')); return w;
}
function see(w, q, ms, ok) { return A.until(function () { return w.body.querySelector(q); }, ms || 6000, ok); }
async function yes(w, ok) { await see(w, '.m', 3000, ok); A.hl(w.body.querySelector('.m')); await A.wait(1500, ok); w.body.querySelector('.m .red').click(); }

return {
  tools: T, drive: drive,
  wall: '<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="rdw" x2="0" y2="1"><stop stop-color="#233a5e"/><stop offset=".6" stop-color="#7a6a8e"/><stop offset="1" stop-color="#d99a7c"/></linearGradient></defs><path fill="url(#rdw)" d="M0 0h160v90H0z"/><circle cx="118" cy="43" r="9" fill="#f6d9b0"/><path fill="#4d5b80" d="M0 62Q30 40 62 56T122 50T160 54V90H0z"/><path fill="#33486a" d="M0 72Q40 54 84 68T160 62V90H0z"/><path fill="#1d3049" d="M0 82Q50 66 100 78T160 74V90H0z"/></svg><p><b>Sample PC</b>Windows is running. The stick is plugged in.</p>',
  icons: [['ULTUSB (E:)', 'usb', drive], ['Technician Tools', null, function () { A.launcher(); }], ['Temperatures', 'pulse', 'hw.hwinfo'], ['Startup programs', 'play', 'sec.autoruns'], ['Running programs', 'gear', 'tools.procexp'], ['Disk space', 'drive', 'disk.wiztree'], ['Malware scan', 'shield', 'sec.msert'], ['Write ISO to USB', 'down', 'media.rufus']],
  steps: [
    [7, 'Windows still runs', 'Then you don’t have to restart. Plug the stick in and open Technician Tools from its drive.', async function () { A.shut(); var w = drive(); w.front(); A.hl(w.body.querySelector('.go')); }],
    [8, 'Same menu, other tools', 'The tools that need full Windows are ready now. The few that need the stick’s own start-up say so.', async function (ok) { A.shut(); var l = A.launcher(F[6]); l.select('hw.hwinfo'); A.hl(l.w.el.querySelector('.l-li')); await A.wait(3500, ok); l.go(F[1]); l.select('deploy.win11'); }],
    [10, 'Is it too hot?', 'Live sensors show a processor that overheats and slows down. You can only see that while the PC works.', async function (ok) { A.shut(); var w = A.tool('hw.hwinfo'); A.hl(w.body); await see(w, '[data-k=s]', 3000, ok); await A.wait(900, ok); w.body.querySelector('[data-k=s]').click(); await see(w, '.t-v', 9000, ok); A.hl(w.body.querySelector('.t-v')); }],
    [10, 'What starts with Windows?', 'An unsigned updater in a temporary folder. Turn it off here, and turn it back on if you were wrong.', async function (ok) { A.shut(); var w = A.tool('sec.autoruns'); await yes(w, ok); await see(w, '[data-n="1"]', 3000, ok); A.hl(w.body.querySelector('[data-n="1"]')); await A.wait(1300, ok); w.body.querySelector('[data-n="1"]').click(); w.body.querySelector('.f .pri').click(); await see(w, '[data-k]', 3000, ok); A.hl(w.body); await A.wait(900, ok); w.body.querySelector('[data-k]').click(); await see(w, '.t-v', 3000, ok); }],
    [8, 'What fills the disk?', 'The biggest folders come first. One old backup takes most of the space.', async function (ok) { A.shut(); var w = A.tool('disk.wiztree'); A.hl(w.body); await see(w, '.t-v', 5000, ok); A.hl(w.body.querySelector('.t-v')); }],
    [7, 'When Windows won’t start', 'Start the PC from the same stick instead. Switch sides up here at any time.', async function () { A.shut(); A.launcher(F[2]); A.hl(A.root().querySelector('.rd-side')); }],
    [0, 'Your turn', 'Open anything. It is all simulated, so you cannot break it. Want it on your bench?', async function () { A.shut(); A.launcher(F[6]); A.hl(null); }]
  ]
};
};
