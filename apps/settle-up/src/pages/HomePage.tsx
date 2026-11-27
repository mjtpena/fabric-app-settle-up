import { useAsync, usePolling } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  ErrorPanel,
  Legend,
  LensBar,
  Skeleton,
  StageMessage,
  StagePage,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  ViewAsSwitch,
  ViewToggle,
  useHotkeys,
  type LegendItem,
  type TodayItem,
} from '@x10/shared/ui';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RibbonCounterSvg, type RibbonLens } from '../components/RibbonCounterSvg';
import { UNSETTLED_REMINDER_DAYS } from '../domain/config';
import {
  computeBalances,
  computePairwiseDebts,
  findSplitMismatches,
  formatMoney,
  isKittySettled,
  simplifyDebts,
} from '../domain/rules';
import { loadKittyData } from '../domain/store';
import type { Schema } from '../model';

const LENSES: Array<{ value: RibbonLens; label: string; keyHint: string }> = [
  { value: 'raw', label: 'Raw debts', keyHint: '1' },
  { value: 'simplified', label: 'Simplified', keyHint: '2' },
  { value: 'balances', label: 'Balances', keyHint: '3' },
  { value: 'currency', label: 'By currency', keyHint: '4' },
  { value: 'expense', label: 'By expense', keyHint: '5' },
];

