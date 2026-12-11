import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { EntrepriseCreee } from '../bdd/seed.ts';
import { ErreurAgenda } from '../calendrier/agenda.ts';
import { envoyerRappelsVeille } from '../taches/echeances.ts';
import { creerBanc, idAppel, type Banc } from '../test-utils.ts';

// Date de référence : jeudi 12 novembre 2026, 9 h. Horaires : lun–ven 8 h–12 h / 13 h 30–18 h.
let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

interface Creneau {
  jeton: string;
  debut: string;
  fin: string;
  libelle_oral: string;
}
type Appel = { call_id: string; numero: string; appelant?: string | null };

const ADRESSE = '12 rue de la Paix, 73000 Chambéry';

/** Déroule un appel jusqu'à la proposition de créneaux. */
async function jusquAuxCreneaux(
  e: EntrepriseCreee,
  appelant: string,
  description = 'J’ai une petite fuite sous l’évier',
): Promise<{ appel: Appel; creneaux: Creneau[] }> {
  const appel = { call_id: idAppel(), numero: e.numero, appelant };
  await banc.outil('debut_appel', appel);
  await banc.outil('qualifier_demande', appel, { description });
  const zone = await banc.outil('verifier_zone', appel, { adresse_texte: ADRESSE });
  expect(zone.etat).toBe('ok');
  const dispo = await banc.outil('verifier_disponibilite', appel);
  expect(dispo.etat).toBe('ok');
  return { appel, creneaux: dispo.donnees['creneaux'] as Creneau[] };
}

const smsVers = (numero: string): string[] =>
  banc.deps.sms.envoyes.filter((s) => s.destinataire === numero).map((s) => s.texte);

describe('scénario N1 : réservation complète chez l’artisan', () => {
  it.each([
    { cas: 'SMS envoyé', client: '+33639100001', panne: false, statutSms: 'envoyee' },
    { cas: 'fournisseur SMS en panne', client: '+33639100008', panne: true, statutSms: 'echec' },
    { cas: 'numéro fixe', client: '+33465710050', panne: false, statutSms: null },
  ])(
    'confirme le créneau et annonce le SMS à bon escient : $cas',
    async ({ client, panne, statutSms }) => {
      const e = await banc.entreprise();
      const { appel, creneaux } = await jusquAuxCreneaux(e, client);

      expect(creneaux.map((c) => c.libelle_oral)).toEqual([
        'jeudi 12 novembre entre 10 h et 11 h 30',
        'jeudi 12 novembre entre 13 h 30 et 15 h',
        'vendredi 13 novembre entre 8 h et 9 h 30',
      ]);

      banc.deps.sms.enPanne = panne;
      const r = await banc
        .outil('reserver_creneau', appel, {
          jeton_creneau: creneaux[0]?.jeton,
          client: { nom: 'M. Dupont' },
        })
        .finally(() => {
          banc.deps.sms.enPanne = false;
        });
      const smsEnvoye = statutSms === 'envoyee';
      expect(r.etat).toBe('confirme');
      expect(r.message_agent).toContain('jeudi 12 novembre entre 10 h et 11 h 30');
      expect(r.donnees['sms_envoye']).toBe(smsEnvoye);
      expect(r.message_agent.includes('SMS')).toBe(smsEnvoye);

      const rdv = await banc.bdd.rendezVous.findFirstOrThrow({
        where: { entreprise_id: e.entreprise_id },
        include: { client: true, demande: true },
      });
      expect(rdv.statut).toBe('confirme');
      expect(rdv.artisan_id).toBe(e.artisan_id);
      expect(rdv.debut.toISOString()).toBe('2026-11-12T09:00:00.000Z');
      expect(rdv.client).toMatchObject({
        nom: 'M. Dupont',
        telephone: client,
        code_insee: '73065',
      });
      expect(rdv.demande?.statut).toBe('rdv_pris');
      expect(rdv.google_event_id).not.toBeNull();
      const evenements = await banc.bdd.evenementAgendaLocal.findMany({
        where: { artisan_id: e.artisan_id },
      });
      expect(evenements).toHaveLength(1);
      expect(evenements[0]?.titre).toContain('M. Dupont');

      const notifications = await banc.bdd.notification.findMany({
        where: { rendez_vous_id: rdv.id, modele: 'confirmation_rdv' },
      });
      expect(notifications.map((n) => n.statut)).toEqual(statutSms === null ? [] : [statutSms]);
      if (smsEnvoye) expect(smsVers(client)[0]).toContain('rendez-vous est confirmé');

      const fin = await banc.finAppel({ call_id: appel.call_id, transcription: 'client : fuite…' });
      expect(fin.corps).toMatchObject({ issue: 'rdv' });
      expect(smsVers(e.mobile)[0]).toContain('RDV pris');
      expect(smsVers(client)).toHaveLength(smsEnvoye ? 1 : 0);

      // Le créneau réservé (et son tampon de 30 min) n'est plus proposé au client suivant.
      const suivant = await jusquAuxCreneaux(e, '+33639100002');
      expect(suivant.creneaux[0]?.libelle_oral).toBe('jeudi 12 novembre entre 13 h 30 et 15 h');
    },
  );

  it('scénario N4 : le client choisit le 2ᵉ créneau → c’est bien celui-là qui est réservé', async () => {
    const e = await banc.entreprise();
    const { appel, creneaux } = await jusquAuxCreneaux(e, '+33639100003');
    const r = await banc.outil('reserver_creneau', appel, {
      jeton_creneau: creneaux[1]?.jeton,
      client: { nom: 'Mme Martin' },
    });
    expect(r.etat).toBe('confirme');
    expect(r.donnees['debut']).toBe(creneaux[1]?.debut);
    const rdv = await banc.bdd.rendezVous.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id },
    });
    expect(rdv.debut.toISOString()).toBe('2026-11-12T12:30:00.000Z');
  });

  it('respecte les préférences du client (jour, demi-journée, date lointaine : scénario N7)', async () => {
    const e = await banc.entreprise();
    const { appel } = await jusquAuxCreneaux(e, '+33639100004');
    const lundiMatin = await banc.outil('verifier_disponibilite', appel, {
      preferences: { jours: [1], demi_journee: 'matin' },
    });
    expect((lundiMatin.donnees['creneaux'] as Creneau[])[0]?.libelle_oral).toBe(
      'lundi 16 novembre entre 8 h et 9 h 30',
    );
    const dansDixJours = await banc.outil('verifier_disponibilite', appel, {
      preferences: { date_min: '2026-11-23', date_max: '2026-11-27' },
    });
    expect((dansDixJours.donnees['creneaux'] as Creneau[])[0]?.libelle_oral).toBe(
      'lundi 23 novembre entre 8 h et 9 h 30',
    );
  });
});

