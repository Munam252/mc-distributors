// Pure-SVG stacked-bar chart for daily sales (retail + wholesale).
// No external chart library — keeps bundle small and look distinct from generic SaaS dashboards.
//
// Server-rendered SVG (no interactivity for v1). Easy to add hover tooltips later.

import { formatRs } from "@/lib/format";

type Day = {
  date: Date;
  retail: number;
  wholesale: number;
};

export function SalesTrendChart({ days }: { days: Day[] }) {
  // ── Canvas geometry ────────────────────────
  const W = 800;
  const H = 240;
  const PAD = { top: 10, right: 16, bottom: 32, left: 64 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top  - PAD.bottom;

  // ── Scales ─────────────────────────────────
  const maxValue = Math.max(1, ...days.map((d) => d.retail + d.wholesale));
  const yMax = niceCeil(maxValue);

  const barCount = days.length;
  const slotW    = innerW / barCount;
  const barW     = Math.max(8, Math.min(40, slotW * 0.7));

  const xOf = (i: number) => PAD.left + slotW * i + (slotW - barW) / 2;
  const yOf = (v: number)  => PAD.top + innerH - (v / yMax) * innerH;

  // ── Y-axis ticks ───────────────────────────
  const ticks = makeTicks(yMax, 4); // 4 internal lines + 0

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[640px] h-auto"
        role="img"
        aria-label="Daily sales trend"
      >
        {/* Y-axis grid lines + labels */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left} x2={W - PAD.right}
              y1={yOf(t)}   y2={yOf(t)}
              stroke="#e7e5e4"  /* stone-200 */
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={yOf(t)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize="10"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
              fill="#a8a29e" /* stone-400 */
            >
              {compactRs(t)}
            </text>
          </g>
        ))}

        {/* Bars */}
        {days.map((d, i) => {
          const total = d.retail + d.wholesale;
          if (total === 0) {
            return (
              <g key={i}>
                <rect
                  x={xOf(i)} y={yOf(0) - 1} width={barW} height={1}
                  fill="#d6d3d1" /* stone-300 */
                />
              </g>
            );
          }
          const wholeH = (d.wholesale / yMax) * innerH;
          const retH   = (d.retail    / yMax) * innerH;
          return (
            <g key={i}>
              {/* Wholesale (bottom segment, brand) */}
              <rect
                x={xOf(i)}
                y={yOf(d.wholesale)}
                width={barW}
                height={wholeH}
                fill="#2d7a5f" /* brand-500 */
              >
                <title>{`${fmtDate(d.date)} — Wholesale ${formatRs(d.wholesale)}`}</title>
              </rect>
              {/* Retail (stacked on top, amber) */}
              <rect
                x={xOf(i)}
                y={yOf(total)}
                width={barW}
                height={retH}
                fill="#f59e0b" /* amber-500 */
              >
                <title>{`${fmtDate(d.date)} — Retail ${formatRs(d.retail)}`}</title>
              </rect>
            </g>
          );
        })}

        {/* X-axis labels (date) */}
        {days.map((d, i) => (
          <text
            key={i}
            x={xOf(i) + barW / 2}
            y={H - PAD.bottom + 14}
            textAnchor="middle"
            fontSize="10"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
            fill="#78716c" /* stone-500 */
          >
            {dayLabel(d.date)}
          </text>
        ))}

        {/* X-axis baseline */}
        <line
          x1={PAD.left} x2={W - PAD.right}
          y1={yOf(0)}   y2={yOf(0)}
          stroke="#d6d3d1" /* stone-300 */
          strokeWidth={1}
        />
      </svg>

      {/* Legend */}
      <div className="mt-2 flex items-center gap-4 text-xs text-stone-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#2d7a5f]" />
          Wholesale
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" />
          Retail
        </span>
      </div>
    </div>
  );
}

// ── helpers ─────────────────────────────────

function compactRs(n: number): string {
  if (n >= 1_00_00_000) return `${(n / 1_00_00_000).toFixed(1)}cr`; // crore
  if (n >= 1_00_000)    return `${(n / 1_00_000).toFixed(1)}L`;     // lakh
  if (n >= 1_000)       return `${(n / 1_000).toFixed(0)}k`;
  return String(n);
}

function dayLabel(d: Date): string {
  return d.toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString("en-PK", { weekday: "short", day: "numeric", month: "short" });
}

/** Round up to a "nice" ceiling so the axis labels are clean. */
function niceCeil(n: number): number {
  if (n <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(n)));
  const norm = n / pow;
  let nice: number;
  if      (norm <= 1)  nice = 1;
  else if (norm <= 2)  nice = 2;
  else if (norm <= 5)  nice = 5;
  else                 nice = 10;
  return nice * pow;
}

function makeTicks(max: number, steps: number): number[] {
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) out.push((max / steps) * i);
  return out;
}
