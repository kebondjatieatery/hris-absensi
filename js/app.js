/* ═══════════════════════════════════════════════════════════
   HRIS Absensi & Cuti — tampilan (GitHub Pages)
   • Server: Google Apps Script, dihubungi lewat fetch() ke GAS_URL di js/config.js
   • Tidak ada rahasia di file ini. Semua izin diperiksa di server pada setiap permintaan.
   • Token sesi di sessionStorage: bertahan saat halaman dimuat ulang, hilang saat tab ditutup.
   ═══════════════════════════════════════════════════════════ */
(function () {
'use strict';
var GAS_URL = String((window.HRIS_CONFIG || {}).GAS_URL || '').trim(), URL_OK = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(GAS_URL);
var L = { url: '', t: 0, setup: false, muat: null };                    // data halaman login
var S = { tok: '', b: null, page: '', ui: {}, skew: 0, fetched: {}, abs: {}, tim: {}, rk: {}, brand: { nama: 'HRIS Absensi & Cuti', logo: '' }, charts: [] };
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var BLS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/* ── util dasar ── */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ic(n, c) { return '<svg class="ic ' + (c || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function jNow() {
  var p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(Date.now() + S.skew)).forEach(function (x) { p[x.type] = x.value; });
  return { d: p.year + '-' + p.month + '-' + p.day, t: p.hour + ':' + p.minute + ':' + p.second };
}
function mins(t) { var p = String(t).split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); }
function dObj(d) { var p = d.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
function dStr(o) { return o.getUTCFullYear() + '-' + pad(o.getUTCMonth() + 1) + '-' + pad(o.getUTCDate()); }
function addD(d, n) { var o = dObj(d); o.setUTCDate(o.getUTCDate() + n); return dStr(o); }
function dow(d) { return dObj(d).getUTCDay(); }
function fTgl(d, withDay) { if (!d) return '-'; var p = d.split('-'); return (withDay ? HARI[dow(d)] + ', ' : '') + (+p[2]) + ' ' + BLS[+p[1] - 1] + ' ' + p[0]; }
function fTglL(d) { var p = d.split('-'); return (+p[2]) + ' ' + BLN[+p[1] - 1] + ' ' + p[0]; }
function fBln(ym) { var p = ym.split('-'); return BLN[+p[1] - 1] + ' ' + p[0]; }
function fDur(m) { return m == null ? '-' : Math.floor(m / 60) + 'j ' + pad(m % 60) + 'm'; }
function slug(s) { return String(s).toLowerCase().replace(/\s+/g, '-'); }
function pill(st) { return '<span class="pill ' + slug(st) + '">' + esc(st) + '</span>'; }
function pillC(x) { return x.status === 'Menunggu' ? '<span class="pill menunggu">Menunggu ' + (x.tahap === 1 ? 'Atasan' : 'HRD') + '</span>' : pill(x.status); }
function belumAktif(c) { return c && (c.aktif === null || (c.aktif && c.aktif > today())); }
function infoAktif(c) { return c.aktif === null ? 'Tanggal bergabung Anda belum diisi. Hubungi HRD.' : 'Aktif mulai ' + fTglL(c.aktif) + ', setelah masa kerja ' + S.b.cfg.masaCuti + ' bulan.'; }
function av(ini, nm, cls) { var h = 0, s = String(nm || ini); for (var i = 0; i < s.length; i++) h = (h + s.charCodeAt(i)) % 4; return '<span class="av ' + (cls || '') + ' ' + ['', 'c2', 'c3', 'c4'][h] + '" aria-hidden="true">' + esc(ini || '?') + '</span>'; }
function deb(fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function ssGet(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }
function setTok(t) { S.tok = t; try { if (t) sessionStorage.setItem('hris_tok', t); else sessionStorage.removeItem('hris_tok'); } catch (e) { } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
function isMobile() { return window.matchMedia('(max-width:639px)').matches; }
function isApr() { return S.b && (S.b.me.peran === 'Admin' || S.b.me.peran === 'Atasan'); }
function isEmp() { return S.b && S.b.me.id && S.b.me.id !== 'DARURAT'; }
function today() { return jNow().d; }

/* hari kerja klien (untuk hitung durasi cuti secara instan) */
function workdaysC(a, b) {
  var hk = String(S.b.cfg.hariKerja || '1,2,3,4,5').split(',').map(Number), lib = {}; (S.b.libur || []).forEach(function (x) { lib[x] = 1; });
  var n = 0, c = a, g = 0; if (b < a) return 0;
  while (c <= b && g++ < 400) { if (hk.indexOf(dow(c)) >= 0 && !lib[c]) n++; c = addD(c, 1); }
  return n;
}

/* ── toast / modal ── */
function toast(msg, type, ms) {
  var r = $('#toast-root'), e = document.createElement('div');
  e.className = 'toast ' + (type || ''); e.setAttribute('role', type === 'bad' ? 'alert' : 'status');
  e.innerHTML = ic(type === 'bad' ? 'alert-c' : type === 'ok' ? 'check-c' : 'info') + '<span>' + esc(msg) + '</span>';
  r.appendChild(e); setTimeout(function () { e.style.opacity = '0'; e.style.transition = 'opacity .25s'; setTimeout(function () { e.remove(); }, 260); }, ms || 3200);
}
var lastFocus = null;
function modal(html, wide) {
  var r = $('#modal-root'); lastFocus = document.activeElement;
  r.innerHTML = '<div class="modal' + (wide ? ' wide' : '') + '">' + html + '</div>'; r.classList.add('show');
  var f = $('input:not([type=hidden]),textarea,select,button.pri', r) || $('button', r); if (f) setTimeout(function () { f.focus(); }, 30);
}
function closeModal() { var r = $('#modal-root'); r.classList.remove('show'); r.innerHTML = ''; if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { } }
function mHead(t) { return '<div class="mh"><h3>' + esc(t) + '</h3><button class="iconbtn" data-a="mclose" aria-label="Tutup">' + ic('x') + '</button></div>'; }
function confirmBox(title, msg, okLbl, cb, danger) {
  modal(mHead(title) + '<div class="mb"><p>' + esc(msg) + '</p></div><div class="mf"><button class="btn" data-a="mclose">Batal</button><button class="btn pri' + (danger ? ' dng' : '') + '" id="cfm-ok">' + esc(okLbl) + '</button></div>');
  $('#cfm-ok').onclick = function () { closeModal(); cb(); };
}
function busy(btn, on, txt) {
  if (!btn) return; if (on) { btn._h = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span> ' + esc(txt || 'Memproses…'); }
  else { btn.disabled = false; if (btn._h != null) btn.innerHTML = btn._h; }
}

/* ── penghubung server ── */
var AMAN_ULANG = { init: 1, boot: 1, dashMe: 1, dashTeam: 1, absensi: 1, absensiTim: 1, rekap: 1, cutiMine: 1, inbox: 1, karyawan: 1, settings: 1, payInit: 1, payPeriode: 1, payLaporan: 1, payTutup: 1, payTutupLap: 1, slipMine: 1, kontrak: 1, ko: 1, koGet: 1, koBaru: 1, koTpl: 1, logoGet: 1 };   // hanya membaca
function kirim(a, d, tok) {
  // text/plain agar browser tidak mengirim preflight OPTIONS, yang tidak didukung Apps Script
  return fetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: a, t: tok, d: d || {} }), credentials: 'omit', redirect: 'follow', cache: 'no-store', referrerPolicy: 'no-referrer' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
}
function api(a, d) {
  if (!URL_OK) return Promise.resolve({ success: false, code: 'ERR', message: 'GAS_URL di js/config.js belum diisi dengan alamat /exec dari Apps Script.' });
  var tok = S.tok;
  return kirim(a, d, tok).catch(function (e) {
    if (!AMAN_ULANG[a]) throw e;
    return new Promise(function (ok) { setTimeout(ok, 900); }).then(function () { return kirim(a, d, tok); });
  }).then(function (r) {
    if (r && r.code === 'AUTH' && a !== 'login' && tok && tok === S.tok) forceLogout(r.message || 'Sesi berakhir. Silakan login kembali.');
    return r || { success: false, code: 'ERR', message: 'Respons server kosong.' };
  }, function () {
    return { success: false, code: 'NET', message: navigator.onLine === false ? 'Tidak ada koneksi internet.' : 'Server tidak merespons. ' + (AMAN_ULANG[a] ? 'Coba lagi sebentar.' : 'Muat ulang halaman dan periksa hasilnya sebelum mengulang.') };
  });
}
/* ambil ulang di latar belakang; hasil dipasang diam-diam lalu render jika halaman yang sama masih aktif */
function bg(key, a, d, apply, page, ttl) {
  var now = Date.now(); if (S.fetched[key] && now - S.fetched[key] < (ttl == null ? 30000 : ttl)) return Promise.resolve();
  S.fetched[key] = now;
  return api(a, d).then(function (r) { if (r.success) { apply(r.data); if (page && S.page === page && !samaSaja()) rerender(); } else S.fetched[key] = 0; });
}

/* ── tema ── */
function setTheme(t) { document.documentElement.setAttribute('data-theme', t); lsSet('hris_theme', t); var m = $('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0E1512' : '#006B2C'; if (S.b) { rerender(); } }
function toggleTheme() { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); }

/* ── brand ── */
function brandLogo(sz) { return S.brand.logo ? '<img src="' + S.brand.logo + '" alt="' + esc(S.brand.nama) + '">' : '<span class="logo-mark">' + ic('leaf') + '</span>'; }

/* ═════════ LOGIN / DENIED ═════════ */
var ACT0 = {};
function showView(v) { ['splash', 'view-login', 'view-app'].forEach(function (id) { var e = document.getElementById(id); if (e) e.classList.toggle('hidden', id !== v); }); $('#latar').classList.toggle('hidden', v === 'view-app'); }
/* Latar halaman login: cahaya lembut + daun jati melayang. Hanya transform/opacity agar ringan di HP. */
function buatLatar() {
  var d = '<path d="M20 2C9 9 4 20 7 31c1 5 5 9 11 11l2 14 2-14c6-2 10-6 11-11C36 20 31 9 20 2z"/><path class="u" d="M20 6v36M20 16l-8-4M20 16l8-4M20 24l-10-4M20 24l10-4M20 32l-9-4M20 32l9-4"/>';
  // [posisi kiri %, ukuran px, blur px, lama jatuh dtk, mulai dtk, warna]
  var a = [[4, 58, 0, 21, -3, 'h'], [14, 34, 2, 27, -15, 'e'], [24, 92, 7, 17, -9, 'h'], [36, 28, 1, 30, -22, 'h'], [50, 40, 3, 25, -6, 'e'], [63, 30, 1, 29, -18, 'h'], [74, 100, 8, 16, -12, 'e'], [84, 44, 1, 23, -1, 'h'], [94, 62, 3, 20, -14, 'h']];
  $('#latar').innerHTML = '<i class="ch c1"></i><i class="ch c2"></i><i class="ch c3"></i>' + a.map(function (x, i) { return '<span class="dn ' + x[5] + (i % 2 ? ' m' : '') + '" style="left:' + x[0] + '%;width:' + x[1] + 'px;filter:blur(' + x[2] + 'px);animation-duration:' + x[3] + 's;animation-delay:' + x[4] + 's"><svg viewBox="0 0 40 58" style="animation-duration:' + (x[3] / 3.5).toFixed(1) + 's">' + d + '</svg></span>'; }).join('');
}
/* Logo tampil dari buram ke tajam, lalu disapu kilau. */
function logoHidup(gerak) { return '<div class="logo-hidup' + (gerak ? ' muncul' : '') + '">' + brandLogo() + (S.brand.logo ? '' : '<span>' + esc(S.brand.nama) + '</span>') + '</div>'; }
function isiSplash() { $('#splash').innerHTML = logoHidup(true) + '<div class="titik"><i></i><i></i><i></i></div><div class="muted">Memuat aplikasi…</div>'; }
/* Alamat login ditandatangani server dan berlaku 6 jam; diperbarui bila halaman lama terbuka. */
function siapkanLogin() {
  if (L.url && Date.now() - L.t < 5 * 3600000) return Promise.resolve(true);
  if (!L.muat) L.muat = api('init').then(function (r) {
    L.muat = null; if (!r.success) { L.galat = r.message; return false; }
    L.galat = ''; L.url = r.data.loginUrl; L.t = Date.now(); L.setup = r.data.setup; S.brand.nama = r.data.nama; S.brand.logo = r.data.logo; lsSet('hris_nama', r.data.nama); lsSet('hris_logo', r.data.logo || ''); return true;
  });
  return L.muat;
}
ACT0.glogin = function (el) {
  if (window.top !== window.self) return toast('Buka aplikasi ini langsung di browser, bukan di dalam halaman lain.', 'bad', 6000);
  busy(el, true, 'Membuka Google…');
  siapkanLogin().then(function (ok) {
    if (!ok || !L.url) { busy(el, false); return viewLogin(L.galat); }
    lsSet('hris_state', new URL(L.url).searchParams.get('state') || ''); location.href = L.url;
  });
};
function viewLogin(msg) {
  var b = S.brand, setup = L.setup;
  if (!L.url && !setup && !L.galat) { var awal = b.nama + b.logo; siapkanLogin().then(function () { if (!S.b && !$('#view-login').classList.contains('hidden') && $('#btn-g') && !(L.url && awal === S.brand.nama + S.brand.logo)) viewLogin(msg || L.galat); }); }
  var baru = !L.tampil, logoBaru = baru || L.logo !== b.logo; L.tampil = 1; L.logo = b.logo;       // animasi masuk hanya sekali, tidak diulang saat data tiba
  $('#view-login').innerHTML = '<div class="center-view' + (baru ? ' masuk' : '') + '"><div class="auth-card login">' +
    '<div class="brand-row">' + logoHidup(logoBaru) + '</div>' +
    '<h1>Selamat Datang</h1><div class="sub">Sistem Absensi &amp; Cuti Karyawan</div>' +
    '<p style="margin:10px 0 28px">Silakan masuk menggunakan akun Google (Gmail) yang terdaftar di perusahaan.</p>' +
    (setup ? '<div class="banner bad" style="margin-bottom:16px;text-align:left">' + ic('alert-c') + '<span>Aplikasi belum disiapkan. Jalankan setupAppEnvironment() di editor Apps Script.</span></div>' : '') +
    (msg ? '<div class="banner bad" style="margin-bottom:16px;text-align:left" role="alert">' + ic('alert-c') + '<span>' + esc(msg) + '</span></div>' : '') +
    (!L.t || L.url ? '<button class="btn-google" id="btn-g" data-a="glogin">' + ic('g') + '<span>Login dengan Google</span></button>'
      : setup ? '' : '<div class="banner warn" style="text-align:left">' + ic('alert-c') + '<span>Login Google belum diatur. Admin perlu mengisi GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, dan FRONTEND_URL di Properti Skrip.</span></div>') +
    tombolPasang('btn') +
    '<div class="help">Belum punya akses atau mengalami kendala?<br><a data-a="hubhr" role="button" tabindex="0">Hubungi tim HR</a></div></div>' +
    '<div class="foot-note">© ' + new Date().getFullYear() + ' ' + esc(b.nama) + ' · <a class="link" data-a="emg" role="button" tabindex="0" style="font-weight:500">Akses darurat</a></div></div>';
  showView('view-login');
}
function viewDenied(msg) {
  $('#view-login').innerHTML = '<div class="center-view"><div class="auth-card"><div class="denied-ic">' + ic('lock') + '</div>' +
    '<h1 style="margin-bottom:10px">Akses Ditolak</h1><p style="max-width:420px;margin:0 auto">' + esc(msg || 'Email Google Anda belum terdaftar atau akun Anda sedang nonaktif. Silakan hubungi tim HR untuk mendapatkan akses.') + '</p>' +
    '<div class="auth-actions"><button class="btn" data-a="relogin">' + ic('switch') + 'Coba Akun Lain</button><button class="btn pri" data-a="hubhr">' + ic('headset') + 'Hubungi HR</button></div></div>' +
    '<div class="foot-note">© ' + new Date().getFullYear() + ' ' + esc(S.brand.nama) + '</div></div>';
  showView('view-login');
}
function hubHR() { modal(mHead('Hubungi tim HR') + '<div class="mb"><p>Kirim email atau temui tim HR perusahaan Anda dan sampaikan alamat Gmail yang ingin didaftarkan. Setelah dibuatkan akses, kembali ke halaman ini dan login ulang.</p></div><div class="mf"><button class="btn pri" data-a="mclose">Mengerti</button></div>'); }

function doLogin(d, btn) {
  return api('login', d).then(function (r) {
    busy(btn, false);
    if (!r.success) { if (r.code === 'DENIED') return viewDenied(r.message); viewLogin(r.message); return; }
    setTok(r.data.token); startApp(r.data.boot);
  });
}
function emgModal() {
  modal(mHead('Akses darurat') + '<form id="f-emg" autocomplete="off"><div class="mb" style="display:grid;gap:14px"><p class="muted">Hanya untuk Admin ketika login Google tidak dapat dipakai. Kredensial dibuat saat instalasi (lihat Log eksekusi).</p>' +
    '<div class="fld"><label for="e-u">Nama pengguna</label><input class="inp" id="e-u" required autocomplete="off"></div><div class="fld"><label for="e-p">Kata sandi</label><input class="inp" id="e-p" type="password" required autocomplete="off"></div><div class="err hidden" id="e-err"></div></div>' +
    '<div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Masuk</button></div></form>');
}

function forceLogout(msg) { setTok(''); S.b = null; S.fetched = {}; S.abs = {}; S.tim = {}; S.rk = {}; killCharts(); clearInterval(S.poll); closeModal(); viewLogin(msg); }
function logout() { setTok(''); S.b = null; S.fetched = {}; S.abs = {}; S.tim = {}; S.rk = {}; S.ui = {}; killCharts(); clearInterval(S.poll); closeModal(); viewLogin(); toast('Anda telah keluar.', 'ok'); }

/* ═════════ SHELL, ROUTER ═════════ */
var V = {}, ACT = {}, FORMS = {}, INP = {}, CHG = {};
var SUB = { cutiForm: 'cuti', karForm: 'karyawan' };
function pend() { return S.b && S.b.inbox ? S.b.inbox.actionable : 0; }
function navItems() {
  var m = S.b.me, n = [{ k: 'dash', l: 'Dashboard', i: 'grid' }];
  if (isEmp()) { n.push({ k: 'absensi', l: 'Absensi', i: 'clock' }); n.push({ k: 'cuti', l: 'Cuti Saya', i: 'cal-x' }); }
  if (isApr()) n.push({ k: 'persetujuan', l: 'Persetujuan Cuti', i: 'cal-ok', bd: pend() });
  n.push({ k: 'laporan', l: 'Laporan', i: 'chart' });
  if (isEmp() && (m.lem !== false || isApr())) n.push({ k: 'lembur', l: 'Lembur', i: 'clock', bd: ((S.b.lem || {}).isi || 0) + ((S.b.lem || {}).setuju || 0) });
  if (isEmp()) n.push({ k: 'slip', l: 'Slip Gaji', i: 'file' });
  if (isEmp()) n.push({ k: 'kontrak', l: 'Kontrak Saya', i: 'pdf', bd: (S.b.ko || {}).saya });
  if (isEmp() && (m.peran === 'Admin' || (S.b.sp || {}).ada)) n.push({ k: 'sp', l: 'Surat Peringatan', i: 'alert-c', bd: (S.b.sp || {}).baca });
  if (m.pay) n.push({ k: 'payroll', l: 'Payroll', i: 'wallet' });
  if (m.peran === 'Admin') { n.push({ k: 'karyawan', l: 'Data Karyawan', i: 'users' }); if (isEmp()) n.push({ k: 'konhr', l: 'Kontrak Kerja', i: 'pencil', bd: (S.b.ko || {}).hrd }); n.push({ k: 'pengaturan', l: 'Pengaturan', i: 'gear' }); }
  return n;
}
function buildShell() {
  var m = S.b.me, nav = navItems(), cur = SUB[S.page] || S.page;
  var side = nav.map(function (x) { return '<button class="nav' + (x.k === cur ? ' on' : '') + '" data-a="go" data-p="' + x.k + '" data-nav="' + x.k + '" title="' + x.l + '">' + ic(x.i) + '<span>' + x.l + '</span>' + (x.bd ? '<span class="bd">' + x.bd + '</span>' : '') + '</button>'; }).join('');
  var bn = nav.length > 5 ? nav.slice(0, 4) : nav;
  var bnav = bn.map(function (x) { return '<button class="' + (x.k === cur ? 'on' : '') + '" data-a="go" data-p="' + x.k + '" data-nav="' + x.k + '" aria-label="' + x.l + '">' + ic(x.i) + '<span>' + x.l.replace('Persetujuan Cuti', 'Persetujuan').replace('Data Karyawan', 'Karyawan').replace('Cuti Saya', 'Cuti') + '</span>' + (x.bd ? '<i class="bd"></i>' : '') + '</button>'; }).join('') +
    (nav.length > 5 ? '<button data-a="more" aria-label="Menu lainnya">' + ic('menu') + '<span>Lainnya</span></button>' : '');
  $('#view-app').innerHTML =
    '<header class="topbar"><div class="tb-brand">' + brandLogo() + (S.brand.logo ? '' : '<span class="hide-m">' + esc(S.brand.nama) + '</span>') + '</div>' +
    '<div class="search hide-m"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><use href="#i-search"/></svg><input class="inp" id="gs" data-in="gsearch" placeholder="Cari menu, karyawan…" aria-label="Pencarian" autocomplete="off"><div class="pop hidden" id="gs-pop"></div></div>' +
    '<div class="tb-sp"></div>' +
    '<button class="iconbtn" data-a="theme" aria-label="Ganti tema">' + ic(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon') + '</button>' +
    '<div style="position:relative"><button class="iconbtn" data-a="bell" aria-label="Notifikasi">' + ic('bell') + (pend() ? '<span class="dot"></span>' : '') + '</button><div class="pop hidden" id="bell-pop"></div></div>' +
    '<div class="me-chip" data-a="mepop" role="button" tabindex="0" aria-label="Menu akun">' + av(m.ini, m.nama) + '<div class="hide-m" style="min-width:0"><div class="nm">' + esc(m.nama) + '</div><div class="jb">' + esc(m.jabatan || m.peran) + '</div></div><div class="pop hidden" id="me-pop" style="right:0"></div></div></header>' +
    '<aside class="side" aria-label="Navigasi utama"><div class="usercard">' + av(m.ini, m.nama, 'lg') + '<div class="t"><div class="n">' + esc(m.nama) + '</div><div class="c">' + esc(m.divisi ? m.divisi + ' · ' : '') + esc(m.peran) + '</div></div></div>' + side +
    '<div class="sp"></div><div class="hr"></div><button class="nav" data-a="logout">' + ic('logout') + '<span>Keluar</span></button></aside>' +
    '<main class="main"><div id="page" class="page" tabindex="-1"></div></main><nav class="bnav" aria-label="Navigasi bawah">' + bnav + '</nav>';
}
function markNav() {
  var cur = SUB[S.page] || S.page;
  $$('[data-nav]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-nav') === cur); });
  var ln = $('.bnav [data-a=more]'); if (ln) { var sisa = navItems().slice(4), tk = sisa.some(function (x) { return x.bd; }), ti = $('.bd', ln); ln.classList.toggle('on', sisa.some(function (x) { return x.k === cur; })); if (tk && !ti) ln.insertAdjacentHTML('beforeend', '<i class="bd"></i>'); if (!tk && ti) ti.remove(); }
  var bd = pend(); $$('.side .nav[data-nav=persetujuan] .bd').forEach(function (e) { e.textContent = bd; e.style.display = bd ? '' : 'none'; });
  var bell = $('[data-a=bell]'); if (bell) { var d = $('.dot', bell); if (bd && !d) bell.insertAdjacentHTML('beforeend', '<span class="dot"></span>'); if (!bd && d) d.remove(); }
}
/* Tautan dari email, misalnya …/hris-absensi/#persetujuan, langsung membuka menunya. */
function catatTujuan() { var h = location.hash.slice(1); if (!/^[a-zA-Z]{2,20}$/.test(h)) return; try { sessionStorage.hris_tuju = h; } catch (e) { } history.replaceState(null, '', location.pathname + location.search); }
function tujuan() { var h = ''; try { h = sessionStorage.hris_tuju || ''; sessionStorage.removeItem('hris_tuju'); } catch (e) { } return navItems().some(function (x) { return x.k === h; }) ? h : ''; }
window.addEventListener('hashchange', function () { catatTujuan(); if (S.b) { var t = tujuan(); if (t) go(t); } });
function startApp(b) {
  S.b = b; S.skew = (b.now || Date.now()) - Date.now(); S.abs = {}; S.tim = {}; S.rk = {}; S.fetched = {}; S.ui = { dashTab: isApr() && isEmp() ? 'tim' : 'tim' };
  if (b.absensi) S.abs[b.absensi.month] = b.absensi;
  if (b.rekap) S.rk['bulanan|' + b.rekap.label + '||'] = b.rekap;
  S.brand.nama = b.cfg.namaPerusahaan || S.brand.nama;
  S.page = ''; S.logoLoaded = true;
  buildShell(); showView('view-app'); gerakBuka(); go(tujuan() || 'dash', true);
  if (b.me.pay) V.payroll.load();                                   // siapkan di latar belakang agar menu terbuka instan
  clearInterval(S.poll); S.poll = setInterval(poll, 60000);
  if (!S.tick) S.tick = setInterval(tick, 1000);
}
function go(p, noScroll) {
  if (!V[p]) p = 'dash'; killCharts();
  S.page = p; gerakSiap(); markNav(); render(); if (!noScroll) window.scrollTo(0, 0);
  var pg = $('#page'); pg.classList.remove('page'); void pg.offsetWidth; pg.classList.add('page');
  if (V[p].load) V[p].load();
}
function render() { var p = $('#page'); if (!p || !S.b) return; killCharts(); p._h = V[S.page].html(); p.innerHTML = p._h; gerakMulai(p); if (V[S.page].mount) V[S.page].mount(); gerakPasang(p); }
function rerender() { var y = window.scrollY, ae = document.activeElement, id = ae && ae.id, s = ae && ae.selectionStart; render(); window.scrollTo(0, y); if (id) { var n = document.getElementById(id); if (n && n !== ae && /INPUT|TEXTAREA/.test(n.tagName)) { n.focus(); try { n.setSelectionRange(s, s); } catch (e) { } } } }
function poll() { if (document.hidden || !S.b) return; if (S.page === 'dash' && isApr()) { S.fetched.dt = 0; V.dash.load(true); } }
document.addEventListener('visibilitychange', function () { if (!document.hidden && S.b && S.page === 'dash') { S.fetched.dt = 0; V.dash.load(true); } });
function killCharts() { (S.charts || []).forEach(function (c) { try { c.destroy(); } catch (e) { } }); S.charts = []; }
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function mkChart(id, cfg) {
  var cv = document.getElementById(id); if (!cv) return; if (!window.Chart) { cv.parentNode.innerHTML = '<div class="muted" style="padding:24px;text-align:center">Grafik tidak dapat dimuat (periksa koneksi internet).</div>'; return; }
  Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.color = css('--muted'); Chart.defaults.borderColor = css('--border');
  cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: gerakGrafik(cfg) }, cfg.options || {});
  S.charts.push(new Chart(cv, cfg));
}
function tick() {
  var n = jNow(), c = document.getElementById('clk'); if (c) c.textContent = n.t;
  var d = document.getElementById('dte'); if (d) d.textContent = (HARI[dow(n.d)] + ', ' + fTglL(n.d)).toUpperCase();
}

/* ═════════ komponen bersama ═════════ */
function pager(total, k, per) {
  var pg = S.ui[k] || 1, pages = Math.max(1, Math.ceil(total / per)); if (pg > pages) pg = S.ui[k] = pages;
  var a = (pg - 1) * per + 1, z = Math.min(total, pg * per), b = '';
  var st = Math.max(1, Math.min(pg - 2, pages - 4)), en = Math.min(pages, st + 4);
  b += '<button data-a="pg" data-k="' + k + '" data-p="' + (pg - 1) + '"' + (pg <= 1 ? ' disabled' : '') + ' aria-label="Sebelumnya">' + ic('chev-l') + '</button>';
  for (var i = st; i <= en; i++) b += '<button class="' + (i === pg ? 'on' : '') + '" data-a="pg" data-k="' + k + '" data-p="' + i + '">' + i + '</button>';
  b += '<button data-a="pg" data-k="' + k + '" data-p="' + (pg + 1) + '"' + (pg >= pages ? ' disabled' : '') + ' aria-label="Berikutnya">' + ic('chev-r') + '</button>';
  return '<div class="tfoot"><span class="muted">' + (total ? 'Menampilkan ' + a + '–' + z + ' dari ' + total + ' data' : 'Tidak ada data') + '</span>' + (pages > 1 ? '<div class="pager">' + b + '</div>' : '') + '</div>';
}
function slice(arr, k, per) { var pg = S.ui[k] || 1, pages = Math.max(1, Math.ceil(arr.length / per)); if (pg > pages) pg = S.ui[k] = pages; return arr.slice((pg - 1) * per, pg * per); }
function skel(n) { var s = ''; for (var i = 0; i < (n || 4); i++) s += '<div class="skeleton" style="height:' + (i ? 44 : 28) + 'px;margin-bottom:12px"></div>'; return '<div class="card">' + s + '</div>'; }
function empty(msg, icn) { return '<div style="padding:40px 16px;text-align:center;color:var(--muted)">' + ic(icn || 'info', 'lg') + '<p style="margin-top:8px">' + esc(msg) + '</p></div>'; }
function dlB64(name, mime, b64) {
  try { var bin = atob(b64), n = bin.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i); dlBlob(name, new Blob([u], { type: mime })); } catch (e) { toast('Gagal menyiapkan file.', 'bad'); }
}
function dlBlob(name, blob) { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 1500); }
function csv(name, head, rows) {
  var q = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  var t = 'sep=,\r\n' + [head].concat(rows).map(function (r) { return r.map(q).join(','); }).join('\r\n');
  dlBlob(name, new Blob(['\ufeff' + t], { type: 'text/csv;charset=utf-8' })); toast('File Excel (CSV) diunduh.', 'ok');
}
function pdfReq(btn, d, label) {
  busy(btn, true, 'Menyiapkan…');
  api('pdf', d).then(function (r) { busy(btn, false); if (!r.success) return toast(r.message, 'bad'); dlB64(r.data.name, 'application/pdf', r.data.b64); toast('PDF diunduh.', 'ok'); });
}
function statBox(icn, cls, lbl, n, unit) { return '<div class="card stat"><div class="t"><span class="ib ' + cls + '" style="width:36px;height:36px;border-radius:10px;display:grid;place-items:center' + (cls ? '' : ';background:var(--mint);color:var(--mint-text)') + '">' + ic(icn) + '</span>' + lbl + '</div><div class="n">' + n + (unit ? ' <small>' + unit + '</small>' : '') + '</div></div>'; }
function donutSvg(parts, mid, sub) {
  var tot = parts.reduce(function (s, p) { return s + p.v; }, 0), off = 0, circ = '';
  parts.forEach(function (p) { if (!p.v) return; var l = tot ? 100 * p.v / tot : 0; circ += '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="' + p.c + '" stroke-width="5" stroke-dasharray="' + l + ' ' + (100 - l) + '" stroke-dashoffset="' + (-off) + '"/>'; off += l; });
  if (!tot) circ = '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="' + css('--track') + '" stroke-width="5"/>';
  return '<div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="Diagram distribusi status">' + circ + '</svg><div class="mid"><b>' + mid + '</b><span>' + sub + '</span></div></div>';
}
var COL = { hadir: '#16A34A', late: '#F59E0B', izin: '#3B82F6', cuti: '#8B5CF6', alpa: '#EF4444', belum: '#CBD5E1' };

/* ═════════ HERO CHECK-IN ═════════ */
function shiftOf(k) { return (S.b.cfg.shifts || []).filter(function (x) { return x.k === k; })[0]; }
function shiftJam(x) { return x && x.m ? x.m + ' – ' + x.p : 'Jam fleksibel'; }
function jamInfo() {
  var c = S.b.cfg, h = S.b.hari; if (!c.modeShift) return 'Jam kerja ' + c.jamMasuk + ' – ' + c.jamPulang + ' · toleransi ' + c.toleransi + ' mnt';
  return h.sf ? h.sf + ' · ' + shiftJam(shiftOf(h.sf)) : 'Pilih shift saat check-in';
}
function pilihShift() {
  var c = S.b.cfg, now = mins(jNow().t);
  modal(mHead('Pilih shift hari ini') + '<div class="mb" style="display:grid;gap:12px">' + c.shifts.map(function (x) {
    var tutup = x.m && now >= mins(x.p), awal = x.m && mins(x.m) - now > c.awal, telat = x.m && now - mins(x.m) > c.toleransi, b = mins(x.m) - c.awal;
    var ket = tutup ? 'Sudah berakhir' : awal ? 'Check-in dibuka ' + pad(Math.floor(b / 60)) + ':' + pad(b % 60) : telat ? 'Akan tercatat Terlambat' : x.m ? 'Tepat waktu' : 'Mengikuti jam datang Anda';
    return '<button class="shopt" data-a="shift" data-s="' + x.k + '"' + (tutup || awal ? ' disabled' : '') + '><span><b>' + x.k + '</b><small>' + ket + '</small></span><span class="jam">' + shiftJam(x) + '</span></button>';
  }).join('') + '<p class="muted" style="font-size:13px">Check-in langsung dicatat setelah Anda memilih, dan shift tidak bisa diganti sendiri.</p></div>');
}
function heroHtml() {
  var h = S.b.hari, c = S.b.cfg, st, icn = 'login', lbl = 'CHECK IN', cls = '', act = ' data-a="checkin"', note = '';
  if (h.jm && h.jp) { st = 'Selesai'; icn = 'check-c'; lbl = 'SELESAI'; cls = ' done'; act = ' disabled'; note = 'Terima kasih, absensi hari ini sudah lengkap.'; }
  else if (h.jm) { st = h.st; icn = 'logout'; lbl = 'CHECK OUT'; cls = ' out'; act = ' data-a="checkout"'; note = h.ket || ''; }
  else if (!h.kerja) { st = 'Libur'; icn = 'cal'; lbl = 'LIBUR'; cls = ' done'; act = ' disabled'; note = h.libur || 'Hari ini bukan hari kerja.'; }
  else if (h.st === 'Libur') { st = 'Libur'; icn = 'cal'; lbl = 'LIBUR'; cls = ' done'; act = ' disabled'; note = liburHrd() ? 'Hari ini Anda diatur Libur oleh HRD.' : 'Selamat beristirahat. Check-in dan check-out nonaktif hari ini.'; }
  else if (h.st) { st = h.st; icn = 'cal-ok'; lbl = h.st.toUpperCase(); cls = ' done'; act = ' disabled'; note = 'Anda berstatus ' + h.st + ' hari ini.'; }
  else { st = 'Belum Absen'; note = h.libur ? 'Hari libur: ' + h.libur + '. Check-in tetap bisa jika Anda masuk.' : c.lokasiAktif ? 'Lokasi Anda akan diverifikasi saat check-in.' : 'Tekan tombol untuk mencatat kehadiran.'; }
  var n = jNow();
  return '<div class="hero" data-hero><div class="top"><div><h3>Absensi Hari Ini</h3><div class="hrs">' + esc(jamInfo()) + '</div></div>' + pill(st) + '</div>' +
    '<div class="lbl2" id="dte" style="margin-top:18px">' + (HARI[dow(n.d)] + ', ' + fTglL(n.d)).toUpperCase() + '</div><div class="clock" id="clk" style="margin-top:6px">' + n.t + '</div>' +
    '<div class="ring"><button class="ci' + cls + '"' + act + ' aria-label="' + lbl + '">' + ic(icn) + '<span>' + lbl + '</span></button></div>' +
    '<div class="ft"><span>Masuk <b>' + (h.jm ? h.jm.slice(0, 5) : '--:--') + '</b></span><span>Pulang <b>' + (h.jp ? h.jp.slice(0, 5) : '--:--') + '</b></span></div>' + (note ? '<div class="note">' + esc(note) + '</div>' : '') + tombolLibur('btn lbr') + '</div>';
}
function liburHrd() { return /^Koreksi/.test(S.b.hari.ket || ''); }
/* tombol Libur / Batalkan Libur; kosong bila tidak berlaku */
function tombolLibur(cls) {
  var h = S.b.hari, c = S.b.cfg; if (!isEmp() || !c.modeShift || !c.liburMinggu) return '';
  if (h.st === 'Libur') return liburHrd() ? '' : '<button class="' + cls + '" data-a="liburbatal">Batalkan Libur</button>';
  return h.jm || h.st ? '' : '<button class="' + cls + '" data-a="libur">' + ic('cal') + 'Saya Libur Hari Ini</button>';
}
/* kartu ringkas di menu Absensi */
function barHari() {
  if (!isEmp()) return ''; var h = S.b.hari, st = h.st || (h.kerja ? 'Belum Absen' : 'Libur'), off = !!h.st || !h.kerja, l = tombolLibur('btn');
  return '<div class="card hbar" data-hbar><div class="i"><div><b>Hari ini</b><div class="muted" style="font-size:13px">' + (h.jm ? 'Masuk ' + h.jm.slice(0, 5) + (h.jp ? ' · Pulang ' + h.jp.slice(0, 5) : '') + (h.sf ? ' · ' + h.sf : '') : fTgl(h.tgl || today(), true)) + '</div></div>' + pill(st) + '</div><div class="b"><button class="btn pri" data-a="checkin"' + (off ? ' disabled' : '') + '>' + ic('login') + 'Check In</button><button class="btn" data-a="checkout"' + (h.jm && !h.jp ? '' : ' disabled') + '>' + ic('logout') + 'Check Out</button>' + l + '</div></div>';
}
function paintHero() { $$('[data-hbar]').forEach(function (e) { e.outerHTML = barHari(); }); $$('[data-hero]').forEach(function (e) { e.outerHTML = heroHtml(); }); }
/* Mencari lokasi sampai 35 detik: GPS dan jaringan dicoba bersamaan, lalu diambil titik yang paling tepat.
   cukup(p) = true bila titiknya sudah layak dipakai tanpa menunggu lagi. Hasil gagal: {k: kode, m: pesan}. */
var LOK_LAMA = 35000;
function getPos(cukup, kabar) {
  return new Promise(function (ok, no) {
    var g = navigator.geolocation, baik = null, galat = 0, w = null, selesai = false, mulai = Date.now(), jam; if (!g) return no({ k: 'L0', m: 'Browser ini tidak mendukung lokasi.' });
    var tutup = function (f, x) { if (selesai) return; selesai = true; clearInterval(jam); if (w != null) g.clearWatch(w); f(x); }, dapat = function (p) { var c = p.coords; if (!baik || c.accuracy <= baik.accuracy) baik = c; if (cukup ? cukup(c) : c.accuracy <= 60) tutup(ok, c); };
    var gagal = function (e) { galat = e.code; if (e.code === 1) tutup(no, { k: 'L1', m: 'Izin lokasi untuk aplikasi ini ditolak.' }); }, jaringan = function () { if (!selesai) g.getCurrentPosition(dapat, gagal, { enableHighAccuracy: false, timeout: 15000, maximumAge: 30000 }); };
    jam = setInterval(function () {
      var d = Date.now() - mulai; if (kabar && kabar(Math.round(d / 1000), baik) === false) return tutup(no, null); if (d < LOK_LAMA) return;
      if (baik) tutup(ok, baik); else tutup(no, galat === 2 ? { k: 'L2', m: 'HP belum bisa menentukan posisinya.' } : { k: 'L3', m: 'Sinyal GPS belum didapat setelah ' + LOK_LAMA / 1000 + ' detik.' });
    }, 500);
    w = g.watchPosition(dapat, gagal, { enableHighAccuracy: true, timeout: LOK_LAMA, maximumAge: 20000 }); jaringan(); setTimeout(function () { if (!baik) jaringan(); }, 17000);
  });
}
function jarakM(a, b, c, d) { var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }
function lokasiKerja(lanjut) {
  var c = S.b.cfg, rad = +c.lokasiRadius || 100, jr = function (p) { return jarakM(p.latitude, p.longitude, +c.lokasiLat, +c.lokasiLng); };
  modal(mHead('Mencari lokasi Anda') + '<div class="mb" style="text-align:center;padding-block:28px"><span class="spin" style="display:inline-block"></span><p id="lok-st" style="margin:16px 0 4px;font-weight:600" role="status">Menghubungi GPS…</p><p class="muted" style="margin:0;font-size:13px">Biasanya beberapa detik. Di dalam ruangan atau mobil bisa sampai setengah menit.</p></div><div class="mf"><button class="btn" data-a="mclose">Batal</button></div>');
  getPos(function (p) { return p.accuracy <= Math.max(100, rad) && jr(p) <= rad || p.accuracy <= 30; }, function (d, p) { var e = $('#lok-st'); if (!e) return false; e.textContent = p ? 'Memperjelas posisi, ketelitian ±' + Math.round(p.accuracy) + ' m' : d < 10 ? 'Menghubungi GPS…' : 'Masih mencari, ' + d + ' detik…'; }).then(function (p) {
    if (!$('#lok-st')) { S.busyCk = 0; return; } closeModal(); if (p.accuracy > Math.max(100, rad) && jr(p) > rad) { S.busyCk = 0; return lokasiGagal({ k: 'L4', m: 'Posisi yang terbaca terlalu kasar, ketelitiannya ±' + Math.round(p.accuracy) + ' m.' }); } lanjut(p);
  }, function (e) { S.busyCk = 0; if (!e || !$('#lok-st')) return; lokasiGagal(e); });
}
function lokasiGagal(e) {
  var ip = /iPhone|iPad/.test(navigator.userAgent), L = { L1: ip ? ['Buka Pengaturan HP, lalu Privasi & Keamanan, lalu Layanan Lokasi.', 'Pilih Safari, lalu pilih Saat Menggunakan App dan nyalakan Lokasi Akurat.'] : ['Tekan lama ikon aplikasi, lalu Info aplikasi, lalu Izin, lalu Lokasi. Pilih Izinkan. Kalau tidak ada, lakukan pada aplikasi Chrome.', 'Di Chrome, tekan ikon di sebelah kiri alamat web, lalu Izin, dan nyalakan Lokasi.'], L0: ['Buka aplikasi ini lewat Chrome atau Safari versi terbaru.'] }[e.k] ||
    (ip ? ['Pindah ke tempat yang langitnya terlihat, lalu tunggu sebentar.', 'Matikan Layanan Lokasi di Pengaturan, lalu nyalakan lagi.', 'Matikan Mode Daya Rendah.'] : ['Nyalakan Wi-Fi dan data seluler, walaupun Wi-Fi tidak tersambung. HP memakainya untuk mencari posisi.', 'Buka Setelan HP, lalu Lokasi, lalu Layanan lokasi, dan nyalakan Akurasi Lokasi Google.', 'Matikan mode hemat baterai.', 'Keluar dari mobil atau ruangan, buka Google Maps sampai titik birunya muncul, lalu coba lagi.']);
  modal(mHead('Lokasi belum terbaca') + '<div class="mb"><p style="margin:0 0 12px"><b>' + esc(e.m) + '</b> Absen belum tercatat.</p><ol class="lokl">' + L.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol><p class="muted" style="margin:14px 0 0;font-size:13px">Masih gagal? Kirim layar ini ke HRD. Kode ' + e.k + '.</p></div><div class="mf"><button class="btn" data-a="mclose">Tutup</button><button class="btn pri" data-a="lokulang">Coba Lagi</button></div>');
}
ACT0.lokulang = function () { closeModal(); var u = S.ui.lokU; if (u) doCheck(u[0], u[1]); };
function doCheck(kind, sf) {
  if (S.busyCk) return; S.busyCk = 1;
  var go2 = function (d) {
    var prev = JSON.parse(JSON.stringify(S.b.hari)), h = S.b.hari, n = jNow(), cfg = S.b.cfg;
    if (kind === 'in') { var sm = cfg.modeShift ? shiftOf(sf).m : cfg.jamMasuk; h.jm = n.t; h.sf = sf || ''; d.shift = h.sf; h.st = sm && mins(n.t) - mins(sm) > cfg.toleransi ? 'Terlambat' : 'Hadir'; h.ket = ''; } else h.jp = n.t;   // optimistik: tampil seketika
    paintHero(); tick();
    api(kind === 'in' ? 'checkIn' : 'checkOut', d).then(function (r) {
      S.busyCk = 0;
      if (!r.success) { S.b.hari = prev; paintHero(); return toast(r.message, 'bad', 5000); }
      S.b.hari = r.data.hari; paintHero();
      if (!r.data.lem) toast(kind === 'in' ? (r.data.hari.st === 'Terlambat' ? 'Check-in tercatat: Terlambat.' : 'Check-in berhasil. Selamat bekerja!') : 'Check-out berhasil. Sampai jumpa!', kind === 'in' && r.data.hari.st === 'Terlambat' ? 'warn' : 'ok');
      segarkanAbsen(); if (kind === 'out') { S.b.lembur = null; S.fetched.lembur = 0; if (r.data.lemN) lemHitung(r.data.lemN); if (r.data.lem) lemTanya(r.data.lem, true); }
    });
  };
  if (S.b.cfg.lokasiAktif) { S.ui.lokU = [kind, sf]; lokasiKerja(function (p) { go2({ lat: p.latitude, lng: p.longitude, acc: p.accuracy }); }); }
  else go2({});
}

function segarkanAbsen() {
  S.abs = {}; S.tim = {}; S.rk = {}; S.fetched.dm = 0; S.fetched.dt = 0; if (S.page === 'absensi') V.absensi.load();
  api('dashMe').then(function (x) { if (x.success && S.b) { S.b.dashMe = x.data; if (S.page === 'dash') rerender(); } });
  if (isApr()) api('dashTeam').then(function (x) { if (x.success && S.b) { S.b.dashTeam = x.data; if (S.page === 'dash') rerender(); } });
}
function pilihLibur(aksi, yakin) {
  if (S.busyCk) return; S.busyCk = 1; var prev = JSON.parse(JSON.stringify(S.b.hari)), h = S.b.hari; h.st = aksi === 'libur' ? 'Libur' : ''; h.ket = ''; paintHero();   // optimistik
  api(aksi, { yakin: !!yakin }).then(function (r) {
    S.busyCk = 0; if (!S.b) return; if (!r.success || r.data.konfirm) { S.b.hari = prev; paintHero(); }
    if (!r.success) return toast(r.message, 'bad', 7000);
    if (r.data.konfirm) return confirmBox('Tetap pilih Libur hari ini?', r.data.konfirm, 'Ya, Libur Hari Ini', function () { pilihLibur(aksi, true); });
    S.b.hari = r.data.hari; paintHero(); toast(aksi === 'libur' ? 'Hari ini tercatat Libur.' : 'Libur dibatalkan. Anda bisa check-in.', 'ok'); segarkanAbsen();
  });
}
ACT0.libur = function () { confirmBox('Hari ini libur?', 'Hari ini dicatat sebagai libur mingguan Anda. Check-in dan check-out akan nonaktif. Bila ternyata masuk, tekan Batalkan Libur.', 'Ya, Saya Libur', function () { pilihLibur('libur'); }); };
ACT0.liburbatal = function () { pilihLibur('liburBatal'); };

/* ═════════ DASHBOARD ═════════ */
function dashHeader(sub, acts) { var m = S.b.me; return '<div class="ph"><div><h1>' + sub.t + '</h1><div class="sub">' + sub.s + '</div></div><div class="acts">' + (acts || '') + '</div></div>'; }
function empDash() {
  var d = S.b.dashMe, cm = S.b.cutiMine, n = jNow(), first = S.b.me.nama.split(' ')[0];
  if (!d) return skel(5);
  var bars = d.bars.map(function (x) {
    var hgt = x.fut ? 60 : x.today && x.hrs < 0 ? 50 : x.jm ? Math.max(8, Math.min(100, x.hrs / 9 * 100)) : 4, c = (x.today ? ' today' : '') + (x.st === 'Terlambat' ? ' late' : '') + (x.fut ? ' fut' : '');
    return '<div class="bar' + c + '" title="' + fTgl(x.d, true) + (x.jm ? ' · masuk ' + x.jm : '') + '">' + (x.today && x.jm ? '<span class="tip">' + x.jm + '</span>' : '') + '<i style="height:' + hgt + '%"></i></div>';
  }).join(''), xl = d.bars.map(function (x) { return '<span class="' + (x.today ? 'today' : '') + '">' + HARI[dow(x.d)].slice(0, 3) + '</span>'; }).join('');
  var dn = d.donut, tot = dn.hadir + dn.terlambat + dn.izin + dn.cuti + dn.alpa;
  var parts = [{ v: dn.hadir, c: COL.hadir }, { v: dn.terlambat, c: COL.late }, { v: dn.izin, c: COL.izin }, { v: dn.cuti, c: COL.cuti }, { v: dn.alpa, c: COL.alpa }];
  var leg = [['Hadir', dn.hadir, COL.hadir], ['Terlambat', dn.terlambat, COL.late], ['Izin/Sakit', dn.izin, COL.izin], ['Cuti', dn.cuti, COL.cuti], ['Tidak Hadir', dn.alpa, parts[4].c]].map(function (x) { return '<div><i style="width:10px;height:10px;border-radius:3px;background:' + x[2] + ';display:inline-block"></i>' + x[0] + '<b>' + x[1] + '</b></div>'; }).join('');
  var pc = cm && cm.jatah ? Math.max(0, Math.min(100, Math.round(100 * (cm.jatah - cm.sisa) / cm.jatah))) : 0;
  var hist = d.hist.length ? '<div class="rows">' + d.hist.map(function (x) { return '<div><div class="lr"><span class="qa y">' + ic('clock') + '</span><div class="t"><b>' + fTgl(x.tgl, true) + '</b><span>' + (x.sf ? x.sf + ' · ' : '') + x.jm + ' – ' + (x.jp || '--:--') + '</span></div></div>' + pill(x.st) + '</div>'; }).join('') + '</div>' : empty('Belum ada riwayat absensi.', 'clock');
  return '<div class="g3" style="align-items:stretch">' + heroHtml() +
    '<div class="card"><div class="chead"><div><h3>Kehadiran Bulan Ini</h3><div class="cap muted">' + fBln(d.bulan) + '</div></div></div>' +
    '<div style="margin-top:14px"><span class="big">' + (d.pct == null ? '–' : d.pct + '%') + '</span>' + (d.delta != null ? '<span class="delta' + (d.delta < 0 ? ' neg' : '') + '">' + (d.delta >= 0 ? '+' : '') + d.delta + '% vs bulan lalu</span>' : '') + '</div>' +
    '<div class="muted" style="font-size:13px">' + d.present + ' dari ' + d.den + ' hari kerja</div><div class="bars">' + bars + '</div><div class="xl">' + xl + '</div>' +
    '<div class="legend"><span>● Tepat waktu</span><span style="color:#B45309">● Terlambat</span><span>◌ Mendatang</span></div></div>' +
    '<div class="card"><h3>Distribusi Status</h3><div class="cap muted">Bulan ' + fBln(d.bulan) + '</div><div class="donutw">' + donutSvg(parts, tot, 'hari') + '<div class="leg">' + leg + '</div></div></div></div>' +
    '<div class="g2"><div class="card"><div class="chead"><h3>Sisa Cuti Tahunan</h3><button class="btn sm pri" data-a="go" data-p="cutiForm">' + ic('plus') + 'Ajukan Cuti</button></div>' +
    '<div style="margin:14px 0 10px"><span class="big">' + (cm ? cm.sisa : 0) + '</span> <span class="muted">/ ' + (cm ? cm.jatah : 0) + ' hari</span></div><div class="prog"><i style="width:' + (100 - pc) + '%"></i></div>' +
    (belumAktif(cm) ? '<div style="font-size:13px;margin-top:10px;color:var(--st-late)">' + infoAktif(cm) + '</div>' : '') + '<div class="muted" style="font-size:13px;margin-top:10px">Terpakai ' + (cm ? cm.terpakai : 0) + ' hari · Menunggu persetujuan ' + (cm ? cm.menunggu : 0) + '</div></div>' +
    '<div class="card"><div class="chead"><h3>Riwayat Terakhir</h3><a class="link" data-a="go" data-p="absensi" role="button" tabindex="0" style="font-size:13px">Lihat semua</a></div>' + hist + '</div></div>';
}
function kpiCard(cls, icn, lbl, n, s, dark) { return '<div class="kpi' + (dark ? ' dark' : '') + '"><div class="row"><span>' + lbl + '</span><span class="ib ' + cls + '">' + ic(icn) + '</span></div><div class="n">' + n + '</div><div class="s">' + s + '</div></div>'; }
function teamDash() {
  var d = S.b.dashTeam; if (!d) return skel(6);
  var k = d.kpi, tot = d.total;
  var belum = d.belum.map(function (x) { return '<div><div class="lr">' + av(x.ini, x.nama, 'sm') + '<div class="t"><b>' + esc(x.nama) + '</b><span>' + esc(x.divisi) + '</span></div></div>' + pill('Belum Absen') + '</div>'; }).join('');
  var pd = d.pending.map(function (x) { return '<div><div class="lr" style="cursor:pointer" data-a="openreq" data-id="' + x.id + '">' + av(x.ini, x.nama, 'sm') + '<div class="t"><b>' + esc(x.nama) + '</b><span>' + esc(x.jenis) + ' · ' + fTgl(x.mulai) + (x.selesai !== x.mulai ? ' – ' + fTgl(x.selesai) : '') + '</span></div></div><div style="display:flex;gap:8px"><button class="qa y" data-a="qdec" data-d="setuju" data-id="' + x.id + '" aria-label="Setujui ' + esc(x.nama) + '">' + ic('check') + '</button><button class="qa n" data-a="qdec" data-d="tolak" data-id="' + x.id + '" aria-label="Tolak ' + esc(x.nama) + '">' + ic('x') + '</button></div></div>'; }).join('');
  var t = jNow();
  return dashHeader({ t: 'Dashboard Kehadiran', s: fTgl(d.tgl, true) + ' · ' + tot + ' karyawan dalam cakupan Anda' }, '<span class="live"><i></i>Realtime · ' + t.t.slice(0, 5) + '</span><button class="btn sm" data-a="refresh" aria-label="Segarkan data">' + ic('refresh') + 'Segarkan</button>') +
    (!d.kerja ? '<div class="banner info" style="margin-bottom:20px">' + ic('info') + '<span>Hari ini ' + (d.libur ? 'libur: ' + esc(d.libur) : 'bukan hari kerja') + '. Karyawan yang tidak masuk tidak dihitung absen.</span></div>' : '') +
    '<div class="g5">' + kpiCard('', 'user', 'Hadir', k.hadir, 'dari ' + tot + ' karyawan', true) + kpiCard('late', 'clock', 'Terlambat', k.terlambat, d.shift ? 'lewat ' + d.toleransi + ' mnt dari jam shift' : 'setelah ' + esc(d.jamMasuk) + ' + ' + d.toleransi + ' mnt') +
    kpiCard('izin', 'file', 'Izin / Sakit', k.izin, 'hari ini') + kpiCard('cuti', 'cal-x', 'Cuti', k.cuti, 'hari ini') + kpiCard('off', 'user-off', 'Belum Absen', k.belum, d.kerja ? (d.shift ? (k.libur ? k.libur + ' orang libur' : 'atau libur bergilir') : 'belum check-in') : '-') + '</div>' +
    (d.shift ? '<div class="card shbar">' + d.shift.map(function (x) { return '<div><span><b>' + x.k + '</b><small class="muted">' + shiftJam(x) + '</small></span><strong>' + x.n + '</strong></div>'; }).join('') + '</div>' : '') +
    dashKontrak(d.kontrak) +
    '<div class="g2" style="margin-bottom:24px"><div class="card"><div class="chead"><div><h3>Kehadiran Harian</h3><div class="cap muted">Rata-rata ' + d.avg + ' orang/hari bulan ini</div></div></div><div style="height:230px;margin-top:12px"><canvas id="ch-daily" aria-label="Grafik kehadiran harian" role="img"></canvas></div></div>' +
    '<div class="card"><div class="chead"><div><h3>Tren Keterlambatan</h3><div class="cap muted">6 bulan terakhir</div></div></div><div style="height:230px;margin-top:12px"><canvas id="ch-trend" aria-label="Grafik tren keterlambatan" role="img"></canvas></div></div></div>' +
    '<div class="g2"><div class="card"><div class="chead"><h3>Belum Absen Hari Ini</h3>' + (d.belumTotal ? '<span class="tag">' + d.belumTotal + ' orang</span>' : '') + '</div>' + (belum ? '<div class="rows">' + belum + '</div>' + (d.belumTotal > d.belum.length ? '<div style="padding-top:12px"><a class="link" data-a="absTim" role="button" tabindex="0">+' + (d.belumTotal - d.belum.length) + ' lainnya · lihat semua</a></div>' : '') : empty(d.kerja ? 'Semua karyawan sudah absen.' : 'Hari ini bukan hari kerja.', 'check-c')) + '</div>' +
    '<div class="card"><div class="chead"><h3>Menunggu Persetujuan</h3>' + (d.pendingTotal ? '<span class="tag">' + d.pendingTotal + ' pengajuan</span>' : '') + '</div>' + (pd ? '<div class="rows">' + pd + '</div>' + (d.pendingTotal > d.pending.length ? '<div style="padding-top:12px"><a class="link" data-a="go" data-p="persetujuan" role="button" tabindex="0">+' + (d.pendingTotal - d.pending.length) + ' lainnya · lihat semua</a></div>' : '') : empty('Tidak ada pengajuan yang menunggu.', 'cal-ok')) + '</div></div>';
}
V.dash = {
  html: function () {
    var tabs = isApr() && isEmp() ? '<div class="seg" role="tablist" style="margin-bottom:20px"><button class="' + (S.ui.dashTab !== 'saya' ? 'on' : '') + '" data-a="dtab" data-v="tim" role="tab">Dashboard Tim</button><button class="' + (S.ui.dashTab === 'saya' ? 'on' : '') + '" data-a="dtab" data-v="saya" role="tab">Absensi Saya</button></div>' : '';
    if (isApr() && (S.ui.dashTab !== 'saya' || !isEmp())) return tabs + teamDash();
    return (isEmp() ? dashHeader({ t: 'Halo, ' + esc(S.b.me.nama.split(' ')[0]), s: fTgl(today(), true) }) : '') + tabs + empDash();
  },
  mount: function () {
    var d = S.b.dashTeam; if (!d || !(isApr() && (S.ui.dashTab !== 'saya' || !isEmp()))) return;
    mkChart('ch-daily', { type: 'bar', data: { labels: d.daily.map(function (x) { return +x.d.slice(8); }), datasets: [{ label: 'Hadir', data: d.daily.map(function (x) { return x.n; }), backgroundColor: css('--primary'), borderRadius: 6, maxBarThickness: 22 }, { type: 'line', label: 'Rata-rata', data: d.daily.map(function () { return d.avg; }), borderColor: '#F59E0B', borderDash: [5, 4], pointRadius: 0, borderWidth: 2 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, suggestedMax: d.total }, x: { grid: { display: false } } } } });
    mkChart('ch-trend', { type: 'line', data: { labels: d.trend.map(function (x) { return x.m; }), datasets: [{ label: 'Terlambat', data: d.trend.map(function (x) { return x.n; }), borderColor: '#F59E0B', backgroundColor: 'rgba(245,158,11,.15)', fill: true, tension: .35, pointRadius: 4, pointBackgroundColor: '#F59E0B' }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } } } });
  },
  load: function (force) {
    if (isApr()) bg('dt', 'dashTeam', {}, function (x) { S.b.dashTeam = x; }, 'dash', force ? 0 : 30000);
    if (isApr()) bg('ib', 'inbox', {}, function (x) { S.b.inbox = x; markNav(); }, null, force ? 0 : 30000);
    if (isEmp()) bg('dm', 'dashMe', {}, function (x) { S.b.dashMe = x; }, 'dash', 45000);
  }
};

/* ═════════ GERAK TAMPILAN ═════════
   Hanya berjalan saat halaman dibuka (bukan saat data diperbarui di latar), dan mati bila HP/laptop memakai "kurangi gerakan". */
var GERAK = { halaman: '', mulai: 0, lama: 1500, kunci: '' };
function bolehGerak() { return !(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); }
function gerakSiap() { GERAK.halaman = S.page; GERAK.mulai = 0; }
/* Dipanggil sebelum grafik dibuat; mengembalikan true bila halaman ini sedang dalam gerakan masuk. */
function gerakMulai(p) {
  if (!bolehGerak() || document.hidden) { GERAK.halaman = ''; return; }
  if (GERAK.halaman === S.page && !$('.skeleton', p)) { GERAK.halaman = ''; GERAK.mulai = Math.max(Date.now(), (GERAK.buka || 0) - 450); }
}
function gerakAktif() { return GERAK.mulai && Date.now() - GERAK.mulai < GERAK.lama; }
function gerakPasang(p) {
  GERAK.kunci = gerakKunci(p._h); if (!gerakAktif()) return; var lalu = Date.now() - GERAK.mulai, n = 0;   // dirender ulang di tengah gerakan: lanjutkan, jangan mengulang
  var beri = function (e, k, t) { e.classList.add(k); e.style.animationDelay = (t - lalu) + 'ms'; };
  $$('.card,.kpi,.hero,.mcard,.rq,.banner,.seg,.tabs,.chips', p).forEach(function (e) {
    if (!e.offsetWidth || e.parentNode.closest('.card,.kpi,.hero,.g-naik')) return; var i = Math.min(n++, 11), t = 60 + i * 60; beri(e, 'g-naik', t);
    $$('.rows>div,tbody tr', e).slice(0, 10).forEach(function (r, j) { beri(r, 'g-baris', t + 160 + j * 45); });
    $$('.prog i', e).forEach(function (x) { beri(x, 'g-lebar', t + 250); }); $$('.bar i', e).forEach(function (x, j) { beri(x, 'g-tinggi', t + 200 + j * 60); }); $$('.donut svg', e).forEach(function (x) { beri(x, 'g-putar', t + 200); });
    $$('.kpi .n,.stat .n,.big,.donut .mid b,.shbar strong', e.parentNode).forEach(function (x) { if (!x._g && e.contains(x)) { x._g = 1; gerakAngka(x, t + 120 - lalu); } });
  });
  var h = $('.ph h1', p); if (h && !h.children.length) gerakJudul(h, -lalu);
  var asal = GERAK.mulai; setTimeout(function () { if (GERAK.mulai !== asal) return; $$('.g-naik,.g-baris,.g-lebar,.g-tinggi,.g-putar', p).forEach(function (e) { e.classList.remove('g-naik', 'g-baris', 'g-lebar', 'g-tinggi', 'g-putar'); e.style.animationDelay = ''; }); }, GERAK.lama + 400 - lalu);
}
/* Angka berputar seperti meteran. Teks aslinya tetap ada, jadi pembaca layar dan salin-tempel tidak terganggu. */
function gerakAngka(e, t) {
  var tinggi = parseFloat(getComputedStyle(e).lineHeight) || e.offsetHeight, k = 0, asli = e.innerHTML;
  [].slice.call(e.childNodes).forEach(function (z) {
    if (z.nodeType !== 3 || !/\d/.test(z.nodeValue)) return; var w = document.createElement('span');
    w.innerHTML = esc(z.nodeValue).replace(/&[^;]+;|\d/g, function (c) { return c.length > 1 ? c : '<span class="rol" style="--y:-' + (+c + 10) * tinggi + 'px;--h:' + tinggi + 'px;--t:' + Math.round(t + k++ * 45) + 'ms">' + c + '</span>'; }); e.replaceChild(w, z);
  });
  var kini = e.innerHTML; setTimeout(function () { if (e.innerHTML === kini) e.innerHTML = asli; }, Math.max(0, t + k * 45 + 1050));
}
function gerakJudul(h, t) {
  var s = h.textContent, i = 0; if (s.length > 40) return; h.innerHTML = s.split(' ').map(function (w) { return '<span class="kta">' + Array.from(w).map(function (c) { return '<span class="hrf" style="animation-delay:' + (t + i++ * 18) + 'ms">' + esc(c) + '</span>'; }).join('') + '</span>'; }).join(' ');
  var kini = h.innerHTML; setTimeout(function () { if (h.innerHTML === kini) h.textContent = s; }, Math.max(0, t + i * 18 + 650));
}
/* Data yang sama tidak perlu menggambar ulang halaman. */
function gerakKunci(h) { var d = S.b && S.b.dashTeam; return S.page + '|' + h + (S.page === 'dash' && d ? JSON.stringify([d.daily, d.trend, d.total]) : ''); }
function samaSaja() { var p = $('#page'); if (!p || !GERAK.kunci || (S.page !== 'dash' && $('canvas', p))) return false; return gerakKunci(V[S.page].html()) === GERAK.kunci; }
function gerakGrafik(cfg) {
  if (!gerakAktif()) return { duration: 350 }; var n = (cfg.data.labels || []).length || 1, sisa = Math.max(250, 1300 - (Date.now() - GERAK.mulai));
  return cfg.type === 'bar' || cfg.type === 'line' ? { duration: sisa * .6, easing: 'easeOutCubic', delay: function (c) { return c.type === 'data' && c.mode === 'default' ? 120 + c.dataIndex / n * sisa * .4 : 0; } } : { duration: sisa, easing: 'easeOutQuart' };
}
/* Pembukaan: layar hijau berlogo membuka melingkar dari pojok logo. */
function gerakBuka() {
  var v = document.getElementById('view-app'); if (!v || !bolehGerak() || document.hidden || !v.animate) return; var l = $('.top .logo-mark,header img,header .logo-mark', v), q = l && l.getBoundingClientRect(), x = q && q.width ? q.left + q.width / 2 : 46, y = q && q.height ? q.top + q.height / 2 : 32, r = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 20;
  var t = document.createElement('div'); t.id = 'buka'; t.setAttribute('aria-hidden', 'true'); t.innerHTML = '<div>' + brandLogo() + '</div>'; document.body.appendChild(t); window.scrollTo(0, 0); v.classList.add('dibuka', 'langsung'); GERAK.buka = Date.now() + 1250;
  var a = v.animate([{ clipPath: 'circle(0px at ' + x + 'px ' + y + 'px)' }, { clipPath: 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)' }], { duration: 800, delay: 450, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'backwards' }), beres = function () { v.classList.remove('dibuka'); if (t.parentNode) t.remove(); };
  a.onfinish = a.oncancel = beres; setTimeout(beres, 1800);
}

/* ═════════ ABSENSI ═════════ */
var STAT_OPT = ['Semua', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Tidak Hadir', 'Libur'];
function absTab() { return isApr() && isEmp() ? (S.ui.absTab || 'saya') : (isEmp() ? 'saya' : 'tim'); }
V.absensi = {
  html: function () {
    var tab = absTab(), seg = isApr() && isEmp() ? '<div class="seg" style="margin-bottom:20px"><button class="' + (tab === 'saya' ? 'on' : '') + '" data-a="atab" data-v="saya">Absensi Saya</button><button class="' + (tab === 'tim' ? 'on' : '') + '" data-a="atab" data-v="tim">Absensi Tim</button></div>' : '';
    return seg + (tab === 'saya' ? barHari() + absSaya() : absTim());
  },
  load: function () {
    if (absTab() === 'saya') { var m = S.ui.absMonth || today().slice(0, 7); if (!S.abs[m]) api('absensi', { month: m }).then(function (r) { if (r.success) { S.abs[m] = r.data; if (S.page === 'absensi') rerender(); } }); }
    else { var d = S.ui.timDate || today(); if (!S.tim[d]) api('absensiTim', { date: d }).then(function (r) { if (r.success) { S.tim[d] = r.data; if (S.page === 'absensi') rerender(); } }); }
  }
};
function absSaya() {
  var m = S.ui.absMonth || today().slice(0, 7), d = S.abs[m], f = S.ui.absF || 'Semua';
  var head = '<div class="ph"><div><h1>Riwayat Absensi</h1><div class="sub">Catatan kehadiran Anda bulan ' + fBln(m) + '</div></div><div class="acts"><input class="inp" type="month" id="am" data-ch="absmonth" value="' + m + '" max="' + today().slice(0, 7) + '" aria-label="Pilih bulan" style="width:170px">' +
    '<button class="btn" data-a="xl-abs"' + (d ? '' : ' disabled') + '>' + ic('table') + 'Excel</button><button class="btn pri" data-a="pdf-abs"' + (d ? '' : ' disabled') + '>' + ic('pdf') + 'PDF</button></div></div>';
  if (!d) return head + '<div class="g5">' + [1, 2, 3, 4, 5].map(function () { return '<div class="skeleton" style="height:90px"></div>'; }).join('') + '</div>' + skel(6);
  var s = d.sum;
  var kp = '<div class="g5">' + statBox('check-c', '', 'Hadir', s.hadir, 'hari') + statBox('clock', 'late', 'Terlambat', s.terlambat, 'hari') + statBox('file', 'izin', 'Izin/Sakit', s.izin, 'hari') + statBox('cal-x', 'cuti', 'Cuti', s.cuti, 'hari') + statBox('user-off', 'off', 'Tidak Hadir', s.alpa, 'hari') + '</div>';
  var rows = d.rows.filter(function (r) { return f === 'Semua' || r.st === f || (f === 'Izin' && r.st === 'Izin'); });
  var pr = slice(rows, 'absPg', 10);
  var tb = pr.map(function (r) { return '<tr><td><div class="b">' + fTgl(r.tgl) + '</div><div class="muted" style="font-size:12px">' + HARI[dow(r.tgl)] + '</div></td><td>' + (r.sf || '-') + '</td><td>' + (r.jm || '-') + '</td><td>' + (r.jp || '-') + '</td><td>' + fDur(r.tot) + '</td><td>' + pill(r.st) + '</td><td class="muted">' + esc(r.ket) + '</td></tr>'; }).join('');
  var cd = pr.map(function (r) { return '<div class="mcard"><div class="h"><span>' + fTgl(r.tgl, true) + (r.sf ? '<small class="muted" style="display:block;font-weight:400">' + r.sf + '</small>' : '') + '</span>' + pill(r.st) + '</div><div class="b2"><div>Masuk<b>' + (r.jm || '-') + '</b></div><div>Pulang<b>' + (r.jp || '-') + '</b></div><div>Total<b>' + fDur(r.tot) + '</b></div></div></div>'; }).join('');
  var flt = '<div class="card fbar" style="margin-bottom:20px"><label class="lbl" for="af" style="margin-right:4px">Status</label><select class="inp" id="af" data-ch="absf" style="max-width:220px">' + STAT_OPT.map(function (o) { return '<option' + (o === f ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>';
  return head + kp + flt + (rows.length ? '<div class="cards-m" data-mc style="margin-bottom:12px">' + cd + '</div><div class="card tcard"><div class="tw hide-m"><table class="tbl"><thead><tr><th>Tanggal</th><th>Shift</th><th>Jam Masuk</th><th>Jam Pulang</th><th>Total Jam</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>' + tb + '</tbody></table></div>' + pager(rows.length, 'absPg', 10) + '</div>' : '<div class="card">' + empty('Tidak ada data absensi untuk filter ini.', 'clock') + '</div>');
}
function absTim() {
  var dt = S.ui.timDate || today(), d = S.tim[dt], q = (S.ui.timQ || '').toLowerCase();
  var head = '<div class="ph"><div><h1>Absensi Tim</h1><div class="sub">Kehadiran anggota tim pada ' + fTgl(dt, true) + '</div></div><div class="acts"><input class="inp" type="date" id="td" data-ch="timdate" value="' + dt + '" max="' + today() + '" aria-label="Pilih tanggal" style="width:170px"></div></div>';
  if (!d) return head + skel(7);
  var rows = d.rows.filter(function (r) { return !q || r.nama.toLowerCase().indexOf(q) >= 0 || r.divisi.toLowerCase().indexOf(q) >= 0 || (r.sf || '').toLowerCase().indexOf(q) >= 0; });
  var rv = bisaRevisi(dt), rb = function (r) { return '<button class="btn sm" data-a="revisi" data-id="' + r.id + '" data-t="' + dt + '">' + ic('pencil') + 'Revisi</button>'; }, pr = slice(rows, 'timPg', 12);
  var tb = pr.map(function (r) { return '<tr><td><div class="lr">' + av(r.ini, r.nama, 'sm') + '<div class="t"><b>' + esc(r.nama) + '</b><span>' + esc(r.divisi) + '</span></div></div></td><td>' + (r.sf || '-') + '</td><td>' + (r.jm || '-') + '</td><td>' + (r.jp || '-') + '</td><td>' + fDur(r.tot) + '</td><td>' + pill(r.st) + '</td><td class="muted">' + esc(r.ket) + '</td>' + (rv ? '<td>' + rb(r) + '</td>' : '') + '</tr>'; }).join('');
  var cd = pr.map(function (r) { return '<div class="mcard"><div class="h"><div class="lr">' + av(r.ini, r.nama, 'sm') + '<div class="t"><b>' + esc(r.nama) + '</b>' + (r.sf ? '<span>' + r.sf + '</span>' : '') + '</div></div>' + pill(r.st) + '</div><div class="b2"><div>Masuk<b>' + (r.jm || '-') + '</b></div><div>Pulang<b>' + (r.jp || '-') + '</b></div><div>Total<b>' + fDur(r.tot) + '</b></div></div>' + (rv ? '<div style="margin-top:10px">' + rb(r) + '</div>' : '') + '</div>'; }).join('');
  return head + (S.b.me.peran === 'Admin' && isEmp() && !rv ? '<div class="banner info" style="margin-bottom:20px">' + ic('lock') + '<span>Tanggal ini sudah lewat batas revisi (' + S.b.cfg.revHari + ' hari ke belakang).</span></div>' : '') + (!d.kerja ? '<div class="banner info" style="margin-bottom:20px">' + ic('info') + '<span>' + (d.libur ? 'Libur: ' + esc(d.libur) : 'Bukan hari kerja') + '</span></div>' : '') +
    '<div class="card fbar" style="margin-bottom:20px"><div class="search2">' + ic('search') + '<input class="inp" id="tq" data-in="timq" placeholder="Cari nama, divisi, atau shift…" value="' + esc(S.ui.timQ || '') + '" aria-label="Cari karyawan"></div></div>' +
    (rows.length ? '<div class="cards-m" data-mc style="margin-bottom:12px">' + cd + '</div><div class="card tcard"><div class="tw hide-m"><table class="tbl"><thead><tr><th>Karyawan</th><th>Shift</th><th>Jam Masuk</th><th>Jam Pulang</th><th>Total Jam</th><th>Status</th><th>Keterangan</th>' + (rv ? '<th></th>' : '') + '</tr></thead><tbody>' + tb + '</tbody></table></div>' + pager(rows.length, 'timPg', 12) + '</div>' : '<div class="card">' + empty('Tidak ada data.', 'users') + '</div>');
}

/* ═════════ CUTI SAYA ═════════ */
V.cuti = {
  html: function () {
    var c = S.b.cutiMine, pc = c.jatah ? Math.round(100 * c.sisa / c.jatah) : 0;
    var rows = c.items.map(function (x) {
      return '<tr><td><div class="b">' + esc(x.jenis) + '</div><div class="muted" style="font-size:12px">Diajukan ' + fTgl((x.diajukan || '').slice(0, 10)) + '</div></td><td>' + fTgl(x.mulai) + (x.selesai !== x.mulai ? '<br><span class="muted">s/d ' + fTgl(x.selesai) + '</span>' : '') + (x.libur && x.libur.length ? '<br><small class="muted">Libur: ' + liburKet(x) + '</small>' : '') + '</td><td class="num">' + x.hari + '</td><td>' + pillC(x) + '</td><td class="muted" style="max-width:240px">' + esc(x.catatan || (x.status !== 'Menunggu' ? '-' : x.tahap === 1 ? 'Menunggu ' + x.tunggu : x.ok1 ? 'Disetujui ' + x.ok1 + ', menunggu HRD' : 'Menunggu HRD')) + '</td><td style="white-space:nowrap">' +
        (x.lamp ? '<button class="iconbtn" data-a="lampiran" data-id="' + x.id + '" aria-label="Lihat lampiran">' + ic('file') + '</button>' : '') + (x.status === 'Menunggu' ? '<button class="btn sm dng" data-a="batal" data-id="' + x.id + '">Batalkan</button>' : '') + '</td></tr>';
    }).join('');
    var cd = c.items.map(function (x) { return '<div class="mcard"><div class="h"><span>' + esc(x.jenis) + '</span>' + pillC(x) + '</div><div class="b2"><div>' + fTgl(x.mulai) + (x.selesai !== x.mulai ? ' – ' + fTgl(x.selesai) : '') + '<b>' + x.hari + ' hari' + (x.libur && x.libur.length ? ' + ' + x.libur.length + ' libur' : '') + '</b></div><div style="display:flex;gap:6px">' + (x.lamp ? '<button class="iconbtn" data-a="lampiran" data-id="' + x.id + '" aria-label="Lihat lampiran">' + ic('file') + '</button>' : '') + (x.status === 'Menunggu' ? '<button class="btn sm dng" data-a="batal" data-id="' + x.id + '">Batalkan</button>' : '') + '</div></div></div>'; }).join('');
    return '<div class="ph"><div><h1>Cuti Saya</h1><div class="sub">Pantau saldo dan status pengajuan cuti Anda</div></div><div class="acts"><button class="btn pri lg" data-a="go" data-p="cutiForm">' + ic('plus') + 'Ajukan Cuti</button></div></div>' +
      '<div class="g3"><div class="card"><div class="muted" style="font-weight:600">Sisa Cuti Tahunan</div><div style="margin:8px 0 12px"><span class="big">' + c.sisa + '</span> <span class="muted">/ ' + c.jatah + ' hari</span></div><div class="prog"><i style="width:' + pc + '%"></i></div>' + (belumAktif(c) ? '<div style="font-size:13px;margin-top:10px;color:var(--st-late)">' + infoAktif(c) + '</div>' : '') + '</div>' +
      statBox('cal-ok', 'cuti', 'Terpakai tahun ini', c.terpakai, 'hari') + statBox('clock', 'late', 'Menunggu persetujuan', c.menunggu, 'pengajuan') + '</div>' +
      '<div class="card tcard"><div style="padding:20px 20px 4px"><h3>Riwayat Pengajuan</h3></div>' + (c.items.length ? '<div class="tw hide-m"><table class="tbl"><thead><tr><th>Jenis</th><th>Tanggal</th><th class="num">Hari</th><th>Status</th><th>Catatan</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div><div class="cards-m" style="padding:12px" data-mc>' + cd + '</div>' : empty('Belum ada pengajuan cuti.', 'cal-x')) + '</div>';
  },
  load: function () { bg('cm', 'cutiMine', {}, function (x) { S.b.cutiMine = x; }, 'cuti', 30000); }
};

/* ═════════ FORM AJUKAN CUTI ═════════ */
/* Cuti bisa digabung hari libur bergilir: tanggal yang ditandai Libur tidak memotong sisa cuti. */
function bisaGabung(f) { return S.b.cfg.modeShift && S.b.cfg.liburMinggu > 0 && f.jenis !== 'Cuti Sakit'; }
function hariRentang(f) { var a = [], c = f.mulai, g = 0; if (!c || !f.selesai || f.selesai < c) return a; while (c <= f.selesai && g++ < 60) { a.push(c); c = addD(c, 1); } return a; }
function liburPilih(f) { return f.gabung && bisaGabung(f) ? hariRentang(f).filter(function (d) { return (f.libur || []).indexOf(d) >= 0 && workdaysC(d, d); }) : []; }
function masukLagiC(s) { var d = addD(s, 1), g = 0; while (!workdaysC(d, d) && g++ < 30) d = addD(d, 1); return d; }
function liburKet(x) { return x.libur && x.libur.length ? x.libur.map(function (d) { return fTgl(d); }).join(', ') : ''; }
function gabungHtml() {
  var f = S.ui.cf; if (!bisaGabung(f)) return ''; var a = hariRentang(f), l = liburPilih(f);
  return '<div class="fld"><label>Digabung dengan hari libur?</label><div class="seg" style="justify-self:start">' + [['', 'Tidak'], ['1', 'Ya, ada liburnya']].map(function (x) { return '<button type="button" class="' + (!!x[0] === !!f.gabung ? 'on' : '') + '" data-a="cfgabung" data-v="' + x[0] + '" aria-pressed="' + (!!x[0] === !!f.gabung) + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
    (!f.gabung ? '<p class="muted" style="margin:0;font-size:13px">Semua tanggal yang dipilih dihitung sebagai cuti.</p>' : a.length < 2 ? '<div class="banner info">' + ic('info') + '<span>Masukkan juga tanggal liburnya di Tanggal Mulai atau Tanggal Selesai. Contoh: cuti tanggal 7 dan libur tanggal 8, isi 7 sampai 8.</span></div>' :
      '<div><div class="muted" style="font-size:13px;margin-bottom:8px">Tekan tanggal yang merupakan hari libur Anda.</div><div class="tgls">' + a.map(function (d) { var on = l.indexOf(d) >= 0, nas = !workdaysC(d, d); return '<button type="button" class="tgl' + (nas ? ' nas' : on ? ' on' : '') + '" data-a="cftgl" data-d="' + d + '"' + (nas ? ' disabled' : '') + ' aria-pressed="' + on + '"><b>' + HARI[dow(d)].slice(0, 3) + ', ' + fTgl(d).replace(/ \d{4}$/, '') + '</b><span>' + (nas ? 'Libur nasional' : on ? 'Libur' : 'Cuti') + '</span></button>'; }).join('') + '</div></div>');
}
ACT.cfgabung = function (el) { S.ui.cf.gabung = !!el.getAttribute('data-v'); cfUpdate(); };
ACT.cftgl = function (el) { var f = S.ui.cf, d = el.getAttribute('data-d'), a = f.libur = f.libur || [], i = a.indexOf(d); if (i < 0) a.push(d); else a.splice(i, 1); cfUpdate(); var b = $('[data-a=cftgl][data-d="' + d + '"]'); if (b) b.focus(); };
function cutiCalc() {
  var f = S.ui.cf || {}, jenis = f.jenis || 'Cuti Tahunan', m = f.mulai || '', s = f.selesai || '', c = S.b.cutiMine, msgs = [], hari = 0, ok = true;
  if (jenis === 'Cuti Tahunan' && (c.aktif === null || (c.aktif && (m || today()) < c.aktif))) { msgs.push(['bad', c.aktif === null ? infoAktif(c) : 'Cuti tahunan Anda baru aktif mulai ' + fTglL(c.aktif) + '. Untuk sakit atau keperluan mendesak, pilih jenis lain.']); ok = false; }
  if (m && s) {
    if (s < m) { msgs.push(['bad', 'Tanggal selesai tidak boleh sebelum tanggal mulai.']); ok = false; }
    else {
      var lb = liburPilih(f); hari = workdaysC(m, s) - lb.length;
      if (f.gabung && bisaGabung(f) && !lb.length && m !== s) { msgs.push(['warn', 'Tekan tanggal yang merupakan hari libur Anda.']); ok = false; }
      if (lb.length && !hari) { msgs.push(['bad', 'Minimal satu hari harus berupa cuti.']); ok = false; }
      else if (!hari) { msgs.push(['bad', 'Rentang tanggal tidak mengandung hari kerja.']); ok = false; }
      var ov = c.items.filter(function (x) { return (x.status === 'Menunggu' || x.status === 'Disetujui') && x.mulai <= s && m <= x.selesai; });
      if (ov.length) { msgs.push(['bad', 'Bentrok dengan pengajuan lain (' + fTgl(ov[0].mulai) + ' – ' + fTgl(ov[0].selesai) + ').']); ok = false; }
      if (jenis === 'Cuti Tahunan' && hari > c.sisa) { msgs.push(['bad', 'Sisa cuti tidak mencukupi (butuh ' + hari + ', tersedia ' + c.sisa + ').']); ok = false; }
      var t = today(); if (m < (jenis === 'Cuti Sakit' ? addD(t, -7) : t)) { msgs.push(['bad', 'Tanggal mulai tidak boleh di masa lalu.']); ok = false; }
    }
  } else ok = false;
  return { hari: hari, msgs: msgs, ok: ok, libur: m && s && s >= m ? liburPilih(f) : [], pot: jenis === 'Cuti Tahunan' };
}
V.cutiForm = {
  html: function () {
    var f = S.ui.cf = S.ui.cf || { jenis: 'Cuti Tahunan', mulai: '', selesai: '', alasan: '', file: null, gabung: false, libur: [] }, c = S.b.cutiMine, k = cutiCalc(), t = today();
    var side = '<div class="card sticky"><h3>Ringkasan</h3><div style="margin-top:14px">' +
      '<div class="kvr"><span>Sisa cuti saat ini</span><b>' + c.sisa + ' hari</b></div><div class="kvr"><span>Dihitung cuti</span><b id="cf-dur">' + (k.hari || 0) + ' hari</b></div><div id="cf-rk">' + cfRk(k) + '</div>' +
      '<div class="kvr"><span>Sisa setelah disetujui</span><b id="cf-after">' + (k.pot ? Math.max(0, c.sisa - k.hari) : c.sisa) + ' hari</b></div><div id="cf-msg" style="display:grid;gap:10px">' + cfMsgs(k) + '</div></div></div>';
    var file = f.file ? '<div class="fchip">' + ic('file') + '<div style="flex:1;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(f.file.name) + '</b><span class="muted" style="font-size:12px">' + Math.round(f.file.size / 1024) + ' KB</span></div><button type="button" class="iconbtn" data-a="rmfile" aria-label="Hapus lampiran">' + ic('x') + '</button></div>' : '<div class="dz" id="dz" data-a="pickfile" role="button" tabindex="0">' + ic('upload') + '<b>Unggah ' + (f.jenis === 'Cuti Sakit' ? 'Surat Dokter' : 'Lampiran') + '</b><span class="muted" style="font-size:13px">Foto (JPG/PNG) atau PDF · maks 2 MB</span></div>';
    return '<button class="back" data-a="go" data-p="cuti">' + ic('arrow-l') + 'Kembali</button><div class="ph"><div><h1>Ajukan Cuti</h1><div class="sub">Pengajuan disetujui atasan langsung dulu, lalu HRD.</div></div></div>' +
      '<form id="f-cuti" class="cuti-grid" novalidate><div class="card" style="display:grid;gap:18px"><div class="fld"><label for="cf-jenis">Jenis Cuti<span class="req">*</span></label><select class="inp" id="cf-jenis" data-ch="cf">' + ['Cuti Tahunan', 'Cuti Sakit', 'Izin Penting'].map(function (j) { return '<option' + (j === f.jenis ? ' selected' : '') + '>' + j + '</option>'; }).join('') + '</select></div>' +
      '<div class="grid2"><div class="fld"><label for="cf-mulai">Tanggal Mulai<span class="req">*</span></label><input class="inp" type="date" id="cf-mulai" data-ch="cf" value="' + f.mulai + '" min="' + (f.jenis === 'Cuti Sakit' ? addD(t, -7) : t) + '" required></div>' +
      '<div class="fld"><label for="cf-selesai">Tanggal Selesai<span class="req">*</span></label><input class="inp" type="date" id="cf-selesai" data-ch="cf" value="' + f.selesai + '" min="' + (f.mulai || t) + '" required></div></div>' +
      '<div id="cf-gab" style="display:grid;gap:12px">' + gabungHtml() + '</div>' +
      '<div class="fld"><label for="cf-alasan">Alasan<span class="req">*</span></label><textarea class="inp" id="cf-alasan" data-in="cf-alasan" rows="4" maxlength="500" placeholder="Jelaskan alasan pengajuan…" required>' + esc(f.alasan) + '</textarea><div class="muted" style="font-size:12px;text-align:right" id="cf-cnt">' + f.alasan.length + '/500</div></div>' +
      '<div class="fld"><label>' + (f.jenis === 'Cuti Sakit' ? 'Surat Dokter' : 'Lampiran <span class="opt">(opsional)</span>') + '</label>' + (f.jenis === 'Cuti Sakit' && S.b.cfg.sakit && S.b.cfg.sakit.surat ? '<div class="banner warn">' + ic('alert-c') + '<span>Hari sakit hanya dibayar bila ada surat dokter, maksimal ' + S.b.cfg.sakit.maks + ' hari per bulan.</span></div>' : '') + file + '<input type="file" id="cf-file" class="hidden" accept="application/pdf,image/jpeg,image/png"></div>' +
      '<div style="display:flex;gap:12px;justify-content:flex-end;flex-wrap:wrap"><button type="button" class="btn" data-a="go" data-p="cuti">Batal</button><button class="btn pri lg" type="submit" id="cf-sub"' + '>' + ic('check') + 'Kirim Pengajuan</button></div></div>' + side + '</form>';
  }
};
function cfMsgs(k) { return k.msgs.map(function (m) { return '<div class="banner ' + m[0] + '" role="alert">' + ic('alert-c') + '<span>' + esc(m[1]) + '</span></div>'; }).join(''); }
function cfRk(k) { var f = S.ui.cf; return (k.libur.length ? '<div class="kvr"><span>Hari libur</span><b>' + k.libur.length + ' hari</b></div>' : '') + (f.mulai && f.selesai && f.selesai >= f.mulai ? '<div class="kvr"><span>Masuk lagi</span><b>' + fTgl(masukLagiC(f.selesai), true) + '</b></div>' : ''); }
function cfUpdate() {
  var f = S.ui.cf, k = cutiCalc(), c = S.b.cutiMine;
  var set = function (id, v) { var e = document.getElementById(id); if (e) e.textContent = v; };
  set('cf-dur', (k.hari || 0) + ' hari'); var gb = document.getElementById('cf-gab'), rk = document.getElementById('cf-rk'); if (gb) gb.innerHTML = gabungHtml(); if (rk) rk.innerHTML = cfRk(k); set('cf-after', (k.pot ? Math.max(0, c.sisa - k.hari) : c.sisa) + ' hari');
  var m = document.getElementById('cf-msg'); if (m) m.innerHTML = cfMsgs(k);
  var s = document.getElementById('cf-selesai'); if (s) s.min = f.mulai || today();
}
function readFile(file, max) {
  return new Promise(function (ok, no) {
    if (file.size > max) return no('Ukuran file maksimal ' + Math.round(max / 1024 / (max >= 1048576 ? 1024 : 1)) + (max >= 1048576 ? ' MB' : ' KB') + '.');
    var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = function () { no('File tidak dapat dibaca.'); }; r.readAsDataURL(file);
  });
}
FORMS['f-cuti'] = function (form, ev) {
  var f = S.ui.cf, k = cutiCalc(); if (!f.mulai || !f.selesai) return toast('Tanggal mulai dan selesai wajib diisi.', 'bad');
  if (f.alasan.trim().length < 5) return toast('Alasan minimal 5 karakter.', 'bad'); if (!k.ok) return toast(k.msgs.length ? k.msgs[0][1] : 'Periksa kembali isian Anda.', 'bad');
  var btn = $('#cf-sub'), d = { jenis: f.jenis, mulai: f.mulai, selesai: f.selesai, libur: k.libur, alasan: f.alasan.trim() };
  if (f.file) d.file = { name: f.file.name, mime: f.file.mime, b64: f.file.b64 };
  busy(btn, true, 'Mengirim…');
  api('cutiAjukan', d).then(function (r) {
    busy(btn, false); if (!r.success) return toast(r.message, 'bad', 5000);
    S.b.cutiMine = r.data.mine; S.b.me.sisa = r.data.mine.sisa; S.ui.cf = null; S.fetched.cm = Date.now();
    toast('Pengajuan cuti berhasil dikirim.', 'ok'); go('cuti');
  });
};
ACT.pickfile = function () { var i = $('#cf-file'); if (i) i.click(); };
ACT.rmfile = function () { S.ui.cf.file = null; rerender(); };
CHG.cf = function (el) {
  var f = S.ui.cf, key = el.id.replace('cf-', ''); f[key] = el.value;
  if (key === 'jenis' || (key === 'mulai' && f.selesai && f.selesai < f.mulai)) { if (key === 'mulai') f.selesai = f.mulai; rerender(); } else cfUpdate();
};
INP['cf-alasan'] = function (el) { S.ui.cf.alasan = el.value; var c = $('#cf-cnt'); if (c) c.textContent = el.value.length + '/500'; };
CHG['cf-file'] = function (el) {
  var file = el.files[0]; if (!file) return;
  if (['application/pdf', 'image/jpeg', 'image/png'].indexOf(file.type) < 0) { el.value = ''; return toast('Lampiran harus PDF, JPG, atau PNG.', 'bad'); }
  readFile(file, 2 * 1024 * 1024).then(function (b64) { S.ui.cf.file = { name: file.name, size: file.size, mime: file.type, b64: b64 }; rerender(); }, function (m) { el.value = ''; toast(m, 'bad'); });
};

/* ═════════ LAMPIRAN (pratinjau dalam modal, tanpa tab baru) ═════════ */
function showLampiran(id, aksi, v) {
  toast(aksi ? 'Memuat kontrak…' : 'Memuat lampiran…');
  api(aksi || 'cutiFile', { id: id, v: v }).then(function (r) {
    if (!r.success) return toast(r.message, 'bad');
    var d = r.data, body;
    if (/^image\//.test(d.mime)) body = '<img src="data:' + d.mime + ';base64,' + d.b64 + '" alt="Lampiran" style="max-width:100%;border-radius:12px;display:block;margin:auto">';
    else body = '<div style="text-align:center;padding:24px 0">' + ic('pdf', 'lg') + '<p style="margin:10px 0 0"><b>' + esc(d.name) + '</b></p><p class="muted">Pratinjau PDF tidak tersedia di dalam aplikasi. Unduh untuk membuka.</p></div>';
    modal(mHead(aksi ? 'File kontrak' : 'Lampiran') + '<div class="mb">' + body + '</div><div class="mf"><button class="btn" data-a="mclose">Tutup</button><button class="btn pri" id="dl-l">' + ic('download') + 'Unduh</button></div>', true);
    $('#dl-l').onclick = function () { dlB64(d.name, d.mime, d.b64); };
  });
}

/* ═════════ PERSETUJUAN CUTI ═════════ */
function inboxList() { var ib = S.b.inbox; if (!ib) return []; var t = S.ui.pTab || 'Menunggu', q = (S.ui.pQ || '').toLowerCase(); return (ib.items[t] || []).filter(function (x) { return !q || x.nama.toLowerCase().indexOf(q) >= 0 || x.divisi.toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return (b.canAct ? 1 : 0) - (a.canAct ? 1 : 0); }); }
function reqCard(x, sel) {
  return '<div class="rq' + (sel ? ' on' : '') + '" data-a="selreq" data-id="' + x.id + '" role="button" tabindex="0"><div class="t1"><div class="lr">' + av(x.ini, x.nama) + '<div class="t"><b>' + esc(x.nama) + '</b><span>' + esc(x.jabatan) + (x.divisi ? ' · ' + esc(x.divisi) : '') + '</span></div></div>' + pillC(x) + '</div>' +
    '<div class="t2"><span class="d">' + ic('cal') + fTgl(x.mulai) + (x.selesai !== x.mulai ? ' – ' + fTgl(x.selesai) : '') + '</span><span><span class="tag">' + esc(x.jenis) + '</span> ' + x.hari + ' hari' + (x.libur && x.libur.length ? ' + ' + x.libur.length + ' libur' : '') + '</span></div></div>';
}
function reqDetail(x) {
  if (!x) return '<div class="card dt sticky">' + empty('Pilih pengajuan di sebelah kiri untuk melihat detail.', 'cal-ok') + '</div>';
  return '<div class="card dt sticky"><div class="lr" style="margin-bottom:6px">' + av(x.ini, x.nama, 'lg') + '<div class="t"><b style="font-size:17px">' + esc(x.nama) + '</b><span>' + esc(x.jabatan) + ' · ' + esc(x.divisi) + '</span></div></div>' + '<div style="margin:10px 0">' + pillC(x) + '</div>' +
    '<div class="kv"><div><small>Jenis Cuti</small><b>' + esc(x.jenis) + '</b></div><div><small>Dihitung Cuti</small><b>' + x.hari + ' hari</b></div>' + (x.libur && x.libur.length ? '<div><small>Digabung Libur</small><b>' + liburKet(x) + '</b></div>' : '') + '<div><small>Tanggal</small><b>' + fTgl(x.mulai) + (x.selesai !== x.mulai ? ' – ' + fTgl(x.selesai) : '') + '</b></div><div><small>Sisa Cuti</small><b>' + (x.sisa == null ? '-' : x.sisa + ' hari') + '</b></div>' + (x.masuk ? '<div><small>Masuk Lagi</small><b>' + fTgl(x.masuk, true) + '</b></div>' : '') + '</div>' +
    (x.bentrok ? '<div class="banner warn" style="margin-bottom:14px">' + ic('alert') + '<span>' + x.bentrok + ' anggota tim lain juga cuti pada rentang ini.</span></div>' : '') +
    (x.jenis === 'Cuti Sakit' && S.b.cfg.sakit && S.b.cfg.sakit.surat ? '<div class="banner ' + (x.lamp ? 'info' : 'warn') + '" style="margin-bottom:14px">' + ic(x.lamp ? 'info' : 'alert-c') + '<span>' + (x.lamp ? 'Periksa lampirannya. Bila disetujui, dianggap ada surat dokter.' : 'Tanpa surat dokter. Bila disetujui, hari sakit ini tidak dibayar.') + '</span></div>' : '') +
    '<div class="sec">Alasan</div><div class="box">' + esc(x.alasan) + '</div>' +
    (x.lamp ? '<div class="sec">Lampiran</div><button class="fileb" data-a="lampiran" data-id="' + x.id + '">' + ic('file') + '<div style="flex:1;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.lamp.name) + '</b><span class="muted" style="font-size:12px">' + Math.round(x.lamp.size / 1024) + ' KB</span></div>' + ic('download') + '</button>' : '') +
    (x.ok1 ? '<div class="sec">Persetujuan 1 · Atasan</div><div class="box">' + esc(x.ok1) + (x.tgl1 ? ' · ' + fTgl(x.tgl1) : '') + (x.cat1 ? '<br><span class="muted">“' + esc(x.cat1) + '”</span>' : '') + '</div>' : '') +
    (x.status === 'Menunggu' && !x.canAct ? '<div class="banner info">' + ic('info') + '<span>' + (x.tahap === 1 ? 'Menunggu persetujuan atasan langsung: ' + esc(x.tunggu) + '.' : 'Menunggu keputusan akhir HRD.') + '</span></div>' : '') +
    (x.status !== 'Menunggu' ? '<div class="sec">' + (x.ok1 ? 'Persetujuan 2 · HRD' : 'Keputusan') + '</div><div class="box">' + esc(x.oleh || '-') + (x.tglKep ? ' · ' + fTgl(x.tglKep) : '') + (x.catatan ? '<br><span class="muted">“' + esc(x.catatan) + '”</span>' : '') + '</div>' : '') +
    (x.status === 'Disetujui' && isEmp() && S.b.me.peran === 'Admin' ? '<button class="btn dng" style="width:100%;margin-top:6px" data-a="cutibatal" data-id="' + x.id + '">Batalkan Cuti</button>' : '') +
    (x.canAct ? '<div style="display:flex;gap:12px;margin-top:6px"><button class="btn lg dng" style="flex:1" data-a="decide" data-d="tolak" data-id="' + x.id + '">' + ic('x') + 'Tolak</button><button class="btn pri lg" style="flex:1" data-a="decide" data-d="setuju" data-id="' + x.id + '">' + ic('check') + 'Setujui</button></div>' : '') + '</div>';
}
V.persetujuan = {
  html: function () {
    var ib = S.b.inbox; if (!ib) return '<div class="ph"><h1>Persetujuan Cuti</h1></div>' + skel(5);
    var t = S.ui.pTab || 'Menunggu', list = inboxList(), selId = S.ui.pSel, sel = list.filter(function (x) { return x.id === selId; })[0] || (isMobile() ? null : list[0]);
    if (sel) S.ui.pSel = sel.id;
    var tabs = '<div class="tabs">' + ['Menunggu', 'Disetujui', 'Ditolak'].map(function (n) { return '<button class="' + (n === t ? 'on' : '') + '" data-a="ptab" data-v="' + n + '">' + n + (ib.counts[n] ? '<span class="cnt" style="' + (n !== 'Menunggu' ? 'background:var(--muted)' : '') + '">' + ib.counts[n] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    var left = '<div>' + tabs + '<div class="search2" style="position:relative;margin-bottom:16px"><svg class="ic" style="position:absolute;left:12px;top:11px;color:var(--muted)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><use href="#i-search"/></svg><input class="inp" id="pq" data-in="pq" style="padding-left:40px" placeholder="Cari nama atau divisi…" value="' + esc(S.ui.pQ || '') + '" aria-label="Cari pengajuan"></div>' +
      (list.length ? list.map(function (x) { return reqCard(x, sel && x.id === sel.id); }).join('') : '<div class="card">' + empty(t === 'Menunggu' ? 'Tidak ada pengajuan yang menunggu 🎉'.replace(' 🎉', '.') : 'Belum ada data.', 'cal-ok') + '</div>') + '</div>';
    var det = reqDetail(sel);
    if (isMobile()) return (sel ? '<button class="back" data-a="selreq" data-id="">' + ic('arrow-l') + 'Kembali ke daftar</button>' + det : '<div class="ph"><div><h1>Persetujuan Cuti</h1></div></div>' + left);
    return '<div class="ph"><div><h1>Persetujuan Cuti</h1><div class="sub">Tinjau dan putuskan pengajuan cuti anggota tim Anda</div></div></div><div class="cuti-grid">' + left + det + '</div>';
  },
  load: function () { bg('ib', 'inbox', {}, function (x) { S.b.inbox = x; markNav(); }, 'persetujuan', 20000); }
};
function findReq(id) { var ib = S.b.inbox, r = null; if (ib) ['Menunggu', 'Disetujui', 'Ditolak'].forEach(function (k) { ib.items[k].forEach(function (x) { if (x.id === id) r = x; }); }); return r; }
/* keputusan: optimistik (kartu langsung hilang dari "Menunggu"), dipulihkan bila gagal */
function decide(id, dec, note) {
  var ib = S.b.inbox, snap = JSON.stringify([ib, S.b.dashTeam]), x = findReq(id); if (!x) return;
  ib.items.Menunggu = ib.items.Menunggu.filter(function (i) { return i.id !== id; }); ib.counts.Menunggu = Math.max(0, ib.counts.Menunggu - 1); ib.actionable = Math.max(0, ib.actionable - 1);
  var terus = dec === 'setuju' && !x.akhir, nx = Object.assign({}, x, { canAct: false }, terus ? { tahap: 2, ok1: S.b.me.nama, tgl1: today(), cat1: note || '' } : { status: dec === 'setuju' ? 'Disetujui' : 'Ditolak', catatan: note || '', oleh: S.b.me.nama, tglKep: today() }), k = nx.status; ib.items[k].unshift(nx); ib.counts[k]++;
  if (S.b.dashTeam) { S.b.dashTeam.pending = S.b.dashTeam.pending.filter(function (i) { return i.id !== id; }); S.b.dashTeam.pendingTotal = Math.max(0, S.b.dashTeam.pendingTotal - 1); }
  S.ui.pSel = ''; markNav(); rerender(); toast(terus ? 'Disetujui. Diteruskan ke HRD.' : dec === 'setuju' ? 'Pengajuan disetujui.' : 'Pengajuan ditolak.', 'ok');
  api('cutiDecide', { id: id, decision: dec, note: note || '' }).then(function (r) {
    if (!r.success) { var o = JSON.parse(snap); S.b.inbox = o[0]; S.b.dashTeam = o[1]; markNav(); rerender(); return toast(r.message, 'bad', 5000); }
    S.b.inbox = r.data.inbox; markNav(); if (S.page === 'persetujuan' || S.page === 'dash') rerender();
    S.fetched.dt = 0; S.abs = {}; S.rk = {}; if (S.b.me.peran === 'Admin') api('karyawan').then(function (z) { if (z.success) S.b.karyawan = z.data.list; });
    if (S.page === 'dash') V.dash.load(true);
  });
}
function askReject(id) {
  var x = findReq(id); modal(mHead('Tolak pengajuan') + '<form id="f-tolak"><div class="mb" style="display:grid;gap:12px"><p>Pengajuan <b>' + esc(x ? x.nama : '') + '</b> akan ditolak. Tulis alasan agar karyawan memahami keputusan Anda.</p><div class="fld"><label for="tl-n">Alasan penolakan<span class="req">*</span></label><textarea class="inp" id="tl-n" rows="3" maxlength="300" required></textarea></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri dng" type="submit">Tolak Pengajuan</button></div></form>');
  $('#f-tolak').setAttribute('data-id', id);
}
FORMS['f-tolak'] = function (form) { var n = $('#tl-n').value.trim(); if (n.length < 3) return toast('Tulis alasan penolakan (min. 3 karakter).', 'bad'); var id = form.getAttribute('data-id'); closeModal(); decide(id, 'tolak', n); };

/* ═════════ LAPORAN / REKAP ═════════ */
function rkParams() {
  var u = S.ui.rk = S.ui.rk || { period: 'bulanan', date: today(), month: today().slice(0, 7), year: today().slice(0, 4), divisi: '' }, p = { period: u.period, divisi: u.divisi };
  if (u.period === 'harian') p.date = u.date; else if (u.period === 'bulanan') p.month = u.month; else p.year = u.year; return p;
}
function rkKey(p) { return p.period + '|' + (p.date || p.month || p.year) + '|' + p.divisi + '|'; }
V.laporan = {
  html: function () {
    var p = rkParams(), u = S.ui.rk, d = S.rk[rkKey(p)], q = (S.ui.rkQ || '').toLowerCase();
    var inpt = u.period === 'harian' ? '<input class="inp" type="date" data-ch="rkv" data-f="date" value="' + u.date + '" max="' + today() + '" aria-label="Tanggal" style="width:170px">' : u.period === 'bulanan' ? '<input class="inp" type="month" data-ch="rkv" data-f="month" value="' + u.month + '" max="' + today().slice(0, 7) + '" aria-label="Bulan" style="width:170px">' : '<input class="inp" type="number" min="2020" max="2100" data-ch="rkv" data-f="year" value="' + u.year + '" aria-label="Tahun" style="width:120px">';
    var head = '<div class="ph"><div><h1>Laporan Rekap Absensi</h1><div class="sub">' + (d && d.scopeNote ? esc(d.scopeNote) : 'Ringkasan kehadiran seluruh karyawan') + '</div></div><div class="acts"><button class="btn" data-a="xl-rk"' + (d ? '' : ' disabled') + '>' + ic('table') + 'Excel</button><button class="btn pri" data-a="pdf-rk"' + (d ? '' : ' disabled') + '>' + ic('pdf') + 'PDF</button></div></div>';
    var flt = '<div class="card fbar"><div class="seg green" role="tablist">' + [['harian', 'Harian'], ['bulanan', 'Bulanan'], ['tahunan', 'Tahunan']].map(function (x) { return '<button class="' + (u.period === x[0] ? 'on' : '') + '" data-a="rkp" data-v="' + x[0] + '" role="tab">' + x[1] + '</button>'; }).join('') + '</div>' + inpt +
      '<select class="inp" data-ch="rkv" data-f="divisi" aria-label="Divisi"><option value="">Semua Divisi</option>' + ((d && d.divisiList) || (S.b.rekap ? S.b.rekap.divisiList : [])).map(function (x) { return '<option' + (x === u.divisi ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
      '<div class="search2">' + ic('search') + '<input class="inp" id="rq" data-in="rkq" placeholder="Cari nama…" value="' + esc(S.ui.rkQ || '') + '" aria-label="Cari karyawan"></div></div>';
    if (!d) return head + flt + '<div class="g4">' + [1, 2, 3, 4].map(function () { return '<div class="skeleton" style="height:100px"></div>'; }).join('') + '</div>' + skel(6);
    var rows = d.rows.filter(function (r) { return !q || r.nama.toLowerCase().indexOf(q) >= 0; }), pr = slice(rows, 'rkPg', 10), dn = d.donut;
    var tot = rows.reduce(function (s, r) { s.t += r.terlambat; s.a += r.alpa; return s; }, { t: 0, a: 0 });
    var kp = '<div class="g4">' + statBox('users', '', 'Karyawan', d.total, 'orang') + statBox('check-c', '', 'Rata-rata Kehadiran', d.overall == null ? '–' : d.overall + '%', '') + statBox('clock', 'late', 'Keterlambatan', dn.terlambat, 'kali') + statBox('user-off', 'off', 'Tidak Hadir (Alpa)', dn.alpa, 'hari') + '</div>';
    var ch = '<div class="g2" style="margin-bottom:24px"><div class="card"><h3>' + esc(d.barTitle) + '</h3><div class="cap muted">Persentase kehadiran · ' + esc(d.label) + '</div><div style="height:240px;margin-top:12px"><canvas id="ch-rb" role="img" aria-label="Grafik batang kehadiran"></canvas></div></div>' +
      '<div class="card"><h3>Distribusi Status</h3><div class="cap muted">Total hari seluruh karyawan</div><div style="height:240px;margin-top:12px"><canvas id="ch-rd" role="img" aria-label="Diagram donat status"></canvas></div></div></div>';
    var tb = pr.map(function (r) { return '<tr><td><b>' + esc(r.nama) + '</b></td><td>' + esc(r.divisi) + '</td><td class="num">' + r.hadir + '</td><td class="num">' + r.terlambat + '</td><td class="num">' + r.izin + '</td><td class="num">' + r.sakit + '</td><td class="num">' + r.cuti + '</td><td class="num">' + r.alpa + '</td><td class="num" style="white-space:nowrap">' + r.s1 + ' / ' + r.md + ' / ' + r.s2 + '</td><td><div class="pb"><div class="prog"><i style="width:' + (r.pct || 0) + '%"></i></div><b>' + (r.pct == null ? '–' : r.pct + '%') + '</b></div></td></tr>'; }).join('');
    var cd = pr.map(function (r) { return '<div class="mcard"><div class="h"><div><b>' + esc(r.nama) + '</b><div class="muted" style="font-size:12px;font-weight:400">' + esc(r.divisi) + '</div></div><b>' + (r.pct == null ? '–' : r.pct + '%') + '</b></div><div class="b2"><div>Hadir<b>' + r.hadir + '</b></div><div>Telat<b>' + r.terlambat + '</b></div><div>Izin/Sakit<b>' + (r.izin + r.sakit) + '</b></div><div>Cuti<b>' + r.cuti + '</b></div><div>Alpa<b>' + r.alpa + '</b></div></div></div>'; }).join('');
    return head + flt + kp + ch + (rows.length ? '<div class="cards-m" data-mc style="margin-bottom:12px">' + cd + '</div><div class="card tcard"><div class="tw hide-m"><table class="tbl"><thead><tr><th>Nama</th><th>Divisi</th><th class="num">Hadir</th><th class="num">Terlambat</th><th class="num">Izin</th><th class="num">Sakit</th><th class="num">Cuti</th><th class="num">Alpa</th><th class="num">S1 / Mid / S2</th><th>% Kehadiran</th></tr></thead><tbody>' + tb + '</tbody></table></div>' + pager(rows.length, 'rkPg', 10) + '</div>' : '<div class="card">' + empty('Tidak ada data untuk filter ini.', 'users') + '</div>');
  },
  mount: function () {
    var d = S.rk[rkKey(rkParams())]; if (!d) return;
    mkChart('ch-rb', { type: 'bar', data: { labels: d.bars.map(function (x) { return x.l; }), datasets: [{ label: '% Kehadiran', data: d.bars.map(function (x) { return x.v; }), backgroundColor: css('--primary'), borderRadius: 6, maxBarThickness: 28 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, max: 100, ticks: { callback: function (v) { return v + '%'; } } }, x: { grid: { display: false } } } } });
    var dn = d.donut; mkChart('ch-rd', { type: 'doughnut', data: { labels: ['Hadir', 'Terlambat', 'Izin/Sakit', 'Cuti', 'Alpa'], datasets: [{ data: [dn.hadir, dn.terlambat, dn.izin, dn.cuti, dn.alpa], backgroundColor: [COL.hadir, COL.late, COL.izin, COL.cuti, COL.alpa], borderWidth: 0 }] }, options: { cutout: '68%', plugins: { legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 8 } } } } });
  },
  load: function () {
    var p = rkParams(), k = rkKey(p); if (S.rk[k]) return;
    api('rekap', p).then(function (r) { if (r.success) { S.rk[k] = r.data; if (S.page === 'laporan' && rkKey(rkParams()) === k) rerender(); } else toast(r.message, 'bad'); });
  }
};

/* ═════════ DATA KARYAWAN ═════════ */
function karFiltered() {
  var q = (S.ui.kq || '').toLowerCase(), pr = S.ui.kPeran || '', st = S.ui.kStat || '', dv = S.ui.kDiv || '';
  return (S.b.karyawan || []).filter(function (k) { return (!q || k.nama.toLowerCase().indexOf(q) >= 0 || k.email.indexOf(q) >= 0 || (k.jabatan || '').toLowerCase().indexOf(q) >= 0) && (!pr || k.peran === pr) && (!st || (st === 'Aktif') === k.aktif) && (!dv || k.divisi === dv) && (!S.ui.kKon || (k.aktif && k.kon && KON_F[S.ui.kKon] && KON_F[S.ui.kKon](k.kon, k))); });
}
V.karyawan = {
  html: function () {
    var all = S.b.karyawan; if (!all) return '<div class="ph"><h1>Data Karyawan</h1></div>' + skel(6);
    var list = karFiltered(), pr = slice(list, 'kPg', 10), divs = Array.from(new Set(all.map(function (k) { return k.divisi; }).filter(Boolean))).sort();
    var sel = function (id, lbl, opts, cur) { return '<select class="inp" data-ch="' + id + '" aria-label="' + lbl + '"><option value="">' + lbl + '</option>' + opts.map(function (o) { return '<option' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'; };
    var tb = pr.map(function (k) { return '<tr><td><div class="lr">' + av(k.ini, k.nama, 'sm') + '<div class="t"><b>' + esc(k.nama) + '</b><span>' + esc(k.email) + '</span></div>' + (k.aktif ? '' : pill('Nonaktif')) + '</div></td><td>' + ketKontrak(k) + '</td><td>' + esc(k.jabatan) + '<small class="muted" style="display:block">' + esc(k.divisi) + '</small></td><td>' + (esc(k.atasanNama) || '-') + '</td><td><span class="tag">' + k.peran + '</span></td><td class="num">' + k.sisa + '/' + k.jatah + (k.cutiAktif === null ? '<small style="display:block;color:var(--st-no);white-space:nowrap">Tgl. bergabung kosong</small>' : k.cutiAktif > today() ? '<small class="muted" style="display:block;white-space:nowrap">Aktif ' + fTgl(k.cutiAktif) + '</small>' : '') + '</td><td><div style="display:flex;gap:6px;justify-content:flex-end;align-items:center"><button class="btn sm" data-a="kontrak" data-id="' + k.id + '">Kontrak</button><button class="iconbtn" data-a="kedit" data-id="' + k.id + '" aria-label="Ubah ' + esc(k.nama) + '">' + ic('pencil') + '</button></div></td></tr>'; }).join('');
    var cd = pr.map(function (k) { return '<div class="mcard"><div class="h"><div class="lr">' + av(k.ini, k.nama, 'sm') + '<div class="t"><b>' + esc(k.nama) + '</b><span class="muted" style="font-size:12px;font-weight:400">' + esc(k.jabatan) + '</span></div></div>' + pill(k.aktif ? 'Aktif' : 'Nonaktif') + '</div><div class="b2"><div>' + esc(k.divisi) + '<b>' + k.peran + '</b>' + ketKontrak(k) + '</div><button class="btn sm" data-a="kontrak" data-id="' + k.id + '">Kontrak</button><button class="btn sm" data-a="kedit" data-id="' + k.id + '">' + ic('pencil') + 'Ubah</button></div></div>'; }).join('');
    return '<div class="ph"><div><h1>Data Karyawan</h1><div class="sub">' + all.length + ' karyawan terdaftar · ' + all.filter(function (k) { return k.aktif; }).length + ' aktif</div></div><div class="acts"><button class="btn pri lg" data-a="kadd">' + ic('plus') + 'Tambah Karyawan</button></div></div>' +
      '<div class="card fbar"><div class="search2">' + ic('search') + '<input class="inp" id="kq" data-in="kq" placeholder="Cari nama, email, atau jabatan…" value="' + esc(S.ui.kq || '') + '" aria-label="Cari karyawan"></div>' + sel('kdiv', 'Semua Divisi', divs, S.ui.kDiv) + sel('kperan', 'Semua Peran', ['Admin', 'Atasan', 'Karyawan'], S.ui.kPeran) + sel('kstat', 'Semua Status', ['Aktif', 'Nonaktif'], S.ui.kStat) + '</div>' + chipKontrak(all) +
      (list.length ? '<div class="cards-m" data-mc style="margin-bottom:12px">' + cd + '</div><div class="card tcard"><div class="tw hide-m"><table class="tbl"><thead><tr><th>Karyawan</th><th>Status Kerja</th><th>Jabatan</th><th>Atasan</th><th>Peran</th><th class="num">Sisa/Jatah Cuti</th><th></th></tr></thead><tbody>' + tb + '</tbody></table></div>' + pager(list.length, 'kPg', 10) + '</div>' : '<div class="card">' + empty('Tidak ada karyawan yang cocok.', 'users') + '</div>');
  },
  load: function () { bg('kar', 'karyawan', {}, function (x) { S.b.karyawan = x.list; }, 'karyawan', 30000); }
};
V.karForm = {
  html: function () {
    var k = S.ui.kf || {}, edit = !!k.id, all = S.b.karyawan || [], divs = Array.from(new Set(all.map(function (x) { return x.divisi; }).filter(Boolean))).sort();
    var atasan = all.filter(function (x) { return x.aktif && (x.peran === 'Atasan' || x.peran === 'Admin') && x.id !== k.id; });
    return '<button class="back" data-a="go" data-p="karyawan">' + ic('arrow-l') + 'Kembali</button><div class="ph"><div><h1>' + (edit ? 'Ubah Karyawan' : 'Tambah Karyawan') + '</h1><div class="sub">' + (edit ? 'Perbarui data, peran, dan status akses.' : 'Karyawan hanya dapat login dengan Gmail yang terdaftar di sini.') + '</div></div></div>' +
      '<form id="f-kar" class="card" style="max-width:820px;display:grid;gap:18px" novalidate><div class="grid2"><div class="fld"><label for="k-nama">Nama Lengkap<span class="req">*</span></label><input class="inp" id="k-nama" maxlength="80" value="' + esc(k.nama || '') + '" required></div><div class="fld"><label for="k-kode">Kode Karyawan <span class="opt">(opsional)</span></label><input class="inp" id="k-kode" maxlength="15" placeholder="mis. WAI2" value="' + esc(k.kode || '') + '"></div>' +
      '</div><div>' + '<div class="fld"><label for="k-email">Email Gmail<span class="req">*</span></label><input class="inp" id="k-email" type="email" value="' + esc(k.email || '') + '" placeholder="nama@gmail.com" required><div class="err hidden" id="k-eerr">' + ic('alert-c') + 'Harus berupa alamat @gmail.com</div></div></div>' +
      '<div class="grid2"><div class="fld"><label for="k-jab">Jabatan<span class="req">*</span></label><input class="inp" id="k-jab" value="' + esc(k.jabatan || '') + '" required></div><div class="fld"><label for="k-div">Divisi<span class="req">*</span></label><input class="inp" id="k-div" list="dl-div" value="' + esc(k.divisi || '') + '" required><datalist id="dl-div">' + divs.map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist></div></div>' +
      '<div class="grid2"><div class="fld"><label for="k-atasan">Atasan Langsung</label><select class="inp" id="k-atasan"><option value="">— Tidak ada —</option>' + atasan.map(function (a) { return '<option value="' + esc(a.email) + '"' + (a.email === k.atasan ? ' selected' : '') + '>' + esc(a.nama) + ' (' + a.peran + ')</option>'; }).join('') + '</select></div>' +
      '<div class="fld"><label for="k-peran">Peran<span class="req">*</span></label><select class="inp" id="k-peran">' + ['Karyawan', 'Atasan', 'Admin'].map(function (r) { return '<option' + (r === (k.peran || 'Karyawan') ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="grid2"><div class="fld"><label for="k-jatah">Jatah Cuti Tahunan (hari)</label><input class="inp" id="k-jatah" type="number" min="0" max="365" value="' + (k.jatah != null ? k.jatah : S.b.cfg.jatahCuti) + '"></div><div class="fld"><label for="k-gabung">Tanggal Bergabung<span class="req">*</span></label><input class="inp" id="k-gabung" type="date" value="' + esc(k.gabung || '') + '"><span class="muted" style="font-size:12px">Isi tanggal mulai kerja sebenarnya. Dipakai untuk masa kerja cuti dan gaji prorata.</span></div></div>' +
      '<div class="tg"><div><b>Akun aktif</b><p>Karyawan nonaktif tidak dapat login dan sesinya langsung berakhir.</p></div><button type="button" class="sw' + (k.aktif !== false ? ' on' : '') + '" id="k-aktif" role="switch" aria-checked="' + (k.aktif !== false) + '" aria-label="Akun aktif" data-a="swk"></button></div>' +
      '<div class="tg"><div><b>Dapat lembur</b><p>Matikan untuk jabatan tanpa uang lembur. Check-out lewat jam kerja tidak akan dicatat sebagai lembur.</p></div><button type="button" class="sw' + (k.lem !== false ? ' on' : '') + '" id="k-lem" role="switch" aria-checked="' + (k.lem !== false) + '" aria-label="Dapat lembur" data-a="swk"></button></div>' +
      '<div style="display:flex;gap:12px;justify-content:flex-end;flex-wrap:wrap"><button type="button" class="btn" data-a="go" data-p="karyawan">Batal</button><button class="btn pri lg" type="submit" id="k-sub">' + ic('check') + 'Simpan</button></div></form>';
  }
};
FORMS['f-kar'] = function () {
  var k = S.ui.kf || {}, email = $('#k-email').value.trim().toLowerCase(), act = $('#k-aktif').classList.contains('on');
  if (!/^[a-z0-9._%+\-]+@gmail\.com$/.test(email)) { $('#k-email').classList.add('bad'); $('#k-eerr').classList.remove('hidden'); $('#k-email').focus(); return toast('Email harus berupa Gmail.', 'bad'); }
  var d = { id: k.id || '', nama: $('#k-nama').value.trim(), kode: $('#k-kode').value.trim(), email: email, jabatan: $('#k-jab').value.trim(), divisi: $('#k-div').value.trim(), atasan: $('#k-atasan').value, peran: $('#k-peran').value, jatah: $('#k-jatah').value, gabung: $('#k-gabung').value, aktif: act, lem: $('#k-lem').classList.contains('on') };
  if (!d.nama || !d.jabatan || !d.divisi) return toast('Nama, jabatan, dan divisi wajib diisi.', 'bad');
  if (!d.gabung) { $('#k-gabung').focus(); return toast('Tanggal bergabung wajib diisi.', 'bad'); }
  var btn = $('#k-sub'); busy(btn, true, 'Menyimpan…');
  api('karyawanSave', d).then(function (r) {
    busy(btn, false); if (!r.success) return toast(r.message, 'bad', 5000);
    S.b.karyawan = r.data.list; S.b.lembur = null; S.fetched.lembur = 0; if (d.id === S.b.me.id && S.b.me.lem !== d.lem) { S.b.me.lem = d.lem; S.ui.lemTab = ''; S.ui.kf = null; if (!d.lem) S.b.lem = { isi: 0, setuju: (S.b.lem || {}).setuju || 0 }; buildShell(); } basiPay(); if (S.b.pay) { S.b.pay = null; V.payroll.load(); } S.rk = {}; S.tim = {}; S.fetched.dt = 0; S.ui.kf = null; toast(d.id ? 'Data karyawan diperbarui.' : 'Karyawan ditambahkan.', 'ok'); go('karyawan');
  });
};

/* ═════════ PENGATURAN ═════════ */
function setDraft() { return S.ui.sd = S.ui.sd || JSON.parse(JSON.stringify(S.b.settings.cfg)); }
function capJam() { var d = setDraft(), g = function (id) { var e = document.getElementById(id); return e ? e.value : null; }; ['jamMasuk', 'jamPulang', 's1Masuk', 's1Pulang', 's2Masuk', 's2Pulang', 'liburMinggu', 'toleransi', 'jatahCuti', 'masaCuti', 'revHari', 'revMaks', 'lokasiLat', 'lokasiLng', 'lokasiRadius'].forEach(function (f) { var v = g('s-' + f); if (v !== null) d[f] = v; }); }
function pvMock(kind) { var l = S.ui.logoPend ? S.ui.logoPend.url : S.brand.logo; return l ? '<img src="' + l + '" alt="">' : '<span class="logo-mark">' + ic('leaf') + '</span>'; }
V.pengaturan = {
  html: function () {
    var st = S.b.settings; if (!st) return '<div class="ph"><h1>Pengaturan</h1></div>' + skel(6);
    var tab = S.ui.setTab || 'identitas', tabs = [['identitas', 'Identitas Perusahaan', 'building'], ['jam', 'Jam Kerja & Cuti', 'clock'], ['libur', 'Hari Libur', 'cal'], ['email', 'Email HRD', 'mail'], ['backup', 'Backup Data', 'download']];
    var nav = '<div class="card subnav" role="tablist">' + tabs.map(function (t) { return '<button class="' + (t[0] === tab ? 'on' : '') + '" data-a="stab" data-v="' + t[0] + '" role="tab">' + ic(t[2]) + t[1].replace('&', '&amp;') + '</button>'; }).join('') + '</div>';
    return '<div class="ph"><div><h1>Pengaturan</h1><div class="sub">Kelola identitas, aturan kerja, dan hari libur perusahaan</div></div></div><div class="setgrid">' + nav + '<div>' + (tab === 'identitas' ? setIdent(st) : tab === 'jam' ? setJam(st) : tab === 'email' ? setEmail() : tab === 'backup' ? setBackup(st) : setLibur(st)) + '</div></div>';
  },
  load: function () { bg('set', 'settings', {}, function (x) { S.b.settings = x; if (!S.ui.sd) { } }, 'pengaturan', 60000); }
};
function setIdent(st) {
  var pend = S.ui.logoPend, has = st.logo.has || !!S.brand.logo, cur = pend ? pend.url : S.brand.logo;
  return '<div class="card" style="margin-bottom:24px"><div class="sec-t"><h3>Nama Perusahaan</h3></div><form id="f-nama" style="display:flex;gap:12px;margin-top:14px;flex-wrap:wrap"><input class="inp" id="s-nama" maxlength="80" value="' + esc(S.b.cfg.namaPerusahaan) + '" aria-label="Nama perusahaan" style="flex:1;min-width:220px" required><button class="btn pri" type="submit">Simpan</button></form></div>' +
    '<div class="card"><div class="sec-t"><h3>Logo Perusahaan</h3></div><p class="muted" style="margin:6px 0 16px">Format PNG, JPG, atau SVG · maksimal 500 KB. Logo tampil di header, halaman login, dan laporan PDF.</p>' +
    '<div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap;margin-bottom:18px"><div class="checker">' + (cur ? '<img src="' + cur + '" alt="Logo saat ini">' : '<span class="muted">Belum ada logo (memakai ikon default)</span>') + '</div><div style="display:flex;gap:10px;flex-wrap:wrap">' +
    '<button class="btn" data-a="pickLogo">' + ic('upload') + 'Pilih Logo</button>' + (pend ? '<button class="btn pri" data-a="saveLogo" id="b-savelogo">' + ic('check') + 'Simpan Logo</button><button class="btn" data-a="cancelLogo">Batal</button>' : '') + (has && !pend ? '<button class="btn dng" data-a="resetLogo">' + ic('trash') + 'Kembalikan ke Default</button>' : '') + '</div><input type="file" id="s-logo" class="hidden" accept="image/png,image/jpeg,image/svg+xml"></div>' +
    (st.logo.updated ? '<div class="muted" style="font-size:12px;margin-bottom:16px">Terakhir diubah ' + esc(st.logo.updated) + (st.logo.by ? ' oleh ' + esc(st.logo.by) : '') + '</div>' : '') +
    '<div class="sec" style="font-size:12px;font-weight:600;color:var(--muted);margin-bottom:8px">PRATINJAU</div><div class="pvs"><div class="pv"><div class="mock">' + pvMock() + '<b style="font-size:11px">' + (cur ? '' : esc(S.b.cfg.namaPerusahaan).slice(0, 14)) + '</b></div>Header</div><div class="pv"><div class="mock">' + pvMock() + '</div>Halaman Login</div><div class="pv"><div class="mock" style="justify-content:space-between">' + pvMock() + '<span style="font-size:10px;color:var(--muted)">Laporan</span></div>Laporan PDF</div></div></div>';
}
function jam2(p, l, d) { return '<div class="grid2"><div class="fld"><label for="s-' + p + 'Masuk">' + l + ' Masuk</label><input class="inp" type="time" id="s-' + p + 'Masuk" value="' + esc(d[p + 'Masuk']) + '" required></div><div class="fld"><label for="s-' + p + 'Pulang">' + l + ' Pulang</label><input class="inp" type="time" id="s-' + p + 'Pulang" value="' + esc(d[p + 'Pulang']) + '" required></div></div>'; }
function setJam(st) {
  var d = setDraft(), h = '<div class="card" style="margin-bottom:24px"><div class="sec-t"><h3>Jam Kerja &amp; Cuti</h3></div><form id="f-jam" style="display:grid;gap:18px;margin-top:14px" novalidate>' +
    '<div class="tg"><div><b>Mode shift</b><p>Karyawan memilih Shift 1, Middle, atau Shift 2 saat check-in. Kerja setiap hari dengan libur bergilir.</p></div><button type="button" class="sw' + (d.modeShift ? ' on' : '') + '" role="switch" aria-checked="' + !!d.modeShift + '" aria-label="Mode shift" data-a="swset" data-f="modeShift"></button></div>' +
    (d.modeShift ? jam2('s1', 'Shift 1', d) + jam2('s2', 'Shift 2', d) + '<div class="banner info">' + ic('info') + '<span>Middle tidak punya jam tetap: mengikuti jam datang karyawan dan tidak pernah tercatat terlambat.</span></div><div class="fld"><label for="s-liburMinggu">Libur bergilir (hari per minggu)</label><input class="inp" type="number" min="0" max="6" id="s-liburMinggu" value="' + esc(d.liburMinggu) + '"><span class="muted" style="font-size:12px">Hari kosong melebihi jumlah ini dalam satu pekan (Sabtu–Jumat) dihitung Tidak Hadir. Yang masuk di hari liburnya mendapat libur pengganti pekan berikutnya.</span></div>' : '<div class="grid2"><div class="fld"><label for="s-jamMasuk">Jam Masuk</label><input class="inp" type="time" id="s-jamMasuk" value="' + esc(d.jamMasuk) + '" required></div><div class="fld"><label for="s-jamPulang">Jam Pulang</label><input class="inp" type="time" id="s-jamPulang" value="' + esc(d.jamPulang) + '" required></div></div>') +
    '<div class="grid2"><div class="fld"><label for="s-toleransi">Toleransi Terlambat (menit)</label><input class="inp" type="number" min="0" max="120" id="s-toleransi" value="' + esc(d.toleransi) + '"></div><div class="fld"><label for="s-jatahCuti">Jatah Cuti Tahunan Default (hari)</label><input class="inp" type="number" min="0" max="365" id="s-jatahCuti" value="' + esc(d.jatahCuti) + '"></div></div><div class="fld"><label for="s-masaCuti">Cuti tahunan aktif setelah masa kerja (bulan)</label><input class="inp" type="number" min="0" max="60" id="s-masaCuti" value="' + esc(d.masaCuti) + '"><span class="muted" style="font-size:12px">Dihitung dari Tanggal Bergabung. Isi 0 bila tanpa syarat. Cuti Sakit dan Izin Penting tidak terpengaruh.</span></div><div class="grid2"><div class="fld"><label for="s-revHari">Revisi absen (hari ke belakang)</label><input class="inp" type="number" min="0" max="60" id="s-revHari" value="' + esc(d.revHari) + '"></div><div class="fld"><label for="s-revMaks">Maksimal lupa absen (kali per bulan)</label><input class="inp" type="number" min="0" max="31" id="s-revMaks" value="' + esc(d.revMaks) + '"></div></div>' +
    '<div class="tg"><div><b>Validasi lokasi absensi</b><p>Karyawan hanya dapat check-in/out di dalam radius kantor. Akurasi lokasi browser tidak 100% dan bukan bukti mutlak.</p></div><button type="button" class="sw' + (d.lokasiAktif ? ' on' : '') + '" role="switch" aria-checked="' + !!d.lokasiAktif + '" aria-label="Validasi lokasi" data-a="swset" data-f="lokasiAktif"></button></div>' +
    (d.lokasiAktif ? '<div class="grid2"><div class="fld"><label for="s-lokasiLat">Latitude kantor</label><input class="inp" id="s-lokasiLat" inputmode="decimal" value="' + esc(d.lokasiLat) + '"></div><div class="fld"><label for="s-lokasiLng">Longitude kantor</label><input class="inp" id="s-lokasiLng" inputmode="decimal" value="' + esc(d.lokasiLng) + '"></div></div><div class="grid2"><div class="fld"><label for="s-lokasiRadius">Radius (meter)</label><input class="inp" type="number" min="20" max="5000" id="s-lokasiRadius" value="' + esc(d.lokasiRadius) + '"></div><div class="fld"><label>&nbsp;</label><button type="button" class="btn" data-a="myloc">' + ic('pin') + 'Gunakan lokasi saya</button></div></div>' : '') +
    '<div class="tg"><div><b>Notifikasi email</b><p>Kirim email saat ada pengajuan cuti dan keputusannya.</p></div><button type="button" class="sw' + (d.notifEmail ? ' on' : '') + '" role="switch" aria-checked="' + !!d.notifEmail + '" aria-label="Notifikasi email" data-a="swset" data-f="notifEmail"></button></div>' +
    '<div class="tg"><div><b>Rekap harian ke Admin</b><p>Ringkasan kehadiran dikirim ke email Admin setiap hari kerja sore hari.</p></div><button type="button" class="sw' + (d.rekapHarian ? ' on' : '') + '" role="switch" aria-checked="' + !!d.rekapHarian + '" aria-label="Rekap harian" data-a="swset" data-f="rekapHarian"></button></div>' +
    '<div style="display:flex;justify-content:flex-end"><button class="btn pri lg" type="submit" id="s-sub">' + ic('check') + 'Simpan Pengaturan</button></div></form></div>';
  return h;
}
/* ── Email HRD: satu alamat untuk menerima dan mengirim ── */
function setEmail() {
  var d = S.ui.sh; if (!d) { if (!S.ui.shm) { S.ui.shm = 1; api('surel').then(function (r) { S.ui.shm = 0; if (!r.success) return toast(r.message, 'bad'); S.ui.sh = Object.assign({ kunci: '', simpan: r.data }, r.data); if (S.page === 'pengaturan') rerender(); }); } return skel(3); }
  var s = d.simpan, I = function (k, l, a, o) { return '<div class="fld"><label for="sh-' + k + '">' + l + '</label><input class="inp" id="sh-' + k + '" data-in="surelisi" data-f="' + k + '" value="' + esc(d[k]) + '" autocomplete="off" ' + a + '><span class="muted" style="font-size:12px">' + o + '</span></div>'; };
  return '<div class="card" style="margin-bottom:24px"><h3>Email HRD</h3><p class="muted" style="margin:6px 0 16px">Satu alamat untuk semua urusan HRD, terpisah dari email pribadi.</p>' +
    (s.galat ? '<div class="banner bad" style="margin-bottom:16px">' + ic('alert-c') + '<span>Pengiriman lewat email HRD gagal pada ' + esc(s.galat.waktu.slice(0, 16)) + '. Email dikirim lewat akun aplikasi. Penyebab: ' + esc(s.galat.pesan) + '</span></div>' : '') +
    '<div class="rl" style="border:0;padding:0 0 8px"><span>Pemberitahuan HRD masuk ke</span><b>' + (esc(s.email) || 'email tiap Admin') + '</b></div><div class="rl" style="border:0;padding:0 0 16px"><span>Email dikirim dari</span><b>' + (s.url ? esc(s.email) : 'akun aplikasi') + '</b></div>' +
    '<form id="f-surel" style="display:grid;gap:18px" novalidate>' + I('email', 'Alamat Email HRD', 'type="email" placeholder="hrd.namausaha@gmail.com"', 'Pengajuan cuti, lembur, kontrak, rekap, dan pengingat untuk HRD masuk ke sini. Kosongkan untuk kembali ke email tiap Admin.') +
    I('url', 'Alamat skrip Pengirim <span class="opt">(opsional)</span>', 'inputmode="url" placeholder="https://script.google.com/macros/s/…/exec"', 'Isi ini supaya email juga dikirim dari alamat HRD.') + I('kunci', 'Kunci Pengirim', 'type="password" placeholder="' + (s.url ? 'Sudah tersimpan' : 'Tempel KUNCI dari Log') + '"', 'Hanya disimpan di server dan tidak ditampilkan lagi.') +
    '<div class="tg"><div><b>Slip gaji dan laporan owner juga lewat email HRD</b><p>Salinannya tersimpan di folder Terkirim email HRD. Nyalakan hanya kalau yang memegang email itu boleh melihat gaji.</p></div><button type="button" class="sw' + (d.gaji ? ' on' : '') + '" role="switch" aria-checked="' + !!d.gaji + '" aria-label="Slip gaji lewat email HRD" data-a="surelgaji"></button></div>' +
    '<div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap"><button type="button" class="btn" data-a="surelcoba">Kirim Contoh</button><button class="btn pri" type="submit">' + ic('check') + 'Simpan</button></div></form></div>';
}
INP.surelisi = function (el) { S.ui.sh[el.getAttribute('data-f')] = el.value; };
ACT.surelgaji = function () { S.ui.sh.gaji = !S.ui.sh.gaji; rerender(); };
FORMS['f-surel'] = function (f) { var b = $('button[type=submit]', f), d = S.ui.sh; busy(b, true, d.url.trim() ? 'Menyambungkan…' : 'Menyimpan…'); api('surelSave', { email: d.email, url: d.url, kunci: d.kunci, gaji: d.gaji }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 8000); S.ui.sh = Object.assign({ kunci: '', simpan: r.data }, r.data); rerender(); toast(r.data.url ? 'Tersambung. Email sekarang dikirim dari ' + r.data.email + '.' : 'Email HRD disimpan.', 'ok', 5000); }); };
function setBackup(st) {
  var b = st.backup || {}, tg = function (w) { return fTgl(w.slice(0, 10), true) + ', ' + w.slice(11, 16); };
  return '<div class="card" style="display:grid;gap:18px"><div><h3>Backup Data</h3><p class="muted" style="margin:6px 0 0">Data absensi, cuti, karyawan, dan payroll disalin otomatis seminggu sekali ke Google Drive pemilik aplikasi. 8 salinan terakhir disimpan.</p></div>' +
    (b.waktu && !b.ok ? '<div class="banner bad">' + ic('alert-c') + '<span>Backup ' + tg(b.waktu) + ' gagal. ' + esc(b.pesan) + '</span></div>' : '') +
    '<div class="rl" style="border:0;padding:0"><span>Backup terakhir yang berhasil</span><b>' + (b.terakhirOk ? tg(b.terakhirOk) : 'Belum pernah') + '</b></div>' +
    '<div style="text-align:right"><button class="btn pri" data-a="backup">' + ic('download') + 'Backup Sekarang</button></div></div>';
}
ACT.backup = function (el) { busy(el, true, 'Menyalin…'); api('backup').then(function (r) { busy(el, false); if (!r.success) { S.fetched.set = 0; V.pengaturan.load(); return toast(r.message, 'bad', 6000); } S.b.settings.backup = r.data.backup; if (S.page === 'pengaturan') rerender(); toast('Backup selesai. Salinannya ada di Google Drive.', 'ok'); }); };
function setLibur(st) {
  var rows = st.libur.map(function (h) { return '<tr><td><b>' + fTgl(h.tanggal, true) + '</b></td><td>' + esc(h.ket) + '</td><td style="white-space:nowrap;text-align:right"><button class="iconbtn" data-a="libedit" data-t="' + h.tanggal + '" aria-label="Ubah ' + esc(h.ket) + '">' + ic('pencil') + '</button><button class="iconbtn" data-a="libdel" data-t="' + h.tanggal + '" aria-label="Hapus ' + esc(h.ket) + '">' + ic('trash') + '</button></td></tr>'; }).join('');
  return '<div class="card" style="margin-bottom:24px"><div class="sec-t"><h3>Tambah Hari Libur</h3></div><form id="f-libur" style="display:flex;gap:12px;margin-top:14px;flex-wrap:wrap;align-items:flex-end"><div class="fld"><label for="l-t">Tanggal</label><input class="inp" type="date" id="l-t" required></div><div class="fld" style="flex:1;min-width:200px"><label for="l-k">Keterangan</label><input class="inp" id="l-k" maxlength="80" placeholder="mis. Hari Raya Natal" required></div><button class="btn pri" type="submit">' + ic('plus') + 'Tambah</button></form></div>' +
    '<div class="card tcard"><div style="padding:20px 20px 4px"><h3>Daftar Hari Libur (' + st.libur.length + ')</h3></div>' + (rows ? '<div class="tw"><table class="tbl keep"><thead><tr><th>Tanggal</th><th>Keterangan</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : empty('Belum ada hari libur.', 'cal')) + '</div>';
}
function applySettings(x) { S.b.settings = x.settings || S.b.settings; if (x.cfg) S.b.cfg = x.cfg; S.ui.sd = null; S.b.libur = S.b.settings.libur.map(function (h) { return h.tanggal; }); }
FORMS['f-nama'] = function (form) { var n = $('#s-nama').value.trim(), b = $('button', form); busy(b, true, 'Menyimpan…'); api('companySave', { nama: n }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad'); applySettings(r.data); S.brand.nama = S.b.cfg.namaPerusahaan; buildShell(); render(); toast('Nama perusahaan disimpan.', 'ok'); }); };
FORMS['f-jam'] = function () {
  capJam(); var d = setDraft(), btn = $('#s-sub'), p = { modeShift: !!d.modeShift, s1Masuk: d.s1Masuk, s1Pulang: d.s1Pulang, s2Masuk: d.s2Masuk, s2Pulang: d.s2Pulang, liburMinggu: d.liburMinggu, jamMasuk: d.jamMasuk, jamPulang: d.jamPulang, toleransi: d.toleransi, jatahCuti: d.jatahCuti, masaCuti: d.masaCuti, revHari: d.revHari, revMaks: d.revMaks, lokasiAktif: !!d.lokasiAktif, notifEmail: !!d.notifEmail, rekapHarian: !!d.rekapHarian };
  if (d.lokasiAktif) { p.lokasiLat = d.lokasiLat; p.lokasiLng = d.lokasiLng; p.lokasiRadius = d.lokasiRadius; }
  busy(btn, true, 'Menyimpan…'); api('settingsSave', p).then(function (r) { busy(btn, false); if (!r.success) return toast(r.message, 'bad', 5000); applySettings(r.data); S.fetched.dt = 0; S.fetched.dm = 0; S.abs = {}; S.tim = {}; S.rk = {}; rerender(); toast('Pengaturan disimpan.', 'ok'); });
};
FORMS['f-libur'] = function (form) {
  var t = $('#l-t').value, k = $('#l-k').value.trim(); if (!t || !k) return toast('Tanggal dan keterangan wajib diisi.', 'bad');
  var st = S.b.settings, snap = JSON.stringify(st.libur); st.libur.push({ tanggal: t, ket: k }); st.libur.sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : 1; }); rerender();
  api('liburSave', { tanggal: t, ket: k }).then(function (r) { if (!r.success) { st.libur = JSON.parse(snap); rerender(); return toast(r.message, 'bad'); } st.libur = r.data.libur; S.b.libur = r.data.libur.map(function (h) { return h.tanggal; }); S.rk = {}; rerender(); toast('Hari libur ditambahkan.', 'ok'); });
};
function libEdit(t) {
  var h = S.b.settings.libur.filter(function (x) { return x.tanggal === t; })[0]; if (!h) return;
  modal(mHead('Ubah hari libur') + '<form id="f-libedit" data-old="' + t + '"><div class="mb" style="display:grid;gap:14px"><div class="fld"><label for="le-t">Tanggal</label><input class="inp" type="date" id="le-t" value="' + t + '" required></div><div class="fld"><label for="le-k">Keterangan</label><input class="inp" id="le-k" maxlength="80" value="' + esc(h.ket) + '" required></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>');
}
FORMS['f-libedit'] = function (form) {
  var old = form.getAttribute('data-old'), t = $('#le-t').value, k = $('#le-k').value.trim(); if (!t || !k) return toast('Lengkapi isian.', 'bad');
  api('liburSave', { tanggal: t, ket: k, old: old }).then(function (r) { if (!r.success) return toast(r.message, 'bad'); closeModal(); S.b.settings.libur = r.data.libur; S.b.libur = r.data.libur.map(function (h) { return h.tanggal; }); S.rk = {}; rerender(); toast('Hari libur diperbarui.', 'ok'); });
};
CHG['s-logo'] = function (el) {
  var f = el.files[0]; if (!f) return; var okT = ['image/png', 'image/jpeg', 'image/svg+xml'];
  if (okT.indexOf(f.type) < 0) { el.value = ''; return toast('Format logo harus PNG, JPG, atau SVG.', 'bad'); }
  readFile(f, 500 * 1024).then(function (b64) { S.ui.logoPend = { name: f.name, mime: f.type, b64: b64, url: 'data:' + f.type + ';base64,' + b64 }; rerender(); }, function (m) { el.value = ''; toast(m.indexOf('KB') >= 0 ? 'Ukuran file melebihi 500 KB.' : m, 'bad'); });
};
/* ═════════ PAYROLL (hanya pengguna berizin) & SLIP GAJI ═════════ */
function rp(n) { n = Math.round(+n || 0); return (n < 0 ? '−' : '') + 'Rp ' + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function ribu(v) { var s = String(v == null ? '' : v).replace(/\D/g, '').replace(/^0+(?=\d)/, ''); return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function angka(id) { return +String($('#' + id).value).replace(/\D/g, '') || 0; }
INP.rp = function (el) { var e = el.value.length - el.selectionEnd; el.value = ribu(el.value); var p = Math.max(0, el.value.length - e); try { el.setSelectionRange(p, p); } catch (x) { } };
function inRp(id, lbl, v, hint) { return '<div class="fld"><label for="' + id + '">' + lbl + '</label><div class="rp"><span>Rp</span><input class="inp" id="' + id + '" data-in="rp" inputmode="numeric" autocomplete="off" value="' + (v ? ribu(v) : '') + '" placeholder="0"></div>' + (hint ? '<span class="muted" style="font-size:12px">' + hint + '</span>' : '') + '</div>'; }
function pay() { return S.b.pay; }
function payU() { return S.ui.py = S.ui.py || { tab: 'proses', tipe: 'Harian', id: {} }; }
function payId() { var u = payU(); return u.id[u.tipe] || (pay() ? pay().cur[u.tipe] : ''); }
function payPer() { return pay() && pay().per[payId()]; }
function payRow(emp) { return payPer().rows.filter(function (r) { return r.emp === emp; })[0]; }
function rentang(p) { return fTgl(p.from) + ' – ' + fTgl(p.to); }
function pasang(p) { pay().per[p.id] = p; Object.keys(pay().opsi).forEach(function (k) { pay().opsi[k].forEach(function (o) { if (o.id === p.id) o.ok = p.ok; }); }); }
function basiPay() { if (pay()) pay().per = {}; S.fetched.pay = 0; if (S.ui.tb) S.ui.tb.d = {}; }
function stKirim(s) { return '<span class="pill ' + ({ Terkirim: 'aktif', Gagal: 'ditolak' }[s] || 'menunggu') + '">' + ({ Belum: 'Belum dikirim' }[s] || s) + '</span>'; }

V.payroll = {
  html: function () {
    var u = payU(), h = '<div class="ph"><div><h1>Payroll</h1><div class="sub">Dihitung otomatis dari absensi · hanya terlihat oleh pengguna berizin</div></div><div class="acts" id="py-acts">' + (u.tab === 'proses' ? payTombol() : u.tab === 'buku' ? bukuTombol() : '') + '</div></div>' +
      '<div class="seg green pytabs" role="tablist" style="margin-bottom:20px">' + [['proses', 'Proses Gaji'], ['buku', 'Tutup Buku'], ['gaji', 'Data Gaji'], ['atur', 'Aturan & Akses']].map(function (t) { return '<button role="tab" class="' + (u.tab === t[0] ? 'on' : '') + '" data-a="pytab" data-v="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>';
    if (!pay()) return h + skel(6);
    return h + (u.tab === 'proses' ? payProses() : u.tab === 'buku' ? payBuku() : u.tab === 'gaji' ? payGaji() : payAtur());
  },
  load: function () {
    if (!pay()) return bg('pay', 'payInit', {}, function (x) { S.b.pay = x; }, 'payroll', 0).then(function () { if (S.b && !pay()) toast('Data payroll gagal dimuat. Buka lagi menunya.', 'bad'); });
    if (payU().tab === 'buku') return bukuMuat();
    var id = payId(), p = payPer(); if (p && Date.now() - (p._t || 0) < 20000) return;
    api('payPeriode', { id: id }).then(function (r) { if (!r.success) return toast(r.message, 'bad'); r.data._t = Date.now(); if (!S.b || !pay() || S.ui.kirim) return; pasang(r.data); if (S.page === 'payroll' && payU().tab === 'proses' && payId() === id) rerender(); });
  }
};
function payTombol() {
  var p = payPer(); if (!p) return ''; var b = '<button class="btn" data-a="pyxl"' + (p.rows.length ? '' : ' disabled') + '>' + ic('table') + 'Excel</button><button class="btn" data-a="pylap"' + (p.rows.length ? '' : ' disabled') + '>' + ic('file') + 'Laporan</button>';
  if (!p.ok) return b + '<button class="btn pri" data-a="pyok"' + (p.siap && p.rows.length ? '' : ' disabled') + '>' + ic('check') + 'Setujui &amp; Kirim Slip</button>';
  var n = p.rows.filter(function (r) { return r.kirim !== 'Terkirim'; }).length;
  if (S.ui.kirim) return b + '<button class="btn pri" disabled><span class="spin sm"></span> Mengirim…</button>';
  if (n === p.rows.length) b += '<button class="btn" data-a="pybuka">' + ic('pencil') + 'Buka Kembali</button>';
  return b + (n ? '<button class="btn pri" data-a="pykirim">' + ic('mail') + 'Kirim ' + n + ' Slip</button>' : '');
}
function payProses() {
  var u = payU(), p = payPer(), op = pay().opsi[u.tipe];
  var flt = '<div class="card fbar"><div class="seg" role="tablist">' + ['Harian', 'Bulanan'].map(function (t) { return '<button role="tab" class="' + (u.tipe === t ? 'on' : '') + '" data-a="pytipe" data-v="' + t + '">' + t + '</button>'; }).join('') + '</div><select class="inp" data-ch="pyper" style="min-width:min(100%,290px)" aria-label="Periode gaji">' +
    op.map(function (o) { return '<option value="' + o.id + '"' + (o.id === payId() ? ' selected' : '') + '>' + rentang(o) + (o.ok ? ' ✓' : o.bayar > today() ? ' (berjalan)' : '') + '</option>'; }).join('') + '</select><div class="search2">' + ic('search') + '<input class="inp" id="pyq" data-in="pyq" placeholder="Cari nama…" value="' + esc(S.ui.pyQ || '') + '" aria-label="Cari karyawan"></div></div>';
  if (!p) return flt + skel(6);
  var q = (S.ui.pyQ || '').toLowerCase(), list = p.rows.filter(function (r) { return !q || r.nama.toLowerCase().indexOf(q) >= 0; }), pr = slice(list, 'pyPg', 10), kr = p.rows.filter(function (r) { return r.kirim === 'Terkirim'; }).length, gg = p.rows.filter(function (r) { return r.kirim === 'Gagal'; }).length;
  var ban = p.ok ? '<div class="banner ' + (gg ? 'warn' : 'ok') + '" style="margin-bottom:20px">' + ic(gg ? 'alert-c' : 'lock') + '<span>Disetujui ' + esc(p.oleh) + ' · ' + fTgl(p.waktu.slice(0, 10)) + '. Angka terkunci. Slip terkirim ' + kr + ' dari ' + p.rows.length + (gg ? ', ' + gg + ' gagal' : '') + '. ' + (/^Terkirim/.test(p.lapor) ? 'Laporan sudah dikirim ke owner.' : p.lapor ? 'Laporan ke owner belum terkirim (' + esc(p.lapor.replace('Gagal: ', '')) + ').' : 'Laporan belum dikirim ke owner.') + '</span></div>'
    : p.siap ? '<div class="banner info" style="margin-bottom:20px">' + ic('info') + '<span>Periksa angkanya, lalu setujui. Lembur terisi otomatis dari yang sudah disetujui HRD. Slip belum dikirim sebelum disetujui.</span></div>'
      : '<div class="banner info" style="margin-bottom:20px">' + ic('clock') + '<span>Periode masih berjalan, angka dihitung sampai hari ini. Bisa disetujui mulai ' + fTgl(p.bayar, true) + '.</span></div>';
  if (p.cuti && p.cuti.length) ban += '<div class="banner warn" style="margin-bottom:20px;flex-wrap:wrap">' + ic('alert-c') + '<span style="flex:1;min-width:200px">Ada cuti/sakit yang belum diputuskan pada periode ini: ' + esc(p.cuti.slice(0, 5).join(', ')) + (p.cuti.length > 5 ? ', dan lainnya' : '') + '. Selesaikan dulu supaya tidak terhitung tidak hadir.</span></div>';
  if (p.lembur && p.lembur.length) ban += '<div class="banner warn" style="margin-bottom:20px;flex-wrap:wrap">' + ic('alert-c') + '<span style="flex:1;min-width:200px">Ada lembur yang belum diputuskan: ' + esc(p.lembur.slice(0, 5).join(', ')) + (p.lembur.length > 5 ? ', dan lainnya' : '') + '. Bila disetujui setelah periode ini ditutup, lemburnya dibayar di periode berikutnya.</span></div>';
  var nol = p.ok ? [] : p.rows.filter(function (r) { return r.ses && r.ses.jam && !r.tarif; }).map(function (r) { return r.nama; }); if (nol.length) ban += '<div class="banner warn" style="margin-bottom:20px;flex-wrap:wrap">' + ic('alert-c') + '<span style="flex:1;min-width:200px">Punya jam lembur tetapi tarifnya masih Rp 0: ' + esc(nol.join(', ')) + '.</span><button class="btn sm" data-a="pytab" data-v="gaji">Isi Tarif</button></div>';
  if (p.belum.length) ban += '<div class="banner warn" style="margin-bottom:20px;flex-wrap:wrap">' + ic('alert-c') + '<span style="flex:1;min-width:200px">' + p.belum.length + ' karyawan belum punya data gaji: ' + esc(p.belum.slice(0, 5).join(', ')) + (p.belum.length > 5 ? ', dan lainnya' : '') + '.</span><button class="btn sm" data-a="pytab" data-v="gaji">Isi Data Gaji</button></div>';
  if (p.buku) ban += '<div class="banner info" style="margin-bottom:20px;flex-wrap:wrap">' + ic('file') + '<span style="flex:1;min-width:200px">Minggu ini melewati tutup buku ' + fTgl(p.buku.sd) + '. Dibayar sekali pada ' + fTgl(p.bayar) + ', dibukukan di ' + esc(p.buku.a) + ' ' + rp(p.buku.ja) + ' dan ' + esc(p.buku.b) + ' ' + rp(p.buku.jb) + '.</span><button class="btn sm" data-a="pytab" data-v="buku">Tutup Buku</button></div>';
  var kp = '<div class="g3p"><div class="card stat"><div class="t">Total Dibayar</div><div class="n rpn">' + rp(p.total) + '</div></div><div class="card stat"><div class="t">Karyawan ' + u.tipe + '</div><div class="n rpn">' + p.rows.length + ' <small>orang</small></div></div><div class="card stat"><div class="t">Tanggal Bayar</div><div class="n rpn">' + fTgl(p.bayar) + '</div></div></div>';
  if (!p.rows.length) return flt + ban + '<div class="card">' + empty('Belum ada karyawan ' + u.tipe.toLowerCase() + ' dengan data gaji.', 'users') + '<div style="text-align:center;padding-bottom:24px"><button class="btn pri" data-a="pytab" data-v="gaji">Isi Data Gaji</button></div></div>';
  var btn = function (r) { return '<button class="btn sm" data-a="pydet" data-id="' + r.emp + '">' + (p.ok ? 'Lihat' : 'Periksa') + '</button>'; }, jam = function (r) { return r.ses && r.ses.jam ? String(r.ses.jam).replace('.', ',') + ' j' : '–'; };
  var tb = pr.map(function (r) { return '<tr><td><div class="lr">' + av(r.ini, r.nama, 'sm') + '<div class="t"><b>' + esc(r.nama) + '</b><span>' + esc(r.catatan || r.divisi) + '</span></div></div></td><td class="num">' + r.c.hadir + '</td><td class="num">' + r.off + '</td><td class="num">' + (r.tidak ? '<b style="color:var(--st-no)">' + r.tidak + '</b>' : 0) + '</td><td class="num">' + jam(r) + '</td><td class="uang">' + rp(r.ti) + '</td><td class="uang">' + (r.td ? '−' + rp(r.td) : '–') + '</td><td class="uang"><b>' + rp(r.net) + '</b></td><td>' + (p.ok ? stKirim(r.kirim) + ' ' : '') + btn(r) + '</td></tr>'; }).join('');
  var cd = pr.map(function (r) { return '<div class="mcard"><div class="h"><div class="lr">' + av(r.ini, r.nama, 'sm') + '<div class="t"><b>' + esc(r.nama) + '</b><span class="muted" style="font-size:12px;font-weight:400">' + esc(r.catatan || r.divisi) + '</span></div></div><b style="white-space:nowrap">' + rp(r.net) + '</b></div><div class="b2"><div>Hadir<b>' + r.c.hadir + '</b></div><div>Sakit/Cuti<b>' + r.off + '</b></div><div>Tdk hadir<b>' + r.tidak + '</b></div>' + btn(r) + '</div>' + (p.ok ? '<div style="margin-top:10px">' + stKirim(r.kirim) + '</div>' : '') + '</div>'; }).join('');
  return flt + ban + kp + (list.length ? '<div class="cards-m" data-mc style="margin-bottom:12px">' + cd + '</div><div class="card tcard"><div class="tw hide-m"><table class="tbl"><thead><tr><th>Karyawan</th><th class="num">Hadir</th><th class="num">Sakit/Cuti/Izin</th><th class="num">Tidak Hadir</th><th class="num">Lembur</th><th class="uang">Pendapatan</th><th class="uang">Potongan</th><th class="uang">Gaji Bersih</th><th></th></tr></thead><tbody>' + tb + '</tbody></table></div>' + pager(list.length, 'pyPg', 10) + '</div>' : '<div class="card">' + empty('Nama tidak ditemukan.', 'users') + '</div>');
}
function rinci(r) {
  var bl = function (jd, a, lb, t) { return '<div><div class="lbl" style="margin-bottom:4px">' + jd + '</div>' + (a.length ? a.map(function (z) { return '<div class="rl"><span>' + esc(z.l) + (z.k ? '<small>' + esc(z.k) + '</small>' : '') + '</span><span>' + rp(z.v) + '</span></div>'; }).join('') : '<div class="rl muted"><span>Tidak ada</span></div>') + '<div class="rl tot"><span>' + lb + '</span><span>' + rp(t) + '</span></div></div>'; };
  var hd = [['Hadir', r.c.hadir], ['Sakit', r.c.sakit + r.c.lebih + (r.c.tanpa || 0)], ['Cuti', r.c.cuti], ['Izin', r.c.izin], ['Tdk hadir', r.c.alpa], ['Libur', r.c.libur]];
  return '<div class="hk">' + hd.map(function (h) { return '<div>' + h[0] + '<b>' + h[1] + '</b></div>'; }).join('') + '</div>' + (r.c.tanpa ? '<div class="muted" style="font-size:12px">' + r.c.tanpa + ' hari sakit tanpa surat dokter dihitung tidak hadir.</div>' : '') + (r.c.lebih ? '<div class="muted" style="font-size:12px">' + r.c.lebih + ' hari sakit melewati batas dan dihitung tidak hadir.</div>' : '') + (r.c.skB || r.c.skT ? '<div class="muted" style="font-size:12px">Izin termasuk skorsing ' + (r.c.skB ? r.c.skB + ' hari dibayar' : '') + (r.c.skB && r.c.skT ? ' dan ' : '') + (r.c.skT ? r.c.skT + ' hari tanpa upah' : '') + '.</div>' : '') + (r.catatan ? '<div class="muted" style="font-size:12px">' + esc(r.catatan) + '.</div>' : '') +
    bl('Pendapatan', r.inc, 'Total pendapatan', r.ti) + bl('Potongan', r.ded, 'Total potongan', r.td) + '<div class="nett"><span>Gaji bersih</span><b>' + rp(r.net) + '</b></div>';
}
function payDetail(emp, tab) {
  var p = payPer(), r = payRow(emp), s = r.ses || {}; if (p.ok) {
    return modal(mHead(r.nama) + '<div class="mb" style="display:grid;gap:18px">' + rinci(r) + '</div><div class="mf"><button class="btn" data-a="pykirim1" data-sid="' + r.sid + '">' + ic('mail') + (r.kirim === 'Terkirim' ? 'Kirim Ulang' : 'Kirim Slip') + '</button><button class="btn pri" data-a="slippdf" data-sid="' + r.sid + '">' + ic('pdf') + 'Unduh PDF</button></div>');
  }
  tab = tab || 'rinci'; var isi;
  if (tab === 'hari') isi = '<p class="muted" style="font-size:13px">' + (S.b.me.peran === 'Admin' ? 'Sebagai HRD, Anda bisa merevisi absen sampai ' + S.b.cfg.revHari + ' hari ke belakang.' : 'Revisi absen hanya bisa dilakukan HRD. Hubungi HRD bila ada yang tidak sesuai.') + '</p><div>' + r.hari.slice().reverse().map(function (h) {
    var bisa = bisaRevisi(h[0]); return '<div class="rl" style="align-items:center"><span>' + fTgl(h[0], true) + (h[2] || h[3] ? '<small>' + [h[2] ? 'Masuk ' + h[2] : '', h[3] ? 'Direvisi HRD' : ''].filter(Boolean).join(' · ') + '</small>' : '') + '</span><span style="display:flex;gap:8px;align-items:center">' + (h[1] ? '<span class="pill ' + ({ 'Sakit (lewat batas)': 'tidak-hadir', 'Sakit (tanpa surat)': 'tidak-hadir', 'Libur Nasional': 'libur', 'Skorsing (dibayar)': 'izin', 'Skorsing (tanpa upah)': 'tidak-hadir' }[h[1]] || slug(h[1])) + '">' + esc(h[1]) + '</span>' : '<span class="muted">–</span>') + (bisa ? '<button class="iconbtn" data-a="revisi" data-asal="pay" data-id="' + emp + '" data-t="' + h[0] + '" aria-label="Revisi ' + fTgl(h[0]) + '">' + ic('pencil') + '</button>' : '') + '</span></div>';
  }).join('') + '</div>';
  else isi = rinci(r) + '<form id="f-pyadj" data-id="' + emp + '" style="display:grid;gap:14px;border-top:1px solid var(--border);padding-top:18px"><div><div class="lbl" style="margin-bottom:6px">Lembur disetujui</div>' + ((s.d || []).length || s.lama ? (s.d || []).map(function (x) { return '<div class="rl"><span>' + fTgl(x[0], true) + '</span><span>' + x[1] + ' jam</span></div>'; }).join('') + (s.lama ? '<div class="rl" style="align-items:center"><span>Diketik manual sebelumnya<small>Data lama</small></span><span style="display:flex;gap:8px;align-items:center">' + String(s.lama).replace('.', ',') + ' jam <button type="button" class="btn sm dng" data-a="pyhapusjam" data-id="' + emp + '">Hapus</button></span></div>' : '') : '<div class="muted" style="font-size:13px">Tidak ada pada periode ini.</div>') + '<div class="muted" style="font-size:12px;margin-top:6px">' + (r.tarif ? rp(r.tarif) + ' per jam. ' : 'Tarif lembur belum diisi di Data Gaji. ') + 'Jam tidak bisa diketik manual.</div></div><div class="lbl">Tambahan dan potongan</div>' +
    '<div class="grid2">' + inRp('pa-tb', 'Tambahan lain', s.tambah) + '<div class="fld"><label for="pa-kt">Keterangan</label><input class="inp" id="pa-kt" maxlength="60" placeholder="mis. Bonus" value="' + esc(s.ketT || '') + '"></div></div><div class="grid2">' + inRp('pa-pt', 'Potongan lain', s.potong) + '<div class="fld"><label for="pa-kp">Keterangan</label><input class="inp" id="pa-kp" maxlength="60" placeholder="mis. Kasbon" value="' + esc(s.ketP || '') + '"></div></div></form>';
  modal(mHead(r.nama) + '<div class="mb" style="display:grid;gap:18px"><div class="seg" role="tablist" style="justify-self:start">' + [['rinci', 'Rincian Gaji'], ['hari', 'Absensi']].map(function (t) { return '<button role="tab" class="' + (t[0] === tab ? 'on' : '') + '" data-a="pydtab" data-id="' + emp + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' + isi + '</div><div class="mf"><button class="btn" data-a="mclose">Tutup</button>' + (tab === 'rinci' ? '<button class="btn pri" type="submit" form="f-pyadj" id="pa-ok">Simpan</button>' : '') + '</div>');
  setTimeout(function () { var b = $('#modal-root .seg button.on'); if (b) b.focus(); }, 40);   // jangan melompat ke isian lembur
}
function payGaji() {
  var q = (S.ui.pgQ || '').toLowerCase(), all = pay().gaji, f = S.ui.pgF || '', list = all.filter(function (k) { return (!q || k.nama.toLowerCase().indexOf(q) >= 0) && (!f || (f === 'Belum diisi' ? !k.isi : k.tipe === f)); }), pr = slice(list, 'pgPg', 10), n = all.filter(function (k) { return !k.isi; }).length;
  var sat = function (k) { return k.tipe === 'Harian' ? '/hari' : '/bln'; }, v = function (k, x) { return k.isi ? (k[x] ? rp(k[x]) : '–') : '–'; }, tp = function (k) { return k.isi ? '<span class="tag">' + k.tipe + '</span>' : '<span class="pill menunggu">Belum diisi</span>'; }, nt = function (k) { var z = k.riw[k.riw.length - 1]; return z && z.mulai > today() ? '<small class="muted" style="display:block;font-size:12px;font-weight:400">Berubah mulai ' + fTgl(z.mulai) + '</small>' : ''; }, b = function (k) { return (k.isi ? '<button class="btn sm" data-a="pyriw" data-id="' + k.id + '">Riwayat' + (k.riw.length > 1 ? ' (' + k.riw.length + ')' : '') + '</button> ' : '') + '<button class="btn sm" data-a="pygj" data-id="' + k.id + '">' + (k.isi ? ic('pencil') + 'Ubah' : ic('plus') + 'Isi Gaji') + '</button>'; };
  return '<div class="card fbar"><div class="search2">' + ic('search') + '<input class="inp" id="pgq" data-in="pgq" placeholder="Cari nama…" value="' + esc(S.ui.pgQ || '') + '" aria-label="Cari karyawan"></div><select class="inp" data-ch="pgf" aria-label="Tipe gaji"><option value="">Semua tipe</option>' + ['Harian', 'Bulanan', 'Belum diisi'].map(function (x) { return '<option' + (x === f ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select><span class="muted">' + (n ? n + ' belum diisi' : 'Semua sudah diisi') + '</span></div>' +
    (list.length ? '<div class="cards-m" data-mc style="margin-bottom:12px">' + pr.map(function (k) { return '<div class="mcard"><div class="h"><div class="lr">' + av(k.ini, k.nama, 'sm') + '<div class="t"><b>' + esc(k.nama) + '</b><span class="muted" style="font-size:12px;font-weight:400">' + esc(k.jabatanKerja) + '</span></div></div>' + tp(k) + '</div><div class="b2"><div>Gaji pokok<b>' + v(k, 'pokok') + (k.isi ? '<small class="muted" style="font-weight:400"> ' + sat(k) + '</small>' : '') + '</b>' + nt(k) + '</div><div style="white-space:nowrap">' + b(k) + '</div></div></div>'; }).join('') + '</div><div class="card tcard"><div class="tw hide-m"><table class="tbl"><thead><tr><th>Karyawan</th><th>Tipe</th><th class="uang">Gaji Pokok</th><th class="uang">Tunj. Jabatan</th><th class="uang">Tunj. Transport</th><th class="uang">Lembur/Jam</th><th></th></tr></thead><tbody>' +
      pr.map(function (k) { return '<tr><td><div class="lr">' + av(k.ini, k.nama, 'sm') + '<div class="t"><b>' + esc(k.nama) + '</b><span>' + esc(k.jabatanKerja) + (k.aktif ? '' : ' · Nonaktif') + '</span></div></div></td><td>' + tp(k) + '</td><td class="uang">' + v(k, 'pokok') + (k.isi ? '<small class="muted"> ' + sat(k) + '</small>' : '') + nt(k) + '</td><td class="uang">' + v(k, 'jabatan') + '</td><td class="uang">' + v(k, 'transport') + '</td><td class="uang">' + v(k, 'lembur') + '</td><td style="text-align:right;white-space:nowrap">' + b(k) + '</td></tr>'; }).join('') + '</tbody></table></div>' + pager(list.length, 'pgPg', 10) + '</div>' : '<div class="card">' + empty('Tidak ada karyawan yang cocok.', 'users') + '</div>');
}
function gajiKar(id) { return pay().gaji.filter(function (x) { return x.id === id; })[0]; }
function mulaiOps(k, g) {
  var z = k.riw[k.riw.length - 1], o = pay().mulai[g.tipe].filter(function (p) { return p.from > z.mulai; });
  return '<option value="">Pilih periode…</option>' + o.map(function (p) { return '<option value="' + p.id + '"' + (g.b === p.id ? ' selected' : '') + '>' + rentang(p) + '</option>'; }).join('') + '<option value="perbaiki"' + (g.b === 'perbaiki' ? ' selected' : '') + '>Perbaiki salah ketik (data terakhir diganti)</option>';
}
function gajiForm(id) {
  var k = gajiKar(id), z = k.riw[k.riw.length - 1], g = S.ui.gj = S.ui.gj && S.ui.gj.id === id ? S.ui.gj : Object.assign({ b: '', ket: '' }, z || {}, { id: id }, { ket: '' }); if (!g.tipe) g.tipe = 'Bulanan';
  var s = g.tipe === 'Harian' ? 'per hari' : 'per bulan', B = pay().aturan.pembagi, lama = function (f) { return z && z.tipe === g.tipe ? 'Sebelumnya ' + rp(z[f]) : ''; };
  modal(mHead((z ? 'Ubah gaji ' : 'Gaji ') + k.nama) + '<form id="f-gaji" data-id="' + id + '" style="display:flex;flex-direction:column;min-height:0"><div class="mb" style="display:grid;gap:16px"><div class="fld"><span class="lbl">Tipe gaji</span><div class="seg green" style="align-self:flex-start">' + ['Bulanan', 'Harian'].map(function (t) { return '<button type="button" class="' + (g.tipe === t ? 'on' : '') + '" data-a="pygt" data-v="' + t + '" data-id="' + id + '">' + t + '</button>'; }).join('') + '</div><span class="muted" style="font-size:12px">' + (g.tipe === 'Harian' ? 'Dibayar setiap Sabtu untuk Sabtu–Jumat sebelumnya.' : 'Dibayar setiap tanggal 30. Potongan per hari = nominal ÷ ' + B + '.') + '</span></div>' +
    (z && z.tipe !== g.tipe ? '<div class="banner warn">' + ic('alert-c') + '<span>Tipe gaji berganti. Periksa periode peralihannya supaya hari yang sama tidak dibayar dua kali.</span></div>' : '') +
    (z ? '<div class="fld"><label for="gj-b">Berlaku mulai periode<span class="req">*</span></label><select class="inp" id="gj-b">' + mulaiOps(k, g) + '</select><span class="muted" style="font-size:12px">Periode sebelumnya tetap memakai gaji lama.</span></div>' : '') +
    inRp('gj-p', 'Gaji pokok ' + s + '<span class="req">*</span>', g.pokok, lama('pokok')) + inRp('gj-j', 'Tunjangan jabatan ' + s, g.jabatan, lama('jabatan') || 'Kosongkan bila tidak ada.') + inRp('gj-t', 'Tunjangan transport ' + s, g.transport, lama('transport')) + inRp('gj-l', 'Tarif lembur per jam', g.lembur, lama('lembur')) +
    (z ? '<div class="fld"><label for="gj-k">Catatan <span class="opt">(opsional)</span></label><input class="inp" id="gj-k" maxlength="80" placeholder="mis. Kenaikan tahunan 2027" value="' + esc(g.ket) + '"></div>' : '') +
    '</div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>');
}
function beda(a, b, satu) { var d = a - b; if (!d) return ''; return '<small class="' + (d > 0 ? 'naik' : 'turun') + '">' + (d > 0 ? '▲ ' : '▼ ') + rp(Math.abs(d)) + (b ? ' (' + (Math.abs(d) / b * 100).toFixed(1).replace('.0', '').replace('.', ',') + '%)' : '') + '</small>'; }
function gajiRiwayat(id) {
  var k = gajiKar(id), a = k.riw, F = [['pokok', 'Gaji pokok'], ['jabatan', 'Tunj. jabatan'], ['transport', 'Tunj. transport'], ['lembur', 'Lembur per jam']];
  modal(mHead('Riwayat gaji ' + k.nama) + '<div class="mb" style="display:grid;gap:16px">' + a.map(function (z, i) {
    var p = a[i - 1], sm = p && p.tipe === z.tipe;
    return '<div class="rwy' + (z.kini ? ' kini' : '') + '"><div class="h"><div><b>' + (z.mulai ? 'Mulai ' + fTgl(z.mulai) : 'Data awal') + '</b><div class="muted" style="font-size:12px">' + z.tipe + ' · ' + (z.tipe === 'Harian' ? 'per hari' : 'per bulan') + (z.ket ? ' · ' + esc(z.ket) : '') + '</div></div>' + (z.kini ? '<span class="pill aktif">Berlaku sekarang</span>' : z.mulai > today() ? '<span class="pill menunggu">Akan datang</span>' : '') + '</div><div class="rwg">' +
      F.map(function (f) { return '<div><span>' + f[1] + '</span><b>' + (z[f[0]] ? rp(z[f[0]]) : '–') + '</b>' + (sm ? beda(z[f[0]], p[f[0]]) : '') + '</div>'; }).join('') + '</div></div>';
  }).reverse().join('') + '</div><div class="mf"><button class="btn dng" style="margin-right:auto" data-a="pygdel" data-id="' + id + '">' + (a.length > 1 ? 'Batalkan yang Terakhir' : 'Hapus') + '</button><button class="btn pri" data-a="pygj" data-id="' + id + '">Ubah Gaji</button></div>', true);
}
function payAtur() {
  var a = pay().aturan, ak = pay().akses, ky = S.b.karyawan || pay().gaji, nm = function (e) { return (S.b.karyawan || []).filter(function (k) { return k.email === e; })[0]; };
  return '<div class="g2"><div class="card"><h3>Aturan Hitung</h3><form id="f-pyatur" style="display:grid;gap:18px;margin-top:16px"><div class="fld"><label for="at-b">Pembagi gaji bulanan (hari)</label><input class="inp" id="at-b" type="number" min="1" max="31" value="' + a.pembagi + '"></div><div class="fld"><label for="at-s">Sakit yang tetap dibayar (hari per bulan)</label><input class="inp" id="at-s" type="number" min="0" max="31" value="' + a.maksSakit + '"><span class="muted" style="font-size:12px">Selebihnya dihitung tidak hadir.</span></div><div class="tg"><div><b>Sakit wajib surat dokter</b><p>Tanpa surat dokter, hari sakit dihitung tidak hadir.</p></div><button type="button" class="sw' + (a.suratDokter ? ' on' : '') + '" id="at-d" role="switch" aria-checked="' + a.suratDokter + '" aria-label="Sakit wajib surat dokter" data-a="swk"></button></div>' +
    '<div class="tg"><div><b>Izin Penting dibayar seperti cuti</b><p>Bila dimatikan, Izin Penting dihitung tidak hadir.</p></div><button type="button" class="sw' + (a.izinDibayar ? ' on' : '') + '" id="at-i" role="switch" aria-checked="' + a.izinDibayar + '" aria-label="Izin dibayar" data-a="swk"></button></div><div style="text-align:right"><button class="btn pri" type="submit">Simpan Aturan</button></div></form></div>' +
    '<div class="card"><h3>Siapa yang Bisa Membuka Payroll</h3><p class="muted" style="margin:6px 0 14px">Admin lain dan akses darurat tidak bisa membukanya kecuali ada di daftar ini.</p>' + ak.map(function (e) { var k = nm(e); return '<div class="rl" style="align-items:center"><span>' + esc(k ? k.nama : e) + (k ? '<small>' + esc(e) + '</small>' : '') + '</span>' + (e === S.b.me.email ? '<span class="tag">Anda</span>' : k ? '<button class="btn sm dng" data-a="pycabut" data-id="' + k.id + '">Cabut</button>' : '') + '</div>'; }).join('') +
    '<form id="f-pyakses" style="display:flex;gap:10px;margin-top:16px"><select class="inp" id="ak-e" aria-label="Pilih karyawan" style="flex:1;min-width:0"><option value="">Pilih karyawan…</option>' + ky.filter(function (k) { return k.aktif && ak.indexOf(k.email) < 0; }).map(function (k) { return '<option value="' + k.id + '">' + esc(k.nama) + '</option>'; }).join('') + '</select><button class="btn pri" type="submit">Beri Akses</button></form></div>' + payLapAtur() + '</div>';
}
function payLapAtur() {
  var l = pay().laporan, f = function (id, lb, v, ph) { return '<div class="fld"><label for="' + id + '">' + lb + '</label><input class="inp" id="' + id + '" maxlength="120" value="' + esc(v) + '" placeholder="' + (ph || '') + '"></div>'; };
  return '<div class="card"><h3>Laporan ke Owner</h3><form id="f-pylap" style="display:grid;gap:16px;margin-top:16px" novalidate><div class="tg"><div><b>Kirim otomatis</b><p>PDF laporan dikirim ke owner begitu gaji disetujui.</p></div><button type="button" class="sw' + (l.auto ? ' on' : '') + '" id="lp-a" role="switch" aria-checked="' + l.auto + '" aria-label="Kirim laporan otomatis" data-a="swk"></button></div>' +
    f('lp-e', 'Email owner', l.email, 'owner@gmail.com') + '<div class="grid2">' + f('lp-o', 'Nama owner', l.owner) + f('lp-k', 'Kota', l.kota) + '</div><div class="grid2">' + f('lp-p', 'Dibuat oleh', l.pembuat) + f('lp-j', 'Jabatan pembuat', l.jabPembuat) + '</div><div style="text-align:right"><button class="btn pri" type="submit">Simpan</button></div></form></div>';
}
FORMS['f-pylap'] = function (f) { var b = $('button[type=submit]', f); busy(b, true, 'Menyimpan…'); api('payLaporAtur', { auto: $('#lp-a').classList.contains('on'), email: $('#lp-e').value, owner: $('#lp-o').value, kota: $('#lp-k').value, pembuat: $('#lp-p').value, jabPembuat: $('#lp-j').value }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); pay().laporan = r.data.laporan; rerender(); toast('Pengaturan laporan disimpan.', 'ok'); }); };
ACT.pylap = function (el) {
  busy(el, true, 'Menyiapkan…');
  api('payLaporan', { id: payId() }).then(function (r) {
    busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000); var p = payPer();
    modal(mHead('Laporan gaji ' + (p.tipe === 'Harian' ? 'mingguan' : 'bulanan')) + '<div class="mb" style="padding:0"><iframe id="lap-f" sandbox="allow-same-origin allow-modals" title="Pratinjau laporan" style="display:block;width:100%;height:58vh;border:0;background:#fff"></iframe></div><div class="mf" style="flex-wrap:wrap">' +
      (p.ok ? '<button class="btn" data-a="pylapmail">' + ic('mail') + (/^Terkirim/.test(p.lapor) ? 'Kirim Ulang ke Owner' : 'Kirim ke Owner') + '</button>' : '<span class="muted" style="margin-right:auto;font-size:13px">Draf. Dikirim ke owner setelah gaji disetujui.</span>') + '<button class="btn" data-a="pylappdf">' + ic('pdf') + 'Unduh PDF</button><button class="btn pri" data-a="pylapcetak">' + ic('table') + 'Cetak</button></div>', true);
    $('#modal-root .modal').style.maxWidth = '1040px'; $('#lap-f').srcdoc = r.data.html;
  });
};
ACT.pylapcetak = function () { try { var w = $('#lap-f').contentWindow; w.focus(); w.print(); } catch (e) { toast('Browser ini tidak bisa mencetak langsung. Pakai Unduh PDF, lalu cetak filenya.', 'bad', 6000); } };
ACT.pylappdf = function (el) { busy(el, true, 'Menyiapkan…'); api('payLaporPdf', { id: payId() }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000); dlB64(r.data.name, 'application/pdf', r.data.b64); toast('PDF diunduh.', 'ok'); }); };
ACT.pylapmail = function (el) { if (!pay().laporan.email) return toast('Isi dulu email owner di Aturan & Akses.', 'bad', 5000); busy(el, true, 'Mengirim…'); api('payLaporKirim', { id: payId() }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 6000); r.data._t = Date.now(); pasang(r.data); closeModal(); rerender(); toast('Laporan terkirim ke ' + pay().laporan.email + '.', 'ok'); }); };
/* kirim slip bertahap: server memproses maksimal 4 per panggilan */
function kirimSemua(id, ulang) {
  S.ui.kirim = 1; rerender(); var n = 0;
  (function lagi() {
    api('payKirim', { id: id, ulang: !!ulang && !n }).then(function (r) {
      if (!S.b || !pay()) { S.ui.kirim = 0; return; }
      if (!r.success) { S.ui.kirim = 0; rerender(); return toast(r.message, 'bad', 6000); }
      n += r.data.dikirim; r.data.per._t = Date.now(); pasang(r.data.per);
      if (r.data.sisa && r.data.dikirim && !r.data.stop) { if (S.page === 'payroll') rerender(); return lagi(); }
      S.ui.kirim = 0; if (S.page === 'payroll') rerender();
      if (r.data.stop) toast(r.data.stop, 'bad', 9000); else toast(r.data.gagal ? r.data.gagal + ' slip gagal dikirim. Periksa email karyawannya, lalu kirim lagi.' : 'Semua slip terkirim.', r.data.gagal ? 'bad' : 'ok', 5000);
    });
  })();
}
ACT.pytab = function (el) { payU().tab = el.getAttribute('data-v'); if (S.page !== 'payroll') return go('payroll'); rerender(); if (payU().tab === 'proses' || payU().tab === 'buku') V.payroll.load(); };
ACT.pytipe = function (el) { payU().tipe = el.getAttribute('data-v'); S.ui.pyPg = 1; rerender(); V.payroll.load(); };
CHG.pyper = function (el) { payU().id[payU().tipe] = el.value; S.ui.pyPg = 1; rerender(); V.payroll.load(); };
CHG.pgf = function (el) { S.ui.pgF = el.value; S.ui.pgPg = 1; rerender(); };
INP.pyq = deb(function (el) { S.ui.pyQ = el.value; S.ui.pyPg = 1; rerender(); }, 120);
INP.pgq = deb(function (el) { S.ui.pgQ = el.value; S.ui.pgPg = 1; rerender(); }, 120);
ACT.pydet = function (el) { payDetail(el.getAttribute('data-id')); };
ACT.pydtab = function (el) { payDetail(el.getAttribute('data-id'), el.getAttribute('data-v')); };
ACT.pyhapusjam = function (el) { var emp = el.getAttribute('data-id'), s = payRow(emp).ses; confirmBox('Hapus jam lembur manual?', 'Jam yang dulu diketik manual dihapus dari periode ini. Lembur yang disetujui lewat aplikasi tetap dihitung.', 'Hapus', function () { api('payAdjSave', { id: payId(), emp: emp, hapusJam: true, tambah: s.tambah, ketT: s.ketT, potong: s.potong, ketP: s.ketP }).then(function (r) { if (!r.success) return toast(r.message, 'bad', 5000); r.data._t = Date.now(); pasang(r.data); rerender(); payDetail(emp); toast('Jam manual dihapus.', 'ok'); }); }, true); };
FORMS['f-pyadj'] = function (f) {
  var emp = f.getAttribute('data-id'), b = $('#pa-ok'); busy(b, true, 'Menyimpan…');
  api('payAdjSave', { id: payId(), emp: emp, tambah: angka('pa-tb'), ketT: $('#pa-kt').value.trim(), potong: angka('pa-pt'), ketP: $('#pa-kp').value.trim() }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); r.data._t = Date.now(); pasang(r.data); closeModal(); rerender(); toast('Tersimpan. Gaji bersih ' + rp(payRow(emp).net) + '.', 'ok'); });
};
/* Revisi absen: hanya HRD (Admin). Dibuka dari Absensi Tim atau dari rincian payroll. */
function bisaRevisi(t) { return S.b.me.peran === 'Admin' && !!isEmp() && t <= today() && t >= addD(today(), -S.b.cfg.revHari); }
function revisiForm(emp, t, asal) {
  var r = S.tim[t].rows.filter(function (x) { return x.id === emp; })[0]; if (!r) return toast('Karyawan nonaktif tidak bisa direvisi dari sini.', 'bad');
  var hd = !r.st || ['Hadir', 'Terlambat', 'Tidak Hadir', 'Belum Absen', 'Libur'].indexOf(r.st) >= 0, sr = /^Koreksi \(surat dokter\)/.test(r.ket), pilih = hd ? 'Hadir' : r.st === 'Sakit' ? 'Sakit+' : r.st, ada = !!r.ket || !!r.jm, sh = S.b.cfg.modeShift ? S.b.cfg.shifts : [];
  modal(mHead('Revisi absen') + '<form id="f-rev" data-id="' + emp + '" data-t="' + t + '" data-asal="' + (asal || '') + '" style="display:flex;flex-direction:column;min-height:0"><div class="mb" style="display:grid;gap:14px"><p><b>' + esc(r.nama) + '</b> · ' + fTgl(t, true) + '<br><span class="muted">Tercatat: ' + esc(r.st === 'Sakit' && sr ? 'Sakit, ada surat dokter' : r.st) + (r.jm ? ', ' + r.jm + (r.jp ? '–' + r.jp : '') : '') + '</span></p>' +
    '<div class="fld"><label for="rv-s">Ubah menjadi</label><select class="inp" id="rv-s" data-ch="rvs">' + [['Hadir', 'Hadir'], ['Sakit+', 'Sakit, ada surat dokter'], ['Sakit', 'Sakit, tanpa surat dokter'], ['Cuti', 'Cuti'], ['Izin', 'Izin'], ['Libur', 'Libur']].concat(ada ? [['Kosong', 'Kosongkan catatan hari ini']] : []).map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === pilih ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select><span class="muted" style="font-size:12px">Revisi ini tidak mengubah sisa cuti karyawan.</span></div>' +
    '<div id="rv-jam" style="display:' + (pilih === 'Hadir' ? 'grid' : 'none') + ';gap:14px">' + (sh.length ? '<div class="fld"><label for="rv-f">Shift</label><select class="inp" id="rv-f"><option value="">Pilih shift…</option>' + sh.map(function (x) { return '<option value="' + x.k + '"' + (x.k === r.sf ? ' selected' : '') + '>' + x.k + (x.m ? ' (' + x.m + '–' + x.p + ')' : '') + '</option>'; }).join('') + '</select></div>' : '') +
    '<div class="grid2"><div class="fld"><label for="rv-m">Jam masuk</label><input class="inp" type="time" id="rv-m" value="' + (r.jm || '') + '"></div><div class="fld"><label for="rv-p">Jam pulang</label><input class="inp" type="time" id="rv-p" value="' + (r.jp || '') + '"></div></div></div>' +
    '<div class="fld"><label for="rv-a">Alasan<span class="req">*</span></label><input class="inp" id="rv-a" maxlength="150" placeholder="mis. Lupa check-in, dikonfirmasi atasan"></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Simpan Revisi</button></div></form>');
}
CHG.rvs = function (el) { $('#rv-jam').style.display = el.value === 'Hadir' ? 'grid' : 'none'; };
ACT.revisi = function (el) {
  var emp = el.getAttribute('data-id'), t = el.getAttribute('data-t'), asal = el.getAttribute('data-asal'); if (S.tim[t] && !asal) return revisiForm(emp, t, asal);
  busy(el, true, ''); api('absensiTim', { date: t }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad'); S.tim[t] = r.data; revisiForm(emp, t, asal); });
};
FORMS['f-rev'] = function (f) {
  var emp = f.getAttribute('data-id'), t = f.getAttribute('data-t'), asal = f.getAttribute('data-asal'), v = $('#rv-s').value, b = $('button[type=submit]', f), sf = $('#rv-f'), al = $('#rv-a').value.trim();
  if (v === 'Hadir' && sf && !sf.value) return toast('Pilih shift.', 'bad'); if (v === 'Hadir' && !$('#rv-m').value) return toast('Isi jam masuk.', 'bad'); if (al.length < 3) return toast('Tulis alasan revisi.', 'bad');
  busy(b, true, 'Menyimpan…');
  api('absRevisi', { emp: emp, tgl: t, st: v.replace('+', ''), surat: v === 'Sakit+', sf: sf ? sf.value : '', jm: $('#rv-m').value, jp: $('#rv-p').value, alasan: al }).then(function (r) {
    if (!r.success) { busy(b, false); return toast(r.message, 'bad', 6000); }
    S.abs = {}; S.tim = {}; S.tim[t] = r.data.tim; S.rk = {}; S.fetched.dt = 0; S.fetched.dm = 0; if (emp === S.b.me.id && t === today()) api('boot').then(function (z) { if (z.success && S.b) S.b.hari = z.data.hari; });
    if (asal !== 'pay') { basiPay(); closeModal(); rerender(); return toast('Absensi direvisi.', 'ok'); }
    api('payPeriode', { id: payId() }).then(function (z) { busy(b, false); if (!z.success) return toast(z.message, 'bad'); pay().per = {}; z.data._t = Date.now(); pasang(z.data); rerender(); if (payRow(emp)) payDetail(emp, 'hari'); else closeModal(); toast('Absensi direvisi. Gaji dihitung ulang.', 'ok'); });
  });
};
ACT.pyok = function () {
  var p = payPer(); confirmBox('Setujui dan kirim ' + p.rows.length + ' slip?', 'Total ' + rp(p.total) + ' untuk periode ' + rentang(p) + '. Angka akan terkunci dan slip langsung dikirim ke email masing-masing karyawan.' + (p.belum.length ? ' ' + p.belum.length + ' karyawan tanpa data gaji tidak ikut.' : '') + (pay().laporan.auto && pay().laporan.email ? ' Laporan juga dikirim ke owner (' + pay().laporan.email + ').' : ' Laporan TIDAK dikirim ke owner karena ' + (pay().laporan.email ? 'pengiriman otomatis dimatikan.' : 'email owner belum diisi di Aturan & Akses.')), 'Setujui & Kirim', function () {
    var b = $('[data-a=pyok]'); busy(b, true, 'Menyetujui…');
    api('paySetuju', { id: p.id, total: p.total, jumlah: p.rows.length }).then(function (r) { busy(b, false); if (!r.success) { toast(r.message, 'bad', 6000); if (r.code === 'UBAH') { p._t = 0; V.payroll.load(); } return; } r.data._t = Date.now(); pasang(r.data); kirimSemua(p.id); });
  });
};
ACT.pykirim = function () { kirimSemua(payId(), true); };
ACT.pykirim1 = function (el) { busy(el, true, 'Mengirim…'); api('payKirim', { id: payId(), sid: el.getAttribute('data-sid') }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000); r.data.per._t = Date.now(); pasang(r.data.per); closeModal(); rerender(); var z = r.data.per.rows.filter(function (x) { return x.sid === el.getAttribute('data-sid'); })[0]; toast(r.data.stop || (z.kirim === 'Terkirim' ? 'Slip terkirim ke ' + z.nama + '.' : 'Slip belum terkirim. Coba lagi.'), !r.data.stop && z.kirim === 'Terkirim' ? 'ok' : 'bad', 5000); }); };
ACT.pybuka = function () { confirmBox('Buka kembali periode ini?', 'Persetujuan dibatalkan dan gaji dihitung ulang dari absensi terbaru. Belum ada slip yang terkirim.', 'Buka Kembali', function () { api('payBuka', { id: payId() }).then(function (r) { if (!r.success) return toast(r.message, 'bad', 5000); r.data._t = Date.now(); pasang(r.data); rerender(); toast('Periode dibuka kembali.', 'ok'); }); }); };
ACT.pyxl = function () {
  var p = payPer(), v = function (a, l) { return a.filter(function (z) { return z.l === l; }).reduce(function (s, z) { return s + z.v; }, 0); }, T = ['Gaji pokok', 'Tunjangan jabatan', 'Tunjangan transport', 'Lembur'], D = ['Tidak hadir', 'Transport saat sakit/cuti/izin'];
  csv('payroll-' + p.tipe.toLowerCase() + '-' + p.bayar + '.csv', ['Nama', 'Divisi', 'Hadir', 'Sakit/Cuti/Izin', 'Tidak Hadir'].concat(T, ['Tambahan Lain', 'Total Pendapatan', 'Potongan Tidak Hadir', 'Potongan Transport', 'Potongan Lain', 'Total Potongan', 'Gaji Bersih']), p.rows.map(function (r) {
    var i = T.map(function (l) { return v(r.inc, l); }), d = D.map(function (l) { return v(r.ded, l); }), j = function (a) { return a.reduce(function (s, x) { return s + x; }, 0); };
    return [r.nama, r.divisi, r.c.hadir, r.off, r.tidak].concat(i, [r.ti - j(i), r.ti], d, [r.td - j(d), r.td, r.net]);
  }));
};
ACT.pygj = function (el) { S.ui.gj = null; gajiForm(el.getAttribute('data-id')); };
function gjAmbil() { var g = S.ui.gj; g.pokok = angka('gj-p'); g.jabatan = angka('gj-j'); g.transport = angka('gj-t'); g.lembur = angka('gj-l'); if ($('#gj-b')) { g.b = $('#gj-b').value; g.ket = $('#gj-k').value.trim(); } return g; }
ACT.pygt = function (el) { var g = gjAmbil(), t = el.getAttribute('data-v'); if (t !== g.tipe) g.b = ''; g.tipe = t; gajiForm(g.id); };
ACT.pyriw = function (el) { gajiRiwayat(el.getAttribute('data-id')); };
function gajiSimpan(a, d, b, msg, buka) { busy(b, true, 'Menyimpan…'); api(a, d).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 6000); pay().gaji = r.data.gaji; pay().per = {}; closeModal(); rerender(); if (buka && gajiKar(d.emp).riw.length > 1) gajiRiwayat(d.emp); toast(msg, 'ok'); }); }
FORMS['f-gaji'] = function (f) {
  var g = gjAmbil(); if (!g.pokok) return toast('Gaji pokok wajib diisi.', 'bad'); if ($('#gj-b') && !g.b) { $('#gj-b').focus(); return toast('Pilih mulai periode mana gaji baru berlaku.', 'bad'); }
  gajiSimpan('payGajiSave', { emp: g.id, tipe: g.tipe, pokok: g.pokok, jabatan: g.jabatan, transport: g.transport, lembur: g.lembur, mulai: g.b, ket: g.ket }, $('button[type=submit]', f), 'Data gaji disimpan.', true);
};
ACT.pygdel = function (el) {
  var id = el.getAttribute('data-id'), a = gajiKar(id).riw, z = a[a.length - 1], y = a[a.length - 2], go1 = function () { gajiSimpan('payGajiBatal', { emp: id, mulai: z.mulai }, null, y ? 'Perubahan dibatalkan.' : 'Data gaji dihapus.'); };
  if (y) confirmBox('Batalkan perubahan gaji terakhir?', 'Gaji mulai ' + fTgl(z.mulai) + ' dihapus dan kembali ke ' + rp(y.pokok) + '. Slip yang sudah disetujui tidak berubah.', 'Batalkan Perubahan', go1, true);
  else confirmBox('Hapus data gaji?', 'Karyawan ini tidak ikut dihitung lagi di payroll. Slip yang sudah disetujui tetap tersimpan.', 'Hapus', go1, true);
};
FORMS['f-pyatur'] = function (f) { var b = $('button[type=submit]', f); busy(b, true, 'Menyimpan…'); api('payAturan', { pembagi: $('#at-b').value, maksSakit: $('#at-s').value, suratDokter: $('#at-d').classList.contains('on'), izinDibayar: $('#at-i').classList.contains('on') }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); S.b.pay = r.data; rerender(); toast('Aturan disimpan.', 'ok'); }); };
function akses(id, beri, b) { busy(b, true, '…'); api('payAkses', { emp: id, beri: beri }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); pay().akses = r.data.akses; rerender(); toast(beri ? 'Akses payroll diberikan. Karyawan perlu login ulang.' : 'Akses payroll dicabut.', 'ok'); }); }
FORMS['f-pyakses'] = function (f) { var id = $('#ak-e').value, k = $('#ak-e').selectedOptions[0]; if (!id) return toast('Pilih karyawan terlebih dahulu.', 'bad'); confirmBox('Beri akses payroll?', k.textContent + ' akan bisa melihat dan mengubah gaji semua karyawan.', 'Beri Akses', function () { akses(id, true, null); }); };
ACT.pycabut = function (el) { akses(el.getAttribute('data-id'), false, el); };

/* ── Slip gaji milik karyawan ── */
V.slip = {
  html: function () {
    var d = S.b.slip, h = '<div class="ph"><div><h1>Slip Gaji</h1><div class="sub">Slip gaji Anda. Hanya Anda dan bagian payroll yang bisa melihatnya.</div></div></div>'; if (!d) return h + skel(3);
    if (!d.items.length) return h + '<div class="card">' + empty('Belum ada slip gaji. Slip muncul di sini setelah disetujui Finance.', 'file') + '</div>';
    return h + '<div class="slg">' + slice(d.items, 'slPg', 12).map(function (r) { return '<div class="card"><div class="muted" style="font-size:12px">' + rentang(r) + '</div><div style="font:700 24px/34px \'Plus Jakarta Sans\',Inter,sans-serif">' + rp(r.net) + '</div><div class="muted" style="font-size:13px">Dibayar ' + fTgl(r.bayar) + '</div><div style="display:flex;gap:10px;margin-top:14px"><button class="btn sm" data-a="slipdet" data-sid="' + r.sid + '">Rincian</button><button class="btn sm pri" data-a="slippdf" data-sid="' + r.sid + '">' + ic('pdf') + 'PDF</button></div></div>'; }).join('') + '</div>' + (d.items.length > 12 ? '<div class="card tcard" style="margin-top:20px">' + pager(d.items.length, 'slPg', 12) + '</div>' : '');
  },
  load: function () { bg('slip', 'slipMine', {}, function (x) { S.b.slip = x; }, 'slip', 30000).then(function () { if (S.b && !S.b.slip && S.fetched.slip === 0) toast('Slip gagal dimuat. Coba lagi.', 'bad'); }); }
};
ACT.slipdet = function (el) { var r = S.b.slip.items.filter(function (x) { return x.sid === el.getAttribute('data-sid'); })[0]; modal(mHead('Slip ' + rentang(r)) + '<div class="mb" style="display:grid;gap:18px">' + rinci(r) + '</div><div class="mf"><button class="btn pri" data-a="slippdf" data-sid="' + r.sid + '">' + ic('pdf') + 'Unduh PDF</button></div>'); };
ACT.slippdf = function (el) { busy(el, true, 'Menyiapkan…'); api('slipPdf', { sid: el.getAttribute('data-sid') }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad'); dlB64(r.data.name, 'application/pdf', r.data.b64); toast('Slip diunduh.', 'ok'); }); };

/* ═════════ KONTRAK KERJA ═════════ */
var KON_F = {
  'Masa Training': function (z) { return z.tahap === 'training'; }, 'Kontrak': function (z) { return z.tahap === 'kontrak'; }, 'Karyawan Tetap': function (z) { return z.tahap === 'tetap'; },
  'Segera habis': function (z) { return z.st === 'segera'; }, 'Sudah habis': function (z) { return z.st === 'habis'; }, 'Belum ada kontrak': function (z) { return z.tahap === 'kosong'; }, 'Ada SP': function (z, k) { return !!(k && k.sp); }
};
var TAHAP = { training: ['Masa Training', 'menunggu', 's/d '], kontrak: ['Kontrak', 'aktif', 's/d '], tetap: ['Karyawan Tetap', 'izin', ''], habis: ['Kontrak Habis', 'ditolak', 'sejak '], nanti: ['Belum Mulai', 'neutral', 'mulai '], kosong: ['Belum ada kontrak', 'neutral', ''] };
/* Chip jumlah per tahap di atas daftar karyawan; hanya karyawan aktif. */
function chipKontrak(all) {
  var a = all.filter(function (k) { return k.aktif && k.kon; }), p = S.ui.kKon || '', it = function (v, l, n) { return '<button class="chipk' + (v === p ? ' on' : '') + '" data-a="kkon" data-v="' + v + '" aria-pressed="' + (v === p) + '">' + l + ' <b>' + n + '</b></button>'; };
  return '<div class="chips">' + it('', 'Semua', all.length) + Object.keys(KON_F).map(function (l) { var n = a.filter(function (k) { return KON_F[l](k.kon, k); }).length; return n || l === p || l === 'Masa Training' || l === 'Kontrak' ? it(l, l, n) : ''; }).join('') + '</div>';
}
function sisaTeks(k) { return k.sisa < 0 ? 'Habis ' + fTgl(k.akhir) + ' (lewat ' + (-k.sisa) + ' hari)' : k.sisa === 0 ? 'Berakhir hari ini' : 'Berakhir ' + fTgl(k.akhir) + ' (' + k.sisa + ' hari lagi)'; }
function ketKontrak(k) {
  var z = k.kon, h = z && TAHAP[z.tahap], sp = k.sp ? '<small><span class="pill ' + (k.sp.lv === 3 ? 'ditolak' : 'terlambat') + '">SP-' + k.sp.lv + '</span> ' + (k.sp.lv === 3 ? 'berakhir ' : 's/d ') + fTgl(k.sp.sampai) + '</small>' : ''; if (!h) return sp; var seg = z.st === 'segera' && z.tahap !== 'training';
  return '<span class="thp"><span class="pill ' + h[1] + '">' + h[0] + '</span>' + (z.sampai ? '<small' + (seg ? ' style="color:var(--st-late)"' : '') + '>' + h[2] + fTgl(z.sampai) + (seg ? ' (' + z.sisa + ' hari lagi)' : '') + '</small>' : '') + sp + '</span>';
}
function dashKontrak(a) {
  if (!a || !a.length) return '';
  return '<div class="card" style="margin-bottom:24px"><div class="chead"><h3>Kontrak Perlu Ditindaklanjuti</h3><span class="tag">' + a.length + ' orang</span></div><div class="rows">' + a.slice(0, 5).map(function (x) { return '<div><div class="lr">' + av(x.ini, x.nama, 'sm') + '<div class="t"><b>' + esc(x.nama) + '</b><span style="color:var(' + (x.sisa < 0 ? '--st-no' : '--st-late') + ')">' + (x.eva != null ? 'Training berakhir ' + fTgl(x.sampai) + (x.eva ? ' (' + x.eva + ' hari lagi)' : ' (hari ini)') + ', perlu evaluasi' : esc(x.jenis) + ' · ' + sisaTeks(x)) + '</span></div></div><button class="btn sm" data-a="kontrak" data-id="' + x.id + '">Lihat</button></div>'; }).join('') + '</div>' +
    (a.length > 5 ? '<div style="padding-top:12px"><a class="link" data-a="konsemua" role="button" tabindex="0">+' + (a.length - 5) + ' lainnya · lihat semua</a></div>' : '') + '</div>';
}
ACT.konsemua = function () { S.ui.kKon = S.b.dashTeam.kontrak.some(function (x) { return x.st === 'habis'; }) ? 'Sudah habis' : S.b.dashTeam.kontrak.some(function (x) { return x.st === 'segera'; }) ? 'Segera habis' : 'Masa Training'; S.ui.kPg = 1; go('karyawan'); };
ACT.kkon = function (el) { S.ui.kKon = el.getAttribute('data-v'); S.ui.kPg = 1; rerender(); };
function kartuKontrak(x, hrd) {
  return '<div class="rwy' + (x.st === 'Berjalan' ? ' kini' : '') + '"><div class="h"><div><b>' + esc(x.jenis) + '</b><div class="muted" style="font-size:13px">' + fTgl(x.mulai) + ' – ' + (x.akhir ? fTgl(x.akhir) : 'seterusnya') + (x.tr ? '<br>Masa training s/d ' + fTgl(x.tr) : '') + (x.nomor ? '<br>No. ' + esc(x.nomor) : '') + '</div></div><span class="pill ' + ({ Berjalan: 'aktif', Selesai: 'libur' }[x.st] || 'menunggu') + '">' + x.st + '</span></div>' + (hrd && x.cat ? '<p class="muted" style="margin:0 0 12px;font-size:13px">' + esc(x.cat) + '</p>' : '') +
    '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (x.file ? '<button class="btn sm" data-a="konfile" data-id="' + x.id + '">' + ic('pdf') + 'Buka Kontrak</button>' : '<span class="muted" style="font-size:13px;align-self:center">File belum diunggah</span>') + (x.mat ? '<button class="btn sm" data-a="konmat" data-id="' + x.id + '">' + ic('pdf') + 'Versi Bermeterai</button>' : '') + (hrd && x.on ? '<button class="btn sm" data-a="kocetak" data-id="' + x.on + '">' + ic('download') + 'Unduh untuk Meterai</button><button class="btn sm" data-a="konmatup" data-id="' + x.id + '">' + ic('upload') + (x.mat ? 'Ganti Versi Bermeterai' : 'Unggah Versi Bermeterai') + '</button>' : '') + (hrd && !x.on ? '<button class="btn sm" data-a="konedit" data-id="' + x.id + '">' + ic('pencil') + 'Ubah</button>' : '') + (hrd ? '<button class="btn sm dng" data-a="kondel" data-id="' + x.id + '">Hapus</button>' : '') + '</div></div>';
}
ACT.konfile = function (el) { showLampiran(el.getAttribute('data-id'), 'kontrakFile'); };
/* karyawan: miliknya sendiri */
V.kontrak = {
  html: function () {
    var d = S.b.konSaya, h = '<div class="ph"><div><h1>Kontrak Saya</h1><div class="sub">Riwayat kontrak kerja Anda. Bila ada yang tidak sesuai, hubungi HRD.</div></div></div>'; if (!d) return h + skel(3);
    (d.tunggu || []).forEach(function (x) { h += '<div class="rwy kini" style="max-width:720px;margin-bottom:16px"><div class="h"><div><b>' + esc(x.jenis === 'Kontrak' ? 'Kontrak baru' : x.jenis) + '</b><div class="muted" style="font-size:13px">' + fTgl(x.mulai) + ' – ' + fTgl(x.akhir) + '<br>No. ' + esc(x.nomor) + '</div></div><span class="pill menunggu">' + (x.st === 'Menunggu Karyawan' ? 'Menunggu Anda' : 'Menunggu HRD') + '</span></div><button class="btn ' + (x.st === 'Menunggu Karyawan' ? 'pri' : '') + '" data-a="kobuka" data-id="' + x.id + '">' + (x.st === 'Menunggu Karyawan' ? 'Baca dan Tanda Tangani' : 'Lihat') + '</button></div>'; }); if (!d.items.length && (d.tunggu || []).length) return h;
    return h + (d.items.length ? '<div style="display:grid;gap:16px;max-width:720px">' + d.items.slice().reverse().map(function (x) { return kartuKontrak(x); }).join('') + '</div>' : '<div class="card">' + empty('Kontrak Anda belum diisi oleh HRD.', 'file') + '</div>');
  },
  load: function () { bg('kon', 'kontrak', {}, function (x) { S.b.konSaya = x; }, 'kontrak', 30000); }
};
/* HRD */
function konNama(emp) { var k = (S.b.karyawan || []).filter(function (x) { return x.id === emp; })[0]; return k || { nama: '', gabung: '' }; }
ACT.kontrak = function (el) { var emp = el.getAttribute('data-id'); busy(el, true, 'Memuat…'); api('kontrak', { emp: emp }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad'); S.ui.kon = r.data; konModal(); }); };
function konModal() {
  var d = S.ui.kon, a = d.items, z = a[a.length - 1], b = a.filter(function (x) { return x.jenis !== 'Tetap'; }), w = '';
  if (z && z.akhir && b.length) { var bl = Math.round((dObj(z.akhir) - dObj(b[0].mulai)) / 864e5 / 30.44); if (bl >= 54) w = '<div class="banner warn">' + ic('alert-c') + '<span>Total kontrak sudah ' + Math.floor(bl / 12) + ' tahun ' + (bl % 12) + ' bulan. Batas kontrak berjangka adalah 5 tahun termasuk perpanjangan.</span></div>'; }
  modal(mHead('Kontrak ' + konNama(d.emp).nama) + '<div class="mb" style="display:grid;gap:16px">' + w + (a.length ? a.slice().reverse().map(function (x) { return kartuKontrak(x, true); }).join('') : empty('Belum ada kontrak.', 'file')) + '</div><div class="mf"><button class="btn" data-a="mclose">Tutup</button>' + (z && !z.akhir ? '' : '<button class="btn" data-a="kontambah">' + ic('upload') + 'Unggah File</button>' + (d.emp === S.b.me.id ? '' : '<button class="btn pri" data-a="koonline">' + ic('pencil') + 'Buat Online</button>')) + '</div>', true);
}
ACT.kontambah = function () { var d = S.ui.kon, z = d.items[d.items.length - 1]; konForm({ jenis: !z ? 'Kontrak' : z.jenis === 'Probation' ? 'Kontrak' : 'Perpanjangan', mulai: z ? addD(z.akhir, 1) : konNama(d.emp).gabung || '', akhir: '', nomor: '', cat: '', file: null }); };
ACT.konedit = function (el) { konForm(Object.assign({}, S.ui.kon.items.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0])); };
function konForm(f) {
  S.ui.kf2 = null;
  modal(mHead(f.id ? 'Ubah kontrak' : S.ui.kon.items.length ? 'Perpanjang kontrak' : 'Tambah kontrak') + '<form id="f-kon" data-id="' + (f.id || '') + '" style="display:flex;flex-direction:column;min-height:0" novalidate><div class="mb" style="display:grid;gap:16px"><div class="fld"><label for="kn-j">Jenis</label><select class="inp" id="kn-j" data-ch="kncek">' + ['Probation', 'Kontrak', 'Perpanjangan', 'Tetap'].map(function (j) { return '<option' + (j === f.jenis ? ' selected' : '') + '>' + j + '</option>'; }).join('') + '</select></div>' +
    '<div class="grid2"><div class="fld"><label for="kn-m">Mulai<span class="req">*</span></label><input class="inp" type="date" id="kn-m" data-ch="kncek" value="' + f.mulai + '"></div><div class="fld" id="kn-aw"><label for="kn-a">Berakhir<span class="req">*</span></label><input class="inp" type="date" id="kn-a" data-ch="kncek" value="' + (f.akhir || '') + '"></div></div>' +
    '<div class="qd" id="kn-q">' + [[3, '3 bulan'], [6, '6 bulan'], [12, '1 tahun'], [24, '2 tahun']].map(function (x) { return '<button type="button" class="btn sm" data-a="kndur" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div id="kn-w"></div>' +
    '<div class="fld"><label for="kn-f">File kontrak <span class="opt">(PDF/JPG/PNG, maks 5 MB)</span></label><input class="inp" type="file" id="kn-f" data-ch="knfile" accept="application/pdf,image/jpeg,image/png" style="padding-top:9px">' + (f.file ? '<span class="muted" style="font-size:12px">Sudah ada: ' + esc(f.file.name) + '. Pilih file baru hanya bila ingin menggantinya.</span>' : '') + '</div>' +
    '<div class="fld"><label for="kn-n">Nomor kontrak <span class="opt">(opsional)</span></label><input class="inp" id="kn-n" maxlength="60" value="' + esc(f.nomor || '') + '"></div><div class="fld"><label for="kn-c">Catatan HRD <span class="opt">(tidak terlihat karyawan)</span></label><input class="inp" id="kn-c" maxlength="200" value="' + esc(f.cat || '') + '"></div></div><div class="mf"><button type="button" class="btn" data-a="konbalik">Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>');
  CHG.kncek();
}
ACT.konbalik = function () { konModal(); };
function plusBulan(d, n) { var p = d.split('-').map(Number), y = p[0], m = p[1] - 1 + n, mx = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), o = new Date(Date.UTC(y, m, Math.min(p[2], mx))); return dStr(o); }
ACT.kndur = function (el) { var m = $('#kn-m').value; if (!m) return toast('Isi tanggal mulai terlebih dahulu.', 'bad'); $('#kn-a').value = addD(plusBulan(m, +el.getAttribute('data-v')), -1); CHG.kncek(); };
CHG.kncek = function () {
  var j = $('#kn-j').value, m = $('#kn-m').value, a = $('#kn-a').value, tt = j === 'Tetap'; $('#kn-aw').style.display = $('#kn-q').style.display = tt ? 'none' : '';
  $('#kn-w').innerHTML = j === 'Probation' && m && a && a >= plusBulan(m, 3) ? '<div class="banner warn">' + ic('alert-c') + '<span>Masa probation menurut aturan paling lama 3 bulan.</span></div>' : '';
};
CHG.knfile = function (el) { var f = el.files[0]; S.ui.kf2 = null; if (!f) return; if (['application/pdf', 'image/jpeg', 'image/png'].indexOf(f.type) < 0) { el.value = ''; return toast('File harus PDF, JPG, atau PNG.', 'bad'); } S.ui.kf2 = readFile(f, 5 * 1024 * 1024).then(function (b) { return { name: f.name, mime: f.type, b64: b }; }, function (m) { el.value = ''; S.ui.kf2 = null; toast(m, 'bad'); return null; }); };
function konPasang(x) { S.ui.kon = { emp: x.emp, items: x.items }; (S.b.karyawan || []).forEach(function (k) { if (k.id === x.emp) k.kon = x.info; }); if (S.b.dashTeam) S.b.dashTeam.kontrak = x.segera; if (x.emp === S.b.me.id) { S.b.konSaya = null; S.fetched.kon = 0; } rerender(); konModal(); }
FORMS['f-kon'] = function (f) {
  var b = $('button[type=submit]', f), d = { emp: S.ui.kon.emp, id: f.getAttribute('data-id'), jenis: $('#kn-j').value, mulai: $('#kn-m').value, akhir: $('#kn-a').value, nomor: $('#kn-n').value.trim(), cat: $('#kn-c').value.trim() };
  if (!d.mulai) return toast('Isi tanggal mulai.', 'bad'); if (d.jenis !== 'Tetap' && !d.akhir) return toast('Isi tanggal berakhir.', 'bad'); if (d.jenis !== 'Tetap' && d.akhir < d.mulai) return toast('Tanggal berakhir tidak boleh sebelum tanggal mulai.', 'bad');
  busy(b, true, 'Menyimpan…'); Promise.resolve(S.ui.kf2).then(function (file) { if (file) d.file = file; return api('kontrakSave', d); }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 6000); konPasang(r.data); toast('Kontrak disimpan.', 'ok'); });
};
ACT.kondel = function (el) { var id = el.getAttribute('data-id'), x = S.ui.kon.items.filter(function (z) { return z.id === id; })[0]; confirmBox('Hapus kontrak ini?', x.jenis + ' ' + fTgl(x.mulai) + (x.akhir ? ' – ' + fTgl(x.akhir) : '') + ' akan dihapus beserta filenya.' + (x.on ? ' Data Gaji tidak ikut berubah.' : '') + ' Hapus hanya bila salah input; kontrak yang sudah selesai sebaiknya dibiarkan.', 'Hapus', function () { api('kontrakDel', { id: id }).then(function (r) { if (!r.success) return toast(r.message, 'bad', 5000); konPasang(r.data); toast('Kontrak dihapus.', 'ok'); }); }, true); };


/* ═════════ KONTRAK ONLINE: editor HRD, pembaca, tanda tangan ═════════ */
SUB.konedit = SUB.kontpl = 'konhr';
var KO_ST = { 'Draf': 'neutral', 'Menunggu Karyawan': 'menunggu', 'Menunggu HRD': 'menunggu', 'Selesai': 'aktif', 'Dihapus': 'dibatalkan' };
var KO_KODE = [['jabatan', 'jabatan'], ['lama_training', 'lama training'], ['upah_training', 'total upah training + terbilang'], ['lama_kontrak', 'lama kontrak'], ['upah', 'total upah kontrak + terbilang'], ['hari_bayar', 'hari gajian'], ['toleransi', 'toleransi terlambat dari Pengaturan'], ['nama', 'nama karyawan'], ['mulai', 'tanggal mulai'], ['akhir', 'tanggal berakhir'], ['tanggal', 'tanggal kontrak'], ['pasal', 'nomor pasal ini']];
function salin(o) { return JSON.parse(JSON.stringify(o)); }
function ribu(n) { n = String(n == null ? '' : n).replace(/\D/g, '').replace(/^0+(?=\d)/, ''); return n.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function koPasangTunggu(t) {
  if (t) S.b.ko = t; var k = S.b.ko || {}; [['kontrak', k.saya], ['konhr', k.hrd]].forEach(function (x) { $$('.side [data-nav=' + x[0] + ']').forEach(function (e) { var b = $('.bd', e); if (b) b.remove(); if (x[1]) e.insertAdjacentHTML('beforeend', '<span class="bd">' + x[1] + '</span>'); }); }); markNav();
}
function koKurangi(k) { var o = Object.assign({ saya: 0, hrd: 0 }, S.b.ko); o[k] = Math.max(0, o[k] - 1); koPasangTunggu(o); }
function koBanner() {
  var k = (S.b && S.b.ko) || {}, h = '';
  if (k.saya) h += '<div class="banner warn kob">' + ic('pencil') + '<span>Kontrak kerja Anda menunggu tanda tangan.</span><button class="btn sm" data-a="go" data-p="kontrak">Baca Kontrak</button></div>';
  if (k.hrd) h += '<div class="banner warn kob">' + ic('pencil') + '<span>' + k.hrd + ' kontrak sudah ditandatangani karyawan, menunggu tanda tangan Anda.</span><button class="btn sm" data-a="go" data-p="konhr">Lihat</button></div>';
  return h;
}
(function () { var f = V.dash.html; V.dash.html = function () { return koBanner() + f(); }; })();

/* ── Daftar kontrak (HRD) ── */
var KO_TAB = ['Semua', 'Draf', 'Menunggu', 'Selesai'];
V.konhr = {
  html: function () {
    var d = S.b.koHr, tab = S.ui.koTab || 'Semua', h = '<div class="ph"><div><h1>Kontrak Kerja</h1><div class="sub">Tulis, kirim, dan tanda tangani kontrak langsung di aplikasi.</div></div><div class="acts"><button class="btn" data-a="kotpl">' + ic('sliders') + 'Atur Template</button><button class="btn pri" data-a="kobuat">' + ic('plus') + 'Buat Kontrak</button></div></div>';
    if (!d) return h + skel(4); var a = d.items.filter(function (x) { return x.st !== 'Dihapus' && (tab === 'Semua' || x.st.indexOf(tab) === 0); });
    return h + '<div class="seg" style="margin-bottom:20px;max-width:100%;overflow:auto">' + KO_TAB.map(function (t) { return '<button class="' + (t === tab ? 'on' : '') + '" data-a="kotab" data-v="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
      (a.length ? '<div class="kol">' + a.map(function (x) { return '<div class="card koc" data-a="kobuka" data-id="' + x.id + '" role="button" tabindex="0"><div class="lr">' + av(x.ini, x.nama) + '<div class="t"><b>' + esc(x.nama) + '</b><span>' + esc(x.jenis === 'Kontrak' ? 'Kontrak baru' : x.jenis) + ' · ' + esc(x.nomor || 'belum bernomor') + '</span></div></div><div class="kom"><span class="muted">' + (x.mulai ? fTgl(x.mulai) + ' – ' + fTgl(x.akhir) : '') + '</span><span class="pill ' + KO_ST[x.st] + '">' + x.st + '</span></div>' + (x.cat && x.st === 'Draf' ? '<div class="koq">Diminta perbaikan: ' + esc(x.cat) + '</div>' : '') + '</div>'; }).join('') + '</div>' : '<div class="card">' + empty(tab === 'Semua' ? 'Belum ada kontrak online. Tekan Buat Kontrak untuk memulai.' : 'Tidak ada kontrak di bagian ini.', 'file') + '</div>');
  },
  load: function () { bg('ko', 'ko', {}, function (x) { S.b.koHr = x; koPasangTunggu(x.tunggu); }, 'konhr', 15000); }
};
ACT.kotab = function (el) { S.ui.koTab = el.getAttribute('data-v'); rerender(); };
ACT.kobuka = function (el) { koBuka(el.getAttribute('data-id')); };
function koBuka(id) { S.ui.kb = null; S.ui.kbId = id; S.ui.kbDari = S.page === 'kontrak' ? 'kontrak' : 'konhr'; S.ui.ttd = []; go('konbaca'); }
ACT.kobuat = function () {
  var a = (S.b.karyawan || []).filter(function (k) { return k.aktif && k.id !== S.b.me.id; }); if (!a.length) return toast('Tambahkan karyawan terlebih dahulu.', 'bad');
  modal(mHead('Buat kontrak untuk siapa?') + '<form id="f-kobuat" novalidate><div class="mb"><div class="fld"><label for="kb-e">Karyawan</label><select class="inp" id="kb-e">' + a.map(function (k) { return '<option value="' + k.id + '">' + esc(k.nama) + ' · ' + esc(k.jabatan) + '</option>'; }).join('') + '</select></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Lanjut</button></div></form>');
};
FORMS['f-kobuat'] = function (f) { koMulai($('#kb-e').value, $('button[type=submit]', f)); };
ACT.koonline = function (el) { koMulai(S.ui.kon.emp, el); };
function koMulai(emp, b) {
  busy(b, true, 'Menyiapkan…'); api('koBaru', { emp: emp }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 7000); closeModal(); var x = r.data; S.ui.ke = { id: '', emp: emp, d: x.d, tpl: x.tpl, pasal: salin(x.tpl[x.d.jenis]), gaji: x.gaji, ubah: true, isiUbah: false, buka: -1, cat: '' }; go('konedit'); });
}

/* ── Editor ── */
function koBlnTambah(d) { if (!d.mulai || !+d.lama) return ''; return addD(plusBulan(d.mulai, (d.jenis === 'Kontrak' ? +d.training || 0 : 0) + +d.lama), -1); }
function koF(k, l, o) { o = o || {}; var d = S.ui.ke.d, v = d[k] == null ? '' : d[k]; return '<div class="fld"><label for="ke-' + k + '">' + l + (o.w ? '<span class="req">*</span>' : '') + (o.op ? ' <span class="opt">(' + o.op + ')</span>' : '') + '</label><input class="inp" id="ke-' + k + '" data-in="' + (o.uang ? 'keuang' : 'ke') + '" data-f="' + k + '" value="' + esc(o.uang ? ribu(+v || '') : v) + '" ' + (o.a || 'maxlength="80"') + '>' + (o.h || '') + '</div>'; }
function koSel(k, l, a) { var v = S.ui.ke.d[k]; return '<div class="fld"><label for="ke-' + k + '">' + l + '</label><select class="inp" id="ke-' + k + '" data-ch="ke' + k + '">' + a.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>'; }
function pasalEditor(a, buka) {
  return '<div class="kp">' + a.map(function (p, i) {
    var on = i === buka; return '<div class="kpi1' + (on ? ' on' : '') + '"><button class="kph" data-a="kpbuka" data-i="' + i + '" aria-expanded="' + on + '"><span class="no">Pasal ' + (i + 1) + '</span><b>' + esc(p.j || '(tanpa judul)') + '</b>' + ic('chev-d') + '</button>' + (on ? '<div class="kpb"><div class="fld"><label for="kp-j">Judul</label><input class="inp" id="kp-j" data-in="kpj" maxlength="120" value="' + esc(p.j) + '"></div><div class="fld"><label for="kp-t">Isi</label><textarea class="inp" id="kp-t" data-in="kpt" rows="' + Math.min(22, Math.max(6, p.t.split('\n').length + 3)) + '">' + esc(p.t) + '</textarea></div><div class="kpx">' + (i ? '<button class="btn sm" data-a="kpnaik">Naikkan</button>' : '') + (i < a.length - 1 ? '<button class="btn sm" data-a="kpturun">Turunkan</button>' : '') + '<button class="btn sm dng" data-a="kphapus">' + ic('trash') + 'Hapus Pasal</button></div></div>' : '') + '</div>';
  }).join('') + '</div><button class="btn" data-a="kptambah" style="margin-top:12px">' + ic('plus') + 'Tambah Pasal</button>';
}
function kodeBantu() { return '<details class="kod"><summary>Cara menulis dan kode otomatis</summary><p>Tulis tiap ayat di baris baru, diawali <code>1.</code> atau <code>a.</code>. Beri <code>**dua bintang**</code> untuk huruf tebal. Kode di bawah ini diganti otomatis sesuai isian kontrak, jadi jangan diubah ejaannya.</p><div class="kodg">' + KO_KODE.map(function (k) { return '<span><code>{{' + k[0] + '}}</code> ' + k[1] + '</span>'; }).join('') + '</div></details>'; }
function pasalAktif() { return S.page === 'kontpl' ? S.ui.kt : S.ui.ke; }
var KU = [['upah', 'Gaji pokok', 1], ['tj', 'Tunjangan jabatan'], ['tr', 'Transport']];
function kuTotal(d, x) { return (+d['upah' + x] || 0) + (+d['tj' + x] || 0) + (+d['tr' + x] || 0); }
function tabelUpah(d, tr, sat) {
  var X = tr ? [['T', 'Training'], ['', 'Kontrak']] : [['', 'Kontrak']];
  return '<div class="kup' + (tr ? '' : ' satu') + '"><div class="kur kuh"><span>Rupiah ' + sat + '</span>' + X.map(function (x) { return '<b>' + x[1] + '</b>'; }).join('') + '</div>' + KU.map(function (k) { return '<div class="kur"><span>' + k[1] + (k[2] ? '<i class="req">*</i>' : '') + '</span>' + X.map(function (x) { var n = k[0] + x[0]; return '<input class="inp" id="ke-' + n + '" data-in="keuang" data-f="' + n + '" value="' + ribu(+d[n] || '') + '" inputmode="numeric" maxlength="13" placeholder="0" aria-label="' + k[1] + ' ' + x[1].toLowerCase() + '">'; }).join('') + '</div>'; }).join('') +
    '<div class="kur kut"><span>Total</span>' + X.map(function (x) { return '<b id="ku-' + x[0] + '">Rp ' + (ribu(kuTotal(d, x[0])) || '0') + '</b>'; }).join('') + '</div></div><label class="kck" style="margin:0"><input type="checkbox" id="ke-rinci" data-ch="kerinci"' + (d.rinci ? ' checked' : '') + '><span>Tulis juga rinciannya di kontrak<br><small class="muted">Bila tidak dicentang, yang tertulis di kontrak hanya totalnya.</small></span></label>';
}
V.konedit = {
  html: function () {
    var e = S.ui.ke; if (!e) return V.konhr.html(); var d = e.d, tr = d.jenis === 'Kontrak', g = e.gaji, sat = d.tipe === 'Bulanan' ? 'per bulan' : 'per hari kerja', nm = (konNama(e.emp).nama || d.nama), ak = koBlnTambah(d);
    return '<button class="back" data-a="kokeluar">' + ic('arrow-l') + 'Kontrak Kerja</button><div class="ph"><div><h1>' + esc(nm) + '</h1><div class="sub">' + (e.id ? 'Draf kontrak. Belum terlihat oleh karyawan.' : 'Kontrak baru. Periksa isiannya, lalu simpan.') + '</div></div></div>' +
      (e.cat ? '<div class="banner warn" style="margin-bottom:20px">' + ic('alert-c') + '<span>Karyawan meminta perbaikan: ' + esc(e.cat) + '</span></div>' : '') +
      '<div class="koe"><div class="card kog"><h3>Kontrak</h3><div class="grid2">' + koSel('jenis', 'Jenis', [['Kontrak', 'Kontrak baru (dengan training)'], ['Perpanjangan', 'Perpanjangan (tanpa training)']]) + koF('nomor', 'Nomor kontrak', { w: 1, a: 'maxlength="60" placeholder="mis. 052/HRD-KDE/' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][+today().slice(5, 7) - 1] + '/' + today().slice(0, 4) + '"' }) + koF('tanggal', 'Tanggal kontrak', { w: 1, a: 'type="date"' }) + koF('mulai', 'Mulai bekerja', { w: 1, a: 'type="date"' }) + (tr ? koF('training', 'Lama training (bulan)', { a: 'type="number" min="0" max="12"' }) : '') + koF('lama', 'Lama kontrak (bulan)', { w: 1, a: 'type="number" min="1" max="60"' }) + '</div><p class="muted" id="ke-ak" style="margin:0">' + (ak ? 'Berakhir ' + fTglL(ak) : '') + '</p></div>' +
      '<div class="card kog"><h3>Jabatan dan upah</h3><div class="grid2">' + koF('jabatan', 'Jabatan', { w: 1 }) + koSel('tipe', 'Tipe upah', [['Harian', 'Harian, dibayar tiap Sabtu'], ['Bulanan', 'Bulanan, dibayar tanggal 30']]) + '</div>' + tabelUpah(d, tr, sat) + (S.b.me.pay ? '<div class="banner info" style="font-size:13px">' + ic('info') + '<span>' + (g ? 'Data Gaji sekarang: ' + esc(g.tipe) + ', total Rp ' + ribu(g.pokok + g.jabatan + g.transport) + ' (pokok ' + ribu(g.pokok) + ', tunjangan ' + ribu(g.jabatan) + ', transport ' + ribu(g.transport) + '). ' : 'Data Gaji karyawan ini belum diisi. ') + 'Setelah Anda tanda tangan, ' + (g ? 'kenaikan total upah masuk ke Data Gaji beserta rinciannya. Tarif lembur tetap.' : 'rincian ini masuk ke Data Gaji.') + '</span></div>' + (g && g.tipe !== d.tipe ? '<div class="banner warn" style="font-size:13px">' + ic('alert-c') + '<span>Tipe upah berbeda dengan Data Gaji, jadi Data Gaji tidak akan diperbarui otomatis.</span></div>' : '') : '') + '</div>' +
      '<div class="card kog"><h3>Data karyawan</h3><div class="grid2">' + koF('nama', 'Nama lengkap', { w: 1 }) + koF('hp', 'Nomor HP', { a: 'maxlength="20" inputmode="tel"' }) + koF('tempatLahir', 'Tempat lahir') + koF('tglLahir', 'Tanggal lahir', { a: 'type="date"' }) + koF('ktp', 'Nomor KTP', { op: '16 angka', a: 'maxlength="16" inputmode="numeric" autocomplete="off"' }) + '</div>' + koF('alamat', 'Alamat', { a: 'maxlength="200"' }) + '<p class="muted" style="margin:0;font-size:13px">Yang dikosongkan ditulis “-” di kontrak.</p></div>' +
      '<div class="card kog"><h3>Penanda tangan perusahaan</h3><div class="grid2">' + koF('p1nama', 'Nama', { w: 1 }) + koF('p1jab', 'Jabatan') + '</div></div>' +
      '<div class="card kog"><h3>Isi kontrak</h3>' + kodeBantu() + pasalEditor(e.pasal, e.buka) + '</div></div>' +
      '<div class="kobar">' + (e.id ? '<button class="btn dng" data-a="kohapus">Hapus Draf</button>' : '') + '<span class="tb-sp"></span><button class="btn" data-a="kosimpan">Simpan Draf</button><button class="btn pri" data-a="kolihat">Simpan dan Lihat</button></div>';
  }
};
function keUbah(k, v) { var e = S.ui.ke; e.d[k] = v; e.ubah = true; ['T', ''].forEach(function (x) { var b = document.getElementById('ku-' + x); if (b) b.textContent = 'Rp ' + (ribu(kuTotal(e.d, x)) || '0'); }); if (/^(mulai|training|lama)$/.test(k)) { var a = koBlnTambah(e.d), x = $('#ke-ak'); if (x) x.textContent = a ? 'Berakhir ' + fTglL(a) : ''; } }
INP.ke = function (el) { keUbah(el.getAttribute('data-f'), el.value); };
INP.keuang = function (el) { var n = el.value.length - el.selectionEnd; el.value = ribu(el.value); try { var p = Math.max(0, el.value.length - n); el.setSelectionRange(p, p); } catch (e) { } keUbah(el.getAttribute('data-f'), el.value.replace(/\D/g, '')); };
CHG.kerinci = function (el) { keUbah('rinci', el.checked); };
CHG.ketipe = function (el) { keUbah('tipe', el.value); rerender(); };
CHG.kejenis = function (el) {
  var e = S.ui.ke, v = el.value, ganti = function () { keUbah('jenis', v); e.pasal = salin(e.tpl[v]); e.isiUbah = false; e.buka = -1; rerender(); };
  if (!e.tpl) { el.disabled = true; return api('koTpl').then(function (r) { el.disabled = false; if (!r.success) { el.value = e.d.jenis; return toast(r.message, 'bad'); } e.tpl = r.data; e.isiUbah = true; CHG.kejenis(el); }); }
  if (!e.isiUbah) return ganti(); el.value = e.d.jenis; confirmBox('Ganti jenis kontrak?', 'Isi pasal akan diganti dengan template jenis ini. Perubahan pasal yang sudah Anda tulis akan hilang.', 'Ganti', ganti, true);
};
function pUbah() { var e = pasalAktif(); e.ubah = e.isiUbah = true; return e; }
INP.kpj = function (el) { var e = pUbah(); e.pasal[e.buka].j = el.value; $$('.kpi1.on .kph b').forEach(function (b) { b.textContent = el.value || '(tanpa judul)'; }); };
INP.kpt = function (el) { var e = pUbah(); e.pasal[e.buka].t = el.value; };
ACT.kpbuka = function (el) { var e = pasalAktif(), i = +el.getAttribute('data-i'); e.buka = e.buka === i ? -1 : i; rerender(); };
function pGeser(n) { var e = pUbah(), i = e.buka, x = e.pasal.splice(i, 1)[0]; e.pasal.splice(i + n, 0, x); e.buka = i + n; rerender(); }
ACT.kpnaik = function () { pGeser(-1); }; ACT.kpturun = function () { pGeser(1); };
ACT.kphapus = function () { var e = pasalAktif(); confirmBox('Hapus Pasal ' + (e.buka + 1) + '?', 'Pasal “' + e.pasal[e.buka].j + '” dihapus dan nomor pasal setelahnya bergeser.', 'Hapus', function () { pUbah(); e.pasal.splice(e.buka, 1); e.buka = -1; rerender(); }, true); };
ACT.kptambah = function () { var e = pUbah(); e.pasal.push({ j: '', t: '' }); e.buka = e.pasal.length - 1; rerender(); var x = $('#kp-j'); if (x) x.focus(); };
ACT.kokeluar = function () { var e = S.ui.ke; if (e && e.ubah) return confirmBox('Keluar tanpa menyimpan?', 'Perubahan pada draf ini belum disimpan.', 'Keluar', function () { S.ui.ke = null; go('konhr'); }, true); S.ui.ke = null; go('konhr'); };
function koSimpan(b, lihat) {
  var e = S.ui.ke; busy(b, true, 'Menyimpan…'); api('koSave', { id: e.id, emp: e.emp, d: e.d, pasal: e.pasal }).then(function (r) {
    busy(b, false); if (!r.success) return toast(r.message, 'bad', 6000); e.id = r.data.id; e.ubah = false; S.fetched.ko = 0; S.b.koHr = null; if (!lihat) { rerender(); return toast('Draf disimpan.', 'ok'); }
    S.ui.ke = null; S.ui.kb = r.data; S.ui.kbId = r.data.id; S.ui.kbDari = 'konhr'; S.ui.ttd = []; go('konbaca');
  });
}
ACT.kosimpan = function (el) { koSimpan(el, false); }; ACT.kolihat = function (el) { koSimpan(el, true); };
ACT.kohapus = function () { var e = S.ui.ke || S.ui.kb; confirmBox('Hapus draf ini?', 'Draf kontrak akan dihapus permanen.', 'Hapus', function () { api('koHapus', { id: e.id }).then(function (r) { if (!r.success) return toast(r.message, 'bad'); S.b.koHr = r.data; S.ui.ke = S.ui.kb = null; go('konhr'); toast('Draf dihapus.', 'ok'); }); }, true); };
window.addEventListener('beforeunload', function (ev) { if (S.b && ((S.ui.ke && S.ui.ke.ubah) || (S.ui.kt && S.ui.kt.ubah))) { ev.preventDefault(); ev.returnValue = ''; } });

/* ── Template ── */
ACT.kotpl = function (el) { busy(el, true, 'Memuat…'); api('koTpl').then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad'); koTplBuka(r.data, 'Kontrak'); go('kontpl'); }); };
function koTplBuka(t, j) { S.ui.kt = { t: t, j: j, pasal: j === 'kop' ? [] : salin(t[j]), kop: salin(t.kop), buka: -1, ubah: false }; }
V.kontpl = {
  html: function () {
    var e = S.ui.kt; if (!e) return V.konhr.html(); var kop = e.j === 'kop';
    return '<button class="back" data-a="ktkeluar">' + ic('arrow-l') + 'Kontrak Kerja</button><div class="ph"><div><h1>Template Kontrak</h1><div class="sub">Dipakai untuk kontrak yang dibuat setelah ini. Kontrak yang sudah ada tidak berubah.</div></div></div><div class="seg" style="margin-bottom:20px;max-width:100%;overflow:auto">' + [['Kontrak', 'Kontrak baru'], ['Perpanjangan', 'Perpanjangan'], ['kop', 'Kop surat']].map(function (x) { return '<button class="' + (x[0] === e.j ? 'on' : '') + '" data-a="kttab" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div class="koe"><div class="card kog">' +
      (kop ? [['nama', 'Nama usaha'], ['alamat', 'Alamat'], ['kontak', 'Kontak'], ['p1nama', 'Nama penanda tangan perusahaan'], ['p1jab', 'Jabatan penanda tangan']].map(function (x) { return '<div class="fld"><label for="kt-' + x[0] + '">' + x[1] + '</label><input class="inp" id="kt-' + x[0] + '" data-in="ktkop" data-f="' + x[0] + '" maxlength="200" value="' + esc(e.kop[x[0]]) + '"></div>'; }).join('') + '<p class="muted" style="margin:0;font-size:13px">Logo mengikuti logo di Pengaturan.</p>' : kodeBantu() + pasalEditor(e.pasal, e.buka)) + '</div></div>' +
      '<div class="kobar">' + (!kop && e.t.ubah[e.j] ? '<button class="btn" data-a="ktreset">Kembali ke Naskah Awal</button>' : '') + '<span class="tb-sp"></span><button class="btn pri" data-a="ktsimpan">Simpan Template</button></div>';
  }
};
INP.ktkop = function (el) { var e = S.ui.kt; e.kop[el.getAttribute('data-f')] = el.value; e.ubah = true; };
function ktAman(cb) { if (S.ui.kt.ubah) confirmBox('Tinggalkan tanpa menyimpan?', 'Perubahan template belum disimpan.', 'Tinggalkan', cb, true); else cb(); }
ACT.kttab = function (el) { var v = el.getAttribute('data-v'); if (v === S.ui.kt.j) return; ktAman(function () { koTplBuka(S.ui.kt.t, v); rerender(); }); };
ACT.ktkeluar = function () { ktAman(function () { S.ui.kt = null; go('konhr'); }); };
function ktKirim(b, d, m) { busy(b, true, 'Menyimpan…'); api('koTplSave', d).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); koTplBuka(r.data, d.jenis); rerender(); toast(m, 'ok'); }); }
ACT.ktsimpan = function (el) { var e = S.ui.kt; ktKirim(el, { jenis: e.j, pasal: e.pasal, kop: e.kop }, 'Template disimpan.'); };
ACT.ktreset = function () { var j = S.ui.kt.j; confirmBox('Kembali ke naskah awal?', 'Semua perubahan pada template ini diganti dengan naskah kontrak awal.', 'Kembalikan', function () { ktKirim(null, { jenis: j, reset: true }, 'Template dikembalikan.'); }, true); };

/* ── Dokumen ── */
function tebal(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
function isiPasal(t) {
  var no = false; return t.split('\n').map(function (x) { x = x.trim(); if (!x) return '<div class="sp"></div>'; var m = /^(\d+)\.\s+(.*)$/.exec(x); if (m) { no = true; return '<div class="ay"><i>' + m[1] + '.</i><span>' + tebal(m[2]) + '</span></div>'; } m = /^([a-z])\.\s+(.*)$/.exec(x); if (m) return '<div class="ay' + (no ? ' dua' : '') + '"><i>' + m[1] + '.</i><span>' + tebal(m[2]) + '</span></div>'; return '<div>' + tebal(x) + '</div>'; }).join('');
}
function kertas(x) {
  var f = x.f, idt = function (a) { return '<dl>' + a.map(function (z) { return '<dt>' + z[0] + '</dt><dd>' + esc(z[1] || '-') + '</dd>'; }).join('') + '</dl>'; }, ttd = function (j, g, n, b) { return '<div><b>' + j + '</b><div class="gb">' + (g ? '<img src="data:image/png;base64,' + g + '" alt="Tanda tangan ' + esc(n) + '">' : '') + '</div><b><u>' + esc(n) + '</u></b><div>' + esc(b || '') + '</div></div>'; };
  return '<article class="kertas"><header>' + (S.brand.logo ? '<img src="' + S.brand.logo + '" alt="">' : '') + '<div><b>' + esc(f.kop.nama) + '</b><small>' + esc(f.kop.alamat) + '<br>' + esc(f.kop.kontak) + '</small></div></header><h2>PERJANJIAN KERJA KARYAWAN</h2><p class="ct">Nomor: ' + esc(f.nomor || '[belum diisi]') + '</p><p>Pada hari ini, <b>' + esc(f.hari) + '</b> tanggal <b>' + esc(f.tglPanjang) + '</b>, bertempat di ' + esc(f.kop.nama) + ', para pihak yang bertanda tangan di bawah ini:</p>' +
    '<p><b>PIHAK PERTAMA</b></p>' + idt([['Nama', f.p1.nama], ['Jabatan', f.p1.jabatan]]) + '<p>Bertindak untuk dan atas nama ' + esc(f.kop.nama) + ' yang berkedudukan di ' + esc(f.kop.alamat) + '.<br>Selanjutnya disebut <b>PIHAK PERTAMA</b>.</p><p><b>PIHAK KEDUA</b></p>' + idt([['Nama', f.p2.nama], ['Tempat/Tanggal Lahir', f.p2.ttl], ['Alamat', f.p2.alamat], ['Nomor KTP', f.p2.ktp], ['Nomor HP', f.p2.hp]]) +
    '<p>Selanjutnya disebut <b>PIHAK KEDUA</b>.<br>PIHAK PERTAMA dan PIHAK KEDUA secara bersama-sama selanjutnya disebut <b>Para Pihak</b>.</p><p>Dengan ini Para Pihak sepakat untuk mengikatkan diri dalam Perjanjian Kerja dengan syarat dan ketentuan sebagai berikut:</p>' +
    f.pasal.map(function (p, i) { return '<h4>PASAL ' + (i + 1) + '<br>' + esc(p.j) + '</h4>' + isiPasal(p.t); }).join('') + '<div style="margin-top:24px">' + idt([['Dibuat di', f.kop.nama], ['Tanggal', f.tglPanjang], ['Rangkap 2', 'Pihak Pertama dan Pihak Kedua']]) + '</div><div class="duo">' + ttd('PIHAK PERTAMA', x.t2, f.p1.nama, f.p1.jabatan) + ttd('PIHAK KEDUA', x.t1, f.p2.nama) + '</div></article>';
}
SUB.konbaca = 'konhr';
V.konbaca = {
  html: function () {
    var x = S.ui.kb, dari = S.ui.kbDari; SUB.konbaca = dari; var h = '<button class="back" data-a="go" data-p="' + dari + '">' + ic('arrow-l') + (dari === 'kontrak' ? 'Kontrak Saya' : 'Kontrak Kerja') + '</button>'; if (!x) return h + skel(4);
    var hr = !!x.d && dari === 'konhr', st = x.st, gl = x.giliran, acts = '';
    if (hr && st === 'Draf') acts = '<button class="btn" data-a="koubah">' + ic('pencil') + 'Ubah</button><button class="btn pri" data-a="kokirim"' + (x.kurang.length ? ' disabled' : '') + '>' + ic('mail') + 'Kirim ke Karyawan</button>';
    else if (hr && st.indexOf('Menunggu') === 0) acts = '<button class="btn" data-a="kotarik">Tarik Kembali</button><button class="btn" data-a="kocetak">' + ic('download') + 'Unduh untuk Meterai</button>';
    else if (hr && st === 'Selesai') acts = '<button class="btn" data-a="kocetak">' + ic('download') + 'Unduh untuk Meterai</button><button class="btn pri" data-a="konfile" data-id="' + x.kon + '">' + ic('pdf') + 'Unduh Kontrak</button>';
    return h + '<div class="ph"><div><h1>' + esc(x.f.p2.nama) + '</h1><div class="sub"><span class="pill ' + KO_ST[st] + '">' + st + '</span> ' + esc(x.f.nomor || '') + '</div></div><div class="acts">' + acts + '</div></div>' +
      (st === 'Draf' && x.kurang.length ? '<div class="banner warn" style="margin-bottom:20px">' + ic('alert-c') + '<span>Belum bisa dikirim. Lengkapi dulu: ' + esc(x.kurang.join(', ')) + '.</span></div>' : '') +
      (gl ? '<div class="banner info" style="margin-bottom:20px">' + ic('info') + '<span>Baca seluruh isinya. Tempat tanda tangan ada di bagian paling bawah.</span></div>' : '') +
      (x.gajiInfo ? '<div class="banner ok" style="margin-bottom:20px;align-items:flex-start">' + ic('check-c') + '<span>Kontrak selesai. ' + x.gajiInfo.map(esc).join('<br>') + '</span></div>' : '') + kertas(x) +
      (x.b1 || x.b2 ? '<div class="card kobk"><b>Catatan tanda tangan</b>' + [[x.b1, 'Karyawan'], [x.b2, 'Perusahaan']].map(function (z) { return z[0] ? '<div>' + z[1] + ': ' + esc(z[0].nama) + ' · ' + esc(z[0].email) + ' · ' + fTgl(z[0].waktu.slice(0, 10)) + ' ' + z[0].waktu.slice(11, 16) + ' WIB</div>' : ''; }).join('') + '<small>Kode dokumen ' + esc(x.kode) + '</small></div>' : '') +
      (gl ? '<div class="card kott"><h3>Tanda tangan Anda</h3><p class="muted" style="margin:4px 0 12px">Tulis dengan jari atau mouse di kotak ini.</p><div class="kpad"><canvas id="ttd" aria-label="Bidang tanda tangan"></canvas><button class="btn sm" data-a="ttdulang">Ulangi</button></div><label class="kck"><input type="checkbox" id="ttd-ok"' + (S.ui.ttdOk ? ' checked' : '') + ' data-ch="ttdok"><span>Saya, <b>' + esc(gl === 'karyawan' ? x.f.p2.nama : x.f.p1.nama) + '</b>, sudah membaca dan menyetujui seluruh isi kontrak ini. Tanda tangan ini saya buat sendiri.</span></label><div class="kpx">' + (gl === 'karyawan' ? '<button class="btn" data-a="kotolak">Minta Perbaikan</button>' : '') + '<button class="btn pri" data-a="kottd">' + ic('check') + 'Tanda Tangani Kontrak</button></div></div>' : '');
  },
  mount: function () { if ($('#ttd')) padPasang($('#ttd')); },
  load: function () { if (S.ui.kb && S.ui.kb.id === S.ui.kbId) return; var id = S.ui.kbId; S.ui.ttdOk = false; api('koGet', { id: id }).then(function (r) { if (S.ui.kbId !== id) return; if (!r.success) { toast(r.message, 'bad', 5000); if (S.page === 'konbaca') go(S.ui.kbDari); return; } S.ui.kb = r.data; if (S.page === 'konbaca') rerender(); }); }
};
ACT.koubah = function () { var x = S.ui.kb; S.ui.ke = { id: x.id, emp: x.emp, d: salin(x.d), pasal: salin(x.pasal), tpl: null, gaji: x.gaji || null, ubah: false, isiUbah: true, buka: -1, cat: x.cat }; if (x.gaji === undefined && S.b.me.pay) api('koGet', { id: x.id }).then(function (r) { if (r.success && S.ui.ke && S.ui.ke.id === x.id) { S.ui.ke.gaji = r.data.gaji; if (S.page === 'konedit') rerender(); } }); go('konedit'); };
function koGanti(d) { S.ui.kb = d; S.fetched.ko = 0; S.b.koHr = null; render(); window.scrollTo(0, 0); }
ACT.kokirim = function () { var x = S.ui.kb; confirmBox('Kirim ke ' + x.f.p2.nama + '?', 'Isi kontrak terkunci setelah dikirim. Karyawan mendapat email untuk membaca dan menandatanganinya.', 'Kirim', function () { var b = $('[data-a=kokirim]'); busy(b, true, 'Mengirim…'); api('koKirim', { id: x.id }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 7000); koGanti(r.data); toast(r.data.email ? 'Kontrak dikirim. Karyawan sudah diberi tahu lewat email.' : 'Kontrak dikirim, tetapi emailnya gagal. Beri tahu karyawan secara langsung.', r.data.email ? 'ok' : 'bad', 5000); }); }); };
ACT.kotarik = function () { var x = S.ui.kb, l = x.st === 'Menunggu HRD'; confirmBox('Tarik kembali kontrak ini?', 'Kontrak kembali menjadi draf agar bisa diubah.' + (l ? ' Tanda tangan karyawan dihapus, jadi ia perlu menandatangani lagi.' : ''), 'Tarik Kembali', function () { api('koTarik', { id: x.id }).then(function (r) { if (!r.success) return toast(r.message, 'bad'); if (l) koKurangi('hrd'); koGanti(r.data); toast('Kontrak kembali menjadi draf.', 'ok'); }); }, true); };
ACT.kocetak = function (el) { busy(el, true, 'Menyiapkan…'); api('koCetak', { id: el.getAttribute('data-id') || S.ui.kb.id }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000); dlB64(r.data.name, r.data.mime, r.data.b64); toast('PDF tanpa tanda tangan sudah diunduh. Cetak, tempel meterai, lalu tanda tangani.', 'ok', 5000); }); };
ACT.kotolak = function () { modal(mHead('Minta perbaikan') + '<form id="f-kotolak" novalidate><div class="mb"><div class="fld"><label for="kt-c">Bagian mana yang perlu diperbaiki?</label><textarea class="inp" id="kt-c" maxlength="500" placeholder="mis. Alamat saya salah, seharusnya RT 002"></textarea></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Kirim ke HRD</button></div></form>'); };
FORMS['f-kotolak'] = function (f) { var b = $('button[type=submit]', f), c = $('#kt-c').value.trim(); if (c.length < 5) return toast('Tuliskan bagian yang perlu diperbaiki.', 'bad'); busy(b, true, 'Mengirim…'); api('koTolak', { id: S.ui.kb.id, cat: c }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad'); closeModal(); koKurangi('saya'); if (S.b.konSaya) S.b.konSaya.tunggu = r.data.items; S.fetched.kon = 0; S.ui.kb = null; go('kontrak'); toast('Permintaan dikirim ke HRD.', 'ok'); }); };

/* ── Bidang tanda tangan. Goresan disimpan sebagai titik agar tidak hilang saat layar diputar. ── */
function padGaris(c, a, sk, tb) { c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = '#0B1F4B'; c.lineWidth = tb; a.forEach(function (g) { var p = g.map(sk); c.beginPath(); if (p.length === 1) { c.arc(p[0][0], p[0][1], tb / 2, 0, 7); c.fill(); return; } c.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(p[p.length - 1][0], p[p.length - 1][1]); c.stroke(); }); }
function padPasang(cv) {
  var r = cv.getBoundingClientRect(), dp = Math.min(window.devicePixelRatio || 1, 2), c = cv.getContext('2d'), kini = null; cv.width = Math.round(r.width * dp); cv.height = Math.round(r.height * dp);
  var gb = function () { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(dp, 0, 0, dp, 0, 0); padGaris(c, S.ui.ttd, function (p) { return p; }, 2.6); }, tt = function (e) { var q = cv.getBoundingClientRect(); return [Math.round((e.clientX - q.left) * 10) / 10, Math.round((e.clientY - q.top) * 10) / 10]; };
  cv.onpointerdown = function (e) { if (kini) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } kini = [tt(e)]; kini.id = e.pointerId; S.ui.ttd.push(kini); gb(); };
  cv.onpointermove = function (e) { if (!kini || e.pointerId !== kini.id) return; var p = tt(e), l = kini[kini.length - 1]; if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 1.5) return; kini.push(p); gb(); };
  cv.onpointerup = cv.onpointercancel = function (e) { if (kini && e.pointerId === kini.id) kini = null; }; gb();
}
function padPng() {
  var a = S.ui.ttd || [], x = [], y = [], pj = 0; a.forEach(function (g) { g.forEach(function (p, i) { x.push(p[0]); y.push(p[1]); if (i) pj += Math.abs(p[0] - g[i - 1][0]) + Math.abs(p[1] - g[i - 1][1]); }); }); if (pj < 60) return '';
  var x0 = Math.min.apply(null, x) - 5, y0 = Math.min.apply(null, y) - 5, w = Math.max.apply(null, x) + 5 - x0, h = Math.max.apply(null, y) + 5 - y0, s = Math.min(460 / w, 190 / h, 2), o = document.createElement('canvas'), hs = '';
  for (var k = 0; k < 6; k++, s *= .78) { o.width = Math.ceil(w * s); o.height = Math.ceil(h * s); padGaris(o.getContext('2d'), a, function (p) { return [(p[0] - x0) * s, (p[1] - y0) * s]; }, Math.max(1.6, 2.6 * s)); hs = o.toDataURL('image/png').split(',')[1]; if (hs.length < 40000) break; }
  return hs;
}
ACT.ttdulang = function () { S.ui.ttd = []; padPasang($('#ttd')); };
CHG.ttdok = function (el) { S.ui.ttdOk = el.checked; };
ACT.kottd = function (el) {
  var x = S.ui.kb, g = padPng(); if (!g) return toast('Tanda tangan masih kosong atau terlalu pendek.', 'bad'); if (!S.ui.ttdOk) return toast('Centang pernyataan persetujuan terlebih dahulu.', 'bad');
  var hrd = x.giliran === 'hrd'; busy(el, true, hrd ? 'Menyelesaikan kontrak…' : 'Menyimpan…');
  api('koTtd', { id: x.id, ttd: g, setuju: true, kode: x.kode }).then(function (r) {
    busy(el, false); if (!r.success) return toast(r.message, 'bad', 6000); S.ui.ttd = []; S.ui.ttdOk = false;
    if (!hrd) { koKurangi('saya'); S.b.konSaya = null; S.fetched.kon = 0; koGanti(r.data); return toast('Terima kasih. Kontrak diteruskan ke HRD untuk ditandatangani.', 'ok', 5000); }
    koKurangi('hrd'); var k = r.data.kontrak; (S.b.karyawan || []).forEach(function (z) { if (z.id === k.emp) z.kon = k.info; }); if (S.b.dashTeam) S.b.dashTeam.kontrak = k.segera; if (S.b.me.pay && V.payroll) { S.b.pay = null; Object.keys(S.fetched).forEach(function (q) { if (/^pay/.test(q)) S.fetched[q] = 0; }); } koGanti(r.data); toast('Kontrak selesai ditandatangani.', 'ok');
  });
};
/* ── Versi bermeterai: hasil pindaian, disimpan di samping kontrak online ── */
ACT.konmat = function (el) { showLampiran(el.getAttribute('data-id'), 'kontrakFile', 'mat'); };
ACT.konmatup = function (el) { S.ui.kf2 = null; modal(mHead('Unggah versi bermeterai') + '<form id="f-konmat" data-id="' + el.getAttribute('data-id') + '" novalidate><div class="mb"><div class="fld"><label for="km-f">Hasil pindaian <span class="opt">(PDF/JPG/PNG, maks 5 MB)</span></label><input class="inp" type="file" id="km-f" data-ch="knfile" accept="application/pdf,image/jpeg,image/png" style="padding-top:9px"></div><p class="muted" style="font-size:13px">Disimpan di samping kontrak yang ditandatangani online, tidak menggantikannya.</p></div><div class="mf"><button type="button" class="btn" data-a="konbalik">Batal</button><button class="btn pri" type="submit">Unggah</button></div></form>'); };
FORMS['f-konmat'] = function (f) { var b = $('button[type=submit]', f); if (!S.ui.kf2) return toast('Pilih file terlebih dahulu.', 'bad'); busy(b, true, 'Mengunggah…'); Promise.resolve(S.ui.kf2).then(function (x) { if (!x) { busy(b, false); return; } return api('koMeterai', { id: f.getAttribute('data-id'), file: x }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); konPasang(r.data); toast('Versi bermeterai disimpan.', 'ok'); }); }); };

/* ═════════ LEMBUR: terisi otomatis dari check-out ═════════ */
AMAN_ULANG.lembur = 1;
var LEM_ST = { 'Perlu Alasan': 'terlambat', Menunggu: 'menunggu', Disetujui: 'disetujui', Ditolak: 'ditolak', Dibatalkan: 'dibatalkan' };
function lemPasang(d) { S.b.lembur = d; lemHitung(d.n); }
function lemHitung(n) {
  if (n) S.b.lem = n; var k = S.b.lem || {}, j = (k.isi || 0) + (k.setuju || 0);
  $$('.side [data-nav=lembur]').forEach(function (e) { var b = $('.bd', e); if (b) b.remove(); if (j) e.insertAdjacentHTML('beforeend', '<span class="bd">' + j + '</span>'); }); markNav();
}
function lemBanner() {
  var k = (S.b && S.b.lem) || {}, t = function (x) { return '<div class="banner warn kob">' + ic('clock') + '<span>' + x + '</span><button class="btn sm" data-a="go" data-p="lembur">Buka Lembur</button></div>'; };
  return (k.isi ? t(k.isi + ' lembur Anda belum diberi alasan, jadi belum bisa disetujui.') : '') + (k.setuju ? t(k.setuju + ' lembur menunggu persetujuan Anda.') : '');
}
(function () { var f = V.dash.html; V.dash.html = function () { return lemBanner() + f(); }; })();
function lemJam(z) { return esc(z.sf || 'Jam kerja') + ' · masuk ' + z.jm + ', pulang ' + z.jp; }
function lemKartu(z, mode) {
  var ket = z.st === 'Menunggu' ? 'Menunggu ' + esc(z.tunggu) : z.st, kecil = z.jam2 && z.jam2 < z.jam ? '<small class="muted"> dari ' + z.jam + ' jam</small>' : '', c = [];
  if (z.alasan) c.push('<div>' + esc(z.alasan) + '</div>'); if (z.ok1) c.push('<div class="muted">Disetujui ' + esc(z.ok1) + (z.cat1 ? ': ' + esc(z.cat1) : '') + '</div>'); if (z.hrd || z.cat2) c.push('<div class="muted">' + (z.hrd ? (z.st === 'Ditolak' ? 'Ditolak ' : 'Disetujui ') + esc(z.hrd) : '') + (z.cat2 ? (z.hrd ? ': ' : '') + esc(z.cat2) : '') + '</div>'); if (z.pindah && z.st === 'Disetujui') c.push('<div class="muted">Dibayar pada gajian ' + esc(z.pindah) + '</div>');
  var b = ''; if (mode === 'saya' && z.st === 'Perlu Alasan') b = '<button class="btn sm pri" data-a="lemisi" data-id="' + z.id + '">Isi Alasan</button><button class="btn sm" data-a="lembukan" data-id="' + z.id + '">Bukan Lembur</button>';
  else if (mode === 'saya' && z.st === 'Menunggu' && !z.ok1) b = '<button class="btn sm" data-a="lemisi" data-id="' + z.id + '">Ubah Alasan</button>';
  else if (z.bisa) b = '<button class="btn sm pri" data-a="lemok" data-id="' + z.id + '">Setujui</button><button class="btn sm dng" data-a="lemno" data-id="' + z.id + '">Tolak</button>'; else if (mode === 'tim' && z.buka) b = '<button class="btn sm" data-a="lembuka" data-id="' + z.id + '">Ubah Keputusan</button>';
  return '<div class="card lemc"><div class="lemh">' + (mode === 'saya' ? '' : av(z.ini, z.nama)) + '<div class="lemt"><b>' + (mode === 'saya' ? fTgl(z.tgl, true) : esc(z.nama)) + '</b><span>' + (mode === 'saya' ? '' : fTgl(z.tgl, true) + ' · ') + lemJam(z) + '</span></div><div class="lemj"><b>' + (z.st === 'Disetujui' || z.jam2 ? z.jam2 : z.jam) + ' jam</b>' + kecil + '</div></div>' + (c.length ? '<div class="lemk">' + c.join('') + '</div>' : '') + '<div class="lemf"><span class="pill ' + LEM_ST[z.st] + '">' + ket + '</span><div class="kpx">' + b + '</div></div></div>';
}
V.lembur = {
  html: function () {
    var d = S.b.lembur, ap = isApr(), sy = S.b.me.lem !== false, t = S.ui.lemTab || (ap && (!sy || (S.b.lem || {}).setuju) ? 'masuk' : 'saya'), h = '<div class="ph"><div><h1>Lembur</h1><div class="sub">Terisi otomatis bila check-out minimal 1 jam setelah jam kerja selesai.</div></div></div>'; if (!d) return h + skel(4);
    if (ap) h += '<div class="seg" style="margin-bottom:20px;max-width:100%;overflow:auto">' + [['masuk', 'Perlu Persetujuan' + (d.masuk.length ? ' (' + d.masuk.length + ')' : '')], ['saya', 'Lembur Saya'], ['tim', 'Riwayat Tim']].filter(function (x) { return sy || x[0] !== 'saya'; }).map(function (x) { return '<button class="' + (x[0] === t ? 'on' : '') + '" data-a="lemtab" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var a = d[t], pr = slice(a, 'lemPg', 10); return h + (a.length ? '<div class="kol">' + pr.map(function (z) { return lemKartu(z, t); }).join('') + '</div>' + (a.length > 10 ? '<div class="card" style="max-width:900px;margin-top:14px">' + pager(a.length, 'lemPg', 10) + '</div>' : '') : '<div class="card">' + empty({ masuk: 'Tidak ada lembur yang menunggu keputusan Anda.', saya: 'Belum ada lembur.', tim: 'Belum ada lembur di tim Anda.' }[t], 'clock') + '</div>');
  },
  load: function () { bg('lembur', 'lembur', {}, lemPasang, 'lembur', 15000); }
};
ACT.lemtab = function (el) { S.ui.lemTab = el.getAttribute('data-v'); S.ui.lemPg = 1; rerender(); };
function lemCari(id) { var d = S.b.lembur || { saya: [], masuk: [], tim: [] }; return d.saya.concat(d.masuk, d.tim).filter(function (z) { return z.id === id; })[0]; }
function lemTanya(z, baru) {
  modal(mHead('Anda lembur ' + z.jam + ' jam') + '<form id="f-lemisi" data-id="' + z.id + '" novalidate><div class="mb" style="display:grid;gap:14px"><p class="muted" style="margin:0">' + (baru ? 'Check-out sudah tercatat. ' : '') + (z.batas ? 'Jam kerja selesai pukul ' + z.batas + '. ' : '') + 'Tulis alasannya supaya bisa disetujui atasan dan HRD.</p><div class="fld"><label for="lm-a">Alasan lembur</label><textarea class="inp" id="lm-a" maxlength="200" placeholder="mis. Melayani reservasi 30 orang">' + esc(z.alasan || '') + '</textarea></div></div><div class="mf"><button type="button" class="btn" data-a="lembukan" data-id="' + z.id + '">Bukan Lembur</button><button class="btn pri" type="submit">Ajukan</button></div></form>');
}
ACT.lemisi = function (el) { lemTanya(lemCari(el.getAttribute('data-id'))); };
function lemKirim(a, d, b, m) { busy(b, true, 'Menyimpan…'); return api(a, d).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 6000); closeModal(); lemPasang(r.data); S.fetched.lembur = Date.now(); basiPay(); if (S.page === 'lembur' || S.page === 'dash') rerender(); toast(m, 'ok'); }); }
FORMS['f-lemisi'] = function (f) { var v = $('#lm-a').value.trim(); if (v.length < 5) return toast('Tulis alasan lembur, minimal 5 huruf.', 'bad'); lemKirim('lemAlasan', { id: f.getAttribute('data-id'), alasan: v }, $('button[type=submit]', f), 'Lembur diajukan.'); };
ACT.lembukan = function (el) { var id = el.getAttribute('data-id'); confirmBox('Bukan lembur?', 'Catatan lembur ini dihapus dan tidak dibayar. Jam pulang Anda tidak berubah.', 'Ya, Bukan Lembur', function () { lemKirim('lemBukan', { id: id }, null, 'Dicatat bukan lembur.'); }, true); };
ACT.lemok = function (el) {
  var z = lemCari(el.getAttribute('data-id')), m = z.jam2 || z.jam, o = ''; for (var i = z.jam; i >= 1; i--) o += '<option value="' + i + '"' + (i === m ? ' selected' : '') + '>' + i + ' jam</option>';
  modal(mHead('Setujui lembur') + '<form id="f-lemok" data-id="' + z.id + '" novalidate><div class="mb" style="display:grid;gap:14px"><p style="margin:0"><b>' + esc(z.nama) + '</b><br><span class="muted">' + fTgl(z.tgl, true) + ' · ' + lemJam(z) + '<br>' + esc(z.alasan) + '</span></p><div class="fld"><label for="lo-j">Jam yang disetujui</label><select class="inp" id="lo-j">' + o + '</select></div><div class="fld"><label for="lo-c">Catatan <span class="opt">(wajib bila jam dikurangi)</span></label><input class="inp" id="lo-c" maxlength="200"></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Setujui</button></div></form>');
};
FORMS['f-lemok'] = function (f) { lemKirim('lemPutus', { id: f.getAttribute('data-id'), dec: 'setuju', jam: +$('#lo-j').value, note: $('#lo-c').value.trim() }, $('button[type=submit]', f), 'Lembur disetujui.'); };
ACT.lemno = function (el) { var z = lemCari(el.getAttribute('data-id')); modal(mHead('Tolak lembur') + '<form id="f-lemno" data-id="' + z.id + '" novalidate><div class="mb"><p style="margin:0 0 14px"><b>' + esc(z.nama) + '</b> · ' + fTgl(z.tgl, true) + ' · ' + z.jam + ' jam</p><div class="fld"><label for="ln-c">Alasan penolakan</label><textarea class="inp" id="ln-c" maxlength="200"></textarea></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri dng" type="submit">Tolak</button></div></form>'); };
FORMS['f-lemno'] = function (f) { var v = $('#ln-c').value.trim(); if (v.length < 3) return toast('Tulis alasan penolakan.', 'bad'); lemKirim('lemPutus', { id: f.getAttribute('data-id'), dec: 'tolak', note: v }, $('button[type=submit]', f), 'Lembur ditolak.'); };
ACT.lembuka = function (el) { var id = el.getAttribute('data-id'); confirmBox('Ubah keputusan?', 'Lembur ini kembali menunggu keputusan HRD dan sementara tidak dihitung di Payroll.', 'Ubah', function () { lemKirim('lemBuka', { id: id }, null, 'Silakan putuskan ulang.').then(function () { S.ui.lemTab = 'masuk'; if (S.page === 'lembur') rerender(); }); }); };

/* ═════════ SURAT PERINGATAN (SP) ═════════ */
SUB.spform = SUB.spbaca = 'sp'; AMAN_ULANG.sp = AMAN_ULANG.spGet = AMAN_ULANG.spBaru = AMAN_ULANG.spPdf = AMAN_ULANG.spLihat = 1;
var SP_ST = { Terbit: ['Menunggu diterima', 'menunggu'], Diterima: ['Diterima', 'aktif'], 'Menolak TTD': ['Menolak tanda tangan', 'terlambat'], Dicabut: ['Dicabut', 'dibatalkan'] }, SP_WARNA = { 1: 'terlambat', 2: 'terlambat', 3: 'ditolak' };
function hrdOk() { return isEmp() && S.b.me.peran === 'Admin'; }
function spPasang(l) { S.b.spl = l; S.b.sp = l.n; var j = l.n.baca; $$('.side [data-nav=sp]').forEach(function (e) { var b = $('.bd', e); if (b) b.remove(); if (j) e.insertAdjacentHTML('beforeend', '<span class="bd">' + j + '</span>'); }); markNav(); }
function spPil(z) { return '<span class="pill ' + SP_WARNA[z.lv] + '">SP-' + z.lv + '</span>'; }
function spMasa(z) { return z.st === 'Dicabut' ? 'Dicabut' : z.lv === 3 ? 'Hubungan kerja berakhir ' + fTgl(z.sampai) : z.aktif ? 'Berlaku s/d ' + fTgl(z.sampai) : 'Berakhir ' + fTgl(z.sampai); }
(function () {
  var f = V.dash.html; V.dash.html = function () {
    var k = (S.b && S.b.sp) || {}, h = ''; if (k.baca) h += '<div class="banner warn kob">' + ic('alert-c') + '<span>Ada surat dari HRD yang perlu Anda baca.</span><button class="btn sm" data-a="go" data-p="sp">Baca Surat</button></div>';
    if (k.akhir && k.akhir.length) h += '<div class="banner warn kob">' + ic('alert-c') + '<span>Hubungan kerja sudah berakhir menurut SP-3, tetapi akunnya masih aktif: ' + esc(k.akhir.join(', ')) + '.</span><button class="btn sm" data-a="go" data-p="karyawan">Nonaktifkan</button></div>'; return h + f();
  };
})();
V.sp = {
  html: function () {
    var h = hrdOk(), d = S.b.spl, tab = S.ui.spTab || 'Berlaku', o = '<div class="ph"><div><h1>Surat Peringatan</h1><div class="sub">' + (h ? 'SP-1 teguran tertulis, SP-2 skorsing 2 hari, SP-3 pengakhiran hubungan kerja.' : 'Surat resmi dari HRD untuk Anda.') + '</div></div>' + (h ? '<div class="acts"><button class="btn pri" data-a="spbuat">' + ic('plus') + 'Terbitkan SP</button></div>' : '') + '</div>'; if (!d) return o + skel(4);
    var a = d.items.filter(function (z) { return !h || tab === 'Semua' || (tab === 'Berlaku' ? z.aktif : !z.aktif); });
    if (h) o += '<div class="seg" style="margin-bottom:20px">' + ['Berlaku', 'Sudah Berakhir', 'Semua'].map(function (t) { return '<button class="' + (t === tab ? 'on' : '') + '" data-a="sptab" data-v="' + t + '">' + t + '</button>'; }).join('') + '</div>';
    return o + (a.length ? '<div class="kol">' + a.map(function (z) { return '<div class="card koc" data-a="spbuka" data-id="' + z.id + '" role="button" tabindex="0"><div class="lr">' + (h ? av(z.ini, z.nama) : spPil(z)) + '<div class="t"><b>' + (h ? esc(z.nama) : 'Surat Peringatan ' + z.lv) + '</b><span>' + esc(z.nomor) + ' · ' + fTgl(z.tgl) + '</span></div></div><div class="kom">' + (h ? spPil(z) : '') + '<span class="muted">' + spMasa(z) + '</span><span class="pill ' + SP_ST[z.st][1] + '">' + SP_ST[z.st][0] + '</span></div></div>'; }).join('') + '</div>' : '<div class="card">' + empty(h ? 'Tidak ada surat peringatan di bagian ini.' : 'Tidak ada surat peringatan.', 'file') + '</div>');
  },
  load: function () { bg('sp', 'sp', {}, spPasang, 'sp', 15000); }
};
ACT.sptab = function (el) { S.ui.spTab = el.getAttribute('data-v'); rerender(); };
ACT.spbuka = function (el) { S.ui.sb = null; S.ui.sbId = el.getAttribute('data-id'); S.ui.ttd = []; S.ui.ttdOk = false; S.ui.spTg = ''; go('spbaca'); };
ACT.spbuat = function () {
  var a = (S.b.karyawan || []).filter(function (k) { return k.aktif && k.id !== S.b.me.id; }); if (!a.length) return toast('Belum ada karyawan.', 'bad');
  modal(mHead('Terbitkan SP untuk siapa?') + '<form id="f-spbuat" novalidate><div class="mb"><div class="fld"><label for="sb-e">Karyawan</label><select class="inp" id="sb-e">' + a.map(function (k) { return '<option value="' + k.id + '">' + esc(k.nama) + ' · ' + esc(k.jabatan) + (k.sp ? ' (SP-' + k.sp.lv + ' berlaku)' : '') + '</option>'; }).join('') + '</select></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri" type="submit">Lanjut</button></div></form>');
};
FORMS['f-spbuat'] = function (f) { var b = $('button[type=submit]', f); busy(b, true, 'Menyiapkan…'); api('spBaru', { emp: $('#sb-e').value }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); closeModal(); var x = r.data; S.ui.sf = { x: x, d: { emp: x.emp, lv: x.lv, nomor: x.nomor[x.lv], kejadian: today(), pelanggaran: '', ketentuan: '', perbaikan: '', loncat: '', skorsMulai: '', dibayar: null, efektif: '', p1nama: x.p1nama, p1jab: x.p1jab } }; go('spform'); }); };

/* ── Form ── */
function spI(k, l, a, o) { var v = S.ui.sf.d[k]; return '<div class="fld"><label for="sf-' + k + '">' + l + '</label><input class="inp" id="sf-' + k + '" data-in="sf" data-f="' + k + '" value="' + esc(v) + '" ' + (a || '') + '>' + (o || '') + '</div>'; }
function spT(k, l, n, ph) { return '<div class="fld"><label for="sf-' + k + '">' + l + '</label><textarea class="inp" id="sf-' + k + '" data-in="sf" data-f="' + k + '" rows="' + n + '" maxlength="1500" placeholder="' + ph + '">' + esc(S.ui.sf.d[k]) + '</textarea></div>'; }
V.spform = {
  html: function () {
    var s = S.ui.sf; if (!s) return V.sp.html(); var d = s.d, x = s.x, lv = +d.lv, seb = x.riwayat.filter(function (z) { return z.aktif && z.lv === lv - 1; })[0], JD = { 1: 'Teguran tertulis', 2: 'Skorsing 2 hari', 3: 'Pengakhiran hubungan kerja' };
    return '<button class="back" data-a="go" data-p="sp">' + ic('arrow-l') + 'Surat Peringatan</button><div class="ph"><div><h1>' + esc(x.nama) + '</h1><div class="sub">' + esc(x.jabatan) + '</div></div></div><div class="koe"><div class="card kog"><h3>Tingkat</h3><div class="spl">' + [1, 2, 3].map(function (n) { return '<button class="' + (n === lv ? 'on' : '') + '" data-a="splv" data-v="' + n + '" aria-pressed="' + (n === lv) + '"><b>SP-' + n + '</b><span>' + JD[n] + '</span>' + (n === x.lv ? '<small>Disarankan</small>' : '') + '</button>'; }).join('') + '</div>' +
      (x.riwayat.length ? '<div class="muted" style="font-size:13px">Riwayat: ' + x.riwayat.map(function (z) { return 'SP-' + z.lv + ' ' + fTgl(z.tgl) + ' (' + spMasa(z).replace(/^./, function (c) { return c.toLowerCase(); }) + ')'; }).join('; ') + '</div>' : '<div class="muted" style="font-size:13px">Belum pernah menerima SP.</div>') +
      (lv > 1 && !seb ? '<div class="banner warn">' + ic('alert-c') + '<span>Tidak ada SP-' + (lv - 1) + ' yang masih berlaku. Menurut UU 27/2026, SP diberikan berurutan. Melompatinya berisiko digugat.</span></div>' + spT('loncat', 'Alasan diterbitkan langsung', 2, 'Tuliskan pertimbangannya') : '') +
      (lv === 3 ? '<div class="banner warn">' + ic('alert-c') + '<span>SP-3 memberitahukan maksud pengakhiran. PHK tetap memerlukan kesepakatan tertulis dengan karyawan atau putusan lembaga perselisihan. Konsultasikan dengan Disnaker sebelum menerbitkan.</span></div>' : '') + '</div>' +
      '<div class="card kog"><h3>Pelanggaran</h3><div class="grid2">' + spI('nomor', 'Nomor surat', 'maxlength="60"') + spI('kejadian', 'Tanggal kejadian', 'type="date" max="' + today() + '"') + '</div>' + (x.daftar.length ? '<div class="fld"><label for="sf-pilih">Ambil dari pasal kontrak</label><select class="inp" id="sf-pilih" data-ch="sfpilih"><option value="">Pilih pelanggaran…</option>' + x.daftar.map(function (g, i) { return '<optgroup label="' + esc(g.g) + '">' + g.i.map(function (q, j) { return '<option value="' + i + '.' + j + '">' + esc(q.t.length > 90 ? q.t.slice(0, 88) + '…' : q.t) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select></div>' : '') +
      spT('ketentuan', 'Ketentuan yang dilanggar', 2, 'mis. Pasal 9 huruf B.a: Tidak masuk kerja tanpa pemberitahuan yang sah') + spT('pelanggaran', 'Uraian kejadian', 4, 'Tulis apa yang terjadi, kapan, dan di mana. Sebutkan fakta saja.') + (lv < 3 ? spT('perbaikan', 'Perbaikan yang diharapkan', 2, 'mis. Wajib memberi kabar ke atasan sebelum jam kerja') : '') + '</div>' +
      (lv === 2 ? '<div class="card kog"><h3>Skorsing 2 hari</h3><div class="grid2">' + spI('skorsMulai', 'Mulai tanggal', 'type="date" min="' + today() + '"', '<span class="muted" style="font-size:12px">Dua hari berurutan. Jangan pilih hari liburnya.</span>') + '<div class="fld"><label>Upah selama skorsing</label><div class="seg" style="justify-self:start">' + [[true, 'Dibayar'], [false, 'Tidak dibayar']].map(function (q) { return '<button type="button" class="' + (d.dibayar === q[0] ? 'on' : '') + '" data-a="spbayar" data-v="' + (q[0] ? 1 : '') + '" aria-pressed="' + (d.dibayar === q[0]) + '">' + q[1] + '</button>'; }).join('') + '</div></div></div>' + (d.dibayar === false ? '<div class="banner warn">' + ic('alert-c') + '<span>UU 27/2026 mengartikan skors sebagai tidak bekerja dengan tetap menerima upah. Pastikan dulu ke Disnaker.</span></div>' : d.dibayar ? '<p class="muted" style="margin:0;font-size:13px">Dihitung seperti cuti: gaji pokok dan tunjangan jabatan dibayar, transport tidak.</p>' : '') + '</div>' : '') +
      (lv === 3 ? '<div class="card kog"><h3>Pengakhiran</h3><div class="grid2">' + spI('efektif', 'Tanggal efektif berakhir', 'type="date" min="' + today() + '"') + '</div><p class="muted" style="margin:0;font-size:13px">Akun tidak dimatikan otomatis. HRD akan diingatkan di Dashboard pada tanggal ini.</p></div>' : '') +
      '<div class="card kog"><h3>Yang menerbitkan</h3><div class="grid2">' + spI('p1nama', 'Nama', 'maxlength="80"') + spI('p1jab', 'Jabatan', 'maxlength="80"') + '</div></div></div><div class="kobar"><span class="tb-sp"></span><button class="btn pri" data-a="splihat">Lihat Surat</button></div>';
  }
};
INP.sf = function (el) { S.ui.sf.d[el.getAttribute('data-f')] = el.value; };
CHG.sfpilih = function (el) { var v = el.value.split('.'), q = v.length === 2 && S.ui.sf.x.daftar[v[0]].i[v[1]]; if (!q) return; var d = S.ui.sf.d; d.ketentuan = (d.ketentuan.trim() ? d.ketentuan.trim() + '\n' : '') + q.k + ': ' + q.t + '.'; rerender(); };
ACT.splv = function (el) { var d = S.ui.sf.d, x = S.ui.sf.x, lama = d.lv; d.lv = +el.getAttribute('data-v'); if (d.nomor === x.nomor[lama]) d.nomor = x.nomor[d.lv]; rerender(); };
ACT.spbayar = function (el) { S.ui.sf.d.dibayar = !!el.getAttribute('data-v'); rerender(); };
ACT.splihat = function (el) { busy(el, true, 'Menyiapkan…'); api('spLihat', S.ui.sf.d).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 6000); S.ui.sb = { baru: true, f: r.data.f, st: 'Draf' }; S.ui.sbId = ''; S.ui.ttd = []; S.ui.ttdOk = false; go('spbaca'); }); };

/* ── Pembaca + tanda tangan ── */
function spKertas(x) {
  var f = x.f, b2 = x.b2 || {}, br = function (s) { return tebal(s).replace(/\n/g, '<br>'); }, td = function (j, g, n, b) { return '<div>' + j + '<div class="gb">' + (g ? '<img src="data:image/png;base64,' + g + '" alt="Tanda tangan ' + esc(n) + '">' : '') + '</div><b><u>' + esc(n) + '</u></b><div>' + esc(b || '') + '</div></div>'; };
  return '<article class="kertas"><header>' + (S.brand.logo ? '<img src="' + S.brand.logo + '" alt="">' : '') + '<div><b>' + esc(f.kop.nama) + '</b><small>' + esc(f.kop.alamat) + '<br>' + esc(f.kop.kontak) + '</small></div></header>' + (x.st === 'Dicabut' ? '<p class="ct" style="color:#B91C1C;border:2px solid #B91C1C;padding:8px"><b>SURAT INI TELAH DICABUT</b><br>' + esc(x.cabut) + '</p>' : '') + '<h2>' + br(f.judul) + '</h2><p class="ct">Nomor: ' + esc(f.nomor) + '</p><p>Ditujukan kepada:</p><dl>' + [['Nama', f.p2.nama], ['Jabatan', f.p2.jabatan], ['Divisi', f.p2.divisi]].map(function (z) { return '<dt>' + z[0] + '</dt><dd>' + esc(z[1]) + '</dd>'; }).join('') + '</dl>' +
    f.par.map(function (p) { return p[0] === '>' ? '<p style="padding-left:24px">' + br(p.slice(1)) + '</p>' : '<p>' + br(p) + '</p>'; }).join('') + '<p>Diterbitkan pada ' + esc(f.tglPanjang) + '.</p><div class="duo">' + td('Yang menerbitkan,', x.t1, f.p1.nama, f.p1.jabatan) + td('Yang menerima,', x.t2, f.p2.nama, b2.tolak ? '(menolak menandatangani, saksi: ' + b2.saksi + ')' : f.p2.jabatan) + '</div></article>';
}
V.spbaca = {
  html: function () {
    var x = S.ui.sb, h = '<button class="back" data-a="go" data-p="' + (x && x.baru ? 'spform' : 'sp') + '">' + ic('arrow-l') + (x && x.baru ? 'Ubah isi' : 'Surat Peringatan') + '</button>'; if (!x) return h + skel(4); var gl = x.baru || x.giliran, st = SP_ST[x.st], ac = '';
    if (!x.baru) { if (x.hrd && x.st !== 'Dicabut') ac += '<button class="btn dng" data-a="spcabut">Cabut</button>'; if (x.hrd && x.st === 'Terbit') ac += '<button class="btn" data-a="sptolak">Menolak Tanda Tangan</button>'; ac += '<button class="btn pri" data-a="sppdf">' + ic('download') + 'Unduh PDF</button>'; }
    return h + '<div class="ph"><div><h1>' + (x.baru || x.hrd ? esc(x.f.p2.nama) : 'Surat Peringatan ' + x.f.lv) + '</h1><div class="sub">' + (x.baru ? 'Periksa isinya. Surat belum terkirim.' : '<span class="pill ' + st[1] + '">' + st[0] + '</span> ' + esc(x.f.nomor)) + '</div></div><div class="acts">' + ac + '</div></div>' + (x.giliran ? '<div class="banner info" style="margin-bottom:20px">' + ic('info') + '<span>Tanda tangan di bagian bawah hanya sebagai tanda terima. Kalau tidak setuju, tuliskan tanggapan Anda.</span></div>' : '') + spKertas(x) +
      (x.tg ? '<div class="card kobk"><b>Tanggapan karyawan</b><div style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(x.tg) + '</div></div>' : '') + (x.b1 ? '<div class="card kobk"><b>Catatan tanda tangan</b><div>Penerbit: ' + esc(x.b1.nama) + ' · ' + esc(x.b1.waktu) + ' WIB</div>' + (x.b2 ? '<div>' + (x.b2.tolak ? 'Penolakan dicatat ' : 'Penerima: ') + esc(x.b2.nama) + ' · ' + esc(x.b2.waktu) + ' WIB</div>' : '') + '<small>Kode dokumen ' + esc(x.kode) + '</small></div>' : '') +
      (gl ? '<div class="card kott"><h3>' + (x.baru ? 'Tanda tangan penerbit' : 'Tanda terima') + '</h3>' + (x.baru ? '' : '<div class="fld" style="margin:12px 0"><label for="sp-tg">Tanggapan Anda <span class="opt">(opsional)</span></label><textarea class="inp" id="sp-tg" data-in="sptg" maxlength="1000" rows="3">' + esc(S.ui.spTg || '') + '</textarea></div>') + '<p class="muted" style="margin:4px 0 12px">Tulis dengan jari atau mouse di kotak ini.</p><div class="kpad"><canvas id="ttd" aria-label="Bidang tanda tangan"></canvas><button class="btn sm" data-a="ttdulang">Ulangi</button></div><label class="kck"><input type="checkbox" id="ttd-ok"' + (S.ui.ttdOk ? ' checked' : '') + ' data-ch="ttdok"><span>' + (x.baru ? 'Isi surat sudah saya periksa dan sesuai dengan fakta. Setelah diterbitkan, isinya terkunci dan karyawan mendapat email.' : 'Saya, <b>' + esc(x.f.p2.nama) + '</b>, sudah menerima dan membaca surat ini.') + '</span></label><div class="kpx"><button class="btn pri" data-a="' + (x.baru ? 'spterbit' : 'spterima') + '">' + ic('check') + (x.baru ? 'Terbitkan SP-' + x.f.lv : 'Tanda Tangani Tanda Terima') + '</button></div></div>' : '');
  },
  mount: function () { if ($('#ttd')) padPasang($('#ttd')); },
  load: function () { var id = S.ui.sbId; if (S.ui.sb || !id) return; api('spGet', { id: id }).then(function (r) { if (S.ui.sbId !== id) return; if (!r.success) { toast(r.message, 'bad', 5000); return go('sp'); } S.ui.sb = r.data; if (S.page === 'spbaca') rerender(); }); }
};
INP.sptg = function (el) { S.ui.spTg = el.value; };
function spHasil(d) { spPasang(d.list); S.fetched.sp = Date.now(); S.ui.sb = d; S.ui.sbId = d.id; S.ui.ttd = []; S.ui.ttdOk = false; if (hrdOk()) { api('karyawan').then(function (z) { if (z.success && S.b) S.b.karyawan = z.data.list; }); S.abs = {}; S.tim = {}; S.rk = {}; S.fetched.dt = 0; basiPay(); } render(); window.scrollTo(0, 0); }
function spTtd(el, aksi, d, sibuk, m) { var g = padPng(); if (!g) return toast('Tanda tangan masih kosong atau terlalu pendek.', 'bad'); if (!S.ui.ttdOk) return toast('Centang pernyataan terlebih dahulu.', 'bad'); busy(el, true, sibuk); api(aksi, Object.assign({}, d, { ttd: g, setuju: true })).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 7000); S.ui.sf = null; spHasil(r.data); toast(m(r.data), r.data.email === false ? 'bad' : 'ok', 5000); }); }
ACT.spterbit = function (el) { spTtd(el, 'spTerbit', S.ui.sf.d, 'Menerbitkan…', function (d) { return d.email ? 'SP diterbitkan. Karyawan sudah diberi tahu lewat email.' : 'SP diterbitkan, tetapi emailnya gagal. Beri tahu karyawan secara langsung.'; }); };
ACT.spterima = function (el) { var x = S.ui.sb; spTtd(el, 'spTerima', { id: x.id, kode: x.kode, tanggapan: S.ui.spTg || '' }, 'Menyimpan…', function () { return 'Tanda terima tersimpan.'; }); };
ACT.sppdf = function (el) { busy(el, true, 'Menyiapkan…'); api('spPdf', { id: S.ui.sb.id }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000); dlB64(r.data.name, r.data.mime, r.data.b64); }); };
function tanyaTeks(id, jd, ket, lb, tb, bhy) { modal(mHead(jd) + '<form id="' + id + '" novalidate><div class="mb"><p class="muted" style="margin:0 0 14px">' + ket + '</p><div class="fld"><label for="tt-v">' + lb + '</label><input class="inp" id="tt-v" maxlength="300"></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Batal</button><button class="btn pri' + (bhy ? ' dng' : '') + '" type="submit">' + tb + '</button></div></form>'); }
ACT.sptolak = function () { tanyaTeks('f-sptolak', 'Karyawan menolak tanda tangan', 'SP tetap berlaku. Catat siapa yang menyaksikan saat surat disampaikan.', 'Nama saksi', 'Simpan'); };
ACT.spcabut = function () { tanyaTeks('f-spcabut', 'Cabut surat ini?', 'SP tidak berlaku lagi dan karyawan mendapat email. Skorsing yang belum dijalani ikut dibatalkan.', 'Alasan pencabutan', 'Cabut SP', true); };
function spAksi(f, a, k, m) { var b = $('button[type=submit]', f), d = { id: S.ui.sb.id }; d[k] = $('#tt-v').value.trim(); busy(b, true, 'Menyimpan…'); api(a, d).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 5000); closeModal(); spHasil(r.data); toast(m, 'ok'); }); }
FORMS['f-sptolak'] = function (f) { spAksi(f, 'spTolakTtd', 'saksi', 'Dicatat.'); }; FORMS['f-spcabut'] = function (f) { spAksi(f, 'spCabut', 'alasan', 'SP dicabut.'); };

/* ── Batalkan cuti yang sudah disetujui (HRD) ── */
ACT.cutibatal = function (el) {
  var x = findReq(el.getAttribute('data-id')), t = today(), jalan = x.mulai < t && x.selesai >= t; S.ui.cb = x.id;
  modal(mHead('Batalkan cuti ' + esc(x.nama) + '?') + '<form id="f-cutibatal" novalidate><div class="mb" style="display:grid;gap:14px"><p class="muted" style="margin:0">' + fTgl(x.mulai) + (x.selesai !== x.mulai ? ' – ' + fTgl(x.selesai) : '') + '. ' + (x.jenis === 'Cuti Tahunan' ? 'Sisa cutinya dikembalikan otomatis.' : 'Catatan absennya dihapus.') + '</p>' + (x.mulai !== x.selesai ? '<div class="fld"><label for="cb-d">Dibatalkan mulai</label><input class="inp" type="date" id="cb-d" min="' + x.mulai + '" max="' + x.selesai + '" value="' + (jalan ? t : x.mulai) + '"><span class="muted" style="font-size:12px">Hari sebelum tanggal ini tetap tercatat cuti.</span></div>' : '') + (x.mulai < t ? '<div class="banner warn">' + ic('alert-c') + '<span>Hari yang sudah lewat dan dibatalkan akan menjadi Tidak Hadir, kecuali absennya direvisi.</span></div>' : '') + '<div class="fld"><label for="cb-a">Alasan</label><input class="inp" id="cb-a" maxlength="200"></div></div><div class="mf"><button type="button" class="btn" data-a="mclose">Kembali</button><button class="btn pri dng" type="submit">Batalkan Cuti</button></div></form>');
};
FORMS['f-cutibatal'] = function (f) {
  var b = $('button[type=submit]', f), a = $('#cb-a').value.trim(), e = $('#cb-d'), x = findReq(S.ui.cb); if (a.length < 3) return toast('Tulis alasannya.', 'bad'); busy(b, true, 'Membatalkan…');
  api('cutiCabut', { id: S.ui.cb, alasan: a, sebagian: !!(e && e.value > x.mulai), dari: e ? e.value : '' }).then(function (r) { busy(b, false); if (!r.success) return toast(r.message, 'bad', 6000); closeModal(); S.b.inbox = r.data.inbox; S.ui.pSel = ''; S.abs = {}; S.tim = {}; S.rk = {}; S.fetched.dt = S.fetched.cm = 0; basiPay(); markNav(); rerender(); api('karyawan').then(function (z) { if (z.success && S.b) S.b.karyawan = z.data.list; }); toast('Cuti dibatalkan.' + (r.data.kembali ? ' Sisa cuti kembali ' + r.data.kembali + ' hari.' : ''), 'ok', 5000); });
};

/* ── Template kontrak: samakan pasal sanksi dengan aturan SP di aplikasi ── */
var SP_PASAL = [[/berlaku selama 1 \(satu\) bulan sejak tanggal diterbitkan/g, 'berlaku selama 6 (enam) bulan sejak tanggal diterbitkan'], [/^c\. Surat Peringatan Kedua \(SP-2\)\.$/m, 'c. Surat Peringatan Kedua (SP-2) disertai skorsing selama 2 (dua) hari.'], [/^d\. Pengakhiran Hubungan Kerja\.$/m, 'd. Surat Peringatan Ketiga (SP-3) disertai Pengakhiran Hubungan Kerja.'], [/^Perusahaan berhak mengakhiri hubungan kerja apabila:$/m, 'Perusahaan menerbitkan Surat Peringatan Ketiga (SP-3) dan berhak mengakhiri hubungan kerja sesuai peraturan perundang-undangan apabila:']];
function spBedaPasal(a) { return a.some(function (p) { return /berlaku selama 1 \(satu\) bulan sejak tanggal diterbitkan/.test(p.t) && /SP-1/.test(p.t); }); }
ACT.spselaras = function () { var e = S.ui.kt; e.pasal.forEach(function (p, i) { if (!/SP-1/.test(p.t)) return; SP_PASAL.forEach(function (r) { p.t = p.t.replace(r[0], r[1]); }); e.buka = i; }); e.ubah = e.isiUbah = true; rerender(); toast('Pasal sanksi disesuaikan. Periksa isinya, lalu tekan Simpan Template.', 'ok', 6000); };
(function () { var f = V.kontpl.html; V.kontpl.html = function () { var h = f(), e = S.ui.kt; if (!e || e.j === 'kop' || !spBedaPasal(e.pasal)) return h; return h.replace('<div class="koe">', '<div class="banner warn kob" style="max-width:900px">' + ic('alert-c') + '<span>Pasal sanksi masih menulis SP berlaku 1 bulan, tanpa skorsing dan SP-3. Aplikasi memakai 6 bulan.</span><button class="btn sm" data-a="spselaras">Sesuaikan Pasal</button></div><div class="koe">'); }; })();

/* ═════════ TUTUP BUKU GAJI ═════════ */
function bukuU() { return S.ui.tb = S.ui.tb || { ym: '', opsi: null, d: {} }; }
function bukuMuat(paksa) { var u = bukuU(), ym = u.ym, d = u.d[ym]; if (!paksa && d && Date.now() - d._t < 20000) return; api('payTutup', ym ? { ym: ym } : {}).then(function (r) { if (!S.b || !pay()) return; if (!r.success) return toast(r.message, 'bad', 5000); if (ym === u.ym) bukuPasang(r.data); }); }
function bukuPasang(x) { var u = bukuU(); x.buku._t = Date.now(); u.opsi = x.opsi; u.ym = x.buku.ym; u.d[u.ym] = x.buku; if (S.page === 'payroll' && payU().tab === 'buku') rerender(); }
function bukuKini() { var u = bukuU(); return u.d[u.ym]; }
function bukuTombol() {
  var b = bukuKini(); if (!b) return ''; var h = '<button class="btn" data-a="tblap"' + (b.total ? '' : ' disabled') + '>' + ic('file') + 'Laporan</button>';
  return h + (b.kunci ? '<button class="btn" data-a="tbbuka">' + ic('pencil') + 'Buka Kunci</button>' : '<button class="btn pri" data-a="tbkunci"' + (b.siap && b.total ? '' : ' disabled') + '>' + ic('lock') + 'Kunci Tutup Buku</button>');
}
function payBuku() {
  var u = bukuU(), b = bukuKini(); if (!u.opsi) return skel(5);
  var h = '<div class="card fbar"><select class="inp" data-ch="tbym" style="min-width:min(100%,290px)" aria-label="Bulan buku">' + u.opsi.map(function (o, i) { return '<option value="' + o.ym + '"' + (o.ym === u.ym ? ' selected' : '') + '>' + o.nama + (o.kunci ? ' ✓' : i ? '' : ' (berjalan)') + '</option>'; }).join('') + '</select></div>'; if (!b) return h + skel(5);
  var mg = b.ming.reduce(function (s, w) { return s + w.jml; }, 0), ban = function (k, i, t) { return '<div class="banner ' + k + '" style="margin-bottom:20px">' + ic(i) + '<span>' + t + '</span></div>'; }, sg = function (w) { return w.from === w.to ? fTgl(w.from) : fTgl(w.from) + ' – ' + fTgl(w.to); };
  if (b.kunci) h += ban('ok', 'lock', 'Dikunci ' + esc(b.oleh) + ' pada ' + fTgl(b.waktu.slice(0, 10)) + '. Angkanya tidak berubah lagi. ' + (/^Terkirim/.test(b.lapor) ? 'Laporan sudah dikirim ke owner.' : b.lapor ? 'Laporan ke owner belum terkirim (' + esc(b.lapor.replace('Gagal: ', '')) + ').' : 'Laporan belum dikirim ke owner.'));
  else if (!b.siap) h += ban('info', 'clock', 'Bulan ini masih berjalan, angkanya sementara. Bisa dikunci setelah ' + fTgl(b.to, true) + '.');
  else if (b.belum.length) h += ban('warn', 'alert-c', 'Belum disetujui: ' + b.belum.map(function (w) { return (w.bulanan ? 'gaji bulanan ' : 'gaji mingguan ') + sg(w); }).join(', ') + '. Setujui dulu di Proses Gaji sebelum mengunci.');
  else h += ban('info', 'info', 'Semua sudah siap. Periksa angkanya, lalu kunci.');
  if (b.lewat.length) h += ban('warn', 'alert-c', 'Tidak termasuk periode yang belum disetujui saat dikunci: ' + b.lewat.map(sg).join(', ') + '.');
  h += '<div class="g3p"><div class="card stat"><div class="t">Total Beban Gaji</div><div class="n rpn">' + rp(b.total) + '</div></div><div class="card stat"><div class="t">Gaji Bulanan</div><div class="n rpn">' + rp(b.bul.jml) + '</div></div><div class="card stat"><div class="t">Gaji Mingguan</div><div class="n rpn">' + rp(mg) + '</div></div></div>';
  var ket = { awal: 'Bagian awal minggu, sisanya masuk bulan berikutnya', sisa: 'Sisa minggu dari bulan sebelumnya', '': '' }, st = function (w) { return '<span class="pill ' + (w.ok ? 'aktif">Disetujui' : 'menunggu">Belum disetujui') + '</span>'; };
  var br = [{ nm: 'Bulanan', w: b.bul, k: b.bul.rows.length + ' karyawan' }].concat(b.ming.map(function (w) { return { nm: 'Mingguan', w: w, k: ket[w.belah] }; }));
  h += '<div class="cards-m" style="margin-bottom:12px">' + br.map(function (x) { return '<div class="mcard"><div class="h"><div class="t"><b>' + sg(x.w) + '</b><div class="muted" style="font-size:12px;font-weight:400">' + x.nm + (x.k ? '. ' + x.k : '') + '</div></div><b style="white-space:nowrap">' + rp(x.w.jml) + '</b></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;font-size:13px"><span class="muted">Dibayar ' + fTgl(x.w.bayar) + '</span>' + st(x.w) + '</div></div>'; }).join('') + '</div>' +
    '<div class="card tcard hide-m"><div class="tw"><table class="tbl"><thead><tr><th>Jenis</th><th>Hari kerja yang dibukukan</th><th>Dibayar</th><th>Status</th><th class="uang">Masuk Buku</th></tr></thead><tbody>' + br.map(function (x) { return '<tr><td><b>' + x.nm + '</b></td><td>' + sg(x.w) + (x.k ? '<div class="muted" style="font-size:12px">' + x.k + '</div>' : '') + '</td><td>' + fTgl(x.w.bayar) + '</td><td>' + st(x.w) + '</td><td class="uang"><b>' + rp(x.w.jml) + '</b></td></tr>'; }).join('') + '</tbody></table></div></div>';
  return h + '<p class="muted" style="font-size:13px;margin-top:16px;max-width:70ch">Gaji mingguan tetap dibayar sekali tiap Sabtu. Tutup buku hanya membagi pencatatannya. Tambahan dan potongan dicatat di bagian akhir minggu. Kalau absensi direvisi setelah dikunci, selisihnya masuk bulan berikutnya.</p>';
}
CHG.tbym = function (el) { bukuU().ym = el.value; rerender(); bukuMuat(); };
function bukuKunci(lewati) { var b = bukuKini(); api('payTutupKunci', { ym: b.ym, total: b.total, lewati: !!lewati }).then(function (r) { if (!r.success) { toast(r.message, 'bad', 6000); return bukuMuat(true); } bukuPasang(r.data); pay().per = {}; toast('Tutup buku ' + r.data.buku.nama + ' dikunci.', 'ok'); }); }
ACT.tbkunci = function () {
  var b = bukuKini(), n = b.belum.length;
  confirmBox('Kunci tutup buku ' + b.nama + '?', n ? n + ' periode belum disetujui dan tidak akan masuk laporan bulan ini. Sebaiknya setujui dulu. Kalau gajinya memang dibayar di luar aplikasi, Anda bisa tetap mengunci.' : 'Total ' + rp(b.total) + '. Setelah dikunci, angkanya tidak berubah' + (pay().laporan.auto ? ' dan laporannya langsung dikirim ke owner.' : '.'), n ? 'Kunci Tanpa Periode Itu' : 'Kunci', function () { bukuKunci(n > 0); }, n > 0);
};
ACT.tbbuka = function () { var b = bukuKini(); confirmBox('Buka kunci ' + b.nama + '?', 'Angkanya dihitung ulang dari data terbaru dan perlu dikunci lagi.', 'Buka Kunci', function () { api('payTutupBuka', { ym: b.ym }).then(function (r) { if (!r.success) return toast(r.message, 'bad', 5000); bukuPasang(r.data); toast('Kunci dibuka.', 'ok'); }); }, true); };
ACT.tblap = function (el) {
  var b = bukuKini(); busy(el, true, 'Menyiapkan…');
  api('payTutupLap', { ym: b.ym }).then(function (r) {
    busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000);
    modal(mHead('Tutup buku ' + b.nama) + '<div class="mb" style="padding:0"><iframe id="lap-f" sandbox="allow-same-origin allow-modals" title="Pratinjau laporan" style="display:block;width:100%;height:58vh;border:0;background:#fff"></iframe></div><div class="mf" style="flex-wrap:wrap">' + (b.kunci ? '<button class="btn" data-a="tbmail">' + ic('mail') + (/^Terkirim/.test(b.lapor) ? 'Kirim Ulang ke Owner' : 'Kirim ke Owner') + '</button>' : '<span class="muted" style="margin-right:auto;font-size:13px">Sementara. Bisa dikirim ke owner setelah dikunci.</span>') + '<button class="btn" data-a="tbpdf">' + ic('pdf') + 'Unduh PDF</button><button class="btn pri" data-a="pylapcetak">' + ic('table') + 'Cetak</button></div>', true);
    $('#modal-root .modal').style.maxWidth = '1040px'; $('#lap-f').srcdoc = r.data.html;
  });
};
ACT.tbpdf = function (el) { busy(el, true, 'Menyiapkan…'); api('payTutupPdf', { ym: bukuU().ym }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000); dlB64(r.data.name, 'application/pdf', r.data.b64); toast('PDF diunduh.', 'ok'); }); };
ACT.tbmail = function (el) { if (!pay().laporan.email) return toast('Isi dulu email owner di Aturan & Akses.', 'bad', 5000); busy(el, true, 'Mengirim…'); api('payTutupKirim', { ym: bukuU().ym }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 6000); closeModal(); bukuPasang(r.data); toast('Laporan terkirim ke ' + pay().laporan.email + '.', 'ok'); }); };

/* ═════════ APLIKASI TERPASANG (PWA) ═════════ */
var PWA = { ajak: null };
function terpasang() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
function iOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); }
function bisaPasang() { return !terpasang() && (!!PWA.ajak || iOS()); }
function tombolPasang(cls) { return '<button class="' + cls + ' pasang' + (bisaPasang() ? '' : ' hidden') + '" data-a="pasang">' + ic('download') + '<span>Pasang Aplikasi</span></button>'; }
function segarPasang() { $$('.pasang').forEach(function (b) { b.classList.toggle('hidden', !bisaPasang()); }); }
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); PWA.ajak = e; segarPasang(); });
window.addEventListener('appinstalled', function () { PWA.ajak = null; segarPasang(); toast('Aplikasi terpasang. Buka lewat ikonnya di layar utama.', 'ok', 5000); });
ACT.pasang = function () {
  closePops();
  if (PWA.ajak) { closeModal(); var a = PWA.ajak; PWA.ajak = null; a.prompt(); a.userChoice.then(segarPasang, segarPasang); return; }
  modal(mHead('Pasang di iPhone') + '<div class="mb"><ol class="langkah"><li>Buka halaman ini di <b>Safari</b>.</li><li>Tekan tombol <b>Bagikan</b> (kotak dengan panah ke atas).</li><li>Pilih <b>Tambah ke Layar Utama</b>, lalu tekan <b>Tambah</b>.</li></ol></div><div class="mf"><button class="btn pri" data-a="mclose">Mengerti</button></div>');
};
function cekSambungan() { var b = $('#luring'); if (navigator.onLine === false) { if (!b) document.body.insertAdjacentHTML('beforeend', '<div id="luring" role="status">Tidak ada internet. Absensi dan data belum bisa dikirim.</div>'); } else if (b) b.remove(); }
window.addEventListener('online', function () { cekSambungan(); if (!S.b && !S.tok && !L.url && !$('#view-login').classList.contains('hidden')) { L.galat = ''; viewLogin(); } });
window.addEventListener('offline', cekSambungan); cekSambungan();
if ('serviceWorker' in navigator && window.isSecureContext) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () { }); });

/* ═════════ AKSI (delegasi klik) ═════════ */
function closePops() { $$('.pop').forEach(function (p) { p.classList.add('hidden'); }); }
function togglePop(id, html) { var p = document.getElementById(id), was = !p.classList.contains('hidden'); closePops(); if (!was) { if (html != null) p.innerHTML = html; p.classList.remove('hidden'); } }
ACT.go = function (el) { var p = el.getAttribute('data-p'); closePops(); if (p === 'cutiForm' && !S.ui.cf) S.ui.cf = null; if (p === 'cutiForm' && S.ui.cf === null) S.ui.cf = { jenis: 'Cuti Tahunan', mulai: '', selesai: '', alasan: '', file: null }; go(p); };
ACT.glogin = ACT0.glogin; ACT.libur = ACT0.libur; ACT.liburbatal = ACT0.liburbatal; ACT.mclose = closeModal; ACT.theme = toggleTheme; ACT.logout = logout; ACT.hubhr = hubHR; ACT.emg = emgModal;
ACT.relogin = function () { L.galat = ''; viewLogin(); };
ACT.refresh = function (el) { S.fetched.dt = 0; S.fetched.ib = 0; busy(el, true, 'Memuat…'); Promise.all([api('dashTeam'), api('inbox')]).then(function (r) { busy(el, false); if (r[0].success) S.b.dashTeam = r[0].data; if (r[1].success) S.b.inbox = r[1].data; markNav(); if (S.page === 'dash') rerender(); toast('Data diperbarui.', 'ok', 1500); }); };
ACT.surelcoba = function (el) { busy(el, true, 'Mengirim…'); api('surelContoh').then(function (r) { busy(el, false); if (r.success && r.data.galat) { S.ui.sh = null; rerender(); } toast(!r.success ? r.message : r.data.galat ? 'Terkirim lewat akun aplikasi, karena email HRD gagal: ' + r.data.galat : 'Email contoh dikirim ke ' + r.data.ke + '.', r.success && !r.data.galat ? 'ok' : 'bad', 6000); }); };
ACT.dtab = function (el) { S.ui.dashTab = el.getAttribute('data-v'); gerakSiap(); rerender(); if (V.dash.load) V.dash.load(); };
ACT.atab = function (el) { S.ui.absTab = el.getAttribute('data-v'); S.ui.absPg = 1; rerender(); V.absensi.load(); };
ACT.checkin = function () { if (S.busyCk) return; if (S.b.cfg.lokasiAktif && navigator.geolocation) navigator.geolocation.getCurrentPosition(function () { }, function () { }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 20000 });   // bangunkan GPS selagi memilih shift
  if (S.b.cfg.modeShift) pilihShift(); else doCheck('in'); };
ACT.shift = function (el) { var s = el.getAttribute('data-s'); closeModal(); doCheck('in', s); };
 ACT.checkout = function () { confirmBox('Check-out sekarang?', 'Jam pulang Anda akan dicatat pada pukul ' + jNow().t.slice(0, 5) + '.', 'Ya, Check-out', function () { doCheck('out'); }); };
ACT.pg = function (el) { S.ui[el.getAttribute('data-k')] = +el.getAttribute('data-p'); rerender(); };
ACT.absTim = function () { S.ui.absTab = 'tim'; go('absensi'); };
var KELOLA = { payroll: 1, karyawan: 1, konhr: 1, pengaturan: 1 };
function isiMenu() {
  KELOLA.sp = S.b.me.peran === 'Admin' ? 1 : 0;
  var nav = navItems().slice(4), m = S.b.me, cur = SUB[S.page] || S.page, dark = document.documentElement.getAttribute('data-theme') === 'dark';
  var grup = function (j, a) { return a.length ? '<div><div class="mnt">' + j + '</div><div class="mng">' + a.map(function (x) { return '<button class="' + (x.k === cur ? 'on' : '') + '" data-a="mgo" data-p="' + x.k + '">' + ic(x.i) + '<span>' + x.l + '</span>' + (x.bd ? '<i class="bd" style="font-style:normal">' + x.bd + '</i>' : '') + '</button>'; }).join('') + '</div></div>' : ''; };
  return '<div class="mnp">' + av(inisialNama(m.nama), m.nama) + '<div><b>' + esc(m.nama) + '</b><small>' + esc(m.jabatan || m.peran || '') + '</small></div></div>' +
    grup('Untuk saya', nav.filter(function (x) { return !KELOLA[x.k]; })) + grup('Kelola', nav.filter(function (x) { return KELOLA[x.k]; })) +
    '<div class="mnb"><button data-a="mtema" role="switch" aria-checked="' + dark + '">' + ic(dark ? 'moon' : 'sun') + '<span>Mode gelap</span><i class="skl' + (dark ? ' on' : '') + '"></i></button>' + tombolPasang('') + '<button class="klr" data-a="mlogout">' + ic('logout') + '<span>Keluar</span></button></div>';
}
function inisialNama(n) { return String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase(); }
ACT.more = function () { modal(mHead('Menu') + '<div class="mb mn">' + isiMenu() + '</div>'); };
ACT.mtema = function () { toggleTheme(); var b = $('.modal .mn'); if (b) b.innerHTML = isiMenu(); };
ACT.mgo = function (el) { closeModal(); go(el.getAttribute('data-p')); }; ACT.mlogout = function () { closeModal(); logout(); };
ACT.mepop = function (e) { var dark = document.documentElement.getAttribute('data-theme') === 'dark', m = S.b.me; togglePop('me-pop', '<div style="padding:10px 10px 6px"><b>' + esc(m.nama) + '</b><div class="muted" style="font-size:12px">' + esc(m.email || m.peran) + '</div></div><button class="it" data-a="theme">' + ic(dark ? 'sun' : 'moon') + 'Mode ' + (dark ? 'terang' : 'gelap') + '</button>' + tombolPasang('it') + '<button class="it" data-a="logout">' + ic('logout') + 'Keluar</button>'); };
ACT.bell = function () {
  var items = [];
  if (isApr() && S.b.inbox) S.b.inbox.items.Menunggu.filter(function (x) { return x.canAct; }).slice(0, 6).forEach(function (x) { items.push('<button class="it" data-a="openreq" data-id="' + x.id + '">' + av(x.ini, x.nama, 'sm') + '<div style="min-width:0"><b style="display:block;font-size:13px">' + esc(x.nama) + '</b><span class="muted" style="font-size:12px">' + esc(x.jenis) + ' · ' + fTgl(x.mulai) + '</span></div></button>'); });
  else if (S.b.cutiMine) S.b.cutiMine.items.slice(0, 5).forEach(function (x) { items.push('<button class="it" data-a="go" data-p="cuti">' + ic('cal') + '<div><b style="display:block;font-size:13px">' + esc(x.jenis) + ' · ' + x.hari + ' hari</b>' + pillC(x) + '</div></button>'); });
  togglePop('bell-pop', '<div class="hd2">' + (isApr() ? 'Menunggu persetujuan' : 'Pengajuan cuti terakhir') + '</div>' + (items.join('') || '<div class="muted" style="padding:16px;text-align:center">Tidak ada notifikasi.</div>'));
};
ACT.openreq = function (el) { closePops(); S.ui.pTab = 'Menunggu'; S.ui.pSel = el.getAttribute('data-id'); go('persetujuan'); };
ACT.selreq = function (el) { S.ui.pSel = el.getAttribute('data-id'); rerender(); if (isMobile()) window.scrollTo(0, 0); };
ACT.ptab = function (el) { S.ui.pTab = el.getAttribute('data-v'); S.ui.pSel = ''; rerender(); };
ACT.decide = function (el) { var id = el.getAttribute('data-id'), d = el.getAttribute('data-d'); if (d === 'tolak') askReject(id); else confirmBox('Setujui pengajuan?', (findReq(id) || {}).akhir === false ? 'Pengajuan diteruskan ke HRD untuk keputusan akhir.' : 'Ini keputusan akhir. Absensi pada tanggal itu dicatat otomatis, dan sisa cuti berkurang bila jenisnya Cuti Tahunan.', 'Setujui', function () { decide(id, 'setuju'); }); };
ACT.qdec = function (el) { ACT.decide(el); };
ACT.lampiran = function (el) { showLampiran(el.getAttribute('data-id')); };
ACT.batal = function (el) {
  var id = el.getAttribute('data-id'); confirmBox('Batalkan pengajuan?', 'Pengajuan yang menunggu persetujuan akan dibatalkan.', 'Ya, Batalkan', function () {
    var c = S.b.cutiMine, snap = JSON.stringify(c); c.items.forEach(function (x) { if (x.id === id) x.status = 'Dibatalkan'; }); c.menunggu = Math.max(0, c.menunggu - 1); rerender();
    api('cutiBatal', { id: id }).then(function (r) { if (!r.success) { S.b.cutiMine = JSON.parse(snap); rerender(); return toast(r.message, 'bad'); } S.b.cutiMine = r.data.mine; rerender(); toast('Pengajuan dibatalkan.', 'ok'); });
  }, true);
};
ACT['xl-abs'] = function () { var m = S.ui.absMonth || today().slice(0, 7), d = S.abs[m]; if (!d) return; csv('riwayat-absensi-' + m + '.csv', ['Tanggal', 'Shift', 'Jam Masuk', 'Jam Pulang', 'Total Jam', 'Status', 'Keterangan'], d.rows.map(function (r) { return [r.tgl, r.sf, r.jm, r.jp, fDur(r.tot), r.st, r.ket]; })); };
ACT['pdf-abs'] = function (el) { pdfReq(el, { kind: 'absensi', month: S.ui.absMonth || today().slice(0, 7) }); };
ACT['xl-rk'] = function () { var d = S.rk[rkKey(rkParams())]; if (!d) return; csv('rekap-absensi-' + d.label + '.csv', ['Nama', 'Divisi', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Alpa', 'Libur', 'Shift 1', 'Middle', 'Shift 2', '% Kehadiran'], d.rows.map(function (r) { return [r.nama, r.divisi, r.hadir, r.terlambat, r.izin, r.sakit, r.cuti, r.alpa, r.libur, r.s1, r.md, r.s2, r.pct == null ? '' : r.pct + '%']; })); };
ACT['pdf-rk'] = function (el) { var p = rkParams(); p.kind = 'rekap'; pdfReq(el, p); };
ACT.rkp = function (el) { S.ui.rk.period = el.getAttribute('data-v'); S.ui.rkPg = 1; rerender(); V.laporan.load(); };
ACT.kadd = function () { S.ui.kf = { aktif: true }; go('karForm'); };
ACT.kedit = function (el) { var k = (S.b.karyawan || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; if (!k) return; S.ui.kf = JSON.parse(JSON.stringify(k)); go('karForm'); };
ACT.swk = function (el) { var on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-checked', on); };
ACT.stab = function (el) { S.ui.sh = null; S.ui.setTab = el.getAttribute('data-v'); rerender(); };
ACT.swset = function (el) { capJam(); var d = setDraft(), f = el.getAttribute('data-f'); d[f] = !d[f]; rerender(); };
ACT.myloc = function (el) { busy(el, true, 'Membaca…'); getPos().then(function (p) { busy(el, false); capJam(); var d = setDraft(); d.lokasiLat = p.latitude.toFixed(6); d.lokasiLng = p.longitude.toFixed(6); rerender(); toast('Koordinat diisi dari lokasi Anda (akurasi ±' + Math.round(p.accuracy) + ' m).', 'ok'); }, function (m) { busy(el, false); toast((m && m.m) || 'Lokasi belum terbaca.', 'bad', 5000); }); };
ACT.pickLogo = function () { $('#s-logo').click(); };
ACT.cancelLogo = function () { S.ui.logoPend = null; rerender(); };
ACT.saveLogo = function (el) {
  var l = S.ui.logoPend; if (!l) return; busy(el, true, 'Menyimpan…');
  api('logoSave', { file: { name: l.name, mime: l.mime, b64: l.b64 } }).then(function (r) { busy(el, false); if (!r.success) return toast(r.message, 'bad', 5000); S.ui.logoPend = null; applySettings(r.data); S.brand.logo = r.data.logo || ''; lsSet('hris_logo', S.brand.logo.length > 220000 ? '' : S.brand.logo); buildShell(); render(); toast('Logo berhasil diperbarui.', 'ok'); });
};
ACT.resetLogo = function () { confirmBox('Kembalikan logo default?', 'Logo perusahaan akan dihapus dan diganti ikon bawaan.', 'Ya, Kembalikan', function () { api('logoReset').then(function (r) { if (!r.success) return toast(r.message, 'bad'); applySettings(r.data); S.brand.logo = ''; lsSet('hris_logo', ''); buildShell(); render(); toast('Logo dikembalikan ke default.', 'ok'); }); }, true); };
ACT.libedit = function (el) { libEdit(el.getAttribute('data-t')); };
ACT.libdel = function (el) {
  var t = el.getAttribute('data-t'); confirmBox('Hapus hari libur?', fTglL(t) + ' akan dihapus dari daftar libur.', 'Hapus', function () {
    var st = S.b.settings, snap = JSON.stringify(st.libur); st.libur = st.libur.filter(function (h) { return h.tanggal !== t; }); rerender();
    api('liburDel', { tanggal: t }).then(function (r) { if (!r.success) { st.libur = JSON.parse(snap); rerender(); return toast(r.message, 'bad'); } st.libur = r.data.libur; S.b.libur = r.data.libur.map(function (h) { return h.tanggal; }); S.rk = {}; toast('Hari libur dihapus.', 'ok'); });
  }, true);
};

/* ═════════ INPUT, PERUBAHAN, FORM ═════════ */
INP.timq = deb(function (el) { S.ui.timQ = el.value; S.ui.timPg = 1; rerender(); }, 120);
INP.pq = deb(function (el) { S.ui.pQ = el.value; rerender(); }, 120);
INP.rkq = deb(function (el) { S.ui.rkQ = el.value; S.ui.rkPg = 1; rerender(); }, 120);
INP.kq = deb(function (el) { S.ui.kq = el.value; S.ui.kPg = 1; rerender(); }, 120);
INP.gsearch = deb(function (el) {
  var q = el.value.trim().toLowerCase(), pop = $('#gs-pop'); if (q.length < 2) { pop.classList.add('hidden'); return; }
  var out = [];
  navItems().filter(function (x) { return x.l.toLowerCase().indexOf(q) >= 0; }).forEach(function (x) { out.push('<button class="it" data-a="gsgo" data-p="' + x.k + '">' + ic(x.i) + '<span>' + x.l + '</span></button>'); });
  (S.b.karyawan || []).filter(function (k) { return k.nama.toLowerCase().indexOf(q) >= 0 || k.email.indexOf(q) >= 0; }).slice(0, 5).forEach(function (k) { out.push('<button class="it" data-a="gsemp" data-id="' + k.id + '">' + av(k.ini, k.nama, 'sm') + '<div><b style="display:block;font-size:13px">' + esc(k.nama) + '</b><span class="muted" style="font-size:12px">' + esc(k.jabatan) + '</span></div></button>'); });
  pop.innerHTML = out.join('') || '<div class="muted" style="padding:14px;text-align:center">Tidak ditemukan.</div>'; pop.classList.remove('hidden');
}, 100);
ACT.gsgo = function (el) { closePops(); $('#gs').value = ''; go(el.getAttribute('data-p')); };
ACT.gsemp = function (el) { closePops(); var k = S.b.karyawan.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; $('#gs').value = ''; S.ui.kq = k ? k.nama : ''; S.ui.kPg = 1; go('karyawan'); };
CHG.absmonth = function (el) { if (!/^\d{4}-\d{2}$/.test(el.value)) return; S.ui.absMonth = el.value; S.ui.absPg = 1; rerender(); V.absensi.load(); };
CHG.absf = function (el) { S.ui.absF = el.value; S.ui.absPg = 1; rerender(); };
CHG.timdate = function (el) { if (!el.value) return; S.ui.timDate = el.value; S.ui.timPg = 1; rerender(); V.absensi.load(); };
CHG.rkv = function (el) { var f = el.getAttribute('data-f'); if (!el.value) return; S.ui.rk[f] = el.value; S.ui.rkPg = 1; rerender(); V.laporan.load(); };
CHG.kdiv = function (el) { S.ui.kDiv = el.value; S.ui.kPg = 1; rerender(); }; CHG.kperan = function (el) { S.ui.kPeran = el.value; S.ui.kPg = 1; rerender(); }; CHG.kstat = function (el) { S.ui.kStat = el.value; S.ui.kPg = 1; rerender(); };

document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-a]');
  if (!t) { if (!e.target.closest('.pop') && !e.target.closest('.search')) closePops(); if (e.target.id === 'modal-root') closeModal(); return; }
  var a = t.getAttribute('data-a'); if (t.disabled) return;
  if (a !== 'mepop' && a !== 'bell' && !t.closest('.pop')) { if (!(t.closest('.pop'))) closePops(); }
  if (ACT[a]) { e.preventDefault(); ACT[a](t, e); }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { if ($('#modal-root').classList.contains('show')) closeModal(); else closePops(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.hasAttribute('data-a')) { e.preventDefault(); e.target.click(); }
  if (e.key === 'Tab' && $('#modal-root').classList.contains('show')) { var f = $$('#modal-root button,#modal-root input,#modal-root select,#modal-root textarea,#modal-root a[href]').filter(function (x) { return !x.disabled && x.offsetParent !== null; }); if (f.length) { var i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } } }
});
document.addEventListener('input', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-in'); if (k && INP[k]) INP[k](e.target); });
document.addEventListener('change', function (e) { var el = e.target, k = el.getAttribute && (el.getAttribute('data-ch') || el.id); if (k && CHG[k]) CHG[k](el); });
document.addEventListener('submit', function (e) {
  var f = e.target; e.preventDefault();
  if (f.id === 'f-emg') {
    var u = $('#e-u').value.trim(), p = $('#e-p').value, b = $('button[type=submit]', f); busy(b, true, 'Memeriksa…');
    api('login', { emg: { u: u, p: p } }).then(function (r) { busy(b, false); if (!r.success) { var x = $('#e-err'); x.innerHTML = ic('alert-c') + esc(r.message); x.classList.remove('hidden'); return; } closeModal(); setTok(r.data.token); startApp(r.data.boot); });
    return;
  }
  if (FORMS[f.id]) FORMS[f.id](f, e);
});
var wasM = isMobile();
window.addEventListener('resize', deb(function () { var m = isMobile(); if (m !== wasM) { wasM = m; if (S.b) rerender(); } }, 150));

/* ═════════ INISIALISASI ═════════ */
(function init() {
  var th = lsGet('hris_theme'); if (th) document.documentElement.setAttribute('data-theme', th);
  S.brand.nama = lsGet('hris_nama') || S.brand.nama; S.brand.logo = lsGet('hris_logo') || ''; buatLatar(); isiSplash();
  if (!URL_OK) return viewLogin('GAS_URL di js/config.js belum diisi dengan alamat /exec dari Apps Script.');
  catatTujuan(); var q = new URLSearchParams(location.search), kode = q.get('code'), st = q.get('state') || '', galat = q.get('error');
  if (kode || galat) history.replaceState(null, '', location.pathname);                     // bersihkan ?code=… dari alamat & riwayat
  if (kode) {                                                                                // kembali dari halaman Google
    var simpan = lsGet('hris_state'); try { localStorage.removeItem('hris_state'); } catch (e) { }
    if (!st || st !== simpan) return viewLogin('Login tidak selesai di browser yang sama. Silakan tekan Login dengan Google lagi.');
    showView('splash'); return doLogin({ code: kode, state: st });
  }
  if (galat) return viewLogin('Login Google dibatalkan.');
  var tok = ssGet('hris_tok'); if (!tok) return viewLogin();
  S.tok = tok; showView('splash');                                                           // halaman dimuat ulang: lanjutkan sesi
  api('boot').then(function (r) { if (r.success) startApp(r.data); else if (S.tok) { S.tok = ''; viewLogin(r.message + (r.code === 'NET' ? ' Muat ulang halaman untuk melanjutkan.' : '')); } });
})();
})();
