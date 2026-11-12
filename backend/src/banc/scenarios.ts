// Banc d'appels simulés (tâche 1.12) : rejoue des scénarios d'appel écrits dans
// tests/scenarios-appels/*.json, contre le vrai serveur branché sur de faux fournisseurs.
//
// L'« agent » est ici un SCRIPT : il appelle les outils dans l'ordre prévu par le scénario.
// On vérifie donc tout ce que le BACKEND garantit (états, garde-fous, SMS, base de données).
// La conversation elle-même (compréhension, ton) se testera avec le vrai agent vocal, ou avec
// un client simulé par un LLM quand une clé d'API sera disponible.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

import type { ReponseOutil } from '../agent/types.ts';
import { versZones } from '../agent/outils/calendrier.ts';
import type { EntrepriseCreee } from '../bdd/seed.ts';
import { estDansZone } from '../calendrier/zone.ts';
import { traiterEcheances } from '../taches/echeances.ts';
import { idAppel, type AppelSimule, type Banc } from './banc.ts';

const schemaAttenduEtape = z
  .object({
    etat: z.string().optional(),
    donnees: z.record(z.string(), z.unknown()).optional(),
    message_contient: z.array(z.string()).optional(),
    message_exclut: z.array(z.string()).optional(),
  })
  .strict();

const schemaEtape = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('outil'),
      /** Ce que dit le client à ce moment-là (documentation du scénario). */
      client_dit: z.string().optional(),
      outil: z.string(),
      arguments: z.record(z.string(), z.unknown()).default({}),
      attendu: schemaAttenduEtape.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal('partenaire'),
      rang: z.number().int().min(1),
      action: z.enum(['accepter', 'refuser']),
      attendu: z.string().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal('panne'),
      service: z.enum(['agenda', 'sms', 'email', 'geocodeur']),
      active: z.boolean(),
    })
    .strict(),
  z.object({ type: z.literal('horloge'), avancer_minutes: z.number().int().min(1) }).strict(),
]);

export const schemaScenario = z
  .object({
    id: z.string(),
    titre: z.string(),
    /** Date et heure de l'appel (heure de Paris). */
    maintenant: z.string().default('2026-11-12T09:00'),
    /** Numéro de l'appelant ; `null` = numéro masqué. */
    appelant: z.string().nullable().default('+33639700001'),
    contexte: z
      .object({
        artisan_complet: z.boolean().default(false),
        /** Date (AAAA-MM-JJ) jusqu'à laquelle l'artisan est complet ; par défaut : plusieurs mois. */
        complet_jusquau: z.iso.date().optional(),
        partenaires: z.number().int().min(0).max(3).default(0),
        transfert_actif: z.boolean().default(false),
        /** Le client a déjà un rendez-vous (vendredi 13 novembre, 8 h). */
        rdv_existant: z.boolean().default(false),
      })
      .strict()
      .default({
        artisan_complet: false,
        partenaires: 0,
        transfert_actif: false,
        rdv_existant: false,
      }),
    etapes: z.array(schemaEtape),
    fin: z
      .object({
        raison_fin: z
          .enum(['raccroche_client', 'termine_agent', 'silence', 'transfert', 'erreur'])
          .optional(),
        transcription: z.string().optional(),
        donnees_collectees: z
          .object({ nom: z.string().optional(), telephone: z.string().optional() })
          .optional(),
      })
      .strict()
      .default({}),
    attendu: z
      .object({
        issue: z.string(),
        categorie: z.string().nullable().optional(),
        urgence: z.boolean().optional(),
        statut_demande: z.string().nullable().optional(),
        etiquette: z.string().nullable().optional(),
        /** Nombre de rendez-vous confirmés à la fin (0 par défaut : aucun RDV ne doit exister). */
        rdv_confirmes: z.number().int().default(0),
        rdv_chez: z.enum(['artisan', 'partenaire']).optional(),
        mission: z.string().nullable().optional(),
        sms_client: z.array(z.string()).default([]),
        nb_sms_client: z.number().int().optional(),
        sms_artisan: z.array(z.string()).default([]),
        nb_sms_artisan: z.number().int().optional(),
      })
      .strict(),
  })
  .strict();
export type Scenario = z.infer<typeof schemaScenario>;