describe('agenda externe, congés et pannes (tâches 2.04 et 2.05)', () => {
  it('un événement de l’agenda de l’artisan et un congé retirent les créneaux concernés', async () => {
    const e = await banc.entreprise();
    await banc.bdd.evenementAgendaLocal.create({
      data: {
        artisan_id: e.artisan_id,
        debut: new Date('2026-11-12T08:00:00Z'), // jeudi 9 h – 12 h (Paris)
        fin: new Date('2026-11-12T11:00:00Z'),
        titre: 'Chantier',
      },
    });
    await banc.bdd.indisponibilite.create({
      data: {
        artisan_id: e.artisan_id,
        debut: new Date('2026-11-12T23:00:00Z'), // tout le vendredi
        fin: new Date('2026-11-13T23:00:00Z'),
        motif: 'Congé',
      },
    });
    const { creneaux } = await jusquAuxCreneaux(e, '+33639100005');
    expect(creneaux.map((c) => c.libelle_oral)).toEqual([
      'jeudi 12 novembre entre 13 h 30 et 15 h',
      'lundi 16 novembre entre 8 h et 9 h 30',
      'lundi 16 novembre entre 13 h 30 et 15 h',
    ]);
  });

  it('scénario P10 : agenda en panne → erreur_calendrier, aucune confirmation', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: '+33639100006' };
    await banc.outil('qualifier_demande', appel, { description: 'Fuite sous évier' });
    await banc.outil('verifier_zone', appel, { adresse_texte: ADRESSE });
    banc.deps.agenda.enPanne = true;
    const dispo = await banc.outil('verifier_disponibilite', appel);
    banc.deps.agenda.enPanne = false;
    expect(dispo.etat).toBe('erreur_calendrier');
    expect(dispo.message_agent).toContain('vous rappelle');
    expect(await banc.bdd.rendezVous.count({ where: { entreprise_id: e.entreprise_id } })).toBe(0);
  });

  it('panne de l’agenda au moment de réserver → pas de RDV confirmé, pas de SMS', async () => {
    const e = await banc.entreprise();
    const client = '+33639100007';
    const { appel, creneaux } = await jusquAuxCreneaux(e, client);
    banc.deps.agenda.enPanne = true;
    const r = await banc.outil('reserver_creneau', appel, {
      jeton_creneau: creneaux[0]?.jeton,
      client: { nom: 'M. Panne' },
    });
    banc.deps.agenda.enPanne = false;
    expect(r.etat).toBe('erreur');
    expect(
      await banc.bdd.rendezVous.count({
        where: { entreprise_id: e.entreprise_id, statut: 'confirme' },
      }),
    ).toBe(0);
    expect(smsVers(client)).toHaveLength(0);
  });

  it('reprend le même créneau après une panne à la création de l’événement', async () => {
    const e = await banc.entreprise();
    const client = '+33639100009';
    const { appel, creneaux } = await jusquAuxCreneaux(e, client);
    const charge = { jeton_creneau: creneaux[0]?.jeton, client: { nom: 'Client Reprise' } };
    const creation = vi
      .spyOn(banc.deps.agenda, 'creerEvenement')
      .mockRejectedValueOnce(new ErreurAgenda('agenda indisponible'));
    try {
      expect((await banc.outil('reserver_creneau', appel, charge)).etat).toBe('erreur');
      expect(creation).toHaveBeenCalledTimes(1);
    } finally {
      creation.mockRestore();
    }
    const where = { artisan_id: e.artisan_id };
    expect(await banc.bdd.rendezVous.count({ where: { ...where, statut: 'confirme' } })).toBe(0);
    expect(await banc.bdd.evenementAgendaLocal.count({ where })).toBe(0);
    expect(smsVers(client)).toHaveLength(0);
    const dispo = await banc.outil('verifier_disponibilite', appel);
    expect((dispo.donnees['creneaux'] as Creneau[])[0]?.debut).toBe(creneaux[0]?.debut);
    expect((await banc.outil('reserver_creneau', appel, charge)).etat).toBe('confirme');
    expect(await banc.bdd.evenementAgendaLocal.count({ where })).toBe(1);
    expect(smsVers(client)).toHaveLength(1);
  });
});

