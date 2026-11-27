import { useMemo } from 'react';

import { useReducedMotion, useThemeColors } from '@x10/shared/ui';

import { DRIFT_CONFIG } from '../domain/config';
import type { CentreAnalysis } from '../domain/drift';
import type { CostKind, DriftAlert } from '../model';

export type SkylineLens = 'z' | 'projection' | 'alert' | 'kind' | 'cusum';

interface Props {
  analyses: CentreAnalysis[];
  alerts: DriftAlert[];
  lens: SkylineLens;
  focusedId: string | null;
  onFocus: (id: string | null) => void;
}

const KIND_COLOR: Record<CostKind, string> = {
  compute: '#3b82f6',
  storage: '#8b5cf6',
  network: '#0ea5e9',
  database: '#f59e0b',
  ai: '#ec4899',
  other: '#64748b',
};

const SNOWFLAKES = Array.from({ length: 22 }, (_, i) => ({
  x: ((i * 53 + 29) % 1080) + 20,
  y: ((i * 71 + 17) % 420) + 20,
  r: 1.2 + (i % 3) * 0.6,
  opacity: 0.28 + (i % 4) * 0.14,
}));

function plumeAccent(
  analysis: CentreAnalysis,
  centreAlerts: DriftAlert[],
  lens: SkylineLens,
  isDark: boolean,
): { sootFill: string; mistFill: string; rim: string } {
  const openAlerts = centreAlerts.filter((a) => a.status === 'open');
  const latestZ = analysis.latest?.z ?? 0;
  const cusum = analysis.latest?.cusum ?? 0;
  const overPct = analysis.projection.overBudgetPct;

  const mistFill = isDark ? 'rgba(203, 213, 225, 0.24)' : 'rgba(148, 163, 184, 0.28)';

  if (lens === 'z') {
    if (latestZ >= DRIFT_CONFIG.SPIKE_THRESHOLD) return { sootFill: '#1e293b', mistFill, rim: '#f97316' };
    if (latestZ >= 2.0) return { sootFill: '#334155', mistFill, rim: '#f59e0b' };
    return { sootFill: isDark ? '#475569' : '#64748b', mistFill, rim: '#94a3b8' };
  }
  if (lens === 'projection') {
    if (overPct > 5) return { sootFill: '#1e293b', mistFill, rim: '#ef4444' };
    if (overPct > 0) return { sootFill: '#334155', mistFill, rim: '#f59e0b' };
    return { sootFill: isDark ? '#475569' : '#64748b', mistFill, rim: '#38bdf8' };
  }
  if (lens === 'alert') {
    const top = openAlerts[0];
    if (!top) return { sootFill: isDark ? '#475569' : '#64748b', mistFill, rim: '#94a3b8' };
    if (top.kind === 'spike') return { sootFill: '#0f172a', mistFill, rim: '#f97316' };
    if (top.kind === 'creep') return { sootFill: '#1e1b4b', mistFill, rim: '#a855f7' };
    return { sootFill: '#172554', mistFill, rim: '#3b82f6' };
  }
  if (lens === 'kind') {
    const col = KIND_COLOR[analysis.centre.kind];
    return { sootFill: col, mistFill, rim: col };
  }
  // cusum
  if (cusum >= DRIFT_CONFIG.CUSUM_H) return { sootFill: '#1e1b4b', mistFill, rim: '#a855f7' };
  if (cusum >= 2.5) return { sootFill: '#334155', mistFill, rim: '#f59e0b' };
  return { sootFill: isDark ? '#475569' : '#64748b', mistFill, rim: '#94a3b8' };
}

