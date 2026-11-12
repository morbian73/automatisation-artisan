// Horloge injectable : la logique métier ne lit jamais l'heure du système directement.
// En production : l'heure réelle. Dans les tests : une heure fixe que l'on peut avancer.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';

export type Horloge = () => DateTime;

export const horlogeSysteme: Horloge = () => DateTime.now().setZone(FUSEAU_HORAIRE);

export interface HorlogeReglable {
  horloge: Horloge;
  regler: (iso: string) => void;
  avancer: (duree: { minutes?: number; hours?: number; days?: number }) => void;
}

/** Horloge de test, réglée sur une date ISO interprétée en heure de Paris. */
export function creerHorlogeReglable(iso: string): HorlogeReglable {
  let maintenant = DateTime.fromISO(iso, { zone: FUSEAU_HORAIRE });
  return {
    horloge: () => maintenant,
    regler: (nouveau) => {
      maintenant = DateTime.fromISO(nouveau, { zone: FUSEAU_HORAIRE });
    },
    avancer: (duree) => {
      maintenant = maintenant.plus(duree);
    },
  };
}
