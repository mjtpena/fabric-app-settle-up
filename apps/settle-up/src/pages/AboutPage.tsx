import { AppShell } from '@x10/shared/runtime';
import { Callout, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import {
  DEFAULT_BASE_CURRENCY,
  EXACT_TOLERANCE,
  PERCENT_TOLERANCE,
  PERCENT_TOTAL,
  SETTLED_EPSILON,
  UNSETTLED_REMINDER_DAYS,
} from '../domain/config';

export function AboutPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
        <PageHeader title="About Settle Up" meta="Day 6.5 · Shared Expenses & Min-Cash-Flow Simplification" />

        <Section title="What it solves">
          <p className="text-sm leading-relaxed text-fg">
            The December team lunch, the group gift and the offsite taxis were each paid by someone different, some in
            euros. Settle Up logs who paid what and for whom (equal, shares, percentages or exact), locks the FX rate on
            the day, and computes the smallest set of payments that settles the group.
          </p>
        </Section>

        <Section title="Rules & thresholds">
          <TableWrap>
            <Table>
              <thead>
                <Tr>
                  <Th>Rule</Th>
                  <Th>Threshold / Formula</Th>
                </Tr>
              </thead>
              <tbody>
                <Tr>
                  <Td className="font-medium">Base conversion</Td>
                  <Td className="font-mono text-xs">round(amount × (1 + tipPct) × fxRate, 2)</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Largest-remainder split</Td>
                  <Td className="font-mono text-xs">
                    Σ owed = base exactly; percent = {PERCENT_TOTAL}% (±{PERCENT_TOLERANCE}); exact (±{EXACT_TOLERANCE})
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Balances</Td>
                  <Td className="font-mono text-xs">paid − owed + paymentsOut − paymentsIn; Σ balance = 0</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Min-cash-flow simplification</Td>
                  <Td className="font-mono text-xs">Greedy largest creditor ↔ largest debtor; ≤ n − 1 transfers</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Settled tolerance</Td>
                  <Td className="font-mono text-xs">|balance| &lt; {SETTLED_EPSILON} ({DEFAULT_BASE_CURRENCY})</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Unsettled reminder</Td>
                  <Td className="font-mono text-xs">{UNSETTLED_REMINDER_DAYS} days after kitty creation</Td>
                </Tr>
              </tbody>
            </Table>
          </TableWrap>
        </Section>

        <Callout tone="info" title="Advisory note">
          Settle Up supports informal group expense tracking and reimbursement calculations; it is not financial,
          accounting or tax advice.
        </Callout>
      </div>
    </AppShell>
  );
}
