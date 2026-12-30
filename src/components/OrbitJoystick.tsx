import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Globe, MoveHorizontal, Rotate3d } from 'lucide-react';
import { CameraMode } from '../lib/orbital';
import { AnimatedPanel } from './AnimatedPanel';

type JoystickMode = 'earth' | 'sat-move' | 'sat-rotate';

interface OrbitJoystickProps {
  cameraMode: CameraMode;
  onRequestSatelliteView: () => void;
  onEarthRotate: (dx: number, dy: number) => void;
  onSatelliteRotate: (dx: number, dy: number) => void;
  onSatelliteMove: (deltaHours: number) => void;
}

const PAD_RADIUS = 32;
const KNOB_MAX = 21;

export function OrbitJoystick({
  cameraMode,
  onRequestSatelliteView,
  onEarthRotate,
  onSatelliteRotate,
  onSatelliteMove,
}: OrbitJoystickProps) {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1024
  );
  const [joyMode, setJoyMode] = useState<JoystickMode>('earth');
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const padRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef({ x: 0, y: 0 }); // normalized -1..1
  const modeRef = useRef(joyMode);
  const activePointerRef = useRef<number | null>(null);

  const callbacksRef = useRef({
    onEarthRotate,
    onSatelliteRotate,
    onSatelliteMove,
    cameraMode,
  });
  useEffect(() => {
    callbacksRef.current = {
      onEarthRotate,
      onSatelliteRotate,
      onSatelliteMove,
      cameraMode,
    };
  }, [onEarthRotate, onSatelliteRotate, onSatelliteMove, cameraMode]);

  useEffect(() => {
    modeRef.current = joyMode;
  }, [joyMode]);

  // Continuous smooth rotation/movement while the joystick is deflected
  useEffect(() => {
    if (!dragging) return;
    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.06, Math.max(0.001, (now - last) / 1000));
      last = now;
      const sx = stickRef.current.x;
      const sy = stickRef.current.y;
      if (Math.abs(sx) > 0.04 || Math.abs(sy) > 0.04) {
        const m = modeRef.current;
        const cb = callbacksRef.current;
        if (m === 'earth') {
          cb.onEarthRotate(sx * dt * 1.9, sy * dt * 1.45);
        } else if (m === 'sat-rotate') {
          cb.onSatelliteRotate(sx * dt * 2.15, sy * dt * 1.55);
        } else {
          // Move satellite along its 26h orbit with X, tilt camera gently with Y
          if (Math.abs(sx) > 0.04) {
            cb.onSatelliteMove(sx * dt * 2.8);
          }
          if (Math.abs(sy) > 0.04) {
            cb.onEarthRotate(0, sy * dt * 1.15);
          }
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [dragging]);

  const updateStickFromEvent = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(KNOB_MAX, dist);
    const angle = Math.atan2(rawDy, rawDx);
    const kx = dist > 0.01 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 0.01 ? Math.sin(angle) * clampedDist : 0;
    stickRef.current = { x: kx / KNOB_MAX, y: ky / KNOB_MAX };
    setKnob({ x: kx, y: ky });
  };

  const resetStick = () => {
    stickRef.current = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
    setDragging(false);
    activePointerRef.current = null;
  };

  const handleSelectMode = (next: JoystickMode) => {
    setJoyMode(next);
    if (next === 'sat-rotate' && cameraMode !== 'satellite') {
      onRequestSatelliteView();
    }
  };

  const isSatAccent = joyMode !== 'earth';
  const hint =
    joyMode === 'earth'
      ? 'Drag to rotate Earth view'
      : joyMode === 'sat-move'
        ? 'X: Move orbit · Y: Tilt'
        : 'Drag to rotate satellite 360°';

  return (
    <div
      data-ui-panel
      data-testid="orbit-joystick"
      className="pointer-events-auto lg:fixed lg:right-5 lg:bottom-5 z-30 flex flex-col items-end gap-1.5"
    >
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show joystick controls' : 'Hide joystick controls'}
        className="inline-flex items-center gap-1 rounded-full border border-[var(--line)]/50 bg-[var(--panel-solid)] px-3 py-1 text-[11px] font-medium text-[var(--dim)] transition-colors hover:border-[var(--sun)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
      >
        {collapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        {collapsed ? 'Joystick' : 'Hide controls'}
      </button>

      <AnimatedPanel
        open={!collapsed}
        enterClass="og-drawer-up-enter"
        exitClass="og-drawer-up-exit"
        durationMs={230}
      >
        <div className="w-[162px] rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] p-2.5 flex flex-col items-center gap-2.5">
          <div
            className="grid w-full grid-cols-3 gap-1"
            role="group"
            aria-label="Joystick target"
          >
            <button
              type="button"
              aria-pressed={joyMode === 'earth'}
              onClick={() => handleSelectMode('earth')}
              className={`inline-flex items-center justify-center gap-0.5 rounded-md border py-1 px-0.5 text-[9.5px] font-medium transition-colors cursor-pointer ${
                joyMode === 'earth'
                  ? 'border-[var(--sun)] bg-[var(--sun)] text-[var(--well)]'
                  : 'border-[var(--line)]/45 bg-[var(--well)] text-[var(--dim)] hover:text-[var(--ink)]'
              }`}
              title="Rotate Earth view"
            >
              <Globe className="h-2.5 w-2.5" />
              Earth
            </button>
            <button
              type="button"
              aria-pressed={joyMode === 'sat-move'}
              onClick={() => handleSelectMode('sat-move')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 px-1 text-[10px] font-medium transition-colors cursor-pointer ${
                joyMode === 'sat-move'
                  ? 'border-[var(--sat)] bg-[var(--sat)] text-[var(--well)]'
                  : 'border-[var(--line)]/45 bg-[var(--well)] text-[var(--dim)] hover:text-[var(--ink)]'
              }`}
              title="Move satellite along orbit"
            >
              <MoveHorizontal className="h-2.5 w-2.5" />
              Move
            </button>
            <button
              type="button"
              aria-pressed={joyMode === 'sat-rotate'}
              onClick={() => handleSelectMode('sat-rotate')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 px-1 text-[10px] font-medium transition-colors cursor-pointer ${
                joyMode === 'sat-rotate'
                  ? 'border-[var(--sat)] bg-[var(--sat)] text-[var(--well)]'
                  : 'border-[var(--line)]/45 bg-[var(--well)] text-[var(--dim)] hover:text-[var(--ink)]'
              }`}
              title="Rotate around Meghna-Sat 1"
            >
              <Rotate3d className="h-2.5 w-2.5" />
              Sat
            </button>
          </div>

          <div
            ref={padRef}
            role="application"
            aria-label={`Joystick controller for ${joyMode}`}
            data-testid="joystick-pad"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              activePointerRef.current = e.pointerId;
              setDragging(true);
              updateStickFromEvent(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (activePointerRef.current !== e.pointerId) return;
              e.stopPropagation();
              updateStickFromEvent(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (activePointerRef.current !== e.pointerId) return;
              e.stopPropagation();
              resetStick();
            }}
            onPointerCancel={resetStick}
            style={{ width: PAD_RADIUS * 2, height: PAD_RADIUS * 2, touchAction: 'none' }}
            className="relative rounded-full border border-[var(--line)]/50 bg-[var(--well)] cursor-grab active:cursor-grabbing select-none flex items-center justify-center"
          >
            <span className="pointer-events-none absolute inset-x-2.5 top-1/2 h-px -translate-y-1/2 bg-[var(--line-soft)]" />
            <span className="pointer-events-none absolute inset-y-2.5 left-1/2 w-px -translate-x-1/2 bg-[var(--line-soft)]" />
            <span className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-[var(--line-soft)]" />

            <div
              data-testid="joystick-knob"
              style={{
                transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
              }}
              className={`pointer-events-none h-7 w-7 rounded-full border transition-shadow ${
                dragging ? 'duration-0' : 'duration-150'
              } ${
                isSatAccent
                  ? 'border-[var(--sat)] bg-[var(--sat)]/85 shadow-[0_0_12px_rgba(127,209,189,0.35)]'
                  : 'border-[var(--sun)] bg-[var(--sun)]/90 shadow-[0_0_12px_rgba(232,177,90,0.35)]'
              }`}
            />
          </div>

          <p className="text-[10px] leading-relaxed text-center text-[var(--dim)]">
            {hint}
          </p>
        </div>
      </AnimatedPanel>
    </div>
  );
}
