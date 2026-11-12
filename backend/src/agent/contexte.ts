// Aides partagées par les outils de l'agent.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import type { DateTime } from 'luxon';

import type { Bdd } from '../bdd/client.ts';
import type { Artisan, Client, Demande } from '../generated/prisma/client.ts';
import { envoyerNotification } from '../notifications/service.ts';
import type { ContexteOutil } from './types.ts';

export function artisansActifs(bdd: Bdd, entrepriseId: string): Promise<Artisan[]> {
  return bdd.artisan.findMany({
    where: { entreprise_id: entrepriseId, actif: true, supprime_le: null },
    orderBy: { cree_le: 'asc' },
  });
}

/** SMS à tous les artisans actifs de l'entreprise (alerte ou information). */
export async function prevenirArtisans(
  ctx: ContexteOutil,
  p: { modele: string; contenu: string; cle: string; demande_id?: string | undefined },
): Promise<void> {
  const artisans = await artisansActifs(ctx.deps.bdd, ctx.entreprise.id);
  for (const artisan of artisans) {
    await envoyerNotification(ctx.deps, {
      entreprise_id: ctx.entreprise.id,
      canal: 'sms',
      destinataire: artisan.telephone_mobile,
      modele: p.modele,
      contenu: p.contenu,
      cle_idempotence: `${p.cle}:${artisan.id}`,
      appel_id: ctx.appel.id,
      demande_id: p.demande_id,
      maintenant: ctx.maintenant,
    });
  }
}

/** Crée ou met à jour la fiche du client (clé : entreprise + téléphone). */
export async function enregistrerClient(
  bdd: Bdd,
  entrepriseId: string,
  telephone: string,
  infos: {
    nom?: string | undefined;
    adresse?: string | undefined;
    code_postal?: string | undefined;
    commune?: string | undefined;
    code_insee?: string | undefined;
    latitude?: number | undefined;
    longitude?: number | undefined;
  },
): Promise<Client> {
  const donnees = Object.fromEntries(
    Object.entries(infos).filter(([, v]) => v !== undefined && v !== ''),
  );
  return bdd.client.upsert({
    where: { entreprise_id_telephone: { entreprise_id: entrepriseId, telephone } },
    create: { entreprise_id: entrepriseId, telephone, ...donnees },
    update: donnees,
  });
}

/** La demande liée à l'appel en cours (créée par `qualifier_demande` ou `prendre_message`). */
export function demandeDeLAppel(ctx: ContexteOutil): Promise<Demande | null> {
  return ctx.deps.bdd.demande.findUnique({ where: { appel_id: ctx.appel.id } });
}

/** « 14:32 » en heure de Paris. */
export function heureLocale(date: DateTime): string {
  return date.setZone(FUSEAU_HORAIRE).toFormat('HH:mm');
}

/** Vrai si `maintenant` (heure de Paris) est dans la plage « HH:mm » – « HH:mm ». */
export function dansPlageHoraire(maintenant: DateTime, debut: string, fin: string): boolean {
  const heure = heureLocale(maintenant);
  return heure >= debut && heure < fin;
}

/**
 * Délai de rappel annoncé au client : indicatif, calculé par le backend (jamais par l'agent).
 * Jours ouvrés du lundi au vendredi, de 8 h à 18 h.
 */
export function delaiRappelOral(maintenant: DateTime, urgence: boolean): string {
  if (urgence) return 'dès que possible';
  const local = maintenant.setZone(FUSEAU_HORAIRE);
  const jourOuvre = local.weekday <= 5;
  if (jourOuvre && local.hour >= 8 && local.hour < 17) return 'dans la journée';
  if (local.weekday === 5 && local.hour >= 17) return 'lundi dans la matinée';
  if (local.weekday === 6 || local.weekday === 7) return 'lundi dans la matinée';
  if (local.hour < 8) return 'dans la matinée';
  return 'demain dans la matinée';
}
