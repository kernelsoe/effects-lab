import { requestDevice, configureSurface, Surface } from "@/lib/webgpu";
import { RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

type GpuSetupContext = {
    adapter: GPUAdapter
    device: GPUDevice
    surface: Surface
    format: GPUTextureFormat
    addCleanup(fn: () => void): void
}

type UseGpuOptions<Runtime> = {
    label: string
    setup(ctx: GpuSetupContext): Runtime | Promise<Runtime>
    onError?: (error: unknown) => void
}

type UseGpuReturn<Runtime> = {
    runtimeRef: RefObject<Runtime | null>
    error: string | null
    ready: boolean
}

export default function useGpuCanvas<Runtime>(
    canvasRef: RefObject<HTMLCanvasElement | null>,
    options: UseGpuOptions<Runtime>,
): UseGpuReturn<Runtime> {
    const runtimeRef = useRef<Runtime | null>(null)
    const [ready, setReady] = useState<boolean>(false)
    const [error, setErr] = useState<string | null>(null)

    const cbRef = useRef({
        setup: options.setup,
        onError: options.onError,
    })
    useLayoutEffect(() => {
        cbRef.current.setup = options.setup
        cbRef.current.onError = options.onError
    })

    useEffect(() => {
        let cancelled = false
        let cleaned = false
        const cleanup: Array<() => void> = [];

        function runCleanup() {
            if (cleaned) return
            cleaned = true
            for (const fn of [...cleanup].reverse()) fn()
            cleanup.length = 0
            runtimeRef.current = null
        }

        (async function () {
            const canvas = canvasRef.current
            if (!canvas) return

            try {
                const { adapter, device, preferredFormat } = await requestDevice({
                    label: options.label,
                })

                if (cancelled) {
                    device.destroy()
                    return
                }

                cleanup.push(() => device.destroy())

                const surface = configureSurface(canvas, device, preferredFormat)
                cleanup.push(() => surface.dispose())

                const runtime = await cbRef.current.setup({
                    adapter,
                    device,
                    format: preferredFormat,
                    surface,
                    addCleanup: (fn) => {
                        cleanup.push(fn)
                    },
                })

                if (cancelled) {
                    runCleanup()
                    return
                }

                runtimeRef.current = runtime
                setReady(true)
            } catch (e) {
                if (cancelled) return
                setErr(e instanceof Error ? e.message : String(e))
                cbRef.current.onError?.(e)
            }
        })()

        return () => {
            cancelled = true
            runCleanup()
        }
    }, [options.label])

    return {
        ready,
        error,
        runtimeRef,
    }
}