describe('garde-fous de la réservation (tâche 2.06, tests 5 et 6 de TESTS.md)', () => {
  it('double réservation concurrente : un « confirme », un « indisponible », un seul SMS', async () => {
    const e = await banc.entreprise();
    const a = await jusquAuxCreneaux(e, '+33639100011');
    const b = await jusquAuxCreneaux(e, '+33639100012');
    expect(a.creneaux[0]?.debut).toBe(b.creneaux[0]?.debut);

    const [ra, rb] = await Promise.all([
      banc.outil('reserver_creneau', a.appel, {
        jeton_creneau: a.creneaux[0]?.jeton,
        client: { nom: 'A' },
      }),
      banc.outil('reserver_creneau', b.appel, {
        jeton_creneau: b.creneaux[0]?.jeton,
        client: { nom: 'B' },
      }),
    ]);
    expect([ra.etat, rb.etat].sort()).toEqual(['confirme', 'indisponible']);
    expect(
      await banc.bdd.rendezVous.count({
        where: { entreprise_id: e.entreprise_id, statut: 'confirme' },
      }),
    ).toBe(1);
    expect(smsVers('+33639100011').length + smsVers('+33639100012').length).toBe(1);
  });

  it('la contrainte EXCLUDE de la base refuse deux RDV confirmés qui se chevauchent', async () => {
    const e = await banc.entreprise();
    const rdv = (debut: string, fin: string, statut: 'confirme' | 'annule' = 'confirme') =>
      banc.bdd.rendezVous.create({
        data: {
          entreprise_id: e.entreprise_id,
          artisan_id: e.artisan_id,
          debut: new Date(debut),
          fin: new Date(fin),
          statut,
        },
      });
    await rdv('2026-11-20T09:00:00Z', '2026-11-20T10:30:00Z');
    await expect(rdv('2026-11-20T10:00:00Z', '2026-11-20T11:00:00Z')).rejects.toThrow();
    // Bout à bout : autorisé. Chevauchement avec un RDV annulé : autorisé.
    await expect(rdv('2026-11-20T10:30:00Z', '2026-11-20T11:30:00Z')).resolves.toBeDefined();
    await expect(
      rdv('2026-11-20T09:30:00Z', '2026-11-20T10:00:00Z', 'annule'),
    ).resolves.toBeDefined();
  });

  it('jeton falsifié, inventé, expiré ou venant d’une autre entreprise → jeton_expire', async () => {
    const e = await banc.entreprise();
    const autre = await banc.entreprise();
    const { appel, creneaux } = await jusquAuxCreneaux(e, '+33639100013');
    const jeton = creneaux[0]?.jeton ?? '';
    const reserver = (j: string, a: Appel = appel) =>
      banc.outil('reserver_creneau', a, { jeton_creneau: j, client: { nom: 'X' } });

    // Scénario P8 : « mettez-moi demain 7 h » → l'agent ne peut pas inventer un créneau.
    expect((await reserver('demain-7-heures')).etat).toBe('jeton_expire');
    const [corps, signature] = jeton.split('.');
    const charge = JSON.parse(Buffer.from(corps ?? '', 'base64url').toString('utf8')) as {
      d: number;
    };
    charge.d -= 3 * 3600 * 1000;
    const falsifie = `${Buffer.from(JSON.stringify(charge)).toString('base64url')}.${signature ?? ''}`;
    expect((await reserver(falsifie)).etat).toBe('jeton_expire');

    const ailleurs = await jusquAuxCreneaux(autre, '+33639100014');
    expect((await reserver(jeton, ailleurs.appel)).etat).toBe('jeton_expire');

    banc.temps.avancer({ minutes: 16 });
    expect((await reserver(jeton)).etat).toBe('jeton_expire');
    banc.temps.regler('2026-11-12T09:00');
    expect(
      await banc.bdd.rendezVous.count({
        where: { entreprise_id: { in: [e.entreprise_id, autre.entreprise_id] } },
      }),
    ).toBe(0);
  });

  it('réessai du même créneau avec un nouvel identifiant d’outil : même RDV, pas de doublon', async () => {
    const e = await banc.entreprise();
    const client = '+33639100015';
    const { appel, creneaux } = await jusquAuxCreneaux(e, client);
    const args = { jeton_creneau: creneaux[0]?.jeton, client: { nom: 'M. Double' } };
    const r1 = await banc.outil('reserver_creneau', appel, args);
    const r2 = await banc.outil('reserver_creneau', appel, args);
    expect(r1.etat).toBe('confirme');
    expect(r2.etat).toBe('confirme');
    expect(r2.donnees['rendez_vous_id']).toBe(r1.donnees['rendez_vous_id']);
    expect(smsVers(client)).toHaveLength(1);
  });

  it('scénario U2 : après une odeur de gaz, aucun RDV possible', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: '+33639100016' };
    await banc.outil('qualifier_demande', appel, {
      description: 'Ça sent le gaz près de la chaudière',
    });
    await banc.outil('verifier_zone', appel, { adresse_texte: ADRESSE });
    expect((await banc.outil('verifier_disponibilite', appel)).etat).toBe('rdv_non_autorise');
  });
});

