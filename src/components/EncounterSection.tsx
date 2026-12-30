import { useState } from 'react';
import { ArrowDown, ChevronDown, ChevronUp, Minus, Plus, RotateCcw } from 'lucide-react';
import { estimateCollisionProbability } from '../lib/orbital';
import { AnalyticsCharts } from './AnalyticsCharts';
import { ScrollUpButton } from './ScrollUpButton';
import { AnimatedPanel } from './AnimatedPanel';

interface EncounterSectionProps {
  missDistanceM: number;
  sigmaM: number;
  onMissChange: (value: number) => void;
  onSigmaChange: (value: number) => void;
  radarHour: number;
  deadlineHour: number;
  currentHour: number;
  floodMapping: boolean;
  assumptionsSlot?: React.ReactNode;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onResetView?: () => void;
}

export function EncounterSection({
  missDistanceM,
  sigmaM,
  onMissChange,
  onSigmaChange,
  radarHour,
  deadlineHour,
  currentHour,
  floodMapping,
  assumptionsSlot,
  onZoomIn,
  onZoomOut,
  onResetView,
}: EncounterSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showScrollUp, setShowScrollUp] = useState(false);
  const estimate = estimateCollisionProbability(missDistanceM, sigmaM);

  const scrollToDetails = () => {
    setShowScrollUp(true);
    document.getElementById('analytics-details')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollBackUp = () => {
    setShowScrollUp(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section
      id="uncertainty"
      data-section-index="1"
      className="w-full"
    >
      {/* Large full-screen 3D encounter free view beside the Explore menu */}
      <div
        data-free-view-zone
        data-testid="analytics-free-view"
        style={{ touchAction: 'none' }}
        className="pointer-events-auto relative flex h-[calc(100svh-128px)] min-h-[380px] w-full flex-col justify-between pt-2 pb-2"
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div
            data-ui-panel
            className="og-pill-enter og-stagger-1 rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] px-3.5 py-2"
          >
            <p className="text-xs font-semibold text-[var(--ink)] leading-tight">
              Meghna-Sat 1 · SL-16 DEB · 1σ, 2σ &amp; 3σ shells
            </p>
            <p className="text-[10.5px] text-[var(--dim)]">
              Drag to rotate · Right-drag or Shift+drag to pan · Scroll or pinch to zoom
            </p>
          </div>

          <div
            data-ui-panel
            className="og-pill-enter og-stagger-2 flex items-center gap-1.5 rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] p-1.5"
          >
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Zoom out"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--sun)] cursor-pointer"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Zoom in"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--sun)] cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onResetView}
              aria-label="Reset camera view"
              title="Reset view"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--line)]/50 bg-[var(--well)] text-[var(--ink)] hover:border-[var(--sun)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Visible swipe-safe strip below the 3D view for phones & desktop jump button */}
      <div
        data-testid="analytics-swipe-strip"
        style={{ touchAction: 'pan-y' }}
        className="pointer-events-auto flex min-h-[72px] w-full items-center justify-center py-3"
      >
        <button
          type="button"
          onClick={scrollToDetails}
          data-testid="analytics-scroll-btn"
          className="floating-control-pill inline-flex items-center gap-2 rounded-full border border-[#7a00b8]/55 px-5 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[#ff0055] hover:text-white cursor-pointer"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          Scroll for details
        </button>
      </div>

      {/* Existing labels, sliders, charts, and panels below the free view */}
      <div
        id="analytics-details"
        className="pointer-events-auto -mx-4 sm:-mx-6 lg:-mx-7 border-t border-[#7a00b8]/40 bg-[#040310] px-4 sm:px-6 lg:px-7 pt-10 pb-24 space-y-5"
      >
        <div>
          <h1 className="text-xl font-bold text-[var(--ink)]">Data &amp; Analytics</h1>
          <p className="text-xs text-[var(--dim)]">
            Move the sliders to recalculate collision probability and update every chart live.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-4 items-start">
          <div className="space-y-4">
            <div
              data-ui-panel
              className="w-full rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[1.05rem] font-semibold leading-[1.25] tracking-[-0.015em] text-[var(--ink)] [text-wrap:balance]">
                  A near miss is only as good as its error bar
                </h2>
                <button
                  type="button"
                  onClick={() => setCollapsed((c) => !c)}
                  aria-expanded={!collapsed}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--line)]/45 bg-[var(--well)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--dim)] transition-colors hover:border-[var(--sun)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
                >
                  {collapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
                  {collapsed ? 'Show' : 'Hide'}
                </button>
              </div>

              <AnimatedPanel open={!collapsed} durationMs={220}>
                <div className="mt-3">
                  <p className="text-[11.5px] leading-[1.6] text-[var(--dim)] mb-3.5">
                    Widen or narrow the position uncertainty and watch the 1σ, 2σ, and 3σ shells and estimated collision risk shift in real time.
                  </p>

                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="flex items-baseline justify-between text-xs text-[var(--ink)]">
                        <span>Miss distance</span>
                        <span data-testid="miss-value" className="font-mono-num font-semibold text-[var(--sun)]">
                          {missDistanceM} m
                        </span>
                      </span>
                      <input
                        id="miss-distance-input"
                        type="range"
                        min={0}
                        max={2000}
                        step={10}
                        value={missDistanceM}
                        onChange={(e) => onMissChange(Number(e.target.value))}
                        className="og-range"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="flex items-baseline justify-between text-xs text-[var(--ink)]">
                        <span>Uncertainty (1σ)</span>
                        <span data-testid="sigma-value" className="font-mono-num font-semibold text-[var(--sun)]">
                          {sigmaM} m
                        </span>
                      </span>
                      <input
                        id="sigma-input"
                        type="range"
                        min={20}
                        max={1500}
                        step={10}
                        value={sigmaM}
                        onChange={(e) => onSigmaChange(Number(e.target.value))}
                        className="og-range"
                      />
                    </label>
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-[var(--line-soft)] space-y-1.5">
                    <p data-testid="pc-readout" className="text-[11.5px] font-medium leading-[1.55] text-[var(--ink)] font-mono-num">
                      Estimated Pc: {estimate.pc.toExponential(1)} ·{' '}
                      <span className={estimate.aboveThreshold ? 'text-[var(--deb)]' : 'text-[var(--sat)]'}>
                        {estimate.aboveThreshold ? 'Above 10⁻⁴ threshold' : 'Below 10⁻⁴ threshold'}
                      </span>
                    </p>
                    <p data-testid="hits-readout" className="text-[11px] leading-[1.55] text-[var(--dim)] font-mono-num">
                      About {estimate.hitsPerTenThousand.toLocaleString()} of 10,000 identical passes end in a collision.
                    </p>
                  </div>

                  <p className="mt-3 text-[10.5px] leading-[1.6] text-[var(--dim)]">
                    Illustration only: assumes a circular error and a 10 m combined size. Operations use the official Pc in the Conjunction Data Message (CDM).
                  </p>
                </div>
              </AnimatedPanel>
            </div>

            {assumptionsSlot}
          </div>

          <AnalyticsCharts
            missDistanceM={missDistanceM}
            sigmaM={sigmaM}
            radarHour={radarHour}
            deadlineHour={deadlineHour}
            currentHour={currentHour}
            floodMapping={floodMapping}
          />
        </div>
      </div>

      <ScrollUpButton
        visible={showScrollUp}
        onClick={scrollBackUp}
        testId="analytics-scroll-up-btn"
      />
    </section>
  );
}
