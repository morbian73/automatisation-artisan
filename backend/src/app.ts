// Construction du serveur HTTP (Fastify). Aucune écoute réseau ici : `index.ts` s'en charge,
// ce qui permet de tester les routes sans ouvrir de port (`app.inject`).
import Fastify, { type FastifyInstance } from 'fastify';

import type { Bdd } from './bdd/client.ts';
import type { Config } from './config.ts';
import { etatSante } from './sante.ts';
import { CHEMINS_SENSIBLES } from './securite/masquage.ts';

export interface Dependances {
  config: Config;
  bdd: Bdd;
}

export function creerApp(deps: Dependances): FastifyInstance {
  const app = Fastify({
    logger:
      deps.config.NODE_ENV === 'test'
        ? false
        : // Pas de données personnelles en clair dans les journaux (règle 3 de CLAUDE.md).
          { level: deps.config.LOG_LEVEL, redact: [...CHEMINS_SENSIBLES] },
  });

  app.get('/sante', async (_requete, reponse) => {
    try {
      await deps.bdd.$queryRaw`SELECT 1`;
      return { ...etatSante(), base_de_donnees: 'ok' };
    } catch {
      return reponse.code(503).send({ statut: 'erreur', base_de_donnees: 'injoignable' });
    }
  });

  return app;
}
