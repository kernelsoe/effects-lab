"use client"

import { useEffect, useRef, useState } from "react"

import { clock } from "@/lib/clock"
import { useTransport } from "@/lib/store"

import { Canvas } from "./canvas"
import { TransportBar } from "./transport-bar"

const SAMPLE_SRC = process.env.NODE_ENV === "development" ? "/media/landscape.mp4" : undefined

export function Editor() {
  const [src, setSrc] = useState(SAMPLE_SRC)
  const audioRef = useRef<HTMLAudioElement>(null)
  const setDuration = useTransport((s) => s.setDuration)
  const pause = useTransport((s) => s.pause)

  useEffect(() => {
    const el = audioRef.current
    if (!el) return

    clock.attach(el)

    const onMeta = () => setDuration(el.duration || 0)
    el.addEventListener("loadedmetadata", onMeta)

    const onEnded = () => pause()
    el.addEventListener("ended", onEnded)
    if (el.readyState >= 1) onMeta()

    return () => {
      el.removeEventListener("loadedmetadata", onMeta)
      el.removeEventListener("ended", onEnded)
    }
  }, [setDuration])

  return (
    <div className="relative h-svh w-full overflow-hidden bg-background">
      <audio ref={audioRef} src={src} preload="metadata" hidden />
      {/*
        Off-screen but in the rendering tree — required for
        requestVideoFrameCallback to fire reliably. The visible
        surface is the <canvas> in <Canvas />.
      */}
      {/* <video
        ref={videoRef}
        src={SAMPLE_SRC}
        preload="metadata"
        playsInline
        muted
        className="pointer-events-none fixed top-0 left-0 size-px opacity-0"
      /> */}
      <Canvas />
      <TransportBar />
    </div>
  )
}
