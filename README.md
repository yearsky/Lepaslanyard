# Studio Produksi Video Vertikal 9:16 · @lepaslanyard

Studio browser offline untuk membuat episode sitkom vertikal dengan Arif, Bima, dan Damar. Paket ini mencakup tiga GLB ber-armature dengan pose dasar duduk, rig jari, dan 19 kontrol wajah asli. Pilot **Kita tuh keluarga** terbuka otomatis dengan sebelas shot dalam 46,82 detik. **Episode 02 — Trotoar** membuka **Revisi dikit** dalam 40 detik. **Episode 03 — Minimarket** membuka **Izin sakit hari Senin** dalam 42,5 detik. **Episode 04 — Lobby Kantor** membuka **Pulang tenggo kayak maling** dalam 41,5 detik. **Episode 05 — Pantai** membuka **Cuti tapi buka laptop** dalam 41 detik. **Episode 06 — Trotoar Malam** membuka **Chat WA cuma 'Halo Mas'** dalam 41 detik. **Episode 07 Tumben lemes, Bim?** berdurasi 44 detik dan berpindah dari kamar kos Bima ke Warkop.

## Jalankan studio

1. Clone repo ini atau ekstrak ZIP.
2. Buka terminal di folder yang berisi `index.html`, lalu jalankan:

   ```sh
   python -m http.server 8000
   ```

3. Buka <http://localhost:8000>. Chrome atau Edge desktop direkomendasikan. Browser perlu mendukung WebGL 2. Studio menggunakan file lokal dari `vendor/` dan tetap berjalan tanpa Internet, npm, dan Blender.

## VO episode

Episode 01 memuat delapan klip dialog Indonesia dari ElevenLabs TTS. Arif dibawakan oleh **Bangnik - Indonesia**, Bima oleh **Aldo**, dan Damar oleh **Baron**. Asetnya tersimpan di `vo/episode-01/`.

Episode 02, 03, 05, 06, dan 07 masing-masing siap menerima tujuh MP3 dengan suara ElevenLabs yang sama. Episode 04 siap menerima delapan MP3. Taruh file di folder VO episode sesuai panduan, atau unggah audio per dialog dari sidebar. Selama menunggu file, dialog memakai animasi mulut dan subtitle berbasis teks, dengan SFX dan backsound tetap diputar. [Panduan VO Episode 02](vo/episode-02/README.md) · [Panduan VO Episode 03](vo/episode-03/README.md) · [Panduan VO Episode 04](vo/episode-04/README.md) · [Panduan VO Episode 05](vo/episode-05/README.md) · [Panduan VO Episode 06](vo/episode-06/README.md) · [Panduan VO Episode 07](vo/episode-07/README.md)

Kontrol **VO demo 3 karakter** aktif secara default saat klip lokal tersedia. Di Episode 01, waktu perkiraan dari transkripsi Whisper mengatur sorotan kata pada subtitle dan bentuk mulut, termasuk vokal panjang dan penutupan bibir pada M/B/P. Analisis level VO pada posisi timeline mengatur bukaan rahang dan menutup bibir saat jeda. Upload audio per dialog menggantikan klip demo atau master untuk shot itu. Upload master menggantikan seluruh kumpulan klip demo. VO yang diunggah memakai lip-sync berbasis analisis audio. Nonaktifkan checkbox untuk kembali ke animasi berbasis teks pada shot yang belum punya upload.

Seusai “HRD”, **chakszzz** terdengar pada detik 38,30 dan kamera mundur dari close-up Damar ke wide ketiga karakter selama 1,28 detik. Mereka tertawa kecil dalam reaksi dua detik ini. BGM kembali saat Arif mulai closing pada detik 40,30. Kamera bertahan di wide, lalu gambar dan audio perlahan meredup di akhir.

## Siapkan VO dan periksa episode

