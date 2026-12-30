import type { CSSProperties } from 'react';

interface LoadingScreenProps {
  visible: boolean;
  progress: number;
  ready: boolean;
  onEnter: () => void;
}

const HORIZON_BG_URL = `${import.meta.env.BASE_URL}assets/aistudio/image_86f726e6.png`;
const CAMP_LOGO_URL = `${import.meta.env.BASE_URL}assets/aistudio/bscf_camp26_logo.png`;

// Deterministic upward-rushing vertical speed streaks (stars, wind lines & plasma trails)
function seeded(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const SPEED_STREAKS = Array.from({ length: 58 }, (_, i) => {
  const r1 = seeded(i * 3.1 + 0.7);
  const r2 = seeded(i * 7.3 + 2.1);
  const r3 = seeded(i * 11.9 + 4.3);
  const isPlasma = i % 7 === 0;
  const isWarm = i % 11 === 0;
  const palette = isWarm
    ? 'linear-gradient(180deg, #fff6e0 0%, rgba(255,155,70,0.85) 38%, rgba(255,0,85,0) 100%)'
    : isPlasma
      ? 'linear-gradient(180deg, #ff5ca8 0%, rgba(122,0,184,0.85) 45%, rgba(0,82,255,0) 100%)'
      : i % 3 === 0
        ? 'linear-gradient(180deg, #b8dcff 0%, rgba(0,82,255,0.8) 40%, rgba(0,82,255,0) 100%)'
        : 'linear-gradient(180deg, #ffffff 0%, rgba(196,178,255,0.55) 45%, rgba(255,255,255,0) 100%)';

  return {
    left: `${(r1 * 100).toFixed(2)}%`,
    height: isPlasma ? 140 + r2 * 160 : 52 + r2 * 125,
    width: isPlasma ? 2.5 + r3 * 2.2 : 1 + r3 * 1.4,
    dur: isPlasma ? 0.52 + r2 * 0.42 : 0.4 + r1 * 0.55,
    delay: -(r3 * 1.8),
    opacity: isPlasma ? 0.85 : 0.35 + r2 * 0.55,
    background: palette,
  };
});

/**
 * Detailed metallic satellite with brushed aluminum/titanium bus, dark silicon
 * solar panel wings, metallic parabolic dish antenna, specular highlights,
 * subtle blue-purple-magenta ion glow, and a crisp Bangladesh flag emblem on
 * the side of the spacecraft body.
 */
function MetallicSatelliteIcon({ settled }: { settled: boolean }) {
  return (
    <div className="relative flex items-center">
      {/* Subtle trailing ion/ambient glow behind the satellite */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -left-3 top-1/2 h-4 w-7 -translate-y-1/2 rounded-full transition-opacity duration-300 ${
          settled ? 'opacity-45' : 'loader-sat-thruster opacity-90'
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 85% 50%, rgba(255,0,85,0.78) 0%, rgba(122,0,184,0.56) 44%, rgba(0,82,255,0.28) 72%, transparent 100%)',
          filter: 'blur(3px)',
        }}
      />

      <svg
        width="76"
        height="36"
        viewBox="0 0 76 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative block drop-shadow-[0_2px_10px_rgba(122,0,184,0.55)] drop-shadow-[0_0_5px_rgba(0,82,255,0.45)]"
      >
        <defs>
          {/* Brushed aluminum / titanium body gradients */}
          <linearGradient id="satBodyMain" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f3f6fb" />
            <stop offset="18%" stopColor="#d2dbe6" />
            <stop offset="46%" stopColor="#9aa6b5" />
            <stop offset="72%" stopColor="#c5ced9" />
            <stop offset="100%" stopColor="#5b6573" />
          </linearGradient>
          <linearGradient id="satBodyTopFacet" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c2ccd8" />
            <stop offset="45%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#96a2b2" />
          </linearGradient>
          <linearGradient id="satMetalRing" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#eef2f8" />
            <stop offset="50%" stopColor="#7f8b9a" />
            <stop offset="100%" stopColor="#3c4450" />
          </linearGradient>
          {/* Dark monocrystalline silicon solar wings */}
          <linearGradient id="satSolarWing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1c355c" />
            <stop offset="32%" stopColor="#0f1f3d" />
            <stop offset="68%" stopColor="#1b3a68" />
            <stop offset="100%" stopColor="#091326" />
          </linearGradient>
          <linearGradient id="satSolarSheen" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="rgba(165,212,255,0)" />
            <stop offset="46%" stopColor="rgba(182,222,255,0.28)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0.08)" />
            <stop offset="100%" stopColor="rgba(165,212,255,0)" />
          </linearGradient>
          {/* Parabolic dish metallic bowl */}
          <radialGradient id="satDishMetal" cx="42%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="42%" stopColor="#cbd5e1" />
            <stop offset="82%" stopColor="#6f7b8a" />
            <stop offset="100%" stopColor="#3a424d" />
          </radialGradient>
          {/* Subtle thruster glow */}
          <linearGradient id="satIonCone" x1="1" y1="0.5" x2="0" y2="0.5">
            <stop offset="0%" stopColor="#ff9bc4" stopOpacity="0.95" />
            <stop offset="42%" stopColor="#ff0055" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0052ff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Ion thruster exhaust micro-plume */}
        <path
          d="M25.5 21.2 L16 19.6 L14.5 21.2 L16 22.8 Z"
          fill="url(#satIonCone)"
          opacity={settled ? 0.35 : 0.88}
        />

        {/* LEFT SOLAR PANEL WING */}
        <g>
          {/* Structural aluminum boom */}
          <rect x="21.5" y="19.6" width="5.5" height="2.4" rx="0.6" fill="url(#satMetalRing)" />
          {/* Outer machined frame */}
          <rect
            x="1.5"
            y="14"
            width="20.5"
            height="13.5"
            rx="1"
            fill="url(#satSolarWing)"
            stroke="#9fb0c4"
            strokeWidth="0.9"
          />
          {/* Silicon cell sheen overlay */}
          <rect x="2" y="14.5" width="19.5" height="12.5" rx="0.6" fill="url(#satSolarSheen)" />
          {/* Fine silver busbar & cell grid */}
          <line x1="6.6" y1="14.4" x2="6.6" y2="27.1" stroke="#85a8d4" strokeOpacity="0.45" strokeWidth="0.55" />
          <line x1="11.75" y1="14.4" x2="11.75" y2="27.1" stroke="#85a8d4" strokeOpacity="0.45" strokeWidth="0.55" />
          <line x1="16.9" y1="14.4" x2="16.9" y2="27.1" stroke="#85a8d4" strokeOpacity="0.45" strokeWidth="0.55" />
          <line x1="1.9" y1="18.5" x2="21.6" y2="18.5" stroke="#c8dcf4" strokeOpacity="0.52" strokeWidth="0.5" />
          <line x1="1.9" y1="23" x2="21.6" y2="23" stroke="#c8dcf4" strokeOpacity="0.52" strokeWidth="0.5" />
          {/* Hinge clamp */}
          <rect x="21.2" y="17.8" width="1.6" height="6" rx="0.5" fill="#d3dde8" />
        </g>

        {/* RIGHT SOLAR PANEL WING */}
        <g>
          <rect x="49" y="19.6" width="5.5" height="2.4" rx="0.6" fill="url(#satMetalRing)" />
          <rect
            x="54"
            y="14"
            width="20.5"
            height="13.5"
            rx="1"
            fill="url(#satSolarWing)"
            stroke="#9fb0c4"
            strokeWidth="0.9"
          />
          <rect x="54.5" y="14.5" width="19.5" height="12.5" rx="0.6" fill="url(#satSolarSheen)" />
          <line x1="59.1" y1="14.4" x2="59.1" y2="27.1" stroke="#85a8d4" strokeOpacity="0.45" strokeWidth="0.55" />
          <line x1="64.25" y1="14.4" x2="64.25" y2="27.1" stroke="#85a8d4" strokeOpacity="0.45" strokeWidth="0.55" />
          <line x1="69.4" y1="14.4" x2="69.4" y2="27.1" stroke="#85a8d4" strokeOpacity="0.45" strokeWidth="0.55" />
          <line x1="54.4" y1="18.5" x2="74.1" y2="18.5" stroke="#c8dcf4" strokeOpacity="0.52" strokeWidth="0.5" />
          <line x1="54.4" y1="23" x2="74.1" y2="23" stroke="#c8dcf4" strokeOpacity="0.52" strokeWidth="0.5" />
          <rect x="53.2" y="17.8" width="1.6" height="6" rx="0.5" fill="#d3dde8" />
        </g>

        {/* METALLIC HIGH-GAIN PARABOLIC DISH & MAST */}
        <g>
          <rect x="36.8" y="9.5" width="2.4" height="5" rx="0.4" fill="url(#satMetalRing)" />
          {/* Tilted dish ellipse */}
          <ellipse
            cx="38"
            cy="7.2"
            rx="8.2"
            ry="3.6"
            transform="rotate(-12 38 7.2)"
            fill="url(#satDishMetal)"
            stroke="#596472"
            strokeWidth="0.65"
          />
          <ellipse
            cx="37.8"
            cy="6.8"
            rx="6.1"
            ry="2.3"
            transform="rotate(-12 37.8 6.8)"
            fill="none"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.45"
          />
          {/* Tripod feed horn */}
          <line x1="34.2" y1="7.2" x2="37.2" y2="2.6" stroke="#7d8998" strokeWidth="0.55" />
          <line x1="41.2" y1="5.8" x2="37.2" y2="2.6" stroke="#7d8998" strokeWidth="0.55" />
          <circle cx="37.2" cy="2.6" r="1.15" fill="#eef4fb" stroke="#4f5968" strokeWidth="0.45" />
        </g>

        {/* MAIN METALLIC SPACECRAFT BUS (brushed aluminum/titanium) */}
        <g>
          {/* Side whip telemetry antenna */}
          <line x1="45" y1="13.8" x2="48.5" y2="7.2" stroke="#dce5f0" strokeWidth="0.65" strokeLinecap="round" />
          <circle cx="48.5" cy="7.2" r="0.85" fill="#ff4d8a" />

          {/* Chamfered top highlight plate */}
          <polygon points="27.5,14 48.5,14 49.8,16 26.2,16" fill="url(#satBodyTopFacet)" stroke="#6c7785" strokeWidth="0.4" />
          {/* Main front hull body */}
          <rect
            x="26"
            y="15.8"
            width="24"
            height="12.2"
            rx="1.6"
            fill="url(#satBodyMain)"
            stroke="#596370"
            strokeWidth="0.7"
          />
          {/* Aft & fore titanium structural flange rings */}
          <rect x="26" y="15.4" width="2.4" height="13" rx="0.6" fill="url(#satMetalRing)" />
          <rect x="47.6" y="15.4" width="2.4" height="13" rx="0.6" fill="url(#satMetalRing)" />

          {/* Subtle brushed metallic horizontal specular highlight line */}
          <line x1="28.6" y1="17.2" x2="47.4" y2="17.2" stroke="rgba(255,255,255,0.68)" strokeWidth="0.8" />
          {/* Vertical panel seam grooves */}
          <line x1="31.2" y1="16.2" x2="31.2" y2="27.5" stroke="rgba(50,58,68,0.45)" strokeWidth="0.5" />
          <line x1="44.8" y1="16.2" x2="44.8" y2="27.5" stroke="rgba(50,58,68,0.45)" strokeWidth="0.5" />

          {/* Crisp small Bangladesh flag emblem neatly mounted on the side body */}
          <g>
            <rect
              x="32.6"
              y="18.3"
              width="10.8"
              height="6.6"
              rx="0.6"
              fill="#006A4E"
              stroke="#eef3f8"
              strokeWidth="0.5"
            />
            <circle cx="37.45" cy="21.6" r="2.05" fill="#F42A41" />
            {/* Tiny diagonal glass sheen over the painted decal */}
            <path d="M33 18.6 L36.8 18.6 L33.8 24.6 L33 24.6 Z" fill="rgba(255,255,255,0.14)" />
          </g>

          {/* Lower optical payload / sensor lens housing */}
          <rect x="35.1" y="28" width="5.8" height="3.2" rx="0.8" fill="#2c3440" stroke="#909cab" strokeWidth="0.5" />
          <ellipse cx="38" cy="31.3" rx="2.1" ry="0.9" fill="#38bdf8" stroke="#dbeafe" strokeWidth="0.4" />

          {/* Corner metallic sensor indicator lights */}
          <circle cx="29.8" cy="25.6" r="0.65" fill="#38bdf8" />
          <circle cx="46.2" cy="25.6" r="0.65" fill="#ff4d8a" />
        </g>
      </svg>
    </div>
  );
}

