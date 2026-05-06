"use client"

import { useRef } from "react"

import { useVideoFrame } from "@/hooks/use-video-frame"
import useGpuCanvas from "@/hooks/use-gpu"
import { clock } from "@/lib/clock"
import { createRenderCore } from "@/lib/renderer/core"
import { FrameInfo } from "@/lib/renderer/types"

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const { runtimeRef } = useGpuCanvas(canvasRef, {
    label: "editor-renderer",
    async setup({ device, surface, addCleanup }) {
      const core = createRenderCore({ device, surface })

      const makeInfo = (v: HTMLVideoElement): FrameInfo => ({
        mediaTime: v.currentTime,
        wallTime: performance.now() / 1000,
        deltaTime: 0,
        frameIndex: 0,
        reason: "video-frame",
      })

      const renderFirstFrame = () => {
        const v = clock.videoEl
        if (!v) return
        if (v.readyState >= 2) {
          core.render(v, makeInfo(v))
        } else {
          const onLoaded = () => core.render(v, makeInfo(v))
          v.addEventListener("loadeddata", onLoaded, { once: true })
          addCleanup(() => v.removeEventListener("loadeddata", onLoaded))
        }
      }

      renderFirstFrame()
      addCleanup(clock.subscribe("attach", renderFirstFrame))

      addCleanup(surface.onResize(() => {
        core.resize()
        const v = clock.videoEl
        if (v) core.render(v, makeInfo(v))
      }))

      addCleanup(() => core.dispose())
      return core
    },
  })

  useVideoFrame((video) => {
    runtimeRef.current?.render(video, { // dummy frame info for now
      mediaTime: video.currentTime,
      wallTime: performance.now() / 1000,
      deltaTime: 0,
      frameIndex: 0,
      reason: "video-frame",
    })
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