1. **Audio master** menerima satu file MP3 atau WAV yang sudah disinkronkan ke timeline, dengan awal file pada detik 0 episode. Contohnya, VO Bima pada shot kedua pilot mulai pada detik 4,6 di file master.
2. **Audio per dialog** menerima file terpisah. Pilih shot di daftar, lalu klik **Pilih audio dialog**. Setiap file dimulai pada awal shot dan dipotong di akhir shot. Audio per dialog menggantikan master dalam interval shot itu. Audio master tetap mengikuti timestamp asli di bagian lain.
3. Pilih episode di sidebar. **Scene preview** mengganti latar dan pose hanya untuk preview. Ekspor mengambil scene dari file episode. Tekan **Putar**, geser scrubber, atau pilih shot di sidebar untuk memeriksa timing. **Kamera timeline** mengikuti naskah. Pemilihan kamera lain di preview berguna untuk memeriksa framing.
4. **Subtitle** menampilkan potongan maksimal empat kata dengan animasi pop dan sorotan per kata. Waktu sorotan diperkirakan dari teks atau diatur dengan `wordTimings`. **Safe Zone** hanya tampil di preview.
5. **SFX otomatis** menyalakan whoosh antar-kamera dan aksen komedi dari timeline. **Upload SFX Ketawa** mengganti ketawa sintetis bawaan dengan MP3 atau WAV lokal pada setiap shot `laugh_chuckle`. Klip dimulai pada cue SFX dan dipotong di akhir shot. Di pilot, Damar tertawa pada 12,8 detik, disusul reaksi Bima pada 14,2 detik. Atur **Volume ambien malam** dari 0–100%.
6. **Backsound** memakai groove lo-fi sintetis bawaan. **Upload BGM** menerima MP3 atau WAV lokal dan memutarnya berulang sepanjang episode. **Ke bawaan** mengembalikan groove asli. Volume dimulai dari 28%. BGM turun 40% saat VO aktif, atau mengikuti jeda teks pada shot tanpa VO, lalu naik lagi di sela dialog.
7. Pada **Backdrop Image**, pilih JPG, PNG, atau WebP lokal untuk mengganti latar kota pada scene Warkop. Klik **Reset** untuk kembali ke latar kota. Set meja, bangku, dan karakter tetap berupa objek 3D.

VO di-decode secara lokal. Lip-sync preview dan rekaman real-time memakai amplitudo serta tiga pita frekuensi dari Web Audio `AnalyserNode`. Metode ini memperkirakan bentuk mulut, jadi edit rekaman VO untuk mendapatkan timing dialog yang pas. Shot tanpa VO memakai viseme dari teks atau `cues`. Studio tidak menyintesis dialog. Video tanpa VO tetap bisa menyertakan BGM, suasana malam, dan SFX sesuai kontrol di sidebar.

## Ekspor

Klik **Rekam & Unduh MP4 9:16**. Video **MP4 H.264 + AAC** berukuran **1080 × 1920**. Subtitle mengikuti toggle dan menjadi bagian dari gambar. Ekspor memakai scene dan kamera timeline, dimulai dari detik 0, dan menyertakan campuran VO, BGM, SFX, dan ambien. Lip-sync hanya membaca jalur VO. Set 3D dirender pada 540 × 960 lalu ditingkatkan skalanya ke canvas HD, sedangkan komposisi subtitle dibuat pada resolusi ekspor. Gunakan Chrome atau Edge desktop terbaru dengan dukungan encoder H.264.

| Mode | Cara kerja |
| --- | --- |
| Otomatis | Memakai perekaman MP4 langsung bila browser mendukungnya dan pengukuran awal menunjukkan preview cukup cepat. Jika WebCodecs H.264 tersedia, mode ini dapat beralih ke render 30 fps tetap. |
| Rekam real-time | Memakai `canvas.captureStream(30)`, `AudioContext.createMediaStreamDestination()`, dan MediaRecorder. Bila browser merekam ke WebM, studio otomatis mengonversinya ke MP4 sebelum mulai mengunduh. Pertahankan tab aktif selama perekaman. Perangkat yang lambat bisa melewatkan frame pada mode ini. |
| Render 30 fps tetap | Menghasilkan satu frame untuk setiap posisi timeline 1/30 detik dengan WebCodecs H.264 dan muxer MP4 lokal. Campuran audio diproses offline dan dikodekan ke AAC. Gerak mulut dianalisis dari PCM VO yang terpisah. Proses dapat berlangsung lebih lama dari durasi episode. |