export function ChimneySkyline({ analyses, alerts, lens, focusedId, onFocus }: Props) {
  const reducedMotion = useReducedMotion();
  const theme = useThemeColors();
  const isDark = theme.dark;

  const maxBudget = useMemo(
    () => Math.max(1, ...analyses.map((a) => a.centre.budgetMonthly)),
    [analyses],
  );

  const alertsByCentre = useMemo(() => {
    const map = new Map<string, DriftAlert[]>();
    for (const a of alerts) {
      const list = map.get(a.centreId) ?? [];
      list.push(a);
      map.set(a.centreId, list);
    }
    return map;
  }, [alerts]);

  const skyTop = isDark ? '#0b1220' : '#c7d6e8';
  const skyMid = isDark ? '#17253d' : '#dce7f3';
  const skyBot = isDark ? '#273954' : '#f1f5f9';
  const roofFar = isDark ? '#111b2e' : '#94a3b8';
  const roofNear = isDark ? '#1c2a42' : '#475569';
  const snowColor = isDark ? '#cbd5e1' : '#ffffff';
  const brickFill = isDark ? '#334155' : '#3f4f63';
  const brickStroke = isDark ? '#475569' : '#1e293b';
  const windowGlow = isDark ? '#fbbf24' : '#f59e0b';
  const labelColor = isDark ? '#e2e8f0' : '#0f172a';
  const mutedLabel = isDark ? '#94a3b8' : '#475569';

  const count = Math.max(1, analyses.length);
  const startX = 68;
  const spanX = 960;
  const stepX = count > 1 ? spanX / (count - 1) : 0;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      data-testid="chimney-skyline"
    >
      <svg
        viewBox="0 0 1120 620"
        className="h-full w-full max-w-[1200px]"
        role="img"
        aria-label="Snowy rooftop skyline with one chimney per cost centre and 28-day smoke plumes"
        onClick={(e) => {
          if (e.target === e.currentTarget) onFocus(null);
        }}
      >
        <defs>
          <linearGradient id="dusk-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyTop} />
            <stop offset="58%" stopColor={skyMid} />
            <stop offset="100%" stopColor={skyBot} />
          </linearGradient>
          <filter id="window-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Dusk winter sky */}
        <rect x="0" y="0" width="1120" height="620" fill="url(#dusk-sky)" />

        {/* Subtle winter moon */}
        <circle cx="1010" cy="76" r="24" fill={isDark ? '#e2e8f0' : '#ffffff'} opacity={isDark ? 0.22 : 0.65} />

        {/* Capped snow particles */}
        {!reducedMotion &&
          SNOWFLAKES.map((f, idx) => (
            <circle key={idx} cx={f.x} cy={f.y} r={f.r} fill="#ffffff" opacity={f.opacity} />
          ))}

        {/* Distant gable silhouettes */}
        <path
          d="M0 495 L90 445 L180 495 L290 438 L400 495 L530 442 L660 495 L790 436 L910 495 L1030 446 L1120 490 L1120 620 L0 620 Z"
          fill={roofFar}
          opacity={0.55}
        />

        {/* Smoke plumes + Chimneys */}
        {analyses.map((analysis, idx) => {
          const cx = startX + idx * stepX;
          const roofY = 472 + ((idx % 3) - 1) * 10;
          const chimneyW = 14 + (analysis.centre.budgetMonthly / maxBudget) * 20;
          const chimneyH = 54 + (idx % 2) * 10;
          const potY = roofY - chimneyH;
          const isFocused = focusedId === analysis.centre.id;
          const isDimmed = focusedId !== null && !isFocused;

          const centreAlerts = alertsByCentre.get(analysis.centre.id) ?? [];
          const palette = plumeAccent(analysis, centreAlerts, lens, isDark);

          // Last 28 days: index 0 = today (at pot), index 27 = 28 days ago (at top)
          const recent = analysis.points.slice(-DRIFT_CONFIG.PLUME_DAYS).reverse();
          const plumeHeight = 310;
          const steps = Math.max(2, recent.length);

          const leftPts: Array<[number, number]> = [];
          const rightPts: Array<[number, number]> = [];
          const expLeftPts: Array<[number, number]> = [];
          const expRightPts: Array<[number, number]> = [];
          const sootSegments: Array<{ x: number; y: number; rx: number; ry: number; day: string }> = [];
          const annTags: Array<{ x: number; y: number; label: string }> = [];

          for (let s = 0; s < steps; s++) {
            const pt = recent[s];
            const t = s / (steps - 1); // 0 at pot, 1 at top
            const y = potY - 6 - t * plumeHeight;
            const wind = 10 * t + 26 * t * t;
            const centerX = cx + wind;

            const baseExpected = pt?.expected && pt.expected > 0 ? pt.expected : Math.max(1, pt?.amount ?? 1);
            const ratio = pt ? Math.min(2.6, Math.max(0.35, pt.amount / baseExpected)) : 1;
            const halfW = (chimneyW * 0.42 + t * 8) * ratio;

            const bandHalfW = (chimneyW * 0.42 + t * 8) * 1.18;

            leftPts.push([centerX - halfW, y]);
            rightPts.push([centerX + halfW, y]);
            expLeftPts.push([centerX - bandHalfW, y]);
            expRightPts.push([centerX + bandHalfW, y]);

            const isOutsideBand =
              pt !== undefined &&
              ((pt.z !== null && pt.z >= 2.2) || pt.flaggedKind !== null || pt.cusum >= DRIFT_CONFIG.CUSUM_H);
            if (isOutsideBand) {
              sootSegments.push({ x: centerX, y, rx: halfW * 1.05, ry: 7.5, day: pt.day });
            }
            if (pt?.annotation) {
              annTags.push({ x: centerX + halfW + 6, y, label: pt.annotation.label });
            }
          }

          const plumePath =
            `M ${leftPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')} ` +
            `L ${rightPts
              .reverse()
              .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
              .join(' L ')} Z`;

          const expPathLeft = `M ${expLeftPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')}`;
          const expPathRight = `M ${expRightPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')}`;

          const shortName =
            analysis.centre.name.length > 13 ? `${analysis.centre.name.slice(0, 12)}…` : analysis.centre.name;

          return (
            <g
              key={analysis.centre.id}
              data-testid={`chimney-${analysis.centre.id}`}
              className="cursor-pointer transition-opacity duration-200"
              opacity={isDimmed ? 0.32 : 1}
              onClick={() => onFocus(isFocused ? null : analysis.centre.id)}
              role="button"
              tabIndex={0}
              aria-label={`${analysis.centre.name}, budget $${analysis.centre.budgetMonthly.toLocaleString()}, z ${analysis.latest?.z ?? 'n/a'}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onFocus(isFocused ? null : analysis.centre.id);
                }
              }}
            >
              {/* Main pale smoke plume */}
              <path
                d={plumePath}
                fill={palette.mistFill}
                stroke={isFocused ? palette.rim : 'none'}
                strokeWidth={isFocused ? 1.8 : 0}
              />

              {/* Soot-dark puffs where spend exceeds expected band */}
              {sootSegments.map((seg, si) => (
                <ellipse
                  key={si}
                  cx={seg.x}
                  cy={seg.y}
                  rx={seg.rx}
                  ry={seg.ry}
                  fill={palette.sootFill}
                  opacity={0.72}
                />
              ))}

              {/* Expected band dotted outline */}
              <path
                d={expPathLeft}
                fill="none"
                stroke={palette.rim}
                strokeWidth={1.1}
                strokeDasharray="3 3"
                opacity={0.75}
              />
              <path
                d={expPathRight}
                fill="none"
                stroke={palette.rim}
                strokeWidth={1.1}
                strokeDasharray="3 3"
                opacity={0.75}
              />

              {/* Annotation tag on plume */}
              {annTags.slice(0, 1).map((tag, ti) => (
                <g key={ti}>
                  <line x1={tag.x - 6} y1={tag.y} x2={tag.x + 2} y2={tag.y} stroke={windowGlow} strokeWidth={1.5} />
                  <circle cx={tag.x + 5} cy={tag.y} r={4} fill={windowGlow} />
                </g>
              ))}

              {/* Chimney stack */}
              <rect
                x={cx - chimneyW / 2}
                y={potY}
                width={chimneyW}
                height={chimneyH + 16}
                rx={2}
                fill={brickFill}
                stroke={isFocused ? windowGlow : brickStroke}
                strokeWidth={isFocused ? 2.2 : 1.2}
              />
              {/* Chimney crown + snow cap */}
              <rect
                x={cx - chimneyW / 2 - 3}
                y={potY - 5}
                width={chimneyW + 6}
                height={6}
                rx={1.5}
                fill={brickStroke}
              />
              <path
                d={`M ${cx - chimneyW / 2 - 3} ${potY - 5} Q ${cx} ${potY - 10} ${cx + chimneyW / 2 + 3} ${potY - 5} Z`}
                fill={snowColor}
              />

              {/* Label below roofline */}
              <text
                x={cx}
                y={584 + (idx % 2) * 16}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={isFocused ? 700 : 500}
                fill={isFocused ? labelColor : mutedLabel}
              >
                {shortName}
              </text>
            </g>
          );
        })}

        {/* Foreground snowy rooftops */}
        <path
          d="M0 512 L130 472 L270 512 L420 468 L575 512 L735 470 L890 512 L1035 474 L1120 506 L1120 562 L0 562 Z"
          fill={roofNear}
        />
        {/* Snow eaves */}
        <path
          d="M0 512 L130 472 L270 512 L420 468 L575 512 L735 470 L890 512 L1035 474 L1120 506"
          fill="none"
          stroke={snowColor}
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Warm dormer windows */}
        {[128, 418, 732, 1032].map((wx, wi) => (
          <g key={wi} filter="url(#window-glow)">
            <rect x={wx - 11} y={500} width={22} height={26} rx={3} fill={windowGlow} opacity={0.9} />
            <line x1={wx} y1={500} x2={wx} y2={526} stroke={roofNear} strokeWidth={1.6} />
            <line x1={wx - 11} y1={513} x2={wx + 11} y2={513} stroke={roofNear} strokeWidth={1.6} />
          </g>
        ))}

        {/* Ground label strip */}
        <rect x="0" y="560" width="1120" height="60" fill={isDark ? '#0f172a' : '#e2e8f0'} opacity={0.85} />
      </svg>
    </div>
  );
}
