// Outils partagés par les tests (jamais utilisés en production).
import { randomInt } from 'node:crypto';

import type { FastifyInstance } from 'fastify';
import { inject } from 'vitest';

import type { ReponseOutil } from './agent/types.ts';
import { creerApp } from './app.ts';
import { signerCorps } from './appels/routes.ts';
import { creerBdd, type Bdd } from './bdd/client.ts';
import {
  creerEntrepriseComplete,
  type EntrepriseCreee,
  type NouvelleEntreprise,
} from './bdd/seed.ts';
import { AgendaLocal } from './calendrier/agenda.ts';
import { creerHorlogeReglable, type HorlogeReglable } from './commun/horloge.ts';
import { chargerConfig, type Config } from './config.ts';
import type { Dependances } from './dependances.ts';
import { FauxEmail, FauxSms } from './fournisseurs/messagerie.ts';
import { FauxGeocodeur } from './geocodage/geocodeur.ts';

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

/** Numéro fictif unique (plages réservées à la fiction : 04 65 71 … et 06 39 98 …). */
export function numeroFictif(mobile = false): string {
  const suite = String(randomInt(0, 1_000_000)).padStart(6, '0');
  return mobile ? `+33639${suite}` : `+33465${suite}`;
}

export interface Banc {
  app: FastifyInstance;
  deps: Dependances & {
    sms: FauxSms;
    email: FauxEmail;
    agenda: AgendaLocal;
    geocodeur: FauxGeocodeur;
  };
  bdd: Bdd;
  temps: HorlogeReglable;
  /** Crée une entreprise isolée (numéros uniques) pour un test. */
  entreprise: (e?: Partial<NouvelleEntreprise>) => Promise<EntrepriseCreee>;
  /** Appelle un outil de l'agent comme le ferait le fournisseur vocal. */
  outil: (
    nom: string,
    appel: { call_id: string; numero: string; appelant?: string | null },
    args?: Record<string, unknown>,
    toolCallId?: string,
  ) => Promise<ReponseOutil>;
  /** Envoie le webhook de fin d'appel, correctement signé. */
  finAppel: (charge: Record<string, unknown>) => Promise<{ statusCode: number; corps: unknown }>;
  fermer: () => Promise<void>;
}

/** Jeudi 12 novembre 2026, 9 h (heure de Paris) : date de référence des tests. */
export const DATE_DE_TEST = '2026-11-12T09:00';

let compteur = 0;

export async function creerBanc(dateIso: string = DATE_DE_TEST): Promise<Banc> {
  const config = configDeTest();
  const bdd = creerBdd(config.DATABASE_URL);
  await bdd.$connect();
  const temps = creerHorlogeReglable(dateIso);
  const deps = {
    config,
    bdd,
    horloge: temps.horloge,
    sms: new FauxSms(),
    email: new FauxEmail(),
    agenda: new AgendaLocal(bdd),
    geocodeur: new FauxGeocodeur(),
  };
  const app = creerApp(deps);

  return {
    app,
    deps,
    bdd,
    temps,
    entreprise: (e = {}) =>
      creerEntrepriseComplete(bdd, {
        raison_sociale: 'Plomberie Test',
        prenom: 'Julien',
        nom: 'Test',
        numero: numeroFictif(),
        mobile: numeroFictif(true),
        email: `artisan-${String(randomInt(0, 1_000_000_000))}@test.invalid`,
        communes: ['73065'],
        centre: { latitude: 45.5646, longitude: 5.9178, rayon_km: 10 },
        ...e,
      }),
    outil: async (nom, appel, args = {}, toolCallId) => {
      compteur += 1;
      const reponse = await app.inject({
        method: 'POST',
        url: `/agent/tools/${nom}`,
        headers: { 'x-agent-secret': config.AGENT_TOOLS_SECRET },
        payload: {
          call_id: appel.call_id,
          tool_call_id: toolCallId ?? `tc-${String(compteur)}-${String(randomInt(0, 1_000_000))}`,
          numero_appele: appel.numero,
          numero_appelant: appel.appelant === undefined ? '+33639000000' : appel.appelant,
          arguments: args,
        },
      });
      if (reponse.statusCode !== 200) {
        throw new Error(`Outil ${nom} : HTTP ${String(reponse.statusCode)}`);
      }
      return reponse.json<ReponseOutil>();
    },
    finAppel: async (charge) => {
      const corps = JSON.stringify({ type: 'fin_appel', ...charge });
      const reponse = await app.inject({
        method: 'POST',
        url: '/webhooks/voix/faux',
        headers: {
          'content-type': 'application/json',
          'x-webhook-signature': signerCorps(corps, config.VOIX_WEBHOOK_SECRET),
        },
        payload: corps,
      });
      return { statusCode: reponse.statusCode, corps: reponse.json() };
    },
    fermer: async () => {
      await app.close();
      await bdd.$disconnect();
    },
  };
}

/** Identifiant d'appel unique pour un test. */
export function idAppel(prefixe = 'appel'): string {
  return `${prefixe}-${String(randomInt(0, 1_000_000_000))}`;
}
