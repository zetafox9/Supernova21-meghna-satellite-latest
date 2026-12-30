import {
  ACTION_PC_THRESHOLD,
  CONJUNCTION_HOUR,
  DEFAULT_FLOOD_HOUR,
  buildPcVsMissSeries,
  buildPcVsSigmaSeries,
  estimateCollisionProbability,
} from '../lib/orbital';

interface AnalyticsChartsProps {
  missDistanceM: number;
  sigmaM: number;
  radarHour: number;
  deadlineHour: number;
  currentHour: number;
  floodMapping: boolean;
}

const LOG_MIN = -7; // 1e-7 floor for readable log axis
const LOG_MAX = -1; // 1e-1 ceiling

function pcToLogY(pc: number, plotTop: number, plotHeight: number): number {
  const clamped = Math.max(1e-7, Math.min(1e-1, pc));
  const norm = (Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN);
  return plotTop + plotHeight * (1 - norm);
}

interface LineChartProps {
  testId: string;
  title: string;
  xLabel: string;
  xMin: number;
  xMax: number;
  xTicks: number[];
  points: { x: number; pc: number }[];
  currentX: number;
  currentPc: number;
}

function PcLogLineChart({
  testId,
  title,
  xLabel,
  xMin,
  xMax,
  xTicks,
  points,
  currentX,
  currentPc,
}: LineChartProps) {
  const W = 460;
  const H = 220;
  const padL = 54;
  const padR = 18;
  const padT = 18;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (val: number) => padL + ((val - xMin) / (xMax - xMin)) * plotW;
  const toY = (pc: number) => pcToLogY(pc, padT, plotH);

  const pathD = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.x).toFixed(1)} ${toY(pt.pc).toFixed(1)}`)
    .join(' ');

  const threshY = toY(ACTION_PC_THRESHOLD);
  const markerX = toX(Math.max(xMin, Math.min(xMax, currentX)));
  const markerY = toY(currentPc);
  const yTicks = [
    { val: 1e-1, label: '10⁻¹' },
    { val: 1e-2, label: '10⁻²' },
    { val: 1e-3, label: '10⁻³' },
    { val: 1e-4, label: '10⁻⁴' },
    { val: 1e-5, label: '10⁻⁵' },
    { val: 1e-6, label: '10⁻⁶' },
    { val: 1e-7, label: '10⁻⁷' },
  ];

  const above = currentPc >= ACTION_PC_THRESHOLD;

  return (
    <div
      data-ui-panel
      data-testid={testId}
      className="rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <h3 className="text-sm font-semibold text-[var(--ink)]">{title}</h3>
        <span
          className={`font-mono-num text-[11px] font-semibold ${
            above ? 'text-[var(--deb)]' : 'text-[var(--sat)]'
          }`}
        >
          Current: {currentPc.toExponential(1)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title} chart with 10^-4 threshold line`}
        className="w-full h-auto block"
      >
        {/* Horizontal gridlines */}
        {yTicks.map((tick) => {
          const y = toY(tick.val);
          const isThresh = tick.val === ACTION_PC_THRESHOLD;
          return (
            <g key={tick.label}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke={isThresh ? '#f2805c' : 'rgba(199,176,151,0.16)'}
                strokeWidth={isThresh ? 1.5 : 1}
                strokeDasharray={isThresh ? '5 4' : undefined}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill={isThresh ? '#f2805c' : '#c7b097'}
                className="font-mono-num"
              >
                {tick.label}
              </text>
            </g>
          );
        })}

        {/* Threshold label */}
        <text
          x={W - padR - 4}
          y={threshY - 5}
          textAnchor="end"
          fontSize="9.5"
          fill="#f2805c"
          fontWeight="600"
        >
          10⁻⁴ threshold
        </text>

        {/* Axes */}
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#c7b097" strokeOpacity="0.45" />
        <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#c7b097" strokeOpacity="0.45" />

        {/* X ticks */}
        {xTicks.map((t) => {
          const x = toX(t);
          return (
            <g key={t}>
              <line
                x1={x}
                y1={padT + plotH}
                x2={x}
                y2={padT + plotH + 4}
                stroke="#c7b097"
                strokeOpacity="0.55"
              />
              <text
                x={x}
                y={padT + plotH + 16}
                textAnchor="middle"
                fontSize="10"
                fill="#c7b097"
                className="font-mono-num"
              >
                {t}
              </text>
            </g>
          );
        })}

        {/* Axis labels */}
        <text
          x={padL + plotW / 2}
          y={H - 6}
          textAnchor="middle"
          fontSize="10.5"
          fill="#f4e7d3"
        >
          {xLabel}
        </text>
        <text
          x={14}
          y={padT + plotH / 2}
          textAnchor="middle"
          fontSize="10.5"
          fill="#f4e7d3"
          transform={`rotate(-90 14 ${padT + plotH / 2})`}
        >
          Pc (log scale)
        </text>

        {/* Curve */}
        <path d={pathD} fill="none" stroke="#e8b15a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

        {/* Vertical guide to current value */}
        <line
          x1={markerX}
          y1={markerY}
          x2={markerX}
          y2={padT + plotH}
          stroke={above ? '#f2805c' : '#7fd1bd'}
          strokeWidth="1"
          strokeDasharray="3 3"
          strokeOpacity="0.7"
        />

        {/* Current value marker */}
        <circle
          cx={markerX}
          cy={markerY}
          r="5"
          fill={above ? '#f2805c' : '#7fd1bd'}
          stroke="#1a0f0a"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

