// Placeholder for the GPU compositor target.
// Eventually: a real <canvas> with a WebGL/WebGPU context that samples
// the video texture each frame, driven by useCurrentTime().
export function Canvas() {
  return (
    <div className="flex h-full w-full items-center justify-center p-12 pb-32">
      <div className="aspect-video w-full max-w-5xl rounded-lg border bg-muted/40">
        {/* TODO: replace with <canvas ref={...} /> when the compositor lands */}
      </div>
    </div>
  )
}
