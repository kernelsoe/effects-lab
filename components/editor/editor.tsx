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

    const offMeta = clock.subscribe("meta", () => setDuration(clock.duration))
    const offEnded = clock.subscribe("ended", pause)
    const detach = clock.attach(el)

    return () => { offMeta(); offEnded(); detach() }
  }, [setDuration, pause])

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
