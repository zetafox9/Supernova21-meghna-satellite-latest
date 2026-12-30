import {
  ChevronDown,
  ChevronUp,
  Flame,
  Globe,
  Minus,
  Orbit,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Satellite,
} from 'lucide-react';
import {
  CameraMode,
  CONJUNCTION_HOUR,
  buildTimelineMarks,
  formatTimelineStatus,
} from '../lib/orbital';
import { SatelliteSpeedControl } from './SatelliteSpeedControl';
import { AnimatedPanel } from './AnimatedPanel';

interface ViewportControlsProps {
  mode: CameraMode;
  onModeChange: (mode: CameraMode) => void;
  burnPreview: boolean;
  onToggleBurn: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  satelliteSpeed: number;
  onSpeedChange: (speed: number) => void;
  timeHours: number;
  onTimeChange: (hours: number) => void;
  radarHour: number;
  deadlineHour: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function ViewportControls({
  mode,
  onModeChange,
  burnPreview,
  onToggleBurn,
  isPlaying,
  onTogglePlay,
  satelliteSpeed,
  onSpeedChange,
  timeHours,
  onTimeChange,
  radarHour,
  deadlineHour,
  onZoomIn,
  onZoomOut,
  onResetView,
  collapsed,
  onToggleCollapse,
}: ViewportControlsProps) {
  const marks = buildTimelineMarks(radarHour, deadlineHour);
  const statusText = formatTimelineStatus(timeHours, radarHour, deadlineHour);

  return (
    <div data-ui-panel className="w-full max-w-[740px] lg:max-w-[calc(100%-190px)] lg:mx-0 mx-auto">
      <div className="flex justify-start mb-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)]/50 bg-[var(--panel-solid)] px-3 py-1 text-[11px] font-medium text-[var(--dim)] transition-colors hover:border-[var(--sun)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
        >
          {collapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          {collapsed ? 'Show controls' : 'Hide controls'}
        </button>
      </div>

      <AnimatedPanel
        open={!collapsed}
        enterClass="og-drawer-up-enter"
        exitClass="og-drawer-up-exit"
        durationMs={230}
      >
        <div className="rounded-xl border border-[var(--line)]/45 bg-[var(--panel-solid)] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[var(--line-soft)]">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Camera perspective">
              <button
                type="button"
                aria-pressed={mode === 'orbit'}
                onClick={() => onModeChange('orbit')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'orbit'
                    ? 'border-[var(--sun)] bg-[var(--sun)] text-[var(--well)]'
                    : 'border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--sun)]'
                }`}
              >
                <Globe className="h-3 w-3" />
                3D Orbit
              </button>
              <button
                type="button"
                aria-pressed={mode === 'satellite'}
                onClick={() => onModeChange('satellite')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'satellite'
                    ? 'border-[var(--sun)] bg-[var(--sun)] text-[var(--well)]'
                    : 'border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--sun)]'
                }`}
              >
                <Satellite className="h-3 w-3" />
                Satellite View
              </button>
              <button
                type="button"
                aria-pressed={mode === 'topdown'}
                onClick={() => onModeChange('topdown')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'topdown'
                    ? 'border-[var(--sun)] bg-[var(--sun)] text-[var(--well)]'
                    : 'border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--sun)]'
                }`}
              >
                <Orbit className="h-3 w-3" />
                2D Top-Down
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={burnPreview}
                onClick={onToggleBurn}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  burnPreview
                    ? 'border-[var(--deb)] bg-[var(--deb)] text-[var(--well)]'
                    : 'border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--deb)]'
                }`}
              >
                <Flame className="h-3 w-3" />
                Preview burn
              </button>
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

              <div className="flex items-center gap-1 pl-0.5">
                <button
                  type="button"
                  onClick={onZoomOut}
                  aria-label="Zoom out"
                  title="Zoom out"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] transition-colors hover:border-[var(--sun)] cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={onZoomIn}
                  aria-label="Zoom in"
                  title="Zoom in"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] transition-colors hover:border-[var(--sun)] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={onResetView}
                  aria-label="Reset camera view"
                  title="Reset camera view"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] transition-colors hover:border-[var(--sun)] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <label htmlFor="timeline-range" className="text-[11px] font-medium text-[var(--dim)]">
                Conjunction timeline (0 to {CONJUNCTION_HOUR} hours)
              </label>
              <span className="text-[11px] text-[var(--dim)]">
                {mode === 'satellite'
                  ? 'Drag anywhere to freely rotate 360° around Meghna-Sat 1 · Scroll to zoom'
                  : 'Drag to orbit globe · Arrow keys nudge view'}
              </span>
            </div>

            <input
              id="timeline-range"
              type="range"
              min={0}
              max={CONJUNCTION_HOUR}
              step={0.02}
              value={timeHours}
              onChange={(e) => onTimeChange(parseFloat(e.target.value))}
              aria-label="Hours from alert"
              className="og-range"
            />

            <div className="relative h-9 sm:h-5 text-[9.5px] sm:text-[10.5px] text-[var(--dim)] select-none">
              {marks.map((mark, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === marks.length - 1;
                const transform = isFirst
                  ? 'none'
                  : isLast
                    ? 'translateX(-100%)'
                    : 'translateX(-50%)';
                const rowTop = idx % 2 === 1 ? 'top-4 sm:top-0' : 'top-0';
                const shortLabel =
                  mark.label === 'Upload deadline'
                    ? 'Deadline'
                    : mark.label === 'Flood mapping'
                      ? 'Flood map'
                      : mark.label === 'Closest approach'
                        ? 'Closest'
                        : mark.label;
                return (
                  <span
                    key={`${mark.label}-${idx}`}
                    style={{ left: `${mark.pct}%`, transform }}
                    className={`absolute whitespace-nowrap font-mono-num leading-snug ${rowTop}`}
                  >
                    {mark.hour.toFixed(0)} h <span className="sm:hidden">{shortLabel}</span>
                    <span className="hidden sm:inline">{mark.label}</span>
                  </span>
                );
              })}
            </div>

            <p data-testid="timeline-status" className="pt-0.5 text-xs leading-relaxed text-[var(--ink)] font-mono-num">
              {statusText}
            </p>
          </div>

          <div className="pt-2.5 border-t border-[var(--line-soft)]">
            <SatelliteSpeedControl
              satelliteSpeed={satelliteSpeed}
              onSpeedChange={onSpeedChange}
              isPlaying={isPlaying}
              onTogglePlay={onTogglePlay}
              inputId="speed-range"
              showPlayButton={false}
            />
          </div>
        </div>
      </AnimatedPanel>
    </div>
  );
}

