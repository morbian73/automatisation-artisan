/**
 * Point d'entrée du paquet partagé.
 * Contiendra en Phase 1 les schémas Zod des outils de l'agent (voir docs/API.md).
 */

/** Fuseau horaire de référence de toute la logique métier (voir CLAUDE.md). */
export const FUSEAU_HORAIRE = 'Europe/Paris';

/** Fuseau horaire de référence, en tant que type. */
export type FuseauHoraire = typeof FUSEAU_HORAIRE;
