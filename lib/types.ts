export type FrameInfo = {
    mediaTime: number    // rVFC metadata.mediaTime; 0 when no source attached
    wallTime: number     // monotonic seconds since session start
    deltaTime: number
    frameIndex: number
    reason: "video-frame" | "seek" | "resize"
}

export type RenderTarget = {
    texture: GPUTexture
    view: GPUTextureView
    size: { w: number; h: number }
}

export type CompileContext = {
    device: GPUDevice
    workingFormat: GPUTextureFormat   // rgba16float
}

export type CompiledEffect<P> = {
    render(
        encoder: GPUCommandEncoder,
        input: GPUTextureView,
        output: GPUTextureView,
        info: FrameInfo,
    ): void
    updateParams(params: P): void
    dispose(): void
}

export type EffectDefinition<P> = {
    id: string
    label: string
    defaults: P
    compile(ctx: CompileContext, params: P): CompiledEffect<P>
}
