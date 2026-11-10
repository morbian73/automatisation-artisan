// Outils partagés par les tests (jamais utilisés en production).
import { inject } from 'vitest';

import { chargerConfig, type Config } from './config.ts';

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
