import { FUSEAU_HORAIRE, type FuseauHoraire } from '@secretaire/shared';

/** Réponse de l'état de santé du backend (servira à `GET /sante`, tâche 1.03). */
export interface EtatSante {
  statut: 'ok';
  fuseau: FuseauHoraire;
}

/** Renvoie l'état de santé du backend. Fonction pure, sans entrée/sortie. */
export function etatSante(): EtatSante {
  return { statut: 'ok', fuseau: FUSEAU_HORAIRE };
}
