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

type BrightnessContrastParams = { brightness: number; contrast: number }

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
    brightness: f32,
    contrast: f32,
    _pad0: f32,
    _pad1: f32,
  }
  @group(0) @binding(0) var samp: sampler;
  @group(0) @binding(1) var inputTex: texture_2d<f32>;
  @group(0) @binding(2) var<uniform> params: Params;

  @fragment
  fn fs(in: VsOut) -> @location(0) vec4f {
    let src = textureSample(inputTex, samp, in.uv);
    // Linear-space contrast around photographic mid-gray.
    // Why 0.18: in linear light this is perceptual middle gray; pivoting
    // here keeps contrast symmetric across the perceptual range.
    let PIVOT = 0.18;
    let rgb = (src.rgb - PIVOT) * params.contrast + PIVOT + params.brightness;
    return vec4f(rgb, src.a);  // do NOT clamp; rgba16float can hold >1 / <0
  }
`

export const brightnessContrastEffect: EffectDefinition<BrightnessContrastParams> =
  {
    id: "brightness-contrast-effect",
    label: "Brightness / Contrast",
    params: {
      brightness: {
        // [-0.5, 0.5]
        label: "brightness",
        default: 0,
        min: -100,
        max: 100,
        step: 1,
        toUI: (v) => v * 200,
        fromUI: (v) => v / 200,
      },
      contrast: {
        // [0, 2]
        label: "contrast",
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
      params: BrightnessContrastParams
    ): CompiledEffect<BrightnessContrastParams> {
      // shader
      const shader = createShaderModule(
        ctx.device,
        SHADER,
        "effects/brightness-contrast/shader"
      )

      // sampler
      const sampler = createLinearSampler(ctx.device)

      // uniform buffer
      const uniformData = new Float32Array(4) // 16 bytes total
      const uniformBuffer = createUniformBuffer(
        ctx.device,
        uniformData.byteLength,
        "effects/brightness-contrast/uniform"
      )

      // pipeline
      const pipeline = createRenderPipeline(ctx.device, {
        label: "effects/brightness-contrast/pipeline",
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

      function writeUniforms(p: BrightnessContrastParams) {
        uniformData[0] = p.brightness
        uniformData[1] = p.contrast
        // 2, 3 left as 0 padding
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
          label: "effects/brightness-contrast/bindgroup",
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

      function updateParams(p: BrightnessContrastParams) {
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
