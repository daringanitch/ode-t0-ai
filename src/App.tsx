import { useCallback, useEffect, useRef, useState } from 'react';
import {
  POEM_SEGMENTS,
  POEM_TITLE,
  PerformancePayload,
  SegmentTiming,
  VoiceOption,
} from './data/poem';
import { CinemaAudioEngine } from './audio/ambientScore';
import { CinemaStage } from './components/CinemaStage';
import { ManuscriptView } from './components/ManuscriptView';
import { TransportBar } from './components/TransportBar';

type ViewMode = 'cinema' | 'manuscript';

function resolveActiveSegment(currentTime: number, timings: SegmentTiming[]): number {
  if (timings.length === 0) return 0;
  for (let i = timings.length - 1; i >= 0; i--) {
    if (currentTime >= timings[i].startSec - 0.12) {
      return timings[i].id;
    }
  }
  return 0;
}

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('cinema');
  const [voice, setVoice] = useState<VoiceOption>('Charon');
  const [performance, setPerformance] = useState<PerformancePayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [ambientEnabled, setAmbientEnabled] = useState(true);
  const [ambientVolume, setAmbientVolume] = useState(0.14);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const engineRef = useRef<CinemaAudioEngine | null>(null);
  const pendingSeekRef = useRef<number | null>(null);

  useEffect(() => {
    const engine = new CinemaAudioEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const activeSegmentIndex = performance
    ? resolveActiveSegment(currentTime, performance.segmentTimings)
    : 0;
  const activeSegment = POEM_SEGMENTS[activeSegmentIndex] ?? POEM_SEGMENTS[0];
  const isFinalLine = hasStarted && Boolean(activeSegment.isFinalLine);

  // Sync optional dark drone dynamics with active movement and final-line silence
  useEffect(() => {
    engineRef.current?.setPlaying(isPlaying, activeSegment.movement, isFinalLine || hasEnded);
  }, [isPlaying, activeSegment.movement, isFinalLine, hasEnded]);

  const loadAndPlay = useCallback(
    async (targetVoice: VoiceOption, options?: { forceRefresh?: boolean; seekToSegment?: number }) => {
      const audioEl = audioRef.current;
      if (!audioEl) return;

      setError(null);
      setHasEnded(false);

      // Unlock AudioContext and ambient audio nodes synchronously inside the user gesture
      const engine = engineRef.current;
      if (engine) {
        const node = engine.attachAudioElement(audioEl);
        setAnalyser(node);
      }

      // Reuse already-loaded performance if matching voice and not regenerating
      if (performance && performance.voice === targetVoice && !options?.forceRefresh) {
        if (typeof options?.seekToSegment === 'number') {
          const timing = performance.segmentTimings[options.seekToSegment];
          if (timing) {
            audioEl.currentTime = timing.startSec;
            setCurrentTime(timing.startSec);
          }
        }

        setHasStarted(true);
        try {
          await audioEl.play();
        } catch (playErr) {
          setError(
            playErr instanceof Error
              ? playErr.message
              : 'Audio playback was blocked by the browser.',
          );
        }
        return;
      }

      setIsLoading(true);
      audioEl.pause();
      setIsPlaying(false);

      try {
        const res = await fetch('/api/narration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voice: targetVoice,
            forceRefresh: Boolean(options?.forceRefresh),
          }),
        });

        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error || 'Failed to synthesize spoken-word performance.');
        }

        const nextPerf = payload as PerformancePayload;
        setPerformance(nextPerf);
        setDurationSec(nextPerf.durationSec);

        const targetStart =
          typeof options?.seekToSegment === 'number'
            ? nextPerf.segmentTimings[options.seekToSegment]?.startSec ?? 0
            : 0;
        pendingSeekRef.current = targetStart;

        audioEl.src = nextPerf.audioUrl;
        audioEl.load();

        const engine = engineRef.current;
        if (engine) {
          const node = engine.attachAudioElement(audioEl);
          setAnalyser(node);
        }

        setHasStarted(true);
        setCurrentTime(targetStart);
        await audioEl.play();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to generate spoken-word performance.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [performance],
  );

  const handleTogglePlay = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || isLoading) return;

    if (isPlaying) {
      audioEl.pause();
      return;
    }

    if (performance && performance.voice === voice) {
      if (hasEnded || (durationSec > 0 && currentTime >= durationSec - 0.15)) {
        audioEl.currentTime = 0;
        setCurrentTime(0);
        setHasEnded(false);
        engineRef.current?.resetAmbientPosition();
      }
      void loadAndPlay(voice);
    } else {
      void loadAndPlay(voice);
    }
  }, [currentTime, durationSec, hasEnded, isLoading, isPlaying, loadAndPlay, performance, voice]);

  const handleRestart = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !performance) return;
    audioEl.currentTime = 0;
    setCurrentTime(0);
    setHasEnded(false);
    setHasStarted(true);
    engineRef.current?.resetAmbientPosition();
    void audioEl.play();
  }, [performance]);

  const handleSeek = useCallback((timeSec: number) => {
    const audioEl = audioRef.current;
    if (!audioEl || !performance) return;
    audioEl.currentTime = timeSec;
    setCurrentTime(timeSec);
    setHasEnded(false);
  }, [performance]);

  const handleSeekToSegment = useCallback(
    (segmentIdx: number) => {
      if (performance && performance.voice === voice) {
        const audioEl = audioRef.current;
        const timing = performance.segmentTimings[segmentIdx];
        if (audioEl && timing) {
          audioEl.currentTime = timing.startSec;
          setCurrentTime(timing.startSec);
          setHasStarted(true);
          setHasEnded(false);
          if (!isPlaying) {
            void loadAndPlay(voice, { seekToSegment: segmentIdx });
          }
        }
      } else {
        void loadAndPlay(voice, { seekToSegment: segmentIdx });
      }
    },
    [isPlaying, loadAndPlay, performance, voice],
  );

  const handleChangeVoice = useCallback(
    (nextVoice: VoiceOption) => {
      if (nextVoice === voice) return;
      setVoice(nextVoice);
      if (hasStarted || performance) {
        void loadAndPlay(nextVoice);
      }
    },
    [hasStarted, loadAndPlay, performance, voice],
  );

  const handleToggleAmbient = useCallback(() => {
    setAmbientEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setAmbientEnabled(next);
      return next;
    });
  }, []);

  const handleChangeAmbientVolume = useCallback((volume: number) => {
    setAmbientVolume(volume);
    engineRef.current?.setAmbientVolume(volume);
  }, []);

  const handleRegenerate = useCallback(() => {
    void loadAndPlay(voice, { forceRefresh: true });
  }, [loadAndPlay, voice]);

  const handleDownload = useCallback(() => {
    if (!performance) {
      void loadAndPlay(voice);
      return;
    }
    const link = document.createElement('a');
    link.href = `/api/narration/audio?voice=${encodeURIComponent(performance.voice)}&download=1`;
    link.download = `ode-to-the-artificial-mind-${performance.voice.toLowerCase()}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [loadAndPlay, performance, voice]);

  // Keyboard spacebar play/pause when not focused inside a button or input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  return (
    <div className="min-h-screen flex flex-col bg-[#070708] text-[#EDEBE6]">
      {/* Hidden Audio Element */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        preload="auto"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDurationSec(el.duration);
          }
          if (pendingSeekRef.current !== null) {
            el.currentTime = pendingSeekRef.current;
            pendingSeekRef.current = null;
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onPlay={() => {
          setIsPlaying(true);
          setHasEnded(false);
        }}
        onPause={() => {
          setIsPlaying(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setHasEnded(true);
        }}
      />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#070708]/88 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setViewMode('cinema')}
            className="font-serif text-lg sm:text-xl tracking-wide text-[#F2EFE9] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {POEM_TITLE}
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary views"
            className="hidden sm:flex items-center gap-7 text-sm text-[#9C988F]"
          >
            <button
              type="button"
              onClick={() => setViewMode('cinema')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'cinema'
                  ? 'text-[#F2EFE9] underline decoration-[#C8A96E] underline-offset-8'
                  : 'hover:text-[#EDEBE6]'
              }`}
            >
              Stage
            </button>
            <button
              type="button"
              onClick={() => setViewMode('manuscript')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'manuscript'
                  ? 'text-[#F2EFE9] underline decoration-[#C8A96E] underline-offset-8'
                  : 'hover:text-[#EDEBE6]'
              }`}
            >
              Manuscript
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isLoading}
              className="py-1 hover:text-[#EDEBE6] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {performance ? 'Download Audio' : 'Generate Audio'}
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={isLoading}
              className="px-4 py-2 text-xs font-medium tracking-wide bg-[#EDEBE6] text-[#070708] hover:bg-white disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoading ? 'Preparing…' : isPlaying ? 'Pause' : hasStarted ? 'Resume' : 'Listen'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {viewMode === 'cinema' ? (
          <CinemaStage
            hasStarted={hasStarted}
            isLoading={isLoading}
            isPlaying={isPlaying}
            hasEnded={hasEnded}
            error={error}
            activeSegmentIndex={activeSegmentIndex}
            durationSec={durationSec || performance?.durationSec || null}
            onStartOrToggle={handleTogglePlay}
            onReplay={handleRestart}
            onSeekToSegment={handleSeekToSegment}
            onOpenManuscript={() => setViewMode('manuscript')}
          />
        ) : (
          <ManuscriptView
            hasStarted={hasStarted}
            isPlaying={isPlaying}
            activeSegmentIndex={activeSegmentIndex}
            onSeekToSegment={handleSeekToSegment}
          />
        )}
      </main>

      {/* Cinema Transport Bar */}
      <TransportBar
        isPlaying={isPlaying}
        isLoading={isLoading}
        hasAudio={Boolean(performance)}
        currentTime={currentTime}
        durationSec={durationSec}
        voice={voice}
        ambientEnabled={ambientEnabled}
        ambientVolume={ambientVolume}
        isFinalLine={isFinalLine}
        analyser={analyser}
        onTogglePlay={handleTogglePlay}
        onRestart={handleRestart}
        onSeek={handleSeek}
        onChangeVoice={handleChangeVoice}
        onToggleAmbient={handleToggleAmbient}
        onChangeAmbientVolume={handleChangeAmbientVolume}
        onRegenerate={handleRegenerate}
      />
    </div>
  );
}
