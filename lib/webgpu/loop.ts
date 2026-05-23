import { clock } from "@/lib/clock"
import type { FrameInfo, InvalidationReason } from "@/lib/renderer/types"

type FrameCallback = (info: FrameInfo) => void

export type Loop = {
  /** Subscribe to frame fires. Returns an unsubscribe fn. */
  onFrame(cb: FrameCallback): () => void
  /** Mark the loop dirty; next animation frame fires once with this reason. */
  invalidate(reason: InvalidationReason): void
  dispose(): void
}

/**
 * Unified frame dispatcher. Sources of fires:
 * - rVFC on the currently-attached clock video → reason "video-frame"
 * - invalidate("seek" | "resize" | "param-change")              → coalesced into one rAF
 *
 * Multiple invalidations within one tick collapse into a single emit;
 * the most recent reason wins. rVFC binding follows clock attach/detach.
 */
export function createLoop(): Loop {
  const sessionStart = performance.now() / 1000

  const subscribers = new Set<FrameCallback>()
  let frameIndex = 0
  let lastWallTime = 0

  // rVFC binding lifecycle
  let rvfcVideo: HTMLVideoElement | null = null
  let rvfcId = 0
  let videoListenerAbort: AbortController | null = null

  // Coalesced dirty signal
  let pendingReason: InvalidationReason | null = null
  let rafId = 0

  let disposed = false

  function buildAndEmit(reason: FrameInfo["reason"], mediaTime: number) {
    if (disposed) return
    const wallTime = performance.now() / 1000 - sessionStart
    const info: FrameInfo = {
      mediaTime,
      wallTime,
      deltaTime: wallTime - lastWallTime,
      frameIndex,
      reason,
    }
    lastWallTime = wallTime
    frameIndex++
    for (const cb of subscribers) cb(info)
  }

  // rVFC binding

  function bindRvfc() {
    unbindRvfc()
    const v = clock.videoEl
    if (!v) return
    rvfcVideo = v

    const tick: VideoFrameRequestCallback = (_now, metadata) => {
      if (!rvfcVideo) return
      buildAndEmit("video-frame", metadata.mediaTime)
      rvfcId = rvfcVideo.requestVideoFrameCallback(tick)
    }
    rvfcId = v.requestVideoFrameCallback(tick)

    // Paused videos with a decoded frame don't fire rVFC. Synthesize the
    // first paint via invalidate("seek"); if metadata isn't ready yet,
    // wait for loadeddata and then invalidate.
    videoListenerAbort = new AbortController()
    if (v.readyState >= 2) {
      invalidate("seek")
    } else {
      v.addEventListener("loadeddata", () => invalidate("seek"), {
        once: true,
        signal: videoListenerAbort.signal,
      })
    }
  }

  function unbindRvfc() {
    if (rvfcVideo && rvfcId) {
      rvfcVideo.cancelVideoFrameCallback(rvfcId)
    }
    rvfcVideo = null
    rvfcId = 0
    videoListenerAbort?.abort()
    videoListenerAbort = null
  }

  const offAttach = clock.subscribe("attach", bindRvfc)
  const offDetach = clock.subscribe("detach", unbindRvfc)
  // Catch up if clock is already attached at construction.
  bindRvfc()

  // Invalidation / rAF

  function flush() {
    rafId = 0
    if (!pendingReason || disposed) return
    const reason = pendingReason
    pendingReason = null
    const v = clock.videoEl
    buildAndEmit(reason, v?.currentTime ?? 0)
  }

  function invalidate(reason: InvalidationReason) {
    if (disposed) return
    if (reason === "resize") {
      // Synchronous: a canvas backing-store change leaves the new swapchain
      // texture undefined until we paint. rAF deferral creates a ~16ms
      // window where the browser stretches stale content. Render now.
      const v = clock.videoEl
      buildAndEmit("resize", v?.currentTime ?? 0)
      return
    }
    pendingReason = reason // most-recent-wins
    if (rafId) return
    rafId = requestAnimationFrame(flush)
  }

  // Public API

  function onFrame(cb: FrameCallback) {
    subscribers.add(cb)
    return () => {
      subscribers.delete(cb)
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    unbindRvfc()
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    offAttach()
    offDetach()
    subscribers.clear()
  }

  return { onFrame, invalidate, dispose }
}
