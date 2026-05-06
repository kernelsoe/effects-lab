"use client"

import { useEffect, useRef } from "react"

import { clock } from "@/lib/clock"

type FrameCallback = (
  video: HTMLVideoElement,
  metadata: VideoFrameCallbackMetadata
) => void

// Subscribes a callback to fire on each painted video frame via
// requestVideoFrameCallback. Frame-aligned: fires once per actual
// rendered frame, with media time and presentation time in metadata.
//
// Use this for: GPU texture upload, frame export, per-frame analysis.
// For UI display (time text, progress bar), use useCurrentTime instead —
// rVFC fires only when the video is decoding, not when paused without
// seeking.
export function useVideoFrame(cb: FrameCallback) {
  // Latest callback in a ref so the loop doesn't re-subscribe each render.
  const cbRef = useRef(cb)
  useEffect(() => {
    cbRef.current = cb
  })

  useEffect(() => {
    let id = 0
    let active: HTMLVideoElement | null = null

    const start = () => {
      if (active) return
      const video = clock.videoEl
      if (!video) return
      active = video
      const tick: VideoFrameRequestCallback = (_now, metadata) => {
        cbRef.current(video, metadata)
        id = video.requestVideoFrameCallback(tick)
      }
      id = video.requestVideoFrameCallback(tick)
    }

    const stop = () => {
      if (id && active) active.cancelVideoFrameCallback(id)
      id = 0
      active = null
    }

    start()                                              // already attached?
    const offAttach = clock.subscribe("attach", start)   // wait for it
    const offDetach = clock.subscribe("detach", stop)    // tear down on swap

    return () => { stop(); offAttach(); offDetach() }
  }, [])
}
