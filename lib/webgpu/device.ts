export type DeviceBundle = {
  adapter: GPUAdapter
  device: GPUDevice
  preferredFormat: GPUTextureFormat
}

export type RequestDeviceOptions = {
  label?: string
  requiredFeatures?: GPUFeatureName[]
  requiredLimits?: Record<string, number>
  onLost?: (info: GPUDeviceLostInfo) => void
}

export async function requestDevice(
  opts: RequestDeviceOptions = {}
): Promise<DeviceBundle> {
  if (!navigator.gpu) {
    throw new Error("WebGPU is not supported in this browser")
  }

  const adapter = await navigator.gpu.requestAdapter()
  if (!adapter) {
    throw new Error("No WebGPU adapter available on this device")
  }

  if (opts.requiredFeatures) {
    for (const feature of opts.requiredFeatures) {
      if (!adapter.features.has(feature)) {
        throw new Error(`Required WebGPU feature is not supported: ${feature}`)
      }
    }
  }

  if (opts.requiredLimits) {
    for (const [limit, value] of Object.entries(opts.requiredLimits)) {
      const supported = adapter.limits[limit as keyof GPUSupportedLimits]
      if (typeof supported === "number" && value > supported) {
        throw new Error(
          `Required WebGPU limit ${limit}=${value} exceeds adapter limit ${supported}`
        )
      }
    }
  }

  const device = await adapter.requestDevice({
    label: opts.label,
    requiredFeatures: opts.requiredFeatures,
    requiredLimits: opts.requiredLimits,
  })
  if (opts.onLost) {
    void device.lost.then(opts.onLost)
  }
  const preferredFormat = navigator.gpu.getPreferredCanvasFormat()

  return { adapter, device, preferredFormat }
}
