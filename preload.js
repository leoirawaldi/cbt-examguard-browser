// preload.js
// Berjalan di context terisolasi sebelum halaman web dimuat.
// Halaman web tidak punya akses ke Node.js; hanya dua hal ini yang diekspos.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('examGuard', {
    version: '1.0.0',
    isSecureBrowser: true,
});

// Dipakai tombol "Tutup Aplikasi CBT" di halaman hasil.
// main.js hanya akan menurutinya jika ujian memang sudah selesai.
contextBridge.exposeInMainWorld('electronAPI', {
    exitApp: () => ipcRenderer.send('exam-finished'),
});
