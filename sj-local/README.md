# SJ Auto-Import — lingkungan uji terpisah

Ini penerima SJ untuk menguji satu watcher SPK + SJ. Sistem ini tidak menulis ke Firebase produksi dan tidak mengubah dashboard admin/kurir online.

## Server uji pada Mac

Hentikan server lokal lama dengan Ctrl+C pada terminalnya, lalu:

```sh
cd /Users/dombamalam/AndroidStudioProjects/Wtrack
npm run local:imports
```

Alamat dashboard: `http://localhost:3100`. Gunakan tunnel HTTPS yang menunjuk port 3100 untuk PC watcher di lokasi lain. Pada mode ini, SJ uji disimpan di `.local-data/sj-local/workspace.sqlite`, sementara SPK tetap di `.local-data/spk-local/workspace.sqlite`. Key agent sama dengan `.local-data/spk-local/agent-key.txt` atau environment `SPK_AGENT_KEY`.

Server SJ adalah mode opt-in `--sj`: perintah lama `npm run local:spk` tetap hanya menjalankan SPK. Dataset browser lokal lama digabungkan ke database SJ uji tanpa menimpa SJ dengan nomor yang sudah ada; salinan pemulihannya tetap disimpan pada browser.

## Satu watcher di Windows

1. Hentikan watcher lama. Simpan paket baru di PC yang sama dan **pertahankan folder `.watcher-state` lama** untuk melanjutkan antrean SPK.
2. Salin `config.gabungan.example.json` menjadi `config.json` di folder agent.
3. Isi `serverUrl` dan `apiKey` yang sudah digunakan pada server uji.
4. Isi dua `sources`: folder SPK dan folder Surat Jalan. Gunakan alamat SMB yang bisa dibuka di Windows Explorer.
5. Jalankan **JALANKAN-WATCHER.bat** sekali. Satu proses PowerShell memproses kedua folder secara bergantian, dengan antrean/status terpisah.
6. Gunakan **LIHAT-STATUS.bat** untuk memeriksa hasil per folder.

Alamat yang diberikan pengguna perlu dikonfirmasi sebagai path SMB. Port **5001 bukan bagian path folder SMB**. Contoh:

```text
\\192.168.1.21\NASHWELLENDM\DATA SURAT JALAN
```

Contoh tersebut hanya benar jika `NASHWELLENDM` adalah nama share SMB. Jika nama itu sebenarnya hostname NAS, bentuknya bisa berbeda, misalnya `\\NASHWELLENDM\DATA SURAT JALAN`. Salin alamat yang benar dari Windows Explorer; jangan menebak nama share.

Gunakan `includeSubfolders: true` pada sumber SJ jika Excel berada dalam subfolder nama admin/tanggal; jika file langsung berada di folder utama, `false` cukup. Folder `Terkirim`, `Duplikat`, `Gagal`, dan `.watcher-state` tetap dikecualikan.

Default `firstRunMode: ignoreExisting`: file yang sudah ada dicatat sebagai baseline, bukan diborong ke server. Setelah baseline selesai, file baru/revisi dikirim otomatis. Untuk menguji file lama terpilih, lakukan import manual atau gunakan konfigurasi import awal terpisah; jangan mengaktifkan import seluruh arsip tanpa memeriksa kapasitas server.

## Perilaku SJ

- Format yang diuji: Excel cetak Surat Jalan Wellen, seperti kedua file contoh pengguna. Berkas lain yang tidak terbaca lengkap ditahan, bukan dibuatkan SJ tebakan.
- Nomor SJ, customer, tujuan, item dan kuantitas harus valid. Selisih TOTAL dokumen dengan jumlah item ditolak untuk diperbaiki.
- Nama di kolom **Dibuat Oleh** dipakai sebagai **Admin SJ**. Pada contoh Xiaomi, Nisya Naziatul Aro menjadi Admin SJ, bukan kurir.
- SJ masuk **Pool**, belum ditugaskan ke kurir.
- Import identik dilewati. Revisi terhadap SJ yang masih di Pool memperbarui isi tanpa mengganti ID/QR.
- Jika SJ sudah ditugaskan, dikoleksi, atau diproses, revisi otomatis ditahan (409). File tetap di antrean; admin memeriksa melalui proses manual. Sistem tidak menimpa kurir, status pengiriman, atau bukti foto.
- Browser dashboard/kurir uji memuat pembaruan server secara berkala, tanpa perlu import manual dari browser dan tanpa dashboard harus terbuka saat watcher mengirim.
- File asli tetap di folder NAS; penutupan/restart server tidak menghapus database SJ uji.

## Endpoint uji

- `POST /spk-local/api/auto-import`: SPK, seperti sebelumnya.
- `POST /sj-local/api/auto-import`: SJ, binary Excel dengan header `X-SPK-Agent-Key` dan `X-Filename`.
- `GET /sj-local/api/auto-import/health`: cek koneksi/key dan jumlah SJ.

Endpoint SJ baru harus terpasang di server target. Mengganti watcher Windows saja tidak menambahkan endpoint pada aplikasi online. Paket watcher ini ditujukan ke server uji di atas; deployment produksi memerlukan pengujian dan pengaturan akses produksi tersendiri.
