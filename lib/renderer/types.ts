export type FrameReason = "video-frame" | "seek" | "resize" | "param-change"
export type InvalidationReason = Exclude<FrameReason, "video-frame">

export type FrameInfo = {
  mediaTime: number // rVFC metadata.mediaTime; 0 when no source attached
  wallTime: number // monotonic seconds since session start
  deltaTime: number
  frameIndex: number
  reason: FrameReason
}

export type RenderTarget = {
  texture: GPUTexture
  view: GPUTextureView
  size: { w: number; h: number }
}

export type CompileContext = {
  device: GPUDevice
  workingFormat: GPUTextureFormat // rgba16float
}

export type CompiledEffect<P> = {
  render(
    encoder: GPUCommandEncoder,
    input: GPUTextureView,
    output: GPUTextureView,
    info: FrameInfo
  ): void
  updateParams(params: P): void
  dispose(): void
}

export type ParamSpec = {
  label: string
  default: number
  min: number
  max: number
  step: number
  toUI?: (v: number) => number
  fromUI?: (v: number) => number
  format?: (v: number) => number | string
}

export type EffectDefinition<P extends Record<string, number>> = {
  id: string
  label: string
  params: { [K in keyof P]: ParamSpec }
  compile(ctx: CompileContext, params: P): CompiledEffect<P>
}

export function defaultsOf<P extends Record<string, number>>(
  def: EffectDefinition<P>
): P {
  const out: Record<string, number> = {}
  for (const key of Object.keys(def.params)) {
    out[key] = def.params[key as keyof P].default
  }
  return out as P
}

export type EffectParams = Record<string, number>

export type RuntimeEffectDefinition = {
  id: string
  label: string
  params: Record<string, ParamSpec>
  compile(
    ctx: CompileContext,
    params: EffectParams
  ): CompiledEffect<EffectParams>
}

export function runtimeEffect<P extends EffectParams>(
  def: EffectDefinition<P>
): RuntimeEffectDefinition {
  return def as unknown as RuntimeEffectDefinition
}
