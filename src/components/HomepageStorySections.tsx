import { useEffect, useRef } from 'react';

interface HomepageStorySectionsProps {
  reducedMotion: boolean;
}

const LINK_CLASS =
  'text-[#d688ff] underline decoration-[#ff0055]/65 underline-offset-4 transition-colors hover:text-[#ff92b8] hover:decoration-[#ff0055]';

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      {children}
    </a>
  );
}

const SECTIONS = [
  {
    id: 'orbital-grid',
    title: 'The Orbital Grid',
    image: `${import.meta.env.BASE_URL}assets/aistudio/image_ff1bb33a.png`,
    body: (
      <>
        Above the atmosphere, thousands of artificial satellites and fragments move along locked orbital tracks at roughly 7.5 km/s in Low Earth Orbit—about ten times faster than a rifle bullet—where forward speed and Earth&apos;s gravity hold every object in constant motion. NASA satellites serve as continuous global observers for weather, communications, and science, yet that same orbital highway carries growing debris risks that demand disciplined tracking rather than panic. For deeper visual context on NASA missions and archival footage, NASA maintains the{' '}
        <ExternalLink href="https://plus.nasa.gov/topics/documentaries/">NASA+ Documentaries</ExternalLink> hub.
      </>
    ),
    note: null as string | null,
  },
  {
    id: 'uncertainty-conjunctions',
    title: 'Uncertainty & Conjunctions',
    image: `${import.meta.env.BASE_URL}assets/aistudio/image_9048fa01.png`,
    body: (
      <>
        When NASA and orbital analysts track two objects nearing each other, they issue a Conjunction Data Message (CDM) containing the Time of Closest Approach (TCA), predicted miss distance, position uncertainty (± meters), and collision probability (Pc). A 420-meter predicted miss means very little on its own if the combined uncertainty bubble is ±650 meters, because the error margins still overlap. Agencies such as NASA typically begin maneuver planning only when Pc crosses 1 in 10,000 (10⁻⁴), while waiting to see whether fresh radar passes shrink uncertainty before the burn upload deadline. Early orbital history and NASA&apos;s foundational satellite work are also preserved in the restored 1970 film{' '}
        <ExternalLink href="https://www.youtube.com/watch?v=yQpcn_aYn6s">Space Down to Earth on YouTube</ExternalLink>.
      </>
    ),
    note: null as string | null,
  },
  {
    id: 'trade-off-cdm-2026-884',
    title: 'The Trade-Off — CDM-2026-884',
    image: `${import.meta.env.BASE_URL}assets/aistudio/image_d61abe29.png`,
    body: (
      <>
        Inside the 3rd BSCF National Astronomy Camp-26 Secondary Starter Pack, case CDM-2026-884 turns those trade-offs into a live decision test around Meghna-Sat 1 (an active Earth-observation satellite at 540 km altitude) and uncontrollable rocket fragment SL-16 DEB (~0.4 m). With TCA at 26 hours, a 420-meter predicted miss against ±650-meter uncertainty, Pc = 8.5 × 10⁻⁴ (roughly 1 in 1,175—above NASA&apos;s threshold), only 18% fuel left, a burn upload deadline 12 hours before TCA (14 hours from now), and a coastal flood-mapping pass over southern Bangladesh in 18 hours, every avoidance burn (ΔV) costs roughly two months of mission life. Fresh radar arriving in 5 hours could change the picture, which is why NASA&apos;s{' '}
        <ExternalLink href="https://www.nasa.gov/general/what-is-a-satellite/">What Is a Satellite? guide</ExternalLink>{' '}
        and PBS NOVA&apos;s{' '}
        <ExternalLink href="https://www.youtube.com/watch?v=aU0GhTmZhrs">
          Earth from Space (produced in consultation with NASA)
        </ExternalLink>{' '}
        pair so naturally with orbital-monitoring storytelling.
      </>
    ),
    note: 'Note: 8.5 × 10⁻⁴ is the official CDM value from the case. The Data & Analytics slider result is a simplified estimate and can differ.',
  },
  {
    id: 'limits-orbital-view',
    title: 'Limits & The Orbital View',
    image: `${import.meta.env.BASE_URL}assets/aistudio/image_ce0fb9fa.png`,
    body: (
      <>
        Even strong decision tools carry explicit boundaries—much like the solar-storm worked example in the starter pack that notes uniform-impact assumptions and missing local magnetometer data—so every alert needs clear risk gauges, countdowns, and next checks. From roughly 250 miles up, NASA and its orbital partners continue capturing the planet&apos;s shifting coastlines, storms, and day-night cycles; high-resolution reference visuals can be explored in NASA&apos;s{' '}
        <ExternalLink href="https://science.nasa.gov/svs/hd-earth-views-from-space/">
          HD Earth Views from Space
        </ExternalLink>{' '}
        archive or streamed via{' '}
        <ExternalLink href="https://plus.nasa.gov/video/earth-from-space-in-4k/">
          Earth from Space in 4K on NASA+
        </ExternalLink>
        .
      </>
    ),
    note: null as string | null,
  },
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

export function HomepageStorySections({ reducedMotion }: HomepageStorySectionsProps) {
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const contentRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const applyImmediate = () => {
      for (const el of contentRefs.current) {
        if (!el) continue;
        el.style.opacity = '1';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    if (reducedMotion) {
      applyImmediate();
      return;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const vh = window.innerHeight || 1;
      for (let i = 0; i < sectionRefs.current.length; i += 1) {
        const sec = sectionRefs.current[i];
        const content = contentRefs.current[i];
        if (!sec || !content) continue;
        const rect = sec.getBoundingClientRect();
        // Enter: as top goes from vh -> 0.15*vh, fade & rise smoothly in
        const enter = smoothstep((vh - rect.top) / (vh * 0.72));
        // Exit: as bottom goes from vh*0.95 -> vh*0.18, fade & lift smoothly out
        const exit = smoothstep((rect.bottom - vh * 0.16) / (vh * 0.62));
        const visibility = enter * exit;
        const yOffset = enter < 1 ? (1 - enter) * 38 : (1 - exit) * -28;
        content.style.opacity = visibility.toFixed(3);
        content.style.transform = `translate3d(0, ${yOffset.toFixed(2)}px, 0)`;
      }
    };

    const onScrollOrResize = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [reducedMotion]);

  return (
    <div className="pointer-events-auto flex flex-col">
      {SECTIONS.map((sec, idx) => (
        <section
          key={sec.id}
          id={sec.id}
          ref={(el) => {
            sectionRefs.current[idx] = el;
          }}
          data-testid={`story-section-${idx + 1}`}
          className="relative min-h-[150svh] w-full overflow-x-clip bg-[#040310]"
        >
          {/* Full-bleed background photo + dark readability overlay */}
          <div
            aria-hidden="true"
            className="sticky top-0 h-[100svh] w-full overflow-hidden"
          >
            <img
              src={sec.image}
              alt=""
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(4, 3, 16, 0.8) 0%, rgba(12, 6, 30, 0.62) 48%, rgba(4, 3, 16, 0.86) 100%)',
              }}
            />
          </div>

          {/* Sticky centered reading block pulled cleanly over the sticky background photo */}
          <div className="pointer-events-none sticky top-0 z-10 -mt-[100svh] flex min-h-[100svh] w-full items-center justify-center px-6 py-20 sm:px-10 lg:px-12">
            <div
              ref={(el) => {
                contentRefs.current[idx] = el;
              }}
              data-testid={`story-content-${idx + 1}`}
              style={{
                opacity: reducedMotion ? 1 : 0,
                transform: reducedMotion ? 'translate3d(0, 0, 0)' : 'translate3d(0, 38px, 0)',
                willChange: reducedMotion ? 'auto' : 'opacity, transform',
              }}
              className="pointer-events-auto max-w-[740px] rounded-3xl border border-[#7a00b8]/70 bg-[#0b0820]/90 p-7 sm:p-10 shadow-[0_0_28px_rgba(122,0,184,0.22),0_0_12px_rgba(255,0,85,0.12)]"
            >
              <h2 className="text-[clamp(1.75rem,3.4vw,2.6rem)] font-bold leading-[1.12] tracking-[-0.02em] text-[var(--ink)]">
                {sec.title}
              </h2>
              <p className="mt-5 text-[15px] sm:text-base leading-[1.78] text-[#efe8f8]">
                {sec.body}
              </p>
              {sec.note && (
                <p className="mt-5 border-t border-[#7a00b8]/55 pt-4 text-xs leading-[1.65] text-[#d6bdd8]">
                  {sec.note}
                </p>
              )}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
