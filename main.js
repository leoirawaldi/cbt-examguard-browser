// main.js
// Entry point utama Electron CBT EXAMGUARD Browser

const { app, BrowserWindow, globalShortcut, session, ipcMain } = require('electron');
const path = require('path');
const config = require('./config');

let mainWindow = null;
let supervisorWindow = null;
let isExamFinished = false; // true setelah siswa sampai di halaman hasil ujian
let retryTimer = null;

const cbtOrigin = new URL(config.CBT_URL).origin;
const allowedOrigins = [cbtOrigin, ...(config.ALLOWED_CDN_ORIGINS || [])];

// ============================================================
// BUAT WINDOW UTAMA
// ============================================================
function createWindow() {
    mainWindow = new BrowserWindow({
        fullscreen: true,
        kiosk: true,
        frame: false,
        alwaysOnTop: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        closable: false,
        skipTaskbar: false,

        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            devTools: false,
        },
    });

    mainWindow.setMenuBarVisibility(false);
    mainWindow.removeMenu();
    mainWindow.loadURL(config.CBT_URL);

    mainWindow.webContents.on('devtools-opened', () => {
        mainWindow.webContents.closeDevTools();
    });

    // Hanya izinkan navigasi di dalam domain CBT
    mainWindow.webContents.on('will-navigate', (event, url) => {
        let targetOrigin;
        try { targetOrigin = new URL(url).origin; } catch (e) { targetOrigin = null; }
        if (targetOrigin !== cbtOrigin) {
            event.preventDefault();
        }
    });

    // Blokir popup / window baru
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    // Deteksi halaman hasil ujian (setelah selesai, atau terkunci karena pelanggaran).
    // Memakai did-finish-load (bukan did-navigate) supaya <body> sudah ada
    // saat tombol keluar disisipkan.
    mainWindow.webContents.on('did-finish-load', () => {
        const url = mainWindow.webContents.getURL();
        if (url.includes('/siswa/ujian/hasil') || url.includes('/siswa/result')) {
            isExamFinished = true;
            showExitButton();
        }
    });

    // Server tidak terjangkau: tampilkan halaman tunggu lalu coba lagi otomatis,
    // supaya layar kiosk tidak macet di halaman error bawaan Chromium.
    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
        if (!isMainFrame || errorCode === -3) return; // -3 = ERR_ABORTED (navigasi dibatalkan)
        mainWindow.loadFile(path.join(__dirname, 'offline.html'));
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
            if (mainWindow) mainWindow.loadURL(config.CBT_URL);
        }, 5000);
    });

    // Cegah window ditutup selama ujian belum selesai
    mainWindow.on('close', (e) => {
        if (!isExamFinished) e.preventDefault();
    });
}

// ============================================================
// TOMBOL KELUAR SETELAH UJIAN SELESAI
// ============================================================
function showExitButton() {
    mainWindow.webContents.executeJavaScript(`
        (function () {
            if (!document.body || document.getElementById('btn-exit-app')) return;
            var btn = document.createElement('button');
            btn.id = 'btn-exit-app';
            btn.innerText = '✕ Tutup Aplikasi CBT';
            btn.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:99999;background:#dc2626;color:#fff;padding:12px 24px;border-radius:10px;border:none;font-weight:bold;font-size:14px;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.3)';
            btn.onclick = function () {
                if (window.electronAPI) window.electronAPI.exitApp();
            };
            document.body.appendChild(btn);
        })();
    `).catch(() => {});
}

// ============================================================
// KELUAR APLIKASI
// ============================================================
function forceExit() {
    isExamFinished = true;
    clearTimeout(retryTimer);
    globalShortcut.unregisterAll();
    if (supervisorWindow) supervisorWindow.destroy();
    if (mainWindow) mainWindow.destroy();
    app.quit();
}

// Tombol "Tutup Aplikasi" di halaman hasil — hanya dituruti jika ujian memang sudah selesai
ipcMain.on('exam-finished', (event) => {
    if (isExamFinished && mainWindow && event.sender === mainWindow.webContents) {
        forceExit();
    }
});