export function HomePage() {
  const { store, me } = useApp<Schema>();
  const navigate = useNavigate();
  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<RibbonLens>('raw');
  const [viewAs, setViewAs] = useState<'owner' | 'member'>(me.isAdmin ? 'owner' : 'member');
  const [focusedMemberId, setFocusedMemberId] = useState<string | null>(null);

  const load = useCallback(() => loadKittyData(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  useHotkeys({
    '1': () => setLens('raw'),
    '2': () => setLens('simplified'),
    '3': () => setLens('balances'),
    '4': () => setLens('currency'),
    '5': () => setLens('expense'),
    v: () => setViewAs((prev) => (prev === 'owner' ? 'member' : 'owner')),
  });

  const data = state.data;
  const kitty = data?.kitty ?? null;
  const members = data?.members ?? [];
  const expenses = data?.expenses ?? [];
  const shares = data?.shares ?? [];
  const payments = data?.payments ?? [];
  const currency = kitty?.baseCurrency ?? 'AUD';

  const balances = useMemo(
    () => computeBalances(members, expenses, shares, payments),
    [members, expenses, shares, payments],
  );
  const pairwise = useMemo(
    () => computePairwiseDebts(members, expenses, shares, payments),
    [members, expenses, shares, payments],
  );
  const simplified = useMemo(() => simplifyDebts(members, balances), [members, balances]);
  const settled = useMemo(() => isKittySettled(balances), [balances]);
  const mismatches = useMemo(() => findSplitMismatches(expenses, shares), [expenses, shares]);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const myMember = useMemo(
    () => members.find((m) => m.memberSub === me.sub) ?? members[0] ?? null,
    [members, me.sub],
  );
  const myBalance = useMemo(
    () => balances.find((b) => b.memberId === myMember?.id) ?? null,
    [balances, myMember],
  );

  const activeTransfers = lens === 'raw' ? pairwise : simplified;

  const memberSentence = useMemo(() => {
    if (viewAs !== 'member' || !myMember || !myBalance) return null;
    if (Math.abs(myBalance.balance) < 0.005) {
      return `${myMember.displayName}: you are settled up ($0.00).`;
    }
    if (myBalance.balance < 0) {
      const myOuts = simplified.filter((t) => t.fromId === myMember.id);
      const parts = myOuts.map(
        (t) => `${memberById.get(t.toId)?.displayName ?? 'member'} ${formatMoney(t.amount, currency)}`,
      );
      return `${myMember.displayName}: you owe ${formatMoney(-myBalance.balance, currency)}${parts.length ? ` — pay ${parts.join(', ')}` : ''}.`;
    }
    const myIns = simplified.filter((t) => t.toId === myMember.id);
    return `${myMember.displayName}: you are owed ${formatMoney(myBalance.balance, currency)} across ${myIns.length} transfer${myIns.length === 1 ? '' : 's'}.`;
  }, [viewAs, myMember, myBalance, simplified, memberById, currency]);

  const todayItems = useMemo<TodayItem[]>(() => {
    const items: TodayItem[] = [];
    if (myMember && myBalance) {
      items.push({
        id: `me-${myMember.id}`,
        title:
          myBalance.balance >= 0
            ? `Your balance: +${formatMoney(myBalance.balance, currency)}`
            : `Your balance: ${formatMoney(myBalance.balance, currency)}`,
        meta: myBalance.balance < 0 ? 'Click to focus your ribbons' : 'Owed to you in simplified transfers',
        severity: myBalance.balance < 0 ? 'warn' : 'ok',
      });
    }

    if (kitty && !settled) {
      const ageDays = Math.floor((Date.now() - new Date(kitty.createdAt).getTime()) / 86_400_000);
      if (ageDays >= UNSETTLED_REMINDER_DAYS) {
        items.push({
          id: 'kitty-age',
          title: `Unsettled after ${ageDays} days`,
          meta: `${simplified.length} transfers remain to close ${kitty.kittyName}`,
          severity: 'warn',
        });
      }
    }

    if (mismatches.length > 0) {
      items.push({
        id: 'split-mismatch',
        title: `${mismatches.length} expense split mismatch`,
        meta: mismatches[0].title,
        severity: 'bad',
      });
    }

    if (simplified.length > 0) {
      const top = simplified[0];
      const fromName = memberById.get(top.fromId)?.displayName ?? 'Member';
      const toName = memberById.get(top.toId)?.displayName ?? 'Member';
      items.push({
        id: `top-${top.fromId}`,
        title: `Largest transfer: ${formatMoney(top.amount, currency)}`,
        meta: `${fromName} → ${toName}`,
        severity: 'info',
      });
    }

    if (payments.length > 0) {
      items.push({
        id: 'payments-count',
        title: `${payments.length} payments recorded`,
        meta: 'Open Settle to record or review references',
        severity: 'ok',
      });
    }

    return items.slice(0, 5);
  }, [myMember, myBalance, kitty, settled, simplified, mismatches, memberById, currency, payments.length]);

  const legendItems = useMemo<LegendItem[]>(
    () => [
      { label: 'Debtor spool (left)', color: '#be185d' },
      { label: 'Creditor spool (right)', color: '#c9a252' },
      { label: 'Simplified satin ribbon', color: '#e13b8c' },
      { label: 'Foreign currency (EUR)', color: '#3b82f6' },
    ],
    [],
  );

  const handleTodaySelect = (id: string) => {
    if (id.startsWith('me-') && myMember) {
      setFocusedMemberId(myMember.id);
    } else if (id.startsWith('top-')) {
      setFocusedMemberId(id.replace('top-', ''));
    } else if (id === 'payments-count' || id === 'kitty-age') {
      navigate('/settle');
    } else if (id === 'split-mismatch') {
      navigate('/spike');
    }
  };

  const handleUntangle = () => {
    setLens((prev) => (prev === 'raw' ? 'simplified' : 'raw'));
  };

  if (state.loading && !data) {
    return (
      <AppShell immersive>
        <div className="p-8">
          <Skeleton className="h-[480px] w-full" />
        </div>
      </AppShell>
    );
  }

  if (state.error) {
    return (
      <AppShell immersive>
        <div className="p-8">
          <ErrorPanel error={state.error} onRetry={state.reload} />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell immersive>
      <StagePage
        label="Haberdashery ribbon counter"
        view={view}
        title={kitty?.kittyName ?? 'Settle Up'}
        meta={`${members.length} members · ${expenses.length} expenses · ${pairwise.length} pairwise → ${simplified.length} simplified`}
        breadcrumb={[
          { label: 'Ribbon Counter', onClick: () => setFocusedMemberId(null) },
          ...(focusedMemberId ? [{ label: memberById.get(focusedMemberId)?.displayName ?? 'Member' }] : []),
        ]}
        topRight={<ViewToggle value={view} onChange={setView} stageLabel="Counter" glass={view === 'stage'} />}
        lenses={<LensBar lenses={LENSES} value={lens} onChange={setLens} />}
        legend={<Legend title="Counter key" items={legendItems} collapsible />}
        bottomRight={
          <ViewAsSwitch
            options={[
              { value: 'owner', label: 'Owner' },
              { value: 'member', label: 'Member' },
            ]}
            value={viewAs}
            onChange={setViewAs}
          />
        }
        side={
          <TodayPanel
            bare
            items={todayItems}
            activeId={focusedMemberId ? `top-${focusedMemberId}` : undefined}
            onSelect={(item) => handleTodaySelect(item.id)}
          />
        }
        sideCount={todayItems.length}
        stage={
          <div className="relative h-full w-[calc(100%-var(--side-w,0px))]">
            {memberSentence && (
              <div className="pointer-events-none absolute top-16 left-1/2 z-10 -translate-x-1/2">
                <StageMessage title={memberSentence} />
              </div>
            )}
            <RibbonCounterSvg
              baseCurrency={currency}
              members={members}
              balances={balances}
              pairwise={pairwise}
              simplified={simplified}
              expenses={expenses}
              lens={lens}
              focusedMemberId={focusedMemberId}
              highlightMemberId={viewAs === 'member' ? (myMember?.id ?? null) : null}
              onSelectMember={setFocusedMemberId}
              onUntangle={handleUntangle}
            />
          </div>
        }
        list={
          <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6" data-testid="list-view">
            <StatStrip>
              <Stat label="Pairwise debts" value={String(pairwise.length)} />
              <Stat label="Simplified transfers" value={String(simplified.length)} />
              <Stat label="Expenses" value={String(expenses.length)} />
              <Stat label="Status" value={settled ? 'Settled' : kitty?.closed ? 'Closed' : 'Open'} />
            </StatStrip>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-fg">
                  {lens === 'raw' ? 'Pairwise transfers' : 'Simplified transfers'} ({activeTransfers.length})
                </h2>
                <Badge tone="info">{lens === 'raw' ? 'Raw debts' : 'Min cash flow'}</Badge>
              </div>
              <TableWrap>
                <Table data-testid="transfers-table">
                  <thead>
                    <Tr>
                      <Th>From</Th>
                      <Th>To</Th>
                      <Th numeric>Amount ({currency})</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {activeTransfers.map((t) => (
                      <Tr key={t.id}>
                        <Td>{memberById.get(t.fromId)?.displayName ?? t.fromId}</Td>
                        <Td>{memberById.get(t.toId)?.displayName ?? t.toId}</Td>
                        <Td numeric>{formatMoney(t.amount, currency)}</Td>
                      </Tr>
                    ))}
                    {activeTransfers.length === 0 && (
                      <Tr>
                        <Td colSpan={3} className="text-center text-muted">
                          No transfers required — everyone is settled.
                        </Td>
                      </Tr>
                    )}
                  </tbody>
                </Table>
              </TableWrap>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-semibold text-fg">Member balances</h2>
              <TableWrap>
                <Table data-testid="balances-table">
                  <thead>
                    <Tr>
                      <Th>Member</Th>
                      <Th numeric>Paid</Th>
                      <Th numeric>Owed</Th>
                      <Th numeric>Payments net</Th>
                      <Th numeric>Balance</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {balances.map((b) => (
                      <Tr key={b.memberId}>
                        <Td className="font-medium">{b.displayName}</Td>
                        <Td numeric>{formatMoney(b.paid, currency)}</Td>
                        <Td numeric>{formatMoney(b.owed, currency)}</Td>
                        <Td numeric>{formatMoney(b.paymentsOut - b.paymentsIn, currency)}</Td>
                        <Td numeric className="font-semibold">
                          {b.balance > 0 ? '+' : ''}
                          {formatMoney(b.balance, currency)}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            </section>
          </div>
        }
      />
    </AppShell>
  );
}
