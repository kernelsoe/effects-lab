"use client"

import { useRef } from "react"

import useGpuCanvas from "@/hooks/use-gpu"
import { clock } from "@/lib/clock"
import { createRenderCore } from "@/lib/renderer/core"
import { createLoop } from "@/lib/webgpu"

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useGpuCanvas(canvasRef, {
    label: "editor-renderer",
    async setup({ device, surface, addCleanup }) {
      const core = createRenderCore({ device, surface })
      const loop = createLoop()

      addCleanup(
        loop.onFrame((info) => {
          const v = clock.videoEl
          if (v) core.render(v, info)
        }),
      )

      addCleanup(
        surface.onResize(() => {
          core.resize()
          loop.invalidate("resize")
        }),
      )

      // Cleanup runs in reverse registration order: loop disposes first
      // (cancels in-flight rAF/rVFC), then core (destroys textures).
      addCleanup(() => core.dispose())
      addCleanup(() => loop.dispose())

      return { core, loop }
    },
  })

  return (
    <div className="flex h-full w-full items-center justify-center p-12 pb-32">
      <canvas
        ref={canvasRef}
        className="aspect-video w-full max-w-5xl rounded-lg border bg-black"
      />
    </div>
  )
}