Unduhan biasanya mulai otomatis. Jika browser menahannya, klik **Unduh ulang MP4**. **Batalkan rekaman** menghentikan ekspor aktif. Studio menyertakan encoder AAC WebAssembly lokal untuk browser yang memerlukan fallback.

## Episode berikutnya

Pakai **Edit Timeline** untuk membuka JSON yang aktif. **Terapkan timeline** memvalidasi perubahan dan mempertahankan klip VO yang ID shot-nya sama di sesi ini. **Unduh JSON** menyimpan episode untuk dibuka lagi dengan **Muat JSON**. Memuat file JSON baru membersihkan upload per dialog dan mempertahankan master. VO, BGM kustom, SFX ketawa kustom, dan gambar latar tersimpan di sesi tab. Pilih lagi file tersebut setelah memuat ulang halaman.

Contoh episode pendek:

```json
{
  "title": "Episode baru",
  "scene": "trotoar",
  "duration": 3,
  "shots": [
    {
      "id": "01",
      "start": 0,
      "end": 3,
      "speaker": "arif",
      "camera": "cam_arif",
      "expression": "Sarkas",
      "headMotion": "sarcastic_tilt",
      "bodyGesture": "sarcastic_quotes",
      "cameraEffect": "punch_zoom",
      "effectAt": 1.1,
      "sfx": "vine_boom",
      "text": "Katanya kita keluarga."
    }
  ]
}
```

- `scene` menentukan set dan pose dasar untuk satu episode. `warkop`, `minimarket`, dan `pantai` memakai rig duduk yang sama. `pantai` menyertakan ambien ombak dan angin laut. `trotoar` dan `trotoar_malam` memakai langkah kaki dan kamera tracking. `trotoar_malam` menambahkan kaki lima, JPO, dan HP Arif. `lobby_kantor` memakai pose berdiri dengan tumpuan kaki yang bergeser halus. JSON lama tanpa `scene` membuka Warkop. `scene` pada shot mengalahkan latar dasar episode. `kos_bima` memakai set kamar dengan Bima sendirian dan kamera `cam_bima` atau `cam_wide`. Preview dan ekspor mengikuti perpindahan shot tersebut saat mengikuti timeline.
- `start` dan `end` menggunakan detik dari awal episode. Urutkan shot dan hindari overlap. Jeda di antara shot menampilkan kamera wide. Durasi maksimal 600 detik.
- `speaker` menerima `arif`, `bima`, atau `damar`. Kamera menerima `cam_arif`, `cam_bima`, `cam_damar`, atau `cam_wide`. `cam_minimarket_wide` tersedia pada Minimarket untuk melihat papan INI TOKO, parkiran, dan teras dalam satu frame. `cam_flashback_office` tersedia pada Lobby Kantor dan memotong ke ruang kubikel dengan vignette. `effectAt` mengatur awal tolehan figuran dan awal efek kamera pada shot flashback. `cam_pantai_back` tersedia pada Pantai Senja untuk melihat laut dari belakang Arif.
- Preset ekspresi adalah `Netral`, `Antusias`, `Lelah`, `Skeptis`, `Kaget`, `Sarkas`, `KetawaGetir`, dan `KetawaSinis`. Tambahkan `reactions`, misalnya `{"damar":"Skeptis","bima":"Kaget"}`, untuk mengatur ekspresi individu dalam satu shot.
- Gerakan kepala menerima `still`, `tired_shake`, `eager_nod`, `sarcastic_tilt`, atau `deadpan_turn`. Karakter lain berkedip dan sesekali melirik pembicara.
- Tambahkan `audioOffset` dalam detik jika file VO per dialog punya bagian awal yang perlu dilewati.
- Untuk mengarahkan wajah tanpa VO, tambahkan `cues`, misalnya `[{"time":0,"weights":{}},{"time":0.2,"weights":{"mouth_A":0.8}}]`. Waktu cue relatif terhadap awal shot. Gunakan nama kontrol dari `face-rig.mjs` dan bobot 0–1.

