import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ReponseOutil } from '../agent/types.ts';
import type { EntrepriseCreee } from '../bdd/seed.ts';
import { creerBanc, idAppel, type Banc } from '../test-utils.ts';
import { traiterEcheancesMissions } from './moteur.ts';
import {
  changerSuspension,
  declarerIntervention,
  inviterPartenaire,
  marquerCommissionPayee,
  modifierPartenariat,
  repondreInvitation,
} from './partenariats.ts';

// Date de référence : jeudi 12 novembre 2026, 9 h.
let banc: Banc;
beforeAll(async () => {
  banc = await creerBanc();
});
afterAll(() => banc.fermer());

const ADRESSE = '12 rue de la Paix, 73000 Chambéry';
type Appel = { call_id: string; numero: string; appelant: string };

interface Reseau {
  a: EntrepriseCreee;
  p1: EntrepriseCreee;
  p2: EntrepriseCreee;
}

/** Un apporteur complet pour plusieurs semaines et deux partenaires actifs (priorités 1 et 2). */
async function creerReseau(options: { urgences?: boolean } = {}): Promise<Reseau> {
  const a = await banc.entreprise({ raison_sociale: 'Plomberie Apporteur' });
  await banc.bdd.indisponibilite.create({
    data: {
      artisan_id: a.artisan_id,
      debut: new Date('2026-11-01T00:00:00Z'),
      fin: new Date('2026-12-31T00:00:00Z'),
      motif: 'Complet',
    },
  });
  const partenaire = (nom: string): Promise<EntrepriseCreee> =>
    banc.entreprise({
      raison_sociale: nom,
      prenom: 'Sophie',
      accepte_missions: true,
      accepte_urgences: options.urgences ?? true,
    });
  const p1 = await partenaire('Partenaire Un');
  const p2 = await partenaire('Partenaire Deux');
  for (const [p, priorite] of [
    [p1, 1],
    [p2, 2],
  ] as const) {
    await banc.bdd.partenariat.create({
      data: {
        apporteur_id: a.entreprise_id,
        partenaire_id: p.entreprise_id,
        taux_commission: 10,
        priorite,
        statut: 'actif',
      },
    });
  }
  return { a, p1, p2 };
}

/** Déroule un appel jusqu'au constat « artisan complet ». */
async function appelComplet(
  a: EntrepriseCreee,
  appelant: string,
  description = 'Fuite sous l’évier, rappelez-moi au 06 39 55 55 55',
): Promise<Appel> {
  const appel = { call_id: idAppel(), numero: a.numero, appelant };
  await banc.outil('debut_appel', appel);
  await banc.outil('qualifier_demande', appel, { description });
  await banc.outil('verifier_zone', appel, { adresse_texte: ADRESSE });
  return appel;
}

const lancer = (appel: Appel): Promise<ReponseOutil> =>
  banc.outil('chercher_partenaire', appel, {
    consentement_transmission: true,
    client: { nom: 'M. Client' },
  });

const smsVers = (numero: string): string[] =>
  banc.deps.sms.envoyes.filter((s) => s.destinataire === numero).map((s) => s.texte);

function jetonDans(sms: string | undefined): string {
  const jeton = /\/m\/(\S+)$/.exec(sms ?? '')?.[1];
  if (jeton === undefined) throw new Error('aucun lien de mission dans le SMS');
  return jeton;
}

async function repondre(jeton: string, action: 'accepter' | 'refuser'): Promise<{ etat: string }> {
  const reponse = await banc.app.inject({
    method: 'POST',
    url: `/m/${jeton}/${action}`,
    headers: { accept: 'application/json' },
  });
  return reponse.json<{ etat: string }>();
}

