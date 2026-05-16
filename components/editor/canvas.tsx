"use client"

import { useCallback, useRef, useState } from "react"

import useGpuCanvas from "@/hooks/use-gpu"
import { clock } from "@/lib/clock"
import { createRenderCore } from "@/lib/renderer/core"
import { brightnessContrastEffect } from "@/lib/renderer/effects/brightness-contrast"
import { createLoop } from "@/lib/webgpu"
import { Slider } from "../ui/slider"

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [params, setParams] = useState(brightnessContrastEffect.defaults)
  const effectRef = useRef<ReturnType<
    typeof brightnessContrastEffect.compile
  > | null>(null)

  const { runtimeRef } = useGpuCanvas(canvasRef, {
    label: "editor-renderer",
    async setup({ device, surface, addCleanup }) {
      const core = createRenderCore({ device, surface })
      const loop = createLoop()

      addCleanup(
        loop.onFrame((info) => {
          const v = clock.videoEl
          if (v) core.render(v, info)
        })
      )

      addCleanup(
        surface.onResize(() => {
          core.resize()
          loop.invalidate("resize")
        })
      )

      // Cleanup runs in reverse registration order: loop disposes first
      // (cancels in-flight rAF/rVFC), then core (destroys textures).
      addCleanup(() => core.dispose())
      addCleanup(() => loop.dispose())

      const effect = brightnessContrastEffect.compile(
        {
          device,
          workingFormat: "rgba16float",
        },
        brightnessContrastEffect.defaults
      )
      core.setEffects([effect])
      effectRef.current = effect
      addCleanup(() => {
        effectRef.current = null
        effect.dispose()
      })

      return { core, loop, effect }
    },
  })

  const updateParams = useCallback(
    (next: Partial<typeof params>) => {
      setParams((prev) => {
        const merged = { ...prev, ...next }

        runtimeRef.current?.effect.updateParams(merged)
        runtimeRef.current?.loop.invalidate("seek")

        return merged
      })
    },
    [runtimeRef]
  )

  return (
    <div className="flex h-full w-full items-center justify-center p-12 pb-32">
      <canvas
        ref={canvasRef}
        className="aspect-video w-full max-w-5xl rounded-lg border bg-black"
      />

      <div className="absolute top-3 right-3 w-1/4 h-1/2 text-white bg-zinc-900 rounded-xl p-5">
        <label>brightness: {params.brightness}</label>
        <Slider
          value={[params.brightness]}
          min={-0.5}
          max={0.5}
          step={0.01}
          onValueChange={(value) => {
            updateParams({ brightness: numberValue(value) ?? 0 })
          }}
        />

        <label>contrast: {params.contrast}</label>
        <Slider
          value={[params.contrast]}
          min={0}
          max={2}
          step={0.01}
          onValueChange={(value) => {
            updateParams({ contrast: numberValue(value) ?? 1 })
          }}
        />
      </div>
    </div>
  )
}

function numberValue(input: number | readonly number[]) {
  return Array.isArray(input) ? input[0] : input
}