- `bodyGesture` menerima `idle`, `tired_explain`, `sarcastic_quotes`, `deadpan_chill`, `eager_lean`, `shock_freeze`, `laugh_chuckle`, `small_chuckle`, `sad_slump`, atau `bed_pickup_phone`. Gunakan `reactionGestures` untuk gestur selain pembicara, misalnya `{"bima":"shock_freeze"}`. Hilangkan isi `text` untuk shot reaksi tanpa subtitle.
- `cameraEffect` menerima `none`, `slow_push`, `punch_zoom`, `micro_shake`, `pull_back`, `establishing_zoom`, `pantai_reveal`, atau `sad_spotlight`. `pull_back` bergerak dari frame terakhir shot sebelumnya ke kamera shot saat ini. `establishing_zoom` khusus Minimarket bergerak dari `cam_minimarket_wide` ke kamera shot. `pantai_reveal` mundur perlahan dari `cam_pantai_back` selama 1,8 detik, lalu mengorbit ke kamera tujuan, biasanya pada detik ke-4. Atur durasi transisi dengan `transitionDuration`. `effectAt` menentukan awal efek relatif terhadap awal shot.
- `wardrobe: "casual_friday"` di tingkat episode memilih baju kasual ketiga karakter. `sad_spotlight` memakai sorot biru, vignette, rintik hujan, dan zoom hingga 1,34× pada shot Arif di Warkop atau Bima di kamar kos. `sad_slump` menurunkan bahu dan mengarahkan tatapan ke HP. Kamera tersentak singkat pada `bankTracker.finalAt`, lalu Arif mendongak dan menghela napas.
- `hiddenCast` berisi nama karakter yang disembunyikan di sebuah shot. `entrance` pada shot Warkop, misalnya `{"actor":"bima","at":1,"duration":2}`, membuat Bima masuk dari kanan dan duduk. `at` dihitung dari awal shot, sedangkan `duration` mengatur lama aksi masuk.
- `bed_pickup_phone` membuat Bima meraih HP saat bersandar di ranjang. `salaryNotice` menampilkan jumlah gaji dan label dengan `amount`, `label`, `showAt`, serta `hideAt` relatif terhadap awal shot.
- `bankTracker` menampilkan mutasi rekening di kiri atas. Isi `initialBalance` dengan saldo awal dalam rupiah, lalu `transactions` dengan daftar `{ "at": 1.2, "amount": 1850000, "label": "Bayar Kosan" }`. `at` dan `finalAt` adalah detik relatif terhadap awal shot. `startLabel`, `endLabel`, dan `finalNote` mengatur waktu dan catatan yang terlihat. Untuk kartu gaji masuk saja, isi `initialBalance` dan `startLabel`. Gunakan `sad_chord` sebagai SFX pembuka dan `cash_drain` di `sfxCues` untuk menandai perubahan akhir.
- `phoneChat` menampilkan percakapan di bagian atas frame. `showAt` dihitung dari awal shot, `duration` memiliki nilai bawaan 3,8 detik, dan `messages` memuat hingga tiga pesan. Waktu `at` pada pesan dihitung dari `showAt`. Tiap pesan perlu `text` dan dapat menyertakan `time` berformat `HH:MM` serta `attachment` untuk nama berkas. Awali daftar dengan pesan `history: true` dan `at: 0` untuk memuat riwayat. SFX otomatis memainkan `wa_ting` untuk pesan baru. Tambahkan `typing` dengan `at` dan `duration` relatif terhadap awal kartu untuk indikator mengetik.
- `phone_parno` dan `stop_facepalm` mengarahkan gestur HP Arif di Trotoar Malam. `walkStop` berisi `at` relatif terhadap awal shot dan `hold` dalam detik. Jeda dapat berlanjut melewati cut, seperti di akhir Shot 07 Episode 06. `overthinkingDim` menerima `at` dan `duration` relatif terhadap shot untuk vignette tegang.
- `sfx` menerima `none`, `whoosh`, `vine_boom`, `record_scratch`, `ding`, `pop_accent`, `question_boing`, `outro_chime`, `laugh_chuckle`, `chakszzz`, atau `soft_chuckle`. Aksen mengikuti `effectAt`, dengan opsi `sfxAt` untuk memberi waktu relatif terpisah. `none` mematikan aksen shot, sementara whoosh pergantian kamera dikontrol oleh toggle SFX.
- Tambahkan SFX kedua melalui `sfxCues`, misalnya `[{ "name": "soft_chuckle", "at": 0.44 }]`.
- `fadeOut` di tingkat episode menambahkan fade gambar dan campuran audio selama jumlah detik tersebut di ujung timeline.
- `bgmMute: true` menurunkan BGM untuk sementara selama satu shot.
- `voiceFile` opsional mengarah ke MP3 atau WAV lokal di folder `vo/`. File diputar dari awal shot, dengan dukungan `audioOffset` bila diperlukan.
- `wordTimings` opsional berisi detik relatif dari awal shot untuk masing-masing kata. Contohnya, `"text":"Katanya kita keluarga."` cocok dengan `"wordTimings":[0.1,0.55,1.0]`. Ini memberi sinkronisasi sorotan yang lebih tepat untuk VO.
- `wordEnds` opsional memberi waktu akhir untuk setiap kata di `wordTimings`. Contohnya, `"wordEnds":[0.47,0.95,1.7]` menyisakan jeda antara kata. Studio memakai kedua daftar ini untuk lip-sync VO lokal dari `voiceFile`.
- Episode lama tetap dapat dimuat. Tanpa `bodyGesture`, karakter bernapas saat duduk atau mengayun lengan sambil berjalan, sesuai scene. Tanpa `cameraEffect`, pilih efek pada JSON sesuai kebutuhan.

