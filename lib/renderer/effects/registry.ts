import { defaultsOf, runtimeEffect } from "../types"
import { brightnessContrastEffect } from "./brightness-contrast"
import { exposureEffect } from "./exposure"
import { saturationEffect } from "./saturation"
import { vignetteEffect } from "./vignette"

export const EFFECTS_REGISTRY = {
  "exposure-effect": runtimeEffect(exposureEffect),
  "brightness-contrast-effect": runtimeEffect(brightnessContrastEffect),
  "saturation-effect": runtimeEffect(saturationEffect),
  "vignette-effect": runtimeEffect(vignetteEffect),
} as const

export type EffectId = keyof typeof EFFECTS_REGISTRY
export type EffectInstance = {
  id: EffectId
  enabled: boolean // TODO: for later UI toggle
  params: Record<string, number>
}

// Order matters: exposure -> brightness/contrast -> saturation
export const DEFAULT_EFFECT_CHAIN: EffectInstance[] = [
  {
    id: "exposure-effect",
    enabled: true,
    params: defaultsOf(exposureEffect),
  },
  {
    id: "brightness-contrast-effect",
    enabled: true,
    params: defaultsOf(brightnessContrastEffect),
  },
  {
    id: "saturation-effect",
    enabled: true,
    params: defaultsOf(saturationEffect),
  },
  {
    id: "vignette-effect",
    enabled: true,
    params: defaultsOf(vignetteEffect),
  },
]
