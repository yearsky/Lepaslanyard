# VO ElevenLabs Episode 02 — Trotoar

Satu MP3 per dialog, dibuat dengan ElevenLabs `eleven_v4`. Studio memakai nama
file di bawah untuk memutar audio dari awal shot.

| Nama file | Suara ElevenLabs | Klip | Durasi shot |
| --- | --- | --- | --- |
| `01-arif.mp3` | Bangnik - Indonesia | 8,59 detik | 8,9 detik |
| `02-bima.mp3` | Aldo | 2,51 detik | 3,0 detik |
| `03-arif.mp3` | Bangnik - Indonesia | 6,61 detik | 6,9 detik |
| `05-damar.mp3` | Baron | 10,19 detik | 10,5 detik |
| `06-bima.mp3` | Aldo | 7,55 detik | 7,8 detik |
| `08-damar.mp3` | Baron | 6,69 detik | 7,2 detik |
| `09-arif.mp3` | Bangnik - Indonesia | 5,64 detik | 6,8 detik |

Shot yang lebih pendek dari klipnya diperpanjang menjadi durasi klip ditambah
sekitar 0,25 detik, dan shot sesudahnya digeser. `effectAt` pada shot 03, 05,
dan 08 dipindahkan ke kata yang sama dengan take sebelumnya.

`wordTimings` dan `wordEnds` di `episode-02.json` diambil dari transkripsi
Whisper small per kata. Kata yang ejaannya tidak cocok dengan transkripsi,
seperti angka, diinterpolasi. Jika kamu merekam ulang satu dialog, perbarui
kedua daftar itu untuk shot tersebut, atau hapus keduanya supaya studio kembali
memperkirakan waktu dari teks.

Di site, file yang sama bisa diunggah lewat kontrol audio per dialog.
