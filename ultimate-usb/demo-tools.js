/* Simulated runs for the Ultimate USB web demo. Sample data only.
   Keys match the toolkit's own tool ids; a tool without a run here falls back to its help text. */
window.UltusbTools = (function () {
'use strict';
var LINE = '='.repeat(62);
function hex(n) { var s = '', x = 7; for (var i = 0; i < n; i++) { x = (x * 31 + 17) % 251; s += (x % 16).toString(16); } return s; }
function now() { var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
/* a short scripted run: lines, then a verdict */
function script(icon, lines, v, o) {
  o = o || {};
  return { icon: icon, w: o.w, h: o.h, title: o.title, run: async function (t) {
    var e = t.D.entries[t.id]; if (e && e.w && !o.nowarn && !(await t.warn(e.w))) return t.cancel();
    await t.lines(lines, o.ms); if (v) t.verdict(v[0], v[1]);
  } };
}

var H = { 0: [38, 6, 4120, 0, 'Healthy'], 1: [34, 2, 610, 0, 'Healthy'], 2: [47, 0, 31870, 46, 'Warning'], 4: null };
var health = { title: 'Drive health (SMART)', icon: 'pulse', w: 800, h: 580, run: async function (t) {
  t.log('DRIVE HEALTH REPORT   ' + now(), 'w'); t.log('');
  for (var i = 0; i < t.state.disks.length; i++) {
    var d = t.state.disks[i], r = d.role === 'toolkit' ? H[1] : H[d.n];
    t.log(LINE, 'd'); t.log('DISK ' + d.n + ': ' + d.m, 'h'); await t.wait(260);
    var v = r && r[3] ? 'REPLACE' : 'Healthy';
    t.log('  Verdict      : ' + v, v === 'Healthy' ? 'g' : 'r');
    t.log('  Size / bus   : ' + t.gb(d.size) + ' GB   ' + d.bus); t.log('  Serial       : ' + d.ser);
    if (!r) t.log('  (No reliability counters available for this device - many USB bridges hide SMART.)', 'd');
    else {
      t.log('  Temperature  : ' + r[0] + ' C'); t.log('  Wear (SSD)   : ' + r[1] + ' %'); t.log('  Power-on hrs : ' + r[2]);
      t.log('  Read errors  : ' + (r[3] ? '212 total / 46 uncorrected' : '0 total / 0 uncorrected'), r[3] ? 'r' : '');
    }
    t.log(''); await t.wait(330);
  }
  t.log('Guide: ' + t.S.healthReplace, 'y'); t.log('       ' + t.S.healthWatch); t.log('       ' + t.S.healthOk);
  t.verdict('bad', 'Disk 2 says REPLACE: 46 uncorrectable read errors. Copy its files off before anything else. The other disks look healthy.');
} };

var deep = { icon: 'pulse', run: async function (t) {
  var d = await t.pick({ prompt: 'Pick ONE disk to check in depth.', rows: t.disks(function (x) { return x.role === 'stick' ? 'this USB device does not report SMART' : ''; }) });
  if (!d) return t.cancel();
  var bad = d.role === 'failing', c = await t.choice({ prompt: 'Disk ' + d.n + ': ' + d.m, items: [['h', 'Health verdict', 'The drive’s own pass or fail answer.'], ['s', 'Short self-test', 'The drive runs its own test. Data is not changed.']] });
  if (!c) return t.cancel();
  await t.lines(['h|smartctl  Disk ' + d.n + '  ' + d.m, '|Serial: ' + d.ser, '|'], 150);
  if (c === 's') {
    await t.pass({ title: 'Short self-test on disk ' + d.n, secs: 5, total: d.size * .004, rate: 40, stopAt: bad ? .6 : 1 });
    if (bad) { t.log('Self-test: completed, read failure at 60%', 'r'); t.log('Reallocated sectors: 118   Pending sectors: 46', 'r'); return t.verdict('bad', 'The self-test stopped on a read failure. Replace this drive.'); }
    t.log('Self-test: completed without error', 'g'); return t.verdict('ok', 'Passed. No read failures found.');
  }
  await t.lines(bad ? ['r|Overall health: FAILED', 'r|Reallocated sectors   118', 'r|Pending sectors        46', '|Power-on hours      31870'] : ['g|Overall health: PASSED', '|Percentage used     ' + (d.n ? 2 : 6) + ' %', '|Media errors         0', '|Unsafe shutdowns     3'], 200);
  t.verdict(bad ? 'bad' : 'ok', bad ? 'The drive reports itself as failing. Rescue the data first.' : 'The drive reports itself as healthy.');
} };

function guardStop(t, flag) { // closing the window during a write asks first, like the toolkit
  t.w.guard = async function () {
    if (t.w.body.querySelector('.w-m')) return false;
    var r = await t.ask({ title: 'Stop?', text: t.S.stopAsk, danger: true, buttons: [['no', 'No, keep going'], ['yes', 'Yes, stop', 'red']], def: 'no', esc: 'no' });
    if (r === 'yes') flag.stop = true; return false;
  };
}
function whyNot(img) {
  return function (d) {
    if (d.role === 'toolkit') return 'WINPE_BOOT_MEDIA, HOLDS_THE_IMAGE (this is the toolkit stick itself)';
    var r = []; if (d.role === 'system') r.push('IS_CAPTURE_SOURCE_SERIAL (this is the disk the image came from)');
    if (d.bus === 'USB') r.push('REMOVABLE_BUS_USB_SD_MMC (a USB stick)');
    if (d.size < img.size) r.push('TARGET_TOO_SMALL (short by ' + (img.size - d.size).toLocaleString('en-US') + ' bytes)');
    return r.join(', ');
  };
}
var restore = { title: 'Restore an image to a spare disk', icon: 'up', w: 820, h: 540, run: async function (t) {
  var p = await t.pick({ two: true, prompt: t.S.pickImage, hint: 'Newest first.', ok: 'Use this image', rows: t.state.images.map(function (m, i) { return { n: 'i' + i, a: m.n, b: m.when, c: 'needs a drive of at least ' + t.gb(m.size) + ' GB', m: m }; }) });
  if (!p) return t.cancel('Cancelled. Nothing written.');
  var im = p.m, d = await t.pick({ prompt: t.S.pickSpare + '. The image needs at least ' + t.gb(im.size) + ' GB.', hint: t.S.rowHint, ok: 'Select this disk', rows: t.disks(whyNot(im)) });
  if (!d) return t.cancel('Cancelled. Nothing written.');
  var a = await t.ask({ title: 'Confirm restore', danger: true, hold: 'yes', red: t.S.overwrite, text: 'This mode keeps the other disks switched off, so it can not show what is on this one. It may hold Windows or files.\n\nImage:   ' + im.n + '\nTarget disk ' + d.n + ':  ' + d.m + '\nSerial:  ' + d.ser + '\nSize:    ' + t.gb(d.size) + ' GB\n\nWrite it?', buttons: [['yes', 'Hold: Yes', 'red'], ['no', 'No']], def: 'no', esc: 'no' });
  if (a !== 'yes') return t.cancel(t.S.restoreNo);
  var f = {}, st = function () { return f.stop; }, bad = d.role === 'failing', ok; guardStop(t, f);
  t.log(t.S.restoreTitle, 'y');
  ok = await t.pass({ title: t.S.pass1, secs: 3, total: im.size, rate: 510, stopped: st }); if (!ok) return t.verdict('warn', 'Stopped before writing. Nothing was written.');
  t.log('Image checked: SHA-256 matches its record', 'g');
  ok = await t.pass({ title: t.S.pass2, secs: 5.5, total: im.size, rate: bad ? 118 : 462, dip: bad ? .55 : 0, stopped: st, marks: bad ? [[.62, 'Slow writes near 317 GB, retrying...', 'y']] : [] }); if (!ok) return t.verdict('bad', t.S.restoreStop);
  t.put(d, { win: 'users: Sample User', name: 'G: OS', used: '212 GB' }); t.log('Write finished. Reading the disk back...', '');
  ok = await t.pass({ title: t.S.pass3, secs: 3.5, total: im.size, rate: bad ? 96 : 498, stopAt: bad ? .62 : 1, stopped: st }); if (!ok) return t.verdict('bad', 'Stopped during the read-back: the copy on the spare is NOT verified. Do not use it.');
  if (bad) { t.log('Mismatch: 46 blocks could not be read back', 'r'); return t.verdict('bad', t.S.verifyBad + ' Disk 2 is the one drive health marked REPLACE.'); }
  t.log('Read-back SHA-256 matches the image', 'g'); t.verdict('ok', t.S.restoreDone);
} };

var capture = { title: 'Capture an image of a disk', icon: 'down', w: 820, h: 540, run: async function (t) {
  var d = await t.pick({ prompt: 'Pick the disk to capture. It is only read, never changed.', hint: 'The image is saved on the toolkit drive.', ok: 'Capture this disk', rows: t.disks(function (x) { return x.role === 'toolkit' ? 'the image is saved on this drive' : x.size > 1.1e12 ? 'not enough free space on the toolkit drive' : ''; }) });
  if (!d) return t.cancel();
  var a = await t.ask({ title: 'Start the capture?', text: 'From:  Disk ' + d.n + ', ' + d.m + '\nSerial: ' + d.ser + '\nTo:    toolkit drive, about ' + t.gb(d.size) + ' GB\n\nThe source disk is only read.', buttons: [['yes', 'Start capture', 'pri'], ['no', 'Cancel']], def: 'yes', esc: 'no' });
  if (a !== 'yes') return t.cancel();
  t.log('Source disk is held read-only', 'g');
  await t.pass({ title: 'Pass 1 of 2: reading the disk', secs: 5.5, total: d.size, rate: 486, marks: [[.03, 'EFI system partition read', 'd'], [.2, 'Windows partition: reading...', 'd'], [.97, 'Recovery partition read', 'd']] });
  await t.pass({ title: 'Pass 2 of 2: checking the saved image', secs: 3, total: d.size, rate: 520 });
  var n = 'SAMPLE-DISK' + d.n + '-' + now().slice(0, 10).replace(/-/g, '');
  if (!t.state.images.some(function (i) { return i.n === n; })) t.state.images.unshift({ n: n, size: d.size, when: 'Just now' });
  t.log('SHA-256  ' + hex(64), 'd'); t.log('Saved as ' + n, 'g');
  t.verdict('ok', 'Captured and checked. The new image is now in the restore list.');
} };

var format = { icon: 'drive', run: async function (t) {
  var d = await t.pick({ prompt: t.S.formatPick, rows: t.targets() }); if (!d) return t.cancel('Cancelled. Nothing was erased.');
  var k = await t.choice({ prompt: 'Pick what the disk should become.', items: [['un', 'Unallocated (clean)', 'Delete every partition and leave the disk empty. Best before a Windows setup.'], ['NTFS', 'NTFS', 'Standard Windows file system. Use for a Windows data or backup drive.'], ['exFAT', 'exFAT', 'Cross-platform (Windows / Mac / Linux). Good for a portable data drive.']] }); if (!k) return t.cancel('Cancelled. Nothing was erased.');
  var to = k === 'un' ? 'wiped to UNALLOCATED - all partitions deleted, no file system.' : 'one ' + k + ' volume labelled "DATA" (GPT).';
  var a = await t.erase(d, t.S.formatAsk, 'Disk ' + d.n + ':  ' + d.m + '\nSize: ' + t.gb(d.size) + ' GB     Bus: ' + d.bus + '     Serial: ' + d.ser + '\n\nIt will become ' + to + '\n' + t.S.formatEnd, t.S.formatGo);
  if (!a) return t.cancel('Cancelled. Nothing was erased.');
  await t.lines(['|Checking the disk is still the same one...', 'g|Same disk. Serial ' + d.ser, 'y|Erasing Disk ' + d.n + ' (' + d.m + ')...', '|Partitions deleted'], 420);
  if (k !== 'un') await t.lines(['|New GPT layout written', '|Formatting ' + k + '...'], 420);
  t.put(d, null); t.state.disks[d.n].style = k === 'un' ? 'RAW' : 'GPT'; t.verdict('ok', k === 'un' ? 'Done. Disk ' + d.n + ' is now UNALLOCATED (no partitions).' : 'Done. Disk ' + d.n + ' is now a single ' + k + ' volume "DATA".');
} };

var clone = { icon: 'down', run: async function (t) {
  var s = await t.pick({ prompt: t.S.cloneSrc, rows: t.disks() }); if (!s) return t.cancel('Cancelled. Nothing was written.');
  var d = await t.pick({ prompt: t.S.cloneTgt + ' Must be at least ' + t.gb(s.size) + ' GB. Red disks hold Windows or files.', rows: t.targets(function (x) { return x.n === s.n ? 'This is the source you picked' : x.size < s.size ? 'Smaller than the source' : ''; }) }); if (!d) return t.cancel('Cancelled. Nothing was written.');
  var a = await t.erase(d, t.S.cloneAsk, 'FROM  Disk ' + s.n + ': ' + s.m + ', serial ' + s.ser + '\nTO    Disk ' + d.n + ': ' + d.m + ', serial ' + d.ser + '\n\n' + t.S.cloneEnd, t.S.cloneGo); if (!a) return t.cancel('Cancelled. Nothing was written.');
  var f = {}; guardStop(t, f); await t.lines(['y|Preparing target Disk ' + d.n + '...', 'h|Cloning Disk ' + s.n + ' -> Disk ' + d.n + ' (raw)'], 350);
  if (!await t.pass({ title: 'Cloning disk (raw block copy)', secs: 8, total: s.size, rate: 431, stopped: function () { return f.stop; } })) return t.verdict('bad', 'Stopped. The target is incomplete. Do not use it.');
  t.put(d, s.role === 'toolkit' ? { name: 'ULTUSB copy', used: '120 GB' } : s.on); t.verdict('ok', 'Clone complete: ' + t.gb(s.size) + ' GB copied from Disk ' + s.n + ' to Disk ' + d.n + '. Boot-test the copy before relying on it.');
} };

var iso = { title: 'Write an ISO to a USB stick', icon: 'usb', w: 600, h: 520, run: async function (t) {
  var ISO = { a: ['Windows 11 setup (sample).iso', 6.1e9], b: ['Linux live (sample).iso', 2.9e9] };
  var r = await t.form({ ok: 'Start', fields: [['dev', 'Device', [['4', 'Sample USB stick 32 GB (Disk 4)'], ['3', 'ULTUSB toolkit drive (Disk 3) - not allowed', true]]], ['iso', 'Boot selection', [['a', ISO.a[0]], ['b', ISO.b[0]]]], ['sys', 'Target system', [['u', 'UEFI'], ['b', 'BIOS or UEFI']]]] });
  if (!r) return t.cancel();
  if (!await t.warn('ALL DATA ON THE USB STICK WILL BE DESTROYED.\n\nDisk 4: Sample USB stick 32 GB, serial DEMO-USB-05\n\nTo continue, choose OK.', 'OK')) return t.cancel();
  var x = ISO[r.iso];
  await t.lines(['|Creating the partition...', '|Formatting...'], 450);
  await t.pass({ title: 'Copying ' + x[0], secs: 6, total: x[1], rate: 84, marks: [[.1, 'Boot files copied', 'd'], [.5, 'Main image: halfway', 'd'], [.95, 'Finishing up', 'd']] });
  await t.pass({ title: 'Checking the stick', secs: 2.5, total: x[1], rate: 142 });
  t.verdict('ok', 'READY. The stick matches the ISO. Take it out and boot from it.');
} };

var bitlocker = { icon: 'lock', w: 800, h: 560, run: async function (t) {
  var L = t.state.locked;
  await t.lines(['w|BITLOCKER STATUS   ' + now(), '|', (L ? 'y' : 'g') + '|  C:  Protection On / ' + (L ? 'Locked' : 'Unlocked') + ' / Used Space Only Encrypted', 'd|       protectors: TPM, Numerical Password', '|  D:  Protection Off / Unlocked / Fully Decrypted', '|'], 260);
  if (!L) return t.verdict('ok', 'C: is unlocked for this session. It locks again when the PC restarts.');
  await t.wait(700);
  var c = await t.choice({ prompt: 'C: is locked. What do you want to do?', items: [['u', 'Unlock a LOCKED volume (C:)', 'Open it with its 48-digit recovery key so the offline tools can use it.'], ['d', 'Just view the status (done)', 'Close - make no changes.']] });
  if (c !== 'u') return t.verdict('info', 'C: is locked. No changes made.');
  var ok8 = Array(8).fill('111111').join('-');
  var k = await t.ask({ title: 'Unlock BitLocker', text: 'Enter the 48-digit recovery key for C: (8 groups of 6 digits). This is a demo, so please don’t type a real one.', input: '', sample: ['Use the sample', ok8], buttons: [['no', 'Cancel'], ['ok', 'Unlock', 'pri']], check: function (v) { return /^\d{6}(-\d{6}){7}$/.test(v) ? '' : 'That is not a valid 48-digit recovery key (8 groups of 6 digits).'; } });
  if (k === null) return t.verdict('info', 'C: is locked. No changes made.');
  t.log('Unlocking C: ...'); await t.wait(700);
  if (k !== ok8) { t.log('The password failed to unlock volume C:.', 'r'); return t.verdict('bad', 'Unlock failed. Check the key matches this volume’s Key ID.'); }
  t.state.locked = false; t.log('The volume was successfully unlocked.', 'g'); t.verdict('ok', 'C: is now UNLOCKED. The offline tools can use it. It locks again on restart.');
} };

var fw = script('shield', ['w|SYSTEM', '|  Manufacturer : Sample', '|  Model        : Example Workstation', '|  Serial       : DEMO-PC-01', '|', 'w|FIRMWARE / BIOS', '|  BIOS version : sample 1.14', '|  Boot mode    : UEFI', '|', 'w|SECURE BOOT', 'g|  Secure Boot  : Enabled', '|  CA 2023 db   : Windows UEFI CA 2023 name detected in db (diagnostic only)', '|', 'w|TPM', '|  Present      : True', '|  Spec version : 2.0'], ['ok', 'UEFI, Secure Boot on, TPM 2.0 present. Nothing was changed.'], { ms: 90 });
var trust = script('shield', ['w|SECURE BOOT TRUST (names and counts only)', '|', 'h|db    trusted signers', '|  * Microsoft Windows Production PCA 2011', '|  * Microsoft Corporation UEFI CA 2011', '|  * Windows UEFI CA 2023', 'h|KEK   who may update the list', '|  * Microsoft Corporation KEK CA 2011', 'h|dbx   blocked', '|  371 image hashes', 'h|PK    platform owner', '|  * Sample PC maker'], ['info', '4 stores read. Open the full report for expiry dates and a verdict.'], { ms: 130 });
var full = { icon: 'shield', w: 840, h: 580, run: async function (t) {
  await t.lines(['w|================ SECURE BOOT DIAGNOSTIC ================', '|  Firmware               UEFI', 'g|  Secure Boot            Enabled', '|', 'h|db (trusted signers)', '|  * Windows UEFI CA 2023                      expires 2035', 'y|  * Microsoft Windows Production PCA 2011     expires within a year', '|  * Microsoft Corporation UEFI CA 2011        expired 2026', 'h|KEK', 'y|  * Microsoft Corporation KEK CA 2011         expired 2026', 'r|  * Microsoft Corporation KEK 2K CA 2023      not present', 'h|dbx', '|  371 revoked image hashes', '|', 'h|VERDICT', 'g|  ' + t.S.sbOk, 'y|  ' + t.S.sbMissing + '.', 'y|  ' + t.S.sbExpiry + '.'], 170);
  t.verdict('warn', 'This PC will start 2023-signed media today, but it cannot take the next certificate updates by itself. Open the Repair Wizard.');
} };
var repair = { title: 'Secure Boot Repair Wizard', icon: 'shield', w: 820, h: 560, run: async function (t) {
  await t.lines(['w|STAGE 1: DIAGNOSE (changes nothing)', '|  Boot mode                   UEFI', '|  Secure Boot                 Enabled', '|  Windows UEFI CA 2023        present', '|  Enforced version (SVN)      3', 'r|  Boot manager on the disk    version 1', '|', 'r|Problem: boot manager is BELOW the floor (current version 1, minimum 3)', '|That is why this PC refuses to start Windows.', '|'], 260);
  if (!await t.holdTo({ title: 'Apply this Secure Boot repair?', red: 'This changes how this computer starts.\nA newer Secure Boot version can’t be taken back.', text: 'Puts Microsoft’s newer boot manager on the disk of the Windows on D:.\nCancel changes nothing.\n\nDetails: the boot manager on the disk is version 1, and this PC asks for 3 or newer. The one it has now is backed up first.', button: 'Hold to apply this repair', what: 'apply it' })) return t.verdict('warn', 'Diagnosed only. Nothing was changed.');
  await t.lines(['w|STAGE 2: REPAIR', '|  Backing up the original boot manager...', 'g|  Backup saved', '|  Writing the Microsoft-signed boot manager...', 'g|  Written, version 9', '|', 'w|STAGE 3: CHECK', 'g|  Signature valid, version 9 is above the floor of 3'], 380);
  t.verdict('ok', 'Repaired. Restart and let Windows start normally.');
} };

var DIAG = ['System-Computer', 'System-BIOS', 'System-OS', 'Disks', 'Network-IPConfig', 'Network-Routes', 'Network-Adapters', 'Input-Devices', 'BitLocker-Status-Only', 'SecureBoot-State', 'SecureBoot-Certificates', 'TPM', 'Recent-Logs'];
var diag = { icon: 'clip', w: 780, h: 540, run: async function (t) {
  t.log('Collecting a read-only snapshot. No repairs, no user files.', 'h');
  for (var i = 0; i < DIAG.length; i++) { await t.wait(210); var m = DIAG[i] === 'Network-Routes'; t.log('  ' + DIAG[i].padEnd(28) + (m ? 'Failed (no network in this session)' : 'Succeeded'), m ? 'y' : 'g'); }
  await t.wait(400); var f = 'Logs\\Support\\' + now().replace(/\D/g, '') + '-demo'; t.log(''); t.log('Support collection: Partial. Files: ' + f, 'y'); t.log('Bundle: ' + f + '.zip');
  t.verdict('warn', '12 of 13 checks collected. A failed check means it was unavailable, not that hardware is missing.');
} };

var ddr = { icon: 'down', run: async function (t) {
  if (!await t.warn(t.D.entries[t.id].w)) return t.cancel();
  var d = await t.pick({ prompt: 'Pick the failing drive. It is only read.', rows: t.disks(function (x) { return x.role === 'toolkit' ? 'this is the toolkit USB' : ''; }) }); if (!d) return t.cancel();
  var bad = d.role === 'failing'; t.log('GNU ddrescue, with a map file so it can resume', 'h');
  await t.pass({ title: 'Copying the easy parts first', secs: 6, total: d.size, rate: 128, dip: bad ? .6 : 0, marks: bad ? [[.31, 'Read error, skipped for now (12 areas)', 'y'], [.62, 'Read error, skipped for now (46 areas)', 'y']] : [] });
  if (bad) { await t.pass({ title: 'Going back for the bad areas', secs: 3, total: 3e9, rate: 4 }); t.log('Recovered on retry: 39 of 46 areas', 'g'); }
  t.verdict(bad ? 'warn' : 'ok', bad ? 'Rescued 99.99%. 7 small areas could not be read and are listed in the map file.' : 'Everything was read without errors.');
} };
var files = { icon: 'down', run: async function (t) {
  if (t.state.locked) { t.log('C: is locked by BitLocker.', 'r'); t.verdict('warn', 'Unlock C: first with the BitLocker tool, then run this again.'); return; }
  var c = await t.choice({ prompt: 'Found Windows on C:. Which profile should be copied off?', items: [['a', 'Sample User', 'Desktop, Documents, Pictures, Downloads. 41.2 GB'], ['b', 'Everyone', 'All profiles. 46.8 GB']] }); if (!c) return t.cancel();
  await t.pass({ title: 'Copying files to the toolkit drive', secs: 6, total: c === 'a' ? 41.2e9 : 46.8e9, rate: 240, marks: [[.1, 'Desktop', 'd'], [.3, 'Documents', 'd'], [.7, 'Pictures', 'd'], [.95, 'Downloads', 'd']] });
  t.verdict('ok', 'Copied. 18,204 files, 0 skipped. The source was only read.');
} };
var boot = { icon: 'again', run: async function (t) {
  if (!await t.warn(t.D.entries[t.id].w)) return t.cancel();
  var c = await t.choice({ prompt: 'Windows found on C:. Pick the repair.', items: [['b', 'Rebuild boot files', 'For a PC that says no boot device or a missing boot entry.'], ['s', 'Repair system files', 'Offline DISM and SFC.'], ['c', 'Check the disk', 'Find and fix file system errors.']] }); if (!c) return t.cancel();
  if (c === 'b') await t.lines(['|EFI system partition: found', '|Rebuilding boot files with bcdboot...', 'g|Boot files successfully created.'], 600);
  else await t.pass({ title: c === 's' ? 'Repairing system files' : 'Checking the file system', secs: 5, total: 30e9, rate: 310, marks: [[.6, c === 's' ? 'Repaired 3 files' : 'Fixed 1 index entry', 'g']] });
  t.log('RESULT: finished', 'g'); t.verdict('ok', 'Next step: restart without the USB and see if Windows starts.');
} };
var win11 = { icon: 'down', run: async function (t) {
  if (!await t.warn(t.D.entries[t.id].w)) return t.cancel();
  var d = await t.pick({ prompt: 'Pick the disk to ERASE and put Windows on. Red disks hold Windows or files.', rows: t.targets(function (x) { return x.bus === 'USB' ? 'Windows is not installed on USB drives here' : ''; }) }); if (!d) return t.cancel();
  var a = await t.erase(d, 'Erase disk ' + d.n + ' and install Windows 11?', 'Disk ' + d.n + ':  ' + d.m + '\nSerial: ' + d.ser + '\nSize: ' + t.gb(d.size) + ' GB', 'Erase and install'); if (!a) return t.cancel();
  await t.lines(['|Checking the image file...', 'g|Image is good', '|Creating EFI, Windows and Recovery partitions...'], 450);
  await t.pass({ title: 'Applying Windows 11 (sample)', secs: 7, total: 17.4e9, rate: 390 }); await t.lines(['|Writing boot files...', 'g|Done'], 450); t.put(d, { win: 'no user folders', name: 'C: Windows', used: '17 GB' }); t.verdict('ok', 'Windows 11 is on disk ' + d.n + '. Restart and finish setup.');
} };
var hash = { icon: 'clip', run: async function (t) {
  var p = await t.pick({ two: true, prompt: 'Pick a file.', rows: [{ n: 'a', a: 'Windows 11 setup (sample).iso', b: '6.1 GB' }, { n: 'b', a: 'driver-pack (sample).zip', b: '412 MB' }] }); if (!p) return t.cancel();
  await t.pass({ title: 'Reading ' + p.a, secs: 3, total: p.n === 'a' ? 6.1e9 : .412e9, rate: 610 }); t.log('SHA-256  ' + hex(64)); t.log('Expected ' + (p.n === 'a' ? hex(64) : hex(60) + '0000'));
  p.n === 'a' ? t.verdict('ok', 'Match. The file is exactly what the publisher listed.') : t.verdict('bad', 'No match. The download is damaged or changed. Do not use it.');
} };
var cyber = { icon: 'shield', w: 640, h: 440, run: async function (t) {
  t.note('On the stick, raw capture starts from its own protected boot entry.');
  var c = await t.choice({ prompt: 'Raw capture and restore', items: [['demo.capture', 'Capture an image', 'Read a whole disk into a checked image file.'], ['demo.restore', 'Restore an image', 'Write an image to a spare disk and read it back.']] }); if (!c) return t.cancel('Closed. Nothing was read or written.');
  t.log('Opening ' + (c === 'demo.capture' ? 'capture' : 'restore') + ' in the demo...'); setTimeout(function () { window.UltusbDemo.tool(c); }, 150);
} };
var logs = { icon: 'book', run: async function (t) { t.log('RECENT LOGS', 'w'); t.log(''); for (var i = 0; i < t.state.logs.length; i++) { t.log('  ' + t.state.logs[i]); await t.wait(60); } t.verdict('info', t.state.logs.length + ' entries from this session.'); } };
var wipe = { icon: 'book', run: async function (t) {
  var n = t.state.logs.length, none = 'There are no log files yet, so there is nothing to delete.', gone = 'All logs are deleted. The empty Logs folder is still there.';
  if (!n) { await t.msg('Toolkit logs', none); t.verdict('info', none); t.state.logs = []; return; }
  if (!await t.holdTo({ title: 'Delete all logs?', red: (n === 1 ? '1 log file' : n + ' log files') + ' will be deleted.\nThis can’t be undone.', text: 'Folder: S:\\Logs\n\nThe logs of recovery, deployment and driver work go too. The empty Logs folder stays.', button: 'Hold to delete all logs', what: 'delete them' })) return t.cancel('Cancelled. Logs kept.');
  await t.msg('Toolkit logs', gone); t.verdict('ok', gone); t.state.logs = [];
} };

/* the stick's own ISO writer: works from the stick and in Windows */
var isoDisk = { title: 'Write ISO to a USB stick or disk', icon: 'usb', w: 640, h: 540, run: async function (t) {
  var ISO = { a: ['Linux live (sample).iso', 2.9e9, 'Write the hybrid ISO directly to the disk, then read it back and check its SHA-256.'], b: ['Windows 11 setup (sample).iso', 6.1e9, 'Create one FAT32 partition on a GPT disk and copy the Windows Setup files for UEFI boot.'] };
  var k = await t.choice({ prompt: 'Choose an ISO from the toolkit.', items: [['a', ISO.a[0], t.gb(ISO.a[1]) + ' GB'], ['b', ISO.b[0], t.gb(ISO.b[1]) + ' GB']] }); if (!k) return t.cancel('Cancelled. Nothing was written.');
  var x = ISO[k], d = await t.pick({ prompt: x[2] + ' Choose the destination disk. Red disks hold Windows or files.', rows: t.targets().map(function (y) { y.inside = y.bus !== 'USB'; return y; }).sort(function (p, q) { return p.inside - q.inside || !!p.no - !!q.no; }) }); if (!d) return t.cancel('Cancelled. Nothing was written.');
  var a = await t.erase(d, 'Write ISO to a USB stick or disk', 'Disk ' + d.n + ':  ' + d.m + '\nSize: ' + t.gb(d.size) + ' GB     Bus: ' + d.bus + '     Serial: ' + d.ser + '\n\nISO: ' + x[0] + '\n' + x[2] + '\n\nEverything on this disk will be erased.', 'Erase and write');
  if (!a) return t.cancel('Cancelled. Nothing was written.');
  await t.lines(['|Checking the disk is still the same one...', 'g|Same disk. Serial ' + d.ser], 400);
  await t.pass({ title: k === 'a' ? 'Writing image' : 'Writing Windows setup', secs: 6, total: x[1], rate: 84 });
  t.put(d, { name: x[0].replace(' (sample).iso', ''), used: t.gb(x[1]) + ' GB' });
  if (k === 'b') return t.verdict('ok', 'Windows Setup files written to Disk ' + d.n + ' (UEFI).');
  await t.pass({ title: 'Reading the disk back', secs: 2.5, total: x[1], rate: 142 }); t.log('SHA-256: ' + hex(64), 'd');
  t.verdict('ok', 'Write and read-back check passed. Disk ' + d.n + ' matches the ISO.');
} };
var online = { title: 'Get online', icon: 'pulse', w: 560, h: 480, run: async function (t) {
  await t.lines(['|Checking the cable and drivers...', 'y|No cable found.', 'g|Sample Wi-Fi adapter: driver loaded from this stick'], 420);
  var n = await t.choice({ prompt: 'Not connected yet. Pick a network.', items: [['s', 'Sample Shop', 'Strong signal. Password.'], ['g', 'Sample Guest', 'Good signal. No password.']] }); if (!n) return t.cancel('Not connected. Nothing was changed.');
  if (n === 's' && await t.ask({ title: 'Password for Sample Shop', text: 'This is a demo, so please don’t type a real one.', input: '', sample: ['Use the sample', 'sample-password'], buttons: [['no', 'Cancel'], ['ok', 'Connect', 'pri']], check: function (v) { return v === 'sample-password' ? '' : 'Wrong password. Use the sample.'; } }) === null) return t.cancel('Not connected. Nothing was changed.');
  await t.lines(['|Connecting to ' + (n === 's' ? 'Sample Shop' : 'Sample Guest') + '...', 'g|Address assigned by DHCP'], 600); t.state.online = true; t.verdict('ok', 'You are online, for this session only. Nothing was written to the PC.');
} };
var update = { title: 'Update this USB', icon: 'usb', run: async function (t) {
  var up = t.state.usbUpdated, c = await t.choice({ prompt: 'What would you like to do?', items: [['p', 'Put an update on', 'An update the builder made for this drive.']].concat(up ? [['u', 'Undo the last update', 'Puts the old files back.']] : []) }); if (!c) return t.cancel('Cancelled. Nothing was changed.');
  if (c === 'u') { await t.lines(['|Putting the old files back...'], 700); t.state.usbUpdated = false; return t.verdict('ok', 'The last update is off. 14 files are back as they were.'); }
  if (await t.ask({ title: 'Update this USB?', text: 'Sample update: 9 to replace, 5 to add.\nClose any tool that is open from this drive first.', buttons: [['yes', 'Update this USB', 'pri'], ['no', 'Cancel']], def: 'no', esc: 'no' }) !== 'yes') return t.cancel('Cancelled. Nothing was changed.');
  await t.lines(['|Checking the drive and copying the new files. Nothing in use changes yet.', '|Switching to the new files...', 'g|14 files checked'], 750); t.state.usbUpdated = true;
  t.verdict('ok', 'Done. Close the toolkit and open it again. “Undo the last update” is in this tool if you need it.');
} };

return {
  'media.write-iso': isoDisk, 'net.online': online, 'usb.update': update,
  'disk.health': health, 'disk.self-test': deep, 'disk.format': format, 'disk.clone': clone, 'demo.capture': capture, 'demo.restore': restore, 'media.rufus': iso, 'account.bitlocker': bitlocker,
  'sb.firmware': fw, 'sb.trust': trust, 'sb.full-report': full, 'sb.repair': repair, 'usb.support': diag, 'disk.ddrescue': ddr, 'disk.rescue-files': files, 'boot.repair': boot, 'deploy.win11': win11,
  'tools.hash': hash, 'sec.cyber': cyber, 'usb.logs': logs, 'usb.delete-logs': wipe,
  'disk.spacefinder': script('drive', ['h|Reading the file table of C: ...', '|', 'w|  Size      Share   Folder', 'y|  284 GB    60 %    Videos (old camera backup)', '|   44 GB     9 %    Downloads', '|   38 GB     8 %    Windows'], ['info', 'One old video folder takes most of the space. Move it to another drive.'], { ms: 260, nowarn: 1 }),
  'disk.check-wipe': script('drive', ['h|Quick check of the sample USB stick. It keeps the files.', '|  The stick says it holds       512 GB', '|  Marking small spots and reading them back...', 'r|  Spots past 32 GB come back empty', 'g|  Everything was put back'], ['warn', 'This drive is fake. It says 512 GB and holds 32 GB. Do not use it.'], { ms: 480, nowarn: 1 }),
  'net.finder': script('pulse', ['h|Looking for devices on this network...', '|  Router           answers in 1 ms', '|  Sample printer   answers', '|  2 PCs            answer', 'y|  Sample camera    has a web page and a video stream'], ['info', '5 devices found, 1 of them a camera. Nothing was changed.'], { ms: 380 }),
  'diag.startup': script('play', ['h|Reading what starts by itself...', 'g|  Sample Audio Manager    signed', 'g|  Cloud backup            signed', 'y|  Sample Updater          not signed, in a temporary folder'], ['warn', 'Look at Sample Updater first. Nothing was changed.'], { ms: 380, nowarn: 1 }),
  'security.evidence': script('clip', ['h|Copying what an investigation needs...', '|  Event logs           142 files', '|  Registry              12 files', '|  Startup and tasks     88 entries', 'g|  Checksum kept for every file', '|', 'y|  Look first: a new service at 22:41, then a cleared event log'], ['warn', 'Package saved and checked. 2 signs are marked to look at first.'], { ms: 380 }),
  'mac.drivereader': script('drive', ['h|Looking for Mac drives...', '|  Sample Mac drive     found, opened for reading only', '|  Copying the picked folder: 1,204 files', 'g|  Copy finished'], ['ok', '1,204 files copied off the Mac drive. The drive was not changed.'], { ms: 480 }),
  'boot.iso-once': { icon: 'play', run: async function (t) {
    var c = await t.choice({ prompt: 'Which ISO should start one time?', items: [['a', 'Linux live (sample).iso', '2.9 GB'], ['b', 'Windows 11 setup (sample).iso', '6.1 GB']] }); if (!c) return t.cancel();
    if (c === 'b') return t.verdict('warn', 'Windows ISOs cannot start this way. Write it to a second USB stick instead.');
    if (await t.ask({ title: 'Start this ISO once?', text: 'The ISO is copied to this stick and the PC restarts into it one time. The start after that is normal again.', buttons: [['yes', 'Start it once', 'pri'], ['no', 'Cancel']], def: 'no', esc: 'no' }) !== 'yes') return t.cancel();
    await t.pass({ title: 'Copying the ISO to the stick', secs: 3, total: 2.9e9, rate: 120 }); t.verdict('ok', 'Ready. A real PC would now restart into the Linux system, one time only.');
  } },
  'boot.advisor': script('again', ['h|Checking the Windows on disk 0...', '|  EFI partition        found', 'g|  Boot files           present', 'r|  Boot manager         version 1, this PC needs 3 or newer', '|  Last update          2 days ago', '|', 'y|Most likely: the boot manager is older than this PC accepts.'], ['warn', 'Next step: open Secure Boot, then Repair.'], { ms: 330 }),
  'boot.bsod': script('pulse', ['h|Reading crash dumps...', '|  3 dumps found, all this week', '|', 'w|STOP 0x7A  KERNEL_DATA_INPAGE_ERROR', '|  Windows asked the disk for data and did not get it.', '|  Most likely cause: DISK', '|  Seen before: 3 of 3 crashes'], ['warn', 'This points at the drive, not at Windows. Check drive health first.'], { ms: 300 }),
  'net.diagnostics': script('pulse', ['|Starting networking for this session...', 'g|  Adapter    Sample Ethernet, link up, 1 Gbps', 'g|  Address    assigned by DHCP', 'g|  Gateway    answers in 1 ms', 'g|  Internet   reachable', 'r|  DNS        lookup failed'], ['bad', 'The network works but name lookup does not. Check the DNS server setting on the router.'], { ms: 420 }),
  'net.adapter': script('pulse', ['h|Looking for network adapters...', '|  Sample Ethernet   driver loaded, link up', 'y|  Sample Wi-Fi      no driver in this session', '|', '|  One missing driver, not a missing platform set.'], ['warn', 'Wired works. A matching Wi-Fi driver is in the library: use Load now.'], { ms: 350, nowarn: 1 }),
  'hw.load': script('gear', ['h|Matching hardware IDs against the driver library...', '|  Sample Wi-Fi: 1 exact match', '|  Loading for this session only...', 'g|  Loaded. Adapter is up.'], ['ok', 'Driver loaded until restart. Nothing was installed on any disk.'], { ms: 450 }),
  'hw.system': script('clip', ['w|SYSTEM REPORT', '|  Model      Example Workstation', '|  CPU        Sample 8-core, 3.4 GHz', '|  Memory     16 GB (2 x 8)', '|  Disks      5 found', '|  Network    1 wired, 1 wireless', '|  Firmware   UEFI, Secure Boot on', '|  TPM        2.0'], ['ok', 'Inventory saved to Logs.'], { ms: 140 }),
  'hw.battery': script('pulse', ['w|BATTERY HEALTH', '|  Design capacity       55.0 Wh', '|  Full charge now       36.9 Wh', 'y|  Wear                  33 %', '|  Charge                81 %'], ['warn', 'WATCH: about a third of the capacity is gone. Plan a replacement.'], { ms: 220 }),
  'deploy.readiness': script('clip', ['w|WINDOWS 11 READINESS', 'g|  PASS  TPM 2.0', 'g|  PASS  Secure Boot capable', 'g|  PASS  UEFI boot mode', 'g|  PASS  CPU, 64-bit, 8 cores', 'g|  PASS  16 GB memory', 'g|  PASS  System disk 512 GB'], ['ok', 'This PC is ready for Windows 11.'], { ms: 230 }),
  'boot.undo-update': script('again', ['h|Updates, newest first', '|  1  Sample cumulative update     2 days ago', '|  2  Sample driver update         9 days ago', '|', '|Removing 1 ...', 'g|Removed'], ['ok', 'The newest update was removed. Restart and test.'], { ms: 420 }),
  'usb.integrity': script('shield', ['h|Comparing the stick with its list of files...', '|  Files listed     4,812', 'g|  Present          4,812', 'g|  Changed          0'], ['ok', 'Every file is present and unchanged.'], { ms: 450 }),
  'sec.chainsaw': script('shield', ['h|Hunting through event logs with Sigma rules...', '|  Logs read        142', '|  Events           318,440', 'y|  Matches          2', 'y|    New service installed outside business hours', 'y|    Event log cleared'], ['warn', '2 detections to review. Read-only, nothing was changed.'], { ms: 380 }),
  'sec.hayabusa': script('shield', ['h|Building the timeline...', '|  08:00  Start-up', '|  08:03  Sign-in, Sample User', 'y|  22:41  New service installed', 'y|  22:44  Event log cleared', '|  Timeline saved to Logs'], ['warn', 'Two late-night events stand out. Start there.'], { ms: 330 })
};
})();
