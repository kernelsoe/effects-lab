export type SurfaceSize = { width: number; height: number }

export type Surface = {
  readonly context: GPUCanvasContext
  readonly format: GPUTextureFormat          // storage format
  readonly presentFormat: GPUTextureFormat   // sRGB view format
  readonly size: SurfaceSize
  onResize(cb: (size: SurfaceSize) => void): () => void
  dispose(): void
}

export function configureSurface(
  canvas: HTMLCanvasElement,
  device: GPUDevice,
  format: GPUTextureFormat,
): Surface {
  const context = canvas.getContext("webgpu")
  if (!context) {
    throw new Error("Canvas does not support a WebGPU context")
  }

  const presentFormat = `${format}-srgb` as GPUTextureFormat

  context.configure({ device, format, viewFormats: [presentFormat] })

  const size: SurfaceSize = { width: 0, height: 0 }
  const listeners = new Set<(s: SurfaceSize) => void>()

  function syncBackingStore(): boolean {
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
    const max = device.limits.maxTextureDimension2D
    const w = Math.max(1, Math.min(Math.floor(canvas.clientWidth * dpr), max))
    const h = Math.max(1, Math.min(Math.floor(canvas.clientHeight * dpr), max))
    if (canvas.width === w && canvas.height === h) return false
    canvas.width = w
    canvas.height = h
    size.width = w
    size.height = h
    return true
  }

  syncBackingStore()

  const observer = new ResizeObserver(() => {
    if (syncBackingStore()) {
      for (const cb of listeners) cb(size)
    }
  })
  observer.observe(canvas)

  return {
    context,
    format,
    presentFormat,
    size,
    onResize(cb) {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    dispose() {
      observer.disconnect()
      listeners.clear()
      context.unconfigure()
    },
  }
}