describe('scénario N6 : artisan complet, le client accepte un confrère', () => {
  it('garde la demande chez l’artisan si son agenda se libère avant la transmission', async () => {
    const { a, p1, p2 } = await creerReseau();
    const appel = await appelComplet(a, '+33639200031');
    expect((await banc.outil('verifier_disponibilite', appel)).etat).toBe('aucun_creneau');
    await banc.bdd.indisponibilite.deleteMany({ where: { artisan_id: a.artisan_id } });
    const result = await lancer(appel);
    expect(result.etat).toBe('artisan_disponible');
    expect(result.donnees['creneaux']).toHaveLength(3);
    expect(await banc.bdd.mission.count({ where: { entreprise_id: a.entreprise_id } })).toBe(0);
    expect(smsVers(p1.mobile)).toHaveLength(0);
    expect(smsVers(p2.mobile)).toHaveLength(0);
  });

  it('garde la priorité à l’artisan quand la demande a déjà un rendez-vous confirmé', async () => {
    const { a, p1 } = await creerReseau();
    await banc.bdd.indisponibilite.deleteMany({ where: { artisan_id: a.artisan_id } });
    const appel = await appelComplet(a, '+33639200032');
    const dispo = await banc.outil('verifier_disponibilite', appel);
    const slots = dispo.donnees['creneaux'] as { jeton: string }[];
    expect(
      (
        await banc.outil('reserver_creneau', appel, {
          jeton_creneau: slots[0]?.jeton,
          client: { nom: 'M. Client' },
        })
      ).etat,
    ).toBe('confirme');
    expect((await lancer(appel)).etat).toBe('deja_reserve');
    expect(await banc.bdd.mission.count({ where: { entreprise_id: a.entreprise_id } })).toBe(0);
    expect(smsVers(p1.mobile)).toHaveLength(0);
  });

  it('arbitre une réservation directe et une transmission simultanées pour la même demande', async () => {
    const { a, p1 } = await creerReseau();
    // Julien est libre jeudi, mais le client demande ensuite vendredi uniquement.
    await banc.bdd.indisponibilite.updateMany({
      where: { artisan_id: a.artisan_id },
      data: { debut: new Date('2026-11-12T23:00:00Z') },
    });
    const client = '+33639200034';
    const appel = await appelComplet(a, client);
    const dispo = await banc.outil('verifier_disponibilite', appel);
    const slots = dispo.donnees['creneaux'] as { jeton: string }[];
    const [direct, network] = await Promise.all([
      banc.outil('reserver_creneau', appel, {
        jeton_creneau: slots[0]?.jeton,
        client: { nom: 'M. Client' },
      }),
      banc.outil('chercher_partenaire', appel, {
        consentement_transmission: true,
        client: { nom: 'M. Client' },
        preferences: { date_min: '2026-11-13', date_max: '2026-11-13' },
      }),
    ]);
    if (network.etat === 'recherche_lancee') {
      expect(direct.etat).toBe('mission_en_cours');
      expect((await repondre(jetonDans(smsVers(p1.mobile)[0]), 'accepter')).etat).toBe('acceptee');
    } else {
      expect(network.etat).toBe('deja_reserve');
      expect(direct.etat).toBe('confirme');
      expect(smsVers(p1.mobile)).toHaveLength(0);
    }
    expect(
      await banc.bdd.rendezVous.count({
        where: { demande: { appel: { fournisseur_call_id: appel.call_id } }, statut: 'confirme' },
      }),
    ).toBe(1);
    expect(smsVers(client)).toHaveLength(1);
  });

  it('respecte la désactivation du réseau même avec des partenaires disponibles', async () => {
    const { a, p1 } = await creerReseau();
    await banc.bdd.parametresAssistant.update({
      where: { entreprise_id: a.entreprise_id },
      data: { partenaires_actifs: false },
    });
    const appel = await appelComplet(a, '+33639200033');
    expect((await lancer(appel)).etat).toBe('aucun_partenaire');
    expect(smsVers(p1.mobile)).toHaveLength(0);
    expect(await banc.bdd.mission.count({ where: { entreprise_id: a.entreprise_id } })).toBe(0);
  });

  it('sollicite le partenaire favori, ne confirme rien avant son acceptation, puis notifie tout le monde', async () => {
    const { a, p1, p2 } = await creerReseau();
    const client = '+33639200001';
    const appel = await appelComplet(
      a,
      client,
      'Fuite chez M. Client, 12 rue de la Paix, contact client@exemple.invalid ou 06 39 55 55 55',
    );

    const dispo = await banc.outil('verifier_disponibilite', appel);
    expect(dispo.etat).toBe('aucun_creneau');
    expect(dispo.donnees['partenaire_possible']).toBe(true);

    // Sans consentement explicite : rien n'est transmis.
    const sans = await banc.outil('chercher_partenaire', appel, { client: { nom: 'M. Client' } });
    expect(sans.etat).toBe('consentement_manquant');
    expect(await banc.bdd.mission.count({ where: { entreprise_id: a.entreprise_id } })).toBe(0);

    const r = await lancer(appel);
    expect(r.etat).toBe('recherche_lancee');
    expect(r.donnees).toMatchObject({ delai_estime_min: 15, confirmation_autorisee: false });
    expect(r.message_agent).not.toMatch(/c’est confirmé|est confirmé|rendez-vous confirmé/i);
    const missionId = r.donnees['mission_id'] as string;

    // Le partenaire favori (priorité 1) est sollicité, pas l'autre.
    expect(smsVers(p1.mobile)).toHaveLength(1);
    expect(smsVers(p2.mobile)).toHaveLength(0);
    const sollicitation = smsVers(p1.mobile)[0] ?? '';
    expect(sollicitation).toContain('Mission proposée par Plomberie Apporteur');
    expect(sollicitation).toContain('Chambéry (73000)');
    expect(sollicitation).toContain('jeudi 12 novembre entre 10 h et 11 h 30');
    expect(sollicitation).toContain('Commission convenue : 10 %');
    expect(sollicitation).toContain('Répondez avant 09h15');
    // Minimisation RGPD : ni nom, ni rue, ni téléphone avant l'acceptation.
    for (const interdit of ['M. Client', 'rue de la Paix', '06 39 20', client]) {
      expect(sollicitation).not.toContain(interdit);
    }

    // Tant que personne n'a accepté : pas de SMS au client, état « en cours ».
    expect(smsVers(client)).toHaveLength(0);
    expect((await banc.outil('etat_mission', appel, { mission_id: missionId })).etat).toBe(
      'en_cours',
    );

    const jeton = jetonDans(sollicitation);
    const fiche = await banc.app.inject({
      method: 'GET',
      url: `/m/${jeton}`,
      headers: { accept: 'application/json' },
    });
    expect(fiche.json()).toMatchObject({
      etat: 'en_attente',
      mission: { commune: 'Chambéry', coordonnees: null, taux_commission: '10' },
    });
    expect(fiche.body).not.toContain('06 39 55 55 55');
    expect(fiche.body).not.toContain('rue de la Paix');
    expect(fiche.body).not.toContain('client@exemple.invalid');
    const html = await banc.app.inject({ method: 'GET', url: `/m/${jeton}` });
    expect(html.headers['content-type']).toContain('text/html');
    expect(html.body).toContain('Accepter la mission');
    expect(html.body).not.toContain('rue de la Paix');

    // Acceptation.
    expect((await repondre(jeton, 'accepter')).etat).toBe('acceptee');
    const mission = await banc.bdd.mission.findUniqueOrThrow({
      where: { id: missionId },
      include: { rendez_vous: true, commission: true, evenements: { orderBy: { cree_le: 'asc' } } },
    });
    expect(mission.statut).toBe('acceptee');
    expect(mission.rendez_vous).toMatchObject({
      entreprise_id: p1.entreprise_id,
      artisan_id: p1.artisan_id,
      statut: 'confirme',
    });
    expect(mission.commission).toMatchObject({
      statut: 'prevue',
      apporteur_id: a.entreprise_id,
      partenaire_id: p1.entreprise_id,
    });
    expect(mission.commission?.taux.toString()).toBe('10');
    expect(mission.evenements.map((e) => e.type)).toEqual(['lancee', 'proposee', 'acceptee']);
    expect(
      await banc.bdd.evenementAgendaLocal.count({ where: { artisan_id: p1.artisan_id } }),
    ).toBe(1);

    expect(smsVers(client)).toHaveLength(1);
    expect(smsVers(client)[0]).toContain('prise en charge par Partenaire Un');
    expect(smsVers(a.mobile).at(-1)).toContain('acceptée par Partenaire Un');
    const coordonnees = smsVers(p1.mobile).at(-1) ?? '';
    expect(coordonnees).toContain('M. Client 06 39 20 00 01');
    expect(coordonnees).toContain('12 rue de la Paix');

    const etat = await banc.outil('etat_mission', appel, { mission_id: missionId });
    expect(etat.etat).toBe('acceptee');
    expect(etat.donnees).toMatchObject({ partenaire: 'Partenaire Un' });

    // Double clic : toujours une seule acceptation, un seul RDV, une seule commission.
    const second = await repondre(jeton, 'accepter');
    expect(second.etat).toBe('acceptee');
    expect(await banc.bdd.rendezVous.count({ where: { entreprise_id: p1.entreprise_id } })).toBe(1);
    expect(await banc.bdd.commission.count({ where: { mission_id: missionId } })).toBe(1);
    expect(smsVers(client)).toHaveLength(1);

    const apres = await banc.app.inject({
      method: 'GET',
      url: `/m/${jeton}`,
      headers: { accept: 'application/json' },
    });
    expect(apres.json()).toMatchObject({
      mission: { coordonnees: { nom: 'M. Client', telephone: client } },
    });

    const fin = await banc.finAppel({ call_id: appel.call_id, transcription: 'client : …' });
    expect(fin.corps).toMatchObject({ issue: 'mission' });
  });

  it('annule toute la réservation locale si la transaction de mission échoue puis accepte au rejeu', async () => {
    const { a, p1 } = await creerReseau();
    const client = '+33639200003';
    const mission = await lancer(await appelComplet(a, client));
    const missionId = mission.donnees['mission_id'] as string;
    const jeton = jetonDans(smsVers(p1.mobile)[0]);
    // Provoque un échec SQL déterministe à la dernière étape, après la création du RDV.
    const obstacle = await banc.bdd.commission.create({
      data: {
        mission_id: missionId,
        apporteur_id: a.entreprise_id,
        partenaire_id: p1.entreprise_id,
        taux: 10,
      },
    });
    const tentative = await banc.app.inject({
      method: 'POST',
      url: `/m/${jeton}/accepter`,
      headers: { accept: 'application/json' },
    });
    expect(tentative.statusCode).toBe(500);
    expect(await banc.bdd.mission.findUniqueOrThrow({ where: { id: missionId } })).toMatchObject({
      statut: 'proposee',
      rendez_vous_id: null,
    });
    expect(
      await banc.bdd.rendezVous.count({ where: { artisan_id: p1.artisan_id, statut: 'confirme' } }),
    ).toBe(0);
    expect(
      await banc.bdd.evenementAgendaLocal.count({ where: { artisan_id: p1.artisan_id } }),
    ).toBe(0);
    expect(smsVers(client)).toHaveLength(0);
    await banc.bdd.commission.delete({ where: { id: obstacle.id } });
    expect((await repondre(jeton, 'accepter')).etat).toBe('acceptee');
    expect((await repondre(jeton, 'accepter')).etat).toBe('acceptee');
    expect(
      await banc.bdd.rendezVous.count({ where: { artisan_id: p1.artisan_id, statut: 'confirme' } }),
    ).toBe(1);
    expect(
      await banc.bdd.evenementAgendaLocal.count({ where: { artisan_id: p1.artisan_id } }),
    ).toBe(1);
    expect(smsVers(client)).toHaveLength(1);
  });

  it('deux acceptations simultanées : une seule aboutit', async () => {
    const { a, p1 } = await creerReseau();
    await lancer(await appelComplet(a, '+33639200002'));
    const jeton = jetonDans(smsVers(p1.mobile)[0]);
    const [x, y] = await Promise.all([repondre(jeton, 'accepter'), repondre(jeton, 'accepter')]);
    expect([x.etat, y.etat]).toEqual(['acceptee', 'acceptee']);
    expect(await banc.bdd.rendezVous.count({ where: { entreprise_id: p1.entreprise_id } })).toBe(1);
    expect(
      await banc.bdd.sollicitation.count({
        where: { entreprise_partenaire_id: p1.entreprise_id, reponse: 'acceptee' },
      }),
    ).toBe(1);
  });
});

