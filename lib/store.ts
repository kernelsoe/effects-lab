import { create } from "zustand"
import { clock } from "./clock"

type PlaybackError = {
  message: string
  cause?: unknown
}

// Monotonic token to discard stale async play() resolutions. Bumped by
// every play() and pause() so any in-flight play whose token doesn't
// match the latest is known to be superseded.
let playToken = 0

// Transport store — commands and metadata only.
type TransportState = {
  isPlaying: boolean
  duration: number
  // Optimistic UI override during a scrub gesture. While set, all
  // time-reading consumers see this value; engine catches up async.
  scrubTime: number | null
  playbackError: PlaybackError | null

  setDuration: (duration: number) => void
  setScrubTime: (time: number | null) => void

  play: () => void
  pause: () => void
  toggle: () => void
  seek: (time: number) => void
}

export const useTransport = create<TransportState>((set, get) => ({
  isPlaying: false,
  duration: 0,
  scrubTime: null,
  playbackError: null,

  setDuration: (duration) => {
    set({ duration })
  },

  setScrubTime: (scrubTime) => {
    set({ scrubTime })
  },

  play: async () => {
    const token = ++playToken
    // Optimistic, flips the button immediately and lets a subsequent
    // pause() (e.g. scrub start) read isPlaying === true and act on it.
    set({ isPlaying: true, playbackError: null })

    try {
      const { seek } = get()
      if (clock.ended) {
        seek(0)
      }

      await clock.play()
    } catch (cause) {
      // A newer play/pause has taken over
      if (token !== playToken) return
      // AbortError means a pause/load interrupted us. That's the intended
      // behavior of whoever called pause(), not a playback failure.
      if (cause instanceof DOMException && cause.name === "AbortError") return
      set({
        isPlaying: false,
        playbackError: { message: playbackMessage(cause), cause },
      })
    }
  },

  pause: () => {
    ++playToken
    clock.pause()
    set({ isPlaying: false, playbackError: null })
  },

  toggle: () => {
    const { isPlaying, play, pause } = get()
    if (isPlaying) {
      pause()
    } else {
      play()
    }
  },

  seek: (time) => {
    clock.seek(time)
  },
}))

function playbackMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return "Playback was blocked by the browser. Try pressing play again."
    }

    if (error.name === "NotSupportedError") {
      return "This video format is not supported by the browser."
    }
  }

  return "Could not start playback."
}