// ============================================================
// KELUAR DARURAT PENGAWAS (Ctrl+Alt+Shift+Q + password)
// ============================================================
function openSupervisorWindow() {
    if (!mainWindow) return;
    if (supervisorWindow) {
        supervisorWindow.focus();
        return;
    }

    supervisorWindow = new BrowserWindow({
        parent: mainWindow,
        modal: true,
        width: 420,
        height: 270,
        frame: false,
        resizable: false,
        alwaysOnTop: true,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'supervisor-preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            devTools: false,
        },
    });

    supervisorWindow.setAlwaysOnTop(true, 'screen-saver');
    supervisorWindow.loadFile(path.join(__dirname, 'supervisor.html'));
    supervisorWindow.once('ready-to-show', () => supervisorWindow.show());
    supervisorWindow.on('closed', () => { supervisorWindow = null; });
}

ipcMain.handle('supervisor-verify', (event, password) => {
    if (!supervisorWindow || event.sender !== supervisorWindow.webContents) return false;
    if (typeof password === 'string' && password === config.SUPERVISOR_PASSWORD) {
        forceExit();
        return true;
    }
    return false;
});

ipcMain.on('supervisor-cancel', (event) => {
    if (supervisorWindow && event.sender === supervisorWindow.webContents) {
        supervisorWindow.close();
    }
});

// ============================================================
// BLOKIR SHORTCUT
// Catatan: shortcut global berlaku untuk seluruh komputer selama aplikasi jalan.
// Karena itu 'Backspace' TIDAK boleh ada di daftar ini (akan mematikan tombol
// hapus di soal essay dan di kolom password pengawas).
// Ctrl+Alt+Delete dan Win+... tidak bisa diblokir penuh dari aplikasi — untuk itu
// gunakan Windows Assigned Access (kiosk mode) di akun siswa.
// ============================================================
function registerShortcutBlockers() {
    const blockedShortcuts = [
        'Alt+F4', 'Alt+Tab', 'Alt+Shift+Tab',
        'Super+D', 'Super+L', 'Super+R', 'Super+E', 'Super+Tab', 'Super',

        'Ctrl+W', 'Ctrl+T', 'Ctrl+N', 'Ctrl+R', 'Ctrl+Shift+N',
        'F5', 'F11', 'F12', 'Ctrl+F12',
        'Ctrl+Shift+I', 'Ctrl+Shift+J', 'Ctrl+Shift+C',

        'Ctrl+C', 'Ctrl+V', 'Ctrl+P', 'Ctrl+U', 'Ctrl+S',

        'Alt+Left', 'Alt+Right',

        'Cmd+Q', 'Cmd+W', 'Cmd+T', 'Cmd+N', 'Cmd+R', 'Cmd+Tab', 'Cmd+Space',
        'Cmd+Shift+3', 'Cmd+Shift+4',
    ];

    blockedShortcuts.forEach((shortcut) => {
        try {
            globalShortcut.register(shortcut, () => {});
        } catch (e) {
            // Sebagian shortcut tidak bisa didaftarkan di semua platform
        }
    });

    // Pintu keluar darurat pengawas
    try {
        globalShortcut.register('CommandOrControl+Alt+Shift+Q', openSupervisorWindow);
    } catch (e) {}
}

// ============================================================
// APP LIFECYCLE
// ============================================================
app.whenReady().then(() => {
    // User agent khusus supaya server bisa mengenali Secure Browser
    app.userAgentFallback = app.userAgentFallback.replace(/Electron\/[\d.]+\s/, '')
        + ' CBT-EXAMGUARD-SECURE-BROWSER/1.0';

    createWindow();
    registerShortcutBlockers();

    // Hanya server CBT dan CDN yang diizinkan; selain itu dibatalkan.
    // Dibandingkan per-origin (bukan startsWith) supaya domain tiruan
    // seperti https://unpkg.com.situs-lain.com tidak lolos.
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
        let origin = null;
        try { origin = new URL(details.url).origin; } catch (e) {}
        callback({ cancel: !allowedOrigins.includes(origin) });
    });
});

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});

app.on('before-quit', (e) => {
    if (!isExamFinished) e.preventDefault();
});
