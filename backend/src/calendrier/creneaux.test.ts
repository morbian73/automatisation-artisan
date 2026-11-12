import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import {
  calculerCreneaux,
  choisirPropositions,
  libelleOral,
  type Intervalle,
  type PlageHoraire,
} from './creneaux.ts';

const PARIS = 'Europe/Paris';
const paris = (iso: string): DateTime => DateTime.fromISO(iso, { zone: PARIS });
const heures = (creneaux: Intervalle[]): string[] =>
  creneaux.map((c) => c.debut.setZone(PARIS).toFormat("yyyy-MM-dd'T'HH:mm"));

// Horaires de l'exemple de TESTS.md : 8 h–12 h et 13 h 30–18 h, du lundi au vendredi.
const SEMAINE: PlageHoraire[] = [1, 2, 3, 4, 5].flatMap((jour) => [
  { jour, debut: '08:00', fin: '12:00' },
  { jour, debut: '13:30', fin: '18:00' },
]);

describe('calculerCreneaux', () => {
  it('test 1 : horaires − événement de 9 h à 10 h, durée 1 h 30, tampon 30 min', () => {
    // Jeudi 12 novembre 2026. On calcule la veille au soir.
    const creneaux = calculerCreneaux({
      maintenant: paris('2026-11-11T20:00'),
      horaires: SEMAINE,
      occupes: [{ debut: paris('2026-11-12T09:00'), fin: paris('2026-11-12T10:00') }],
      dureeMin: 90,
      dateMax: paris('2026-11-12T23:59'),
    });

    expect(heures(creneaux)).toEqual([
      // Matin : 8 h–9 h 30 touche le tampon (8 h 30) ; seul 10 h 30–12 h tient.
      '2026-11-12T10:30',
      // Après-midi : de 13 h 30 à 16 h 30 (fin à 18 h).
      '2026-11-12T13:30',
      '2026-11-12T14:00',
      '2026-11-12T14:30',
      '2026-11-12T15:00',
      '2026-11-12T15:30',
      '2026-11-12T16:00',
      '2026-11-12T16:30',
    ]);
    expect(creneaux[0]?.fin.setZone(PARIS).toFormat('HH:mm')).toBe('12:00');
  });

  it('test 2 : aucun créneau dans le passé ni dans moins d’une heure', () => {
    const maintenant = paris('2026-11-12T14:10');
    const creneaux = calculerCreneaux({
      maintenant,
      horaires: SEMAINE,
      occupes: [],
      dureeMin: 60,
      dateMax: paris('2026-11-12T23:59'),
    });

    // 14 h 10 + 1 h = 15 h 10 → premier créneau possible à 15 h 30.
    expect(heures(creneaux)).toEqual([
      '2026-11-12T15:30',
      '2026-11-12T16:00',
      '2026-11-12T16:30',
      '2026-11-12T17:00',
    ]);
    for (const c of creneaux) {
      expect(c.debut.toMillis()).toBeGreaterThanOrEqual(maintenant.plus({ hours: 1 }).toMillis());
    }
  });

  it('test 3a : passage à l’heure d’hiver (dimanche 25 octobre 2026)', () => {
    const horaires: PlageHoraire[] = [
      { jour: 5, debut: '08:00', fin: '09:00' },
      { jour: 1, debut: '08:00', fin: '09:00' },
    ];
    const creneaux = calculerCreneaux({
      maintenant: paris('2026-10-22T12:00'),
      horaires,
      occupes: [],
      dureeMin: 60,
      dateMax: paris('2026-10-26T23:59'),
    });

    // 8 h à Paris = 6 h UTC en été (vendredi), 7 h UTC en hiver (lundi).
    expect(creneaux.map((c) => c.debut.toUTC().toISO())).toEqual([
      '2026-10-23T06:00:00.000Z',
      '2026-10-26T07:00:00.000Z',
    ]);
  });

  it('test 3b : passage à l’heure d’été (dimanche 28 mars 2027)', () => {
    const horaires: PlageHoraire[] = [
      { jour: 5, debut: '08:00', fin: '09:00' },
      { jour: 1, debut: '08:00', fin: '09:00' },
    ];
    const creneaux = calculerCreneaux({
      maintenant: paris('2027-03-25T12:00'),
      horaires,
      occupes: [],
      dureeMin: 60,
      dateMax: paris('2027-03-29T23:59'),
    });

    expect(creneaux.map((c) => c.debut.toUTC().toISO())).toEqual([
      '2027-03-26T07:00:00.000Z',
      '2027-03-29T06:00:00.000Z',
    ]);
  });

  it('test 4 : une indisponibilité (congés) est respectée', () => {
    const creneaux = calculerCreneaux({
      maintenant: paris('2026-11-11T20:00'),
      horaires: SEMAINE,
      // Congés le jeudi 12 toute la journée.
      occupes: [{ debut: paris('2026-11-12T00:00'), fin: paris('2026-11-13T00:00') }],
      dureeMin: 120,
      dateMax: paris('2026-11-13T23:59'),
    });

    expect(creneaux.length).toBeGreaterThan(0);
    expect(creneaux.every((c) => c.debut.setZone(PARIS).toISODate() === '2026-11-13')).toBe(true);
  });

  it('respecte les préférences du client (jours, demi-journée)', () => {
    const creneaux = calculerCreneaux({
      maintenant: paris('2026-11-09T07:00'),
      horaires: SEMAINE,
      occupes: [],
      dureeMin: 60,
      joursPreferes: [3],
      demiJournee: 'apres_midi',
      dateMax: paris('2026-11-15T23:59'),
    });

    expect(creneaux.length).toBeGreaterThan(0);
    for (const c of creneaux) {
      const d = c.debut.setZone(PARIS);
      expect(d.weekday).toBe(3);
      expect(d.hour).toBeGreaterThanOrEqual(12);
    }
  });

  it('ne propose rien le week-end si aucun horaire n’est déclaré', () => {
    const creneaux = calculerCreneaux({
      maintenant: paris('2026-11-13T19:00'),
      horaires: SEMAINE,
      occupes: [],
      dureeMin: 60,
      dateMax: paris('2026-11-15T23:59'),
    });
    expect(creneaux).toEqual([]);
  });
});

describe('choisirPropositions', () => {
  it('propose au plus 3 créneaux, un par demi-journée', () => {
    const creneaux = calculerCreneaux({
      maintenant: paris('2026-11-11T20:00'),
      horaires: SEMAINE,
      occupes: [],
      dureeMin: 90,
    });
    expect(heures(choisirPropositions(creneaux))).toEqual([
      '2026-11-12T08:00',
      '2026-11-12T13:30',
      '2026-11-13T08:00',
    ]);
  });
});

describe('libelleOral', () => {
  it('donne la date complète en français', () => {
    expect(libelleOral({ debut: paris('2026-11-12T14:00'), fin: paris('2026-11-12T16:00') })).toBe(
      'jeudi 12 novembre entre 14 h et 16 h',
    );
    expect(libelleOral({ debut: paris('2026-12-01T13:30'), fin: paris('2026-12-01T15:00') })).toBe(
      'mardi 1er décembre entre 13 h 30 et 15 h',
    );
  });
});
