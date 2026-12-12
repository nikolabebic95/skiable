import type { StatusAdapter } from '../scripts/lib/types.ts';

// Register new resorts here: folder name -> lazy adapter import.
// Lazy so that one broken adapter module only fails its own resort.
export const registry: Record<string, () => Promise<{ default: StatusAdapter }>> = {
  schmitten: () => import('./schmitten/adapter.ts'),
  kitzsteinhorn: () => import('./kitzsteinhorn/adapter.ts'),
  saalbach: () => import('./saalbach/adapter.ts'),
  kopaonik: () => import('./kopaonik/adapter.ts'),
  valgardena: () => import('./valgardena/adapter.ts'),
  altabadia: () => import('./altabadia/adapter.ts'),
  arabba: () => import('./arabba/adapter.ts'),
  valdifassa: () => import('./valdifassa/adapter.ts'),
  kitzbuehel: () => import('./kitzbuehel/adapter.ts'),
  hintertux: () => import('./hintertux/adapter.ts'),
  stubai: () => import('./stubai/adapter.ts'),
  pitztal: () => import('./pitztal/adapter.ts'),
  kaunertal: () => import('./kaunertal/adapter.ts'),
  soelden: () => import('./soelden/adapter.ts'),
  nassfeld: () => import('./nassfeld/adapter.ts'),
  badkleinkirchheim: () => import('./badkleinkirchheim/adapter.ts'),
  turracherhoehe: () => import('./turracherhoehe/adapter.ts'),
  gerlitzen: () => import('./gerlitzen/adapter.ts'),
  moelltal: () => import('./moelltal/adapter.ts'),
  jahorina: () => import('./jahorina/adapter.ts'),
  zlatibor: () => import('./zlatibor/adapter.ts'),
  staraplanina: () => import('./staraplanina/adapter.ts'),
  kolasin: () => import('./kolasin/adapter.ts'),
  livigno: () => import('./livigno/adapter.ts'),
  kronplatz: () => import('./kronplatz/adapter.ts'),
  cortina: () => import('./cortina/adapter.ts'),
  skiwelt: () => import('./skiwelt/adapter.ts'),
  obertauern: () => import('./obertauern/adapter.ts'),
};
