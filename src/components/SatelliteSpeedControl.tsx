import { Pause, Play } from 'lucide-react';
import {
  SPEED_PRESETS,
  formatSpeedLabel,
  sliderToSpeed,
  speedToSlider,
} from '../lib/orbital';

interface SatelliteSpeedControlProps {
  satelliteSpeed: number;
  onSpeedChange: (speed: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  inputId?: string;
  showPlayButton?: boolean;
}

export function SatelliteSpeedControl({
  satelliteSpeed,
  onSpeedChange,
  isPlaying,
  onTogglePlay,
  inputId = 'speed-range',
  showPlayButton = false,
}: SatelliteSpeedControlProps) {
  const sliderPos = speedToSlider(satelliteSpeed);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 min-w-[180px]">
        {showPlayButton && (
          <button
            type="button"
            aria-pressed={isPlaying}
            onClick={onTogglePlay}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              isPlaying
                ? 'border-[var(--sat)] bg-[var(--sat)] text-[var(--well)]'
                : 'border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--sat)]'
            }`}
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {isPlaying ? 'Pause time' : 'Play time'}
          </button>
        )}
        <label
          htmlFor={inputId}
          className="whitespace-nowrap shrink-0 text-[11px] font-medium text-[var(--dim)]"
        >
          Satellite speed
        </label>
        <input
          id={inputId}
          type="range"
          min={0}
          max={100}
          step={1}
          value={sliderPos}
          onChange={(e) => onSpeedChange(sliderToSpeed(Number(e.target.value)))}
          aria-label="Satellite speed multiplier"
          className="og-range flex-1 min-w-[120px]"
        />
        <span
          data-testid="speed-value"
          className="font-mono-num text-[11px] font-semibold text-[var(--sat)] whitespace-nowrap shrink-0 min-w-[5em] text-right"
        >
          {formatSpeedLabel(satelliteSpeed)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Speed presets">
        {SPEED_PRESETS.map((preset) => {
          const active = Math.abs(satelliteSpeed - preset.value) < 0.0004;
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={active}
              onClick={() => onSpeedChange(preset.value)}
              className={`font-mono-num whitespace-nowrap shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--sat)] bg-[var(--sat)] text-[var(--well)]'
                  : 'border-[var(--line)]/45 bg-[var(--well)] text-[var(--dim)] hover:border-[var(--sat)] hover:text-[var(--ink)]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
