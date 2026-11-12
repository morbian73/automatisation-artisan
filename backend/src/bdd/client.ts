// Accès à la base de données (Prisma + pilote PostgreSQL « pg »).
// Un seul client par processus : on le crée au démarrage et on le passe aux modules.
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../generated/prisma/client.ts';

export type Bdd = PrismaClient;

export function creerBdd(url: string): Bdd {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/** Valeur acceptée par une colonne JSON de Prisma. */
export type Json = string | number | boolean | null | Json[] | { [cle: string]: Json };

/** Convertit un objet quelconque en JSON pur (supprime les `undefined`, les dates deviennent du texte). */
export function enJson(valeur: unknown): { [cle: string]: Json } {
  return JSON.parse(JSON.stringify(valeur)) as { [cle: string]: Json };
}