describe('refus, expiration, échec (tâches 3.07 et 3.08)', () => {
  it('enregistre la panne du SMS de proposition, envoie le courriel et poursuit après expiration', async () => {
    const { a, p1, p2 } = await creerReseau();
    const client = '+33639200015';
    const appel = await appelComplet(a, client);
    banc.deps.sms.enPanne = true;
    try {
      const r = await lancer(appel);
      const missionId = r.donnees['mission_id'] as string;
      const messages = await banc.bdd.notification.findMany({
        where: { mission_id: missionId, modele: 'sollicitation_mission' },
      });
      expect(messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ canal: 'sms', destinataire: p1.mobile, statut: 'echec' }),
          expect.objectContaining({ canal: 'email', statut: 'envoyee' }),
        ]),
      );
      expect(smsVers(p1.mobile)).toHaveLength(0);
      banc.deps.sms.enPanne = false;
      banc.temps.avancer({ minutes: 16 });
      await traiterEcheancesMissions(banc.deps);
      expect(smsVers(p2.mobile)).toHaveLength(1);
      expect(smsVers(client)).toHaveLength(0);
      expect(
        await banc.bdd.rendezVous.count({ where: { demande: { mission: { id: missionId } } } }),
      ).toBe(0);
    } finally {
      banc.deps.sms.enPanne = false;
      banc.temps.regler('2026-11-12T09:00');
    }
  });
  it('refus → partenaire suivant ; expiration → échec final avec SMS au client et à l’apporteur', async () => {
    const { a, p1, p2 } = await creerReseau();
    const client = '+33639200011';
    const appel = await appelComplet(a, client);
    const r = await lancer(appel);
    const missionId = r.donnees['mission_id'] as string;

    expect((await repondre(jetonDans(smsVers(p1.mobile)[0]), 'refuser')).etat).toBe('refusee');
    expect(smsVers(p2.mobile)).toHaveLength(1);
    const sollicitations = await banc.bdd.sollicitation.findMany({
      where: { mission_id: missionId },
      orderBy: { rang: 'asc' },
    });
    expect(sollicitations.map((s) => [s.rang, s.reponse])).toEqual([
      [1, 'refusee'],
      [2, 'en_attente'],
    ]);

    // P2 ne répond pas : rien ne bouge avant la fin du délai de 15 minutes.
    banc.temps.avancer({ minutes: 14 });
    await traiterEcheancesMissions(banc.deps);
    expect((await banc.bdd.mission.findUniqueOrThrow({ where: { id: missionId } })).statut).toBe(
      'proposee',
    );

    banc.temps.avancer({ minutes: 2 });
    await traiterEcheancesMissions(banc.deps);
    const mission = await banc.bdd.mission.findUniqueOrThrow({
      where: { id: missionId },
      include: { demande: true, evenements: { orderBy: { cree_le: 'asc' } } },
    });
    expect(mission.statut).toBe('echec');
    expect(mission.demande.statut).toBe('a_rappeler');
    expect(mission.evenements.map((e) => e.type)).toEqual([
      'lancee',
      'proposee',
      'refusee',
      'proposee',
      'expiree',
      'echec',
    ]);
    expect(smsVers(client)).toEqual([
      'Aucun artisan n’est disponible sur ce créneau. Plomberie Apporteur vous recontacte rapidement.',
    ]);
    expect(smsVers(a.mobile).at(-1)).toContain('Aucun partenaire disponible');
    expect((await banc.outil('etat_mission', appel, { mission_id: missionId })).etat).toBe('echec');

    // Réponse tardive par le lien : refusée, aucun RDV.
    expect((await repondre(jetonDans(smsVers(p2.mobile)[0]), 'accepter')).etat).toBe('expiree');
    expect(await banc.bdd.rendezVous.count({ where: { entreprise_id: p2.entreprise_id } })).toBe(0);
    banc.temps.regler('2026-11-12T09:00');
  });

  it('test 9 : créneau du partenaire pris entre-temps → retour en recherche, partenaire suivant', async () => {
    const { a, p1, p2 } = await creerReseau();
    const r = await lancer(await appelComplet(a, '+33639200012'));
    // Entre la proposition et le clic, le partenaire a pris un autre rendez-vous sur ce créneau.
    await banc.bdd.evenementAgendaLocal.create({
      data: {
        artisan_id: p1.artisan_id,
        debut: new Date('2026-11-12T09:00:00Z'),
        fin: new Date('2026-11-12T10:00:00Z'),
        titre: 'Autre client',
      },
    });
    expect((await repondre(jetonDans(smsVers(p1.mobile)[0]), 'accepter')).etat).toBe(
      'creneau_indisponible',
    );
    expect(await banc.bdd.rendezVous.count({ where: { entreprise_id: p1.entreprise_id } })).toBe(0);
    expect(
      await banc.bdd.commission.count({ where: { mission_id: r.donnees['mission_id'] as string } }),
    ).toBe(0);
    expect(smsVers(p2.mobile)).toHaveLength(1);
  });

  it('la nuit, une mission non urgente attend 7 h ; une urgence part tout de suite (délai 5 min)', async () => {
    const { a, p1 } = await creerReseau();
    banc.temps.regler('2026-11-12T22:30');
    await lancer(await appelComplet(a, '+33639200013'));
    expect(smsVers(p1.mobile)).toHaveLength(0);
    banc.temps.regler('2026-11-13T06:59');
    await traiterEcheancesMissions(banc.deps);
    expect(smsVers(p1.mobile)).toHaveLength(0);
    banc.temps.regler('2026-11-13T07:00');
    await traiterEcheancesMissions(banc.deps);
    expect(smsVers(p1.mobile)).toHaveLength(1);
    expect(smsVers(p1.mobile)[0]).toContain('Répondez avant 07h15');

    const autre = await creerReseau();
    banc.temps.regler('2026-11-12T23:00');
    const urgent = await lancer(
      await appelComplet(autre.a, '+33639200014', 'Ça inonde la cuisine, l’eau coule en continu'),
    );
    expect(urgent.donnees['delai_estime_min']).toBe(5);
    expect(smsVers(autre.p1.mobile)[0]).toMatch(/^URGENT - Mission proposée/);
    expect(smsVers(autre.p1.mobile)[0]).toContain('Répondez avant 23h05');
    banc.temps.regler('2026-11-12T09:00');
  });
});

