import { cn } from '../utils/cn';

export function ProgressBar({ value = 0, max = 100, tone = 'pink', height = 'sm', label, showValue = false }) {
  const pct = Math.min(100, Math.max(0, Math.round((value / (max || 1)) * 100)));
  const fillClass =
    tone === 'blue'
      ? 'bg-secondary-500'
      : tone === 'blend'
      ? 'bg-accent-line'
      : 'bg-primary-500';

  return (
    <div className="w-full">
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          {label && <span className="font-medium text-ink-secondary">{label}</span>}
          {showValue && <span className="font-semibold text-ink">{pct}%</span>}
        </div>
      )}
      <div className={cn('w-full overflow-hidden rounded-full bg-primary-50/90', height === 'md' ? 'h-2.5' : 'h-1.5')}>
        <div
          className={cn('h-full rounded-full transition-all duration-500 ease-out', fillClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function DonutGauge({ value = 0, size = 120, strokeWidth = 10, label = 'Score' }) {
  const clamped = Math.min(100, Math.max(0, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="placementosGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E75480" />
            <stop offset="100%" stopColor="#4A90E2" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F0DCE6"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#placementosGaugeGrad)"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-2xl font-bold text-ink">{clamped}</span>
        <span className="text-[11px] font-medium text-ink-muted">{label}</span>
      </div>
    </div>
  );
}

export function BarChart({ items = [], valueSuffix = '', accent = 'pink' }) {
  const maxVal = Math.max(...items.map((item) => item.value), 1);

  return (
    <div className="flex h-44 items-end gap-3 pt-4">
      {items.map((item, idx) => {
        const heightPct = Math.max(8, Math.round((item.value / maxVal) * 100));
        const useBlue = accent === 'alternate' ? idx % 2 === 1 : accent === 'blue';
        return (
          <div key={item.label} className="group flex flex-1 flex-col items-center gap-2 h-full justify-end">
            <span className="text-[11px] font-semibold text-ink-secondary transition-colors group-hover:text-ink">
              {item.value}
              {valueSuffix}
            </span>
            <div className="flex w-full max-w-[42px] flex-1 items-end rounded-t-md bg-canvasSecondary p-0.5">
              <div
                className={cn(
                  'w-full rounded-t-md transition-all duration-500 ease-out',
                  useBlue ? 'bg-secondary-500 hover:bg-secondary-700' : 'bg-primary-500 hover:bg-primary-700'
                )}
                style={{ height: `${heightPct}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-ink-muted truncate max-w-full">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function TrendChart({ points = [] }) {
  if (!points.length) return null;
  const width = 360;
  const height = 120;
  const padX = 16;
  const padY = 14;
  const maxY = Math.max(...points.map((p) => p.value), 100);
  const minY = Math.min(...points.map((p) => p.value), 0);
  const range = Math.max(1, maxY - minY);

  const coords = points.map((p, idx) => {
    const x = padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((p.value - minY) / range) * (height - padY * 2);
    return { ...p, x, y };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-32 w-full overflow-visible">
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E75480" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4A90E2" stopOpacity="0.03" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#trendFill)" />
        <path d={linePath} fill="none" stroke="#E75480" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c) => (
          <g key={c.label}>
            <circle cx={c.x} cy={c.y} r="3.8" fill="#FFFFFF" stroke="#4A90E2" strokeWidth="2" />
          </g>
        ))}
      </svg>
      <div className="mt-1 flex items-center justify-between px-2 text-[11px] font-medium text-ink-muted">
        {points.map((p) => (
          <span key={p.label}>{p.label}</span>
        ))}
      </div>
    </div>
  );
}