export function LoadingScreen({ visible, progress, ready, onEnter }: LoadingScreenProps) {
  const pct = Math.min(100, Math.max(0, progress));
  const settled = pct >= 99 || ready;

  // Smooth aerodynamic deceleration intensity (1 at start -> 0 when settled)
  const fallIntensity = settled ? 0 : Math.max(0.18, 1 - pct / 115);

  return (
    <div
      data-testid="loading-screen"
      aria-hidden={!visible}
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overflow-x-hidden px-5 py-8 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      style={{
        backgroundColor: '#02020b',
        backgroundImage: `linear-gradient(180deg, rgba(2,2,14,0.68) 0%, rgba(16,4,36,0.48) 52%, rgba(24,4,28,0.52) 82%, rgba(2,2,10,0.72) 100%), url("${HORIZON_BG_URL}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center bottom',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* Ambient upward-rushing electric blue / royal purple / magenta atmospheric glow */}
      <div
        aria-hidden="true"
        className="loader-nebula pointer-events-none absolute -top-28 -left-24 h-[460px] w-[460px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(0,82,255,0.46) 0%, rgba(75,0,130,0.22) 52%, transparent 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="loader-nebula-slow pointer-events-none absolute -bottom-28 -right-20 h-[480px] w-[480px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255,0,85,0.42) 0%, rgba(122,0,184,0.2) 52%, transparent 72%)',
        }}
      />

      {/* High-speed vertical wind/star/debris streaks rushing UPWARD past the stationary card */}
      <div
        aria-hidden="true"
        data-testid="loader-fall-streaks"
        className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700"
        style={{ opacity: settled ? 0.16 : 0.95 }}
      >
        {SPEED_STREAKS.map((st, idx) => (
          <span
            key={idx}
            className="reentry-streak absolute top-0 block rounded-full"
            style={
              {
                left: st.left,
                width: `${st.width}px`,
                height: `${st.height}px`,
                background: st.background,
                animationDuration: `${settled ? st.dur * 3.4 : st.dur}s`,
                animationDelay: `${st.delay}s`,
                '--s-opacity': st.opacity,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Balanced responsive stage: card on left + Camp-26 event crest on right (stacked above on mobile) */}
      <div className="relative z-10 flex w-full max-w-[1020px] flex-col items-center justify-center gap-7 lg:flex-row lg:items-center lg:gap-12">
        {/* 3rd BSCF National Astronomy Camp-26 event logo (above card on mobile, right side on desktop) */}
        <div
          data-testid="loader-camp-logo"
          className={`order-1 flex shrink-0 items-center justify-center lg:order-2 ${
            settled ? 'camp-logo-settled' : 'camp-logo-float'
          }`}
        >
          <div className="relative flex items-center justify-center p-2">
            {/* Very faint matching blue-purple-magenta ambient outer glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  'radial-gradient(ellipse at 48% 46%, rgba(0,82,255,0.22) 0%, rgba(122,0,184,0.18) 38%, rgba(255,0,85,0.16) 62%, transparent 78%)',
                filter: 'blur(26px)',
              }}
            />
            <img
              src={CAMP_LOGO_URL}
              alt="3rd BSCF National Astronomy Camp-26 logo"
              referrerPolicy="no-referrer"
              className="relative h-auto w-[210px] sm:w-[250px] lg:w-[320px] xl:w-[350px] select-none object-contain drop-shadow-[0_0_22px_rgba(122,0,184,0.42)] drop-shadow-[0_0_10px_rgba(255,0,85,0.28)]"
            />
          </div>
        </div>

        {/* Stationary centered wrapper holding card + atmospheric re-entry heat slipstream */}
        <div className="order-2 relative flex w-full max-w-[560px] items-center justify-center lg:order-1">
          {/* Upward-sweeping plasma slipstream wrapping left & right sides of the stationary box */}
          <div
            aria-hidden="true"
            className="reentry-plasma-plume pointer-events-none absolute -inset-x-6 -bottom-10 top-6 rounded-[2.6rem] transition-opacity duration-700"
            style={{
              opacity: fallIntensity * 0.85,
              background:
                'radial-gradient(ellipse 64% 50% at 50% 98%, rgba(255,0,85,0.55) 0%, rgba(122,0,184,0.34) 44%, rgba(0,82,255,0.12) 68%, transparent 82%)',
            }}
          />
          <div
            aria-hidden="true"
            className="reentry-plasma-plume pointer-events-none absolute -bottom-12 left-[12%] h-28 w-[76%] rounded-full transition-opacity duration-700"
            style={{
              opacity: fallIntensity * 0.95,
              background:
                'radial-gradient(ellipse at 50% 0%, rgba(255,214,170,0.8) 0%, rgba(255,0,85,0.52) 38%, rgba(122,0,184,0.22) 68%, transparent 100%)',
            }}
          />

          {/* Side vertical wind trails hugging the card edges as air rushes upward */}
          <span
            aria-hidden="true"
            className="reentry-plasma-plume pointer-events-none absolute -left-2.5 bottom-0 h-[85%] w-[3px] rounded-full transition-opacity duration-700"
            style={{
              opacity: fallIntensity * 0.9,
              background:
                'linear-gradient(0deg, #ffb4c8 0%, #ff0055 25%, #7a00b8 62%, transparent 100%)',
            }}
          />
          <span
            aria-hidden="true"
            className="reentry-plasma-plume pointer-events-none absolute -right-2.5 bottom-0 h-[85%] w-[3px] rounded-full transition-opacity duration-700"
            style={{
              opacity: fallIntensity * 0.9,
              background:
                'linear-gradient(0deg, #b8dcff 0%, #0052ff 25%, #7a00b8 62%, transparent 100%)',
            }}
          />

          {/* Physically centered loading card with subtle aerodynamic micro-shake that settles at 100% */}
          <div
            data-testid="loader-card"
            className={`relative w-full overflow-hidden rounded-2xl border bg-[rgba(9,6,26,0.9)] p-7 sm:p-10 ${
              settled ? 'reentry-settled border-[#7a00b8]/70' : 'reentry-shake border-[#a855f7]/60'
            }`}
            style={{
              boxShadow: settled
                ? '0 24px 64px rgba(0,0,0,0.72), 0 0 34px rgba(122,0,184,0.34), 0 0 18px rgba(0,82,255,0.22)'
                : '0 24px 64px rgba(0,0,0,0.72), 0 14px 40px rgba(255,0,85,0.42), 0 -4px 26px rgba(0,82,255,0.26), inset 0 -10px 26px rgba(255,0,85,0.24)',
            }}
          >
            {/* Top gradient accent hairline */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
              style={{
                background: 'linear-gradient(90deg, #0052ff 0%, #7a00b8 52%, #ff0055 100%)',
              }}
            />

            {/* Glowing atmospheric friction heat rim along the bottom edge */}
            <span
              aria-hidden="true"
              className="reentry-heat-rim pointer-events-none absolute inset-x-0 bottom-0 h-[4px] transition-opacity duration-700"
              style={{
                opacity: settled ? 0.35 : 1,
                background:
                  'linear-gradient(90deg, rgba(0,82,255,0.35) 0%, #ff0055 24%, #ffe0b8 50%, #ff0055 76%, rgba(122,0,184,0.4) 100%)',
                boxShadow: '0 0 18px rgba(255,0,85,0.9), 0 0 8px rgba(255,214,170,0.85)',
              }}
            />

            <h1 className="text-[clamp(2.1rem,4.6vw,3.25rem)] font-bold leading-[1.08] tracking-[-0.025em] text-[#f7f2fc] [text-wrap:balance]">
              Move, wait, or stay?
            </h1>
            <p className="mt-4 text-sm sm:text-base leading-[1.7] text-[#cabce0]">
              A space rock fragment is predicted to pass 420 m from Meghna-Sat 1 in 26 hours. Scrub through the night and inspect the realistic 3D Earth or rotate freely around the satellite.
            </p>

            <div className="mt-6 pt-5 border-t border-[rgba(122,0,184,0.3)] text-xs sm:text-sm leading-[1.75] text-[#cabce0]">
              <p>
                <strong className="font-semibold text-[#f7f2fc]">Supernova-21</strong>
              </p>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-xs text-[#d6c8eb] mb-2">
                <span>
                  {ready
                    ? 'Descent stabilized · Scene ready'
                    : 'Entering orbit · Loading 3D Earth & meteoroids…'}
                </span>
                <span className="font-mono-num font-semibold text-white">{Math.round(pct)}%</span>
              </div>

              <div className="relative pt-10 pb-0.5">
                {/* GPU-composited track traveler keeping the metallic satellite synced to progress % */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-9 overflow-visible"
                >
                  <div
                    className="absolute inset-0 will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `translate3d(${pct}%, 0, 0)` }}
                  >
                    <div
                      data-testid="loader-bd-satellite"
                      className="absolute left-0 top-0 -translate-x-1/2"
                    >
                      <MetallicSatelliteIcon settled={settled} />
                    </div>
                  </div>
                </div>

                <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#050314] border border-[rgba(122,0,184,0.35)]">
                  <div
                    className="loader-progress-bar h-full w-full origin-left rounded-full will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `scaleX(${Math.max(0.06, pct / 100)})` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-7 flex justify-end">
              <button
                type="button"
                onClick={onEnter}
                className="og-gradient-btn whitespace-nowrap shrink-0 rounded-full border border-[#ff4d8a]/55 px-6 py-2.5 text-sm font-semibold text-white transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
              >
                Enter view
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
