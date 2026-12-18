interface AdherenceRingProps {
  percent: number;
  taken: number;
  scheduledTotal: number;
  size?: number;
}

export function AdherenceRing({
  percent,
  taken,
  scheduledTotal,
  size = 88,
}: AdherenceRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Daily adherence ${clamped} percent, ${taken} of ${scheduledTotal} doses taken`}
      data-testid="today-adherence-ring"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--mt-border)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={clamped >= 80 ? 'var(--mt-taken)' : 'var(--mt-primary)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 250ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className="tabular-nums text-lg font-extrabold leading-none text-[var(--mt-text)]"
          data-testid="today-adherence-percent"
        >
          {clamped}%
        </span>
        <span className="mt-0.5 tabular-nums text-[10px] font-semibold text-[var(--mt-text-muted)]">
          {taken}/{scheduledTotal}
        </span>
      </div>
    </div>
  );
}
