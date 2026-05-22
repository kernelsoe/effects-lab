import type { CompiledEffect, FrameInfo } from "@/lib/renderer/types"
import {
  createLinearSampler,
  createRenderPipeline,
  createShaderModule,
  createVertexBuffer,
  Surface,
  writeBuffer,
} from "@/lib/webgpu"

const SOURCE_SHADER = /* wgsl */ `
struct VsOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

fn srgb_to_linear(c: vec3f) -> vec3f {
  let lo = c / 12.92;
  let hi = pow((c + 0.055) / 1.055, vec3f(2.4));
  return select(hi, lo, c <= vec3f(0.04045));
}

@vertex
fn vs(
  @location(0) pos: vec2f,
  @location(1) uv: vec2f
) -> VsOut {
  var out: VsOut;
  out.position = vec4f(pos, 0.0, 1.0);
  out.uv = uv;
  return out;
}

@group(0) @binding(0) var videoSampler: sampler;
@group(0) @binding(1) var videoTexture: texture_external;

@fragment
fn fs(in: VsOut) -> @location(0) vec4f {
  let s = textureSampleBaseClampToEdge(videoTexture, videoSampler, in.uv);
  return vec4f(srgb_to_linear(s.rgb), s.a); // still sRGB encoded (NO auto decode) so we need to manually convert
}
`

const PRESENT_SHADER = /* wgsl */ `
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VsOut {
  // Single triangle covering [-1,1]^2 (extends past with one vertex)
  let x = f32((vid << 1u) & 2u) * 2.0 - 1.0;  //  vid=0:-1  vid=1:3   vid=2:-1
  let y = f32(vid & 2u) * 2.0 - 1.0;          //  vid=0:-1  vid=1:-1  vid=2:3
  var out: VsOut;
  out.pos = vec4f(x, y, 0.0, 1.0);
  out.uv = vec2f((x + 1.0) * 0.5, (1.0 - y) * 0.5);  // top-left origin
  return out;
}

@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;

@fragment
fn fs(in: VsOut) -> @location(0) vec4f {
  return textureSample(tex, samp, in.uv);
}
`

// Quad template. Positions span NDC [-1, 1]^2; UVs are [0, 1] with v
// flipped (WebGPU's framebuffer origin is top-left). `render()` works
// off a mutable copy of this and rewrites the position columns to
// contain-fit the source video into the canvas.
const QUAD_VERTICES = new Float32Array([
  // x, y,  u, v
  -1, -1, 0, 1, 1, -1, 1, 1, -1, 1, 0, 0,

  -1, 1, 0, 0, 1, -1, 1, 1, 1, 1, 1, 0,
])

function setQuadPositions(out: Float32Array, sx: number, sy: number) {
  out.set([
    -sx,
    -sy,
    0,
    1,
    sx,
    -sy,
    1,
    1,
    -sx,
    sy,
    0,
    0,

    -sx,
    sy,
    0,
    0,
    sx,
    -sy,
    1,
    1,
    sx,
    sy,
    1,
    0,
  ])
}

export type RenderCore = {
  render(source: HTMLVideoElement, info: FrameInfo): void
  setEffects(effects: CompiledEffect<never>[]): void
  resize(): void // re-allocates working RT to current surface size
  dispose(): void
}

