"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import useGpuCanvas from "@/hooks/use-gpu"
import { clock } from "@/lib/clock"
import { createRenderCore } from "@/lib/renderer/core"
import {
  DEFAULT_EFFECT_CHAIN,
  EFFECTS_REGISTRY,
} from "@/lib/renderer/effects/registry"
import { type ParamSpec, RuntimeEffectDefinition } from "@/lib/renderer/types"
import { createLoop } from "@/lib/webgpu"
import { Slider } from "../ui/slider"

export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [instances, setInstances] = useState(DEFAULT_EFFECT_CHAIN)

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

      // Invariant for now: instances and runtime.compiled have the same order/length.
      // Shape editing will move this into an EffectChain reconciler.
      const compiled = instances.map((inst) =>
        EFFECTS_REGISTRY[inst.id].compile(
          { device, workingFormat: "rgba16float" },
          inst.params
        )
      )

      core.setEffects(compiled)

      addCleanup(() => compiled.forEach((c) => c.dispose()))

      return { core, loop, compiled }
    },
  })

  const updateInstanceParams = useCallback(
    (index: number, next: Record<string, number>) =>
      setInstances((prev) =>
        prev.map((inst, i) =>
          i === index
            ? {
                ...inst,
                params: {
                  ...inst.params,
                  ...next,
                },
              }
            : inst
        )
      ),
    []
  )

  // biome-ignore lint/correctness/useExhaustiveDependencies: runtime is only read after `ready` flips true
  useEffect(() => {
    if (!ready) return
    const r = runtimeRef.current
    if (!r) return
    instances.forEach((inst, i) => r.compiled[i].updateParams(inst.params))
    r.loop.invalidate("param-change")
  }, [ready, instances])

  return (
    <div className="flex h-full w-full items-center justify-center p-12 pb-32">
      <canvas
        ref={canvasRef}
        className="aspect-video w-full max-w-5xl rounded-lg border bg-black"
      />

      <div className="absolute top-3 right-3 w-1/4 text-white bg-zinc-900 rounded-xl p-5">
        {instances.map((inst, i) => (
          <EffectPanel
            key={i} // use stable-id when reordered/inserted
            definition={EFFECTS_REGISTRY[inst.id]}
            params={inst.params}
            onChange={(next) => updateInstanceParams(i, next)}
          />
        ))}
      </div>
    </div>
  )
}

function EffectPanel({
  definition,
  params,
  onChange,
}: {
  definition: RuntimeEffectDefinition
  params: Record<string, number>
  onChange: (next: Record<string, number>) => void
}) {
  return (
    <div className="mb-4 last:mb-0">
      <h3 className="mb-1 text-xs uppercase opacity-60">{definition.label}</h3>
      {Object.entries(definition.params).map(([key, spec]) => (
        <ParamControl
          key={key}
          spec={spec}
          value={params[key] ?? spec.default}
          onChange={(v) => onChange({ [key]: v })}
        />
      ))}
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
