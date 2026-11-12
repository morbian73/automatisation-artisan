// Routes « bac à sable » pour le développement : voir ce que les FAUX fournisseurs auraient
// envoyé. Désactivées en production (voir app.ts) et réservées aux appels venant du poste.
import type { FastifyInstance } from 'fastify';

import type { Dependances } from '../dependances.ts';

function estLocal(ip: string): boolean {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

export function enregistrerRoutesDev(app: FastifyInstance, deps: Dependances): void {
  // Derniers SMS et e-mails (faux fournisseurs) : http://127.0.0.1:4000/dev/notifications
  app.get('/dev/notifications', async (requete, reponse) => {
    if (!estLocal(requete.ip)) return reponse.code(403).send({ etat: 'interdit' });
    const notifications = await deps.bdd.notification.findMany({
      orderBy: { cree_le: 'desc' },
      take: 50,
    });
    return notifications.map((n) => ({
      quand: n.cree_le,
      canal: n.canal,
      destinataire: n.destinataire,
      modele: n.modele,
      statut: n.statut,
      sujet: n.sujet,
      contenu: n.contenu,
    }));
  });
}