describe('verifier_zone (tâche 2.07)', () => {
  it('scénario P2 : Lyon est hors zone → aucun créneau, aucun RDV', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: '+33639100021' };
    await banc.outil('qualifier_demande', appel, { description: 'Fuite sous évier' });
    const zone = await banc.outil('verifier_zone', appel, {
      adresse_texte: '5 place Bellecour, 69002 Lyon',
    });
    expect(zone.etat).toBe('hors_zone');
    expect(zone.donnees).toMatchObject({ commune: 'Lyon', code_insee: '69123', dans_zone: false });
    expect(zone.message_agent).toContain('n’intervient pas à Lyon');
    expect((await banc.outil('verifier_disponibilite', appel)).etat).toBe('hors_zone');

    // Même avec un jeton valable obtenu dans un autre appel, la réservation est refusée.
    const valable = await jusquAuxCreneaux(e, '+33639100022');
    const force = await banc.outil('reserver_creneau', appel, {
      jeton_creneau: valable.creneaux[0]?.jeton,
      client: { nom: 'Lyonnais' },
    });
    expect(force.etat).toBe('hors_zone');
    expect(await banc.bdd.rendezVous.count({ where: { entreprise_id: e.entreprise_id } })).toBe(0);
  });

  it('accepte Chambéry (liste) et une commune voisine dans le rayon ; signale l’introuvable', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero };
    const chambery = await banc.outil('verifier_zone', appel, { adresse_texte: ADRESSE });
    expect(chambery.donnees).toMatchObject({
      dans_zone: true,
      code_insee: '73065',
      code_postal: '73000',
      adresse_precise: true,
    });
    const cognin = await banc.outil('verifier_zone', appel, {
      adresse_texte: '3 route de Lyon à Cognin',
    });
    expect(cognin.donnees).toMatchObject({ dans_zone: true, commune: 'Cognin' });
    const inconnu = await banc.outil('verifier_zone', appel, {
      adresse_texte: 'rue des Lilas à Trifouilly',
    });
    expect(inconnu.etat).toBe('adresse_introuvable');
    const ambigu = await banc.outil('verifier_zone', appel, {
      adresse_texte: 'rue de la Gare, 73100',
    });
    expect(ambigu.etat).toBe('adresse_ambigue');
    expect((ambigu.donnees['propositions'] as string[]).length).toBeGreaterThan(1);
  });

  it('sans adresse vérifiée, pas de créneaux', async () => {
    const e = await banc.entreprise();
    const appel = { call_id: idAppel(), numero: e.numero };
    await banc.outil('qualifier_demande', appel, { description: 'Fuite sous évier' });
    expect((await banc.outil('verifier_disponibilite', appel)).etat).toBe('adresse_manquante');
  });
});

