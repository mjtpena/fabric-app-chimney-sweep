/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-admin', name: 'Nora Lind', email: 'nora@example.com', isAdmin: true, role: 'Owner' },
  { sub: 'demo-user', name: 'Devon Park', email: 'devon@example.com', isAdmin: false, role: 'Engineer' },
];

export const config: AppConfig<Schema> = {
  appId: 'chimney-sweep',
  title: 'Chimney Sweep',
  tagline: 'Cloud Cost Drift',
  accent: 'slate',
  logoPaths: [
    'M6 21V11h5v10',
    'M5 11h7',
    'M14 21v-7h5v7',
    'M13 14h7',
    'M8.5 11c0-2.5 2-3.5 3.5-5s2-3 4-3',
    'M16.5 14c0-1.8 1.4-2.5 2.5-3.5',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Skyline', end: true },
    { to: '/flue', label: 'Flue' },
    { to: '/soot-book', label: 'Soot book' },
    { to: '/sweep', label: 'Sweep' },
    { to: '/draught-gauge', label: 'Draught gauge' },
    { to: '/about', label: 'About' },
  ],
};
