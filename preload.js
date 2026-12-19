// جسر آمن بين واجهة سهيل والبرنامج — بس الأوامر اللي نحتاجها
const { contextBridge, ipcRenderer } = require("electron");
const on = ch => cb => { const f = (_e, d) => cb(d); ipcRenderer.on(ch, f); return () => ipcRenderer.removeListener(ch, f); };
contextBridge.exposeInMainWorld("suhayl", {
  ask: text => ipcRenderer.invoke("ask", text),
  hasKey: () => ipcRenderer.invoke("has-key"),
  getLook: () => ipcRenderer.invoke("get-look"),
  setLook: v => ipcRenderer.send("set-look", v),
  onLook: on("look"),
  menu: st => ipcRenderer.send("menu", st),
  onVoice: on("voice"),
  setKey: k => ipcRenderer.invoke("set-key", k),
  mouse: inside => ipcRenderer.send("mouse", !!inside),
  focus: () => ipcRenderer.send("focus"),
  move: (dx, dy) => ipcRenderer.send("move", { dx, dy }),
  moved: () => ipcRenderer.send("moved"),
  hide: () => ipcRenderer.send("hide"),
  clear: () => ipcRenderer.send("clear"),
  openKeys: () => ipcRenderer.send("open-keys"),
  answer: (id, yes) => ipcRenderer.send("confirm-answer", { id, yes }),
  onDoing: on("doing"), onConfirm: on("confirm"), onConfirmTimeout: on("confirm-timeout"), onSay: on("say"),
  onOpenChat: on("open-chat"), onOpenSettings: on("open-settings"), onWake: on("wake"),
});
