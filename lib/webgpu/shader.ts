export function createShaderModule(
  device: GPUDevice,
  code: string,
  label: string,
): GPUShaderModule {
  return device.createShaderModule({ label, code })
}

export type RenderPipelineOptions = {
  label: string
  layout?: GPUPipelineLayout | "auto"
  vertex: {
    module: GPUShaderModule
    entryPoint?: string
    buffers?: GPUVertexBufferLayout[]
  }
  fragment: {
    module: GPUShaderModule
    entryPoint?: string
    targets: GPUColorTargetState[]
  }
  primitive?: GPUPrimitiveState
  depthStencil?: GPUDepthStencilState
  multisample?: GPUMultisampleState
}

export function createRenderPipeline(
  device: GPUDevice,
  opts: RenderPipelineOptions,
): GPURenderPipeline {
  return device.createRenderPipeline({
    label: opts.label,
    layout: opts.layout ?? "auto",
    vertex: {
      module: opts.vertex.module,
      entryPoint: opts.vertex.entryPoint,
      buffers: opts.vertex.buffers,
    },
    fragment: {
      module: opts.fragment.module,
      entryPoint: opts.fragment.entryPoint,
      targets: opts.fragment.targets,
    },
    primitive: opts.primitive,
    depthStencil: opts.depthStencil,
    multisample: opts.multisample,
  })
}
