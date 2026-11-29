# VO ElevenLabs Episode 03 — Minimarket

Simpan satu MP3 per dialog di folder ini. Studio memutar setiap file dari
awal shot sesuai nama berikut.

| Nama file | Suara ElevenLabs | Durasi slot |
| --- | --- | --- |
| `01-arif.mp3` | Bangnik - Indonesia | 5,0 detik |
| `02-bima.mp3` | Aldo | 3,2 detik |
| `03-arif.mp3` | Bangnik - Indonesia | 6,6 detik |
| `05-damar.mp3` | Baron | 6,8 detik |
| `06-bima.mp3` | Aldo | 4,5 detik |
| `07-damar.mp3` | Baron | 7,5 detik |
| `09-arif.mp3` | Bangnik - Indonesia | 6,0 detik |

Muat ulang studio setelah menaruh file, atau unggah file lewat kontrol audio per
dialog. Lip-sync dasar bekerja saat VO diputar dan diekspor. Untuk
menyelaraskan sorotan subtitle dan bentuk mulut dengan hasil rekaman, isi
`wordTimings` dan `wordEnds` di `episode-03.json` dengan waktu mulai dan akhir
tiap kata dalam detik relatif terhadap awal shot.
