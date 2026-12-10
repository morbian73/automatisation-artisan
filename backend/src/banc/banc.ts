// Banc d'essai : le vrai serveur, branché sur de FAUX fournisseurs (SMS, e-mail, agenda,
// géocodeur) et une horloge réglable. Utilisé par les tests et par `pnpm test:appels`.
// Rien ici ne tourne en production.
import { randomInt } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import type { ReponseOutil } from '../agent/types.ts';
import { creerApp } from '../app.ts';
import { signerCorps } from '../appels/routes.ts';
import { creerBdd, type Bdd } from '../bdd/client.ts';
import {
  creerEntrepriseComplete,
  type EntrepriseCreee,
  type NouvelleEntreprise,
} from '../bdd/seed.ts';
import { AgendaLocal } from '../calendrier/agenda.ts';
import { creerHorlogeReglable, type HorlogeReglable } from '../commun/horloge.ts';
import type { Config } from '../config.ts';
import type { Dependances } from '../dependances.ts';
import { FauxEmail, FauxSms } from '../fournisseurs/messagerie.ts';
import { FauxGeocodeur } from '../geocodage/geocodeur.ts';

// Les workers Vitest partagent la base temporaire, mais pas leur mémoire.
// Chaque worker isolé reçoit un bloc distinct dans une plage sans numéros codés en dur.
// Le bloc 0 sert au banc d’appels exécuté hors de Vitest.
const tailleBlocNumeros = 1_000;
let prochainNumeroFictif = 0;

export function numeroFictif(mobile = false): string {
  const workerId = Number(process.env['VITEST_WORKER_ID'] ?? '0');
  if (!Number.isInteger(workerId) || workerId < 0 || workerId >= 400) {
    throw new Error('Identifiant de worker hors de la plage de numéros fictifs.');
  }
  if (prochainNumeroFictif >= tailleBlocNumeros) {
    throw new Error('Bloc de numéros fictifs épuisé pour ce worker.');
  }
  const suite = String(500_000 + workerId * tailleBlocNumeros + prochainNumeroFictif);
  prochainNumeroFictif += 1;
  return mobile ? `+33639${suite}` : `+33465${suite}`;
}

/** Identifiant d'appel unique. */
export function idAppel(prefixe = 'appel'): string {
  return `${prefixe}-${String(randomInt(0, 1_000_000_000))}`;
}

export interface AppelSimule {
  call_id: string;
  numero: string;
  appelant?: string | null;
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
  /** Crée une entreprise isolée (numéros uniques). */
  entreprise: (e?: Partial<NouvelleEntreprise>) => Promise<EntrepriseCreee>;
  /** Appelle un outil de l'agent comme le ferait le fournisseur vocal. */
  outil: (
    nom: string,
    appel: AppelSimule,
    args?: Record<string, unknown>,
    toolCallId?: string,
  ) => Promise<ReponseOutil>;
  /** Envoie le webhook de fin d'appel, correctement signé. */
  finAppel: (charge: Record<string, unknown>) => Promise<{ statusCode: number; corps: unknown }>;
  fermer: () => Promise<void>;
}

/** Jeudi 12 novembre 2026, 9 h (heure de Paris) : date de référence. */
export const DATE_DE_REFERENCE = '2026-11-12T09:00';

let compteur = 0;

export async function creerBancAvecConfig(
  config: Config,
  dateIso: string = DATE_DE_REFERENCE,
): Promise<Banc> {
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
