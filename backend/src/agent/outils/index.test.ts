import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { OUTILS } from './index.ts';

const DOSSIER = path.join(import.meta.dirname, '..', '..', '..', '..', 'voice-agent');

describe('configuration de l’agent vocal (voice-agent/)', () => {
  it('déclare exactement les outils que le backend expose', () => {
    const config = JSON.parse(readFileSync(path.join(DOSSIER, 'outils.json'), 'utf8')) as {
      outils: { nom: string; description: string }[];
    };
    expect(config.outils.map((o) => o.nom).sort()).toEqual([...OUTILS.keys()].sort());
    for (const outil of config.outils) expect(outil.description.length).toBeGreaterThan(20);
  });

  it('le prompt impose l’appel de debut_appel et interdit de confirmer sans preuve', () => {
    const prompt = readFileSync(path.join(DOSSIER, 'prompt-v0.md'), 'utf8');
    for (const nom of OUTILS.keys()) expect(prompt).toContain(`\`${nom}\``);
    expect(prompt).toContain('etat = "confirme"');
    expect(prompt).toContain('etat = "acceptee"');
    // Aucune règle métier dans le prompt : ni horaires, ni tarifs, ni numéro d'urgence.
    expect(prompt).not.toMatch(/\d+\s?€|0 800|8 h à|18 h/);
  });
});
