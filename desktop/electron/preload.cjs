// The only bridge between the window and the rest of the app. The window
// itself has no access to files, the network, Node, or the saved API key.
const { contextBridge, ipcRenderer } = require("electron")

let nextId = 0

contextBridge.exposeInMainWorld("clickbuddy", {
  getStatus: () => ipcRenderer.invoke("status"),
  setService: (service) => ipcRenderer.invoke("service:set", service),
  async saveGeminiKey(key) {
    // Sent back as a value: Electron wraps thrown errors in technical text.
    const { status, error } = await ipcRenderer.invoke("gemini-key:save", key)
    if (error) throw new Error(error)
    return status
  },
  removeGeminiKey: () => ipcRenderer.invoke("gemini-key:remove"),
  onClipboardText(callback) {
    const listener = (_event, clipboard) => callback(clipboard)
    ipcRenderer.on("clipboard-text", listener)
    ipcRenderer.send("window-ready")
    return () => ipcRenderer.off("clipboard-text", listener)
  },
  generate(request, onEvent) {
    const id = ++nextId
    const listener = (_event, replyId, event) => {
      if (replyId !== id) return
      if (event.type === "done" || event.type === "error") ipcRenderer.off("reply", listener)
      onEvent(event)
    }
    ipcRenderer.on("reply", listener)
    ipcRenderer.send("generate", id, request)
    return () => {
      ipcRenderer.off("reply", listener)
      ipcRenderer.send("stop", id)
    }
  },
  listChats: () => ipcRenderer.invoke("chats:list"),
  getChat: (id) => ipcRenderer.invoke("chats:get", id),
  saveChat: (chat) => ipcRenderer.invoke("chats:save", chat),
  deleteChat: (id) => ipcRenderer.invoke("chats:delete", id),
  deleteAllChats: () => ipcRenderer.invoke("chats:delete-all"),
  hide: () => ipcRenderer.send("hide"),
})
