# Sumber Blender · @lepaslanyard

Buka `Karakter.blend` di Blender 4.3 atau lebih baru. Proyek berisi Arif, Bima, dan Damar dengan armature, rig jari, shape key wajah, material, serta kamera dan lampu untuk preview karakter.

Dari folder utama repositori, jalankan perintah ini untuk membuat salinan sumber Blender dan hasil ekspor GLB di folder terpisah.

```sh
blender -b --python-exit-code 1 --python build.py -- ./blender-build --blend
```

Studio browser menggunakan aset di `models/`. Panggung, gerakan per episode, serta komposisi teks dan audio dirakit di studio Three.js dari modul JavaScript dan berkas JSON episode.
