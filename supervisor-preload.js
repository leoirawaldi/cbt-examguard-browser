// supervisor-preload.js
// Preload khusus jendela password pengawas (supervisor.html).

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('supervisorAPI', {
    verify: (password) => ipcRenderer.invoke('supervisor-verify', password),
    cancel: () => ipcRenderer.send('supervisor-cancel'),
});
