// Accès à la base de données (Prisma + pilote PostgreSQL « pg »).
// Un seul client par processus : on le crée au démarrage et on le passe aux modules.
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../generated/prisma/client.ts';

export type Bdd = PrismaClient;

export function creerBdd(url: string): Bdd {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
