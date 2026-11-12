import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import { dateEnvoi, delaiReponseMin, echeanceGlobale, maxPartenaires } from './delais.ts';
import {
  calculerScore,
  critereEliminatoire,
  filtrerCandidats,
  ordonnerCandidats,
  type Candidat,
  type DemandeDispatch,
} from './filtrage.ts';

const paris = (iso: string): DateTime => DateTime.fromISO(iso, { zone: 'Europe/Paris' });
const CHAMBERY = { latitude: 45.5646, longitude: 5.9178 };

const demande: DemandeDispatch = {
  categorieCode: 'fuite',
  codeInsee: '73065',
  position: CHAMBERY,
  urgence: false,
  weekendUniquement: false,
  souhaite: paris('2026-11-12T08:00'),
};

function candidat(modifs: Partial<Candidat> = {}): Candidat {
  return {
    entrepriseId: 'e-1',
    partenariatId: 'p-1',
    artisanId: 'a-1',
    compteActif: true,
    profilComplet: true,
    agendaConnecte: true,
    accepteMissions: true,
    categories: ['fuite', 'chauffe_eau'],
    zones: [{ communes: ['73065'] }],
    accepteUrgences: true,
    accepteWeekend: false,
    premierCreneau: paris('2026-11-12T10:00'),
    dejaSollicitePourCetteMission: false,
    sollicitationsEnAttente: 0,
    bloque: false,
    priorite: 1,
    distanceKm: 5,
    sollicitationsRecentes: 0,
    ...modifs,
  };
}

describe('filtrage des candidats F1 à F7 (test 8 de TESTS.md)', () => {
  it('retient un candidat qui remplit tous les critères', () => {
    expect(critereEliminatoire(candidat(), demande, 2)).toBeNull();
  });

  it('F1 : compte inactif, profil incomplet, agenda non connecté ou missions refusées', () => {
    expect(critereEliminatoire(candidat({ compteActif: false }), demande, 2)).toBe('F1');
    expect(critereEliminatoire(candidat({ profilComplet: false }), demande, 2)).toBe('F1');
    expect(critereEliminatoire(candidat({ agendaConnecte: false }), demande, 2)).toBe('F1');
    expect(critereEliminatoire(candidat({ accepteMissions: false }), demande, 2)).toBe('F1');
  });

  it('F2 : la catégorie n’est pas dans ses spécialités', () => {
    expect(critereEliminatoire(candidat({ categories: ['devis'] }), demande, 2)).toBe('F2');
  });

  it('F3 : hors zone (ni commune, ni rayon)', () => {
    expect(critereEliminatoire(candidat({ zones: [{ communes: ['74010'] }] }), demande, 2)).toBe(
      'F3',
    );
    const parRayon = candidat({
      zones: [{ communes: [], centre: { latitude: 45.6886, longitude: 5.9153 }, rayonKm: 20 }],
    });
    expect(critereEliminatoire(parRayon, demande, 2)).toBeNull();
  });

  it('F4 : conditions déclarées (urgences, week-end)', () => {
    const urgent = { ...demande, urgence: true };
    expect(critereEliminatoire(candidat({ accepteUrgences: false }), urgent, 2)).toBe('F4');
    const weekend = { ...demande, weekendUniquement: true };
    expect(critereEliminatoire(candidat(), weekend, 2)).toBe('F4');
    expect(critereEliminatoire(candidat({ accepteWeekend: true }), weekend, 2)).toBeNull();
  });

  it('F5 : aucun créneau libre dans la fenêtre', () => {
    expect(critereEliminatoire(candidat({ premierCreneau: null }), demande, 2)).toBe('F5');
  });

  it('F6 : déjà sollicité pour cette mission, ou trop de sollicitations en attente', () => {
    expect(critereEliminatoire(candidat({ dejaSollicitePourCetteMission: true }), demande, 2)).toBe(
      'F6',
    );
    expect(critereEliminatoire(candidat({ sollicitationsEnAttente: 2 }), demande, 2)).toBe('F6');
    expect(critereEliminatoire(candidat({ sollicitationsEnAttente: 1 }), demande, 2)).toBeNull();
  });

  it('F7 : blocage explicite', () => {
    expect(critereEliminatoire(candidat({ bloque: true }), demande, 2)).toBe('F7');
  });

  it('sépare les retenus des écartés, avec le critère en cause', () => {
    const resultat = filtrerCandidats(
      [
        candidat({ entrepriseId: 'ok' }),
        candidat({ entrepriseId: 'hs', categories: [] }),
        candidat({ entrepriseId: 'bloque', bloque: true }),
      ],
      demande,
    );
    expect(resultat.retenus.map((c) => c.entrepriseId)).toEqual(['ok']);
    expect(resultat.ecartes.map((e) => [e.candidat.entrepriseId, e.critere])).toEqual([
      ['hs', 'F2'],
      ['bloque', 'F7'],
    ]);
  });
});

