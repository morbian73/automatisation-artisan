// Tâches déclenchées par l'heure. Chaque fonction regarde l'état de la base et fait ce qui est
// dû « maintenant » : on peut donc les relancer sans risque (après une panne, un redémarrage),
// et les tester avec une horloge simulée. Le planificateur les appelle toutes les minutes.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';

import { libelleOral } from '../calendrier/creneaux.ts';
import { estMobileFrancais } from '../commun/telephone.ts';
import type { Dependances } from '../dependances.ts';
import { traiterEcheancesMissions, type BilanMissions } from '../dispatch/moteur.ts';
import { smsRappelVeille } from '../notifications/modeles.ts';
import { envoyerNotification } from '../notifications/service.ts';

/** Heure (de Paris) à partir de laquelle les rappels de la veille sont envoyés. */
export const HEURE_RAPPEL = 18;

/** Rappel SMS au client, la veille du rendez-vous à partir de 18 h (tâche 2.10). */
export async function envoyerRappelsVeille(deps: Dependances): Promise<number> {
  const maintenant = deps.horloge().setZone(FUSEAU_HORAIRE);
  if (maintenant.hour < HEURE_RAPPEL) return 0;
  const demain = maintenant.plus({ days: 1 });

  const rendezVous = await deps.bdd.rendezVous.findMany({
    where: {
      statut: 'confirme',
      rappel_envoye_le: null,
      debut: { gte: demain.startOf('day').toJSDate(), lte: demain.endOf('day').toJSDate() },
    },
    include: { client: true, artisan: true, entreprise: { include: { parametres: true } } },
  });

  let envoyes = 0;
  for (const rdv of rendezVous) {
    const telephone = rdv.client?.telephone;
    const actif = rdv.entreprise.parametres?.rappels_actifs ?? true;
    if (actif && telephone !== undefined && estMobileFrancais(telephone)) {
      const resultat = await envoyerNotification(deps, {
        entreprise_id: rdv.entreprise_id,
        canal: 'sms',
        destinataire: telephone,
        modele: 'rappel_veille',
        contenu: smsRappelVeille({
          entreprise: rdv.entreprise.raison_sociale,
          prenomArtisan: rdv.artisan.prenom,
          creneau: libelleOral({
            debut: DateTime.fromJSDate(rdv.debut, { zone: FUSEAU_HORAIRE }),
            fin: DateTime.fromJSDate(rdv.fin, { zone: FUSEAU_HORAIRE }),
          }).replace(/^\S+ \S+ \S+ /, ''),
        }),
        cle_idempotence: `rappel-veille:${rdv.id}`,
        rendez_vous_id: rdv.id,
        maintenant,
      });
      if (resultat === 'echec' || resultat === 'en_cours') continue; // on réessaiera au prochain passage
      if (resultat === 'envoyee') envoyes += 1;
    }
    await deps.bdd.rendezVous.update({
      where: { id: rdv.id },
      data: { rappel_envoye_le: maintenant.toJSDate() },
    });
  }
  return envoyes;
}

export interface BilanEcheances {
  rappels: number;
  missions: BilanMissions;
}

/** Point d'entrée unique du planificateur. */
export async function traiterEcheances(deps: Dependances): Promise<BilanEcheances> {
  const missions = await traiterEcheancesMissions(deps);
  return { rappels: await envoyerRappelsVeille(deps), missions };
}
