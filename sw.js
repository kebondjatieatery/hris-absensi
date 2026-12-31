/* Pekerja latar HRIS: hanya menyimpan berkas tampilan. Data dari server (absensi, gaji, kontrak) TIDAK pernah disimpan di sini. */
var AWALAN = 'hris-tampilan-', SIMPAN = AWALAN + '1', TUNGGU = 3000, macet = 0;
var AWAL = ['./', 'css/style.css', 'js/tema.js', 'js/config.js', 'js/vendor/chart.umd.js', 'js/app.js', 'manifest.json', 'ikon/ikon-192.png'];
var LINGKUP = new URL('./', self.location.href);

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SIMPAN).then(function (c) { return Promise.all(AWAL.map(function (u) { var a = new URL(u, LINGKUP).href; return fetch(a, { cache: 'no-cache' }).then(function (r) { if (r.ok) return c.put(a, r); }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {                       // hanya membersihkan simpanan HRIS sendiri; aplikasi lain di alamat yang sama tidak disentuh
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n.indexOf(AWALAN) === 0 && n !== SIMPAN; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); }));
});
/* Sekali terbukti lambat, berkas berikutnya langsung dari simpanan (15 detik) agar tidak menunggu berkali-kali. */
/* Internet dulu supaya selalu versi terbaru; simpanan dipakai bila internet mati atau terlalu lambat. */
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== LINGKUP.origin || u.pathname.indexOf(LINGKUP.pathname) !== 0) return;
  var kunci = u.origin + u.pathname.replace(/index\.html$/, '');       // tanpa ?code=… agar kode login tidak ikut tersimpan
  var jaringan = fetch(e.request.mode === 'navigate' ? kunci : u.href, { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) return r; var salinan = r.clone(); return caches.open(SIMPAN).then(function (c) { return c.put(kunci, salinan); }).catch(function () { }).then(function () { return r; });
  });
  var tiba = false; e.waitUntil(jaringan.then(function () { tiba = true; macet = 0; }, function () { tiba = true; }));
  e.respondWith(caches.match(kunci, { cacheName: SIMPAN }).then(function (ada) {
    if (!ada) return jaringan; return Promise.race([jaringan.then(function (r) { return r.ok ? r : ada; }, function () { return ada; }), new Promise(function (ok) { setTimeout(function () { if (!tiba && Date.now() - macet >= 15000) macet = Date.now(); ok(ada); }, Date.now() - macet < 15000 ? 0 : TUNGGU); })]);
  }));
});