describe('réseau simultané', () => {
  it('répartit trois appels concurrents sans dépasser deux propositions par partenaire', async () => {
    const { a, p1, p2 } = await creerReseau();
    const clients = ['+33639200041', '+33639200042', '+33639200043'];
    const appels = await Promise.all(clients.map((client) => appelComplet(a, client)));
    const missions = await Promise.all(appels.map(lancer));
    expect(missions.map((m) => m.etat)).toEqual(clients.map(() => 'recherche_lancee'));
    expect(new Set(missions.map((m) => m.donnees['mission_id'])).size).toBe(3);
    expect(smsVers(p1.mobile)).toHaveLength(2);
    expect(smsVers(p2.mobile)).toHaveLength(1);
    expect(clients.flatMap(smsVers)).toHaveLength(0);
    expect(await banc.bdd.commission.count({ where: { apporteur_id: a.entreprise_id } })).toBe(0);
  });

  it('attribue le créneau disputé une fois et suit la seconde mission après deux refus', async () => {
    const { a, p1, p2 } = await creerReseau();
    async function ajouter(nom: string, priorite: number, taux: number) {
      const artisan = await banc.entreprise({ raison_sociale: nom, accepte_missions: true });
      await banc.bdd.partenariat.create({
        data: {
          apporteur_id: a.entreprise_id,
          partenaire_id: artisan.entreprise_id,
          taux_commission: taux,
          statut: 'actif',
          priorite,
        },
      });
      return artisan;
    }
    const p3 = await ajouter('Troisième entreprise', 3, 8);
    const p4 = await ajouter('Quatrième entreprise', 4, 12.5);
    const clients = ['+33639200044', '+33639200045'];
    const appels = await Promise.all(clients.map((client) => appelComplet(a, client)));
    const missions = await Promise.all(appels.map(lancer));
    const ids = missions.map((m) => m.donnees['mission_id'] as string);
    const propositions = await banc.bdd.sollicitation.findMany({
      where: { mission_id: { in: ids }, entreprise_partenaire_id: p1.entreprise_id },
    });
    expect(propositions).toHaveLength(2);
    expect(new Set(propositions.map((s) => s.creneau_debut.getTime())).size).toBe(1);
    const reponses = await Promise.all(
      smsVers(p1.mobile).map((sms) => repondre(jetonDans(sms), 'accepter')),
    );
    expect(reponses.map((r) => r.etat).sort()).toEqual(['acceptee', 'creneau_indisponible']);
    const gagnante = await banc.bdd.mission.findFirstOrThrow({
      where: { id: { in: ids }, statut: 'acceptee' },
    });
    const suivante = await banc.bdd.mission.findFirstOrThrow({
      where: { id: { in: ids }, statut: 'proposee' },
    });
    const premierClient = appels[ids.indexOf(gagnante.id)]?.appelant;
    const secondClient = appels[ids.indexOf(suivante.id)]?.appelant;
    if (!premierClient || !secondClient) throw new Error('Une mission a perdu son appel d’origine');
    expect(smsVers(premierClient)).toHaveLength(1);
    for (const partenaire of [p2, p3]) {
      expect(smsVers(partenaire.mobile)).toHaveLength(1);
      expect((await repondre(jetonDans(smsVers(partenaire.mobile)[0]), 'refuser')).etat).toBe(
        'refusee',
      );
      expect(smsVers(secondClient)).toHaveLength(0);
      expect(
        await banc.bdd.mission.findUniqueOrThrow({
          where: { id: suivante.id },
          include: { commission: true },
        }),
      ).toMatchObject({ rendez_vous_id: null, commission: null });
    }
    expect(smsVers(p4.mobile)[0]).toContain('12.5 %');
    expect((await repondre(jetonDans(smsVers(p4.mobile)[0]), 'accepter')).etat).toBe('acceptee');
    for (const [mission, artisan, client, taux, montant] of [
      [gagnante, p1, premierClient, '10', '20'],
      [suivante, p4, secondClient, '12.5', '25'],
    ] as const) {
      const rdv = await banc.bdd.rendezVous.findMany({ where: { demande_id: mission.demande_id } });
      expect(rdv).toHaveLength(1);
      const [reservation] = rdv;
      if (!reservation) throw new Error('Rendez-vous manquant');
      expect(reservation).toMatchObject({ artisan_id: artisan.artisan_id, statut: 'confirme' });
      expect(smsVers(client)).toHaveLength(1);
      expect(
        await declarerIntervention(banc.deps, artisan.entreprise_id, reservation.id, {
          statut: 'realisee',
          montant_ht: '200',
          paye: true,
        }),
      ).toMatchObject({ ok: true });
      const commission = await banc.bdd.commission.findUniqueOrThrow({
        where: { mission_id: mission.id },
      });
      expect(commission).toMatchObject({
        apporteur_id: a.entreprise_id,
        partenaire_id: artisan.entreprise_id,
        statut: 'due',
      });
      expect(commission.taux.toString()).toBe(taux);
      expect(commission.montant_eur?.toString()).toBe(montant);
    }
  });
});