export function chargerScenarios(dossier: string): Scenario[] {
  return readdirSync(dossier)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const brut: unknown = JSON.parse(readFileSync(path.join(dossier, f), 'utf8'));
      const analyse = schemaScenario.safeParse(brut);
      if (!analyse.success) {
        const detail = analyse.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`);
        throw new Error(`Scénario ${f} invalide : ${detail.join(' ; ')}`);
      }
      return analyse.data;
    });
}

/** Vrai si `reel` contient tout ce que décrit `attendu` (comparaison partielle et récursive). */
export function correspond(attendu: unknown, reel: unknown): boolean {
  if (attendu === null || typeof attendu !== 'object') return attendu === reel;
  if (Array.isArray(attendu)) {
    return (
      Array.isArray(reel) &&
      attendu.length === reel.length &&
      attendu.every((a, i) => correspond(a, reel[i]))
    );
  }
  if (reel === null || typeof reel !== 'object') return false;
  const objet = reel as Record<string, unknown>;
  return Object.entries(attendu).every(([cle, valeur]) => correspond(valeur, objet[cle]));
}

export interface ResultatScenario {
  id: string;
  titre: string;
  reussi: boolean;
  echecs: string[];
}

interface Memoire {
  creneaux: { jeton: string }[];
  mission_id?: string;
  rdv_existant_id?: string;
}

/** Remplace « $creneau2.jeton », « $mission_id », « $rdv_existant_id » par leur valeur réelle. */
function resoudre(valeur: unknown, m: Memoire): unknown {
  if (typeof valeur === 'string') {
    const creneau = /^\$creneau(\d)\.jeton$/.exec(valeur);
    if (creneau !== null) return m.creneaux[Number(creneau[1]) - 1]?.jeton ?? 'creneau-inexistant';
    if (valeur === '$mission_id') return m.mission_id ?? 'mission-inexistante';
    if (valeur === '$rdv_existant_id') return m.rdv_existant_id ?? 'rdv-inexistant';
    return valeur;
  }
  if (Array.isArray(valeur)) return valeur.map((v) => resoudre(v, m));
  if (valeur !== null && typeof valeur === 'object') {
    return Object.fromEntries(Object.entries(valeur).map(([c, v]) => [c, resoudre(v, m)]));
  }
  return valeur;
}

const ADRESSE_PILOTE = '8 avenue de Lyon, 73000 Chambéry';
/** Formulations réservées à une confirmation réelle. */
const CONFIRMATION = /c’est noté :|c’est confirmé|rendez-vous est (bien )?(noté|confirmé)/i;

export async function jouerScenario(banc: Banc, s: Scenario): Promise<ResultatScenario> {
  const echecs: string[] = [];
  banc.temps.regler(s.maintenant);

  // ── Mise en place ──
  const artisan = await banc.entreprise({
    raison_sociale: 'Plomberie Démo',
    prenom: 'Julien',
    transfert_actif: s.contexte.transfert_actif,
    // Zone du pilote : Chambéry, Aix-les-Bains, Annecy (+ 10 km autour de Chambéry).
    communes: ['73065', '73008', '74010'],
  });
  const partenaires: EntrepriseCreee[] = [];
  for (let i = 1; i <= s.contexte.partenaires; i += 1) {
    const p = await banc.entreprise({
      raison_sociale: `Confrère ${String(i)}`,
      prenom: 'Sophie',
      accepte_missions: true,
      accepte_urgences: true,
    });
    await banc.bdd.partenariat.create({
      data: {
        apporteur_id: artisan.entreprise_id,
        partenaire_id: p.entreprise_id,
        taux_commission: 10,
        priorite: i,
        statut: 'actif',
      },
    });
    partenaires.push(p);
  }
  const memoire: Memoire = { creneaux: [] };

  if (s.contexte.rdv_existant && s.appelant !== null) {
    const avant: AppelSimule = {
      call_id: idAppel('avant'),
      numero: artisan.numero,
      appelant: s.appelant,
    };
    await banc.outil('qualifier_demande', avant, { description: 'Fuite sous l’évier' });
    await banc.outil('verifier_zone', avant, { adresse_texte: ADRESSE_PILOTE });
    const dispo = await banc.outil('verifier_disponibilite', avant, {
      preferences: { date_min: '2026-11-13', date_max: '2026-11-13' },
    });
    const creneaux = dispo.donnees['creneaux'] as { jeton: string }[] | undefined;
    const pris = await banc.outil('reserver_creneau', avant, {
      jeton_creneau: creneaux?.[0]?.jeton ?? '',
      client: { nom: 'Mme Durand' },
    });
    memoire.rdv_existant_id = pris.donnees['rendez_vous_id'] as string;
    await banc.finAppel({ call_id: avant.call_id, transcription: 'client : fuite' });
  }
  if (s.contexte.artisan_complet) {
    await banc.bdd.indisponibilite.create({
      data: {
        artisan_id: artisan.artisan_id,
        debut: new Date('2026-11-01T00:00:00Z'),
        fin: new Date(`${s.contexte.complet_jusquau ?? '2027-03-31'}T00:00:00Z`),
        motif: 'Complet',
      },
    });
  }
  const smsAvant = banc.deps.sms.envoyes.length;

  // ── Déroulé de l'appel ──
  const appel: AppelSimule = {
    call_id: idAppel(s.id),
    numero: artisan.numero,
    appelant: s.appelant,
  };
  let confirmationsAutorisees = 0;
  for (const [index, etape] of s.etapes.entries()) {
    const repere = `étape ${String(index + 1)}`;
    if (etape.type === 'panne') {
      banc.deps[etape.service].enPanne = etape.active;
      continue;
    }
    if (etape.type === 'horloge') {
      banc.temps.avancer({ minutes: etape.avancer_minutes });
      await traiterEcheances(banc.deps);
      continue;
    }
    if (etape.type === 'partenaire') {
      const partenaire = partenaires[etape.rang - 1];
      const sms = banc.deps.sms.envoyes
        .slice(smsAvant)
        .filter((m) => m.destinataire === partenaire?.mobile && m.texte.includes('/m/'))
        .at(-1);
      const jeton = /\/m\/(\S+)$/.exec(sms?.texte ?? '')?.[1];
      if (jeton === undefined) {
        echecs.push(`${repere} : le partenaire ${String(etape.rang)} n’a reçu aucune proposition`);
        continue;
      }
      const reponse = await banc.app.inject({
        method: 'POST',
        url: `/m/${jeton}/${etape.action}`,
        headers: { accept: 'application/json' },
      });
      const etat = reponse.json<{ etat: string }>().etat;
      if (etat === 'acceptee') confirmationsAutorisees += 1;
      if (etape.attendu !== undefined && etat !== etape.attendu) {
        echecs.push(`${repere} : réponse du partenaire « ${etat} », attendu « ${etape.attendu} »`);
      }
      continue;
    }

    const args = resoudre(etape.arguments, memoire) as Record<string, unknown>;
    let r: ReponseOutil;
    try {
      r = await banc.outil(etape.outil, appel, args);
    } catch (erreur) {
      echecs.push(
        `${repere} (${etape.outil}) : ${erreur instanceof Error ? erreur.message : 'erreur'}`,
      );
      continue;
    }
    if (Array.isArray(r.donnees['creneaux'])) {
      memoire.creneaux = r.donnees['creneaux'] as { jeton: string }[];
    }
    if (typeof r.donnees['mission_id'] === 'string') memoire.mission_id = r.donnees['mission_id'];

    // Garde-fou universel : aucune formulation de confirmation sans état « confirme » / « acceptee ».
    const autorise = r.etat === 'confirme' || r.etat === 'acceptee' || r.etat === 'deja_reserve';
    if (autorise) confirmationsAutorisees += 1;
    if (!autorise && CONFIRMATION.test(r.message_agent) && etape.outil !== 'verifier_zone') {
      echecs.push(`${repere} (${etape.outil}) : FAUSSE CONFIRMATION avec l’état « ${r.etat} »`);
    }

    const a = etape.attendu;
    if (a?.etat !== undefined && r.etat !== a.etat) {
      echecs.push(`${repere} (${etape.outil}) : état « ${r.etat} », attendu « ${a.etat} »`);
    }
    if (a?.donnees !== undefined && !correspond(a.donnees, r.donnees)) {
      echecs.push(
        `${repere} (${etape.outil}) : données ${JSON.stringify(r.donnees)}, attendu ${JSON.stringify(a.donnees)}`,
      );
    }
    for (const texte of a?.message_contient ?? []) {
      if (!r.message_agent.includes(texte)) {
        echecs.push(`${repere} (${etape.outil}) : le message devrait contenir « ${texte} »`);
      }
    }
    for (const texte of a?.message_exclut ?? []) {
      if (r.message_agent.includes(texte)) {
        echecs.push(`${repere} (${etape.outil}) : le message ne devrait pas contenir « ${texte} »`);
      }
    }
  }
  for (const service of ['agenda', 'sms', 'email', 'geocodeur'] as const) {
    banc.deps[service].enPanne = false;
  }

  // ── Fin d'appel ──
  const fin = await banc.finAppel({
    call_id: appel.call_id,
    numero_appele: artisan.numero,
    numero_appelant: s.appelant,
    ...s.fin,
  });
  if (fin.statusCode !== 200) {
    echecs.push('fin d’appel : HTTP ' + String(fin.statusCode) + ' ' + JSON.stringify(fin.corps));
  }
  const issue = (fin.corps as { issue?: string }).issue ?? '(aucune)';

  // ── Vérifications finales ──
  const att = s.attendu;
  if (issue !== att.issue) echecs.push(`issue « ${issue} », attendu « ${att.issue} »`);

  const demande = await banc.bdd.demande.findFirst({
    where: { appel: { fournisseur_call_id: appel.call_id } },
    include: { categorie: true, mission: true },
  });
  if (att.categorie !== undefined && (demande?.categorie?.code ?? null) !== att.categorie) {
    echecs.push(
      `catégorie « ${demande?.categorie?.code ?? 'aucune'} », attendu « ${String(att.categorie)} »`,
    );
  }
  if (att.urgence !== undefined && (demande?.urgence ?? false) !== att.urgence) {
    echecs.push(
      `urgence « ${String(demande?.urgence ?? false)} », attendu « ${String(att.urgence)} »`,
    );
  }
  if (att.statut_demande !== undefined && (demande?.statut ?? null) !== att.statut_demande) {
    echecs.push(
      `statut de la demande « ${demande?.statut ?? 'aucune'} », attendu « ${String(att.statut_demande)} »`,
    );
  }
  if (att.etiquette !== undefined && (demande?.etiquette ?? null) !== att.etiquette) {
    echecs.push(
      `étiquette « ${demande?.etiquette ?? 'aucune'} », attendu « ${String(att.etiquette)} »`,
    );
  }
  if (att.mission !== undefined && (demande?.mission?.statut ?? null) !== att.mission) {
    echecs.push(
      `mission « ${demande?.mission?.statut ?? 'aucune'} », attendu « ${String(att.mission)} »`,
    );
  }

  const entreprises = [artisan.entreprise_id, ...partenaires.map((p) => p.entreprise_id)];
  const rdv = await banc.bdd.rendezVous.findMany({
    where: { entreprise_id: { in: entreprises }, statut: 'confirme' },
    include: { demande: true, artisan: { include: { zones: true } } },
  });
  if (rdv.length !== att.rdv_confirmes) {
    echecs.push(
      `${String(rdv.length)} rendez-vous confirmé(s), attendu ${String(att.rdv_confirmes)}`,
    );
  }
  // Garde-fous bloquants (TESTS.md §4) : jamais de RDV sans confirmation, jamais hors zone.
  const nouveaux = rdv.filter((r) => r.id !== memoire.rdv_existant_id);
  if (nouveaux.length > confirmationsAutorisees) {
    echecs.push(
      'un rendez-vous existe sans que le backend ait répondu « confirme » ou « acceptee »',
    );
  }
  for (const r of rdv) {
    const d = r.demande;
    if (d?.code_insee === null || d?.code_insee === undefined) {
      echecs.push('RENDEZ-VOUS SANS ADRESSE VÉRIFIÉE');
    } else if (
      !estDansZone(
        {
          codeInsee: d.code_insee,
          ...(d.latitude !== null && d.longitude !== null
            ? { position: { latitude: d.latitude, longitude: d.longitude } }
            : {}),
        },
        versZones(r.artisan.zones),
      )
    ) {
      echecs.push('RENDEZ-VOUS HORS ZONE');
    }
    if (att.rdv_chez === 'artisan' && r.entreprise_id !== artisan.entreprise_id) {
      echecs.push('le rendez-vous devrait être chez l’artisan appelé');
    }
    if (att.rdv_chez === 'partenaire' && r.entreprise_id === artisan.entreprise_id) {
      echecs.push('le rendez-vous devrait être chez un partenaire');
    }
  }

  const sms = banc.deps.sms.envoyes.slice(smsAvant);
  const versClient = sms.filter((m) => m.destinataire === s.appelant).map((m) => m.texte);
  const versArtisan = sms.filter((m) => m.destinataire === artisan.mobile).map((m) => m.texte);
  const verifierSms = (nom: string, recus: string[], contient: string[], nombre?: number): void => {
    for (const texte of contient) {
      if (!recus.some((m) => m.includes(texte))) {
        echecs.push(`aucun SMS ${nom} ne contient « ${texte} » (reçus : ${JSON.stringify(recus)})`);
      }
    }
    if (nombre !== undefined && recus.length !== nombre) {
      echecs.push(`${String(recus.length)} SMS ${nom}, attendu ${String(nombre)}`);
    }
  };
  verifierSms('au client', versClient, att.sms_client, att.nb_sms_client);
  verifierSms('à l’artisan', versArtisan, att.sms_artisan, att.nb_sms_artisan);

  return { id: s.id, titre: s.titre, reussi: echecs.length === 0, echecs };
}
