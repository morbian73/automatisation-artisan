// Partenariats entre entreprises (tâche 3.02) et suivi des commissions (tâche 3.10).
// Toutes les fonctions reçoivent l'entreprise de la SESSION : on ne peut agir que sur ses
// propres partenariats, rendez-vous et commissions.
import type { Bdd } from '../bdd/client.ts';
import { normaliserTelephone } from '../commun/telephone.ts';
import type { Dependances } from '../dependances.ts';
import type { Commission, Intervention, Partenariat } from '../generated/prisma/client.ts';
import {
  calculerCommissionCentimes,
  centimesVersEuros,
  eurosVersCentimes,
  transitionCommissionPermise,
} from './commission.ts';

export type Resultat<T, E extends string> = { ok: true; valeur: T } | { ok: false; raison: E };

export interface Invitation {
  /** E-mail ou téléphone de contact de l'entreprise à inviter. */
  contact: string;
  taux_commission: number;
  priorite?: number | undefined;
}

/**
 * Invite une entreprise DÉJÀ inscrite sur la plateforme à devenir partenaire.
 * (L'invitation d'un artisan sans compte passera par l'onboarding, Phase 4.)
 */
export async function inviterPartenaire(
  bdd: Bdd,
  apporteurId: string,
  invitation: Invitation,
): Promise<
  Resultat<Partenariat, 'entreprise_inconnue' | 'soi_meme' | 'deja_partenaire' | 'taux_invalide'>
> {
  if (!(invitation.taux_commission >= 0 && invitation.taux_commission <= 50)) {
    return { ok: false, raison: 'taux_invalide' };
  }
  const contact = invitation.contact.trim();
  const telephone = normaliserTelephone(contact);
  const cible = await bdd.entreprise.findFirst({
    where: {
      actif: true,
      supprime_le: null,
      OR: [
        { email_contact: { equals: contact, mode: 'insensitive' } },
        ...(telephone === null
          ? []
          : [{ telephone_contact: telephone }, { numeros: { some: { numero: telephone } } }]),
      ],
    },
  });
  if (cible === null) return { ok: false, raison: 'entreprise_inconnue' };
  if (cible.id === apporteurId) return { ok: false, raison: 'soi_meme' };

  const existant = await bdd.partenariat.findUnique({
    where: {
      apporteur_id_partenaire_id: { apporteur_id: apporteurId, partenaire_id: cible.id },
    },
  });
  if (existant !== null && existant.statut !== 'refuse') {
    return { ok: false, raison: 'deja_partenaire' };
  }
  const donnees = {
    taux_commission: invitation.taux_commission,
    priorite: invitation.priorite ?? 3,
    statut: 'invite' as const,
    accepte_le: null,
  };
  const partenariat =
    existant === null
      ? await bdd.partenariat.create({
          data: { apporteur_id: apporteurId, partenaire_id: cible.id, ...donnees },
        })
      : await bdd.partenariat.update({ where: { id: existant.id }, data: donnees });
  return { ok: true, valeur: partenariat };
}

type ErreurPartenariat = 'introuvable' | 'transition_interdite';

/** Réponse de l'entreprise INVITÉE (le partenaire). */
export async function repondreInvitation(
  deps: Pick<Dependances, 'bdd' | 'horloge'>,
  entrepriseId: string,
  partenariatId: string,
  reponse: 'accepter' | 'refuser',
): Promise<Resultat<Partenariat, ErreurPartenariat>> {
  const p = await deps.bdd.partenariat.findFirst({
    where: { id: partenariatId, partenaire_id: entrepriseId },
  });
  if (p === null) return { ok: false, raison: 'introuvable' };
  if (p.statut !== 'invite') return { ok: false, raison: 'transition_interdite' };
  const valeur = await deps.bdd.partenariat.update({
    where: { id: p.id },
    data:
      reponse === 'accepter'
        ? { statut: 'actif', accepte_le: deps.horloge().toJSDate() }
        : { statut: 'refuse' },
  });
  return { ok: true, valeur };
}

/** Suspension ou reprise : par l'une ou l'autre des deux entreprises. */
export async function changerSuspension(
  bdd: Bdd,
  entrepriseId: string,
  partenariatId: string,
  action: 'suspendre' | 'reprendre',
): Promise<Resultat<Partenariat, ErreurPartenariat>> {
  const p = await bdd.partenariat.findFirst({
    where: {
      id: partenariatId,
      OR: [{ apporteur_id: entrepriseId }, { partenaire_id: entrepriseId }],
    },
  });
  if (p === null) return { ok: false, raison: 'introuvable' };
  const attendu = action === 'suspendre' ? 'actif' : 'suspendu';
  if (p.statut !== attendu) return { ok: false, raison: 'transition_interdite' };
  const valeur = await bdd.partenariat.update({
    where: { id: p.id },
    data: { statut: action === 'suspendre' ? 'suspendu' : 'actif' },
  });
  return { ok: true, valeur };
}

/**
 * Modification par l'APPORTEUR. La priorité et le blocage s'appliquent tout de suite.
 * Un nouveau taux de commission doit être accepté par le partenaire : le partenariat repasse
 * à « invite » jusqu'à son accord (aucune mission ne lui est proposée entre-temps).
 */
