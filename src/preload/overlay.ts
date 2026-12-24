import { contextBridge, ipcRenderer } from 'electron'

type StartPayload = { mode: 'region' | 'scroll'; cursor?: { x: number; y: number } }

// Cache the current mode even if the renderer subscribes after the initial IPC.
let latestStart: StartPayload | undefined
ipcRenderer.on('overlay:start', (_event, payload: StartPayload) => {
  latestStart = payload
})

contextBridge.exposeInMainWorld('overlayApi', {
  cancel: () => ipcRenderer.invoke('overlay:cancel'),
  confirm: (
    rect: { x: number; y: number; width: number; height: number },
    mode: 'region' | 'scroll'
  ) => ipcRenderer.invoke('overlay:confirm', rect, mode),
  windowAt: (point: { x: number; y: number }) =>
    ipcRenderer.invoke('overlay:window-at', point) as Promise<{
      x: number
      y: number
      width: number
      height: number
    } | null>,
  onStart: (cb: (payload: {
    mode: 'region' | 'scroll'
    cursor?: { x: number; y: number }
  }) => void) => {
    const listener = (
      _: unknown,
      payload: { mode: 'region' | 'scroll'; cursor?: { x: number; y: number } }
    ): void => cb(payload)
    ipcRenderer.on('overlay:start', listener)
    if (latestStart) cb(latestStart)
    return () => ipcRenderer.removeListener('overlay:start', listener)
  }
})
