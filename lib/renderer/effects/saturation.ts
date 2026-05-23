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

type SaturationParams = { saturation: number }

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

  // Bind group 0 — must match the layout you'll use in TS.
  struct Params {
    saturation: f32,
    _pad0: f32,
    _pad1: f32,
    _pad2: f32,
  }
  @group(0) @binding(0) var samp: sampler;
  @group(0) @binding(1) var inputTex: texture_2d<f32>;
  @group(0) @binding(2) var<uniform> params: Params;

  @fragment
  fn fs(in: VsOut) -> @location(0) vec4f {
    let src = textureSample(inputTex, samp, in.uv);
    // Rec. 709 luma coefficients for linear light
    let luma = dot(src.rgb, vec3f(0.2126, 0.7152, 0.0722));
    // src * s directly scales brightness, need to hold luminance constant
    let rgb = mix(vec3f(luma), src.rgb, params.saturation);

    return vec4f(rgb, src.a);
  }
`

export const saturationEffect: EffectDefinition<SaturationParams> = {
  id: "saturation-effect",
  label: "Saturation",
  params: {
    saturation: {
      /**
       * [0=grayscale, 1=identity, >1=color past natural]
       */
      label: "saturation",
      default: 1,
      min: -100,
      max: 100,
      step: 1,
      toUI: (v) => (v - 1) * 100,
      fromUI: (v) => v / 100 + 1,
    },
  },
  compile(
    ctx: CompileContext,
    params: SaturationParams
  ): CompiledEffect<SaturationParams> {
    // shader
    const shader = createShaderModule(
      ctx.device,
      SHADER,
      "effects/saturation/shader"
    )

    // sampler
    const sampler = createLinearSampler(ctx.device)

    // uniform buffer
    const uniformData = new Float32Array(4) // 16 bytes total
    const uniformBuffer = createUniformBuffer(
      ctx.device,
      uniformData.byteLength,
      "effects/saturation/uniform"
    )

    // pipeline
    const pipeline = createRenderPipeline(ctx.device, {
      label: "effects/saturation/pipeline",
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

    function writeUniforms(p: SaturationParams) {
      uniformData[0] = p.saturation
      // 1, 2, 3 left as 0 padding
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
        label: "effects/saturation/bindgroup",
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

    function updateParams(p: SaturationParams) {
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
