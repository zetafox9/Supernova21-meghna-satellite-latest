import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import {
  ACTION_PC_THRESHOLD,
  CameraMode,
  CONJUNCTION_HOUR,
  NavTarget,
  TEAM_INFO,
  evaluateDecision,
  parseHashRoute,
  routeToHash,
} from './lib/orbital';
import { OrbitSceneController } from './three/OrbitScene';
import { Sidebar } from './components/Sidebar';
import { TimerPill } from './components/TimerPill';
import { ViewportControls } from './components/ViewportControls';
import { SatellitesPage } from './components/SatellitesPage';
import { EncounterSection } from './components/EncounterSection';
import { LoadingScreen } from './components/LoadingScreen';
import { OrbitJoystick } from './components/OrbitJoystick';
import { HomepageStorySections } from './components/HomepageStorySections';
import { DebrisSimPage, type SpeedOverlayUpdater } from './components/DebrisSimPage';
import { AnimatedPanel } from './components/AnimatedPanel';

const DASHBOARD_BG_URL = `${import.meta.env.BASE_URL}assets/aistudio/image_22f7c0e0.png`;

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<OrbitSceneController | null>(null);
  const speedUpdaterRef = useRef<SpeedOverlayUpdater | undefined>(undefined);

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [showLoader, setShowLoader] = useState(!autostart);
  const [texturesReady, setTexturesReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState(autostart ? 100 : 12);

  // Hash-based routing across the 6 active pages
  const [route, setRoute] = useState(() =>
    parseHashRoute(typeof window !== 'undefined' ? window.location.hash : '')
  );

  // Shared state across all 6 pages (collision probability Pc = 8.5e-4)
  const [trackingMode, setTrackingMode] = useState<CameraMode>('orbit');
  const [burnPreview, setBurnPreview] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [satelliteSpeed, setSatelliteSpeed] = useState(0.14);
  const [timeHours, setTimeHours] = useState(0);
  const [missDistanceM, setMissDistanceM] = useState(208);
  const [sigmaM, setSigmaM] = useState(150);
  const [pcRaw] = useState('0.00085');
  const [radarHour] = useState(5);
  const [deadlineHour] = useState(14);
  const [floodMapping] = useState(true);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [assumptionsCollapsed, setAssumptionsCollapsed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [debrisSimSpeed, setDebrisSimSpeed] = useState(1);
  const [debrisSimSec, setDebrisSimSec] = useState(0);
  const [debrisSimPlaying, setDebrisSimPlaying] = useState(true);
  const [debrisScrubbing, setDebrisScrubbing] = useState(false);
  const [visionaryMode, setVisionaryMode] = useState(false);
  const [speedCheckMode, setSpeedCheckMode] = useState(false);

  // Listen to hash changes (back/forward browser navigation or direct URL hash)
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const decision = useMemo(
    () =>
      evaluateDecision({
        pcRaw,
        radarHour,
        deadlineHour,
        currentHour: timeHours,
        floodMapping,
      }),
    [pcRaw, radarHour, deadlineHour, timeHours, floodMapping]
  );

  // Active 3D camera mode driven by current page
  const effectiveMode: CameraMode =
    route.page === 'satellites'
      ? 'satellite'
      : route.page === 'tracking'
        ? trackingMode
        : 'orbit';

  // Map current page to persistent 3D scene choreography
  const sceneIndex =
    route.page === 'analytics'
      ? 1
      : route.page === 'dashboard'
        ? 3
        : route.page === 'homepage'
          ? 5
          : route.page === 'debris-sim'
            ? 6
            : 0;

  const navigateTo = useCallback((target: NavTarget) => {
    const nextHash = routeToHash(target);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute(parseHashRoute(nextHash));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Smooth loading screen progress & auto-dismiss after Earth textures load
  useEffect(() => {
    if (!showLoader) return;
    let cancelled = false;
    const startMs = performance.now();
    const minDwellMs = 3600;

    const timer = window.setInterval(() => {
      if (cancelled) return;
      const elapsed = performance.now() - startMs;
      const timeRatio = Math.min(1, elapsed / minDwellMs);
      setLoadProgress((prev) => {
        const target = texturesReady
          ? Math.max(prev, timeRatio * 100)
          : Math.min(86, 12 + timeRatio * 74);
        return Math.max(prev, target);
      });
      if (texturesReady && elapsed >= minDwellMs) {
        setLoadProgress(100);
        window.setTimeout(() => {
          if (!cancelled) setShowLoader(false);
        }, 280);
        window.clearInterval(timer);
      }
    }, 80);

    const fallback = window.setTimeout(() => {
      if (!cancelled) {
        setLoadProgress(100);
        setShowLoader(false);
      }
    }, 5500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearTimeout(fallback);
    };
  }, [showLoader, texturesReady]);

  // Detect user reduced-motion preference & sync root class
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    document.documentElement.classList.toggle('og-reduced-motion', mq.matches);
    const onChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      document.documentElement.classList.toggle('og-reduced-motion', e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Initialize isolated Three.js WebGL scene once (never torn down on page switch)
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    let ctrl: OrbitSceneController | null = null;
    try {
      ctrl = new OrbitSceneController(
        el,
        {
          mode: effectiveMode,
          timeHours: 0,
          burnPreview: false,
          radarHour: 5,
          deadlineHour: 14,
          missDistanceM: 208,
          sigmaM: 150,
          sectionIndex: sceneIndex,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          satelliteSpeed: 0.14,
          isPlaying: true,
          sidebarOffsetPx: 0,
        },
        () => setTexturesReady(true)
      );
      ctrl.setSpeedOverlayCallback((items) => {
        speedUpdaterRef.current?.(items);
      });
      controllerRef.current = ctrl;
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      setTexturesReady(true);
    }
    return () => {
      if (ctrl) {
        ctrl.setSpeedOverlayCallback(undefined);
        ctrl.dispose();
      }
      controllerRef.current = null;
    };
  }, []);

  // Push latest React state into the persistent Three.js controller
  useEffect(() => {
    controllerRef.current?.updateState({
      mode: effectiveMode,
      burnPreview,
      radarHour,
      deadlineHour,
      missDistanceM,
      sigmaM,
      sectionIndex: sceneIndex,
      reducedMotion,
      satelliteSpeed: isPlaying ? satelliteSpeed : 0,
      debrisSimSpeed: debrisSimPlaying && !debrisScrubbing ? debrisSimSpeed : 0,
      visionaryMode,
      speedCheckMode,
      isPlaying,
      sidebarOffsetPx: 0,
    });
  }, [
    effectiveMode,
    burnPreview,
    radarHour,
    deadlineHour,
    missDistanceM,
    sigmaM,
    sceneIndex,
    reducedMotion,
    satelliteSpeed,
    debrisSimSpeed,
    debrisSimPlaying,
    debrisScrubbing,
    visionaryMode,
    speedCheckMode,
    isPlaying,
  ]);

  // Sync displayed orbital clock at 5 Hz while playing (zero React re-renders per frame)
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      const t = ctrl.getTimeHours();
      setTimeHours((prev) => (Math.abs(t - prev) > 0.01 ? t : prev));
    }, 200);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Sync Debris Simulation clock (no audio)
  useEffect(() => {
    if (route.page !== 'debris-sim') {
      return;
    }
    setDebrisSimSec(0);
    setDebrisSimPlaying(true);
    const id = window.setInterval(() => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      const t = ctrl.getDebrisSimSec();
      setDebrisSimSec((prev) => (Math.abs(t - prev) > 0.04 ? t : prev));
    }, 100);
    return () => {
      window.clearInterval(id);
    };
  }, [route.page]);

  // Pause WebGL completely on covered full-page views or when scrolled past the top free-view hero
  useEffect(() => {
    const syncOverlayPause = () => {
      const covered =
        route.page === 'homepage' ||
        route.page === 'dashboard' ||
        ((route.page === 'analytics' ||
          route.page === 'satellites' ||
          route.page === 'debris-sim') &&
          window.scrollY > window.innerHeight * 0.92);
      controllerRef.current?.setOverlayPaused(covered);
    };
    syncOverlayPause();
    if (
      route.page !== 'homepage' &&
      route.page !== 'dashboard' &&
      route.page !== 'analytics' &&
      route.page !== 'satellites' &&
      route.page !== 'debris-sim'
    ) {
      return;
    }
    window.addEventListener('scroll', syncOverlayPause, { passive: true });
    window.addEventListener('resize', syncOverlayPause, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncOverlayPause);
      window.removeEventListener('resize', syncOverlayPause);
    };
  }, [route.page]);

  // Keyboard shortcut 'H' to collapse/expand bottom control dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleModeChange = useCallback(
    (nextMode: CameraMode) => {
      if (nextMode === 'satellite') {
        navigateTo('satellites');
      } else {
        setTrackingMode(nextMode);
      }
    },
    [navigateTo]
  );

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSatelliteSpeed(nextSpeed);
    setIsPlaying(nextSpeed > 0);
  }, []);

  const handleResetView = useCallback(() => {
    controllerRef.current?.resetCamera();
  }, []);

  const handleZoomIn = useCallback(() => {
    controllerRef.current?.zoomBy(0.84);
  }, []);

  const handleZoomOut = useCallback(() => {
    controllerRef.current?.zoomBy(1.18);
  }, []);

  const handleEarthRotate = useCallback((dx: number, dy: number) => {
    controllerRef.current?.rotateEarthBy(dx, dy);
  }, []);

  const handleSatelliteRotate = useCallback((dx: number, dy: number) => {
    controllerRef.current?.rotateSatelliteBy(dx, dy);
  }, []);

  const handleTimeChange = useCallback((nextHours: number) => {
    controllerRef.current?.setTimeHours(nextHours);
    setTimeHours(nextHours);
  }, []);

  const handleSatelliteMove = useCallback(
    (deltaHours: number) => {
      const base = controllerRef.current ? controllerRef.current.getTimeHours() : timeHours;
      let next = (base + deltaHours) % CONJUNCTION_HOUR;
      if (next < 0) next += CONJUNCTION_HOUR;
      controllerRef.current?.setTimeHours(next);
      setTimeHours(next);
    },
    [timeHours]
  );

  const handleRequestSatelliteView = useCallback(() => {
    navigateTo('satellites');
  }, [navigateTo]);

  const handleReplayDebrisSim = useCallback(() => {
    controllerRef.current?.resetDebrisSim();
    setDebrisSimSec(0);
    setDebrisSimPlaying(true);
    if (debrisSimSpeed === 0) {
      setDebrisSimSpeed(1);
    }
  }, [debrisSimSpeed]);

  const handleScrubDebrisSim = useCallback((sec: number) => {
    setDebrisSimSec(sec);
    controllerRef.current?.setDebrisSimSec(sec);
  }, []);

  const handleRegisterSpeedUpdater = useCallback((updater: SpeedOverlayUpdater | undefined) => {
    speedUpdaterRef.current = updater;
  }, []);

  const verdictColor =
    decision.key === 'stay'
      ? 'text-[var(--sat)]'
      : decision.key === 'escalate' || decision.key === 'move'
        ? 'text-[var(--deb)]'
        : 'text-[var(--sun)]';

  const parsedPc = parseFloat(pcRaw);
  const pcFormatted = Number.isFinite(parsedPc) ? parsedPc.toExponential(1) : pcRaw;
  const pcHigh = Number.isFinite(parsedPc) && parsedPc >= ACTION_PC_THRESHOLD;
  const hoursRemaining = Math.max(0, CONJUNCTION_HOUR - timeHours);

  const assumptionsCard = (
    <div
      data-ui-panel
      className="w-full rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[1.05rem] font-semibold leading-[1.25] text-[var(--ink)]">
          Assumptions
        </h2>
        <button
          type="button"
          onClick={() => setAssumptionsCollapsed((c) => !c)}
          aria-expanded={!assumptionsCollapsed}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--line)]/45 bg-[var(--well)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--dim)] transition-colors hover:border-[var(--sun)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
        >
          {assumptionsCollapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          {assumptionsCollapsed ? 'Show' : 'Hide'}
        </button>
      </div>
      <AnimatedPanel open={!assumptionsCollapsed} durationMs={220}>
        <p className="mt-2.5 text-[11px] leading-[1.65] text-[var(--dim)]">
          The action threshold is 10⁻⁴, and agencies differ. At least 2 hours must remain between the radar update and the upload deadline. Orbit height and burn size are exaggerated on screen. The tool advises and a person decides.
        </p>
      </AnimatedPanel>
    </div>
  );

  const hideScene = route.page === 'homepage' || route.page === 'dashboard';

  return (
    <div
      className={`relative w-full overflow-x-clip ${
        route.page === 'dashboard'
          ? 'h-[100svh] overflow-hidden bg-[#03030d]'
          : route.page === 'homepage'
            ? 'min-h-screen bg-[#03030d]'
            : 'min-h-screen bg-[#03030d]'
      }`}
    >
      {/* Loading screen with falling-from-space re-entry illusion */}
      <LoadingScreen
        visible={showLoader}
        progress={loadProgress}
        ready={texturesReady}
        onEnter={() => setShowLoader(false)}
      />

      {/* Persistent full-viewport WebGL 3D background with deep blue-purple-magenta nebula */}
      <div
        ref={mountRef}
        data-testid="scene-container"
        aria-hidden={hideScene}
        className={`fixed inset-0 h-full w-full z-0 ${
          hideScene ? 'invisible pointer-events-none' : ''
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 20% 74%, rgba(0, 82, 255, 0.22) 0%, rgba(3, 3, 13, 0) 48%), radial-gradient(ellipse at 52% 48%, rgba(75, 0, 130, 0.16) 0%, rgba(3, 3, 13, 0) 52%), radial-gradient(ellipse at 82% 24%, rgba(255, 0, 85, 0.16) 0%, rgba(3, 3, 13, 0) 44%), #03030d',
        }}
      />

      {/* Dashboard-only static background photo filling the full viewport */}
      {route.page === 'dashboard' && (
        <div
          data-testid="dashboard-bg"
          aria-hidden="true"
          className="og-bg-fade fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: `url(${DASHBOARD_BG_URL})` }}
        />
      )}

      {/* Sleek single-row 6-item floating horizontal pill navigation bar */}
      <Sidebar activeNav={route.nav} onNavigate={navigateTo} />

      {/* Persistent presentation stopwatch (visible only on Live Tracking, keeps running across pages) */}
      <TimerPill visible={route.page === 'tracking'} />

      {/* Full-width main content area cleanly below the floating top navigation bar */}
      <main
        className={`relative z-10 w-full max-w-none px-4 sm:px-6 lg:px-7 pointer-events-none ${
          route.page === 'dashboard' ? 'pt-[64px] lg:pt-[74px] h-full' : 'pt-[64px] lg:pt-[74px]'
        }`}
      >
        <div
          key={route.page}
          className={route.page === 'dashboard' ? 'h-full og-page-enter' : 'og-page-enter'}
        >
        {/* PAGE 1: Homepage */}
        {route.page === 'homepage' && (
          <>
            <section className="pt-2 pb-6">
              <div
                data-ui-panel
                data-testid="mission-team-card"
                className="pointer-events-auto flex min-h-[calc(100svh-104px)] w-full flex-col items-center justify-center rounded-3xl border border-[#7a00b8]/70 bg-[#0b0820] px-8 py-14 text-center shadow-[0_0_34px_rgba(122,0,184,0.28),0_0_16px_rgba(255,0,85,0.16)] sm:px-14"
              >
                <p className="text-base sm:text-lg font-semibold tracking-wide bg-gradient-to-r from-[#5ca8ff] via-[#d275ff] to-[#ff4d88] bg-clip-text text-transparent mb-4">
                  Mission team
                </p>
                <h1 className="text-[clamp(2.8rem,7vw,5.4rem)] font-bold leading-[1.04] tracking-[-0.03em] text-[var(--ink)]">
                  {TEAM_INFO.teamName}
                </h1>
                <p className="mt-6 max-w-2xl text-lg sm:text-2xl font-medium leading-[1.5] text-[var(--dim)]">
                  Meghna-Sat 1 Conjunction Decision Simulator
                </p>
              </div>
            </section>

            <div className="-mx-4 sm:-mx-6 lg:-mx-7">
              <HomepageStorySections reducedMotion={reducedMotion} />
            </div>
          </>
        )}

        {/* PAGE 2: Dashboard */}
        {route.page === 'dashboard' && (
          <div
            data-testid="dashboard-screen"
            className="flex h-full w-full items-center justify-center overflow-hidden pb-6 pt-2 lg:py-8"
          >
            <div className="pointer-events-auto grid w-full max-w-[1040px] grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-5 lg:gap-6">
              <div
                data-ui-panel
                data-testid="kpi-pc"
                className="og-panel-enter og-stagger-1 flex min-h-[clamp(6.4rem,17svh,11rem)] flex-col items-center justify-center rounded-2xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-4 py-4 text-center sm:px-6 sm:py-6 lg:px-8 lg:py-8"
              >
                <p className="text-[clamp(0.75rem,1.25vw,1rem)] text-[var(--dim)]">Current Pc</p>
                <p
                  className={`mt-1.5 font-mono-num text-[clamp(1.2rem,2.3vw,2.05rem)] font-bold leading-tight ${
                    pcHigh ? 'text-[var(--deb)]' : 'text-[var(--sat)]'
                  }`}
                >
                  {pcFormatted}
                </p>
              </div>

              <div
                data-ui-panel
                data-testid="kpi-miss"
                className="og-panel-enter og-stagger-2 flex min-h-[clamp(6.4rem,17svh,11rem)] flex-col items-center justify-center rounded-2xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-4 py-4 text-center sm:px-6 sm:py-6 lg:px-8 lg:py-8"
              >
                <p className="text-[clamp(0.75rem,1.25vw,1rem)] text-[var(--dim)]">Miss distance</p>
                <p className="mt-1.5 font-mono-num text-[clamp(1.2rem,2.3vw,2.05rem)] font-bold leading-tight text-[var(--ink)]">
                  {missDistanceM} m
                </p>
              </div>

              <div
                data-ui-panel
                data-testid="kpi-sigma"
                className="og-panel-enter og-stagger-3 flex min-h-[clamp(6.4rem,17svh,11rem)] flex-col items-center justify-center rounded-2xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-4 py-4 text-center sm:px-6 sm:py-6 lg:px-8 lg:py-8"
              >
                <p className="text-[clamp(0.75rem,1.25vw,1rem)] text-[var(--dim)]">Uncertainty (1σ)</p>
                <p className="mt-1.5 font-mono-num text-[clamp(1.2rem,2.3vw,2.05rem)] font-bold leading-tight text-[var(--ink)]">
                  {sigmaM} m
                </p>
              </div>

              <div
                data-ui-panel
                data-testid="kpi-hours"
                className="og-panel-enter og-stagger-4 flex min-h-[clamp(6.4rem,17svh,11rem)] flex-col items-center justify-center rounded-2xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-4 py-4 text-center sm:px-6 sm:py-6 lg:px-8 lg:py-8"
              >
                <p className="text-[clamp(0.75rem,1.25vw,1rem)] text-[var(--dim)]">Closest approach</p>
                <p className="mt-1.5 font-mono-num text-[clamp(1.2rem,2.3vw,2.05rem)] font-bold leading-tight text-[var(--sun)]">
                  {hoursRemaining.toFixed(1)} h
                </p>
              </div>

              <div
                data-ui-panel
                data-testid="kpi-deadline"
                className="og-panel-enter og-stagger-5 flex min-h-[clamp(6.4rem,17svh,11rem)] flex-col items-center justify-center rounded-2xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-4 py-4 text-center sm:px-6 sm:py-6 lg:px-8 lg:py-8"
              >
                <p className="text-[clamp(0.75rem,1.25vw,1rem)] text-[var(--dim)]">Upload deadline</p>
                <p className="mt-1.5 font-mono-num text-[clamp(1.2rem,2.3vw,2.05rem)] font-bold leading-tight text-[var(--ink)]">
                  Hour {deadlineHour}
                </p>
              </div>

              <div
                data-ui-panel
                data-testid="kpi-verdict"
                className="og-panel-enter og-stagger-6 flex min-h-[clamp(6.4rem,17svh,11rem)] flex-col items-center justify-center rounded-2xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-4 py-4 text-center sm:px-6 sm:py-6 lg:px-8 lg:py-8"
              >
                <p className="text-[clamp(0.75rem,1.25vw,1rem)] text-[var(--dim)]">Verdict</p>
                <p
                  data-testid="dashboard-verdict"
                  className={`mt-1.5 text-[clamp(1.05rem,2.05vw,1.85rem)] font-bold leading-tight ${verdictColor}`}
                >
                  {decision.verdict}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* PAGE 3: Satellites (Onboard Chase POV with ego-motion cues) */}
        {route.page === 'satellites' && (
          <SatellitesPage
            missDistanceM={missDistanceM}
            sigmaM={sigmaM}
            timeHours={timeHours}
            burnPreview={burnPreview}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            satelliteSpeed={satelliteSpeed}
            onSpeedChange={handleSpeedChange}
            onToggleBurn={() => setBurnPreview((b) => !b)}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetView={handleResetView}
          />
        )}

        {/* PAGE 4: Live Tracking */}
        {route.page === 'tracking' && (
          <section
            data-section-index="0"
            className="min-h-[calc(100svh-76px)] flex flex-col justify-between pt-2 pb-16 lg:pb-5"
          >
            <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
              <div
                data-ui-panel
                data-testid="simulation-notice"
                className="og-pill-enter og-stagger-1 inline-flex items-center gap-2 rounded-xl border border-[var(--sun)]/50 bg-[var(--panel-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--sun)]"
              >
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Simulation
              </div>

              <div
                data-ui-panel
                data-testid="tracking-time-remaining"
                className="og-pill-enter og-stagger-2 inline-flex items-center gap-2 rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-3 py-1.5 text-xs text-[var(--ink)] font-mono-num"
              >
                <span className="text-[var(--dim)] font-sans">Time remaining:</span>
                <strong>{hoursRemaining.toFixed(1)} h</strong>
              </div>
            </div>

            <div className="pointer-events-auto mt-auto pt-4 flex flex-col gap-3">
              <ViewportControls
                mode={effectiveMode}
                onModeChange={handleModeChange}
                burnPreview={burnPreview}
                onToggleBurn={() => setBurnPreview((b) => !b)}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                satelliteSpeed={satelliteSpeed}
                onSpeedChange={handleSpeedChange}
                timeHours={timeHours}
                onTimeChange={handleTimeChange}
                radarHour={radarHour}
                deadlineHour={deadlineHour}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onResetView={handleResetView}
                collapsed={dockCollapsed}
                onToggleCollapse={() => setDockCollapsed((c) => !c)}
              />
              <OrbitJoystick
                cameraMode={effectiveMode}
                onRequestSatelliteView={handleRequestSatelliteView}
                onEarthRotate={handleEarthRotate}
                onSatelliteRotate={handleSatelliteRotate}
                onSatelliteMove={handleSatelliteMove}
              />
            </div>
          </section>
        )}

        {/* PAGE 3: Debris Simulation (Earth, satellite & debris only; Visionary View; Check Speed; timeline scrubber) */}
        {route.page === 'debris-sim' && (
          <DebrisSimPage
            simSec={debrisSimSec}
            simSpeed={debrisSimSpeed}
            isPlaying={debrisSimPlaying}
            visionaryMode={visionaryMode}
            speedCheckMode={speedCheckMode}
            onToggleVisionary={() => setVisionaryMode((v) => !v)}
            onToggleSpeedCheck={() => setSpeedCheckMode((s) => !s)}
            onRegisterSpeedUpdater={handleRegisterSpeedUpdater}
            onTogglePlay={() => setDebrisSimPlaying((p) => !p)}
            onSpeedChange={(spd) => {
              setDebrisSimSpeed(spd);
              if (spd > 0) setDebrisSimPlaying(true);
            }}
            onScrub={handleScrubDebrisSim}
            onScrubStart={() => setDebrisScrubbing(true)}
            onScrubEnd={() => setDebrisScrubbing(false)}
            onReplay={handleReplayDebrisSim}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetView={handleResetView}
          />
        )}

        {/* PAGE 6: Data & Analytics */}
        {route.page === 'analytics' && (
          <EncounterSection
            missDistanceM={missDistanceM}
            sigmaM={sigmaM}
            onMissChange={setMissDistanceM}
            onSigmaChange={setSigmaM}
            radarHour={radarHour}
            deadlineHour={deadlineHour}
            currentHour={timeHours}
            floodMapping={floodMapping}
            assumptionsSlot={assumptionsCard}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetView={handleResetView}
          />
        )}
        </div>
      </main>
    </div>
  );
}
