// Outils partagés par les tests (jamais utilisés en production).
import { inject } from 'vitest';

import { creerBancAvecConfig, DATE_DE_REFERENCE, type Banc } from './banc/banc.ts';
import { chargerConfig, type Config } from './config.ts';

export { idAppel, numeroFictif, type Banc } from './banc/banc.ts';

/** Configuration factice : secrets de test sans valeur, base temporaire des tests. */
export function configDeTest(surcharge: Record<string, string> = {}): Config {
  return chargerConfig({
    NODE_ENV: 'test',
    DATABASE_URL: inject('urlBdd'),
    AGENT_TOOLS_SECRET: 'secret-agent-de-test-'.padEnd(40, 'x'),
    JETON_CRENEAU_SECRET: 'secret-creneau-de-test-'.padEnd(40, 'x'),
    JETON_MISSION_SECRET: 'secret-mission-de-test-'.padEnd(40, 'x'),
    SESSION_SECRET: 'secret-session-de-test-'.padEnd(40, 'x'),
    VOIX_WEBHOOK_SECRET: 'secret-webhook-de-test-'.padEnd(40, 'x'),
    CHIFFREMENT_CLE: Buffer.alloc(32, 1).toString('base64'),
    ...surcharge,
  });
}

/** Jeudi 12 novembre 2026, 9 h (heure de Paris) : date de référence des tests. */
export const DATE_DE_TEST = DATE_DE_REFERENCE;

export function creerBanc(dateIso: string = DATE_DE_TEST): Promise<Banc> {
  return creerBancAvecConfig(configDeTest(), dateIso);
}
