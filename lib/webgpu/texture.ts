export type TextureFromBitmapOptions = {
  format?: GPUTextureFormat
  usage?: GPUTextureUsageFlags
}

export function textureFromImageBitmap(
  device: GPUDevice,
  bitmap: ImageBitmap,
  label: string,
  opts: TextureFromBitmapOptions = {}
): GPUTexture {
  const format = opts.format ?? "rgba8unorm"
  const texture = device.createTexture({
    label,
    size: [bitmap.width, bitmap.height],
    format,
    usage:
      (opts.usage ?? GPUTextureUsage.TEXTURE_BINDING) |
      GPUTextureUsage.COPY_DST,
  })

  device.queue.copyExternalImageToTexture(
    { source: bitmap },
    { texture },
    { width: bitmap.width, height: bitmap.height }
  )

  return texture
}

/**
 * Must be called per frame; the returned texture is only valid until the
 * current queue submission completes. Do not cache across frames.
 */
export function importVideoFrame(
  device: GPUDevice,
  source: HTMLVideoElement | VideoFrame
): GPUExternalTexture {
  return device.importExternalTexture({
    source,
  })
}

export function createLinearSampler(
  device: GPUDevice,
  label?: string
): GPUSampler {
  return device.createSampler({
    label,
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
    magFilter: "linear",
    minFilter: "linear",
  })
}