describe('qui peut être sollicité (filtres F1 à F7 sur de vraies données)', () => {
  it('écarte un partenaire bloqué, suspendu, hors zone, sans la spécialité ou qui refuse les missions', async () => {
    const { a, p1, p2 } = await creerReseau();
    await banc.bdd.partenariat.updateMany({
      where: { partenaire_id: p1.entreprise_id },
      data: { bloque: true },
    });
    await banc.bdd.partenariat.updateMany({
      where: { partenaire_id: p2.entreprise_id },
      data: { statut: 'suspendu' },
    });
    const cas: Parameters<Banc['entreprise']>[0][] = [
      { communes: ['74010'], centre: { latitude: 45.8992, longitude: 6.1294, rayon_km: 5 } },
      { categories: ['devis'] },
      { accepte_missions: false },
    ];
    for (const options of cas) {
      const p = await banc.entreprise({ accepte_missions: true, ...options });
      await banc.bdd.partenariat.create({
        data: {
          apporteur_id: a.entreprise_id,
          partenaire_id: p.entreprise_id,
          taux_commission: 8,
          statut: 'actif',
        },
      });
    }
    const appel = await appelComplet(a, '+33639200021');
    const dispo = await banc.outil('verifier_disponibilite', appel);
    expect(dispo.donnees['partenaire_possible']).toBe(false);
    const r = await lancer(appel);
    expect(r.etat).toBe('aucun_partenaire');
    expect(r.message_agent).toContain('prends votre message');
    expect(await banc.bdd.mission.count({ where: { entreprise_id: a.entreprise_id } })).toBe(0);
    expect(
      await banc.bdd.sollicitation.count({
        where: { mission: { entreprise_id: a.entreprise_id } },
      }),
    ).toBe(0);
  });

  it('en urgence, ignore un partenaire qui n’accepte pas les urgences', async () => {
    const { a, p1, p2 } = await creerReseau();
    await banc.bdd.artisan.update({
      where: { id: p1.artisan_id },
      data: { accepte_urgences: false },
    });
    await lancer(await appelComplet(a, '+33639200022', 'Ça inonde, l’eau coule en continu'));
    expect(smsVers(p1.mobile)).toHaveLength(0);
    expect(smsVers(p2.mobile)).toHaveLength(1);
  });

  it('isolation : une entreprise ne peut pas lire la mission d’une autre', async () => {
    const { a } = await creerReseau();
    const etrangere = await banc.entreprise();
    const r = await lancer(await appelComplet(a, '+33639200023'));
    const vu = await banc.outil(
      'etat_mission',
      { call_id: idAppel(), numero: etrangere.numero },
      { mission_id: r.donnees['mission_id'] },
    );
    expect(vu.etat).toBe('introuvable');
    const faux = await banc.app.inject({
      method: 'GET',
      url: '/m/jeton-invente.signature',
      headers: { accept: 'application/json' },
    });
    expect(faux.statusCode).toBe(404);
  });
});

