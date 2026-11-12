// Envoi et journalisation des notifications (SMS, e-mail).
// Chaque message est écrit dans la table `notifications` AVANT l'envoi, avec une clé
// d'idempotence : le même message n'est jamais envoyé deux fois (webhook rejoué, double clic…).
import type { DateTime } from 'luxon';

import type { Bdd } from '../bdd/client.ts';
import type { FournisseurEmail, FournisseurSms } from '../fournisseurs/messagerie.ts';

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

export type ResultatNotification = 'envoyee' | 'deja_envoyee' | 'echec';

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
  if (existante !== null && existante.statut !== 'echec') return 'deja_envoyee';

  const fournisseur = n.canal === 'sms' ? deps.sms.nom : deps.email.nom;
  const contenu = n.canal === 'sms' ? tronquer(n.contenu, LONGUEUR_MAX_SMS) : n.contenu;

  let id: string;
  if (existante === null) {
    try {
      const creee = await deps.bdd.notification.create({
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
      });
      id = creee.id;
    } catch {
      // Deux envois simultanés avec la même clé : l'autre a gagné.
      return 'deja_envoyee';
    }
  } else {
    id = existante.id;
  }

  try {
    const resultat =
      n.canal === 'sms'
        ? await deps.sms.envoyer({ destinataire: n.destinataire, texte: contenu })
        : await deps.email.envoyer({
            destinataire: n.destinataire,
            sujet: n.sujet ?? n.modele,
            texte: contenu,
          });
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
  } catch (erreur) {
    await deps.bdd.notification.update({
      where: { id },
      data: { statut: 'echec', erreur: erreur instanceof Error ? erreur.message : 'erreur' },
    });
    return 'echec';
  }
}
