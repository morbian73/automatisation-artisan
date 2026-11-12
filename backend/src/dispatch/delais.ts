// Délais du dispatch (docs/MOTEUR_DISPATCH.md §5 et §10) : fonctions PURES.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import type { DateTime } from 'luxon';

export interface ParametresDispatch {
  delaiReponseUrgenceMin: number;
  delaiReponseStandardMin: number;
  delaiReponseLointainMin: number;
  maxPartenairesUrgence: number;
  maxPartenairesStandard: number;
  delaiGlobalUrgenceMin: number;
  delaiGlobalStandardMin: number;
  /** Plage de silence : pas de sollicitation non urgente entre ces deux heures (heure locale). */
  silenceDebutHeure: number;
  silenceFinHeure: number;
  maxSollicitationsSimultanees: number;
}

export const PARAMETRES_DISPATCH_DEFAUT: ParametresDispatch = {
  delaiReponseUrgenceMin: 5,
  delaiReponseStandardMin: 15,
  delaiReponseLointainMin: 60,
  maxPartenairesUrgence: 3,
  maxPartenairesStandard: 4,
  delaiGlobalUrgenceMin: 20,
  delaiGlobalStandardMin: 120,
  silenceDebutHeure: 21,
  silenceFinHeure: 7,
  maxSollicitationsSimultanees: 2,
};

/** Temps laissé au partenaire pour répondre : 5 min (urgence), 15 min (≤ 48 h), 60 min (au-delà). */
export function delaiReponseMin(
  urgence: boolean,
  debutCreneau: DateTime,
  maintenant: DateTime,
  p: ParametresDispatch = PARAMETRES_DISPATCH_DEFAUT,
): number {
  if (urgence) return p.delaiReponseUrgenceMin;
  const heuresAvant = debutCreneau.diff(maintenant, 'hours').hours;
  return heuresAvant <= 48 ? p.delaiReponseStandardMin : p.delaiReponseLointainMin;
}

export function maxPartenaires(
  urgence: boolean,
  p: ParametresDispatch = PARAMETRES_DISPATCH_DEFAUT,
): number {
  return urgence ? p.maxPartenairesUrgence : p.maxPartenairesStandard;
}

/**
 * Moment d'envoi de la sollicitation. La nuit (21 h → 7 h), hors urgence, elle part à 7 h.
 * Une urgence part toujours immédiatement.
 */
export function dateEnvoi(
  maintenant: DateTime,
  urgence: boolean,
  p: ParametresDispatch = PARAMETRES_DISPATCH_DEFAUT,
  fuseau: string = FUSEAU_HORAIRE,
): DateTime {
  if (urgence) return maintenant;
  const local = maintenant.setZone(fuseau);
  if (local.hour >= p.silenceDebutHeure) {
    return local.plus({ days: 1 }).startOf('day').set({ hour: p.silenceFinHeure });
  }
  if (local.hour < p.silenceFinHeure) {
    return local.startOf('day').set({ hour: p.silenceFinHeure });
  }
  return maintenant;
}

/** Au-delà de cette date sans acceptation, la mission passe en « echec ». */
export function echeanceGlobale(
  lancement: DateTime,
  urgence: boolean,
  p: ParametresDispatch = PARAMETRES_DISPATCH_DEFAUT,
): DateTime {
  return lancement.plus({
    minutes: urgence ? p.delaiGlobalUrgenceMin : p.delaiGlobalStandardMin,
  });
}