describe('partenariats (tâches 3.01 et 3.02)', () => {
  it('retrouve une entreprise inscrite par numéro et attend son accord avant de lui transmettre une mission', async () => {
    const a = await banc.entreprise({
      communes: ['74010'],
      centre: { latitude: 45.8992, longitude: 6.1294, rayon_km: 5 },
    });
    const b = await banc.entreprise({ accepte_missions: true });
    const invitation = await inviterPartenaire(banc.bdd, a.entreprise_id, {
      contact: b.mobile,
      taux_commission: 10,
    });
    expect(invitation.ok).toBe(true);
    if (!invitation.ok) return;
    expect(invitation.valeur.partenaire_id).toBe(b.entreprise_id);
    const appel = await appelComplet(a, '+33639200035');
    expect((await lancer(appel)).etat).toBe('aucun_partenaire');
    expect(smsVers(b.mobile)).toHaveLength(0);
    await repondreInvitation(banc.deps, b.entreprise_id, invitation.valeur.id, 'accepter');
    expect((await lancer(appel)).etat).toBe('recherche_lancee');
    expect(smsVers(b.mobile)).toHaveLength(1);
    expect((await lancer(appel)).etat).toBe('en_cours');
    expect(smsVers(b.mobile)).toHaveLength(1);
  });
  it('refuse la réservation avec des conditions modifiées et encore non acceptées', async () => {
    const { a, p1, p2 } = await creerReseau();
    const client = '+33639200024';
    await lancer(await appelComplet(a, client));
    const ancienLien = jetonDans(smsVers(p1.mobile)[0]);
    const p = await banc.bdd.partenariat.findFirstOrThrow({
      where: { partenaire_id: p1.entreprise_id },
    });
    expect(
      (await modifierPartenariat(banc.bdd, a.entreprise_id, p.id, { taux_commission: 15 })).ok,
    ).toBe(true);
    expect((await repondre(ancienLien, 'accepter')).etat).toBe('annulee');
    expect(smsVers(client)).toHaveLength(0);
    expect(await banc.bdd.rendezVous.count({ where: { artisan_id: p1.artisan_id } })).toBe(0);
    expect(smsVers(p2.mobile)).toHaveLength(1);
    expect(await repondreInvitation(banc.deps, p1.entreprise_id, p.id, 'refuser')).toMatchObject({
      ok: true,
      valeur: { statut: 'refuse' },
    });
  });
  it('invitation → acceptation → partenariat actif', async () => {
    const a = await banc.entreprise();
    const b = await banc.entreprise({ email: 'contact-b-3.02@test.invalid' });
    const invitation = await inviterPartenaire(banc.bdd, a.entreprise_id, {
      contact: 'Contact-B-3.02@test.invalid',
      taux_commission: 12.5,
      priorite: 2,
    });
    expect(invitation.ok).toBe(true);
    if (!invitation.ok) return;
    expect(invitation.valeur).toMatchObject({
      statut: 'invite',
      partenaire_id: b.entreprise_id,
      priorite: 2,
    });

    // Seule l'entreprise invitée peut accepter.
    const parApporteur = await repondreInvitation(
      banc.deps,
      a.entreprise_id,
      invitation.valeur.id,
      'accepter',
    );
    expect(parApporteur).toEqual({ ok: false, raison: 'introuvable' });
    const acceptee = await repondreInvitation(
      banc.deps,
      b.entreprise_id,
      invitation.valeur.id,
      'accepter',
    );
    expect(acceptee.ok && acceptee.valeur.statut).toBe('actif');
    expect(acceptee.ok && acceptee.valeur.accepte_le).not.toBeNull();

    const doublon = await inviterPartenaire(banc.bdd, a.entreprise_id, {
      contact: b.mobile,
      taux_commission: 10,
    });
    expect(doublon).toEqual({ ok: false, raison: 'deja_partenaire' });
  });

  it('refuse : entreprise inconnue, soi-même, taux aberrant', async () => {
    const a = await banc.entreprise();
    const inviter = (contact: string, taux = 10) =>
      inviterPartenaire(banc.bdd, a.entreprise_id, { contact, taux_commission: taux });
    expect(await inviter('personne@nulle-part.invalid')).toEqual({
      ok: false,
      raison: 'entreprise_inconnue',
    });
    expect(await inviter(a.mobile)).toEqual({ ok: false, raison: 'soi_meme' });
    expect(await inviter(a.mobile, 80)).toEqual({ ok: false, raison: 'taux_invalide' });
  });

  it('un nouveau taux doit être accepté par le partenaire ; suspension et reprise', async () => {
    const { a, p1 } = await creerReseau();
    const p = await banc.bdd.partenariat.findFirstOrThrow({
      where: { partenaire_id: p1.entreprise_id },
    });
    const priorite = await modifierPartenariat(banc.bdd, a.entreprise_id, p.id, { priorite: 4 });
    expect(priorite.ok && priorite.valeur).toMatchObject({ priorite: 4, statut: 'actif' });
    const taux = await modifierPartenariat(banc.bdd, a.entreprise_id, p.id, {
      taux_commission: 15,
    });
    expect(taux.ok && taux.valeur.statut).toBe('invite');
    expect((await modifierPartenariat(banc.bdd, p1.entreprise_id, p.id, { priorite: 1 })).ok).toBe(
      false,
    );
    await repondreInvitation(banc.deps, p1.entreprise_id, p.id, 'accepter');
    const suspendu = await changerSuspension(banc.bdd, p1.entreprise_id, p.id, 'suspendre');
    expect(suspendu.ok && suspendu.valeur.statut).toBe('suspendu');
    const repris = await changerSuspension(banc.bdd, a.entreprise_id, p.id, 'reprendre');
    expect(repris.ok && repris.valeur.statut).toBe('actif');
  });

  it('contraintes en base : pas de partenariat avec soi-même, pas de doublon', async () => {
    const a = await banc.entreprise();
    const b = await banc.entreprise();
    const creer = (apporteur: string, partenaire: string) =>
      banc.bdd.partenariat.create({
        data: { apporteur_id: apporteur, partenaire_id: partenaire, taux_commission: 10 },
      });
    await expect(creer(a.entreprise_id, a.entreprise_id)).rejects.toThrow();
    await creer(a.entreprise_id, b.entreprise_id);
    await expect(creer(a.entreprise_id, b.entreprise_id)).rejects.toThrow();
  });
});

