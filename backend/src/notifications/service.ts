// Envoi et journalisation des notifications (SMS, e-mail).
// Chaque message est écrit dans la table `notifications` AVANT l'envoi, avec une clé
// d'idempotence pour départager les tentatives concurrentes et reconnaître un envoi déjà réussi.
import type { DateTime } from 'luxon';

import type { Bdd } from '../bdd/client.ts';
import type {
  FournisseurEmail,
  FournisseurSms,
  ResultatEnvoi,
} from '../fournisseurs/messagerie.ts';

export interface DependancesNotifications {
  bdd: Bdd;
  sms: FournisseurSms;
  email: FournisseurEmail;
}

export interface DemandeNotification {
  entreprise_id: string;
  canal: 'sms' | 'email';
  destinataire: string;
  modele: string;
  contenu: string;
  sujet?: string | undefined;
  cle_idempotence: string;
  appel_id?: string | undefined;
  demande_id?: string | undefined;
  rendez_vous_id?: string | undefined;
  mission_id?: string | undefined;
  maintenant: DateTime;
}

export type ResultatNotification = 'envoyee' | 'deja_envoyee' | 'en_cours' | 'echec';

/** Longueur maximale visée pour un SMS (2 segments en GSM-7 = 306 caractères). */
export const LONGUEUR_MAX_SMS = 306;

export function tronquer(texte: string, max: number): string {
  return texte.length <= max ? texte : `${texte.slice(0, max - 1).trimEnd()}…`;
}

export async function envoyerNotification(
  deps: DependancesNotifications,
  n: DemandeNotification,
): Promise<ResultatNotification> {
  const existante = await deps.bdd.notification.findUnique({
    where: { cle_idempotence: n.cle_idempotence },
  });
  if (existante?.statut === 'envoyee') return 'deja_envoyee';
  if (existante?.statut === 'en_attente') return 'en_cours';

  const fournisseur = n.canal === 'sms' ? deps.sms.nom : deps.email.nom;
  const contenu = n.canal === 'sms' ? tronquer(n.contenu, LONGUEUR_MAX_SMS) : n.contenu;

  let id: string;
  if (existante === null) {
    const [creee] = await deps.bdd.notification.createManyAndReturn({
      data: {
        entreprise_id: n.entreprise_id,
        canal: n.canal,
        destinataire: n.destinataire,
        modele: n.modele,
        sujet: n.sujet ?? null,
        contenu,
        fournisseur,
        cle_idempotence: n.cle_idempotence,
        appel_id: n.appel_id ?? null,
        demande_id: n.demande_id ?? null,
        rendez_vous_id: n.rendez_vous_id ?? null,
        mission_id: n.mission_id ?? null,
      },
      skipDuplicates: true,
    });
    if (creee === undefined) return 'en_cours';
    id = creee.id;
  } else {
    id = existante.id;
    // Une seule relance peut reprendre une notification en échec.
    const reprise = await deps.bdd.notification.updateMany({
      where: { id, statut: 'echec' },
      data: { statut: 'en_attente' },
    });
    if (reprise.count === 0) return 'en_cours';
  }

  let resultat: ResultatEnvoi;
  try {
    resultat =
      n.canal === 'sms'
        ? await deps.sms.envoyer({ destinataire: n.destinataire, texte: contenu })
        : await deps.email.envoyer({
            destinataire: n.destinataire,
            sujet: n.sujet ?? n.modele,
            texte: contenu,
          });
  } catch (erreur) {
    await deps.bdd.notification.update({
      where: { id },
      data: { statut: 'echec', erreur: erreur instanceof Error ? erreur.message : 'erreur' },
    });
    return 'echec';
  }
  await deps.bdd.notification.update({
    where: { id },
    data: {
      statut: 'envoyee',
      fournisseur_id: resultat.id,
      erreur: null,
      envoyee_le: n.maintenant.toJSDate(),
    },
  });
  return 'envoyee';
}
