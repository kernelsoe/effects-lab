"use client"

import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useCallback, useRef } from "react"
import { Button } from "@/components/ui/button"
import { useCurrentTime } from "@/hooks/use-current-time"
import { useTransport } from "@/lib/store"
import { cn } from "@/lib/utils"

export function TransportBar({ canPlay }: { canPlay: boolean }) {
  return (
    <div
      className={cn(
        "absolute bottom-6 left-1/2 -translate-x-1/2",
        "flex w-140 max-w-[calc(100%-3rem)] items-center gap-3",
        "rounded-lg border bg-card/80 px-3 py-2 shadow-lg backdrop-blur"
      )}
    >
      <PlayPauseButton canPlay={canPlay} />
      <TimeDisplay />
      <ProgressBar />
      <PlayerStatus />
    </div>
  )
}

function PlayerStatus() {
  const playbackError = useTransport((s) => s.playbackError)

  return playbackError ? (
    <div aria-live="polite" className="text-xs text-destructive">
      {playbackError.message}
    </div>
  ) : null
}

function PlayPauseButton({ canPlay }: { canPlay: boolean }) {
  const isPlaying = useTransport((s) => s.isPlaying)
  const toggle = useTransport((s) => s.toggle)

  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={toggle}
      aria-label={isPlaying ? "Pause" : "Play"}
      disabled={!canPlay}
    >
      <HugeiconsIcon icon={isPlaying ? PauseIcon : PlayIcon} />
    </Button>
  )
}

function TimeDisplay() {
  const time = useCurrentTime()
  const duration = useTransport((s) => s.duration)

  return (
    <div className="font-mono text-xs text-muted-foreground tabular-nums select-none">
      {format(time)} / {format(duration)}
    </div>
  )
}

function format(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00"
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

function ProgressBar() {
  const time = useCurrentTime()
  const play = useTransport((s) => s.play)
  const pause = useTransport((s) => s.pause)
  const duration = useTransport((s) => s.duration)
  const seek = useTransport((s) => s.seek)
  const setScrubTime = useTransport((s) => s.setScrubTime)

  const isSeeking = useRef(false)
  const wasPlayingRef = useRef(false)

  const progress = duration > 0 ? Math.min(1, time / duration) : 0

  const timeFromPointer = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect()
      const t = (e.clientX - rect.left) * (duration / rect.width)
      return Math.max(0, Math.min(duration, t))
    },
    [duration]
  )

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    isSeeking.current = true
    wasPlayingRef.current = useTransport.getState().isPlaying
    if (wasPlayingRef.current) {
      pause()
    }

    const t = timeFromPointer(e)
    setScrubTime(t)
    seek(t)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSeeking.current) {
      return
    }
    const t = timeFromPointer(e)
    setScrubTime(t)
    seek(t)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.releasePointerCapture(e.pointerId)
    isSeeking.current = false
    setScrubTime(null)
    if (wasPlayingRef.current) {
      play()
    }
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={duration || 0}
      aria-valuenow={time}
      className="relative h-3 flex-1 cursor-pointer rounded-full bg-muted"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-primary"
        style={{ width: `${progress * 100}%` }}
      />
    </div>
  )
}
