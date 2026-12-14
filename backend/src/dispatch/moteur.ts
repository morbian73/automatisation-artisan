// Moteur de dispatch : cycle de vie d'une mission (docs/MOTEUR_DISPATCH.md §6 à §9).
//   recherche → proposee → acceptee            (le partenaire accepte, créneau encore libre)
//   proposee  → recherche                      (refus, délai dépassé, créneau pris entre-temps)
//   recherche → echec                          (plus de candidat, trop de tentatives, délai global)
// Garde-fous : verrou par mission (une seule transition à la fois), une seule acceptation,
// réservation réelle du créneau chez le partenaire, journal de toutes les transitions.
import { createHmac, randomUUID } from 'node:crypto';

import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';

import { enJson } from '../bdd/client.ts';
import { libelleOral, type Intervalle } from '../calendrier/creneaux.ts';
import { lockRequest, reserverCreneau } from '../calendrier/service.ts';
import { estMobileFrancais } from '../commun/telephone.ts';
import type { Dependances } from '../dependances.ts';
import type { Demande, Prisma } from '../generated/prisma/client.ts';
import {
  smsMissionAccepteeApporteur,
  smsMissionAccepteeClient,
  smsMissionAccepteePartenaire,
  smsMissionEchecApporteur,
  smsMissionEchecClient,
  smsSollicitation,
} from '../notifications/modeles.ts';
import { envoyerNotification } from '../notifications/service.ts';
import { hacherJeton, secretsEgaux } from '../securite/jetons.ts';
import { masquerTelephonesDansTexte } from '../securite/masquage.ts';
import { dateEnvoi, delaiReponseMin, echeanceGlobale, maxPartenaires } from './delais.ts';
import {
  candidatsOrdonnes,
  parametresDispatch,
  parisDepuisDate,
  type LieuIntervention,
  type PreferencesMission,
} from './reseau.ts';

type Tx = Prisma.TransactionClient;
const OPTIONS_TX = { timeout: 30_000, maxWait: 30_000 };

