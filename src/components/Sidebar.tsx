import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Flame,
  LayoutGrid,
  Radar,
  Satellite,
  Users,
} from 'lucide-react';
import { NavTarget, routeToHash } from '../lib/orbital';
import { AnimatedPanel } from './AnimatedPanel';

interface SidebarProps {
  activeNav: NavTarget;
  onNavigate: (target: NavTarget) => void;
}

interface NavItem {
  id: NavTarget;
  label: string;
  icon: typeof LayoutGrid;
}

// Exact requested navigation order:
// 1. Live Tracking, 2. Satellites, 3. Debris Simulation,
// 4. Data & Analytics, 5. Dashboard, 6. Team (renamed from Homepage)
const NAV_ITEMS: NavItem[] = [
  { id: 'tracking', label: 'Live Tracking', icon: Radar },
  { id: 'satellites', label: 'Satellites', icon: Satellite },
  { id: 'debris-sim', label: 'Debris Simulation', icon: Flame },
  { id: 'analytics', label: 'Data & Analytics', icon: BarChart3 },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'homepage', label: 'Team', icon: Users },
];

export function Sidebar({ activeNav, onNavigate }: SidebarProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Partial<Record<NavTarget, HTMLAnchorElement | null>>>({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollIndicators = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft < maxScroll - 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollIndicators();
    el.addEventListener('scroll', updateScrollIndicators, { passive: true });
    window.addEventListener('resize', updateScrollIndicators, { passive: true });

    const ro = new ResizeObserver(() => {
      updateScrollIndicators();
    });
    ro.observe(el);

    return () => {
      el.removeEventListener('scroll', updateScrollIndicators);
      window.removeEventListener('resize', updateScrollIndicators);
      ro.disconnect();
    };
  }, [updateScrollIndicators]);

  // Smoothly scroll the active tab cleanly into view whenever activeNav changes
  useEffect(() => {
    const targetEl = itemRefs.current[activeNav];
    const container = scrollRef.current;
    if (!targetEl || !container) return;

    const maxScroll = container.scrollWidth - container.clientWidth;
    if (maxScroll <= 2) return;

    targetEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    const id = window.setTimeout(updateScrollIndicators, 320);
    return () => window.clearTimeout(id);
  }, [activeNav, updateScrollIndicators]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.55));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3 sm:px-5 lg:px-6">
      <nav
        data-ui-panel
        aria-label="Primary navigation"
        className="top-nav-pill pointer-events-auto relative flex w-full max-w-[1140px] items-center overflow-hidden rounded-full"
      >
        {/* Scrollable inner pill row */}
        <div
          ref={scrollRef}
          data-testid="nav-scroll-container"
          className="no-scrollbar flex w-full items-center justify-between gap-1.5 overflow-x-auto scroll-smooth px-2.5 py-1.5 sm:gap-2 sm:px-3.5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;

            return (
              <a
                key={item.id}
                ref={(node) => {
                  itemRefs.current[item.id] = node;
                }}
                href={routeToHash(item.id)}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                  e.currentTarget.scrollIntoView({
                    behavior: 'smooth',
                    inline: 'center',
                    block: 'nearest',
                  });
                }}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`nav-${item.id}`}
                className={`group relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-medium transition-all duration-200 sm:px-4 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#0052ff]/22 via-[#7a00b8]/22 to-[#ff0055]/20 text-white'
                    : 'text-[#e3d7f4]/80 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors duration-200 ${
                    isActive
                      ? 'text-[#ff6fa0]'
                      : 'text-[#b7a5d4] group-hover:text-[#c77dff]'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>

                {/* Glowing electric blue -> royal purple -> neon magenta underline */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="og-gradient-underline og-nav-underline pointer-events-none absolute inset-x-2 bottom-0 h-[2.5px] rounded-full"
                  />
                )}
              </a>
            );
          })}
        </div>

        {/* Left gradient fade mask + subtle circular scroll button when scrolled right */}
        <AnimatedPanel
          open={canScrollLeft}
          enterClass="og-fade-enter"
          exitClass="og-fade-exit"
          durationMs={180}
          className="pointer-events-none absolute inset-y-0 left-0 flex items-center"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-16 rounded-l-full bg-gradient-to-r from-[#060514] via-[#060514]/90 to-transparent"
          />
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            aria-label="Scroll navigation left"
            data-testid="nav-scroll-left"
            className="pointer-events-auto relative left-1.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#7a00b8]/65 bg-[#0c0824]/95 text-[#f0e6ff] shadow-[0_0_12px_rgba(6,5,20,0.92)] transition-colors hover:border-[#ff0055] hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </AnimatedPanel>

        {/* Right gradient fade mask + subtle circular scroll button when overflow exists to the right */}
        <AnimatedPanel
          open={canScrollRight}
          enterClass="og-fade-enter"
          exitClass="og-fade-exit"
          durationMs={180}
          className="pointer-events-none absolute inset-y-0 right-0 flex items-center"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-16 rounded-r-full bg-gradient-to-l from-[#060514] via-[#060514]/90 to-transparent"
          />
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            aria-label="Scroll navigation right"
            data-testid="nav-scroll-right"
            className="pointer-events-auto relative right-1.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#7a00b8]/65 bg-[#0c0824]/95 text-[#f0e6ff] shadow-[0_0_12px_rgba(6,5,20,0.92)] transition-colors hover:border-[#ff0055] hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </AnimatedPanel>
      </nav>
    </header>
  );
}
