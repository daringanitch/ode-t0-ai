import { Pause, Play, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { VoiceOption } from '../data/poem';
import { VoiceFilament } from './VoiceFilament';

interface TransportBarProps {
  isPlaying: boolean;
  isLoading: boolean;
  hasAudio: boolean;
  currentTime: number;
  durationSec: number;
  voice: VoiceOption;
  ambientEnabled: boolean;
  ambientVolume: number;
  isFinalLine: boolean;
  analyser: AnalyserNode | null;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSec: number) => void;
  onChangeVoice: (voice: VoiceOption) => void;
  onToggleAmbient: () => void;
  onChangeAmbientVolume: (volume: number) => void;
  onRegenerate: () => void;
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function TransportBar({
  isPlaying,
  isLoading,
  hasAudio,
  currentTime,
  durationSec,
  voice,
  ambientEnabled,
  ambientVolume,
  isFinalLine,
  analyser,
  onTogglePlay,
  onRestart,
  onSeek,
  onChangeVoice,
  onToggleAmbient,
  onChangeAmbientVolume,
  onRegenerate,
}: TransportBarProps) {
  const progressPct =
    durationSec > 0 ? Math.min(100, Math.max(0, (currentTime / durationSec) * 100)) : 0;

  return (
    <footer className="sticky bottom-0 z-30 bg-[#0A0A0C]/95 backdrop-blur-md border-t border-white/10">
      {/* Hairline Seek Track */}
      <div className="relative h-2 -mt-[1px] group">
        <div className="absolute inset-x-0 top-[1px] h-[2px] bg-white/10">
          <div
            className="h-full bg-[#C8A96E] transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={durationSec || 100}
          step={0.1}
          value={Math.min(currentTime, durationSec || 100)}
          disabled={!hasAudio || isLoading}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Seek audio position"
          className="cinema-scrubber absolute inset-x-0 -top-2 h-5 w-full disabled:cursor-default"
        />
      </div>

      {/* Controls Row */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
        {/* Left: Playback Controls + Timecode */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={isLoading}
            aria-label={isPlaying ? 'Pause narration' : 'Play narration'}
            className="w-10 h-10 flex items-center justify-center bg-[#EDEBE6] text-[#070708] hover:bg-white disabled:opacity-45 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8A96E]"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            disabled={!hasAudio || isLoading}
            aria-label="Restart from beginning"
            title="Restart"
            className="w-9 h-9 flex items-center justify-center text-[#9C988F] hover:text-[#EDEBE6] disabled:opacity-30 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="font-mono text-xs tabular-nums text-[#9C988F] whitespace-nowrap shrink-0 pl-1">
            <span className="text-[#EDEBE6]">{formatTimecode(currentTime)}</span>
            <span className="mx-1.5 text-[#5E5B55]">/</span>
            <span>{durationSec > 0 ? formatTimecode(durationSec) : '00:00'}</span>
          </div>
        </div>

        {/* Center: Minimal Live Voice Filament */}
        <div className="hidden md:flex flex-1 items-center justify-center px-4 min-w-0">
          <VoiceFilament
            analyser={analyser}
            isPlaying={isPlaying}
            isFinalLine={isFinalLine}
          />
        </div>

        {/* Right: Voice Timbre, Light Ambient Music & New Take */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div
            role="group"
            aria-label="Narrator voice"
            className="hidden sm:flex items-center border border-white/10 p-0.5 bg-[#070708]"
          >
            {(['Charon', 'Fenrir'] as VoiceOption[]).map((option) => (
              <button
                key={option}
                type="button"
                disabled={isLoading}
                onClick={() => onChangeVoice(option)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voice === option
                    ? 'bg-[#1D1C19] text-[#EDEBE6]'
                    : 'text-[#87837B] hover:text-[#CFCBC2]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleAmbient}
              aria-pressed={ambientEnabled}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                ambientEnabled
                  ? 'border-[#C8A96E]/50 text-[#C8A96E]'
                  : 'border-white/10 text-[#9C988F] hover:text-[#EDEBE6]'
              }`}
            >
              {ambientEnabled ? (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Ambient</span>
            </button>

            {ambientEnabled && (
              <div className="hidden lg:flex items-center w-16 relative h-5">
                <div className="w-full h-[2px] bg-white/15 pointer-events-none">
                  <div
                    className="h-full bg-[#C8A96E]"
                    style={{ width: `${Math.min(100, (ambientVolume / 0.35) * 100)}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={0.35}
                  step={0.01}
                  value={ambientVolume}
                  onChange={(e) => onChangeAmbientVolume(Number(e.target.value))}
                  aria-label="Ambient background volume"
                  className="cinema-scrubber absolute inset-0 w-full h-full"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onRegenerate}
            disabled={isLoading}
            title="Record a fresh take"
            aria-label="Record a fresh take"
            className="w-9 h-9 flex items-center justify-center text-[#9C988F] hover:text-[#EDEBE6] disabled:opacity-35 transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </footer>
  );
}