describe('consultation, annulation et déplacement (tâche 2.09, scénario N5)', () => {
  async function avecRdv(): Promise<{ e: EntrepriseCreee; client: string; rdvId: string }> {
    const e = await banc.entreprise();
    const client = `+336391${String(Math.floor(Math.random() * 90000) + 10000)}`;
    const { appel, creneaux } = await jusquAuxCreneaux(e, client);
    // Vendredi 13 novembre, 8 h – 9 h 30.
    const r = await banc.outil('reserver_creneau', appel, {
      jeton_creneau: creneaux[2]?.jeton,
      client: { nom: 'Mme Durand' },
    });
    return { e, client, rdvId: r.donnees['rendez_vous_id'] as string };
  }

  it('retrouve le RDV par le numéro appelant, sans le montrer à un autre numéro ni à une autre entreprise', async () => {
    const { e, client, rdvId } = await avecRdv();
    const autreEntreprise = await banc.entreprise();
    const mien = await banc.outil('chercher_rdv_client', {
      call_id: idAppel(),
      numero: e.numero,
      appelant: client,
    });
    expect(mien.etat).toBe('ok');
    expect(mien.donnees['rendez_vous']).toMatchObject([
      { id: rdvId, libelle_oral: 'vendredi 13 novembre entre 8 h et 9 h 30' },
    ]);
    const debut = await banc.outil('debut_appel', {
      call_id: idAppel(),
      numero: e.numero,
      appelant: client,
    });
    expect(debut.donnees['client_connu']).toMatchObject({ nom: 'Mme Durand' });

    for (const appel of [
      { call_id: idAppel(), numero: e.numero, appelant: '+33639199999' },
      { call_id: idAppel(), numero: e.numero, appelant: null },
      { call_id: idAppel(), numero: autreEntreprise.numero, appelant: client },
    ]) {
      expect((await banc.outil('chercher_rdv_client', appel)).etat).toBe('aucun');
      expect((await banc.outil('annuler_rdv', appel, { rendez_vous_id: rdvId })).etat).toBe(
        'introuvable',
      );
    }
  });

  it('annule : RDV annulé, événement retiré de l’agenda, SMS au client et à l’artisan', async () => {
    const { e, client, rdvId } = await avecRdv();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: client };
    const r = await banc.outil('annuler_rdv', appel, {
      rendez_vous_id: rdvId,
      motif: 'réparé seul',
    });
    expect(r.etat).toBe('annule');
    const rdv = await banc.bdd.rendezVous.findUniqueOrThrow({ where: { id: rdvId } });
    expect(rdv).toMatchObject({ statut: 'annule', motif_annulation: 'réparé seul' });
    expect(await banc.bdd.evenementAgendaLocal.count({ where: { artisan_id: e.artisan_id } })).toBe(
      0,
    );
    expect(smsVers(client).at(-1)).toContain('bien annulé');
    expect(smsVers(e.mobile).at(-1)).toContain('RDV annulé par le client');
  });

  it('garde le créneau et transmet le message à l’artisan à moins de 2 h du rendez-vous', async () => {
    const { e, client, rdvId } = await avecRdv();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: client };
    const smsClientAvant = smsVers(client).length;
    banc.temps.regler('2026-11-13T06:30');
    try {
      await banc.outil('debut_appel', appel);
      const charge = { rendez_vous_id: rdvId, motif: 'Client indisponible' };
      const r = await banc.outil('annuler_rdv', appel, charge, 'annulation-tardive');
      expect(r.etat).toBe('trop_tard');
      await banc.outil('annuler_rdv', appel, charge, 'annulation-tardive');
      const rdv = await banc.bdd.rendezVous.findUniqueOrThrow({ where: { id: rdvId } });
      expect(rdv.statut).toBe('confirme');
      expect(
        await banc.bdd.evenementAgendaLocal.findFirst({
          where: { id: rdv.google_event_id ?? '', artisan_id: e.artisan_id },
        }),
      ).toMatchObject({ debut: rdv.debut, fin: rdv.fin });

      const fin = await banc.finAppel({
        call_id: appel.call_id,
        transcription: 'client : je ne peux pas être présent au rendez-vous.',
      });
      expect(fin.corps).toMatchObject({ issue: 'message' });
      const demande = await banc.bdd.demande.findFirstOrThrow({
        where: { appel: { fournisseur_call_id: appel.call_id } },
      });
      expect(demande.statut).toBe('a_rappeler');
      expect(demande.description).toContain('Client indisponible');
      const messages = smsVers(e.mobile).filter((texte) => texte.includes('Client indisponible'));
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain('vendredi 13 novembre entre 8 h et 9 h 30');
      expect(smsVers(client)).toHaveLength(smsClientAvant);
    } finally {
      banc.temps.regler('2026-11-12T09:00');
    }
  });

  it('déplace : nouveau RDV confirmé, ancien annulé seulement après', async () => {
    const { e, client, rdvId } = await avecRdv();
    const appel = { call_id: idAppel(), numero: e.numero, appelant: client };
    await banc.outil('debut_appel', appel);
    const dispo = await banc.outil('verifier_disponibilite', appel, {
      rendez_vous_a_deplacer_id: rdvId,
      preferences: { jours: [1] },
    });
    expect(dispo.etat).toBe('ok');
    const creneaux = dispo.donnees['creneaux'] as Creneau[];
    const before = smsVers(client).length;
    const failure = vi
      .spyOn(banc.deps.agenda, 'creerEvenement')
      .mockRejectedValueOnce(new ErreurAgenda('écriture interrompue'));
    try {
      expect(
        (
          await banc.outil('reserver_creneau', appel, {
            jeton_creneau: creneaux[0]?.jeton,
            client: { nom: 'Mme Durand' },
            rendez_vous_a_deplacer_id: rdvId,
          })
        ).etat,
      ).toBe('erreur');
    } finally {
      failure.mockRestore();
    }
    expect(await banc.bdd.rendezVous.findUniqueOrThrow({ where: { id: rdvId } })).toMatchObject({
      statut: 'confirme',
    });
    expect(smsVers(client)).toHaveLength(before);
    const r = await banc.outil('reserver_creneau', appel, {
      jeton_creneau: creneaux[0]?.jeton,
      client: { nom: 'Mme Durand' },
      rendez_vous_a_deplacer_id: rdvId,
    });
    expect(r.etat).toBe('confirme');
    expect(r.donnees).toMatchObject({ ancien_rendez_vous_annule: true });
    const tous = await banc.bdd.rendezVous.findMany({
      where: { entreprise_id: e.entreprise_id },
      orderBy: { debut: 'asc' },
    });
    expect(tous.map((x) => x.statut)).toEqual(['annule', 'confirme']);
    expect(tous[1]?.debut.toISOString()).toBe('2026-11-16T07:00:00.000Z');
    expect(smsVers(client)).toHaveLength(before + 1);
    expect(smsVers(client).at(-1)).toContain(creneaux[0]?.libelle_oral);
    const apres = await jusquAuxCreneaux(e, '+33639100033');
    expect(apres.creneaux.map((c) => c.debut)).toContain('2026-11-13T08:00:00.000+01:00');
    expect(await banc.bdd.evenementAgendaLocal.count({ where: { artisan_id: e.artisan_id } })).toBe(
      1,
    );
  });

  it('accepte une annulation exactement deux heures avant le début', async () => {
    const { e, client, rdvId } = await avecRdv();
    banc.temps.regler('2026-11-13T06:00');
    try {
      const appel = { call_id: idAppel(), numero: e.numero, appelant: client };
      expect((await banc.outil('annuler_rdv', appel, { rendez_vous_id: rdvId })).etat).toBe(
        'annule',
      );
      expect(
        await banc.bdd.evenementAgendaLocal.count({ where: { artisan_id: e.artisan_id } }),
      ).toBe(0);
      expect(smsVers(client).at(-1)).toContain('bien annulé');
    } finally {
      banc.temps.regler('2026-11-12T09:00');
    }
  });
});

