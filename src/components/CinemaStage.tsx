import { useState } from 'react';
import { AlertCircle, Play, RotateCcw } from 'lucide-react';
import { POEM_SEGMENTS, POEM_TITLE, TOTAL_POEM_WORDS } from '../data/poem';
import { VISUAL_PLATES } from '../data/plates';

interface CinemaStageProps {
  hasStarted: boolean;
  isLoading: boolean;
  isPlaying: boolean;
  hasEnded: boolean;
  error: string | null;
  activeSegmentIndex: number;
  durationSec: number | null;
  onStartOrToggle: () => void;
  onReplay: () => void;
  onSeekToSegment: (index: number) => void;
  onOpenManuscript: () => void;
}

function formatDurationText(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function CinemaStage({
  hasStarted,
  isLoading,
  isPlaying,
  hasEnded,
  error,
  activeSegmentIndex,
  durationSec,
  onStartOrToggle,
  onReplay,
  onSeekToSegment,
  onOpenManuscript,
}: CinemaStageProps) {
  const [failedPlates, setFailedPlates] = useState<Record<string, boolean>>({});
  const currentSegment = POEM_SEGMENTS[activeSegmentIndex] ?? POEM_SEGMENTS[0];
  const activeMovement = hasStarted ? currentSegment.movement : 'wonder';
  const isFinalLine = hasStarted && Boolean(currentSegment.isFinalLine);

  const platesList = [VISUAL_PLATES.wonder, VISUAL_PLATES.unease, VISUAL_PLATES.dread];

  return (
    <section
      aria-label="Spoken-word performance stage"
      className="relative flex-1 flex flex-col justify-center overflow-hidden min-h-[calc(100vh-148px)]"
    >
      {/* Crossfading dark chiaroscuro backdrop plates */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        {platesList.map((plate) => {
          const isActive = plate.id === activeMovement;
          const plateOpacity = !isActive
            ? 'opacity-0'
            : isFinalLine || hasEnded
              ? 'opacity-15'
              : hasStarted
                ? 'opacity-38'
                : 'opacity-45';

          return (
            <div
              key={plate.id}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${plateOpacity}`}
              style={{ backgroundImage: plate.fallbackGradient }}
            >
              {!failedPlates[plate.id] && (
                <img
                  src={plate.src}
                  alt={plate.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedPlates((prev) => ({ ...prev, [plate.id]: true }))
                  }
                  className={`w-full h-full ${plate.imageClass}`}
                />
              )}
            </div>
          );
        })}

        {/* Calibrated contrast scrim for guaranteed WCAG AAA typography legibility */}
        <div
          className={`absolute inset-0 transition-opacity duration-1000 ${
            isFinalLine || hasEnded ? 'opacity-95' : 'opacity-85'
          }`}
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(7,7,8,0.42) 0%, rgba(7,7,8,0.82) 62%, #070708 100%)',
          }}
        />
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#070708] to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#070708] via-[#070708]/80 to-transparent" />
      </div>

      {/* Main focal center */}
      <div className="relative z-10 w-full max-w-[1120px] mx-auto px-6 sm:px-10 py-14 flex flex-col items-center text-center">
        {error ? (
          <div
            role="alert"
            className="max-w-md w-full border border-white/10 bg-[#0F0F11]/90 px-6 py-6 text-left"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#D97757] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-2">
                <p className="text-sm font-medium text-[#F2EFE9]">
                  Unable to load narration
                </p>
                <p className="text-sm text-[#A5A199] leading-relaxed">{error}</p>
              </div>
            </div>
            <div className="mt-5 flex items-center gap-4">
              <button
                type="button"
                onClick={onStartOrToggle}
                className="px-4 py-2 text-xs font-medium bg-[#EDEBE6] text-[#070708] hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={onOpenManuscript}
                className="text-xs text-[#A5A199] hover:text-[#EDEBE6] transition-colors underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Read Manuscript
              </button>
            </div>
          </div>
        ) : isLoading ? (
          <div className="max-w-lg w-full flex flex-col items-center">
            <h1
              className="font-serif text-3xl sm:text-5xl font-normal tracking-wide text-[#EDEBE6]"
              style={{ textWrap: 'balance' }}
            >
              {POEM_TITLE}
            </h1>
            <div className="mt-10 w-48 h-[1px] bg-white/15 overflow-hidden relative">
              <div className="absolute inset-y-0 left-0 w-1/3 bg-[#C8A96E] animate-subtle-sweep" />
            </div>
            <p className="mt-4 text-xs tracking-wide text-[#9C988F]">
              Preparing spoken performance…
            </p>
          </div>
        ) : !hasStarted ? (
          <div className="max-w-3xl flex flex-col items-center">
            <h1
              className="font-serif text-[clamp(2.5rem,5.2vw,4.5rem)] font-normal leading-[1.08] tracking-[0.015em] text-[#F2EFE9]"
              style={{ textWrap: 'balance' }}
            >
              {POEM_TITLE}
            </h1>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs text-[#9C988F] tracking-wide">
              <span>Spoken Word</span>
              <span aria-hidden="true">·</span>
              <span>{TOTAL_POEM_WORDS} Words</span>
              <span aria-hidden="true">·</span>
              <span>
                {durationSec ? formatDurationText(durationSec) : 'Under 2 min'}
              </span>
            </div>

            <div className="mt-11 flex flex-col sm:flex-row items-center gap-5">
              <button
                type="button"
                onClick={onStartOrToggle}
                className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#EDEBE6] text-[#070708] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C8A96E] transition-colors text-sm font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Play Performance</span>
              </button>

              <button
                type="button"
                onClick={onOpenManuscript}
                className="px-4 py-2.5 text-sm text-[#B3AFA7] hover:text-[#F2EFE9] transition-colors underline decoration-white/25 hover:decoration-white/70 underline-offset-8 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Full Manuscript
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-3xl flex flex-col items-center">
            {/* Subtle Roman stanza indicator — fades away on the isolated final line */}
            <div
              className={`h-6 mb-7 flex items-center justify-center transition-opacity duration-700 ${
                isFinalLine ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <span className="font-serif text-sm tracking-[0.28em] text-[#C8A96E]/80">
                {currentSegment.stanzaRoman}
              </span>
            </div>

            {/* Active Verbatim Stanza */}
            <div
              key={currentSegment.id}
              className="min-h-[190px] sm:min-h-[220px] flex flex-col justify-center items-center"
            >
              {isFinalLine ? (
                <p
                  className="font-serif italic text-[clamp(1.75rem,3.4vw,2.75rem)] leading-[1.45] tracking-[0.015em] text-[#F5F2EB] transition-opacity duration-1000"
                  style={{ textWrap: 'balance' }}
                >
                  {currentSegment.lines[0]}
                </p>
              ) : (
                <div className="space-y-2.5 sm:space-y-3">
                  {currentSegment.lines.map((line, lineIdx) => (
                    <p
                      key={lineIdx}
                      className="font-serif text-[clamp(1.5rem,3vw,2.35rem)] leading-[1.45] tracking-[0.012em] text-[#F2EFE9]"
                    >
                      {line}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* Quiet Roman Stanza Navigation Rail */}
            <nav
              aria-label="Stanzas"
              className={`mt-14 flex items-center justify-center flex-wrap gap-x-5 gap-y-2 transition-opacity duration-700 ${
                hasEnded ? 'opacity-40 hover:opacity-100' : 'opacity-80'
              }`}
            >
              {POEM_SEGMENTS.slice(0, 8).map((seg) => {
                const isCurrent =
                  activeSegmentIndex === seg.id ||
                  (seg.id === 7 && activeSegmentIndex === 8);
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => onSeekToSegment(seg.id)}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`min-w-[28px] min-h-[36px] font-serif text-sm tracking-[0.14em] transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-[#C8A96E] ${
                      isCurrent
                        ? 'text-[#C8A96E]'
                        : 'text-[#6A6760] hover:text-[#CFCBC2]'
                    }`}
                  >
                    {seg.stanzaRoman}
                  </button>
                );
              })}
            </nav>

            {/* Restrained Replay Action only after the performance finishes in silence */}
            {hasEnded && !isPlaying && (
              <div className="mt-8">
                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex items-center gap-2 px-5 py-2.5 border border-white/15 text-xs font-medium tracking-wide text-[#D8D4CC] hover:text-white hover:border-white/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Listen Again</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
