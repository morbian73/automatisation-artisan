import { describe, expect, it } from 'vitest';

import { etatSante } from './sante.ts';

describe('etatSante', () => {
  it('indique que le backend fonctionne', () => {
    expect(etatSante()).toEqual({ statut: 'ok', fuseau: 'Europe/Paris' });
  });
});
