/* DuitKu Admin — aplikasi admin terpisah (buka: /admin.html).
   Fitur: login admin, ringkasan, daftar akun yang pernah masuk (dari koleksi "duitku_users"),
   masukan pengguna (koleksi "duitku_feedback"), aktivitas, tema terang/gelap, logout paksa, blokir akun,
   serta CRUD akun dan masukan. Data keuangan pengguna TIDAK dapat dibaca dari sini.
   Akses: hanya email sama dengan window.DUITKU_DEV_EMAIL (firebase-config.js) yang sudah terverifikasi;
   perlindungan sebenarnya ada pada Firestore Rules (lihat SETUP-FIREBASE.md → "Admin"). */
(function () {
  'use strict';
  var FB = window.DUITKU_FIREBASE || {}, DEMO = /[?&]demo=1/.test(location.search);
  var ADMIN = String(window.DUITKU_DEV_EMAIL || '').trim().toLowerCase();
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var root = $('#root'), auth = null, db = null, user = null;
  var S = { tab: 'ringkasan', users: [], fb: [], notes: {}, log: [], ann: [], trash: [], usage: [], modal: null, rulesOld: false, af: { k: 'all' }, loaded: false, loading: false, err: '', open: {}, busy: false, loginErr: '',
    uf: { q: '', show: 'all', sort: 'login', prov: 'all' }, ff: { kind: 'all', status: 'all', q: '', sort: 'new' } };
  var SQ = [['ease', 'Kemudahan'], ['usefulness', 'Manfaat'], ['design', 'Desain'], ['ai', 'Insight / AI'], ['recommend', 'Rekomendasi']];
  var ST = { baru: 'Baru', dibaca: 'Dibaca', selesai: 'Selesai' };
  var ONLINE = 6 * 60 * 1000, DAY = 864e5;

  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2200); }
  var SV = function (p, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 16) + '" height="' + (w || 16) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var IC = { shield: '<path d="M12 3 5 6v5.500c0 4.200 2.900 7.300 7 9 4.100-1.700 7-4.800 7-9V6z"/><path d="M9.500 12l1.800 1.800 3.400-3.600"/>', star: '<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1.100 5.800L12 16.800l-5.300 2.800 1.100-5.800L3.500 9.700l5.900-.8z"/>', refresh: '<path d="M20 11a8 8 0 0 0-14.500-3.500M4 4v4h4M4 13a8 8 0 0 0 14.500 3.500M20 20v-4h-4"/>', down: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>', trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/>', mail: '<rect x="3.500" y="5.500" width="17" height="13" rx="2.500"/><path d="m4 7.500 8 6 8-6"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>', moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>', plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', ban: '<circle cx="12" cy="12" r="8.500"/><path d="m6 6 12 12"/>', eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', out: '<path d="M9 4.500H6.500A2 2 0 0 0 4.500 6.500v11a2 2 0 0 0 2 2H9M15 8l4 4-4 4M19 12H9.500"/>' };

  /* ---------- waktu ---------- */
  function tm(v) { if (!v) return 0; if (typeof v === 'number') return v; if (v.toMillis) return v.toMillis(); return Date.parse(v) || 0; }
  var ms = tm;
  function nm(u) { return u.name || (u.email ? u.email.split('@')[0] : '') || 'Tanpa nama'; }
  function fdate(t) { if (!t) return '-'; return new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function ago(t) { if (!t) return '-'; var d = Date.now() - t; if (d < 60e3) return 'baru saja'; if (d < 3600e3) return Math.floor(d / 60e3) + ' menit lalu'; if (d < DAY) return Math.floor(d / 3600e3) + ' jam lalu'; if (d < 30 * DAY) return Math.floor(d / DAY) + ' hari lalu'; return fdate(t); }
  function day0(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }

  /* ---------- data ---------- */
  function normU(id, d) { return { id: id, uid: d.uid || id, name: d.name || '', email: d.email || '', provider: d.provider || 'Email', created: tm(d.createdAt), login: tm(d.lastLogin), seen: tm(d.lastSeen) || tm(d.lastLogin), logins: +d.logins || 0, device: d.device || '-', lang: d.lang || '', blocked: d.blocked === true, forced: tm(d.forceLogoutAt), manual: d.manual === true }; }
  function normA(id, d) { return { id: id, title: d.title || '', body: d.body || '', type: d.type || 'info', active: d.active !== false, t: tm(d.at), exp: tm(d.expires) }; }
  function normT(id, d) { return { id: id, col: d.col || '', orig: d.orig || '', title: d.title || '', sub: d.sub || '', note: d.note || '', deleted: tm(d.deletedAt), exp: tm(d.expireAt), data: d.data || {}, obj: null }; }
  function normL(id, d) { return { id: id, t: tm(d.t), action: d.action || '', target: d.target || '', detail: d.detail || '', admin: d.admin || '' }; }
  function normF(id, d) { return { id: id, uid: d.uid || '', note: d.adminNote || '', reply: d.reply || '', repliedAt: tm(d.repliedAt), manual: d.manual === true, kind: d.kind === 'kuesioner' ? 'kuesioner' : 'saran', t: tm(d.at), rating: +d.rating || 0, name: d.name || '', email: d.email || '', ua: d.ua || '', lang: d.lang || '', text: d.text || '', survey: d.survey || null, status: ST[d.status] ? d.status : 'baru' }; }
  function demoData() {
    var n = Date.now(), H = 3600e3, names = [['Muhammad Fadhil Abyan', 'fadhilabyan2008@gmail.com', 'Google', 'Android · Chrome (ponsel)', 14, 0.05, 42], ['Salsa Putri', 'salsa.putri@gmail.com', 'Google', 'Windows · Chrome (komputer)', 9, 3, 18], ['Raka Pratama', 'raka.pr@gmail.com', 'Email', 'Android · Chrome (ponsel)', 6, 20, 11], ['Dimas Aji', 'dimasaji@gmail.com', 'Google', 'Android · Chrome (ponsel)', 5, 26, 7], ['Nadia Rahma', 'nadia.r@gmail.com', 'Google', 'Android · Firefox (ponsel)', 4, 50, 9], ['Fikri Hakim', 'fikri.hakim@yahoo.com', 'Email', 'Windows · Edge (komputer)', 3, 80, 4], ['Putri Ayu', 'putriayu@gmail.com', 'Google', 'Android · Chrome (ponsel)', 2, 120, 3], ['Bagas Wicaksono', 'bagasw@gmail.com', 'Google', 'Windows · Chrome (komputer)', 1, 200, 2], ['Laras Wati', 'laras.wati@gmail.com', 'Email', 'Android · Firefox (ponsel)', 1, 400, 1]];
    var u = names.map(function (x, i) { return normU('u' + i, { name: x[0], email: x[1], provider: x[2], device: x[3], createdAt: new Date(n - x[4] * DAY).toISOString(), lastLogin: new Date(n - x[5] * H).toISOString(), lastSeen: new Date(n - (x[5] * H > 0 && i === 0 ? 2 * 60e3 : x[5] * H)).toISOString(), logins: x[6], lang: 'id-ID' }); });
    var ua = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36', f = [
      { kind: 'kuesioner', at: '2026-12-03T12:43:44Z', rating: 5, name: 'Muhammad Fadhil Abyan', email: 'fadhilabyan2008@gmail.com', ua: ua, survey: { ease: 'Sangat mudah', usefulness: 'Sangat bermanfaat', design: 'Keren dan profesional', ai: 'Ya, membantu', recommend: 'Pasti', used: ['Beranda & ringkasan saldo', 'Transaksi', 'Dompet', 'Anggaran', 'DuitKu Intelligence'], missing: '', bug: '', extra: '' } },
      { kind: 'saran', at: '2026-12-03T12:42:46Z', rating: 5, name: 'Muhammad Fadhil Abyan', email: 'fadhilabyan2008@gmail.com', ua: ua, text: 'Ya' },
      { kind: 'saran', at: '2026-12-02T09:10:00Z', rating: 3, name: 'Salsa Putri', email: 'salsa.putri@gmail.com', ua: 'Windows Chrome/150', text: 'Tampilannya bagus, tapi aku pengin ada pengingat tagihan lewat notifikasi. Kadang juga lupa catat transaksi kecil, mungkin bisa ada widget cepat.', status: 'dibaca' },
      { kind: 'kuesioner', at: '2026-12-01T20:00:00Z', rating: 4, name: 'Raka Pratama', email: '', ua: ua, survey: { ease: 'Mudah', usefulness: 'Bermanfaat', design: 'Bagus', ai: 'Cukup membantu', recommend: 'Mungkin', used: ['Transaksi', 'Dompet', 'Tabungan'], missing: 'Ekspor ke Excel per kategori', bug: 'Kalender sempat lambat di HP lama', extra: 'Lanjutkan!' }, status: 'selesai' },
      { kind: 'saran', at: '2026-10-08T08:00:00Z', rating: 3, name: 'Putri Ayu', email: 'putriayu@gmail.com', ua: ua, text: 'Tampilan awal agak membingungkan.', status: 'selesai' },
      { kind: 'saran', at: '2026-10-21T08:00:00Z', rating: 4, name: 'Bagas Wicaksono', email: 'bagasw@gmail.com', ua: ua, text: 'Fitur dompet sudah enak dipakai.', status: 'selesai' },
      { kind: 'saran', at: '2026-10-22T08:00:00Z', rating: 4, name: 'Laras Wati', email: '', ua: ua, text: 'Mantap, lanjutkan.', status: 'selesai' },
      { kind: 'saran', at: '2026-11-05T08:00:00Z', rating: 5, name: 'Nadia Rahma', email: 'nadia.r@gmail.com', ua: ua, text: 'Suka grafik statistiknya.', status: 'selesai' },
      { kind: 'saran', at: '2026-11-12T08:00:00Z', rating: 3, name: 'Fikri Hakim', email: 'fikri.hakim@yahoo.com', ua: ua, text: 'Kadang lambat saat sinkron.', status: 'dibaca' },
      { kind: 'saran', at: '2026-11-19T08:00:00Z', rating: 4, name: 'Raka Pratama', email: '', ua: ua, text: 'Intelligence cukup membantu.', status: 'selesai' },
      { kind: 'saran', at: '2026-11-30T08:00:00Z', rating: 2, name: 'Dimas Aji', email: 'dimasaji@gmail.com', ua: ua, text: 'Login Google kadang muter lama.' }];
    u[5].blocked = true; u[6].forced = n - 5 * H; u.push(normU('m1', { name: 'Tamu Uji Coba', email: 'tamu@contoh.com', provider: 'Manual', createdAt: new Date(n - 2 * DAY).toISOString(), manual: true }));
    var notes = { u1: 'Aktif memberi saran. Calon penguji fitur pengingat.', u5: 'Diblokir sementara: dugaan akun ganda.' };
    var log = [['Logout paksa', 'Putri Ayu', '', 5 * H], ['Blokir akun', 'Fikri Hakim', 'Dugaan akun ganda', 30 * H], ['Tambah akun manual', 'Tamu Uji Coba', '', 2 * DAY], ['Ubah status masukan', 'Salsa Putri', 'Dibaca', 3 * DAY]].map(function (x, i) { return normL('l' + i, { t: new Date(n - x[3]).toISOString(), action: x[0], target: x[1], detail: x[2], admin: 'fadhilabyan2008@gmail.com' }); });
    var ann = [{ title: 'Fitur baru: DuitKu Intelligence', body: 'Coba analisis Smart Spend Guard dan Smart Gold Partner di menu Intelligence.', type: 'baru', at: new Date(n - 2 * DAY).toISOString(), active: true }, { title: 'Pemeliharaan singkat', body: 'Malam ini pukul 23.00 WIB akan ada pemeliharaan sekitar 10 menit.', type: 'penting', at: new Date(n - 6 * DAY).toISOString(), active: false }].map(function (x, i) { return normA('a' + i, x); });
    var fbs = f.map(function (d, i) { return normF('f' + i, d); }); fbs[2].reply = 'Terima kasih masukannya! Pengingat tagihan lewat notifikasi sudah masuk daftar rencana kami.'; fbs[2].repliedAt = n - 1 * DAY;
    var uu = normU('ux1', { name: 'Akun Salah Hapus', email: 'salahhapus@contoh.com', provider: 'Google', createdAt: new Date(n - 20 * DAY).toISOString(), lastLogin: new Date(n - 9 * DAY).toISOString(), logins: 3, device: 'Android · Chrome (ponsel)' });
    var trash = [{ col: 'duitku_users', orig: 'ux1', title: 'Akun Salah Hapus', sub: 'salahhapus@contoh.com', t: 2 * DAY, obj: uu }, { col: 'duitku_feedback', orig: 'fx1', title: 'Rendi Saputra', sub: 'Saran · 1★ · Tidak suka warnanya', t: 12 * DAY }, { col: 'duitku_announce', orig: 'ax1', title: 'Uji coba pengumuman', sub: 'Info', t: 27 * DAY }].map(function (x, i) { var t = normT('t' + i, { col: x.col, orig: x.orig, title: x.title, sub: x.sub, deletedAt: new Date(n - x.t).toISOString(), expireAt: new Date(n - x.t + 30 * DAY).toISOString() }); t.obj = x.obj || null; return t; });
    var usage = []; for (var di = 0; di < 14; di++) { var dd = { sessions: 6 + (di * 7) % 9 }; ['dash', 'tx', 'cal', 'wal', 'stat', 'intel', 'bud', 'goal', 'debt', 'rec', 'rep', 'wrap', 'game', 'set'].forEach(function (k, ki) { dd[k] = Math.max(0, Math.round(dd.sessions * [3, 2.6, .5, 1.4, 1.1, .8, 1, .9, .3, .4, .5, .2, .15, .7][ki])); }); usage.push({ day: new Date(n - di * DAY).toISOString().slice(0, 10), data: dd }); }
    return { users: u, fb: fbs, notes: notes, log: log, ann: ann, trash: trash, usage: usage };
  }
  function load() {
    if (S.loading) return; S.err = ''; S.rulesOld = false; S.rulesBad = []; S.loading = true; draw();
    if (DEMO) { var d = demoData(); S.users = d.users; S.fb = d.fb; S.notes = d.notes; S.log = d.log; S.ann = d.ann; S.trash = d.trash; S.usage = d.usage; S.loaded = true; S.loading = false; draw(); return; }
    var soft = function (n) { return function (e) { S.rulesOld = true; S.rulesBad.push(n + ' (' + ((e && e.code) || 'error') + ')'); return null; }; };
    Promise.all([db.collection('duitku_users').limit(3000).get(), db.collection('duitku_feedback').orderBy('at', 'desc').limit(1000).get(), db.collection('duitku_admin_notes').get().catch(soft('duitku_admin_notes')), db.collection('duitku_admin_log').orderBy('t', 'desc').limit(200).get().catch(soft('duitku_admin_log')), db.collection('duitku_announce').limit(200).get().catch(soft('duitku_announce')), db.collection('duitku_trash').limit(500).get().catch(soft('duitku_trash')), db.collection('duitku_usage').orderBy(firebase.firestore.FieldPath.documentId(), 'desc').limit(30).get().catch(soft('duitku_usage'))]).then(function (r) {
      S.users = r[0].docs.map(function (s) { return normU(s.id, s.data()); }); S.fb = r[1].docs.map(function (s) { return normF(s.id, s.data()); });
      S.notes = {}; if (r[2]) r[2].docs.forEach(function (s) { S.notes[s.id] = (s.data() || {}).note || ''; }); S.log = r[3] ? r[3].docs.map(function (s) { return normL(s.id, s.data()); }) : [];
      S.ann = r[4] ? r[4].docs.map(function (s) { return normA(s.id, s.data()); }).sort(function (a, b) { return b.t - a.t; }) : [];
      S.fb.forEach(function (d) { if (S.notes['f_' + d.id]) d.note = S.notes['f_' + d.id]; });
      var nowT = Date.now(), allT = r[5] ? r[5].docs.map(function (s) { return normT(s.id, s.data()); }) : [], dead = allT.filter(function (t) { return t.exp && t.exp < nowT; });
      S.trash = allT.filter(function (t) { return !t.exp || t.exp >= nowT; }).sort(function (a, b) { return b.deleted - a.deleted; });
      dead.forEach(function (t) { db.collection('duitku_trash').doc(t.id).delete().catch(function () {}); });
      S.usage = r[6] ? r[6].docs.map(function (s) { return { day: s.id, data: s.data() || {} }; }) : [];
      S.loaded = true; S.loading = false; draw();
    }, function (e) { S.err = (e && e.code) || 'error'; S.loading = false; draw(); });
  }
  /* ---------- aksi admin ---------- */
  var SRV = function () { return DEMO ? Date.now() : firebase.firestore.FieldValue.serverTimestamp(); };
  function U(id) { return S.users.filter(function (x) { return x.id === id; })[0]; }
  function F(id) { return S.fb.filter(function (x) { return x.id === id; })[0]; }
  function addLog(action, target, detail) {
    var e = { id: 'x' + Date.now(), t: Date.now(), action: action, target: target || '', detail: detail || '', admin: user ? user.email : 'demo' }; S.log.unshift(e);
    if (!DEMO) db.collection('duitku_admin_log').add({ t: new Date().toISOString(), action: action, target: target || '', detail: detail || '', admin: e.admin }).catch(function () {});
  }
  function fail(e) { toast('Gagal: ' + ((e && e.code) || 'error') + (e && e.code === 'permission-denied' ? ' — perbarui Firestore Rules' : '')); }
  function dbDo(p, ok) { if (DEMO) { ok(); return; } p.then(ok, fail); }
  function setStatus(id, st) { var d = F(id); if (!d) return; var old = d.status; d.status = st; draw(); if (DEMO) return; db.collection('duitku_feedback').doc(id).update({ status: st }).then(function () { addLog('Ubah status masukan', d.name || d.email, ST[st]); }, function () { d.status = old; draw(); toast('Gagal memperbarui status'); }); }
  function delFb(id) { var d = F(id); if (!d || !confirm('Pindahkan masukan ini ke sampah?\nBisa dipulihkan dalam 30 hari.')) return; toTrash('duitku_feedback', id, d.name || d.email || 'Tanpa nama', (d.kind === 'saran' ? 'Saran' : 'Kuesioner') + (d.rating ? ' · ' + d.rating + '★' : '') + ((d.text || '') ? ' · ' + d.text.slice(0, 60) : ''), S.notes['f_' + id] || '', d, function () { S.fb = S.fb.filter(function (x) { return x.id !== id; }); delete S.notes['f_' + id]; S.modal = null; addLog('Hapus masukan (ke sampah)', d.name || d.email); draw(); toast('Dipindahkan ke sampah'); }); }
  function forceOut(id) {
    var u = U(id); if (!u || u.manual) return;
    if (!confirm('Keluarkan paksa ' + nm(u) + '?\nAkun ini akan logout dari DuitKu di perangkat yang sedang terbuka (perangkat offline akan logout saat tersambung lagi) dan harus masuk kembali.')) return;
    dbDo(db && db.collection('duitku_users').doc(id).update({ forceLogoutAt: SRV() }), function () { u.forced = Date.now(); addLog('Logout paksa', nm(u)); draw(); toast('Perintah logout paksa terkirim'); });
  }
  function forceAll() {
    var ids = S.users.filter(function (x) { return !x.manual && x.uid !== (user && user.uid); }).map(function (x) { return x.id; });
    if (!ids.length) { toast('Tidak ada akun'); return; }
    if (!confirm('Logout paksa SEMUA akun (' + ids.length + ' akun)?\nSemua pengguna harus masuk kembali.')) return;
    var done = function () { ids.forEach(function (i) { var u = U(i); if (u) u.forced = Date.now(); }); addLog('Logout paksa semua akun', ids.length + ' akun'); draw(); toast('Logout paksa dikirim ke ' + ids.length + ' akun'); };
    if (DEMO) { done(); return; }
    var chunks = []; for (var i = 0; i < ids.length; i += 400) chunks.push(ids.slice(i, i + 400));
    Promise.all(chunks.map(function (c) { var b = db.batch(); c.forEach(function (id) { b.update(db.collection('duitku_users').doc(id), { forceLogoutAt: SRV() }); }); return b.commit(); })).then(done, fail);
  }
  function blockToggle(id) {
    var u = U(id); if (!u) return; var to = !u.blocked;
    if (!confirm((to ? 'Blokir ' : 'Buka blokir ') + nm(u) + '?' + (to ? '\nAkun ini langsung dikeluarkan dan tidak bisa memakai DuitKu selama diblokir.' : ''))) return;
    var data = to ? { blocked: true, forceLogoutAt: SRV() } : { blocked: false };
    dbDo(db && db.collection('duitku_users').doc(id).update(data), function () { u.blocked = to; if (to) u.forced = Date.now(); addLog(to ? 'Blokir akun' : 'Buka blokir akun', nm(u)); draw(); toast(to ? 'Akun diblokir' : 'Blokir dibuka'); });
  }
  function delUser(id) {
    var u = U(id); if (!u) return;
    if (!confirm('Pindahkan akun ' + nm(u) + ' ke sampah?\nBisa dipulihkan dalam 30 hari.\n\nCatatan: ini hanya memindahkan catatan di Halaman Admin. Akun login Firebase Authentication tidak ikut terhapus (hapus lewat Firebase Console → Authentication). Bila pengguna masuk lagi, ia tercatat kembali.')) return;
    toTrash('duitku_users', id, nm(u), u.email || '-', S.notes[id] || '', u, function () { S.users = S.users.filter(function (x) { return x.id !== id; }); delete S.notes[id]; S.modal = null; addLog('Hapus akun (ke sampah)', nm(u)); draw(); toast('Dipindahkan ke sampah'); });
  }
  function saveUser(f, id) {
    var name = f.name.value.trim(), note = f.note.value.trim(), u = id ? U(id) : null;
    if (!id) {
      var email = f.email.value.trim(); if (!name && !email) { toast('Isi nama atau email'); return; }
      var nid = 'm' + Date.now(), iso = new Date().toISOString(), doc = { uid: nid, name: name, email: email, provider: f.provider.value, createdAt: iso, lastLogin: '', logins: 0, manual: true, device: '-', lang: '' };
      dbDo(db && db.collection('duitku_users').doc(nid).set(doc), function () { S.users.push(normU(nid, doc)); if (note) setNote(nid, note); addLog('Tambah akun manual', name || email); S.modal = null; draw(); toast('Akun ditambahkan'); });
      return;
    }
    var data = { name: name }; if (u.manual) { data.email = f.email.value.trim(); data.provider = f.provider.value; }
    dbDo(db && db.collection('duitku_users').doc(id).update(data), function () { u.name = name; if (u.manual) { u.email = data.email; u.provider = data.provider; } setNote(id, note); addLog('Ubah akun', nm(u)); S.modal = null; draw(); toast('Perubahan disimpan'); });
  }
  function setNote(id, note) { if (note) S.notes[id] = note; else delete S.notes[id]; if (DEMO) return; var r = db.collection('duitku_admin_notes').doc(id); (note ? r.set({ note: note, updatedAt: new Date().toISOString() }) : r.delete()).catch(function () {}); }
  function saveFb(f, id) {
    var d = id ? F(id) : null, v = { name: f.name.value.trim(), email: f.email.value.trim(), rating: +f.rating.value || 0, status: f.status.value }, note = f.note.value.trim();
    if (!d || d.kind === 'saran') v.text = f.text.value.trim();
    if (!d && !v.text) { toast('Isi saran tidak boleh kosong'); return; }
    if (d) {
      var uv = Object.assign({}, v); if (!DEMO) uv.adminNote = firebase.firestore.FieldValue.delete();
      dbDo(db && db.collection('duitku_feedback').doc(id).update(uv), function () { d.name = v.name; d.email = v.email; d.rating = v.rating; d.status = v.status; d.note = note; setNote('f_' + id, note); if ('text' in v) d.text = v.text; addLog('Ubah masukan', d.name || d.email); S.modal = null; draw(); toast('Perubahan disimpan'); });
    } else {
      var doc = Object.assign({ kind: 'saran', at: new Date().toISOString(), uid: user ? user.uid : 'demo', ua: 'Dibuat oleh admin', manual: true }, v);
      if (DEMO) { S.fb.unshift(normF('n' + Date.now(), doc)); S.fb[0].note = note; addLog('Tambah masukan', v.name || v.email); S.modal = null; draw(); toast('Masukan ditambahkan'); return; }
      db.collection('duitku_feedback').add(doc).then(function (r) { S.fb.unshift(normF(r.id, doc)); S.fb[0].note = note; setNote('f_' + r.id, note); addLog('Tambah masukan', v.name || v.email); S.modal = null; draw(); toast('Masukan ditambahkan'); }, fail);
    }
  }
  function saveReply(f, id) {
    var d = F(id); if (!d) return; var txt = f.reply.value.trim(), done = f.done && f.done.checked, iso = new Date().toISOString(), del = DEMO ? '' : firebase.firestore.FieldValue.delete();
    var data = txt ? { reply: txt, repliedAt: iso } : { reply: del, repliedAt: del }; if (txt && done) data.status = 'selesai';
    dbDo(db && db.collection('duitku_feedback').doc(id).update(data), function () { d.reply = txt; d.repliedAt = txt ? Date.now() : 0; if (txt && done) d.status = 'selesai'; addLog(txt ? 'Balas masukan' : 'Hapus balasan', d.name || d.email); S.modal = null; draw(); toast(txt ? 'Balasan terkirim ke pengguna' : 'Balasan dihapus'); });
  }
  function A_(id) { return S.ann.filter(function (x) { return x.id === id; })[0]; }
  function saveAnn(f, id) {
    var title = f.title.value.trim(), body = f.body.value.trim(); if (!title || !body) { toast('Judul dan isi wajib diisi'); return; }
    var exp = f.exp.value ? new Date(f.exp.value + 'T23:59:59').toISOString() : '', data = { title: title, body: body, type: f.type.value, active: f.active.checked, expires: exp };
    if (id) { var a = A_(id); dbDo(db && db.collection('duitku_announce').doc(id).update(data), function () { a.title = title; a.body = body; a.type = data.type; a.active = data.active; a.exp = exp ? Date.parse(exp) : 0; addLog('Ubah pengumuman', title); S.modal = null; draw(); toast('Pengumuman disimpan'); }); return; }
    data.at = new Date().toISOString();
    if (DEMO) { S.ann.unshift(normA('n' + Date.now(), data)); addLog('Buat pengumuman', title); S.modal = null; draw(); toast('Pengumuman dibuat'); return; }
    db.collection('duitku_announce').add(data).then(function (r) { S.ann.unshift(normA(r.id, data)); addLog('Buat pengumuman', title); S.modal = null; draw(); toast('Pengumuman dibuat'); }, fail);
  }
  function toggleAnn(id) { var a = A_(id); if (!a) return; var to = !a.active; dbDo(db && db.collection('duitku_announce').doc(id).update({ active: to }), function () { a.active = to; addLog(to ? 'Aktifkan pengumuman' : 'Nonaktifkan pengumuman', a.title); draw(); toast(to ? 'Pengumuman aktif' : 'Pengumuman dinonaktifkan'); }); }
  function delAnn(id) { var a = A_(id); if (!a || !confirm('Pindahkan pengumuman "' + a.title + '" ke sampah?\nBisa dipulihkan dalam 30 hari.')) return; toTrash('duitku_announce', id, a.title, AT[a.type], '', a, function () { S.ann = S.ann.filter(function (x) { return x.id !== id; }); addLog('Hapus pengumuman (ke sampah)', a.title); draw(); toast('Dipindahkan ke sampah'); }); }
  /* ---------- sampah (30 hari) ---------- */
  var TCOL = { duitku_users: 'Akun', duitku_feedback: 'Masukan', duitku_announce: 'Pengumuman' }, KEEP = 30 * DAY;
  function noteKey(col, id) { return col === 'duitku_feedback' ? 'f_' + id : col === 'duitku_users' ? id : ''; }
  function T(id) { return S.trash.filter(function (x) { return x.id === id; })[0]; }
  function toTrash(col, id, title, sub, note, obj, cb) {
    var iso = new Date().toISOString(), exp = new Date(Date.now() + KEEP).toISOString(), add = function (tid, data) { var t = normT(tid, { col: col, orig: id, title: title, sub: sub, note: note, deletedAt: iso, expireAt: exp, data: data || {} }); t.obj = obj; S.trash.unshift(t); cb(); };
    if (DEMO) { add('t' + Date.now(), {}); return; }
    var ref = db.collection(col).doc(id);
    ref.get().then(function (snap) {
      if (!snap.exists) throw { code: 'not-found' };
      var tr = db.collection('duitku_trash').doc(), b = db.batch(), nk = noteKey(col, id);
      b.set(tr, { col: col, orig: id, title: title, sub: sub, note: note || '', deletedAt: iso, expireAt: exp, data: snap.data() }); b.delete(ref); if (nk) b.delete(db.collection('duitku_admin_notes').doc(nk));
      return b.commit().then(function () { add(tr.id, snap.data()); });
    }).catch(fail);
  }
  function restore(tid) {
    var t = T(tid); if (!t) return;
    var fin = function () {
      S.trash = S.trash.filter(function (x) { return x.id !== tid; }); var nk = noteKey(t.col, t.orig);
      if (t.col === 'duitku_users') S.users.push(t.obj || normU(t.orig, t.data)); else if (t.col === 'duitku_feedback') { var f = t.obj || normF(t.orig, t.data); S.fb.push(f); S.fb.sort(function (a, b) { return b.t - a.t; }); } else if (t.col === 'duitku_announce') { S.ann.push(t.obj || normA(t.orig, t.data)); S.ann.sort(function (a, b) { return b.t - a.t; }); }
      if (t.note && nk) { S.notes[nk] = t.note; if (t.col === 'duitku_feedback') { var ff = F(t.orig); if (ff) ff.note = t.note; } }
      addLog('Pulihkan dari sampah', t.title); draw(); toast('Dipulihkan');
    };
    if (DEMO) { fin(); return; }
    var b = db.batch(); b.set(db.collection(t.col).doc(t.orig), t.data); var nk2 = noteKey(t.col, t.orig); if (t.note && nk2) b.set(db.collection('duitku_admin_notes').doc(nk2), { note: t.note, updatedAt: new Date().toISOString() }); b.delete(db.collection('duitku_trash').doc(tid)); b.commit().then(fin, fail);
  }
  function purge(tid) { var t = T(tid); if (!t || !confirm('Hapus permanen "' + t.title + '"?\nTidak bisa dipulihkan lagi.')) return; dbDo(db && db.collection('duitku_trash').doc(tid).delete(), function () { S.trash = S.trash.filter(function (x) { return x.id !== tid; }); addLog('Hapus permanen', t.title); draw(); toast('Dihapus permanen'); }); }
  function emptyTrash() {
    if (!S.trash.length || !confirm('Kosongkan sampah (' + S.trash.length + ' item)?\nSemua dihapus permanen dan tidak bisa dipulihkan.')) return;
    var ids = S.trash.map(function (x) { return x.id; }), fin = function () { S.trash = []; addLog('Kosongkan sampah', ids.length + ' item'); draw(); toast('Sampah dikosongkan'); };
    if (DEMO) { fin(); return; }
    var ch = []; for (var i = 0; i < ids.length; i += 400) ch.push(ids.slice(i, i + 400));
    Promise.all(ch.map(function (c) { var b = db.batch(); c.forEach(function (id) { b.delete(db.collection('duitku_trash').doc(id)); }); return b.commit(); })).then(fin, fail);
  }
  /* ---------- cadangan ---------- */
  var BKC = ['duitku_users', 'duitku_feedback', 'duitku_announce', 'duitku_admin_notes', 'duitku_admin_log', 'duitku_trash'];
  function ser(v) { if (v && typeof v.toMillis === 'function') return { __ts: v.toMillis() }; if (Array.isArray(v)) return v.map(ser); if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = ser(v[k]); }); return o; } return v; }
  function deser(v) { if (v && typeof v === 'object' && !Array.isArray(v)) { if (typeof v.__ts === 'number') return firebase.firestore.Timestamp.fromMillis(v.__ts); var o = {}; Object.keys(v).forEach(function (k) { o[k] = deser(v[k]); }); return o; } if (Array.isArray(v)) return v.map(deser); return v; }
  function saveFile(name, text) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function backupDl() {
    var stamp = new Date().toISOString().slice(0, 10), done = function (data, n) { saveFile('cadangan-admin-duitku-' + stamp + '.json', JSON.stringify({ app: 'duitku-admin', version: 1, exported: new Date().toISOString(), demo: DEMO, data: data }, null, 1)); addLog('Unduh cadangan', n + ' dokumen'); S.modal = null; draw(); toast('Cadangan diunduh (' + n + ' dokumen)'); };
    if (DEMO) { done({ akun: S.users, masukan: S.fb, pengumuman: S.ann, catatan: S.notes, log: S.log }, S.users.length + S.fb.length + S.ann.length); return; }
    Promise.all(BKC.map(function (c) { return db.collection(c).get(); })).then(function (rs) { var data = {}, n = 0; BKC.forEach(function (c, i) { data[c] = rs[i].docs.map(function (d) { n++; return { id: d.id, d: ser(d.data()) }; }); }); done(data, n); }, fail);
  }
  function backupRestore(file) {
    if (DEMO) { toast('Pemulihan tidak tersedia di mode contoh'); return; }
    var rd = new FileReader(); rd.onerror = function () { toast('Berkas tidak dapat dibaca'); };
    rd.onload = function () {
      var j; try { j = JSON.parse(rd.result); } catch (e) { toast('Berkas bukan JSON yang valid'); return; }
      if (!j || j.app !== 'duitku-admin' || !j.data || j.demo) { toast('Bukan berkas cadangan DuitKu Admin'); return; }
      var items = []; BKC.forEach(function (c) { (j.data[c] || []).forEach(function (x) { if (x && x.id && x.d) items.push([c, x.id, x.d]); }); });
      if (!items.length) { toast('Berkas kosong'); return; }
      if (!confirm('Pulihkan ' + items.length + ' dokumen dari cadangan tanggal ' + String(j.exported || '').slice(0, 10) + '?\nDokumen dengan ID yang sama akan ditimpa.')) return;
      var ch = []; for (var i = 0; i < items.length; i += 400) ch.push(items.slice(i, i + 400));
      Promise.all(ch.map(function (c) { var b = db.batch(); c.forEach(function (x) { b.set(db.collection(x[0]).doc(x[1]), deser(x[2])); }); return b.commit(); })).then(function () { addLog('Pulihkan cadangan', items.length + ' dokumen'); S.modal = null; toast('Cadangan dipulihkan'); S.loaded = false; load(); }, fail);
    };
    rd.readAsText(file);
  }
  /* ---------- tema ---------- */
  function theme() { try { return localStorage.getItem('dk_admin_theme') || 'dark'; } catch (e) { return 'dark'; } }
  function setTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('dk_admin_theme', t); } catch (e) {} }
  function themeBtn(cls) { var l = theme() === 'light'; return '<button class="' + (cls || 'btn ghost sm') + '" data-a="theme" aria-label="Ganti tema terang atau gelap" title="Ganti tema">' + SV(l ? IC.moon : IC.sun, 14) + ' ' + (l ? 'Gelap' : 'Terang') + '</button>'; }

  /* ---------- auth ---------- */
  function isAdmin(u) { return !!(u && u.email && ADMIN && u.email.toLowerCase() === ADMIN && u.emailVerified); }
  function login(kind, f) {
    S.loginErr = ''; S.busy = true; draw();
    var p;
    if (kind === 'google') p = auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    else p = auth.signInWithEmailAndPassword(f.email, f.pass);
    p.catch(function (e) { S.busy = false; var c = e && e.code || ''; S.loginErr = /popup-closed|cancelled/.test(c) ? 'Login dibatalkan.' : /wrong-password|invalid-credential|user-not-found|invalid-login/.test(c) ? 'Email atau kata sandi salah.' : /network/.test(c) ? 'Tidak ada koneksi internet.' : /unauthorized-domain/.test(c) ? 'Domain ini belum ada di Authorized domains Firebase.' : 'Gagal masuk (' + (c || 'error') + ').'; draw(); });
  }

  /* ---------- tampilan: login ---------- */
  function hackBg() {
    var chars = '01アイウエオカキクケコサシスセソ0123456789ABCDEF<>/{}=+', cols = '', i, j, x, t, d, n, dur, dl, op;
    function rnd(k) { var v = Math.sin(k * 9301 + 49297) * 233280; return v - Math.floor(v); }
    for (i = 0; i < 58; i++) {
      x = 14 + i * 27.5; n = 16 + Math.floor(rnd(i + 1) * 16); dur = 7 + rnd(i + 7) * 9; dl = -rnd(i + 3) * 14; op = .35 + rnd(i + 5) * .55; t = '';
      for (j = 0; j < n; j++) t += '<tspan x="' + x.toFixed(1) + '" dy="' + (j ? 20 : 0) + '"' + (j === n - 1 ? ' class="hd0"' : '') + '>' + chars.charAt(Math.floor(rnd(i * 53 + j * 7 + 2) * chars.length)) + '</tspan>';
      cols += '<g class="mx" style="animation-duration:' + dur.toFixed(1) + 's;animation-delay:' + dl.toFixed(1) + 's;opacity:' + op.toFixed(2) + '"><text y="0">' + t + '</text></g>';
    }
    var vl = ''; for (i = -10; i <= 10; i++) vl += '<line x1="800" y1="430" x2="' + (800 + i * 210) + '" y2="900"/>';
    var hl = ''; for (i = 0; i < 7; i++) hl += '<line class="hz" style="animation-delay:' + (-i * 1.1).toFixed(1) + 's" x1="0" x2="1600" y1="430" y2="430"/>';
    var log = ['> init secure_channel --tls1.3', '> firestore.rules ........ [ OK ]', '> auth.provider(google) .... [ OK ]', '> awaiting administrator credentials_'], lg = '';
    for (i = 0; i < log.length; i++) lg += '<text class="lgl" style="animation-delay:' + (.6 + i * 1.1).toFixed(1) + 's" x="40" y="' + (800 + i * 22) + '">' + log[i] + '</text>';
    return '<svg class="hk-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
      '<radialGradient id="hkg" cx="50%" cy="46%" r="65%"><stop offset="0" stop-color="#0b3a22" stop-opacity=".9"/><stop offset=".55" stop-color="#04120b" stop-opacity=".92"/><stop offset="1" stop-color="#010504"/></radialGradient>' +
      '<linearGradient id="hks" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2cff8a" stop-opacity="0"/><stop offset=".5" stop-color="#2cff8a" stop-opacity=".22"/><stop offset="1" stop-color="#2cff8a" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="hkf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#010504" stop-opacity="1"/><stop offset=".35" stop-color="#010504" stop-opacity="0"/><stop offset=".8" stop-color="#010504" stop-opacity="0"/><stop offset="1" stop-color="#010504" stop-opacity=".9"/></linearGradient></defs>' +
      '<rect width="1600" height="900" fill="url(#hkg)"/>' +
      '<g class="grid">' + vl + hl + '</g>' +
      '<g class="mxs" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="17" fill="#2cff8a">' + cols + '</g>' +
      '<g class="radar" transform="translate(1390 170)"><circle r="92" fill="none" stroke="#2cff8a" stroke-opacity=".35"/><circle r="60" fill="none" stroke="#2cff8a" stroke-opacity=".25"/><circle r="28" fill="none" stroke="#2cff8a" stroke-opacity=".25"/><path d="M-92 0H92M0-92V92" stroke="#2cff8a" stroke-opacity=".2"/><g class="sw"><path d="M0 0 92 0A92 92 0 0 0 64.5-65.600Z" fill="#2cff8a" fill-opacity=".28"/></g><circle class="bl" cx="38" cy="-30" r="3.500" fill="#2cff8a"/><circle class="bl b2" cx="-48" cy="22" r="3" fill="#2cff8a"/></g>' +
      '<g font-family="ui-monospace,Menlo,Consolas,monospace" font-size="14" fill="#2cff8a">' + lg + '</g>' +
      '<rect width="1600" height="900" fill="url(#hkf)"/><rect class="scan" width="1600" height="140" fill="url(#hks)"/></svg>';
  }
  function loginView() {
    var wrongAcc = user && !isAdmin(user);
    return '<div class="login hk"><div class="hk-bg">' + hackBg() + '</div><div class="lg-card"><div class="lg-tag"><i></i>AKSES TERBATAS · ADMIN</div><div class="lg-logo">' + SV(IC.shield, 28) + '</div><h1>DuitKu Admin<span class="cur">_</span></h1><p class="muted">Khusus pengembang. Masuk dengan akun admin untuk melihat akun pengguna dan masukan.</p>' +
      (wrongAcc ? '<div class="note">Akun <b>' + esc(user.email || '') + '</b> bukan akun admin' + (user.email && ADMIN && user.email.toLowerCase() === ADMIN && !user.emailVerified ? ' (email belum diverifikasi)' : '') + '.</div><button class="btn ghost" style="width:100%;margin-top:12px" data-a="out">Keluar</button>' :
        '<button class="btn gbtn" data-a="google"' + (S.busy ? ' disabled' : '') + '><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.500c3.500 0 6.600 1.200 9.100 3.600l6.800-6.800C35.800 2.400 30.300 0 24 0 14.600 0 6.500 5.400 2.600 13.200l7.900 6.100C12.400 13.500 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M46.500 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.700c-.6 3-2.200 5.500-4.700 7.200l7.600 5.900c4.400-4.100 6.900-10.100 6.900-17.600z"/><path fill="#FBBC05" d="M10.500 28.700A14.500 14.500 0 0 1 9.500 24c0-1.600.3-3.200.8-4.700l-7.900-6.100A24 24 0 0 0 0 24c0 3.900.9 7.500 2.600 10.800l7.900-6.100z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.600-5.900c-2.100 1.400-4.900 2.300-8.300 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.100C6.500 42.600 14.600 48 24 48z"/></svg> Masuk dengan Google</button>' +
        '<div class="lg-or">atau</div><form data-f="login"><input type="email" name="email" placeholder="Email admin" autocomplete="username" required><input type="password" name="pass" placeholder="Kata sandi" autocomplete="current-password" required><button class="btn" type="submit"' + (S.busy ? ' disabled' : '') + '>Masuk</button></form>') +
      '<div class="lg-err" role="alert">' + esc(S.loginErr) + '</div></div></div>';
  }

  /* ---------- aktivitas ---------- */
  var EK = { login: 'Login', daftar: 'Akun baru', masukan: 'Masukan', admin: 'Admin' };
  function events() {
    var e = [];
    S.users.forEach(function (u) { if (u.manual) return; if (u.created) e.push({ t: u.created, k: 'daftar', a: nm(u), x: 'Akun baru terdaftar' + (u.provider ? ' lewat ' + u.provider : '') }); if (u.login && u.login > u.created + 60e3) e.push({ t: u.login, k: 'login', a: nm(u), x: 'Login terakhir · ' + u.device }); });
    S.fb.forEach(function (d) { if (d.t) e.push({ t: d.t, k: 'masukan', a: d.name || d.email || 'Tanpa nama', x: (d.kind === 'saran' ? 'Mengirim saran/kritik' : 'Mengisi kuesioner') + (d.rating ? ' · ' + d.rating + '★' : '') }); });
    S.log.forEach(function (l) { e.push({ t: l.t, k: 'admin', a: l.action, x: (l.target || '') + (l.detail ? ' — ' + l.detail : '') }); });
    return e.sort(function (a, b) { return b.t - a.t; });
  }
  function evRow(x) { return '<div class="ev"><span class="evk e-' + x.k + '">' + EK[x.k] + '</span><div><b>' + esc(x.a) + '</b><small>' + esc(x.x) + '</small></div><em>' + esc(ago(x.t)) + '</em></div>'; }
  function aktivitas() {
    var l = events().filter(function (x) { return S.af.k === 'all' || x.k === S.af.k; });
    return '<div class="card filter"><div class="fr"><span>Jenis</span>' + chips('af', 'k', [['all', 'Semua'], ['login', 'Login'], ['daftar', 'Akun baru'], ['masukan', 'Masukan'], ['admin', 'Tindakan admin']]) + '</div></div><p class="cnt">' + l.length + ' aktivitas' + (S.rulesOld ? ' · log admin belum aktif (perbarui Firestore Rules)' : '') + '</p><div class="card">' + (l.length ? l.slice(0, 200).map(evRow).join('') : '<p class="muted sm">Belum ada aktivitas.</p>') + '</div>';
  }

  /* ---------- tampilan: ringkasan ---------- */
  function hb(l, n, max, tot) { return '<div class="hb"><span>' + esc(l) + '</span><span class="t"><i style="width:' + (max ? Math.max(3, Math.round(n / max * 100)) : 0) + '%"></i></span><em>' + n + (tot ? ' · ' + Math.round(n / tot * 100) + '%' : '') + '</em></div>'; }
  function tally(arr, fn) { var c = {}; arr.forEach(function (x) { var k = fn(x) || 'Lainnya'; c[k] = (c[k] || 0) + 1; }); return Object.keys(c).map(function (k) { return [k, c[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); }
  function block(title, rows, tot) { var mx = rows.length ? rows[0][1] : 0; return '<div class="card"><h2>' + title + '</h2>' + (rows.length ? rows.slice(0, 6).map(function (r) { return hb(r[0], r[1], mx, tot); }).join('') : '<p class="muted sm">Belum ada data.</p>') + '</div>'; }
  function ringkasan() {
    var u = S.users.filter(function (x) { return !x.manual; }), n = Date.now(), t0 = day0(n), tot = u.length;
    var online = u.filter(function (x) { return n - x.seen < ONLINE; }).length, a7 = u.filter(function (x) { return n - x.seen < 7 * DAY; }).length, new7 = u.filter(function (x) { return n - x.created < 7 * DAY; }).length, today = u.filter(function (x) { return x.login >= t0; }).length;
    var tiles = [['Total akun', tot, ''], ['Online sekarang', online, ''], ['Login hari ini', today, ''], ['Aktif 7 hari', a7, tot ? Math.round(a7 / tot * 100) + '%' : ''], ['Akun baru 7 hari', new7, '']];
    var h = '<div class="tiles">' + tiles.map(function (t) { return '<div class="tile"><small>' + t[0] + '</small><b>' + t[1] + '</b>' + (t[2] ? '<em>' + t[2] + '</em>' : '') + '</div>'; }).join('') + '</div>';
    var mau = u.filter(function (x) { return n - x.seen < 30 * DAY; }).length, tl = u.reduce(function (a, x) { return a + x.logins; }, 0), back = u.filter(function (x) { return x.logins >= 2; }).length, idle = u.filter(function (x) { return n - x.seen >= 30 * DAY; }).length, blk = u.filter(function (x) { return x.blocked; }).length, pc = function (v) { return tot ? Math.round(v / tot * 100) + '%' : ''; };
    h += '<div class="tiles t6">' + [['Aktif 30 hari (MAU)', mau, pc(mau)], ['Total login', tl, ''], ['Rata-rata login / akun', tot ? (tl / tot).toFixed(1).replace('.', ',') : '0', ''], ['Pengguna kembali (2+ login)', back, pc(back)], ['Tidak aktif 30+ hari', idle, pc(idle)], ['Diblokir', blk, '']].map(function (t) { return '<div class="tile"><small>' + t[0] + '</small><b>' + t[1] + '</b>' + (t[2] ? '<em>' + t[2] + '</em>' : '') + '</div>'; }).join('') + '</div>';
    var days = [], mx = 1; for (var i = 13; i >= 0; i--) { var s = t0 - i * DAY, c = u.filter(function (x) { return x.created >= s && x.created < s + DAY; }).length; mx = Math.max(mx, c); days.push([new Date(s).getDate(), c]); }
    h += '<div class="two"><div class="card"><h2>Akun baru 14 hari terakhir</h2><div class="bars">' + days.map(function (d) { return '<div><b>' + (d[1] || '') + '</b><i style="height:' + Math.round(d[1] / mx * 100) + '%"></i><span>' + d[0] + '</span></div>'; }).join('') + '</div></div>';
    var recent = u.slice().sort(function (a, b) { return b.seen - a.seen; }).slice(0, 5);
    h += '<div class="card"><h2>Terakhir aktif</h2>' + (recent.length ? recent.map(function (x) { return '<div class="hb" style="grid-template-columns:1fr auto"><span><span class="dot' + (n - x.seen < ONLINE ? ' on' : '') + '"></span>' + esc(x.name || x.email.split('@')[0] || 'Tanpa nama') + '</span><em>' + (n - x.seen < ONLINE ? 'online' : ago(x.seen)) + '</em></div>'; }).join('') : '<p class="muted sm">Belum ada akun.</p>') + '</div></div>';
    h += '<div class="three">' + block('Cara masuk', tally(u, function (x) { return x.provider; }), tot) + block('Perangkat', tally(u, function (x) { return (x.device || '').split(' ·')[0].split(' (')[0]; }), tot) + block('Bahasa', tally(u, function (x) { return (x.lang || '').slice(0, 2).toUpperCase(); }), tot) + '</div>';
    var fq = [['1× (sekali)', 1, 1], ['2–5×', 2, 5], ['6–10×', 6, 10], ['Lebih dari 10×', 11, 1e9]].map(function (b) { return [b[0], u.filter(function (x) { return x.logins >= b[1] && x.logins <= b[2]; }).length]; }), fmx = Math.max.apply(null, fq.map(function (x) { return x[1]; })), top = u.slice().sort(function (a, b) { return b.logins - a.logins; }).slice(0, 5);
    h += '<div class="two eq"><div class="card"><h2>Frekuensi login</h2>' + fq.map(function (r) { return hb(r[0], r[1], fmx, tot); }).join('') + '</div><div class="card"><h2>Pengguna paling aktif</h2>' + (top.length ? top.map(function (x, i) { return '<div class="hb" style="grid-template-columns:1fr auto"><span>' + (i + 1) + '. ' + esc(nm(x)) + '</span><em>' + x.logins + '× login</em></div>'; }).join('') : '<p class="muted sm">Belum ada akun.</p>') + '</div></div>';
    var hrs = []; for (var k = 0; k < 24; k++) hrs.push(0); u.forEach(function (x) { if (x.login) hrs[new Date(x.login).getHours()]++; }); var hm = Math.max.apply(null, hrs) || 1;
    h += '<div class="card"><h2>Jam login terakhir</h2><p class="muted sm" style="margin:2px 0 8px">Jam saat login terakhir tiap akun (waktu perangkat admin).</p><div class="bars hrs">' + hrs.map(function (c, i) { return '<div><b>' + (c || '') + '</b><i style="height:' + Math.round(c / hm * 100) + '%"></i><span>' + (i % 3 === 0 ? i : '') + '</span></div>'; }).join('') + '</div></div>';
    h += usageCard();
    var ev = events().slice(0, 7);
    h += '<div class="card"><div class="fr" style="justify-content:space-between"><h2 style="margin:0">Aktivitas terbaru</h2><button class="btn ghost sm" data-tab="aktivitas">Lihat semua</button></div>' + (ev.length ? ev.map(evRow).join('') : '<p class="muted sm">Belum ada aktivitas.</p>') + '</div>';
    var rated = S.fb.filter(function (x) { return x.rating; }), avg = rated.length ? rated.reduce(function (s, x) { return s + x.rating; }, 0) / rated.length : 0, unread = S.fb.filter(function (x) { return x.status === 'baru'; }).length;
    h += '<div class="card"><div class="fr" style="justify-content:space-between"><div><h2 style="margin:0">Masukan pengguna</h2><p class="muted sm" style="margin:4px 0 0">' + S.fb.length + ' masukan · rata-rata nilai ' + (rated.length ? avg.toFixed(1).replace('.', ',') + ' / 5' : '-') + ' · ' + unread + ' belum dibaca</p></div><button class="btn ghost sm" data-tab="masukan">Buka masukan</button></div></div>';
    h += '<div class="note">Panel ini hanya menampilkan data akun (nama, email, cara masuk, waktu login, perangkat). Data keuangan pengguna tersimpan terpisah dan tidak bisa dibaca admin.</div>';
    return h;
  }

  /* ---------- tampilan: akun ---------- */
  function chips(grp, key, opts) { return '<div class="chips">' + opts.map(function (o) { return '<button class="chip' + (S[grp][key] === o[0] ? ' on' : '') + '" data-ch="' + grp + '|' + key + '|' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function usersFiltered() {
    var f = S.uf, q = f.q.trim().toLowerCase(), n = Date.now();
    var o = S.users.filter(function (x) {
      if (q && (x.name + ' ' + x.email).toLowerCase().indexOf(q) < 0) return false;
      if (f.show === 'blocked') return x.blocked;
      if (f.show === 'manual') return x.manual;
      if (f.show === 'online') return n - x.seen < ONLINE;
      if (f.show === 'a7') return n - x.seen < 7 * DAY;
      if (f.show === 'idle') return n - x.seen >= 30 * DAY;
      return true;
    });
    o.sort(function (a, b) { return f.sort === 'new' ? b.created - a.created : f.sort === 'count' ? b.logins - a.logins : f.sort === 'name' ? (a.name || a.email).localeCompare(b.name || b.email) : b.login - a.login; });
    return o;
  }
  function akun() {
    var l = usersFiltered(), n = Date.now(), f = S.uf;
    var h = '<div class="card filter"><input id="uq" type="search" placeholder="Cari nama atau email" value="' + esc(f.q) + '" autocomplete="off">' +
      '<div class="fr"><span>Tampilkan</span>' + chips('uf', 'show', [['all', 'Semua'], ['online', 'Online'], ['a7', 'Aktif 7 hari'], ['idle', 'Tidak aktif 30 hari+'], ['blocked', 'Diblokir'], ['manual', 'Manual']]) + '</div>' +
      '<div class="fr"><span>Urutan</span>' + chips('uf', 'sort', [['login', 'Login terakhir'], ['new', 'Terbaru daftar'], ['count', 'Paling sering'], ['name', 'Nama']]) + '</div></div>' +
      '<p class="cnt">' + l.length + ' dari ' + S.users.length + ' akun' + (DEMO ? ' · data contoh' : '') + '</p>';
    if (!l.length) return h + '<div class="card empty">' + (S.users.length ? 'Tidak ada akun yang cocok.' : 'Belum ada akun yang tercatat. Akun tercatat saat pengguna masuk ke DuitKu versi terbaru.') + '</div>';
    h += '<div class="tw"><table><thead><tr><th>Akun</th><th>Cara masuk</th><th>Terdaftar</th><th>Login terakhir</th><th>Status</th><th>Login</th><th>Perangkat</th><th>Aksi</th></tr></thead><tbody>' + l.map(function (x) {
      var on = n - x.seen < ONLINE, st = x.blocked ? '<span class="pill bad">Diblokir</span>' : x.manual ? '<span class="pill">Manual</span>' : '<span class="dot' + (on ? ' on' : '') + '"></span>' + (on ? 'Online' : esc(ago(x.seen)));
      return '<tr' + (x.blocked ? ' class="blk"' : '') + '><td class="nm who"><b>' + esc(nm(x)) + '</b><small>' + esc(x.email || '-') + '</small>' + (S.notes[x.id] ? '<small class="nt">' + esc(S.notes[x.id].slice(0, 60)) + '</small>' : '') + '</td><td data-l="Cara masuk"><span class="pill' + (x.provider === 'Google' ? ' g' : '') + '">' + esc(x.provider) + '</span></td><td data-l="Terdaftar">' + esc(fdate(x.created)) + '</td><td data-l="Login terakhir">' + esc(x.login ? fdate(x.login) : '-') + '</td><td data-l="Status">' + st + '</td><td class="num" data-l="Jumlah login">' + x.logins + '×</td><td data-l="Perangkat">' + esc(x.device) + '</td><td class="ac"><button class="ib" data-x="detail|' + esc(x.id) + '" aria-label="Detail" title="Detail">' + SV(IC.eye, 15) + '</button><button class="ib" data-x="uform|' + esc(x.id) + '" aria-label="Ubah" title="Ubah">' + SV(IC.edit, 15) + '</button>' + (x.manual ? '' : '<button class="ib" data-x="force|' + esc(x.id) + '" aria-label="Logout paksa" title="Logout paksa">' + SV(IC.out, 15) + '</button><button class="ib' + (x.blocked ? ' on' : '') + '" data-x="block|' + esc(x.id) + '" aria-label="' + (x.blocked ? 'Buka blokir' : 'Blokir') + '" title="' + (x.blocked ? 'Buka blokir' : 'Blokir') + '">' + SV(IC.ban, 15) + '</button>') + '<button class="ib bad" data-x="deluser|' + esc(x.id) + '" aria-label="Hapus" title="Hapus">' + SV(IC.trash, 15) + '</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    return h;
  }

  /* ---------- tampilan: masukan ---------- */
  function stars(n) { var s = ''; for (var i = 1; i <= 5; i++) s += '<span class="' + (i <= n ? 'on' : '') + '">' + SV(IC.star, 14) + '</span>'; return '<span class="stars" aria-label="Nilai ' + n + ' dari 5">' + s + '</span>'; }
  function fbFiltered() {
    var f = S.ff, q = f.q.trim().toLowerCase();
    var o = S.fb.filter(function (d) { if (f.kind !== 'all' && d.kind !== f.kind) return false; if (f.status !== 'all' && d.status !== f.status) return false; if (q) { var b = [d.name, d.email, d.text, d.survey ? [d.survey.missing, d.survey.bug, d.survey.extra].join(' ') : ''].join(' ').toLowerCase(); if (b.indexOf(q) < 0) return false; } return true; });
    o.sort(function (a, b) { return f.sort === 'low' ? (a.rating || 9) - (b.rating || 9) || b.t - a.t : f.sort === 'old' ? a.t - b.t : b.t - a.t; });
    return o;
  }
  function fbSummary() {
    var d = S.fb, rated = d.filter(function (x) { return x.rating; }), avg = rated.length ? rated.reduce(function (s, x) { return s + x.rating; }, 0) / rated.length : 0, dist = [0, 0, 0, 0, 0, 0];
    rated.forEach(function (x) { dist[Math.min(5, Math.max(1, x.rating))]++; });
    var mx = Math.max.apply(null, dist.slice(1)), sv = d.filter(function (x) { return x.survey; });
    var h = '<div class="tiles">' + [['Total masukan', d.length], ['Rata-rata nilai', rated.length ? avg.toFixed(1).replace('.', ',') + ' / 5' : '-'], ['Saran dan kritik', d.filter(function (x) { return x.kind === 'saran'; }).length], ['Kuesioner', sv.length], ['Belum dibaca', d.filter(function (x) { return x.status === 'baru'; }).length]].map(function (t) { return '<div class="tile"><small>' + t[0] + '</small><b>' + t[1] + '</b></div>'; }).join('') + '</div>';
    var qh = ''; SQ.forEach(function (q) { var c = tally(sv.filter(function (x) { return x.survey[q[0]]; }), function (x) { return x.survey[q[0]]; }); if (c.length) qh += '<div class="ex"><small>' + q[1] + '</small>' + c.slice(0, 3).map(function (k) { return '<span class="pl">' + esc(k[0]) + ' · ' + k[1] + '</span>'; }).join('') + '</div>'; });
    var used = {}; sv.forEach(function (x) { (x.survey.used || []).forEach(function (u) { used[u] = (used[u] || 0) + 1; }); }); var uk = Object.keys(used).sort(function (a, b) { return used[b] - used[a]; }).slice(0, 8);
    return h + '<div class="two eq"><div class="card"><h2>Sebaran nilai</h2>' + [5, 4, 3, 2, 1].map(function (k) { return hb(k + ' bintang', dist[k], mx, rated.length); }).join('') + '</div><div class="card"><h2>Ringkasan kuesioner</h2>' + (qh || '<p class="muted sm">Belum ada kuesioner masuk.</p>') + (uk.length ? '<div class="ex"><small>Fitur paling banyak dipakai</small>' + uk.map(function (k) { return '<span class="pl">' + esc(k) + ' · ' + used[k] + '</span>'; }).join('') + '</div>' : '') + '</div></div>';
  }
  function device(ua) { ua = ua || ''; var os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Perangkat'; var br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ''; return os + (br ? ' · ' + br : ''); }
  function fbItem(d) {
    var open = S.open[d.id], s = d.survey || {}, body = '';
    if (d.kind === 'saran') body = '<p style="margin:0;line-height:1.5">' + esc(d.text || '-').replace(/\n/g, '<br>') + '</p>';
    else { body = '<div class="ans">' + SQ.map(function (q) { return s[q[0]] ? '<span><small>' + q[1] + '</small><b>' + esc(s[q[0]]) + '</b></span>' : ''; }).join('') + '</div>'; if ((s.used || []).length) body += '<p class="ex"><small>Fitur dipakai</small>' + s.used.map(function (u) { return '<span class="pl">' + esc(u) + '</span>'; }).join('') + '</p>'; [['missing', 'Fitur kurang'], ['bug', 'Bug'], ['extra', 'Lainnya']].forEach(function (k) { if (s[k[0]]) body += '<p class="ex"><small>' + k[1] + '</small>' + esc(s[k[0]]) + '</p>'; }); }
    return '<article class="card fb"><div class="top2"><span class="kind' + (d.kind === 'kuesioner' ? ' k' : '') + '">' + (d.kind === 'saran' ? 'Saran' : 'Kuesioner') + '</span>' + (d.rating ? stars(d.rating) : '') + (d.manual ? '<span class="kind">Manual</span>' : '') + '<span class="stt ' + d.status + '">' + ST[d.status] + '</span><span class="when">' + esc(fdate(d.t)) + '</span></div>' +
      '<div class="who"><b>' + esc(d.name || 'Tanpa nama') + '</b> <small>' + esc(d.email) + (d.email ? ' · ' : '') + esc(device(d.ua)) + '</small></div><div class="body' + (open ? ' open' : '') + '">' + body + '</div>' + (d.reply ? '<p class="ex areply"><small>Balasan terkirim · ' + esc(ago(d.repliedAt)) + '</small>' + esc(d.reply) + '</p>' : '') + (d.note ? '<p class="ex anote"><small>Catatan admin</small>' + esc(d.note) + '</p>' : '') +
      '<div class="act"><button class="btn ghost sm" data-fo="' + esc(d.id) + '">' + (open ? 'Ringkas' : 'Lihat lengkap') + '</button>' + (d.status !== 'dibaca' ? '<button class="btn ghost sm" data-fs="dibaca|' + esc(d.id) + '">Tandai dibaca</button>' : '') + (d.status !== 'selesai' ? '<button class="btn ghost sm" data-fs="selesai|' + esc(d.id) + '">Selesai</button>' : '<button class="btn ghost sm" data-fs="baru|' + esc(d.id) + '">Buka lagi</button>') +
      (d.email ? '<a class="btn ghost sm" href="mailto:' + esc(d.email) + '?subject=' + encodeURIComponent('Terima kasih atas masukanmu di DuitKu') + '">' + SV(IC.mail, 14) + ' Balas</a>' : '') + '<button class="btn ghost sm" data-x="rform|' + esc(d.id) + '">' + SV(IC.mail, 14) + (d.reply ? ' Ubah balasan' : ' Balas di aplikasi') + '</button><button class="btn ghost sm" data-x="fform|' + esc(d.id) + '">' + SV(IC.edit, 14) + ' Ubah</button><button class="btn ghost sm danger del" data-fd="' + esc(d.id) + '" aria-label="Hapus">' + SV(IC.trash, 14) + '</button></div></article>';
  }
  function masukan() {
    var l = fbFiltered(), f = S.ff;
    return fbSummary() + trendCard() + '<div class="card filter"><input id="fq" type="search" placeholder="Cari nama, email, atau isi masukan" value="' + esc(f.q) + '" autocomplete="off"><div class="fr"><span>Jenis</span>' + chips('ff', 'kind', [['all', 'Semua'], ['saran', 'Saran'], ['kuesioner', 'Kuesioner']]) + '</div><div class="fr"><span>Status</span>' + chips('ff', 'status', [['all', 'Semua'], ['baru', 'Baru'], ['dibaca', 'Dibaca'], ['selesai', 'Selesai']]) + '</div><div class="fr"><span>Urutan</span>' + chips('ff', 'sort', [['new', 'Terbaru'], ['old', 'Terlama'], ['low', 'Nilai terendah']]) + '</div></div><p class="cnt">' + l.length + ' dari ' + S.fb.length + ' masukan' + (DEMO ? ' · data contoh' : '') + '</p>' + (l.length ? l.map(fbItem).join('') : '<div class="card empty">' + (S.fb.length ? 'Tidak ada masukan yang cocok.' : 'Belum ada masukan dari pengguna.') + '</div>');
  }

  /* ---------- sampah ---------- */
  function sampah() {
    var h = '<div class="note" style="margin:0 0 14px">Akun, masukan, dan pengumuman yang dihapus disimpan di sini selama 30 hari, lalu dihapus otomatis. Klik <b>Pulihkan</b> untuk mengembalikan.</div>';
    if (!S.trash.length) return h + '<div class="card empty">Sampah kosong.</div>';
    var n = Date.now();
    return h + S.trash.map(function (t) { var left = Math.max(0, Math.ceil((t.exp - n) / DAY)); return '<article class="card fb"><div class="top2"><span class="kind">' + esc(TCOL[t.col] || 'Data') + '</span><span class="pill' + (left <= 3 ? ' bad' : '') + '">Sisa ' + left + ' hari</span><span class="when">Dihapus ' + esc(fdate(t.deleted)) + '</span></div><div class="who"><b>' + esc(t.title) + '</b><small>' + esc(t.sub) + '</small></div><div class="act"><button class="btn ghost sm" data-x="restore|' + esc(t.id) + '">Pulihkan</button><button class="btn ghost sm danger del" data-x="purge|' + esc(t.id) + '" aria-label="Hapus permanen" title="Hapus permanen">' + SV(IC.trash, 14) + '</button></div></article>'; }).join('');
  }
  /* ---------- pemakaian menu ---------- */
  var USE = { dash: 'Beranda', tx: 'Transaksi', cal: 'Kalender', wal: 'Dompet', stat: 'Statistik', intel: 'Intelligence', bud: 'Anggaran', goal: 'Tabungan', debt: 'Utang-Piutang', rec: 'Rutin', rep: 'Laporan', wrap: 'Wrapped', game: 'Games', set: 'Pengaturan' };
  function usageSum() { var t = {}, ses = 0; Object.keys(USE).forEach(function (k) { t[k] = 0; }); S.usage.forEach(function (d) { ses += +d.data.sessions || 0; Object.keys(USE).forEach(function (k) { t[k] += +d.data[k] || 0; }); }); return { t: t, ses: ses, days: S.usage.length, list: Object.keys(USE).map(function (k) { return [USE[k], t[k]]; }).sort(function (a, b) { return b[1] - a[1]; }) }; }
  function usageCard() {
    var u = usageSum(), tot = u.list.reduce(function (a, x) { return a + x[1]; }, 0);
    if (!tot) return '<div class="card"><h2>Pemakaian menu (30 hari)</h2><p class="muted sm" style="margin:6px 0 0">Belum ada data. Data muncul dari pengguna yang mengaktifkan “Bantu kembangkan DuitKu” di Pengaturan (opsional, anonim).</p></div>';
    var mx = u.list[0][1], low = u.list.slice(-3).reverse();
    return '<div class="card"><div class="fr" style="justify-content:space-between"><h2 style="margin:0">Pemakaian menu (30 hari)</h2><small class="muted">' + u.ses + ' sesi · ' + u.days + ' hari data</small></div><p class="muted sm" style="margin:4px 0 8px">Anonim: hanya jumlah pembukaan menu dari pengguna yang menyalakan opsi ini, tanpa identitas dan tanpa isi transaksi.</p>' + u.list.map(function (r) { return hb(r[0], r[1], mx, tot); }).join('') + '<p class="muted sm" style="margin:10px 0 0">Paling jarang dibuka: ' + low.map(function (r) { return esc(r[0]) + ' (' + r[1] + ')'; }).join(', ') + '.</p></div>';
  }
  /* ---------- pengumuman ---------- */
  var AT = { info: 'Info', baru: 'Fitur baru', penting: 'Penting' };
  function annState(a) { return !a.active ? ['Nonaktif', ''] : a.exp && a.exp < Date.now() ? ['Kedaluwarsa', 'bad'] : ['Aktif', 'ok']; }
  function pengumuman() {
    var h = '<div class="note" style="margin:0 0 14px">Pengumuman muncul sebagai notifikasi di aplikasi pengguna dan tersimpan di Kotak surat (ikon amplop). Nonaktifkan atau hapus untuk menariknya.</div>';
    if (!S.ann.length) return h + '<div class="card empty">Belum ada pengumuman. Klik “Buat pengumuman”.</div>';
    return h + S.ann.map(function (a) { var st = annState(a); return '<article class="card fb"><div class="top2"><span class="kind' + (a.type === 'penting' ? ' k2' : a.type === 'baru' ? ' k' : '') + '">' + AT[a.type] + '</span><span class="pill ' + st[1] + '">' + st[0] + '</span><span class="when">' + esc(fdate(a.t)) + (a.exp ? ' · berakhir ' + esc(fdate(a.exp).split(',')[0]) : '') + '</span></div><div class="who"><b>' + esc(a.title) + '</b></div><div class="body open"><p style="margin:0;line-height:1.5">' + esc(a.body).replace(/\n/g, '<br>') + '</p></div><div class="act"><button class="btn ghost sm" data-x="aform|' + esc(a.id) + '">' + SV(IC.edit, 14) + ' Ubah</button><button class="btn ghost sm" data-x="toggleann|' + esc(a.id) + '">' + (a.active ? 'Nonaktifkan' : 'Aktifkan') + '</button><button class="btn ghost sm danger del" data-x="delann|' + esc(a.id) + '" aria-label="Hapus">' + SV(IC.trash, 14) + '</button></div></article>'; }).join('');
  }
  /* ---------- tren masukan ---------- */
  function trendCard() {
    var W = 12, wk = 7 * DAY, now = Date.now(), t0 = day0(now), dow = (new Date(t0).getDay() + 6) % 7, start = t0 - dow * DAY - (W - 1) * wk, b = [];
    for (var i = 0; i < W; i++) b.push({ n: 0, sum: 0, r: 0, s: start + i * wk });
    S.fb.forEach(function (d) { var k = Math.floor((d.t - start) / wk); if (k < 0 || k >= W) return; b[k].n++; if (d.rating) { b[k].sum += d.rating; b[k].r++; } });
    var mx = Math.max.apply(null, b.map(function (x) { return x.n; })) || 1, w = 900, h = 190, L = 30, R = 30, T = 14, B = 26, iw = w - L - R, ih = h - T - B, bw = iw / W;
    var bars = b.map(function (x, i) { var bh = x.n / mx * ih; return '<rect class="tb" x="' + (L + i * bw + bw * .2).toFixed(1) + '" y="' + (T + ih - bh).toFixed(1) + '" width="' + (bw * .6).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3"><title>' + x.n + ' masukan</title></rect>'; }).join('');
    var pts = [], dots = ''; b.forEach(function (x, i) { if (!x.r) return; var cx = L + i * bw + bw / 2, cy = T + ih - (x.sum / x.r) / 5 * ih; pts.push(cx.toFixed(1) + ',' + cy.toFixed(1)); dots += '<circle class="tdot" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3.5"><title>Rata-rata ' + (x.sum / x.r).toFixed(1) + '</title></circle>'; });
    var lbl = b.map(function (x, i) { var d = new Date(x.s); return i % 2 === 0 || W < 7 ? '<text x="' + (L + i * bw + bw / 2).toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle">' + d.getDate() + '/' + (d.getMonth() + 1) + '</text>' : ''; }).join('');
    var grid = [0, 1, 2, 3, 4, 5].map(function (v) { var y = T + ih - v / 5 * ih; return '<line class="tg" x1="' + L + '" x2="' + (w - R) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/><text x="' + (w - R + 6) + '" y="' + (y + 3).toFixed(1) + '" class="ty">' + v + '</text>'; }).join('');
    var tot = b.reduce(function (a, x) { return a + x.n; }, 0), rs = b.reduce(function (a, x) { return a + x.sum; }, 0), rc = b.reduce(function (a, x) { return a + x.r; }, 0);
    return '<div class="card"><div class="fr" style="justify-content:space-between"><h2 style="margin:0">Tren masukan 12 minggu</h2><small class="muted">' + tot + ' masukan · rata-rata ' + (rc ? (rs / rc).toFixed(1).replace('.', ',') : '-') + ' / 5</small></div><svg class="trend" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Grafik jumlah masukan (batang) dan rata-rata nilai (garis) per minggu">' + grid + bars + (pts.length > 1 ? '<polyline class="tl" points="' + pts.join(' ') + '"/>' : '') + dots + lbl + '</svg><div class="legend"><span><i class="lb"></i>Jumlah masukan</span><span><i class="ll"></i>Rata-rata nilai (skala 0–5)</span></div></div>';
  }
  /* ---------- laporan PDF (cetak) ---------- */
  function report() {
    var n = Date.now(), u = S.users.filter(function (x) { return !x.manual; }), tot = u.length, t0 = day0(n), cnt = function (fn) { return u.filter(fn).length; };
    var rated = S.fb.filter(function (x) { return x.rating; }), avg = rated.length ? (rated.reduce(function (s, x) { return s + x.rating; }, 0) / rated.length).toFixed(1).replace('.', ',') : '-', dist = [0, 0, 0, 0, 0, 0]; rated.forEach(function (x) { dist[Math.min(5, Math.max(1, x.rating))]++; });
    var tb = function (head, rows) { return '<table><thead><tr>' + head.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; };
    var kv = [['Total akun', tot], ['Online sekarang', cnt(function (x) { return n - x.seen < ONLINE; })], ['Login hari ini', cnt(function (x) { return x.login >= t0; })], ['Aktif 7 hari', cnt(function (x) { return n - x.seen < 7 * DAY; })], ['Aktif 30 hari (MAU)', cnt(function (x) { return n - x.seen < 30 * DAY; })], ['Akun baru 7 hari', cnt(function (x) { return n - x.created < 7 * DAY; })], ['Akun baru 30 hari', cnt(function (x) { return n - x.created < 30 * DAY; })], ['Total login', u.reduce(function (a, x) { return a + x.logins; }, 0)], ['Akun diblokir', cnt(function (x) { return x.blocked; })], ['Total masukan', S.fb.length], ['Rata-rata nilai', avg + ' / 5'], ['Masukan belum dibaca', S.fb.filter(function (x) { return x.status === 'baru'; }).length]];
    var byProv = tally(u, function (x) { return x.provider; }), byDev = tally(u, function (x) { return (x.device || '').split(' ·')[0].split(' (')[0]; });
    var css = '@page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:11pt/1.45 "Times New Roman",serif;color:#111;margin:0}h1{font-size:20pt;margin:0 0 2pt}h2{font-size:13pt;margin:16pt 0 6pt;border-bottom:1.5pt solid #d99a00;padding-bottom:2pt}.sub{color:#555;margin:0 0 10pt}.kv{display:grid;grid-template-columns:repeat(4,1fr);gap:6pt}.kv div{border:.6pt solid #bbb;border-radius:4pt;padding:5pt 7pt}.kv b{display:block;font-size:15pt}.kv small{color:#555;font-size:9pt}table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:4pt 0}th,td{border:.6pt solid #bbb;padding:3pt 5pt;text-align:left;vertical-align:top}th{background:#f3efe2}tr{page-break-inside:avoid}.foot{margin-top:14pt;color:#666;font-size:9pt}';
    var html = '<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan DuitKu ' + new Date().toISOString().slice(0, 10) + '</title><style>' + css + '</style></head><body><h1>Laporan DuitKu</h1><p class="sub">Dibuat ' + esc(fdate(n)) + (DEMO ? ' · data contoh' : '') + ' oleh ' + esc(user ? user.email : 'admin') + '</p>' +
      '<h2>Ringkasan</h2><div class="kv">' + kv.map(function (k) { return '<div><b>' + esc(k[1]) + '</b><small>' + esc(k[0]) + '</small></div>'; }).join('') + '</div>' +
      '<h2>Sebaran akun</h2>' + tb(['Cara masuk', 'Jumlah', 'Perangkat', 'Jumlah'], Array.apply(null, Array(Math.max(byProv.length, byDev.length))).map(function (_, i) { return [byProv[i] ? byProv[i][0] : '', byProv[i] ? byProv[i][1] : '', byDev[i] ? byDev[i][0] : '', byDev[i] ? byDev[i][1] : '']; })) +
      '<h2>Sebaran nilai masukan</h2>' + tb(['Bintang', 'Jumlah'], [5, 4, 3, 2, 1].map(function (k) { return [k + ' bintang', dist[k]]; })) +
      '<h2>Akun terbaru aktif (20)</h2>' + tb(['Nama', 'Email', 'Cara masuk', 'Login terakhir', 'Login'], u.slice().sort(function (a, b) { return b.seen - a.seen; }).slice(0, 20).map(function (x) { return [nm(x), x.email || '-', x.provider, x.login ? fdate(x.login) : '-', x.logins + '×']; })) +
      '<h2>Pemakaian menu (30 hari, anonim)</h2>' + (usageSum().list.some(function (r) { return r[1]; }) ? tb(['Menu', 'Dibuka'], usageSum().list) : '<p>Belum ada data.</p>') +
      '<h2>Masukan terbaru (15)</h2>' + tb(['Tanggal', 'Jenis', 'Nama', 'Nilai', 'Isi', 'Status'], S.fb.slice().sort(function (a, b) { return b.t - a.t; }).slice(0, 15).map(function (d) { var s = d.survey || {}; return [fdate(d.t), d.kind === 'saran' ? 'Saran' : 'Kuesioner', d.name || d.email || '-', d.rating ? d.rating + '★' : '-', (d.text || [s.missing, s.bug, s.extra].filter(Boolean).join('; ') || '-').slice(0, 140), ST[d.status]]; })) +
      '<h2>Tindakan admin terbaru (10)</h2>' + (S.log.length ? tb(['Waktu', 'Tindakan', 'Sasaran'], S.log.slice(0, 10).map(function (l) { return [fdate(l.t), l.action, l.target]; })) : '<p>Belum ada.</p>') +
      '<p class="foot">Laporan hanya memuat data akun dan masukan. Data keuangan pengguna tidak termasuk dan tidak dapat diakses admin.</p></body></html>';
    var fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
    var dw = fr.contentWindow; dw.document.open(); dw.document.write(html); dw.document.close();
    setTimeout(function () { try { dw.focus(); dw.print(); } catch (e) { toast('Gagal membuka dialog cetak'); } setTimeout(function () { fr.remove(); }, 2000); }, 300);
    toast('Pilih “Simpan sebagai PDF” pada dialog cetak');
  }

  /* ---------- modal ---------- */
  function opt(v, l, cur) { return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }
  function dl2(k, v) { return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }
  function mhead(t, sub) { return '<div class="mh"><div><h2>' + esc(t) + '</h2>' + (sub ? '<p class="muted sm">' + esc(sub) + '</p>' : '') + '</div><button class="ib" data-x="close" aria-label="Tutup">' + SV(IC.x, 18) + '</button></div>'; }
  function detailView(u) {
    if (!u) return mhead('Akun tidak ditemukan');
    var n = Date.now(), on = n - u.seen < ONLINE, rel = S.fb.filter(function (x) { return (x.uid && x.uid === u.uid) || (x.email && x.email === u.email); });
    return mhead(nm(u), u.email || 'Tanpa email') + '<div class="chipsrow">' + (u.blocked ? '<span class="pill bad">Diblokir</span>' : on ? '<span class="pill ok">Online</span>' : '<span class="pill">Offline</span>') + '<span class="pill' + (u.provider === 'Google' ? ' g' : '') + '">' + esc(u.provider) + '</span>' + (u.manual ? '<span class="pill">Akun manual</span>' : '') + '</div>' +
      '<dl class="dl">' + dl2('UID', '<code>' + esc(u.uid) + '</code>') + dl2('Terdaftar', esc(fdate(u.created))) + dl2('Login terakhir', esc(u.login ? fdate(u.login) : '-')) + dl2('Terakhir aktif', esc(u.seen ? fdate(u.seen) + ' (' + ago(u.seen) + ')' : '-')) + dl2('Jumlah login', u.logins + '×') + dl2('Perangkat', esc(u.device)) + dl2('Bahasa', esc(u.lang || '-')) + dl2('Logout paksa terakhir', u.forced ? esc(fdate(u.forced)) : '-') + dl2('Masukan dikirim', rel.length + '') + '</dl>' +
      '<h3>Catatan admin</h3><p class="muted" style="margin:4px 0 12px">' + (S.notes[u.id] ? esc(S.notes[u.id]) : 'Belum ada catatan.') + '</p>' +
      (rel.length ? '<h3>Masukan dari akun ini</h3>' + rel.slice(0, 4).map(function (d) { return '<div class="ev"><span class="evk e-masukan">' + (d.kind === 'saran' ? 'Saran' : 'Kuesioner') + '</span><div><b>' + esc(d.rating ? d.rating + '★ · ' + ST[d.status] : ST[d.status]) + '</b><small>' + esc((d.text || (d.survey && (d.survey.extra || d.survey.bug || d.survey.missing)) || 'Kuesioner').slice(0, 90)) + '</small></div><em>' + esc(ago(d.t)) + '</em></div>'; }).join('') : '') +
      '<div class="mf"><button class="btn ghost sm" data-x="uform|' + esc(u.id) + '">' + SV(IC.edit, 14) + ' Ubah</button>' + (u.manual ? '' : '<button class="btn ghost sm" data-x="force|' + esc(u.id) + '">' + SV(IC.out, 14) + ' Logout paksa</button><button class="btn ghost sm' + (u.blocked ? '' : ' danger') + '" data-x="block|' + esc(u.id) + '">' + SV(IC.ban, 14) + ' ' + (u.blocked ? 'Buka blokir' : 'Blokir') + '</button>') + '<button class="btn ghost sm danger" data-x="deluser|' + esc(u.id) + '">' + SV(IC.trash, 14) + ' Hapus</button></div>';
  }
  function uform(id) {
    var u = id !== 'new' ? U(id) : null, man = !u || u.manual;
    return mhead(u ? 'Ubah akun' : 'Tambah akun manual', u ? (man ? 'Catatan akun manual.' : 'Akun asli: hanya nama tampilan dan catatan yang dapat diubah.') : 'Catatan akun buatan admin (tidak membuat akun login).') +
      '<form data-f="uform" data-id="' + esc(id) + '"><label>Nama<input name="name" type="text" maxlength="80" value="' + esc(u ? u.name : '') + '"></label><label>Email<input name="email" type="email" maxlength="120" value="' + esc(u ? u.email : '') + '"' + (man ? '' : ' disabled') + '></label><label>Cara masuk<select name="provider"' + (man ? '' : ' disabled') + '>' + ['Google', 'Email', 'Manual'].map(function (p) { return opt(p, p, u ? u.provider : 'Manual'); }).join('') + '</select></label><label>Catatan admin<textarea name="note" rows="3" maxlength="500" placeholder="Hanya terlihat oleh admin">' + esc(u ? S.notes[u.id] || '' : '') + '</textarea></label><div class="mf"><button class="btn ghost" type="button" data-x="close">Batal</button><button class="btn" type="submit">Simpan</button></div></form>';
  }
  function fform(id) {
    var d = id !== 'new' ? F(id) : null, ro = d && d.kind === 'kuesioner';
    return mhead(d ? 'Ubah masukan' : 'Tambah masukan', d ? (ro ? 'Kuesioner: isi jawaban tidak dapat diubah.' : 'Ubah isi, nilai, status, atau catatan.') : 'Masukan buatan admin (misalnya dari percakapan langsung).') +
      '<form data-f="fform" data-id="' + esc(id) + '"><label>Nama<input name="name" type="text" maxlength="80" value="' + esc(d ? d.name : '') + '"></label><label>Email<input name="email" type="email" maxlength="120" value="' + esc(d ? d.email : '') + '"></label><div class="two2"><label>Nilai<select name="rating">' + [0, 1, 2, 3, 4, 5].map(function (r) { return opt(r, r ? r + ' bintang' : 'Tanpa nilai', d ? d.rating : 0); }).join('') + '</select></label><label>Status<select name="status">' + ['baru', 'dibaca', 'selesai'].map(function (k) { return opt(k, ST[k], d ? d.status : 'baru'); }).join('') + '</select></label></div>' +
      (ro ? '' : '<label>Isi saran / kritik<textarea name="text" rows="4" maxlength="1500">' + esc(d ? d.text : '') + '</textarea></label>') + '<label>Catatan admin<textarea name="note" rows="2" maxlength="500" placeholder="Hanya terlihat oleh admin">' + esc(d ? d.note : '') + '</textarea></label><div class="mf"><button class="btn ghost" type="button" data-x="close">Batal</button><button class="btn" type="submit">Simpan</button></div></form>';
  }
  function rform(id) {
    var d = F(id); if (!d) return mhead('Masukan tidak ditemukan');
    return mhead('Balas di aplikasi', 'Balasan masuk ke Kotak surat pengguna dan mereka diberi notifikasi.') + '<div class="note" style="margin:0 0 12px"><b>' + esc(d.name || 'Tanpa nama') + '</b> · ' + (d.rating ? d.rating + '★ · ' : '') + esc((d.text || (d.survey && (d.survey.extra || d.survey.bug || d.survey.missing)) || 'Kuesioner').slice(0, 220)) + '</div>' + (d.uid && !d.manual ? '' : '<div class="note" style="margin:0 0 12px">Masukan ini tidak terhubung ke akun, jadi pengguna tidak akan melihat balasan.</div>') +
      '<form data-f="rform" data-id="' + esc(id) + '"><label>Balasan<textarea name="reply" rows="5" maxlength="1000" placeholder="Tulis balasan singkat dan ramah">' + esc(d.reply) + '</textarea></label><label class="chk"><input type="checkbox" name="done"' + (d.status !== 'selesai' ? ' checked' : '') + '> Tandai masukan selesai</label><p class="muted sm">Kosongkan balasan lalu simpan untuk menghapus balasan.</p><div class="mf"><button class="btn ghost" type="button" data-x="close">Batal</button><button class="btn" type="submit">Kirim balasan</button></div></form>';
  }
  function aform(id) {
    var a = id !== 'new' ? A_(id) : null, ex = a && a.exp ? new Date(a.exp).toISOString().slice(0, 10) : '';
    return mhead(a ? 'Ubah pengumuman' : 'Buat pengumuman', 'Masuk ke Kotak surat pengguna dan muncul sebagai notifikasi.') + '<form data-f="aform" data-id="' + esc(id) + '"><label>Judul<input name="title" type="text" maxlength="80" value="' + esc(a ? a.title : '') + '"></label><label>Isi pengumuman<textarea name="body" rows="4" maxlength="600">' + esc(a ? a.body : '') + '</textarea></label><div class="two2"><label>Jenis<select name="type">' + Object.keys(AT).map(function (k) { return opt(k, AT[k], a ? a.type : 'info'); }).join('') + '</select></label><label>Berakhir pada (opsional)<input name="exp" type="date" value="' + ex + '"></label></div><label class="chk"><input type="checkbox" name="active"' + (!a || a.active ? ' checked' : '') + '> Aktif (langsung tampil ke pengguna)</label><div class="mf"><button class="btn ghost" type="button" data-x="close">Batal</button><button class="btn" type="submit">Simpan</button></div></form>';
  }
  function bkView() {
    return mhead('Cadangan data admin', 'Simpan salinan akun, masukan, pengumuman, catatan, log, dan sampah.') + '<p class="muted" style="line-height:1.5">Berkas JSON berisi data akun dan masukan, jadi simpan di tempat aman dan jangan dibagikan. Data keuangan pengguna tidak termasuk.</p><div class="mf" style="justify-content:flex-start"><button class="btn" data-x="bkdl">' + SV(IC.down, 14) + ' Unduh cadangan (JSON)</button></div><h3>Pulihkan dari berkas</h3><p class="muted sm" style="margin:4px 0 8px">Dokumen dengan ID yang sama akan ditimpa. Pilih berkas cadangan yang sebelumnya diunduh di sini.</p><input type="file" accept="application/json,.json" data-f="bkfile">';
  }
  function modalView() {
    var m = S.modal; if (!m) return '';
    return '<div class="mod"><div class="mod-box" role="dialog" aria-modal="true">' + (m.t === 'detail' ? detailView(U(m.id)) : m.t === 'uform' ? uform(m.id) : m.t === 'rform' ? rform(m.id) : m.t === 'aform' ? aform(m.id) : m.t === 'bk' ? bkView() : fform(m.id)) + '</div></div>';
  }

  /* ---------- CSV ---------- */
  function dl(name, rows) { var out = '﻿' + rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c).replace(/"/g, '""'); return /[",\n;]/.test(c) ? '"' + c + '"' : c; }).join(','); }).join('\r\n'); var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'text/csv;charset=utf-8' })); a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast('CSV diunduh'); }
  function csv() {
    if (S.tab === 'akun') { var r = [['Nama', 'Email', 'Cara masuk', 'Terdaftar', 'Login terakhir', 'Terakhir aktif', 'Jumlah login', 'Perangkat', 'Bahasa', 'Diblokir', 'Catatan']]; usersFiltered().forEach(function (x) { r.push([x.name, x.email, x.provider, x.created ? new Date(x.created).toISOString() : '', x.login ? new Date(x.login).toISOString() : '', x.seen ? new Date(x.seen).toISOString() : '', x.logins, x.device, x.lang, x.blocked ? 'ya' : '', S.notes[x.id] || '']); }); dl('akun-duitku', r); }
    else { var q = [['Waktu', 'Jenis', 'Nama', 'Email', 'Nilai', 'Status', 'Catatan admin', 'Saran', 'Kemudahan', 'Manfaat', 'Desain', 'Insight/AI', 'Rekomendasi', 'Fitur dipakai', 'Fitur kurang', 'Bug', 'Lainnya', 'Perangkat']]; fbFiltered().forEach(function (d) { var s = d.survey || {}; q.push([d.t ? new Date(d.t).toISOString() : '', d.kind, d.name, d.email, d.rating || '', d.status, d.note, d.text, s.ease, s.usefulness, s.design, s.ai, s.recommend, (s.used || []).join('; '), s.missing, s.bug, s.extra, d.ua]); }); dl('masukan-duitku', q); }
  }

  /* ---------- render ---------- */
  var ERR = { 'permission-denied': 'Akses ditolak oleh Firestore Rules. Pasang Rules admin (SETUP-FIREBASE.md → Admin) dan pastikan emailmu terverifikasi.', unavailable: 'Tidak ada koneksi ke Firebase. Coba lagi setelah online.', 'failed-precondition': 'Firestore meminta indeks. Buka konsol peramban (F12), klik tautan indeks, lalu muat ulang.' };
  function draw() {
    if (!DEMO && !isAdmin(user)) { root.innerHTML = loginView(); return; }
    var fe = document.activeElement && document.activeElement.id, pos = fe && document.activeElement.selectionStart;
    var unread = S.fb.filter(function (x) { return x.status === 'baru'; }).length;
    var body = S.loading && !S.loaded ? '<div class="card load"><span class="spin"></span> Memuat data...</div>' : S.err ? '<div class="card"><h2>Tidak bisa memuat data</h2><p class="muted">' + esc(ERR[S.err] || 'Terjadi kesalahan: ' + S.err) + '</p><button class="btn sm" data-a="reload">Coba lagi</button></div>' : S.tab === 'akun' ? akun() : S.tab === 'masukan' ? masukan() : S.tab === 'aktivitas' ? aktivitas() : S.tab === 'pengumuman' ? pengumuman() : S.tab === 'sampah' ? sampah() : ringkasan();
    var title = { ringkasan: ['Ringkasan', 'Gambaran pemakaian DuitKu.'], akun: ['Akun pengguna', 'Siapa saja yang pernah masuk ke DuitKu.'], masukan: ['Masukan', 'Nilai, saran/kritik, dan kuesioner dari pengguna.'], aktivitas: ['Aktivitas', 'Login, akun baru, masukan, dan tindakan admin.'], pengumuman: ['Pengumuman', 'Pesan dari pengembang untuk semua pengguna.'], sampah: ['Sampah', 'Item terhapus disimpan 30 hari sebelum dihapus permanen.'] }[S.tab];
    root.innerHTML = '<header class="top"><div class="top-in"><div class="brand"><i>' + SV(IC.shield, 18) + '</i>DuitKu <small>Admin</small></div><nav class="tabs">' + [['ringkasan', 'Ringkasan'], ['akun', 'Akun'], ['masukan', 'Masukan'], ['pengumuman', 'Pengumuman'], ['aktivitas', 'Aktivitas'], ['sampah', 'Sampah']].map(function (t) { return '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-tab="' + t[0] + '">' + t[1] + (t[0] === 'masukan' && unread ? '<span class="bd">' + unread + '</span>' : '') + (t[0] === 'sampah' && S.trash.length ? '<span class="bd gr">' + S.trash.length + '</span>' : '') + '</button>'; }).join('') + '</nav><div class="me"><span>' + esc(user ? user.email : 'Mode contoh') + '</span>' + '<button class="btn ghost sm rl' + (S.loading ? ' spin' : '') + '" data-a="reload" aria-label="Muat ulang data" title="Muat ulang data">' + SV(IC.refresh, 14) + ' <span>Muat ulang</span></button>' + themeBtn() + (DEMO ? '' : '<button class="btn ghost sm" data-a="out">' + SV(IC.out, 14) + ' Keluar</button>') + '</div></div></header>' +
      '<main><div class="hd"><div><h1>' + title[0] + '</h1><p class="muted sm">' + title[1] + '</p></div><div class="acts"><button class="btn ghost sm" data-a="reload">' + SV(IC.refresh, 14) + ' Muat ulang</button>' + (S.tab === 'akun' ? '<button class="btn ghost sm" data-x="uform|new">' + SV(IC.plus, 14) + ' Tambah akun</button><button class="btn ghost sm danger" data-x="forceall">' + SV(IC.out, 14) + ' Logout paksa semua</button>' : '') + (S.tab === 'masukan' ? '<button class="btn ghost sm" data-x="fform|new">' + SV(IC.plus, 14) + ' Tambah masukan</button>' : '') + (S.tab === 'sampah' && S.trash.length ? '<button class="btn ghost sm danger" data-x="emptytrash">' + SV(IC.trash, 14) + ' Kosongkan sampah</button>' : '') + '<button class="btn ghost sm" data-x="bk">' + SV(IC.down, 14) + ' Cadangan</button>' + (S.tab === 'pengumuman' ? '<button class="btn sm" data-x="aform|new">' + SV(IC.plus, 14) + ' Buat pengumuman</button>' : '') + '<button class="btn ghost sm" data-a="pdf">' + SV(IC.down, 14) + ' Laporan PDF</button>' + (S.tab === 'akun' || S.tab === 'masukan' ? '<button class="btn sm" data-a="csv">' + SV(IC.down, 14) + ' Ekspor CSV</button>' : '') + '</div></div>' + (S.rulesOld && S.tab !== 'ringkasan' ? '<div class="note">Firestore Rules belum diperbarui: catatan admin dan log aktivitas belum berfungsi. Pasang Rules terbaru (lihat PANDUAN-ADMIN.md).<br><small>Ditolak: ' + S.rulesBad.join(', ') + (user ? ' · login sebagai ' + user.email + (user.emailVerified ? '' : ' (email BELUM terverifikasi)') : '') + '</small></div>' : '') + body + '</main>' + modalView();
    document.body.classList.toggle('nomod', !!S.modal);
    if (fe) { var el = document.getElementById(fe); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('mod')) { S.modal = null; draw(); return; }
    var t = e.target.closest && e.target.closest('[data-a],[data-tab],[data-ch],[data-fo],[data-fs],[data-fd],[data-x]'); if (!t) return;
    if (t.dataset.x) { var xq = t.dataset.x.split('|'), k = xq[0], id = xq[1];
      if (k === 'detail') { S.modal = { t: 'detail', id: id }; draw(); } else if (k === 'uform') { S.modal = { t: 'uform', id: id }; draw(); } else if (k === 'fform') { S.modal = { t: 'fform', id: id }; draw(); } else if (k === 'rform') { S.modal = { t: 'rform', id: id }; draw(); } else if (k === 'aform') { S.modal = { t: 'aform', id: id }; draw(); } else if (k === 'toggleann') toggleAnn(id); else if (k === 'delann') delAnn(id); else if (k === 'restore') restore(id); else if (k === 'purge') purge(id); else if (k === 'emptytrash') emptyTrash(); else if (k === 'bk') { S.modal = { t: 'bk' }; draw(); } else if (k === 'bkdl') backupDl();
      else if (k === 'close') { S.modal = null; draw(); } else if (k === 'force') forceOut(id); else if (k === 'forceall') forceAll(); else if (k === 'block') blockToggle(id); else if (k === 'deluser') delUser(id);
      return; }
    var a = t.dataset.a;
    if (a === 'pdf') report(); else if (a === 'theme') { setTheme(theme() === 'light' ? 'dark' : 'light'); draw(); } else if (a === 'google') login('google'); else if (a === 'out') { S.loaded = false; S.users = []; S.fb = []; S.notes = {}; S.log = []; S.ann = []; S.trash = []; S.usage = []; S.modal = null; auth.signOut(); }
    else if (a === 'reload') { S.loaded = false; S.loading = false; load(); } else if (a === 'csv') csv();
    else if (t.dataset.tab) { S.tab = t.dataset.tab; draw(); window.scrollTo(0, 0); }
    else if (t.dataset.ch) { var p = t.dataset.ch.split('|'); S[p[0]][p[1]] = p[2]; draw(); }
    else if (t.dataset.fo) { S.open[t.dataset.fo] = !S.open[t.dataset.fo]; draw(); }
    else if (t.dataset.fs) { var q = t.dataset.fs.split('|'); setStatus(q[1], q[0]); }
    else if (t.dataset.fd) delFb(t.dataset.fd);
  });
  document.addEventListener('input', function (e) { var id = e.target && e.target.id; if (id === 'uq') { S.uf.q = e.target.value; draw(); } else if (id === 'fq') { S.ff.q = e.target.value; draw(); } });
  document.addEventListener('change', function (e) { var t = e.target; if (t && t.dataset && t.dataset.f === 'bkfile' && t.files && t.files[0]) backupRestore(t.files[0]); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.modal) { S.modal = null; draw(); } });
  document.addEventListener('submit', function (e) { var ds = e.target.dataset || {}; if (ds.f === 'uform') { e.preventDefault(); saveUser(e.target.elements, ds.id === 'new' ? null : ds.id); return; } if (ds.f === 'rform') { e.preventDefault(); saveReply(e.target.elements, ds.id); return; } if (ds.f === 'aform') { e.preventDefault(); saveAnn(e.target.elements, ds.id === 'new' ? null : ds.id); return; } if (ds.f === 'fform') { e.preventDefault(); saveFb(e.target.elements, ds.id === 'new' ? null : ds.id); return; } if (e.target.dataset && e.target.dataset.f === 'login') { e.preventDefault(); var f = e.target.elements; login('mail', { email: f.email.value.trim(), pass: f.pass.value }); } });

  /* ---------- mulai ---------- */
  setTheme(theme());
  if (DEMO) { draw(); load(); return; }
  try { if (!window.firebase || !FB.apiKey) throw 0; if (!firebase.apps.length) firebase.initializeApp(FB); auth = firebase.auth(); db = firebase.firestore(); } catch (e) { root.innerHTML = '<div class="login"><div class="lg-card"><h1>Firebase belum aktif</h1><p class="muted">Isi firebase-config.js terlebih dahulu.</p></div></div>'; return; }
  root.innerHTML = '<div class="login"><div class="load"><span class="spin"></span> Memuat...</div></div>';
  auth.onAuthStateChanged(function (u) { user = u; S.busy = false; if (isAdmin(u)) { if (!S.loaded) load(); else draw(); clearInterval(S.iv); S.iv = setInterval(function () { if (!document.hidden && isAdmin(user) && S.tab === 'ringkasan' && !S.loading && !S.modal) { S.loading = false; db.collection('duitku_users').limit(3000).get().then(function (s) { S.users = s.docs.map(function (d) { return normU(d.id, d.data()); }); if (S.tab === 'ringkasan' && !S.modal) draw(); }, function () {}); } }, 60000); } else draw(); });
})();
