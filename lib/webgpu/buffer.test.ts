import { beforeEach, describe, expect, test } from "bun:test"
import {
  createIndexBuffer,
  createStorageBuffer,
  createUniformBuffer,
  createVertexBuffer,
  writeBuffer,
} from "./buffer.js"

const USAGE = {
  COPY_SRC: 1,
  COPY_DST: 2,
  INDEX: 4,
  STORAGE: 8,
  UNIFORM: 16,
  VERTEX: 32,
}

type MockBuffer = { descriptor: GPUBufferDescriptor }
type MockWrite = { buffer: GPUBuffer; byteOffset: number; data: BufferSource }

function createMockDevice() {
  const buffers: MockBuffer[] = []
  const writes: MockWrite[] = []

  const device = {
    createBuffer(descriptor: GPUBufferDescriptor) {
      const buffer = { descriptor }
      buffers.push(buffer)
      return buffer
    },
    queue: {
      writeBuffer(buffer: GPUBuffer, byteOffset: number, data: BufferSource) {
        writes.push({ buffer, byteOffset, data })
      },
    },
  } as unknown as GPUDevice

  return { buffers, device, writes }
}

beforeEach(() => {
  Object.defineProperty(globalThis, "GPUBufferUsage", {
    configurable: true,
    value: USAGE,
  })
})

describe("buffer helpers", () => {
  test("creates and uploads vertex buffers", () => {
    const { buffers, device, writes } = createMockDevice()
    const data = new Float32Array([0, 1, 2, 3])

    const buffer = createVertexBuffer(device, data, "test/vertices")

    expect(buffer).toBe(buffers[0] as unknown as GPUBuffer)
    expect(buffers[0]?.descriptor).toEqual({
      label: "test/vertices",
      size: data.byteLength,
      usage: USAGE.VERTEX | USAGE.COPY_DST,
    })
    expect(writes).toEqual([{ buffer, byteOffset: 0, data }])
  })

  test("creates and uploads index buffers", () => {
    const { buffers, device, writes } = createMockDevice()
    const data = new Uint16Array([0, 1, 2])

    const buffer = createIndexBuffer(device, data, "test/indices")

    expect(buffers[0]?.descriptor).toEqual({
      label: "test/indices",
      size: data.byteLength,
      usage: USAGE.INDEX | USAGE.COPY_DST,
    })
    expect(writes).toEqual([{ buffer, byteOffset: 0, data }])
  })

  test("creates uniform buffers without initial upload", () => {
    const { buffers, device, writes } = createMockDevice()

    createUniformBuffer(device, 64, "test/uniforms")

    expect(buffers[0]?.descriptor).toEqual({
      label: "test/uniforms",
      size: 64,
      usage: USAGE.UNIFORM | USAGE.COPY_DST,
    })
    expect(writes).toEqual([])
  })

  test("creates writable storage buffers with copy-out usage", () => {
    const { buffers, device } = createMockDevice()

    createStorageBuffer(device, 128, "test/storage")

    expect(buffers[0]?.descriptor).toEqual({
      label: "test/storage",
      size: 128,
      usage: USAGE.STORAGE | USAGE.COPY_DST | USAGE.COPY_SRC,
    })
  })

  test("creates read-only storage buffers without copy-out usage", () => {
    const { buffers, device } = createMockDevice()

    createStorageBuffer(device, 128, "test/storage-readonly", {
      readOnly: true,
    })

    expect(buffers[0]?.descriptor).toEqual({
      label: "test/storage-readonly",
      size: 128,
      usage: USAGE.STORAGE | USAGE.COPY_DST,
    })
  })

  test("writes to an existing buffer at the requested byte offset", () => {
    const { device, writes } = createMockDevice()
    const buffer = {} as GPUBuffer
    const data = new Float32Array([1, 2, 3, 4])

    writeBuffer(device, buffer, data, 16)

    expect(writes).toEqual([{ buffer, byteOffset: 16, data }])
  })
})
