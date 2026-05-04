export type TextureFromBitmapOptions = {
  format?: GPUTextureFormat
  usage?: GPUTextureUsageFlags
}

export function textureFromImageBitmap(
  _device: GPUDevice,
  _bitmap: ImageBitmap,
  _label: string,
  _opts: TextureFromBitmapOptions = {},
): GPUTexture {
  throw new Error("not implemented: textureFromImageBitmap")
}

/**
 * Must be called per frame; the returned texture is only valid until the
 * current queue submission completes. Do not cache across frames.
 */
export function importVideoFrame(
  _device: GPUDevice,
  _source: HTMLVideoElement | VideoFrame,
): GPUExternalTexture {
  throw new Error("not implemented: importVideoFrame")
}

export function createLinearSampler(_device: GPUDevice, _label?: string): GPUSampler {
  throw new Error("not implemented: createLinearSampler")
}