/** Verrou par mission : une seule transition à la fois (relâché en fin de transaction). */
async function verrouiller(tx: Tx, missionId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`mission:${missionId}`}, 0))`;
}

async function journaliser(
  tx: Tx,
  missionId: string,
  type: string,
  de: string | null,
  vers: string | null,
  details: Record<string, unknown> = {},
): Promise<void> {
  await tx.missionEvenement.create({
    data: {
      mission_id: missionId,
      type,
      de_statut: de,
      vers_statut: vers,
      details: enJson(details),
    },
  });
}

/** Jeton du lien de mission : identifiant de la sollicitation + signature (HMAC). */
export function jetonSollicitation(sollicitationId: string, secret: string): string {
  const signature = createHmac('sha256', secret).update(sollicitationId).digest('base64url');
  return `${sollicitationId}.${signature}`;
}

function lieuDe(demande: Demande): LieuIntervention | null {
  if (demande.code_insee === null) return null;
  return {
    codeInsee: demande.code_insee,
    ...(demande.latitude !== null && demande.longitude !== null
      ? { position: { latitude: demande.latitude, longitude: demande.longitude } }
      : {}),
  };
}

const creneauDe = (s: { creneau_debut: Date; creneau_fin: Date }): Intervalle => ({
  debut: parisDepuisDate(s.creneau_debut),
  fin: parisDepuisDate(s.creneau_fin),
});

// ───────────────────────────── Lancement ─────────────────────────────

export interface LancementMission {
  entrepriseId: string;
  demande: Demande;
  categorieId: string;
  categorieCode: string;
  urgence: boolean;
  preferences?: PreferencesMission | undefined;
  dateMin?: DateTime | undefined;
  dateMax?: DateTime | undefined;
}

export type ResultatLancement =
  | { etat: 'deja_reserve' }
  | { etat: 'recherche_lancee'; missionId: string; delaiEstimeMin: number }
  | { etat: 'aucun_partenaire' };

export async function lancerMission(
  deps: Dependances,
  l: LancementMission,
): Promise<ResultatLancement> {
  const maintenant = deps.horloge();
  const lieu = lieuDe(l.demande);
  if (lieu === null) return { etat: 'aucun_partenaire' };

  // Mission déjà lancée pour cette demande (outil rejoué) : on renvoie la même.
  const existante = await deps.bdd.mission.findUnique({ where: { demande_id: l.demande.id } });
  const params = parametresDispatch(deps.config);
  if (existante !== null) {
    return {
      etat: 'recherche_lancee',
      missionId: existante.id,
      delaiEstimeMin: existante.urgence
        ? params.delaiReponseUrgenceMin
        : params.delaiReponseStandardMin,
    };
  }

  const fenetreDebut = l.urgence ? maintenant : (l.dateMin ?? maintenant);
  const fenetreFin = l.urgence
    ? maintenant.plus({ days: 2 })
    : (l.dateMax ?? fenetreDebut.plus({ days: 14 }));

  // Aucun candidat dès le départ : on ne crée pas de mission, l'agent prendra un message.
  const candidats = await candidatsOrdonnes(deps, {
    entrepriseId: l.entrepriseId,
    categorieId: l.categorieId,
    categorieCode: l.categorieCode,
    urgence: l.urgence,
    lieu,
    fenetreDebut,
    fenetreFin,
    preferences: l.preferences,
    maintenant,
  });
  const premier = candidats[0];
  if (premier === undefined) return { etat: 'aucun_partenaire' };

  const envoi = dateEnvoi(maintenant, l.urgence, params);
  const mission = await deps.bdd.$transaction(async (tx) => {
    const request = await lockRequest(tx, l.demande.id);
    if (request.mission) return request.mission;
    if (request.rendez_vous.length > 0) return null;
    const creee = await tx.mission.create({
      data: {
        entreprise_id: l.entrepriseId,
        demande_id: l.demande.id,
        categorie_id: l.categorieId,
        urgence: l.urgence,
        fenetre_debut: fenetreDebut.toJSDate(),
        fenetre_fin: fenetreFin.toJSDate(),
        preferences: l.preferences === undefined ? {} : enJson(l.preferences),
        lancee_le: maintenant.toJSDate(),
        echeance_le: echeanceGlobale(envoi, l.urgence, params).toJSDate(),
      },
    });
    await tx.demande.update({
      where: { id: l.demande.id },
      data: { statut: 'transmise', consentement_transmission: true },
    });
    await journaliser(tx, creee.id, 'lancee', null, 'recherche', { urgence: l.urgence });
    return creee;
  });

  if (!mission) return { etat: 'deja_reserve' };
  await avancerMission(deps, mission.id);
  return {
    etat: 'recherche_lancee',
    missionId: mission.id,
    delaiEstimeMin: delaiReponseMin(l.urgence, premier.creneau.debut, maintenant, params),
  };
}

// ───────────────────────────── Passage au candidat suivant ─────────────────────────────

/** Propose la mission au meilleur candidat restant, ou la clôt en échec. */
export async function avancerMission(deps: Dependances, missionId: string): Promise<void> {
  const params = parametresDispatch(deps.config);
  const maintenant = deps.horloge();

  const suite = await deps.bdd.$transaction(async (tx) => {
    await verrouiller(tx, missionId);
    const mission = await tx.mission.findUnique({
      where: { id: missionId },
      include: { demande: true, categorie: true, sollicitations: true },
    });
    if (mission === null || mission.statut !== 'recherche') return null;

    const echec = async (raison: string): Promise<{ type: 'echec' }> => {
      await tx.mission.update({
        where: { id: missionId },
        data: { statut: 'echec', terminee_le: maintenant.toJSDate() },
      });
      await tx.demande.update({
        where: { id: mission.demande_id },
        data: { statut: 'a_rappeler' },
      });
      await journaliser(tx, missionId, 'echec', 'recherche', 'echec', { raison });
      return { type: 'echec' };
    };

    const lieu = lieuDe(mission.demande);
    if (lieu === null) return echec('adresse_inconnue');
    if (maintenant.toMillis() >= mission.echeance_le.getTime())
      return echec('delai_global_depasse');
    if (mission.sollicitations.length >= maxPartenaires(mission.urgence, params)) {
      return echec('nombre_maximal_de_partenaires');
    }

    const debutFenetre = parisDepuisDate(mission.fenetre_debut);
    const candidats = await candidatsOrdonnes(
      { ...deps, bdd: tx },
      {
        entrepriseId: mission.entreprise_id,
        missionId,
        categorieId: mission.categorie_id,
        categorieCode: mission.categorie.code,
        urgence: mission.urgence,
        lieu,
        fenetreDebut: debutFenetre.toMillis() > maintenant.toMillis() ? debutFenetre : maintenant,
        fenetreFin: parisDepuisDate(mission.fenetre_fin),
        preferences: (mission.preferences ?? undefined) as PreferencesMission | undefined,
        maintenant,
      },
    );
    if (candidats.length === 0) return echec('aucun_candidat');
    // Deux missions distinctes peuvent avoir classé les mêmes entreprises en parallèle.
    // Verrouiller dans un ordre commun, puis recompter après les insertions concurrentes.
    const ids = candidats.map((c) => c.candidat.entrepriseId);
    await tx.$queryRaw`SELECT id FROM entreprises WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR NO KEY UPDATE`;
    const enAttente = await tx.sollicitation.groupBy({
      by: ['entreprise_partenaire_id'],
      where: { entreprise_partenaire_id: { in: ids }, reponse: 'en_attente' },
      _count: { _all: true },
    });
    const charges = new Map(enAttente.map((s) => [s.entreprise_partenaire_id, s._count._all]));
    const choisi = candidats.find(
      (c) => (charges.get(c.candidat.entrepriseId) ?? 0) < params.maxSollicitationsSimultanees,
    );
    if (choisi === undefined) return echec('aucun_candidat');

    const id = randomUUID();
    const envoi = dateEnvoi(maintenant, mission.urgence, params);
    const delai = delaiReponseMin(mission.urgence, choisi.creneau.debut, maintenant, params);
    await tx.sollicitation.create({
      data: {
        id,
        mission_id: missionId,
        partenariat_id: choisi.partenariat.id,
        entreprise_partenaire_id: choisi.candidat.entrepriseId,
        artisan_id: choisi.candidat.artisanId,
        rang: mission.sollicitations.length + 1,
        creneau_debut: choisi.creneau.debut.toJSDate(),
        creneau_fin: choisi.creneau.fin.toJSDate(),
        envoi_le: envoi.toJSDate(),
        expire_le: envoi.plus({ minutes: delai }).toJSDate(),
        jeton_hash: hacherJeton(jetonSollicitation(id, deps.config.JETON_MISSION_SECRET)),
      },
    });
    await tx.mission.update({ where: { id: missionId }, data: { statut: 'proposee' } });
    await journaliser(tx, missionId, 'proposee', 'recherche', 'proposee', {
      sollicitation_id: id,
      rang: mission.sollicitations.length + 1,
      entreprise_partenaire_id: choisi.candidat.entrepriseId,
    });
    return { type: 'sollicitation' as const, id };
  }, OPTIONS_TX);

  if (suite === null) return;
  if (suite.type === 'echec') await notifierEchec(deps, missionId);
  else await envoyerSollicitation(deps, suite.id);
}

/** Envoie le SMS de proposition au partenaire (si l'heure d'envoi est arrivée). */
export async function envoyerSollicitation(
  deps: Dependances,
  sollicitationId: string,
): Promise<void> {
  const maintenant = deps.horloge();
  const s = await deps.bdd.sollicitation.findUnique({
    where: { id: sollicitationId },
    include: {
      artisan: true,
      partenariat: true,
      mission: { include: { demande: true, categorie: true, entreprise: true } },
    },
  });
  if (s === null || s.reponse !== 'en_attente' || s.envoyee_le !== null) return;
  if (s.envoi_le.getTime() > maintenant.toMillis()) return; // plage de silence : on attend 7 h

  const lien = `${deps.config.API_URL.replace(/\/$/, '')}/m/${jetonSollicitation(s.id, deps.config.JETON_MISSION_SECRET)}`;
  const contenu = smsSollicitation({
    apporteur: s.mission.entreprise.raison_sociale,
    categorie: s.mission.categorie.nom,
    commune: s.mission.demande.commune ?? 'commune non précisée',
    codePostal: s.mission.demande.code_postal,
    creneau: libelleOral(creneauDe(s)),
    urgence: s.mission.urgence,
    tauxCommission: s.partenariat.taux_commission.toString(),
    repondreAvant: parisDepuisDate(s.expire_le).toFormat("HH'h'mm"),
    lien,
  });
  const commun = {
    entreprise_id: s.mission.entreprise_id,
    modele: 'sollicitation_mission',
    contenu,
    mission_id: s.mission_id,
    maintenant,
  };
  await envoyerNotification(deps, {
    ...commun,
    canal: 'sms',
    destinataire: s.artisan.telephone_mobile,
    cle_idempotence: `sollicitation:${s.id}:sms`,
  });
  if (s.artisan.email !== null) {
    await envoyerNotification(deps, {
      ...commun,
      canal: 'email',
      destinataire: s.artisan.email,
      sujet: `${s.mission.urgence ? '[URGENT] ' : ''}Mission proposée par ${s.mission.entreprise.raison_sociale}`,
      cle_idempotence: `sollicitation:${s.id}:email`,
    });
  }
  await deps.bdd.sollicitation.update({
    where: { id: s.id },
    data: { envoyee_le: maintenant.toJSDate() },
  });
}

async function notifierEchec(deps: Dependances, missionId: string): Promise<void> {
  const maintenant = deps.horloge();
  const mission = await deps.bdd.mission.findUniqueOrThrow({
    where: { id: missionId },
    include: {
      categorie: true,
      demande: { include: { client: true } },
      entreprise: { include: { artisans: { where: { actif: true, supprime_le: null } } } },
    },
  });
  const telephone = mission.demande.client?.telephone ?? null;
  if (telephone !== null && estMobileFrancais(telephone)) {
    await envoyerNotification(deps, {
      entreprise_id: mission.entreprise_id,
      canal: 'sms',
      destinataire: telephone,
      modele: 'mission_echec_client',
      contenu: smsMissionEchecClient({ apporteur: mission.entreprise.raison_sociale }),
      cle_idempotence: `mission-echec-client:${mission.id}`,
      mission_id: mission.id,
      maintenant,
    });
  }
  for (const artisan of mission.entreprise.artisans) {
    await envoyerNotification(deps, {
      entreprise_id: mission.entreprise_id,
      canal: 'sms',
      destinataire: artisan.telephone_mobile,
      modele: 'mission_echec_apporteur',
      contenu: smsMissionEchecApporteur({
        telephoneClient: telephone,
        categorie: mission.categorie.nom,
      }),
      cle_idempotence: `mission-echec-apporteur:${mission.id}:${artisan.id}`,
      mission_id: mission.id,
      maintenant,
    });
  }
}

// ───────────────────────────── Réponse du partenaire ─────────────────────────────

export type ResultatReponse =
  | { etat: 'introuvable' | 'expire' | 'refusee' | 'annulee' | 'creneau_indisponible' }
  | { etat: 'deja_repondu'; reponse: string }
  | { etat: 'acceptee'; rendez_vous_id: string };

async function trouverSollicitation(deps: Dependances, jeton: string): Promise<string | null> {
  const [id] = jeton.split('.');
  if (id === undefined || id.length > 60) return null;
  if (!secretsEgaux(jeton, jetonSollicitation(id, deps.config.JETON_MISSION_SECRET))) return null;
  const s = await deps.bdd.sollicitation.findUnique({ where: { jeton_hash: hacherJeton(jeton) } });
  return s?.id ?? null;
}

export async function repondreSollicitation(
  deps: Dependances,
  jeton: string,
  action: 'accepter' | 'refuser',
  motif?: string,
): Promise<ResultatReponse> {
  const id = await trouverSollicitation(deps, jeton);
  if (id === null) return { etat: 'introuvable' };
  const apercu = await deps.bdd.sollicitation.findUniqueOrThrow({ where: { id } });
  const missionId = apercu.mission_id;
  const maintenant = deps.horloge();

  const resultat = await deps.bdd.$transaction(async (tx): Promise<ResultatReponse> => {
    await verrouiller(tx, missionId);
    // Stabilise les conditions contractuelles jusqu'à la fin de la réservation.
    await tx.$queryRaw`SELECT id FROM partenariats WHERE id = ${apercu.partenariat_id}::uuid FOR SHARE`;
    const s = await tx.sollicitation.findUniqueOrThrow({
      where: { id },
      include: { mission: { include: { demande: true, categorie: true } }, partenariat: true },
    });
    if (s.reponse !== 'en_attente') return { etat: 'deja_repondu', reponse: s.reponse };

    const clore = async (
      reponse: 'refusee' | 'expiree' | 'annulee',
      motifRefus: string | null,
    ): Promise<void> => {
      await tx.sollicitation.update({
        where: { id },
        data: { reponse, motif_refus: motifRefus, repondu_le: maintenant.toJSDate() },
      });
      await tx.mission.update({ where: { id: missionId }, data: { statut: 'recherche' } });
      await journaliser(tx, missionId, reponse, 'proposee', 'recherche', {
        sollicitation_id: id,
        motif: motifRefus,
      });
    };

    if (maintenant.toMillis() >= s.expire_le.getTime()) {
      await clore('expiree', null);
      return { etat: 'expire' };
    }
    if (action === 'refuser') {
      await clore('refusee', motif ?? null);
      return { etat: 'refusee' };
    }
    if (s.partenariat.statut !== 'actif' || s.partenariat.bloque) {
      await clore('annulee', 'partenariat_inactif');
      return { etat: 'annulee' };
    }

    // Acceptation : le créneau est réellement réservé chez le partenaire (verrou + revérification
    // de son agenda + contrainte EXCLUDE). S'il a été pris entre-temps, retour en recherche.
    const reservation = await reserverCreneau(
      deps,
      {
        entrepriseId: s.entreprise_partenaire_id,
        artisanId: s.artisan_id,
        debut: parisDepuisDate(s.creneau_debut),
        fin: parisDepuisDate(s.creneau_fin),
        demandeId: s.mission.demande_id,
        missionId,
        clientId: s.mission.demande.client_id ?? undefined,
        adresse: s.mission.demande.adresse ?? undefined,
        titre: `Mission partenaire — ${s.mission.categorie.nom}`,
      },
      tx,
    );
    if (!reservation.ok) {
      await clore('annulee', reservation.raison);
      return { etat: 'creneau_indisponible' };
    }

    await tx.sollicitation.update({
      where: { id },
      data: { reponse: 'acceptee', repondu_le: maintenant.toJSDate() },
    });
    await tx.mission.update({
      where: { id: missionId },
      data: {
        statut: 'acceptee',
        partenariat_id: s.partenariat_id,
        rendez_vous_id: reservation.rendezVous.id,
      },
    });
    // Commission « prévue » : simple suivi, aucun paiement automatique.
    await tx.commission.create({
      data: {
        mission_id: missionId,
        apporteur_id: s.mission.entreprise_id,
        partenaire_id: s.entreprise_partenaire_id,
        taux: s.partenariat.taux_commission,
      },
    });
    await journaliser(tx, missionId, 'acceptee', 'proposee', 'acceptee', {
      sollicitation_id: id,
      rendez_vous_id: reservation.rendezVous.id,
      taux_commission: s.partenariat.taux_commission.toString(),
    });
    return { etat: 'acceptee', rendez_vous_id: reservation.rendezVous.id };
  }, OPTIONS_TX);

  if (resultat.etat === 'acceptee') await notifierAcceptation(deps, id);
  if (['refusee', 'expire', 'annulee', 'creneau_indisponible'].includes(resultat.etat)) {
    await avancerMission(deps, missionId);
  }
  return resultat;
}

async function notifierAcceptation(deps: Dependances, sollicitationId: string): Promise<void> {
  const maintenant = deps.horloge();
  const s = await deps.bdd.sollicitation.findUniqueOrThrow({
    where: { id: sollicitationId },
    include: {
      artisan: { include: { entreprise: true } },
      partenariat: true,
      mission: {
        include: {
          demande: { include: { client: true } },
          entreprise: { include: { artisans: { where: { actif: true, supprime_le: null } } } },
        },
      },
    },
  });
  const creneau = libelleOral(creneauDe(s));
  const client = s.mission.demande.client;
  const commun = { entreprise_id: s.mission.entreprise_id, mission_id: s.mission_id, maintenant };

  if (client !== null && estMobileFrancais(client.telephone)) {
    await envoyerNotification(deps, {
      ...commun,
      canal: 'sms',
      destinataire: client.telephone,
      modele: 'mission_acceptee_client',
      contenu: smsMissionAccepteeClient({
        apporteur: s.mission.entreprise.raison_sociale,
        partenaire: s.artisan.entreprise.raison_sociale,
        creneau,
      }),
      cle_idempotence: `mission-acceptee-client:${s.mission_id}`,
    });
  }
  for (const artisan of s.mission.entreprise.artisans) {
    await envoyerNotification(deps, {
      ...commun,
      canal: 'sms',
      destinataire: artisan.telephone_mobile,
      modele: 'mission_acceptee_apporteur',
      contenu: smsMissionAccepteeApporteur({
        partenaire: s.artisan.entreprise.raison_sociale,
        creneau,
        tauxCommission: s.partenariat.taux_commission.toString(),
      }),
      cle_idempotence: `mission-acceptee-apporteur:${s.mission_id}:${artisan.id}`,
    });
  }
  // Coordonnées complètes du client : révélées au partenaire seulement maintenant (RGPD).
  await envoyerNotification(deps, {
    ...commun,
    canal: 'sms',
    destinataire: s.artisan.telephone_mobile,
    modele: 'mission_acceptee_partenaire',
    contenu: smsMissionAccepteePartenaire({
      creneau,
      nomClient: client?.nom ?? null,
      telephoneClient: client?.telephone ?? null,
      adresse: s.mission.demande.adresse,
      description: s.mission.demande.description,
    }),
    cle_idempotence: `mission-acceptee-partenaire:${s.mission_id}`,
  });
}

// ───────────────────────────── Fiche de mission (page du partenaire) ─────────────────────────────

export interface FicheMission {
  reponse: string;
  expiree: boolean;
  apporteur: string;
  categorie: string;
  commune: string | null;
  code_postal: string | null;
  creneau: string;
  urgence: boolean;
  description: string | null;
  taux_commission: string;
  repondre_avant: string;
  /** Présent uniquement après acceptation. */
  coordonnees: { nom: string | null; telephone: string | null; adresse: string | null } | null;
}

/** Fiche MINIMISÉE : ni nom, ni rue, ni téléphone du client avant l'acceptation. */
export async function lireFicheMission(
  deps: Dependances,
  jeton: string,
): Promise<FicheMission | null> {
  const id = await trouverSollicitation(deps, jeton);
  if (id === null) return null;
  const s = await deps.bdd.sollicitation.findUniqueOrThrow({
    where: { id },
    include: {
      partenariat: true,
      mission: {
        include: { demande: { include: { client: true } }, categorie: true, entreprise: true },
      },
    },
  });
  const demande = s.mission.demande;
  const acceptee = s.reponse === 'acceptee';
  return {
    reponse: s.reponse,
    expiree: s.reponse === 'en_attente' && deps.horloge().toMillis() >= s.expire_le.getTime(),
    apporteur: s.mission.entreprise.raison_sociale,
    categorie: s.mission.categorie.nom,
    commune: demande.commune,
    code_postal: demande.code_postal,
    creneau: libelleOral(creneauDe(s)),
    urgence: s.mission.urgence,
    description:
      acceptee && demande.description !== null
        ? masquerTelephonesDansTexte(demande.description)
        : null,
    taux_commission: s.partenariat.taux_commission.toString(),
    repondre_avant: DateTime.fromJSDate(s.expire_le, { zone: FUSEAU_HORAIRE }).toFormat(
      "dd/LL 'à' HH'h'mm",
    ),
    coordonnees: acceptee
      ? {
          nom: demande.client?.nom ?? null,
          telephone: demande.client?.telephone ?? null,
          adresse: demande.adresse,
        }
      : null,
  };
}

// ───────────────────────────── Échéances (planificateur) ─────────────────────────────

export interface BilanMissions {
  envoyees: number;
  expirees: number;
  relancees: number;
}

/** À appeler régulièrement : envois différés, délais dépassés, missions à relancer. */
export async function traiterEcheancesMissions(deps: Dependances): Promise<BilanMissions> {
  const maintenant = deps.horloge().toJSDate();
  const bilan: BilanMissions = { envoyees: 0, expirees: 0, relancees: 0 };

  // 1. Sollicitations dont l'heure d'envoi est arrivée (fin de la plage de silence).
  const aEnvoyer = await deps.bdd.sollicitation.findMany({
    where: { reponse: 'en_attente', envoyee_le: null, envoi_le: { lte: maintenant } },
    select: { id: true },
  });
  for (const s of aEnvoyer) {
    await envoyerSollicitation(deps, s.id);
    bilan.envoyees += 1;
  }

  // 2. Sollicitations restées sans réponse : expiration, puis candidat suivant.
  const expirees = await deps.bdd.sollicitation.findMany({
    where: { reponse: 'en_attente', expire_le: { lte: maintenant } },
    select: { id: true, mission_id: true },
  });
  for (const s of expirees) {
    const faite = await deps.bdd.$transaction(async (tx) => {
      await verrouiller(tx, s.mission_id);
      const actuelle = await tx.sollicitation.findUniqueOrThrow({ where: { id: s.id } });
      if (actuelle.reponse !== 'en_attente') return false;
      await tx.sollicitation.update({
        where: { id: s.id },
        data: { reponse: 'expiree', repondu_le: maintenant },
      });
      await tx.mission.update({ where: { id: s.mission_id }, data: { statut: 'recherche' } });
      await journaliser(tx, s.mission_id, 'expiree', 'proposee', 'recherche', {
        sollicitation_id: s.id,
      });
      return true;
    }, OPTIONS_TX);
    if (faite) bilan.expirees += 1;
  }

  // 3. Missions en recherche (après expiration, ou restées en plan après un redémarrage).
  const enRecherche = await deps.bdd.mission.findMany({
    where: { statut: 'recherche' },
    select: { id: true },
  });
  for (const m of enRecherche) {
    await avancerMission(deps, m.id);
    bilan.relancees += 1;
  }
  return bilan;
}
