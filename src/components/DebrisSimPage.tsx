import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Eye,
  Gauge,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  DEBRIS_SIM_ITEMS,
  SAT_COLLAPSE_SEC,
  SIM_TOTAL_DURATION_SEC,
  computeDebrisSpeedTelemetry,
  evaluateDebrisSnapshot,
} from '../lib/debrisSimulation';
import type { ProjectedDebrisItem } from '../three/OrbitScene';
import { ScrollUpButton } from './ScrollUpButton';
import { AnimatedPanel } from './AnimatedPanel';

const SPEED_OPTIONS = [0.5, 1, 2, 3] as const;

export type SpeedOverlayUpdater = (items: ProjectedDebrisItem[]) => void;

interface DebrisSimPageProps {
  simSec: number;
  simSpeed: number;
  isPlaying: boolean;
  visionaryMode: boolean;
  speedCheckMode: boolean;
  onToggleVisionary: () => void;
  onToggleSpeedCheck: () => void;
  onRegisterSpeedUpdater: (updater: SpeedOverlayUpdater | undefined) => void;
  onTogglePlay: () => void;
  onSpeedChange: (speed: number) => void;
  onScrub: (sec: number) => void;
  onScrubStart: () => void;
  onScrubEnd: () => void;
  onReplay: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}

