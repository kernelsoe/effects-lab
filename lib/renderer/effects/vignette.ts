import {
  CompileContext,
  CompiledEffect,
  EffectDefinition,
  FrameInfo,
} from "@/lib/renderer/types"
import {
  createLinearSampler,
  createRenderPipeline,
  createShaderModule,
  createUniformBuffer,
} from "@/lib/webgpu"

type VignetteParams = {
  amount: number
  radius: number
  softness: number
}

const SHADER = /* wgsl */ `
  struct VsOut {
    @builtin(position) pos: vec4f,
    @location(0) uv: vec2f,
  }

  @vertex
  fn vs(@builtin(vertex_index) vid: u32) -> VsOut {
    let positions = array<vec2f, 3>(
      vec2f(-1.0, -1.0),
      vec2f( 3.0, -1.0),
      vec2f(-1.0,  3.0),
    );

    let uvs = array<vec2f, 3>(
      vec2f(0.0,  1.0),
      vec2f(2.0,  1.0),
      vec2f(0.0, -1.0),
    );

    var out: VsOut;
    out.pos = vec4f(positions[vid], 0.0, 1.0);
    out.uv = uvs[vid];  // top-left origin
    return out;
  }

  // Bind group 0 — must match the layout use in TS.
  struct Params {
    amount: f32,
    radius: f32,
    softness: f32,
    _pad0: f32,
  }
  @group(0) @binding(0) var samp: sampler;
  @group(0) @binding(1) var inputTex: texture_2d<f32>;
  @group(0) @binding(2) var<uniform> params: Params;

  @fragment
  fn fs(in: VsOut) -> @location(0) vec4f {
    let src = textureSample(inputTex, samp, in.uv);
    // remap to [-1,1] so center is 0
    let p = in.uv * 2.0 - 1.0;
    // from center 0,0
    let dist = length(p);

    let feather = max(params.softness, 0.001);
    let mask = smoothstep(params.radius, params.radius + feather, dist);
    let gain = 1.0 - params.amount * mask;

    return vec4f(src.rgb * gain, src.a);
  }
`

export const vignetteEffect: EffectDefinition<VignetteParams> = {
  id: "vignette-effect",
  label: "Vignette",
  params: {
    amount: {
      label: "amount",
      default: 0.35,
      min: 0,
      max: 100,
      step: 1,
      toUI: (v) => v * 100,
      fromUI: (v) => v / 100,
    },
    radius: {
      label: "radius",
      default: 0.65,
      min: 0,
      max: 100,
      step: 1,
      toUI: (v) => v * 100,
      fromUI: (v) => v / 100,
    },
    softness: {
      label: "softness",
      default: 0.35,
      min: 0,
      max: 100,
      step: 1,
      toUI: (v) => v * 100,
      fromUI: (v) => v / 100,
    },
  },
  compile(
    ctx: CompileContext,
    params: VignetteParams
  ): CompiledEffect<VignetteParams> {
    // shader
    const shader = createShaderModule(
      ctx.device,
      SHADER,
      "effects/vignette/shader"
    )

    // sampler
    const sampler = createLinearSampler(ctx.device)

    // uniform buffer
    const uniformData = new Float32Array(4) // 16 bytes total
    const uniformBuffer = createUniformBuffer(
      ctx.device,
      uniformData.byteLength,
      "effects/vignette/uniform"
    )

    // pipeline
    const pipeline = createRenderPipeline(ctx.device, {
      label: "effects/vignette/pipeline",
      layout: "auto",
      vertex: {
        module: shader,
        entryPoint: "vs",
      },
      fragment: {
        module: shader,
        entryPoint: "fs",
        targets: [{ format: ctx.workingFormat }],
      },
    })

    function writeUniforms(p: VignetteParams) {
      uniformData[0] = p.amount
      uniformData[1] = p.radius
      uniformData[2] = p.softness
      // 3 left as 0 padding
      ctx.device.queue.writeBuffer(uniformBuffer, 0, uniformData)
    }
    writeUniforms(params)

    function render(
      encoder: GPUCommandEncoder,
      input: GPUTextureView,
      output: GPUTextureView,
      _info: FrameInfo
    ) {
      // cache later
      const bindGroup = ctx.device.createBindGroup({
        label: "effects/vignette/bindgroup",
        entries: [
          { binding: 0, resource: sampler },
          { binding: 1, resource: input },
          {
            binding: 2,
            resource: {
              buffer: uniformBuffer,
            },
          },
        ],
        layout: pipeline.getBindGroupLayout(0),
      })

      const pass = encoder.beginRenderPass({
        label: "pass",
        colorAttachments: [
          {
            view: output,
            loadOp: "clear",
            storeOp: "store",
            clearValue: [0, 0, 0, 1],
          },
        ],
      })

      pass.setPipeline(pipeline)
      pass.setBindGroup(0, bindGroup)
      pass.draw(3)
      pass.end()
    }

    function updateParams(p: VignetteParams) {
      writeUniforms(p)
    }

    function dispose() {
      uniformBuffer.destroy()
    }

    return {
      render,
      updateParams,
      dispose,
    }
  },
}
