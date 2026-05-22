"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import useGpuCanvas from "@/hooks/use-gpu"
import { clock } from "@/lib/clock"
import { createRenderCore } from "@/lib/renderer/core"
import { brightnessContrastEffect } from "@/lib/renderer/effects/brightness-contrast"
import { exposureEffect } from "@/lib/renderer/effects/exposure"
import { saturationEffect } from "@/lib/renderer/effects/saturation"
import {
  type CompileContext,
  defaultsOf,
  type ParamSpec,
} from "@/lib/renderer/types"
import { createLoop } from "@/lib/webgpu"
import { Slider } from "../ui/slider"

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [bc, setBc] = useState(defaultsOf(brightnessContrastEffect))
  const [sat, setSat] = useState(defaultsOf(saturationEffect))
  const [exp, setExp] = useState(defaultsOf(exposureEffect))

  const { ready, runtimeRef } = useGpuCanvas(canvasRef, {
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

      const ctx = {
        device,
        workingFormat: "rgba16float",
      } as CompileContext

      const brightness = brightnessContrastEffect.compile(
        ctx,
        defaultsOf(brightnessContrastEffect)
      )
      const saturation = saturationEffect.compile(
        ctx,
        defaultsOf(saturationEffect)
      )
      const exposure = exposureEffect.compile(ctx, defaultsOf(exposureEffect))

      core.setEffects([exposure, brightness, saturation]) // Order by position in the instance array

      addCleanup(() => {
        brightness.dispose()
        saturation.dispose()
        exposure.dispose()
      })

      return { core, loop, brightness, saturation, exposure }
    },
  })

  const updateBcParams = useCallback((next: Partial<typeof bc>) => {
    setBc((prev) => ({ ...prev, ...next }))
  }, [])

  const updateSatParams = useCallback((next: Partial<typeof sat>) => {
    setSat((prev) => ({ ...prev, ...next }))
  }, [])

  const updateExpParams = useCallback((next: Partial<typeof exp>) => {
    setExp((prev) => ({ ...prev, ...next }))
  }, [])

  useEffect(() => {
    if (!ready) return
    const r = runtimeRef.current
    if (!r) return
    r.brightness.updateParams(bc)
    r.saturation.updateParams(sat)
    r.exposure.updateParams(exp)
    r.loop.invalidate("seek")
  }, [ready, runtimeRef.current, bc, sat, exp])

  return (
    <div className="flex h-full w-full items-center justify-center p-12 pb-32">
      <canvas
        ref={canvasRef}
        className="aspect-video w-full max-w-5xl rounded-lg border bg-black"
      />

      <div className="absolute top-3 right-3 w-1/4 text-white bg-zinc-900 rounded-xl p-5">
        {Object.entries(brightnessContrastEffect.params).map(([key, spec]) => (
          <ParamControl
            key={key}
            spec={spec}
            value={bc[key as keyof typeof bc]}
            onChange={(v) => updateBcParams({ [key]: v } as Partial<typeof bc>)}
          />
        ))}
        {Object.entries(saturationEffect.params).map(([key, spec]) => (
          <ParamControl
            key={key}
            spec={spec}
            value={sat[key as keyof typeof sat]}
            onChange={(v) =>
              updateSatParams({ [key]: v } as Partial<typeof sat>)
            }
          />
        ))}
        {Object.entries(exposureEffect.params).map(([key, spec]) => (
          <ParamControl
            key={key}
            spec={spec}
            value={exp[key as keyof typeof exp]}
            onChange={(v) =>
              updateExpParams({ [key]: v } as Partial<typeof exp>)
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
