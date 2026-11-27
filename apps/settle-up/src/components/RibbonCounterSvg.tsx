import { useReducedMotion, useThemeColors } from '@x10/shared/ui';
import { useMemo, useState } from 'react';

import { formatMoney, type MemberBalance, type Transfer } from '../domain/rules';
import type { Expense, Member } from '../model';

export type RibbonLens = 'raw' | 'simplified' | 'balances' | 'currency' | 'expense';

interface RibbonCounterSvgProps {
  baseCurrency: string;
  members: Member[];
  balances: MemberBalance[];
  pairwise: Transfer[];
  simplified: Transfer[];
  expenses: Expense[];
  lens: RibbonLens;
  focusedMemberId: string | null;
  highlightMemberId: string | null;
  onSelectMember: (memberId: string | null) => void;
  onUntangle: () => void;
}

const W = 920;
const H = 560;
const LEFT_X = 165;
const RIGHT_X = 755;
const SPOOL_W = 54;

export function RibbonCounterSvg({
  baseCurrency,
  members,
  balances,
  pairwise,
  simplified,
  expenses,
  lens,
  focusedMemberId,
  highlightMemberId,
  onSelectMember,
  onUntangle,
}: RibbonCounterSvgProps) {
  const reducedMotion = useReducedMotion();
  const colors = useThemeColors();
  const [hoveredTransferId, setHoveredTransferId] = useState<string | null>(null);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const activeTransfers = lens === 'raw' ? pairwise : simplified;
  const isSimplified = lens !== 'raw';

  // Split members into debtors (left column) and creditors (right column)
  // Include zero-balance members who still participate in raw pairwise transfers so every ribbon renders
  const { debtors, creditors, maxAbsBalance } = useMemo(() => {
    const activeIds = new Set<string>();
    for (const t of activeTransfers) {
      activeIds.add(t.fromId);
      activeIds.add(t.toId);
    }
    const d = balances
      .filter((b) => b.balance < -0.004 || (Math.abs(b.balance) <= 0.004 && activeIds.has(b.memberId)))
      .sort((a, b) => a.balance - b.balance);
    const c = balances.filter((b) => b.balance > 0.004).sort((a, b) => b.balance - a.balance);
    const maxB = Math.max(1, ...balances.map((b) => Math.abs(b.balance)));
    return { debtors: d, creditors: c, maxAbsBalance: maxB };
  }, [balances, activeTransfers]);

  // Compute spool geometry (y, height) for left (debtors) and right (creditors)
  const spoolRects = useMemo(() => {
    const map = new Map<string, { x: number; y: number; h: number; side: 'left' | 'right'; balance: MemberBalance }>();
    const layoutColumn = (list: MemberBalance[], x: number, side: 'left' | 'right') => {
      if (list.length === 0) return;
      const topPad = 86;
      const bottomPad = 68;
      const availH = H - topPad - bottomPad;
      const gap = 16;
      const totalGap = gap * Math.max(0, list.length - 1);
      const rawHeights = list.map((b) => Math.max(36, (Math.abs(b.balance) / maxAbsBalance) * 140));
      const sumRaw = rawHeights.reduce((a, b) => a + b, 0);
      const scale = sumRaw + totalGap > availH ? (availH - totalGap) / sumRaw : 1;
      const scaled = rawHeights.map((h) => Math.max(32, h * scale));
      const totalUsed = scaled.reduce((a, b) => a + b, 0) + totalGap;
      let cursor = topPad + (availH - totalUsed) / 2;
      list.forEach((b, idx) => {
        const h = scaled[idx];
        map.set(b.memberId, { x, y: cursor, h, side, balance: b });
        cursor += h + gap;
      });
    };
    layoutColumn(debtors, LEFT_X, 'left');
    layoutColumn(creditors, RIGHT_X, 'right');
    return map;
  }, [debtors, creditors, maxAbsBalance]);

  // Compute EUR share per member for currency lens
  const eurByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      if (e.currency !== baseCurrency) {
        map.set(e.paidById, (map.get(e.paidById) ?? 0) + e.amount * e.fxRate);
      }
    }
    return map;
  }, [expenses, baseCurrency]);

  // Compute ribbons with non-overlapping anchor offsets on each spool
  const ribbons = useMemo(() => {
    const maxAmount = Math.max(1, ...activeTransfers.map((t) => t.amount));
    const leftUsage = new Map<string, number>();
    const rightUsage = new Map<string, number>();

    return activeTransfers
      .map((t, idx) => {
        const fromSpool = spoolRects.get(t.fromId);
        const toSpool = spoolRects.get(t.toId);
        if (!fromSpool || !toSpool) return null;

        const strokeW = Math.max(4, Math.min(28, (t.amount / maxAmount) * 24));
        const lOff = leftUsage.get(t.fromId) ?? 0;
        const rOff = rightUsage.get(t.toId) ?? 0;
        leftUsage.set(t.fromId, lOff + strokeW * 0.65 + 3);
        rightUsage.set(t.toId, rOff + strokeW * 0.65 + 3);

        const x1 = fromSpool.side === 'left' ? fromSpool.x + SPOOL_W / 2 : fromSpool.x - SPOOL_W / 2;
        const x2 = toSpool.side === 'right' ? toSpool.x - SPOOL_W / 2 : toSpool.x + SPOOL_W / 2;
        const y1 = Math.min(fromSpool.y + fromSpool.h - 10, fromSpool.y + 12 + lOff);
        const y2 = Math.min(toSpool.y + toSpool.h - 10, toSpool.y + 12 + rOff);

        const cpOffset = Math.abs(x2 - x1) * 0.44;
        const c1x = fromSpool.side === 'left' ? x1 + cpOffset : x1 - cpOffset;
        const c2x = toSpool.side === 'right' ? x2 - cpOffset : x2 + cpOffset;
        const d = `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;

        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;

        return {
          transfer: t,
          idx,
          d,
          strokeW,
          mx,
          my,
          fromName: memberById.get(t.fromId)?.displayName ?? 'Member',
          toName: memberById.get(t.toId)?.displayName ?? 'Member',
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }, [activeTransfers, spoolRects, memberById]);

  const activeFocus = focusedMemberId ?? highlightMemberId;
  const isDark = colors.dark;

  // Haberdashery material tokens derived from theme
  const fgColor = isDark ? '#f5f2f7' : '#1f1924';
  const borderColor = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(31,25,36,0.16)';
  const counterBg = isDark ? '#18141c' : '#faf6f0';
  const counterGrain = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(90,60,40,0.04)';
  const woodCap = isDark ? '#5a4332' : '#c79f74';
  const woodCapStroke = isDark ? '#8c6b50' : '#8b633c';
  const brass = isDark ? '#d4af6a' : '#b88936';
  const labelBg = isDark ? 'rgba(24,20,28,0.88)' : 'rgba(255,252,247,0.92)';

  const transitionStyle = reducedMotion ? undefined : { transition: 'all 420ms cubic-bezier(0.22, 1, 0.36, 1)' };

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden select-none"
      style={{ background: counterBg }}
      data-testid="ribbon-counter-stage"
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-full max-h-[680px] w-full max-w-[1040px]"
        role="img"
        aria-label={`Haberdashery ribbon counter showing ${activeTransfers.length} ${isSimplified ? 'simplified' : 'pairwise'} transfers`}
      >
        <defs>
          <pattern id="counter-linen" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke={counterGrain} strokeWidth="1" />
          </pattern>
          <linearGradient id="ribbon-satin-magenta" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isDark ? '#c02678' : '#b81d6e'} stopOpacity="0.88" />
            <stop offset="50%" stopColor={isDark ? '#f472b6' : '#e13b8c'} stopOpacity="0.96" />
            <stop offset="100%" stopColor={isDark ? '#9d175b' : '#9c1759'} stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id="ribbon-satin-raw" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isDark ? '#a85597' : '#8f4a82'} stopOpacity="0.72" />
            <stop offset="50%" stopColor={isDark ? '#d4a373' : '#b87d4b'} stopOpacity="0.82" />
            <stop offset="100%" stopColor={isDark ? '#9d4edd' : '#7b3e8a'} stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="ribbon-satin-eur" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#60a5fa" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="spool-thread-debtor" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isDark ? '#701a4b' : '#9d175b'} />
            <stop offset="45%" stopColor={isDark ? '#be185d' : '#db2777'} />
            <stop offset="100%" stopColor={isDark ? '#500724' : '#831843'} />
          </linearGradient>
          <linearGradient id="spool-thread-creditor" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isDark ? '#4a3520' : '#9a6f2e'} />
            <stop offset="45%" stopColor={isDark ? '#c9a252' : '#d4a84f'} />
            <stop offset="100%" stopColor={isDark ? '#3a2816' : '#7c5721'} />
          </linearGradient>
        </defs>

        {/* Haberdashery counter surface */}
        <rect x="0" y="0" width={W} height={H} fill="url(#counter-linen)" />

        {/* Brass measuring rule along bottom of counter */}
        <line x1="90" y1={H - 34} x2={W - 90} y2={H - 34} stroke={brass} strokeWidth="1.5" strokeOpacity="0.55" />
        {Array.from({ length: 19 }, (_, i) => {
          const tx = 90 + i * 41;
          const tall = i % 3 === 0;
          return (
            <line
              key={i}
              x1={tx}
              y1={H - 34}
              x2={tx}
              y2={H - 34 + (tall ? 9 : 5)}
              stroke={brass}
              strokeWidth="1"
              strokeOpacity="0.5"
            />
          );
        })}

        {/* Column headings */}
        <text
          x={LEFT_X}
          y="48"
          textAnchor="middle"
          fill={colors.muted}
          fontSize="11"
          fontWeight="600"
          letterSpacing="0.14em"
        >
          DEBTOR SPOOLS ({debtors.length})
        </text>
        <text
          x={RIGHT_X}
          y="48"
          textAnchor="middle"
          fill={colors.muted}
          fontSize="11"
          fontWeight="600"
          letterSpacing="0.14em"
        >
          CREDITOR SPOOLS ({creditors.length})
        </text>

        {/* Centre transfer count medallion */}
        <g transform={`translate(${W / 2}, 44)`}>
          <rect
            x="-126"
            y="-18"
            width="252"
            height="32"
            rx="16"
            fill={labelBg}
            stroke={brass}
            strokeWidth="1"
            strokeOpacity="0.65"
          />
          <text
            x="0"
            y="3"
            textAnchor="middle"
            fill={fgColor}
            fontSize="12"
            fontWeight="600"
            data-testid="ribbon-count-badge"
          >
            {lens === 'raw'
              ? `${pairwise.length} pairwise ribbons`
              : `${pairwise.length} → ${simplified.length} simplified transfers`}
          </text>
        </g>

        {/* Ribbons */}
        <g data-testid="ribbons-group">
          {ribbons.map((r) => {
            const isHighlighted =
              !activeFocus || r.transfer.fromId === activeFocus || r.transfer.toId === activeFocus;
            const isHovered = hoveredTransferId === r.transfer.id;
            const strokeUrl =
              lens === 'currency' && (eurByMember.get(r.transfer.toId) ?? 0) > 0
                ? 'url(#ribbon-satin-eur)'
                : isSimplified
                  ? 'url(#ribbon-satin-magenta)'
                  : 'url(#ribbon-satin-raw)';

            return (
              <g
                key={r.transfer.id}
                style={{
                  opacity: isHighlighted ? (isHovered ? 1 : 0.88) : 0.16,
                  cursor: 'pointer',
                  ...transitionStyle,
                }}
                onMouseEnter={() => setHoveredTransferId(r.transfer.id)}
                onMouseLeave={() => setHoveredTransferId(null)}
                onClick={() => onSelectMember(r.transfer.fromId)}
                data-testid={`ribbon-band-${r.idx}`}
              >
                {/* Satin ribbon body */}
                <path
                  d={r.d}
                  fill="none"
                  stroke={strokeUrl}
                  strokeWidth={r.strokeW}
                  strokeLinecap="round"
                  style={transitionStyle}
                />
                {/* Subtle satin highlight thread along center */}
                <path
                  d={r.d}
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth={Math.max(1, r.strokeW * 0.18)}
                  strokeLinecap="round"
                  style={transitionStyle}
                />
                {/* Amount pill on simplified ribbons or hovered ribbon */}
                {(isSimplified || isHovered) && isHighlighted && (
                  <g transform={`translate(${r.mx}, ${r.my})`}>
                    <rect
                      x="-36"
                      y="-11"
                      width="72"
                      height="22"
                      rx="11"
                      fill={labelBg}
                      stroke={isHovered ? brass : borderColor}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fill={fgColor}
                      fontSize="11"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fontWeight="600"
                    >
                      {formatMoney(r.transfer.amount, baseCurrency)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Spools (debtors on left, creditors on right) */}
        {[...spoolRects.values()].map((sp) => {
          const isLeft = sp.side === 'left';
          const isSelected = activeFocus === sp.balance.memberId;
          const dimmed = activeFocus && !isSelected;
          const labelX = isLeft ? sp.x - SPOOL_W / 2 - 14 : sp.x + SPOOL_W / 2 + 14;
          const anchor = isLeft ? 'end' : 'start';
          const threadFill = isLeft ? 'url(#spool-thread-debtor)' : 'url(#spool-thread-creditor)';

          return (
            <g
              key={sp.balance.memberId}
              style={{ opacity: dimmed ? 0.45 : 1, cursor: 'pointer', ...transitionStyle }}
              onClick={() =>
                onSelectMember(focusedMemberId === sp.balance.memberId ? null : sp.balance.memberId)
              }
              role="button"
              tabIndex={0}
              aria-label={`${sp.balance.displayName}, balance ${formatMoney(sp.balance.balance, baseCurrency)}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectMember(focusedMemberId === sp.balance.memberId ? null : sp.balance.memberId);
                }
              }}
              data-testid={`spool-${sp.balance.memberId}`}
            >
              {/* Selection halo */}
              {isSelected && (
                <rect
                  x={sp.x - SPOOL_W / 2 - 6}
                  y={sp.y - 6}
                  width={SPOOL_W + 12}
                  height={sp.h + 12}
                  rx="10"
                  fill="none"
                  stroke={brass}
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
              )}

              {/* Wound thread body */}
              <rect
                x={sp.x - SPOOL_W / 2 + 4}
                y={sp.y + 7}
                width={SPOOL_W - 8}
                height={Math.max(12, sp.h - 14)}
                rx="4"
                fill={threadFill}
                style={transitionStyle}
              />

              {/* Horizontal thread wind lines */}
              {Array.from({ length: Math.max(2, Math.floor((sp.h - 18) / 7)) }, (_, wi) => (
                <line
                  key={wi}
                  x1={sp.x - SPOOL_W / 2 + 5}
                  y1={sp.y + 12 + wi * 7}
                  x2={sp.x + SPOOL_W / 2 - 5}
                  y2={sp.y + 12 + wi * 7}
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1"
                />
              ))}

              {/* Top wooden flange */}
              <rect
                x={sp.x - SPOOL_W / 2}
                y={sp.y}
                width={SPOOL_W}
                height="8"
                rx="3"
                fill={woodCap}
                stroke={woodCapStroke}
                strokeWidth="1"
              />
              {/* Bottom wooden flange */}
              <rect
                x={sp.x - SPOOL_W / 2}
                y={sp.y + sp.h - 8}
                width={SPOOL_W}
                height="8"
                rx="3"
                fill={woodCap}
                stroke={woodCapStroke}
                strokeWidth="1"
              />

              {/* Brass pin center */}
              <circle cx={sp.x} cy={sp.y + 4} r="2" fill={brass} />
              <circle cx={sp.x} cy={sp.y + sp.h - 4} r="2" fill={brass} />

              {/* Member name & balance label */}
              <text
                x={labelX}
                y={sp.y + sp.h / 2 - 3}
                textAnchor={anchor}
                fill={fgColor}
                fontSize="13"
                fontWeight="600"
              >
                {sp.balance.displayName}
              </text>
              <text
                x={labelX}
                y={sp.y + sp.h / 2 + 13}
                textAnchor={anchor}
                fill={isLeft ? (isDark ? '#f472b6' : '#be185d') : brass}
                fontSize="12"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fontWeight="600"
              >
                {sp.balance.balance > 0 ? '+' : ''}
                {formatMoney(sp.balance.balance, baseCurrency)}
              </text>

              {/* Extra breakdown under Balances lens */}
              {lens === 'balances' && (
                <text
                  x={labelX}
                  y={sp.y + sp.h / 2 + 27}
                  textAnchor={anchor}
                  fill={colors.muted}
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  paid {formatMoney(sp.balance.paid, baseCurrency)} · owed {formatMoney(sp.balance.owed, baseCurrency)}
                </text>
              )}
            </g>
          );
        })}

        {/* Settled state celebration (calm, festive brass seal) */}
        {activeTransfers.length === 0 && (
          <g transform={`translate(${W / 2}, ${H / 2})`}>
            <circle cx="0" cy="0" r="64" fill={labelBg} stroke={brass} strokeWidth="2" />
            <text x="0" y="-6" textAnchor="middle" fill={fgColor} fontSize="16" fontWeight="600">
              All Settled
            </text>
            <text x="0" y="16" textAnchor="middle" fill={colors.muted} fontSize="12">
              Every balance is $0.00
            </text>
          </g>
        )}
      </svg>

      {/* Untangle primary stage button */}
      {pairwise.length > simplified.length && (
        <div className="pointer-events-auto absolute top-4 left-4 z-20 md:top-auto md:bottom-20 md:left-1/2 md:-translate-x-1/2">
          <button
            type="button"
            onClick={onUntangle}
            data-testid="untangle-btn"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-accent-7 bg-accent-9 px-5 py-2 text-sm font-semibold text-white shadow-lg transition hover:bg-accent-10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-8"
          >
            {lens === 'raw'
              ? `Untangle (${pairwise.length} → ${simplified.length})`
              : `Show Raw Debts (${pairwise.length})`}
          </button>
        </div>
      )}
    </div>
  );
}
