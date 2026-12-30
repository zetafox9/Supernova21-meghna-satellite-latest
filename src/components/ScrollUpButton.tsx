import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { AnimatedPanel } from './AnimatedPanel';

interface ScrollUpButtonProps {
  visible?: boolean;
  onClick?: () => void;
  testId?: string;
}

export function ScrollUpButton({
  visible: forcedVisible = false,
  onClick,
  testId = 'scroll-up-btn',
}: ScrollUpButtonProps) {
  const [scrolledDown, setScrolledDown] = useState(false);

  useEffect(() => {
    const check = () => {
      setScrolledDown(window.scrollY > window.innerHeight * 0.4);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check, { passive: true });
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  const handleClick = () => {
    if (onClick) {
      onClick();
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <AnimatedPanel
      open={scrolledDown || forcedVisible}
      enterClass="og-drawer-up-enter"
      exitClass="og-drawer-up-exit"
      durationMs={230}
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-30"
    >
      <button
        type="button"
        data-testid={testId}
        onClick={handleClick}
        aria-label="Scroll up to 3D view"
        className="floating-control-pill pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#7a00b8]/60 px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[#ff0055] hover:text-white active:scale-[0.97] cursor-pointer"
      >
        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        Scroll up
      </button>
    </AnimatedPanel>
  );
}
