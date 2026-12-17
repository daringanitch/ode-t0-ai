import { useEffect, useRef } from 'react';

interface VoiceFilamentProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  isFinalLine: boolean;
}

/**
 * Renders a restrained single-filament acoustic horizon driven by live speech
 * waveform samples from the Web Audio AnalyserNode. Settles flat in silence.
 */
export function VoiceFilament({ analyser, isPlaying, isFinalLine }: VoiceFilamentProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const bufferLength = analyser ? analyser.fftSize : 256;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const targetWidth = Math.max(1, Math.floor(rect.width * dpr));
      const targetHeight = Math.max(1, Math.floor(rect.height * dpr));

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      ctx.clearRect(0, 0, targetWidth, targetHeight);

      const midY = targetHeight / 2;
      const strokeColor = isFinalLine
        ? 'rgba(237, 235, 230, 0.45)'
        : isPlaying
          ? 'rgba(200, 169, 110, 0.72)'
          : 'rgba(237, 235, 230, 0.16)';

      ctx.lineWidth = 1.25 * dpr;
      ctx.strokeStyle = strokeColor;
      ctx.beginPath();

      if (analyser && isPlaying && !prefersReducedMotion) {
        analyser.getByteTimeDomainData(dataArray);
        const sliceWidth = targetWidth / (bufferLength - 1);
        for (let i = 0; i < bufferLength; i++) {
          const normalized = (dataArray[i] - 128) / 128;
          // Taper smoothly at the left and right edges into a clean hairline
          const edgeEnvelope = Math.sin((Math.PI * i) / (bufferLength - 1));
          const amplitude = normalized * edgeEnvelope * (targetHeight * 0.44);
          const x = i * sliceWidth;
          const y = midY + amplitude;
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
      } else {
        ctx.moveTo(0, midY);
        ctx.lineTo(targetWidth, midY);
      }

      ctx.stroke();

      if (isPlaying && !prefersReducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [analyser, isPlaying, isFinalLine]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-7 w-full max-w-[260px] block"
    />
  );
}
