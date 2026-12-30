import { useEffect, useState, type ReactNode } from 'react';

interface AnimatedPanelProps {
  open: boolean;
  children: ReactNode;
  className?: string;
  enterClass?: string;
  exitClass?: string;
  durationMs?: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.classList.contains('og-reduced-motion')) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Hardware-accelerated enter/exit wrapper that keeps panels mounted while
 * compositor-only CSS keyframes (`transform` + `opacity`) finish exiting.
 */
export function AnimatedPanel({
  open,
  children,
  className = '',
  enterClass = 'og-panel-enter',
  exitClass = 'og-panel-exit',
  durationMs = 240,
}: AnimatedPanelProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }

    if (!rendered) return;

    if (prefersReducedMotion()) {
      setRendered(false);
      setClosing(false);
      return;
    }

    setClosing(true);
    const id = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, durationMs);

    return () => {
      window.clearTimeout(id);
    };
  }, [open, rendered, durationMs]);

  if (!rendered) return null;

  return (
    <div
      data-panel-state={closing ? 'closing' : 'open'}
      aria-hidden={closing || undefined}
      className={`${closing ? `${exitClass} pointer-events-none` : enterClass} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