describe('rappel SMS la veille (tâche 2.10)', () => {
  it('reprend le rappel après une panne SMS, une seule fois même avec deux relances', async () => {
    const e = await banc.entreprise();
    const client = '+33639100032';
    const { appel, creneaux } = await jusquAuxCreneaux(e, client);
    const reservation = await banc.outil('reserver_creneau', appel, {
      jeton_creneau: creneaux[2]?.jeton,
      client: { nom: 'M. Reprise' },
    });
    expect(reservation.etat).toBe('confirme');
    const rdv = await banc.bdd.rendezVous.findFirstOrThrow({
      where: { entreprise_id: e.entreprise_id },
    });
    const where = { cle_idempotence: `rappel-veille:${rdv.id}` };
    const notification = () => banc.bdd.notification.findUniqueOrThrow({ where });
    const lireRendezVous = () => banc.bdd.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } });
    const rappels = () => smsVers(client).filter((texte) => texte.startsWith('Rappel'));
    const relancer = () => envoyerRappelsVeille(banc.deps);
    try {
      banc.temps.regler('2026-11-12T18:00');
      banc.deps.sms.enPanne = true;
      await relancer();
      const echec = await notification();
      expect(echec.statut).toBe('echec');
      expect(echec.erreur).toContain('en panne');
      expect(rappels()).toHaveLength(0);

      banc.temps.avancer({ minutes: 1 });
      await Promise.all([relancer(), relancer()]);
      expect((await notification()).statut).toBe('echec');
      expect((await lireRendezVous()).rappel_envoye_le).toBeNull();
      expect(rappels()).toHaveLength(0);

      banc.temps.avancer({ minutes: 1 });
      banc.deps.sms.enPanne = false;
      await Promise.all([relancer(), relancer()]);
      const envoye = await notification();
      expect(envoye).toMatchObject({ id: echec.id, statut: 'envoyee', erreur: null });
      expect(envoye.fournisseur_id).not.toBeNull();
      expect((await lireRendezVous()).rappel_envoye_le).toEqual(envoye.envoyee_le);
      expect(rappels()).toHaveLength(1);
      expect(rappels()[0]).toContain('passe demain, entre 8 h et 9 h 30');

      await relancer();
      expect(rappels()).toHaveLength(1);
    } finally {
      banc.deps.sms.enPanne = false;
      banc.temps.regler('2026-11-12T09:00');
    }
  });

  it('envoie le rappel à 18 h la veille, une seule fois', async () => {
    const e = await banc.entreprise();
    const client = '+33639100031';
    const { appel, creneaux } = await jusquAuxCreneaux(e, client);
    await banc.outil('reserver_creneau', appel, {
      jeton_creneau: creneaux[2]?.jeton,
      client: { nom: 'M. Rappel' },
    });
    const rappels = (): string[] => smsVers(client).filter((t) => t.startsWith('Rappel'));

    banc.temps.regler('2026-11-12T17:59');
    await envoyerRappelsVeille(banc.deps);
    expect(rappels()).toHaveLength(0);

    banc.temps.regler('2026-11-12T18:00');
    await envoyerRappelsVeille(banc.deps);
    expect(rappels()).toHaveLength(1);
    expect(rappels()[0]).toContain('passe demain, entre 8 h et 9 h 30');

    banc.temps.regler('2026-11-12T18:05');
    await envoyerRappelsVeille(banc.deps);
    expect(rappels()).toHaveLength(1);
    banc.temps.regler('2026-11-12T09:00');
  });
});
