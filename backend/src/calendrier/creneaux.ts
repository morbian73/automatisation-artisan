// Calcul des créneaux libres : fonction PURE (aucun accès réseau ni base de données).
// Créneaux = horaires de travail − périodes occupées (agenda, RDV, congés) élargies du tampon.
// Tous les calculs se font dans le fuseau de l'entreprise (Europe/Paris par défaut), avec Luxon.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';

/** Plage hebdomadaire de travail. `jour` : 1 = lundi … 7 = dimanche. Heures au format "HH:mm". */
export interface PlageHoraire {
  jour: number;
  debut: string;
  fin: string;
}

export interface Intervalle {
  debut: DateTime;
  fin: DateTime;
}

export type DemiJournee = 'matin' | 'apres_midi';

export interface ParametresCreneaux {
  /** Instant présent, toujours fourni par l'appelant (horloge injectée, jamais `new Date()` ici). */
  maintenant: DateTime;
  horaires: readonly PlageHoraire[];
  /** Périodes occupées : événements de l'agenda, RDV confirmés, indisponibilités. */
  occupes: readonly Intervalle[];
  dureeMin: number;
  /** Marge avant et après chaque période occupée (trajet). Défaut : 30 min. */
  tamponMin?: number;
  /** Délai minimal entre maintenant et le début d'un créneau. Défaut : 60 min. */
  delaiMinReservationMin?: number;
  /** Écart entre deux débuts de créneau possibles. Défaut : 30 min. */
  pasMin?: number;
  dateMin?: DateTime;
  dateMax?: DateTime;
  /** Nombre de jours explorés si `dateMax` est absent. Défaut : 14. */
  horizonJours?: number;
  joursPreferes?: readonly number[];
  demiJournee?: DemiJournee;
  fuseau?: string;
}

function heureLocale(jour: DateTime, heure: string, fuseau: string): DateTime {
  const [h, m] = heure.split(':').map(Number);
  return DateTime.fromObject(
    { year: jour.year, month: jour.month, day: jour.day, hour: h ?? 0, minute: m ?? 0 },
    { zone: fuseau },
  );
}

export function seChevauchent(a: Intervalle, b: Intervalle): boolean {
  return a.debut.toMillis() < b.fin.toMillis() && a.fin.toMillis() > b.debut.toMillis();
}

export function demiJourneeDe(debut: DateTime, fuseau: string = FUSEAU_HORAIRE): DemiJournee {
  return debut.setZone(fuseau).hour < 12 ? 'matin' : 'apres_midi';
}

/** Renvoie tous les créneaux libres, triés par date croissante. */
export function calculerCreneaux(p: ParametresCreneaux): Intervalle[] {
  const fuseau = p.fuseau ?? FUSEAU_HORAIRE;
  const tampon = p.tamponMin ?? 30;
  const delai = p.delaiMinReservationMin ?? 60;
  const pas = p.pasMin ?? 30;
  if (p.dureeMin <= 0 || pas <= 0) return [];

  const auPlusTot = Math.max(
    p.maintenant.plus({ minutes: delai }).toMillis(),
    p.dateMin?.toMillis() ?? 0,
  );
  const limite = (p.dateMax ?? p.maintenant.plus({ days: p.horizonJours ?? 14 })).toMillis();

  const occupes = p.occupes.map((o) => ({
    debut: o.debut.minus({ minutes: tampon }),
    fin: o.fin.plus({ minutes: tampon }),
  }));

  const creneaux: Intervalle[] = [];
  let jour = DateTime.fromMillis(auPlusTot, { zone: fuseau }).startOf('day');

  while (jour.toMillis() <= limite) {
    const jourAccepte = p.joursPreferes === undefined || p.joursPreferes.includes(jour.weekday);
    if (jourAccepte) {
      for (const plage of p.horaires) {
        if (plage.jour !== jour.weekday) continue;
        const finPlage = heureLocale(jour, plage.fin, fuseau).toMillis();
        let debut = heureLocale(jour, plage.debut, fuseau);
        for (;;) {
          const fin = debut.plus({ minutes: p.dureeMin });
          if (fin.toMillis() > finPlage) break;
          const candidat = { debut, fin };
          const dansFenetre = debut.toMillis() >= auPlusTot && fin.toMillis() <= limite;
          const bonneDemiJournee =
            p.demiJournee === undefined || demiJourneeDe(debut, fuseau) === p.demiJournee;
          if (dansFenetre && bonneDemiJournee && !occupes.some((o) => seChevauchent(candidat, o))) {
            creneaux.push(candidat);
          }
          debut = debut.plus({ minutes: pas });
        }
      }
    }
    // `plus({ days: 1 })` garde minuit en heure locale, même lors d'un changement d'heure.
    jour = jour.plus({ days: 1 });
  }

  return creneaux.sort((a, b) => a.debut.toMillis() - b.debut.toMillis());
}

/**
 * Choisit au plus `max` créneaux à proposer au client : le premier créneau de chaque demi-journée,
 * pour offrir des choix variés plutôt que trois horaires qui se suivent.
 */
export function choisirPropositions(
  creneaux: readonly Intervalle[],
  max = 3,
  fuseau: string = FUSEAU_HORAIRE,
): Intervalle[] {
  const vues = new Set<string>();
  const choisis: Intervalle[] = [];
  for (const c of creneaux) {
    const cle = `${c.debut.setZone(fuseau).toISODate() ?? ''}-${demiJourneeDe(c.debut, fuseau)}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    choisis.push(c);
    if (choisis.length >= max) break;
  }
  return choisis;
}

function heureOrale(d: DateTime): string {
  return d.minute === 0 ? `${d.hour} h` : `${d.hour} h ${String(d.minute).padStart(2, '0')}`;
}

/** « mardi 12 novembre entre 14 h et 16 h » : toujours la date complète, jamais « demain ». */
export function libelleOral(creneau: Intervalle, fuseau: string = FUSEAU_HORAIRE): string {
  const debut = creneau.debut.setZone(fuseau).setLocale('fr');
  const fin = creneau.fin.setZone(fuseau);
  const jour = debut.day === 1 ? '1er' : String(debut.day);
  return `${debut.toFormat('cccc')} ${jour} ${debut.toFormat('LLLL')} entre ${heureOrale(debut)} et ${heureOrale(fin)}`;
}
