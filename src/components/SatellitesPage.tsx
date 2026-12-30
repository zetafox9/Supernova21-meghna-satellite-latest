import { useMemo, useState } from 'react';
import { ArrowDown, Flame, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import {
  BASE_ORBIT_RADIUS,
  BURN_ORBIT_RADIUS,
  CONJUNCTION_HOUR,
  DEB_PERIOD_HOURS,
  SAT_PERIOD_HOURS,
  SAT_TANGENT,
  computeOrbitPoint,
} from '../lib/orbital';
import { SatelliteSpeedControl } from './SatelliteSpeedControl';
import { ScrollUpButton } from './ScrollUpButton';

interface SatellitesPageProps {
  missDistanceM: number;
  sigmaM: number;
  timeHours: number;
  burnPreview: boolean;
  isPlaying: boolean;
  onTogglePlay: () => void;
  satelliteSpeed: number;
  onSpeedChange: (speed: number) => void;
  onToggleBurn: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}

export function SatellitesPage({
  missDistanceM,
  sigmaM,
  timeHours,
  burnPreview,
  isPlaying,
  onTogglePlay,
  satelliteSpeed,
  onSpeedChange,
  onToggleBurn,
  onZoomIn,
  onZoomOut,
  onResetView,
}: SatellitesPageProps) {
  const [showScrollUp, setShowScrollUp] = useState(false);

  const subSatCoords = useMemo(() => {
    const pos = computeOrbitPoint(timeHours, SAT_TANGENT, SAT_PERIOD_HOURS, 1.0);
    const latDeg = (Math.asin(Math.max(-1, Math.min(1, pos[1]))) * 180) / Math.PI;
    // Matches vecFromLonLat: x = -sin(theta)cos(phi), z = sin(theta)sin(phi)
    const lonRad = Math.atan2(pos[2], -pos[0]) - Math.PI;
    let lonDeg = (lonRad * 180) / Math.PI;
    while (lonDeg > 180) lonDeg -= 360;
    while (lonDeg < -180) lonDeg += 360;
    return {
      lat: `${Math.abs(latDeg).toFixed(1)}°${latDeg >= 0 ? 'N' : 'S'}`,
      lon: `${Math.abs(lonDeg).toFixed(1)}°${lonDeg >= 0 ? 'E' : 'W'}`,
    };
  }, [timeHours]);

  const altitudeKm = burnPreview ? 574 : 540;
  const groundSpeedKms = burnPreview ? 7.57 : 7.59;
  const swathKm = ((timeHours * 1800) % 240).toFixed(0).padStart(3, '0');

  const scrollToDetails = () => {
    setShowScrollUp(true);
    document.getElementById('satellites-details')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollBackUp = () => {
    setShowScrollUp(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="w-full">
      {/* Large full-screen 3D Satellite Chase POV Free View */}
      <div
        data-free-view-zone
        data-testid="satellites-free-view"
        style={{ touchAction: 'none' }}
        className="pointer-events-auto relative flex h-[calc(100svh-128px)] min-h-[400px] w-full flex-col justify-between pt-2 pb-2"
      >
        {/* Minimal Satellite POV HUD reticle & attitude brackets (pointer-events-none so 3D drag works everywhere) */}
        <div
          aria-hidden="true"
          data-testid="sat-pov-hud"
          className="pointer-events-none absolute inset-x-4 inset-y-16 hidden sm:block"
        >
          {/* Left & right attitude pitch brackets */}
          <svg
            viewBox="0 0 800 420"
            preserveAspectRatio="xMidYMid meet"
            className="h-full w-full opacity-55"
          >
            <g fill="none" stroke="#c07bff" strokeWidth="1.2">
              {/* Left bracket */}
              <path d="M 240 135 L 222 135 L 222 285 L 240 285" />
              <line x1="214" y1="210" x2="222" y2="210" />
              <line x1="222" y1="165" x2="230" y2="165" />
              <line x1="222" y1="255" x2="230" y2="255" />
              {/* Right bracket */}
              <path d="M 560 135 L 578 135 L 578 285 L 560 285" />
              <line x1="578" y1="210" x2="586" y2="210" />
              <line x1="570" y1="165" x2="578" y2="165" />
              <line x1="570" y1="255" x2="578" y2="255" />
              {/* Center velocity reticle chevron */}
              <circle cx="400" cy="210" r="14" strokeOpacity="0.45" strokeDasharray="4 4" />
              <line x1="378" y1="210" x2="391" y2="210" strokeOpacity="0.7" />
              <line x1="409" y1="210" x2="422" y2="210" strokeOpacity="0.7" />
              <polyline points="394,200 400,193 406,200" strokeOpacity="0.75" />
            </g>
          </svg>

          {/* Compact unboxed HUD telemetry along bottom corners */}
          <div className="absolute bottom-2 left-2 flex flex-col gap-0.5 font-mono-num text-[11px] tracking-wide text-[#dec4ff]/90">
            <span>ALT {altitudeKm} km</span>
            <span>VEL {groundSpeedKms.toFixed(2)} km/s</span>
            <span>SWATH +{swathKm} km</span>
          </div>

          <div className="absolute bottom-2 right-2 flex flex-col items-end gap-0.5 font-mono-num text-[11px] tracking-wide text-[#dec4ff]/90">
            <span>NADIR {subSatCoords.lat} · {subSatCoords.lon}</span>
            <span>FRAME: ONBOARD CHASE</span>
            <span>{isPlaying ? 'ORBIT PROPAGATING' : 'HOLDING ATTITUDE'}</span>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-2.5">
          <div
            data-ui-panel
            className="floating-control-pill og-pill-enter og-stagger-1 rounded-xl border border-[#7a00b8]/50 px-3.5 py-2"
          >
            <p className="text-xs font-semibold text-[#f5effa] leading-tight">
              Meghna-Sat 1 · Chase POV
            </p>
            <p className="text-[10.5px] text-[var(--dim)]">
              Drag to orbit spacecraft · Scroll to zoom · Stars stream opposite velocity
            </p>
          </div>

          <div
            data-ui-panel
            className="floating-control-pill og-pill-enter og-stagger-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#7a00b8]/50 p-1.5"
          >
            <button
              type="button"
              aria-pressed={burnPreview}
              onClick={onToggleBurn}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                burnPreview
                  ? 'border-[var(--deb)] bg-[var(--deb)] text-[var(--well)]'
                  : 'border-[#7a00b8]/45 bg-[#0b0820] text-[#efe8fa] hover:border-[var(--deb)]'
              }`}
            >
              <Flame className="h-3 w-3" />
              Preview burn
            </button>
            <button
              type="button"
              aria-pressed={isPlaying}
              onClick={onTogglePlay}
              data-testid="sat-play-toggle"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                isPlaying
                  ? 'border-[var(--sat)] bg-[var(--sat)] text-[var(--well)]'
                  : 'border-[#7a00b8]/45 bg-[#0b0820] text-[#efe8fa] hover:border-[var(--sat)]'
              }`}
            >
              {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Zoom out"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#7a00b8]/40 bg-[#0b0820] text-[#efe8fa] hover:border-[#ff0055] cursor-pointer"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Zoom in"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#7a00b8]/40 bg-[#0b0820] text-[#efe8fa] hover:border-[#ff0055] cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onResetView}
              aria-label="Reset camera view"
              title="Reset view"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#7a00b8]/40 bg-[#0b0820] text-[#efe8fa] hover:border-[#ff0055] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Visible swipe-safe strip below the 3D view for phones & desktop jump button */}
      <div
        data-testid="satellites-swipe-strip"
        style={{ touchAction: 'pan-y' }}
        className="pointer-events-auto flex min-h-[68px] w-full items-center justify-center py-3"
      >
        <button
          type="button"
          onClick={scrollToDetails}
          data-testid="satellites-scroll-btn"
          className="floating-control-pill inline-flex items-center gap-2 rounded-full border border-[#7a00b8]/50 px-5 py-2 text-xs font-semibold text-[#f5effa] transition-colors hover:border-[#ff0055] hover:text-white cursor-pointer"
        >
          <ArrowDown className="h-3.5 w-3.5 text-[#ff5c93]" aria-hidden="true" />
          Scroll for details
        </button>
      </div>

      {/* Full-width details, speed control, and telemetry cards below the free view */}
      <div
        id="satellites-details"
        className="pointer-events-auto -mx-4 sm:-mx-6 lg:-mx-7 border-t border-[#7a00b8]/40 bg-[#040310] px-4 sm:px-6 lg:px-7 pt-10 pb-24 space-y-6"
      >
        <div>
          <h1 className="text-xl font-bold text-[var(--ink)] leading-tight">
            Satellites — Meghna-Sat 1
          </h1>
          <p className="mt-1 text-xs text-[var(--dim)]">
            Onboard Chase POV · Inertial Earth reference · Nadir laser &amp; ground-track swath markers active
          </p>
        </div>

        {/* Reused Satellite speed slider, presets & Play/Pause control (shared with Live Tracking) */}
        <div
          data-ui-panel
          data-testid="satellites-speed-panel"
          className="w-full max-w-[700px] rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] p-4 sm:p-5"
        >
          <SatelliteSpeedControl
            satelliteSpeed={satelliteSpeed}
            onSpeedChange={onSpeedChange}
            isPlaying={isPlaying}
            onTogglePlay={onTogglePlay}
            inputId="satellites-speed-range"
            showPlayButton={true}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-[700px]">
          <div
            data-ui-panel
            data-testid="sat-detail-card"
            className="rounded-xl border border-[var(--sat)]/45 bg-[var(--panel-solid)] p-5 space-y-2.5"
          >
            <h2 className="text-sm font-semibold text-[var(--sat)]">Meghna-Sat 1</h2>
            <dl className="grid grid-cols-2 gap-y-1.5 text-[11.5px]">
              <dt className="text-[var(--dim)]">Orbit period</dt>
              <dd className="font-mono-num font-semibold text-right text-[var(--ink)]">
                {SAT_PERIOD_HOURS.toFixed(2)} h
              </dd>
              <dt className="text-[var(--dim)]">Altitude / speed</dt>
              <dd className="font-mono-num text-right text-[var(--ink)]">
                {altitudeKm} km · {groundSpeedKms.toFixed(2)} km/s
              </dd>
              <dt className="text-[var(--dim)]">Orbit radius (model)</dt>
              <dd className="font-mono-num text-right text-[var(--ink)]">
                {(burnPreview ? BURN_ORBIT_RADIUS : BASE_ORBIT_RADIUS).toFixed(2)} R⊕
              </dd>
              <dt className="text-[var(--dim)]">Current time</dt>
              <dd className="font-mono-num text-right text-[var(--ink)]">
                {timeHours.toFixed(1)} h / {CONJUNCTION_HOUR} h
              </dd>
            </dl>
          </div>

          <div
            data-ui-panel
            data-testid="debris-detail-card"
            className="rounded-xl border border-[var(--deb)]/45 bg-[var(--panel-solid)] p-5 space-y-2.5"
          >
            <h2 className="text-sm font-semibold text-[var(--deb)]">Debris fragment (SL-16 DEB)</h2>
            <dl className="grid grid-cols-2 gap-y-1.5 text-[11.5px]">
              <dt className="text-[var(--dim)]">Orbit period</dt>
              <dd className="font-mono-num font-semibold text-right text-[var(--ink)]">
                {DEB_PERIOD_HOURS.toFixed(2)} h
              </dd>
              <dt className="text-[var(--dim)]">Active Pc (CDM)</dt>
              <dd className="font-mono-num font-semibold text-right text-[var(--deb)]">
                8.5e-4
              </dd>
              <dt className="text-[var(--dim)]">Miss distance</dt>
              <dd className="font-mono-num text-right text-[var(--ink)]">
                {missDistanceM} m
              </dd>
              <dt className="text-[var(--dim)]">Uncertainty (1σ)</dt>
              <dd className="font-mono-num text-right text-[var(--ink)]">
                {sigmaM} m
              </dd>
            </dl>
          </div>
        </div>
      </div>

      <ScrollUpButton
        visible={showScrollUp}
        onClick={scrollBackUp}
        testId="satellites-scroll-up-btn"
      />
    </section>
  );
}