describe('score et ordre de sollicitation', () => {
  it('place le partenaire favori (priorité 1) en premier, toutes choses égales', () => {
    const ordre = ordonnerCandidats(
      [candidat({ entrepriseId: 'b', priorite: 3 }), candidat({ entrepriseId: 'a', priorite: 1 })],
      demande,
    );
    expect(ordre.map((c) => c.entrepriseId)).toEqual(['a', 'b']);
  });

  it('à priorité égale, préfère le créneau le plus proche', () => {
    const ordre = ordonnerCandidats(
      [
        candidat({ entrepriseId: 'tard', premierCreneau: paris('2026-11-14T10:00') }),
        candidat({ entrepriseId: 'tot', premierCreneau: paris('2026-11-12T09:00') }),
      ],
      demande,
    );
    expect(ordre.map((c) => c.entrepriseId)).toEqual(['tot', 'tard']);
  });

  it('à priorité et créneau égaux, préfère le plus proche géographiquement, puis le plus fiable', () => {
    expect(
      ordonnerCandidats(
        [candidat({ entrepriseId: 'loin', distanceKm: 30 }), candidat({ entrepriseId: 'pres' })],
        demande,
      ).map((c) => c.entrepriseId),
    ).toEqual(['pres', 'loin']);

    expect(
      ordonnerCandidats(
        [
          candidat({ entrepriseId: 'peu-fiable', tauxAcceptation: 0.2, tauxRealisation: 0.5 }),
          candidat({ entrepriseId: 'fiable', tauxAcceptation: 0.9, tauxRealisation: 1 }),
        ],
        demande,
      ).map((c) => c.entrepriseId),
    ).toEqual(['fiable', 'peu-fiable']);
  });

  it('donne un léger bonus au partenaire le moins sollicité récemment', () => {
    const ordre = ordonnerCandidats(
      [
        candidat({ entrepriseId: 'souvent', sollicitationsRecentes: 8 }),
        candidat({ entrepriseId: 'rarement', sollicitationsRecentes: 0 }),
      ],
      demande,
    );
    expect(ordre.map((c) => c.entrepriseId)).toEqual(['rarement', 'souvent']);
  });

  it('en urgence, un créneau immédiat passe devant un favori disponible bien plus tard', () => {
    const urgent = { ...demande, urgence: true };
    const ordre = ordonnerCandidats(
      [
        candidat({
          entrepriseId: 'favori',
          priorite: 1,
          premierCreneau: paris('2026-11-13T08:00'),
        }),
        candidat({
          entrepriseId: 'rapide',
          priorite: 3,
          premierCreneau: paris('2026-11-12T08:30'),
        }),
      ],
      urgent,
    );
    expect(ordre.map((c) => c.entrepriseId)).toEqual(['rapide', 'favori']);
  });

  it('est stable à égalité parfaite et reste entre 0 et 100', () => {
    const ordre = ordonnerCandidats(
      [candidat({ entrepriseId: 'b' }), candidat({ entrepriseId: 'a' })],
      demande,
    );
    expect(ordre.map((c) => c.entrepriseId)).toEqual(['a', 'b']);
    const score = calculerScore(candidat(), demande);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});

describe('délais du dispatch', () => {
  const maintenant = paris('2026-11-12T10:00');

  it('délai de réponse : 5 min en urgence, 15 min sous 48 h, 60 min au-delà', () => {
    expect(delaiReponseMin(true, paris('2026-11-12T11:00'), maintenant)).toBe(5);
    expect(delaiReponseMin(false, paris('2026-11-13T14:00'), maintenant)).toBe(15);
    expect(delaiReponseMin(false, paris('2026-11-16T14:00'), maintenant)).toBe(60);
  });

  it('nombre maximal de partenaires : 3 en urgence, 4 sinon', () => {
    expect(maxPartenaires(true)).toBe(3);
    expect(maxPartenaires(false)).toBe(4);
  });

  it('la nuit, hors urgence, la sollicitation part à 7 h', () => {
    expect(dateEnvoi(paris('2026-11-12T22:30'), false).toISO()).toBe(
      paris('2026-11-13T07:00').toISO(),
    );
    expect(dateEnvoi(paris('2026-11-12T05:00'), false).toISO()).toBe(
      paris('2026-11-12T07:00').toISO(),
    );
    expect(dateEnvoi(maintenant, false).toISO()).toBe(maintenant.toISO());
    expect(dateEnvoi(paris('2026-11-12T23:00'), true).toISO()).toBe(
      paris('2026-11-12T23:00').toISO(),
    );
  });

  it('échéance globale : 20 min en urgence, 2 h sinon', () => {
    expect(echeanceGlobale(maintenant, true).toISO()).toBe(paris('2026-11-12T10:20').toISO());
    expect(echeanceGlobale(maintenant, false).toISO()).toBe(paris('2026-11-12T12:00').toISO());
  });
});