export function AnalyticsCharts({
  missDistanceM,
  sigmaM,
  radarHour,
  deadlineHour,
  currentHour,
  floodMapping,
}: AnalyticsChartsProps) {
  const currentEst = estimateCollisionProbability(missDistanceM, sigmaM);
  const missSeries = buildPcVsMissSeries(sigmaM, 48);
  const sigmaSeries = buildPcVsSigmaSeries(missDistanceM, 48);

  const W = 700;
  const H = 148;
  const padL = 36;
  const padR = 36;
  const trackY = 74;
  const trackW = W - padL - padR;

  const hourToX = (h: number) => padL + (Math.max(0, Math.min(CONJUNCTION_HOUR, h)) / CONJUNCTION_HOUR) * trackW;

  const events = [
    { hour: radarHour, label: 'Radar update', color: '#7fd1bd', row: -1 },
    { hour: deadlineHour, label: 'Upload deadline', color: '#e8b15a', row: 1 },
    ...(floodMapping ? [{ hour: DEFAULT_FLOOD_HOUR, label: 'Flood mapping', color: '#c7b097', row: -1 }] : []),
    { hour: CONJUNCTION_HOUR, label: 'Closest approach', color: '#f2805c', row: 1 },
  ];

  const hourTicks = [0, 4, 8, 12, 16, 20, 26];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <PcLogLineChart
          testId="chart-pc-miss"
          title={`Pc vs miss distance (at 1σ = ${sigmaM} m)`}
          xLabel="Miss distance (m)"
          xMin={0}
          xMax={2000}
          xTicks={[0, 500, 1000, 1500, 2000]}
          points={missSeries}
          currentX={missDistanceM}
          currentPc={currentEst.pc}
        />

        <PcLogLineChart
          testId="chart-pc-sigma"
          title={`Pc vs uncertainty (at miss = ${missDistanceM} m)`}
          xLabel="Uncertainty 1σ (m)"
          xMin={20}
          xMax={1500}
          xTicks={[20, 400, 800, 1200, 1500]}
          points={sigmaSeries}
          currentX={sigmaM}
          currentPc={currentEst.pc}
        />
      </div>

      {/* Timeline Chart */}
      <div
        data-ui-panel
        data-testid="chart-timeline"
        className="rounded-xl border border-[var(--line)]/50 bg-[var(--panel-solid)] p-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
          <h3 className="text-sm font-semibold text-[var(--ink)]">26-hour timeline chart</h3>
          <span className="font-mono-num text-[11px] text-[var(--dim)]">
            Current hour: {currentHour.toFixed(1)} h · {(Math.max(0, CONJUNCTION_HOUR - currentHour)).toFixed(1)} h left
          </span>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="26-hour conjunction timeline chart showing radar update, upload deadline, flood mapping, and closest approach"
          className="w-full h-auto block"
        >
          {/* Base track */}
          <line x1={padL} y1={trackY} x2={W - padR} y2={trackY} stroke="#4d3425" strokeWidth="6" strokeLinecap="round" />

          {/* Progress segment */}
          <line
            x1={padL}
            y1={trackY}
            x2={hourToX(currentHour)}
            y2={trackY}
            stroke="#e8b15a"
            strokeWidth="6"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />

          {/* Axis ticks */}
          {hourTicks.map((h) => {
            const x = hourToX(h);
            return (
              <g key={h}>
                <line x1={x} y1={trackY + 6} x2={x} y2={trackY + 12} stroke="#c7b097" strokeOpacity="0.5" />
                <text
                  x={x}
                  y={H - 16}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#c7b097"
                  className="font-mono-num"
                >
                  {h} h
                </text>
              </g>
            );
          })}

          {/* Events */}
          {events.map((ev) => {
            const x = hourToX(ev.hour);
            const yText = ev.row < 0 ? 22 : trackY + 34;
            const yStemEnd = ev.row < 0 ? 36 : trackY + 20;
            const anchor = ev.hour >= 24 ? 'end' : ev.hour <= 2 ? 'start' : 'middle';
            return (
              <g key={ev.label}>
                <line
                  x1={x}
                  y1={trackY}
                  x2={x}
                  y2={yStemEnd}
                  stroke={ev.color}
                  strokeWidth="1.5"
                  strokeDasharray="3 2"
                />
                <circle cx={x} cy={trackY} r="5.5" fill={ev.color} stroke="#1a0f0a" strokeWidth="2" />
                <text
                  x={x}
                  y={yText}
                  textAnchor={anchor}
                  fontSize="10.5"
                  fontWeight="600"
                  fill={ev.color}
                >
                  {ev.label} ({ev.hour} h)
                </text>
              </g>
            );
          })}

          {/* Current hour diamond marker */}
          <rect
            x={hourToX(currentHour) - 5}
            y={trackY - 5}
            width="10"
            height="10"
            fill="#f4e7d3"
            stroke="#2A1A12"
            strokeWidth="1.5"
            transform={`rotate(45 ${hourToX(currentHour)} ${trackY})`}
          />

          <text
            x={padL + trackW / 2}
            y={H - 3}
            textAnchor="middle"
            fontSize="10"
            fill="#f4e7d3"
            opacity="0.8"
          >
            Hours from alert (h)
          </text>
        </svg>
      </div>
    </div>
  );
}
