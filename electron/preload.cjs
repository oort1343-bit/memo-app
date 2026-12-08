const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  openSticky: (id) => ipcRenderer.send("open-sticky", id),
  dragOut: (id) => ipcRenderer.send("drag-out", id),
});