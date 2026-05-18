"use client"

import { useCallback, useMemo, useRef, useState } from "react"

import useGpuCanvas from "@/hooks/use-gpu"
import { clock } from "@/lib/clock"
import { createRenderCore } from "@/lib/renderer/core"
import { brightnessContrastEffect } from "@/lib/renderer/effects/brightness-contrast"
import { defaultsOf, type ParamSpec } from "@/lib/renderer/types"
import { createLoop } from "@/lib/webgpu"
import { Slider } from "../ui/slider"

const effectDef = brightnessContrastEffect

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const defaults = useMemo(() => defaultsOf(effectDef), [])
  const [params, setParams] = useState(defaults)
  const effectRef = useRef<ReturnType<typeof effectDef.compile> | null>(null)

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

      const effect = effectDef.compile(
        {
          device,
          workingFormat: "rgba16float",
        },
        defaults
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

      <div className="absolute top-3 right-3 w-1/4 text-white bg-zinc-900 rounded-xl p-5">
        {Object.entries(effectDef.params).map(([key, spec]) => (
          <ParamControl
            key={key}
            spec={spec}
            value={params[key as keyof typeof params]}
            onChange={(v) =>
              updateParams({ [key]: v } as Partial<typeof params>)
            }
          />
        ))}
      </div>
    </div>
  )
}

function ParamControl({
  spec,
  value,
  onChange,
}: {
  spec: ParamSpec
  value: number
  onChange: (v: number) => void
}) {
  const toUI = spec.toUI ?? identity
  const fromUI = spec.fromUI ?? identity
  const format = spec.format ?? Math.round
  const ui = toUI(value)

  return (
    <>
      <label>
        {spec.label}: {format(ui)}
      </label>
      <Slider
        value={[ui]}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        onValueChange={(v) => {
          const next = numberValue(v)
          if (next === undefined) return
          onChange(fromUI(next))
        }}
      />
    </>
  )
}

function numberValue(input: number | readonly number[]) {
  return Array.isArray(input) ? input[0] : input
}

function identity(v: number) {
  return v
}