export function DebrisSimPage({
  simSec,
  simSpeed,
  isPlaying,
  visionaryMode,
  speedCheckMode,
  onToggleVisionary,
  onToggleSpeedCheck,
  onRegisterSpeedUpdater,
  onTogglePlay,
  onSpeedChange,
  onScrub,
  onScrubStart,
  onScrubEnd,
  onReplay,
  onZoomIn,
  onZoomOut,
  onResetView,
}: DebrisSimPageProps) {
  const [showScrollUp, setShowScrollUp] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const speedValRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const speedKmhRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const impactNoteRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastTextUpdateSec = useRef<Record<string, number>>({});

  // Register high-frequency zero-React-setState DOM updater for 3D-projected debris labels
  useEffect(() => {
    const updater: SpeedOverlayUpdater = (items) => {
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        const el = labelRefs.current[entry.id];
        if (!el) continue;

        if (!entry.visible) {
          el.style.opacity = '0';
          continue;
        }

        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 720;
        const safeHalfW = entry.id === 'DEB-02' ? 128 : 88;
        const safeX = Math.max(safeHalfW, Math.min(vw - safeHalfW, entry.x));
        const nearTopControls = Math.abs(safeX - vw * 0.5) < 310;
        const minTopY = nearTopControls ? 228 : 132;
        const safeY = Math.max(minTopY, Math.min(vh - 134, entry.y - 18));

        el.style.opacity = '1';
        el.style.transform = `translate3d(${safeX.toFixed(1)}px, ${safeY.toFixed(1)}px, 0) translate(-50%, -100%)`;

        // Update readout strings at ~20 Hz for crisp legibility & minimal layout churn
        const lastSec = lastTextUpdateSec.current[entry.id] ?? -1;
        if (Math.abs(entry.simSec - lastSec) >= 0.04 || lastSec < 0) {
          lastTextUpdateSec.current[entry.id] = entry.simSec;
          const item = DEBRIS_SIM_ITEMS[i];
          const tel = computeDebrisSpeedTelemetry(item, entry.simSec);

          const spdEl = speedValRefs.current[entry.id];
          if (spdEl) spdEl.textContent = `${tel.currentSpeedKms.toFixed(2)} km/s`;

          const kmhEl = speedKmhRefs.current[entry.id];
          if (kmhEl) kmhEl.textContent = `${tel.currentSpeedKmh.toLocaleString('en-US')} km/h`;

          if (item.hitsSatellite) {
            const noteEl = impactNoteRefs.current[entry.id];
            if (noteEl) {
              if (tel.impactOccurred && tel.postImpactSpeedKms !== null) {
                noteEl.textContent = `Pre ${tel.preImpactSpeedKms.toFixed(2)} → Δv −${tel.deltaVLossKms.toFixed(2)} → Post ${tel.postImpactSpeedKms.toFixed(2)} km/s`;
                noteEl.style.color = '#ff85a1';
              } else {
                noteEl.textContent = `Pre-impact ${tel.preImpactSpeedKms.toFixed(2)} km/s · Impact @ ${SAT_COLLAPSE_SEC.toFixed(1)}s`;
                noteEl.style.color = '#ffd275';
              }
            }
          }
        }
      }
    };

    onRegisterSpeedUpdater(updater);
    return () => {
      onRegisterSpeedUpdater(undefined);
    };
  }, [onRegisterSpeedUpdater]);

  // Hide floating speed overlay tags when user scrolls down into breakdown section
  useEffect(() => {
    const sync = () => {
      setScrolledPastHero(window.scrollY > window.innerHeight * 0.42);
    };
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => window.removeEventListener('scroll', sync);
  }, []);

  const satHit = simSec >= SAT_COLLAPSE_SEC;
  const passByCount = DEBRIS_SIM_ITEMS.filter((item) => {
    if (item.hitsSatellite) return false;
    return evaluateDebrisSnapshot(item, simSec).passedClosest;
  }).length;
  const isComplete = simSec >= SIM_TOTAL_DURATION_SEC - 0.05;

  const progressPct = Math.max(
    0,
    Math.min(100, (simSec / SIM_TOTAL_DURATION_SEC) * 100)
  );
  const impactPct = (SAT_COLLAPSE_SEC / SIM_TOTAL_DURATION_SEC) * 100;

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      onScrub(ratio * SIM_TOTAL_DURATION_SEC);
    },
    [onScrub]
  );

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      seekFromClientX(e.clientX);
    };
    const onUp = () => {
      setIsDragging(false);
      onScrubEnd();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDragging, seekFromClientX, onScrubEnd]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
    onScrubStart();
    seekFromClientX(e.clientX);
  };

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onScrub(Math.min(SIM_TOTAL_DURATION_SEC, simSec + (e.shiftKey ? 1 : 0.25)));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onScrub(Math.max(0, simSec - (e.shiftKey ? 1 : 0.25)));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onScrub(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onScrub(SIM_TOTAL_DURATION_SEC);
    } else if (e.key === ' ') {
      e.preventDefault();
      onTogglePlay();
    }
  };

  const handleScrollDown = () => {
    setShowScrollUp(true);
    const el = document.getElementById('debris-sim-details');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="relative">
      {/* Real-time 3D-projected debris velocity tags (visible ONLY when Check Speed is ON) */}
      <AnimatedPanel
        open={speedCheckMode && !scrolledPastHero}
        enterClass="og-fade-enter"
        exitClass="og-fade-exit"
        durationMs={180}
        className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      >
        <div
          aria-hidden="true"
          data-testid="speed-overlay-layer"
          className="pointer-events-none h-full w-full"
        >
          {DEBRIS_SIM_ITEMS.map((item) => {
            const initialTel = computeDebrisSpeedTelemetry(item, simSec);
            return (
              <div
                key={item.id}
                ref={(el) => {
                  labelRefs.current[item.id] = el;
                }}
                data-testid={`speed-tag-${item.id}`}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute left-0 top-0 rounded-lg border px-2 py-1 shadow-[0_6px_18px_rgba(0,0,0,0.72)] transition-opacity duration-100 whitespace-nowrap ${
                  item.hitsSatellite
                    ? 'border-[#ff073a]/80 bg-[#1a0510]/90 text-[#ffe8ee]'
                    : 'border-[#7a00b8]/70 bg-[#08061c]/90 text-[#f1eaff]'
                }`}
              >
                <div className="flex items-center gap-1.5 leading-tight">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      item.hitsSatellite
                        ? 'bg-[#ff073a] shadow-[0_0_8px_#ff073a]'
                        : 'bg-[#39ff14] shadow-[0_0_6px_#39ff14]'
                    }`}
                  />
                  <span className="font-mono-num text-[10.5px] font-semibold tracking-tight">
                    {item.id}
                  </span>
                  <span
                    ref={(el) => {
                      speedValRefs.current[item.id] = el;
                    }}
                    className="font-mono-num text-[10.5px] font-bold text-[#ff85a1]"
                  >
                    {initialTel.currentSpeedKms.toFixed(2)} km/s
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[9.5px] leading-tight text-[#cfc0e0] font-mono-num">
                  <span
                    ref={(el) => {
                      speedKmhRefs.current[item.id] = el;
                    }}
                  >
                    {initialTel.currentSpeedKmh.toLocaleString('en-US')} km/h
                  </span>
                </div>
                {item.hitsSatellite && (
                  <div
                    ref={(el) => {
                      impactNoteRefs.current[item.id] = el;
                    }}
                    data-testid="speed-tag-deb02-delta"
                    className="mt-0.5 border-t border-white/10 pt-0.5 font-mono-num text-[9.5px] font-semibold leading-tight text-[#ffd275]"
                  >
                    {initialTel.impactOccurred && initialTel.postImpactSpeedKms !== null
                      ? `Pre ${initialTel.preImpactSpeedKms.toFixed(2)} → Δv −${initialTel.deltaVLossKms.toFixed(2)} → Post ${initialTel.postImpactSpeedKms.toFixed(2)} km/s`
                      : `Pre-impact ${initialTel.preImpactSpeedKms.toFixed(2)} km/s · Impact @ ${SAT_COLLAPSE_SEC.toFixed(1)}s`}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </AnimatedPanel>

      {/* Full-screen interactive 3D Debris Simulation viewport (just Earth, satellite, and debris) */}
      <section
        data-free-view-zone
        data-testid="debris-sim-view"
        className="relative flex h-[calc(100svh-76px)] min-h-[520px] w-full flex-col justify-between pt-4 pb-3"
      >
        {/* Centered floating control bar: Visionary View + Check Speed + Zoom/Reset */}
        <div className="pointer-events-auto relative z-30 flex w-full flex-col items-center gap-2.5 pt-1 sm:pt-3">
          <div className="og-pill-enter flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onToggleVisionary}
              aria-pressed={visionaryMode}
              data-ui-panel
              data-testid="visionary-view-btn"
              className={`floating-control-pill inline-flex h-11 items-center gap-2 rounded-2xl border px-4 sm:px-5 text-[13.5px] font-medium active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                visionaryMode
                  ? 'visionary-active text-[#ffe3ea]'
                  : 'text-[#efe8fa] hover:border-[#ff0055] hover:text-white'
              }`}
            >
              <Eye
                className={`h-4 w-4 transition-colors ${
                  visionaryMode ? 'text-[#ff073a]' : 'text-[#d2a8ff]'
                }`}
                aria-hidden="true"
              />
              <span>Visionary View</span>
            </button>

            <button
              type="button"
              onClick={onToggleSpeedCheck}
              aria-pressed={speedCheckMode}
              data-ui-panel
              data-testid="check-speed-btn"
              className={`floating-control-pill inline-flex h-11 items-center gap-2 rounded-2xl border px-4 sm:px-5 text-[13.5px] font-medium active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                speedCheckMode
                  ? 'speed-active text-white'
                  : 'text-[#efe8fa] hover:border-[#ff0055] hover:text-white'
              }`}
            >
              <Gauge
                className={`h-4 w-4 transition-colors ${
                  speedCheckMode ? 'text-[#ff5c93]' : 'text-[#d2a8ff]'
                }`}
                aria-hidden="true"
              />
              <span>Check Speed</span>
            </button>

            <div
              data-ui-panel
              className="floating-control-pill inline-flex h-11 items-center gap-1 rounded-2xl border border-[#7a00b8]/50 px-2"
            >
              <button
                type="button"
                onClick={onZoomOut}
                aria-label="Zoom out"
                data-testid="debris-zoom-out"
                className="inline-flex h-8 w-10 items-center justify-center rounded-xl text-[#efe8fa] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onZoomIn}
                aria-label="Zoom in"
                data-testid="debris-zoom-in"
                className="inline-flex h-8 w-10 items-center justify-center rounded-xl text-[#efe8fa] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onResetView}
                aria-label="Reset camera view"
                data-testid="debris-zoom-reset"
                className="inline-flex h-8 w-10 items-center justify-center rounded-xl text-[#efe8fa] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Clean floating legend shown ONLY when Visionary View is ON */}
          <AnimatedPanel
            open={visionaryMode}
            enterClass="og-pill-enter"
            exitClass="og-pill-exit"
            durationMs={200}
          >
            <div
              data-ui-panel
              data-testid="visionary-legend"
              className="floating-control-pill inline-flex items-center gap-4 rounded-full border border-[#7a00b8]/45 px-4 py-1.5 text-[11.5px] font-medium text-[#f5effa]"
            >
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-[#ff073a] shadow-[0_0_10px_#ff073a]"
                />
                Satellite Hit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-[#39ff14] shadow-[0_0_10px_#39ff14]"
                />
                Missed / Non-hit
              </span>
            </div>
          </AnimatedPanel>
        </div>

        {/* Bottom dock: sleek video-style Timeline Scrubber / Playback Progress Bar */}
        <div className="og-drawer-up-enter og-stagger-1 pointer-events-auto relative z-30 flex flex-col items-center gap-2">
          <div
            data-ui-panel
            data-testid="debris-sim-controls"
            className="floating-control-pill w-full max-w-[880px] rounded-full border border-[#7a00b8]/45 px-3.5 py-2.5 sm:px-5"
          >
            <div className="flex items-center gap-3 sm:gap-4">
              {/* Play / Pause button */}
              <button
                type="button"
                onClick={() => {
                  if (isComplete && !isPlaying) {
                    onReplay();
                  } else {
                    onTogglePlay();
                  }
                }}
                aria-label={isPlaying ? 'Pause simulation' : isComplete ? 'Replay simulation' : 'Play simulation'}
                data-testid="debris-sim-play-btn"
                className="og-gradient-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition-transform hover:scale-105 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
                )}
              </button>

              {/* Interactive seek bar / scrubber track */}
              <div
                ref={trackRef}
                role="slider"
                tabIndex={0}
                aria-label="Debris simulation timeline scrubber"
                aria-valuemin={0}
                aria-valuemax={SIM_TOTAL_DURATION_SEC}
                aria-valuenow={Number(simSec.toFixed(2))}
                aria-valuetext={`${simSec.toFixed(1)} of ${SIM_TOTAL_DURATION_SEC.toFixed(1)} seconds`}
                data-testid="debris-sim-scrubber"
                onPointerDown={handleTrackPointerDown}
                onKeyDown={handleTrackKeyDown}
                className="group relative flex h-8 flex-1 cursor-pointer touch-none items-center select-none"
              >
                {/* Unfilled track */}
                <div className="relative h-1.5 w-full rounded-full bg-white/15">
                  {/* Filled glowing gradient progress track */}
                  <div
                    className="og-gradient-track h-full rounded-full"
                    style={{ width: `${progressPct}%` }}
                  />
                  {/* Subtle marker for exact satellite collision moment (5.2s) */}
                  <span
                    aria-hidden="true"
                    title="Satellite impact (5.2s)"
                    className="pointer-events-none absolute top-1/2 h-3 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ffd275]/90 shadow-[0_0_6px_rgba(255,210,117,0.9)]"
                    style={{ left: `${impactPct}%` }}
                  />
                </div>

                {/* Draggable glowing thumb */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ff0055] bg-white shadow-[0_0_14px_rgba(255,0,85,0.9)] transition-transform duration-150 ${
                    isDragging ? 'scale-125' : 'group-hover:scale-125'
                  }`}
                  style={{ left: `${progressPct}%` }}
                />
              </div>

              {/* Timestamp / total duration readout */}
              <span
                data-testid="debris-sim-time-readout"
                className="shrink-0 font-mono-num text-[11.5px] font-medium text-[#efe8fa] whitespace-nowrap sm:text-xs"
              >
                t = {simSec.toFixed(1)}s / {SIM_TOTAL_DURATION_SEC.toFixed(1)}s
              </span>

              {/* Replay icon button */}
              <button
                type="button"
                onClick={onReplay}
                aria-label="Replay simulation from start"
                data-testid="debris-sim-replay-btn"
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#7a00b8]/45 bg-[#0b0820]/85 text-[#dfd0f0] transition-colors hover:border-[#ff0055] hover:text-white cursor-pointer sm:inline-flex"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Compact secondary row: speed presets + Scroll for details */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div
              className="floating-control-pill inline-flex items-center gap-1 rounded-full border border-[#7a00b8]/40 px-2 py-1"
              role="group"
              aria-label="Simulation speed presets"
            >
              {SPEED_OPTIONS.map((preset) => {
                const active = Math.abs(simSpeed - preset) < 0.01;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSpeedChange(preset)}
                    data-testid={`debris-sim-preset-${preset}`}
                    className={`rounded-full px-2.5 py-0.5 font-mono-num text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'og-gradient-btn text-white'
                        : 'text-[#d0bee4] hover:text-white'
                    }`}
                  >
                    {preset}×
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleScrollDown}
              data-testid="debris-sim-scroll-btn"
              className="floating-control-pill inline-flex items-center gap-1.5 rounded-full border border-[#7a00b8]/45 px-4 py-1 text-[11.5px] font-medium text-[#efe8fa] transition-colors hover:border-[#ff0055] hover:text-white cursor-pointer"
            >
              <ChevronDown className="h-3.5 w-3.5 text-[#ff5c93]" aria-hidden="true" />
              Scroll for details
            </button>
          </div>
        </div>
      </section>

      {/* Scroll-down technical breakdown */}
      <section
        id="debris-sim-details"
        data-testid="debris-sim-details"
        className="pointer-events-auto relative z-10 -mx-4 sm:-mx-6 lg:-mx-7 space-y-5 border-t border-[#7a00b8]/35 bg-[#040310] px-4 sm:px-6 lg:px-7 pt-10 pb-24"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div
            data-ui-panel
            className="rounded-2xl border border-[#7a00b8]/55 bg-[var(--panel-solid)] p-5"
          >
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Why 1 debris destroys Meghna-Sat 1
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--dim)]">
              In default view, all orbit lines are hidden so you see only Earth, Meghna-Sat 1, and
              the 7 incoming debris fragments. Only <strong className="text-[#ff5c7c]">DEB-02</strong>{' '}
              intersects Meghna-Sat 1 at t = {SAT_COLLAPSE_SEC.toFixed(1)} s, triggering a
              hypervelocity breakup explosion, momentum loss, and drifting wreckage.
            </p>
          </div>

          <div
            data-ui-panel
            className="rounded-2xl border border-[#7a00b8]/55 bg-[var(--panel-solid)] p-5"
          >
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Visionary View &amp; Check Speed
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--dim)]">
              Toggle <strong className="text-[#ff073a]">Visionary View</strong> to highlight the
              satellite-hitting fragment in neon red and the 6 passing fragments in neon green along
              with glowing trajectory paths. Toggle <strong className="text-[#ff5c93]">Check Speed</strong>{' '}
              to overlay live velocity readouts (km/s &amp; km/h) and DEB-02&apos;s pre-impact, Δv loss,
              and post-impact speeds directly on every debris object.
            </p>
          </div>
        </div>

        {/* Per-debris flyby breakdown table */}
        <div
          data-ui-panel
          className="rounded-2xl border border-[#7a00b8]/55 bg-[var(--panel-solid)] p-5 overflow-x-auto"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Debris encounter breakdown
            </h2>
            <span className="font-mono-num text-xs text-[var(--dim)]">
              Sat hit: {satHit ? '1/1' : '0/1'} · Flybys: {passByCount}/6
            </span>
          </div>
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#7a00b8]/30 text-[var(--dim)]">
                <th className="py-2.5 pr-4 font-semibold">Object</th>
                <th className="py-2.5 pr-4 font-semibold">Satellite encounter</th>
                <th className="py-2.5 pr-4 font-semibold">Velocity telemetry</th>
                <th className="py-2.5 pr-4 font-semibold">Flyby path &amp; region</th>
                <th className="py-2.5 pr-4 font-semibold">Closest pass</th>
                <th className="py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {DEBRIS_SIM_ITEMS.map((item) => {
                const snap = evaluateDebrisSnapshot(item, simSec);
                const tel = computeDebrisSpeedTelemetry(item, simSec);
                const statusLabel = snap.satHitActive
                  ? 'Impacted Sat'
                  : item.hitsSatellite
                    ? 'Intercepting'
                    : snap.passedClosest
                      ? 'Passed Safely'
                      : snap.phase === 'closest'
                        ? 'Closest Pass'
                        : 'Approaching';
                const statusTone = snap.satHitActive
                  ? 'border-[#ff073a]/60 bg-[#ff073a]/15 text-[#ff9bb0]'
                  : item.hitsSatellite
                    ? 'border-[#ffd275]/50 bg-[#ffd275]/15 text-[#ffe1a1]'
                    : 'border-[#39ff14]/45 bg-[#39ff14]/10 text-[#b8ffab]';

                return (
                  <tr
                    key={item.id}
                    className="border-b border-[#7a00b8]/18 align-top last:border-b-0"
                  >
                    <td className="py-3 pr-4">
                      <p className="font-mono-num font-semibold text-[var(--ink)]">{item.id}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--dim)]">{item.label}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#f1eaff]">
                        {item.hitsSatellite
                          ? `Hits Meghna-Sat 1 at ${SAT_COLLAPSE_SEC.toFixed(1)} s`
                          : 'Passes safely (misses)'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--dim)]">{item.missReason}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono-num">
                      <p className="font-semibold text-[#f5effa]">
                        {tel.currentSpeedKms.toFixed(2)} km/s
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-[var(--dim)]">
                        {tel.currentSpeedKmh.toLocaleString('en-US')} km/h
                      </p>
                      {item.hitsSatellite && item.postImpactSpeedKms !== null && (
                        <p className="mt-0.5 text-[10.5px] text-[#ff85a1]">
                          Pre {item.baseSpeedKms.toFixed(2)} → Post {item.postImpactSpeedKms.toFixed(2)} (Δv −{item.deltaVLossKms.toFixed(2)})
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="text-[#ebe0f8]">
                        {item.trajectoryType} · {item.passRegion}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--dim)]">{item.trajectorySummary}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono-num text-[#ebe0f8]">
                      {item.closestApproachRadius.toFixed(2)} R⊕
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusTone}`}
                      >
                        {statusLabel}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <ScrollUpButton visible={showScrollUp} />
    </div>
  );
}
