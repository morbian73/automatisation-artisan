import { describe, expect, it } from 'vitest';

import { masquerEmail, masquerTelephone, masquerTelephonesDansTexte } from './masquage.ts';

describe('masquage des données personnelles (test 12 de TESTS.md)', () => {
  it('masque un téléphone', () => {
    expect(masquerTelephone('+33612345678')).toBe('+336******78');
    expect(masquerTelephone('12345')).toBe('*****');
    expect(masquerTelephone(null)).toBe('(aucun)');
  });

  it('masque un e-mail', () => {
    expect(masquerEmail('jean.dupont@exemple.fr')).toBe('j***@exemple.fr');
    expect(masquerEmail('pas-un-email')).toBe('***');
  });

  it('masque les téléphones dans un texte libre', () => {
    const texte = 'Rappeler au 06 12 34 56 78 ou au +33612345678 avant 18 h.';
    const masque = masquerTelephonesDansTexte(texte);
    expect(masque).not.toMatch(/\d{2} \d{2} \d{2}/);
    expect(masque).not.toContain('612345678');
    expect(masque).toContain('avant 18 h');
  });
});
