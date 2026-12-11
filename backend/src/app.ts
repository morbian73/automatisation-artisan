// Construction du serveur HTTP (Fastify). Aucune écoute réseau ici : `index.ts` s'en charge,
// ce qui permet de tester les routes sans ouvrir de port (`app.inject`).
import Fastify, { LogController, type FastifyInstance } from 'fastify';

import { enregistrerRoutesAgent } from './agent/routes.ts';
import { enregistrerRoutesAppels } from './appels/routes.ts';
import { enregistrerRoutesAuth } from './comptes/routes.ts';
import type { Dependances } from './dependances.ts';
import { enregistrerRoutesDev } from './dev/routes.ts';
import { enregistrerRoutesMission } from './dispatch/routes.ts';
import { etatSante } from './sante.ts';
import { enregistrerPageTableau } from './tableau/page.ts';
import { enregistrerRoutesTableau } from './tableau/routes.ts';
import { registerInvitations } from './comptes/invitations.ts';
import { CHEMINS_SENSIBLES } from './securite/masquage.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Corps brut de la requête, nécessaire pour vérifier la signature des webhooks. */
    rawBody?: string;
  }
}

export type { Dependances } from './dependances.ts';

export function creerApp(
  deps: Dependances,
  logStream?: { write: (line: string) => void },
): FastifyInstance {
  const app = Fastify({
    logger:
      deps.config.NODE_ENV === 'test'
        ? false
        : // Pas de données personnelles en clair dans les journaux (règle 3 de CLAUDE.md).
          {
            level: deps.config.LOG_LEVEL,
            redact: [...CHEMINS_SENSIBLES],
            ...(logStream ? { stream: logStream } : {}),
          },
    logController: new LogController({ disableRequestLogging: true }),
    bodyLimit: 1_048_576,
  });

  // Les URL des liens magiques et de mission contiennent des jetons personnels.
  app.addHook('onResponse', async (request, reply) => {
    request.log.info(
      { method: request.method, route: request.routeOptions.url, statusCode: reply.statusCode },
      'requête terminée',
    );
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ etat: 'introuvable' }));

  // On garde le texte brut du JSON reçu (signature des webhooks), puis on le décode.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (requete, corps, fin) => {
    const texte = typeof corps === 'string' ? corps : corps.toString('utf8');
    requete.rawBody = texte;
    if (texte.trim() === '') {
      fin(null, {});
      return;
    }
    try {
      fin(null, JSON.parse(texte));
    } catch {
      const erreur = new Error('JSON invalide') as Error & { statusCode: number };
      erreur.statusCode = 400;
      fin(erreur, undefined);
    }
  });

  app.get('/sante', async (_requete, reponse) => {
    try {
      await deps.bdd.$queryRaw`SELECT 1`;
      return { ...etatSante(), base_de_donnees: 'ok' };
    } catch {
      return reponse.code(503).send({ statut: 'erreur', base_de_donnees: 'injoignable' });
    }
  });

  // Erreur imprévue : réponse neutre. Le détail (qui peut contenir des données personnelles)
  // n'est ni renvoyé à l'appelant, ni écrit dans les journaux : seulement le type d'erreur.
  app.setErrorHandler((erreur: Error & { statusCode?: number }, requete, reponse) => {
    const code = erreur.statusCode ?? 500;
    if (code >= 400 && code < 500) {
      return reponse.code(code).send({ etat: 'requete_invalide' });
    }
    requete.log.error({ type: erreur.name, route: requete.routeOptions.url }, 'erreur interne');
    if (deps.config.NODE_ENV === 'test') {
      // En test uniquement, on garde le message pour comprendre l'échec.
      return reponse.code(500).send({ etat: 'erreur', detail: erreur.message });
    }
    return reponse.code(500).send({ etat: 'erreur' });
  });

  enregistrerRoutesAgent(app, deps);
  enregistrerRoutesAppels(app, deps);
  enregistrerRoutesMission(app, deps);
  enregistrerRoutesAuth(app, deps);
  registerInvitations(app, deps);
  enregistrerRoutesTableau(app, deps);
  enregistrerPageTableau(app, deps.config.NODE_ENV !== 'production');
  // Routes « bac à sable » : jamais en production.
  if (deps.config.NODE_ENV !== 'production') enregistrerRoutesDev(app, deps);

  return app;
}
