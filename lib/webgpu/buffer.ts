export function createVertexBuffer(
  device: GPUDevice,
  data: BufferSource,
  label: string,
): GPUBuffer {
  const buffer = device.createBuffer({
    label,
    size: data.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  })
  writeBuffer(device, buffer, data)
  return buffer
}

export function createIndexBuffer(
  device: GPUDevice,
  data: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
  label: string,
): GPUBuffer {
  const buffer = device.createBuffer({
    label,
    size: data.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  })
  writeBuffer(device, buffer, data)
  return buffer
}

export function createUniformBuffer(
  device: GPUDevice,
  byteLength: number,
  label: string,
): GPUBuffer {
  return device.createBuffer({
    label,
    size: byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
}

export type StorageBufferOptions = { readOnly?: boolean }

export function createStorageBuffer(
  device: GPUDevice,
  byteLength: number,
  label: string,
  opts: StorageBufferOptions = {},
): GPUBuffer {
  const usage =
    GPUBufferUsage.STORAGE |
    GPUBufferUsage.COPY_DST |
    (opts.readOnly ? 0 : GPUBufferUsage.COPY_SRC)

  return device.createBuffer({
    label,
    size: byteLength,
    usage,
  })
}

export function writeBuffer(
  device: GPUDevice,
  buffer: GPUBuffer,
  data: GPUAllowSharedBufferSource,
  byteOffset = 0,
): void {
  device.queue.writeBuffer(buffer, byteOffset, data)
}