describe('commission (tâche 3.10)', () => {
  async function missionAcceptee(): Promise<{ r: Reseau; rdvId: string; commissionId: string }> {
    const r = await creerReseau();
    const lancee = await lancer(
      await appelComplet(r.a, `+336392${String(Math.floor(Math.random() * 90000) + 10000)}`),
    );
    await repondre(jetonDans(smsVers(r.p1.mobile)[0]), 'accepter');
    const mission = await banc.bdd.mission.findUniqueOrThrow({
      where: { id: lancee.donnees['mission_id'] as string },
      include: { commission: true },
    });
    return { r, rdvId: mission.rendez_vous_id ?? '', commissionId: mission.commission?.id ?? '' };
  }

  it('prévue → due à la déclaration « réalisée + payée » → payée par saisie de l’apporteur', async () => {
    const { r, rdvId, commissionId } = await missionAcceptee();

    // Seul le partenaire (qui a réalisé le RDV) peut déclarer l'intervention.
    const parApporteur = await declarerIntervention(banc.deps, r.a.entreprise_id, rdvId, {
      statut: 'realisee',
    });
    expect(parApporteur).toEqual({ ok: false, raison: 'introuvable' });

    const sansPaiement = await declarerIntervention(banc.deps, r.p1.entreprise_id, rdvId, {
      statut: 'realisee',
      montant_ht: '255,50',
    });
    expect(sansPaiement.ok && sansPaiement.valeur.commission?.statut).toBe('prevue');

    const payee = await declarerIntervention(banc.deps, r.p1.entreprise_id, rdvId, {
      statut: 'realisee',
      montant_ht: '255,50',
      paye: true,
    });
    expect(payee.ok).toBe(true);
    if (!payee.ok) return;
    expect(payee.valeur.commission?.statut).toBe('due');
    // 10 % de 255,50 € = 25,55 €.
    expect(payee.valeur.commission?.montant_eur?.toString()).toBe('25.55');
    const mission = await banc.bdd.mission.findFirstOrThrow({ where: { rendez_vous_id: rdvId } });
    expect(mission.statut).toBe('realisee');

    // Le partenaire ne peut pas déclarer la commission « payée » à la place de l'apporteur.
    expect(await marquerCommissionPayee(banc.deps, r.p1.entreprise_id, commissionId)).toEqual({
      ok: false,
      raison: 'introuvable',
    });
    const reglee = await marquerCommissionPayee(banc.deps, r.a.entreprise_id, commissionId);
    expect(reglee.ok && reglee.valeur.statut).toBe('payee');
    expect(await marquerCommissionPayee(banc.deps, r.a.entreprise_id, commissionId)).toEqual({
      ok: false,
      raison: 'transition_interdite',
    });
  });

  it('intervention non réalisée → mission et commission annulées ; montant invalide refusé', async () => {
    const { r, rdvId } = await missionAcceptee();
    const invalide = await declarerIntervention(banc.deps, r.p1.entreprise_id, rdvId, {
      statut: 'realisee',
      montant_ht: '-5',
    });
    expect(invalide).toEqual({ ok: false, raison: 'montant_invalide' });
    const annulee = await declarerIntervention(banc.deps, r.p1.entreprise_id, rdvId, {
      statut: 'non_realisee',
    });
    expect(annulee.ok && annulee.valeur.commission?.statut).toBe('annulee');
    const mission = await banc.bdd.mission.findFirstOrThrow({ where: { rendez_vous_id: rdvId } });
    expect(mission.statut).toBe('annulee');
  });
});
