// Webhook de fin d'appel : POST /webhooks/voix/:fournisseur (docs/API.md §2).
// Chaque requête doit être signée ; sans signature valide : 401.
//   - « faux » : notre format interne, en-tête X-Webhook-Signature = « sha256=<HMAC du corps> »
//     calculé avec VOIX_WEBHOOK_SECRET (banc d'essai, `pnpm demo:appel`).
//   - « elevenlabs » : format ElevenLabs, en-tête ElevenLabs-Signature, secret
//     ELEVENLABS_WEBHOOK_SECRET (fourni par ElevenLabs à la création du webhook).
import { createHmac } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import type { Dependances } from '../dependances.ts';
import { secretsEgaux } from '../securite/jetons.ts';
import { convertirFinAppelElevenLabs, signatureElevenLabsValide } from './elevenlabs.ts';
import { schemaFinAppel, terminerAppel } from './fin-appel.ts';

export function signerCorps(corps: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(corps).digest('hex')}`;
}

export function enregistrerRoutesAppels(app: FastifyInstance, deps: Dependances): void {
  app.post<{ Params: { fournisseur: string } }>(
    '/webhooks/voix/:fournisseur',
    async (requete, reponse) => {
      const corpsBrut = requete.rawBody ?? '';

      if (requete.params.fournisseur === 'elevenlabs') {
        const secret = deps.config.ELEVENLABS_WEBHOOK_SECRET;
        if (secret === undefined) return reponse.code(503).send({ etat: 'webhook_non_configure' });
        const entete = requete.headers['elevenlabs-signature'];
        const valide = signatureElevenLabsValide(
          corpsBrut,
          typeof entete === 'string' ? entete : undefined,
          secret,
          deps.horloge().toMillis(),
        );
        if (!valide) return reponse.code(401).send({ etat: 'signature_invalide' });

        const conversion = convertirFinAppelElevenLabs(requete.body);
        if (conversion.etat === 'invalide') {
          return reponse.code(400).send({ etat: 'requete_invalide' });
        }
        // ElevenLabs attend un code 200, y compris pour les événements qu'on n'utilise pas.
        if (conversion.etat === 'ignore') return { etat: 'ignore' };
        return terminerAppel(deps, conversion.fin);
      }

      const signature = requete.headers['x-webhook-signature'];
      const attendu = signerCorps(corpsBrut, deps.config.VOIX_WEBHOOK_SECRET);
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
