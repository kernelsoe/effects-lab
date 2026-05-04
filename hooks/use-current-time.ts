"use client"

import { useEffect, useState } from "react"

import { clock } from "@/lib/clock"
import { useTransport } from "@/lib/store"

// Bridges the engine clock into React. Returns scrubTime when a
// gesture is active (optimistic UI), engineTime otherwise. Only
// components that call this hook re-render on time changes.
export function useCurrentTime() {
  const isPlaying = useTransport((s) => s.isPlaying)
  const scrubTime = useTransport((s) => s.scrubTime)
  const [engineTime, setEngineTime] = useState(0)

  useEffect(() => {
    const unSubscribeTime = clock.subscribe("time", () => setEngineTime(clock.time))
    return () => { unSubscribeTime() }
  }, [])

  useEffect(() => {
    if (!isPlaying) {
      setEngineTime(clock.time)
      return
    }

    let frameId: number | null = null
    const tick = () => {
      setEngineTime(clock.time)
      frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)

    return () => {
      if (frameId) cancelAnimationFrame(frameId)
    }
  }, [isPlaying])

  return scrubTime ?? engineTime
}
