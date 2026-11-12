// Webhook de fin d'appel : POST /webhooks/voix/:fournisseur (docs/API.md §2).
// La requête doit être signée : en-tête X-Webhook-Signature = « sha256=<HMAC du corps brut> »
// calculé avec VOIX_WEBHOOK_SECRET. Sans signature valide : 401.
//
// Seul le format « faux » (notre format interne) est branché. Le format ElevenLabs sera
// converti vers ce format quand le compte existera (tâche 1.05) : voir JOURNAL_AUTONOME.md.
import { createHmac } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import type { Dependances } from '../dependances.ts';
import { secretsEgaux } from '../securite/jetons.ts';
import { schemaFinAppel, terminerAppel } from './fin-appel.ts';

export function signerCorps(corps: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(corps).digest('hex')}`;
}

export function enregistrerRoutesAppels(app: FastifyInstance, deps: Dependances): void {
  app.post<{ Params: { fournisseur: string } }>(
    '/webhooks/voix/:fournisseur',
    async (requete, reponse) => {
      const signature = requete.headers['x-webhook-signature'];
      const attendu = signerCorps(requete.rawBody ?? '', deps.config.VOIX_WEBHOOK_SECRET);
      if (typeof signature !== 'string' || !secretsEgaux(signature, attendu)) {
        return reponse.code(401).send({ etat: 'signature_invalide' });
      }
      if (requete.params.fournisseur !== 'faux') {
        return reponse.code(400).send({ etat: 'fournisseur_non_branche' });
      }
      const charge = schemaFinAppel.safeParse(requete.body);
      if (!charge.success) {
        return reponse.code(400).send({
          etat: 'requete_invalide',
          erreurs: charge.error.issues.map((i) => i.path.join('.')),
        });
      }
      return terminerAppel(deps, charge.data);
    },
  );
}
