/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-owner', name: 'Clara Vance', email: 'clara@example.com', isAdmin: true, role: 'Kitty Owner' },
  { sub: 'demo-dev', name: 'Dev Patel', email: 'dev@example.com', isAdmin: false, role: 'Member' },
  { sub: 'demo-hannah', name: 'Hannah Cho', email: 'hannah@example.com', isAdmin: false, role: 'Member' },
  { sub: 'demo-viewer', name: 'Jordan Lee', email: 'jordan@example.com', isAdmin: false, role: 'Viewer' },
];

export const config: AppConfig<Schema> = {
  appId: 'settle-up',
  title: 'Settle Up',
  tagline: 'Shared expenses & minimal transfers',
  accent: 'magenta',
  logoPaths: [
    'M4 5h4v14H4z',
    'M16 5h4v14h-4z',
    'M8 8c3 0 5 8 8 8',
    'M8 16c3 0 5-8 8-8',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Ribbon Counter', end: true },
    { to: '/spike', label: 'Receipt Spike' },
    { to: '/settle', label: 'Settle' },
    { to: '/statement', label: 'Statement' },
    { to: '/currencies', label: 'Currency Drawer' },
    { to: '/about', label: 'About' },
  ],
};
