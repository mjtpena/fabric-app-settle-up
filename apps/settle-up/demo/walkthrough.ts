import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Settle Up — Shared Expenses',
  scenes: [
    {
      name: 'Ribbon Counter',
      path: '/',
      steps: [
        {
          say: 'After the December team lunch and offsite taxis, everyone owes everyone a few dollars in two currencies.',
        },
        {
          say: 'Settle Up lays the group out on a haberdashery ribbon counter: debtor spools on the left, creditor spools on the right.',
        },
        {
          say: 'Right now, eleven pairwise ribbons cross the counter.',
        },
        {
          action: async (page) => {
            await page.getByTestId('untangle-btn').click();
          },
          say: 'One click on Untangle runs min-cash-flow simplification, collapsing eleven pairwise debts into five minimal transfers.',
        },
        {
          action: async (page) => {
            await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Balances/ }).click();
          },
          say: 'The Balances lens shows each spool’s paid and owed totals directly on the counter.',
        },
        {
          action: async (page) => {
            await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /By currency/ }).click();
          },
          say: 'Switching to By currency highlights the euro receipts converted at the rate locked on the day.',
        },
        {
          action: async (page) => {
            await page.getByRole('button', { name: /Largest transfer/ }).click();
          },
          say: 'Clicking an item in Today focuses that member’s spool and ribbons immediately.',
        },
        {
          action: async (page) => {
            await page.getByRole('radio', { name: 'Member' }).click();
          },
          say: 'Switching View As to Member highlights your own ribbons and states what you owe in one plain sentence.',
        },
        {
          action: async (page) => {
            await page.getByRole('radio', { name: 'List' }).click();
          },
          say: 'The accessible List view mirrors the exact same transfers and zero-sum balances table.',
        },
      ],
    },
    {
      name: 'Receipt Spike & Settle',
      path: '/spike',
      steps: [
        {
          say: 'Receipt Spike logs new expenses with equal, shares, percentage, or exact splits using largest-remainder cent allocation.',
        },
        {
          action: async (page) => {
            await page.getByLabel('Description').fill('Harbour ferry return');
            await page.getByLabel('Amount').fill('70');
            await page.getByRole('button', { name: 'Add expense' }).click();
          },
          say: 'Adding a receipt recomputes every share so the sum of owed amounts equals the base total to the exact cent.',
        },
      ],
    },
    {
      name: 'Record Payment',
      path: '/settle',
      steps: [
        {
          say: 'In Settle, one click fills any suggested minimal transfer with a payment reference.',
        },
        {
          action: async (page) => {
            await page.getByRole('button', { name: 'Fill payment' }).first().click();
            await page.getByRole('button', { name: 'Record payment' }).click();
          },
          say: 'Recording the payment snips that ribbon and shrinks the spools on the counter.',
        },
        {
          say: 'Settle Up keeps shared group expenses transparent, verifiable, and down to the fewest transfers possible.',
        },
      ],
    },
  ],
};
