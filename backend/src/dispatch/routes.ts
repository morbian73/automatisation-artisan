// Page de mission du partenaire, accessible par le lien reçu en SMS, sans compte (tâche 3.06).
//   GET  /m/:jeton            fiche minimisée (HTML par défaut, JSON si « Accept: application/json »)
//   POST /m/:jeton/accepter   acceptation → réservation réelle du créneau
//   POST /m/:jeton/refuser    refus (+ motif facultatif)
// Le jeton est signé et propre à UNE sollicitation ; il ne donne accès à rien d'autre.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { formaterTelephone } from '../commun/telephone.ts';
import type { Dependances } from '../dependances.ts';
import { lireFicheMission, repondreSollicitation, type FicheMission } from './moteur.ts';

const echapper = (texte: string): string =>
  texte.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);

const MESSAGES: Record<string, string> = {
  acceptee: 'Mission acceptée. Le rendez-vous est inscrit dans votre agenda.',
  refusee: 'Vous avez refusé cette mission. Merci de votre réponse.',
  expiree: 'Le délai de réponse est dépassé : la mission a été proposée à un autre artisan.',
  expire: 'Le délai de réponse est dépassé : la mission a été proposée à un autre artisan.',
  annulee: 'Cette proposition n’est plus valable.',
  creneau_indisponible:
    'Ce créneau n’est plus libre dans votre agenda : la mission n’a pas pu vous être attribuée.',
  introuvable: 'Ce lien n’est pas valable.',
};

function page(titre: string, corps: string): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${echapper(titre)}</title>
<style>
  body{font-family:system-ui,sans-serif;margin:0;background:#f4f5f7;color:#1c1e21}
  main{max-width:32rem;margin:0 auto;padding:1.25rem}
  h1{font-size:1.25rem} dl{background:#fff;border-radius:.75rem;padding:1rem;margin:1rem 0}
  dt{font-size:.8rem;color:#5c6470;margin-top:.6rem} dt:first-child{margin-top:0} dd{margin:0;font-weight:600}
  .urgent{color:#b42318} form{display:inline} p.note{font-size:.85rem;color:#5c6470}
  button{font-size:1rem;padding:.8rem 1.2rem;border-radius:.6rem;border:0;margin:.25rem .5rem .25rem 0;cursor:pointer}
  .oui{background:#0b6e4f;color:#fff} .non{background:#e4e7ec;color:#1c1e21}
  .message{background:#fff;border-radius:.75rem;padding:1rem;font-weight:600}
</style></head><body><main>${corps}</main></body></html>`;
}

function ficheHtml(f: FicheMission, jeton: string): string {
  const lignes = [
    ['Proposée par', f.apporteur],
    ['Intervention', f.categorie],
    [
      'Commune',
      `${f.commune ?? 'non précisée'}${f.code_postal === null ? '' : ` (${f.code_postal})`}`,
    ],
    ['Créneau', f.creneau],
    ['Description', f.description ?? '—'],
    ['Commission convenue', `${f.taux_commission} % du montant HT`],
  ];
  if (f.coordonnees !== null) {
    lignes.push(
      ['Client', f.coordonnees.nom ?? 'nom non donné'],
      [
        'Téléphone',
        f.coordonnees.telephone === null ? '—' : formaterTelephone(f.coordonnees.telephone),
      ],
      ['Adresse', f.coordonnees.adresse ?? '—'],
    );
  }
  const details = `<dl>${lignes
    .map(([t, v]) => `<dt>${echapper(t ?? '')}</dt><dd>${echapper(v ?? '')}</dd>`)
    .join('')}</dl>`;
  const titre = `<h1>${f.urgence ? '<span class="urgent">URGENT — </span>' : ''}Mission proposée</h1>`;

  if (f.reponse === 'en_attente' && !f.expiree) {
    const action = `/m/${encodeURIComponent(jeton)}`;
    return `${titre}${details}
<p>Réponse attendue avant le <strong>${echapper(f.repondre_avant)}</strong>.</p>
<form method="post" action="${action}/accepter"><button class="oui">Accepter la mission</button></form>
<form method="post" action="${action}/refuser"><button class="non">Refuser</button></form>
<p class="note">Les coordonnées du client vous seront communiquées après acceptation.</p>`;
  }
  const etat = f.expiree ? 'expiree' : f.reponse;
  return `${titre}<p class="message">${echapper(MESSAGES[etat] ?? '')}</p>${details}`;
}

function veutDuJson(requete: FastifyRequest): boolean {
  return (requete.headers.accept ?? '').includes('application/json');
}

const schemaRefus = z.object({ motif: z.string().trim().max(300).optional() }).optional();

export function enregistrerRoutesMission(app: FastifyInstance, deps: Dependances): void {
  // Les formulaires HTML envoient ce format ; le contenu n'est pas utilisé.
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_requete, _corps, fin) => {
      fin(null, {});
    },
  );

  const afficher = async (
    requete: FastifyRequest<{ Params: { jeton: string } }>,
    reponse: FastifyReply,
    etat?: string,
  ): Promise<FastifyReply> => {
    const fiche = await lireFicheMission(deps, requete.params.jeton);
    if (veutDuJson(requete)) {
      if (fiche === null) return reponse.code(404).send({ etat: 'introuvable' });
      return reponse.send({
        etat: etat ?? (fiche.expiree ? 'expiree' : fiche.reponse),
        mission: fiche,
      });
    }
    reponse.header('cache-control', 'no-store').type('text/html; charset=utf-8');
    if (fiche === null) {
      return reponse
        .code(404)
        .send(page('Lien non valable', `<p class="message">${MESSAGES['introuvable'] ?? ''}</p>`));
    }
    const bandeau =
      etat === 'creneau_indisponible'
        ? `<p class="message">${echapper(MESSAGES['creneau_indisponible'] ?? '')}</p>`
        : '';
    return reponse.send(page('Mission proposée', bandeau + ficheHtml(fiche, requete.params.jeton)));
  };

  app.get<{ Params: { jeton: string } }>('/m/:jeton', (requete, reponse) =>
    afficher(requete, reponse),
  );

  app.post<{ Params: { jeton: string } }>('/m/:jeton/accepter', async (requete, reponse) => {
    const resultat = await repondreSollicitation(deps, requete.params.jeton, 'accepter');
    return afficher(requete, reponse, resultat.etat === 'deja_repondu' ? undefined : resultat.etat);
  });

  app.post<{ Params: { jeton: string } }>('/m/:jeton/refuser', async (requete, reponse) => {
    const corps = schemaRefus.safeParse(requete.body);
    const motif = corps.success ? corps.data?.motif : undefined;
    const resultat = await repondreSollicitation(deps, requete.params.jeton, 'refuser', motif);
    return afficher(requete, reponse, resultat.etat === 'deja_repondu' ? undefined : resultat.etat);
  });
}