export async function modifierPartenariat(
  bdd: Bdd,
  apporteurId: string,
  partenariatId: string,
  modifs: {
    priorite?: number | undefined;
    bloque?: boolean | undefined;
    taux_commission?: number | undefined;
  },
): Promise<Resultat<Partenariat, 'introuvable' | 'taux_invalide'>> {
  const p = await bdd.partenariat.findFirst({
    where: { id: partenariatId, apporteur_id: apporteurId },
  });
  if (p === null) return { ok: false, raison: 'introuvable' };
  const taux = modifs.taux_commission;
  if (taux !== undefined && !(taux >= 0 && taux <= 50))
    return { ok: false, raison: 'taux_invalide' };
  const tauxChange = taux !== undefined && taux !== p.taux_commission.toNumber();
  const valeur = await bdd.partenariat.update({
    where: { id: p.id },
    data: {
      ...(modifs.priorite === undefined ? {} : { priorite: modifs.priorite }),
      ...(modifs.bloque === undefined ? {} : { bloque: modifs.bloque }),
      ...(tauxChange ? { taux_commission: taux, statut: 'invite' as const, accepte_le: null } : {}),
    },
  });
  return { ok: true, valeur };
}

// ───────────────────────────── Interventions et commissions ─────────────────────────────

export interface DeclarationIntervention {
  statut: 'realisee' | 'non_realisee';
  /** Montant HT facturé au client, en euros (ex. 180 ou "180.50"). */
  montant_ht?: number | string | undefined;
  /** Vrai quand le client a payé. */
  paye?: boolean | undefined;
}

/**
 * Déclaration par l'artisan qui a assuré le rendez-vous. Si le rendez-vous vient d'une mission :
 * « réalisée » + « payée » + montant → la commission passe à « due » (taux × montant HT) ;
 * « non réalisée » → mission et commission annulées. Aucun paiement n'est déclenché.
 */
export async function declarerIntervention(
  deps: Pick<Dependances, 'bdd' | 'horloge'>,
  entrepriseId: string,
  rendezVousId: string,
  d: DeclarationIntervention,
): Promise<
  Resultat<
    { intervention: Intervention; commission: Commission | null },
    'introuvable' | 'montant_invalide' | 'commission_deja_payee'
  >
> {
  const maintenant = deps.horloge().toJSDate();
  const rdv = await deps.bdd.rendezVous.findFirst({
    where: { id: rendezVousId, entreprise_id: entrepriseId, statut: { not: 'annule' } },
    include: { mission: { include: { commission: true } } },
  });
  if (rdv === null) return { ok: false, raison: 'introuvable' };

  let montantCentimes: number | null = null;
  if (d.montant_ht !== undefined) {
    try {
      montantCentimes = eurosVersCentimes(d.montant_ht);
    } catch {
      return { ok: false, raison: 'montant_invalide' };
    }
    if (montantCentimes < 0) return { ok: false, raison: 'montant_invalide' };
  }
  const commissionActuelle = rdv.mission?.commission ?? null;
  if (commissionActuelle?.statut === 'payee') return { ok: false, raison: 'commission_deja_payee' };

  return deps.bdd.$transaction(async (tx) => {
    const donnees = {
      statut: d.statut,
      montant_ht_declare: montantCentimes === null ? null : centimesVersEuros(montantCentimes),
      paye: d.paye ?? false,
    };
    const intervention = await tx.intervention.upsert({
      where: { rendez_vous_id: rdv.id },
      create: { rendez_vous_id: rdv.id, ...donnees },
      update: donnees,
    });
    await tx.rendezVous.update({ where: { id: rdv.id }, data: { statut: 'termine' } });
    if (rdv.demande_id !== null) {
      await tx.demande.update({ where: { id: rdv.demande_id }, data: { statut: 'cloturee' } });
    }

    let commission = commissionActuelle;
    if (rdv.mission !== null && commission !== null) {
      const mission = rdv.mission;
      const versMission = d.statut === 'realisee' ? 'realisee' : 'annulee';
      if (mission.statut !== versMission) {
        await tx.mission.update({
          where: { id: mission.id },
          data: { statut: versMission, terminee_le: maintenant },
        });
        await tx.missionEvenement.create({
          data: {
            mission_id: mission.id,
            type: versMission,
            de_statut: mission.statut,
            vers_statut: versMission,
            details: {},
          },
        });
      }
      const vers =
        d.statut === 'non_realisee'
          ? 'annulee'
          : d.paye === true && montantCentimes !== null
            ? 'due'
            : 'prevue';
      if (vers === commission.statut || transitionCommissionPermise(commission.statut, vers)) {
        commission = await tx.commission.update({
          where: { id: commission.id },
          data: {
            statut: vers,
            montant_ht_eur: montantCentimes === null ? null : centimesVersEuros(montantCentimes),
            montant_eur:
              vers === 'due' && montantCentimes !== null
                ? centimesVersEuros(
                    calculerCommissionCentimes(montantCentimes, commission.taux.toNumber()),
                  )
                : null,
            due_le: vers === 'due' ? maintenant : null,
          },
        });
      }
    }
    return { ok: true as const, valeur: { intervention, commission } };
  });
}

/** Saisie manuelle par l'APPORTEUR : « j'ai bien reçu la commission ». */
export async function marquerCommissionPayee(
  deps: Pick<Dependances, 'bdd' | 'horloge'>,
  apporteurId: string,
  commissionId: string,
): Promise<Resultat<Commission, ErreurPartenariat>> {
  const c = await deps.bdd.commission.findFirst({
    where: { id: commissionId, apporteur_id: apporteurId },
  });
  if (c === null) return { ok: false, raison: 'introuvable' };
  if (!transitionCommissionPermise(c.statut, 'payee')) {
    return { ok: false, raison: 'transition_interdite' };
  }
  const valeur = await deps.bdd.commission.update({
    where: { id: c.id },
    data: { statut: 'payee', payee_le: deps.horloge().toJSDate() },
  });
  return { ok: true, valeur };
}
