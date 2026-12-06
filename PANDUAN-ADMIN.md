# DuitKu Admin (aplikasi terpisah)

Isi folder ini = HANYA untuk admin. Aplikasi pengguna ada di zip lain (DuitKu-v48-User.zip).
Admin dan pengguna memakai Firebase yang sama (proyek duitku-4583c), tapi dipasang di alamat yang berbeda.

## Pasang (sekali saja)
1. Buat repositori GitHub BARU, mis. `DuitKu-Admin`, lalu upload semua isi folder ini (index.html, admin-app.js, admin-app.css, firebase-config.js, PANDUAN-ADMIN.md).
2. Vercel → Add New → Project → pilih repositori `DuitKu-Admin` → Deploy. Kamu dapat alamat baru, mis. `duitku-admin.vercel.app`.
3. Firebase Console → Authentication → Settings → Authorized domains → Add domain → tulis alamat admin tadi (tanpa https://).
4. Firestore → Rules → tempel aturan di bawah → Publish (aturan ini milik database bersama, jadi cukup sekali; kalau sudah pernah dipasang, lewati).
5. Buka alamat admin → Masuk dengan Google memakai fadhilabyan2008@gmail.com.

## Aturan Firestore
```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function isAdmin() {
      return request.auth != null
        && request.auth.token.email == 'fadhilabyan2008@gmail.com'
        && request.auth.token.email_verified == true;
    }
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /duitku_users/{uid} {
      allow create: if request.auth != null && request.auth.uid == uid
        && !('blocked' in request.resource.data)
        && !('forceLogoutAt' in request.resource.data)
        && !('manual' in request.resource.data);
      allow update: if (request.auth != null && request.auth.uid == uid
        && !request.resource.data.diff(resource.data).affectedKeys()
             .hasAny(['blocked', 'forceLogoutAt', 'manual']))
        || isAdmin();
      allow create, delete: if isAdmin();
      allow read: if isAdmin() || (request.auth != null && request.auth.uid == uid);
    }
    match /duitku_feedback/{id} {
      allow create: if isAdmin() || (request.auth != null && request.resource.data.uid == request.auth.uid);
      allow read: if isAdmin() || (request.auth != null && resource.data.uid == request.auth.uid);
      allow update, delete: if isAdmin();
    }
    match /duitku_announce/{id} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /duitku_trash/{id} {
      allow read, write: if isAdmin();
    }
    match /duitku_usage/{day} {
      allow read: if isAdmin();
      allow create, update: if request.auth != null
        && day.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
        && request.resource.data.keys().hasOnly(['sessions','dash','tx','cal','wal','stat','intel','bud','goal','debt','rec','rep','wrap','game','set']);
    }
    match /duitku_admin_notes/{id} {
      allow read, write: if isAdmin();
    }
    match /duitku_admin_log/{id} {
      allow read, create: if isAdmin();
    }
  }
}
```
Menu aturan: Firebase Console → Databases & Storage → Firestore → tab Rules
(atau langsung: https://console.firebase.google.com/project/duitku-4583c/firestore/rules).

## Fitur
- Tema terang / gelap (tombol di pojok kanan atas, diingat peramban).
- Ringkasan: akun total/online/aktif, MAU, total & rata-rata login, pengguna kembali, frekuensi login, pengguna paling aktif, jam login, aktivitas terbaru.
- Akun: pencarian, penyaring, detail lengkap, tambah/ubah/hapus (CRUD), catatan admin, logout paksa (satu akun atau semua), blokir/buka blokir, ekspor CSV.
- Masukan: statistik, penyaring, tambah/ubah/hapus (CRUD), status, catatan admin, ekspor CSV.
- Balasan admin: balas masukan dari tab Masukan; balasan tampil di Pengaturan pengguna (Dari pengembang) beserta notifikasi.
- Pengumuman: buat/ubah/aktifkan/hapus pengumuman yang tampil sekali di aplikasi pengguna.
- Tren masukan 12 minggu dan Laporan PDF (tombol Laporan PDF → Simpan sebagai PDF).
- Sampah 30 hari: akun, masukan, dan pengumuman yang dihapus dipindah ke sampah, bisa dipulihkan, dihapus otomatis setelah 30 hari.
- Pemakaian menu (anonim, opsional dari pengguna) di Ringkasan dan laporan PDF.
- Cadangan: unduh dan pulihkan data admin dalam satu berkas JSON.
- Aktivitas: login, akun baru, masukan, dan log tindakan admin.
Data keuangan pengguna tidak bisa dibaca admin. Menghapus akun di sini tidak menghapus akun login Firebase Authentication (hapus lewat Firebase Console).
Logout paksa/blokir bekerja lewat `presence.js` di aplikasi pengguna (versi terbaru), jadi perbarui aplikasi pengguna dulu.
