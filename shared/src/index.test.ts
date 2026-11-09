import { describe, expect, it } from 'vitest';

import { FUSEAU_HORAIRE } from './index.ts';

describe('shared', () => {
  it('expose le fuseau horaire de référence', () => {
    expect(FUSEAU_HORAIRE).toBe('Europe/Paris');
  });
});
