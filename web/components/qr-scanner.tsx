"use client";

import jsQR from "jsqr";
import { CameraOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Live camera QR scanner (getUserMedia + jsQR). Calls onResult once with the decoded string. */
export function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let cancelled = false;

    const tick = () => {
      const v = video.current;
      const c = canvas.current;
      if (!v || !c || cancelled) return;
      if (v.readyState === v.HAVE_ENOUGH_DATA) {
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const img = ctx.getImageData(0, 0, c.width, c.height);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (code?.data && !done.current) {
            done.current = true;
            onResult(code.data);
            return;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Camera isn't available in this browser. Pick a sample QR instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        raf = requestAnimationFrame(tick);
      } catch {
        setError("We couldn't open the camera. Allow camera access, or pick a sample QR below.");
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  if (error)
    return (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-[20px] bg-surface-2 p-6 text-center text-ink-2">
        <CameraOff className="size-8 text-muted" />
        <p className="text-small">{error}</p>
      </div>
    );

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-[20px] bg-jade-950">
      <video ref={video} className="size-full object-cover" muted playsInline aria-label="Camera preview" />
      <canvas ref={canvas} className="hidden" />
      <div className="pointer-events-none absolute inset-[18%] rounded-[20px] border-4 border-lime-300/90 shadow-[0_0_0_9999px_rgba(3,33,26,0.45)]" />
      <p className="absolute inset-x-0 bottom-3 text-center text-small font-semibold text-white">Point at a VietQR or QR Ph code</p>
    </div>
  );
}
