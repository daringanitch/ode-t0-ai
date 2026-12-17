import { useState } from 'react';
import { POEM_SEGMENTS, POEM_TITLE } from '../data/poem';
import { VISUAL_PLATES } from '../data/plates';

interface ManuscriptViewProps {
  hasStarted: boolean;
  isPlaying: boolean;
  activeSegmentIndex: number;
  onSeekToSegment: (index: number) => void;
}

export function ManuscriptView({
  hasStarted,
  isPlaying,
  activeSegmentIndex,
  onSeekToSegment,
}: ManuscriptViewProps) {
  const [plateFailed, setPlateFailed] = useState(false);
  const currentSegment = POEM_SEGMENTS[activeSegmentIndex] ?? POEM_SEGMENTS[0];
  const plate = VISUAL_PLATES[hasStarted ? currentSegment.movement : 'unease'];

  return (
    <section
      aria-label="Full verbatim manuscript"
      className="flex-1 w-full max-w-[1200px] mx-auto px-6 sm:px-10 pt-10 pb-24"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
        {/* Left Column (Sticky Archival Plate & Stanza Index) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-8">
          <div className="space-y-3">
            <h1
              className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-[#F2EFE9] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {POEM_TITLE}
            </h1>
            <p className="text-xs text-[#8E8B84] tracking-wide">
              Verbatim Text · Select any stanza to listen
            </p>
          </div>

          <div
            className="relative aspect-[16/10] w-full overflow-hidden border border-white/10"
            style={{ backgroundImage: plate.fallbackGradient }}
          >
            {!plateFailed && (
              <img
                src={plate.src}
                alt={plate.alt}
                referrerPolicy="no-referrer"
                onError={() => setPlateFailed(true)}
                className={`w-full h-full transition-opacity duration-700 ${plate.imageClass}`}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070708]/60 via-transparent to-transparent" />
          </div>

          <div className="hidden lg:block border-t border-white/10 pt-5">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {POEM_SEGMENTS.slice(0, 8).map((seg) => {
                const isCurrent =
                  hasStarted &&
                  (activeSegmentIndex === seg.id ||
                    (seg.id === 7 && activeSegmentIndex === 8));
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => onSeekToSegment(seg.id)}
                    className={`font-serif text-sm tracking-[0.14em] py-1 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'text-[#C8A96E]'
                        : 'text-[#77746D] hover:text-[#EDEBE6]'
                    }`}
                  >
                    {seg.stanzaRoman}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Column (Full Archival Verbatim Broadsheet) */}
        <article className="lg:col-span-8 max-w-2xl space-y-10 sm:space-y-12 lg:pt-2">
          {POEM_SEGMENTS.map((segment) => {
            const isActive = hasStarted && activeSegmentIndex === segment.id;
            const isDimmed = hasStarted && isPlaying && !isActive;

            if (segment.isFinalLine) {
              return (
                <div
                  key={segment.id}
                  className="pt-4 border-t border-white/10"
                >
                  <button
                    type="button"
                    onClick={() => onSeekToSegment(segment.id)}
                    className={`text-left w-full py-2 transition-opacity duration-500 cursor-pointer focus-visible:outline-1 focus-visible:outline-[#C8A96E] ${
                      isDimmed ? 'opacity-40 hover:opacity-85' : 'opacity-100'
                    }`}
                  >
                    <p
                      className={`font-serif italic text-xl sm:text-[1.65rem] leading-[1.65] tracking-[0.015em] transition-colors duration-500 ${
                        isActive ? 'text-[#F7F4EE]' : 'text-[#DCD8CF]'
                      }`}
                    >
                      {segment.lines[0]}
                    </p>
                  </button>
                </div>
              );
            }

            return (
              <div
                key={segment.id}
                className="grid grid-cols-[2.25rem_1fr] gap-4 items-baseline"
              >
                <span
                  className={`font-serif text-xs tracking-[0.2em] transition-colors duration-500 ${
                    isActive ? 'text-[#C8A96E]' : 'text-[#5C5953]'
                  }`}
                >
                  {segment.stanzaRoman}
                </span>

                <button
                  type="button"
                  onClick={() => onSeekToSegment(segment.id)}
                  className={`text-left space-y-1.5 transition-opacity duration-500 cursor-pointer focus-visible:outline-1 focus-visible:outline-[#C8A96E] ${
                    isDimmed ? 'opacity-40 hover:opacity-85' : 'opacity-100'
                  }`}
                >
                  {segment.lines.map((line, idx) => (
                    <p
                      key={idx}
                      className={`font-serif text-xl sm:text-[1.55rem] leading-[1.65] tracking-[0.012em] transition-colors duration-500 ${
                        isActive ? 'text-[#F7F4EE]' : 'text-[#D6D2C9]'
                      }`}
                    >
                      {line}
                    </p>
                  ))}
                </button>
              </div>
            );
          })}
        </article>
      </div>
    </section>
  );
}