## Ekspor ulang model dari Blender

[Buka folder sumber Blender](blender/) untuk proyek karakter yang dapat diedit dan panduan ekspor.

`build.py` adalah sumber prosedural untuk ketiga GLB. Jalankan dari folder studio dengan Blender 4.3 atau yang lebih baru:

```sh
blender -b --python-exit-code 1 --python build.py -- ./models
```

Karakter menggunakan meter, sumbu Y ke atas, dan menghadap +Z di Three.js. Nama kontrak tulang mencakup `Hips`, `Spine`, `Chest`, `Neck`, `Head`, `Shoulder_L/R`, `UpperArm_L/R`, `Forearm_L/R`, `Hand_L/R`, `Thigh_L/R`, `Shin_L/R`, dan `Foot_L/R`. Mesh badan berisi skin weights, aksesori kepala mengikuti tulang `Head`, dan `HeadPivot` serta 19 morph target tetap tersedia.

## Isi paket

`index.html` dan `studio.mjs` untuk antarmuka, `stage.mjs` dan modul masing-masing set untuk adegan 3D dan kamera, `actor-motion.mjs` untuk pose dan gestur, `episode.mjs` serta tujuh file JSON episode untuk pencatatan shot, `audio.mjs` dan `fixed-export.mjs` untuk audio dan ekspor, serta `compositor.mjs` untuk compositing. `models/` memuat Arif, Bima, dan Damar. Three.js r179 serta Mediabunny dan encoder AAC versi 1.66.5 ada di `vendor/` dengan lisensinya.