export function createRenderCore({
  device,
  surface,
}: {
  device: GPUDevice
  surface: Surface
}): RenderCore {
  let effects: CompiledEffect<never>[] = []
  const quadData = new Float32Array(QUAD_VERTICES)

  const vertices = createVertexBuffer(
    device,
    quadData,
    "editor-renderer/vertex"
  )
  const sourceShader = createShaderModule(
    device,
    SOURCE_SHADER,
    "editor-renderer/source-shader"
  )
  const presentShader = createShaderModule(
    device,
    PRESENT_SHADER,
    "editor-renderer/present-shader"
  )
  const sampler = createLinearSampler(device, "editor-renderer/sampler")

  const sourcePipeline = createRenderPipeline(device, {
    label: "editor-renderer/source-render-pipeline",
    layout: "auto",
    vertex: {
      module: sourceShader,
      entryPoint: "vs",
      buffers: [
        {
          arrayStride: 4 * Float32Array.BYTES_PER_ELEMENT,
          stepMode: "vertex",
          attributes: [
            { shaderLocation: 0, format: "float32x2", offset: 0 },
            {
              shaderLocation: 1,
              format: "float32x2",
              offset: 2 * Float32Array.BYTES_PER_ELEMENT,
            },
          ],
        },
      ],
    },
    fragment: {
      module: sourceShader,
      entryPoint: "fs",
      targets: [{ format: "rgba16float" }],
    },
  })
  const presentPipeline = createRenderPipeline(device, {
    label: "editor-renderer/present-render-pipeline",
    layout: "auto",
    vertex: {
      module: presentShader,
      entryPoint: "vs",
      buffers: [],
    },
    fragment: {
      module: presentShader,
      entryPoint: "fs",
      targets: [{ format: surface.presentFormat }],
    },
  })

  let workingRenderTargets: GPUTexture[] = []
  let workingViews: GPUTextureView[] = []
  let presentBindGroups: GPUBindGroup[] = []

  function recreateWorkingRenderTarget() {
    workingRenderTargets.forEach((rt) => rt.destroy())
    workingRenderTargets = [
      device.createTexture({
        label: "editor-renderer/working-rt-A",
        size: [surface.size.width, surface.size.height],
        format: "rgba16float",
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      }),
      device.createTexture({
        label: "editor-renderer/working-rt-B",
        size: [surface.size.width, surface.size.height],
        format: "rgba16float",
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      }),
    ]
    workingViews = [
      workingRenderTargets[0].createView(),
      workingRenderTargets[1].createView(),
    ]
    presentBindGroups = [
      device.createBindGroup({
        label: "editor-renderer/present-bind-group-A",
        layout: presentPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: sampler },
          { binding: 1, resource: workingViews[0] },
        ],
      }),
      device.createBindGroup({
        label: "editor-renderer/present-bind-group-B",
        layout: presentPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: sampler },
          { binding: 1, resource: workingViews[1] },
        ],
      }),
    ]
  }
  recreateWorkingRenderTarget()

  let lastSx = 0
  let lastSy = 0

  function render(video: HTMLVideoElement, info: FrameInfo) {
    // Pre-metadata: videoWidth/Height read 0
    if (!video.videoWidth || !video.videoHeight) return

    let texture: GPUExternalTexture
    try {
      texture = device.importExternalTexture({ source: video })
    } catch {
      // Video has no decoded frame yet (first load). Next frame retries.
      return
    }

    // Contain fit: shrink the smaller axis so the video fits inside
    // the canvas without stretching, leaving clearColor letterbox.
    const videoAspect = video.videoWidth / video.videoHeight
    const canvasAspect = surface.size.width / surface.size.height
    let sx = 1
    let sy = 1
    if (videoAspect > canvasAspect) {
      sy = canvasAspect / videoAspect
    } else {
      sx = videoAspect / canvasAspect
    }

    if (sx !== lastSx || sy !== lastSy) {
      setQuadPositions(quadData, sx, sy)
      writeBuffer(device, vertices, quadData)
      lastSx = sx
      lastSy = sy
    }

    const encoder = device.createCommandEncoder({
      label: "editor-renderer/encoder",
    })

    const sourceBindGroup = device.createBindGroup({
      label: "editor-renderer/source-frame-bind-group",
      layout: sourcePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: sampler },
        { binding: 1, resource: texture },
      ],
    })
    // Source pass: video -> working RT A (with EOTF, letterbox)
    {
      const pass = encoder.beginRenderPass({
        label: "source",
        colorAttachments: [
          {
            view: workingViews[0],
            loadOp: "clear",
            storeOp: "store",
            clearValue: [0.08, 0.09, 0.12, 1], // letterbox color (already linear-ish)
          },
        ],
      })

      pass.setPipeline(sourcePipeline)
      pass.setBindGroup(0, sourceBindGroup)
      pass.setVertexBuffer(0, vertices)
      pass.draw(6)
      pass.end()
    }

    let readIndex = 0
    for (const eff of effects) {
      const writeIndex = 1 - readIndex
      eff.render(
        encoder,
        workingViews[readIndex],
        workingViews[writeIndex],
        info
      )
      readIndex = writeIndex
    }

    // Pass 2: working RT → swapchain (sRGB view, hardware OETF)
    {
      const swapView = surface.context.getCurrentTexture().createView({
        format: surface.presentFormat,
      })
      const pass = encoder.beginRenderPass({
        label: "present",
        colorAttachments: [
          {
            view: swapView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: [0, 0, 0, 1],
          },
        ],
      })
      pass.setPipeline(presentPipeline)
      pass.setBindGroup(0, presentBindGroups[readIndex]!)
      pass.draw(3) // fullscreen triangle, no vertex buffer
      pass.end()
    }

    device.queue.submit([encoder.finish()])
  }

  function setEffects(next: CompiledEffect<never>[]) {
    effects = next
  }

  function resize() {
    recreateWorkingRenderTarget()
  }

  function dispose() {
    workingRenderTargets.forEach((rt) => rt.destroy())
    vertices.destroy()
  }

  return { render, setEffects, resize, dispose }
}
