// Moteur de dispatch — filtrage et classement des partenaires : fonctions PURES.
// Règles : docs/MOTEUR_DISPATCH.md §3 (filtres F1 à F7) et §4 (ordre de sollicitation).
// Aucune de ces décisions n'est prise par l'agent vocal.
import type { DateTime } from 'luxon';

import { estDansZone, type Position, type Zone } from '../calendrier/zone.ts';

export type Critere = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7';

export interface Candidat {
  entrepriseId: string;
  partenariatId: string;
  artisanId: string;
  // F1 — statut
  compteActif: boolean;
  profilComplet: boolean;
  agendaConnecte: boolean;
  accepteMissions: boolean;
  // F2 — spécialités (codes de catégorie)
  categories: readonly string[];
  // F3 — zones
  zones: readonly Zone[];
  // F4 — conditions déclarées
  accepteUrgences: boolean;
  accepteWeekend: boolean;
  // F5 — premier créneau libre dans la fenêtre du client (calculé par le service calendrier)
  premierCreneau: DateTime | null;
  // F6 — fréquence
  dejaSollicitePourCetteMission: boolean;
  sollicitationsEnAttente: number;
  // F7 — blocage explicite
  bloque: boolean;
  // Données de classement
  priorite: number;
  distanceKm?: number | undefined;
  tauxAcceptation?: number | undefined;
  tauxRealisation?: number | undefined;
  sollicitationsRecentes: number;
}

export interface DemandeDispatch {
  categorieCode: string;
  codeInsee: string;
  position?: Position | undefined;
  urgence: boolean;
  /** Vrai si la fenêtre souhaitée par le client ne contient que des jours de week-end. */
  weekendUniquement: boolean;
  /** Début de la fenêtre souhaitée par le client. */
  souhaite: DateTime;
}

export interface ResultatFiltrage {
  retenus: Candidat[];
  ecartes: { candidat: Candidat; critere: Critere }[];
}

export function critereEliminatoire(
  c: Candidat,
  demande: DemandeDispatch,
  maxSollicitationsSimultanees: number,
): Critere | null {
  if (!(c.compteActif && c.profilComplet && c.agendaConnecte && c.accepteMissions)) return 'F1';
  if (!c.categories.includes(demande.categorieCode)) return 'F2';
  if (!estDansZone({ codeInsee: demande.codeInsee, position: demande.position }, c.zones)) {
    return 'F3';
  }
  if (demande.urgence && !c.accepteUrgences) return 'F4';
  if (demande.weekendUniquement && !c.accepteWeekend) return 'F4';
  if (c.premierCreneau === null) return 'F5';
  if (c.dejaSollicitePourCetteMission) return 'F6';
  if (c.sollicitationsEnAttente >= maxSollicitationsSimultanees) return 'F6';
  if (c.bloque) return 'F7';
  return null;
}

export function filtrerCandidats(
  candidats: readonly Candidat[],
  demande: DemandeDispatch,
  maxSollicitationsSimultanees = 2,
): ResultatFiltrage {
  const resultat: ResultatFiltrage = { retenus: [], ecartes: [] };
  for (const candidat of candidats) {
    const critere = critereEliminatoire(candidat, demande, maxSollicitationsSimultanees);
    if (critere === null) resultat.retenus.push(candidat);
    else resultat.ecartes.push({ candidat, critere });
  }
  return resultat;
}

export interface Ponderations {
  priorite: number;
  creneau: number;
  distance: number;
  fiabilite: number;
  equite: number;
}

export const PONDERATIONS_STANDARD: Ponderations = {
  priorite: 40,
  creneau: 20,
  distance: 15,
  fiabilite: 20,
  equite: 5,
};

/** En urgence, la rapidité du créneau pèse plus lourd que la priorité déclarée. */
export const PONDERATIONS_URGENCE: Ponderations = {
  priorite: 25,
  creneau: 45,
  distance: 15,
  fiabilite: 10,
  equite: 5,
};

const borner = (x: number): number => Math.min(1, Math.max(0, x));

/** Score entre 0 et 100. Chaque composante est ramenée entre 0 et 1 avant pondération. */
export function calculerScore(
  c: Candidat,
  demande: DemandeDispatch,
  ponderations?: Ponderations,
): number {
  const p = ponderations ?? (demande.urgence ? PONDERATIONS_URGENCE : PONDERATIONS_STANDARD);

  // Priorité : rang 1 (favori) = 1 ; rang 5 et plus = 0.
  const priorite = borner(1 - (Math.max(1, c.priorite) - 1) / 4);

  // Créneau : 1 si disponible tout de suite, 0,5 au bout de 24 h (urgence : 2 h), puis décroît.
  const attenteH =
    c.premierCreneau === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, c.premierCreneau.diff(demande.souhaite, 'hours').hours);
  const creneau = 1 / (1 + attenteH / (demande.urgence ? 2 : 24));

  // Distance : 1 sur place, 0 à 50 km et plus ; 0,5 si inconnue.
  const distance = c.distanceKm === undefined ? 0.5 : borner(1 - c.distanceKm / 50);

  // Fiabilité : moyenne des taux d'acceptation et de réalisation ; 0,5 sans historique.
  const fiabilite = borner(((c.tauxAcceptation ?? 0.5) + (c.tauxRealisation ?? 0.5)) / 2);

  // Équité : léger bonus au partenaire le moins sollicité récemment.
  const equite = 1 / (1 + Math.max(0, c.sollicitationsRecentes));

  const total = p.priorite + p.creneau + p.distance + p.fiabilite + p.equite;
  const score =
    p.priorite * priorite +
    p.creneau * creneau +
    p.distance * distance +
    p.fiabilite * fiabilite +
    p.equite * equite;
  return total === 0 ? 0 : Math.round((score / total) * 10000) / 100;
}

/** Ordre de sollicitation : score décroissant ; à égalité, ordre stable par identifiant. */
export function ordonnerCandidats(
  candidats: readonly Candidat[],
  demande: DemandeDispatch,
  ponderations?: Ponderations,
): Candidat[] {
  return candidats
    .map((candidat) => ({ candidat, score: calculerScore(candidat, demande, ponderations) }))
    .sort(
      (a, b) => b.score - a.score || a.candidat.entrepriseId.localeCompare(b.candidat.entrepriseId),
    )
    .map((x) => x.candidat);
}
