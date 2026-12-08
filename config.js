// ============================================================
// KONFIGURASI CBT EXAMGUARD BROWSER
// File ini ikut terbungkus di dalam installer .exe, jadi kalau
// ada yang diubah di sini, aplikasi harus di-build ulang.
// ============================================================

module.exports = {
    // Alamat aplikasi ujian
    CBT_URL: 'https://ujiantest.rf.gd/',

    APP_NAME: 'CBT EXAMGUARD',
    APP_VERSION: '1.0.0',

    // Password pengawas untuk keluar darurat (tekan Ctrl+Alt+Shift+Q).
    // WAJIB DIGANTI sebelum build.
    SUPERVISOR_PASSWORD: 'ABC123##',

    // Domain selain server ujian yang boleh dimuat (CDN yang dipakai halaman ujian).
    ALLOWED_CDN_ORIGINS: [
        'https://cdn.tailwindcss.com',
        'https://unpkg.com',
        'https://fonts.googleapis.com',
        'https://fonts.gstatic.com',
        'https://cdn.jsdelivr.net', // MathJax (rumus matematika)
    ],
};
