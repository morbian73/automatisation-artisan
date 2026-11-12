// Connexion au tableau de bord par « lien magique » : pas de mot de passe à retenir ni à voler.
// 1. L'utilisateur saisit son e-mail → il reçoit un lien valable 15 minutes, à usage unique.
// 2. Il clique → une session de 30 jours est ouverte (cookie httpOnly).
// En base, on ne garde que le HASH des jetons : une fuite de la base ne permet pas de se connecter.
// Décision prise en mode autonome (ADR 0014) : implémentation minimale « maison » au lieu de
// Better Auth, à réévaluer avec le fondateur.
import type { DateTime } from 'luxon';

import type { Dependances } from '../dependances.ts';
import type { RoleUtilisateur } from '../generated/prisma/client.ts';
import { emailLienMagique } from '../notifications/modeles.ts';
import { envoyerNotification } from '../notifications/service.ts';
import { genererJetonAleatoire, hacherJeton } from '../securite/jetons.ts';

export const DUREE_LIEN_MIN = 15;
export const DUREE_SESSION_JOURS = 30;
export const NOM_COOKIE = 'session';

export interface UtilisateurConnecte {
  id: string;
  entreprise_id: string;
  email: string;
  nom: string | null;
  role: RoleUtilisateur;
}

type DepsAuth = Pick<Dependances, 'bdd' | 'horloge' | 'sms' | 'email' | 'config'>;

/**
 * Envoie un lien de connexion si l'e-mail correspond à un compte actif.
 * Ne dit JAMAIS si le compte existe (sinon on pourrait deviner qui est client).
 */
export async function demanderLienMagique(deps: DepsAuth, emailSaisi: string): Promise<void> {
  const maintenant = deps.horloge();
  const utilisateur = await deps.bdd.utilisateur.findUnique({
    where: { email: emailSaisi.trim().toLowerCase() },
  });
  if (utilisateur === null || !utilisateur.actif) return;

  const jeton = genererJetonAleatoire();
  const lien = await deps.bdd.lienConnexion.create({
    data: {
      utilisateur_id: utilisateur.id,
      jeton_hash: hacherJeton(jeton),
      expire_le: maintenant.plus({ minutes: DUREE_LIEN_MIN }).toJSDate(),
    },
  });
  const message = emailLienMagique({
    lien: `${deps.config.API_URL.replace(/\/$/, '')}/auth/callback?jeton=${jeton}`,
    minutes: DUREE_LIEN_MIN,
  });
  await envoyerNotification(deps, {
    entreprise_id: utilisateur.entreprise_id,
    canal: 'email',
    destinataire: utilisateur.email,
    modele: 'lien_magique',
    sujet: message.sujet,
    contenu: message.texte,
    cle_idempotence: `lien-magique:${lien.id}`,
    maintenant,
  });
}

/** Valide un lien magique (une seule fois) et ouvre une session. Renvoie le jeton de session. */
export async function ouvrirSession(deps: DepsAuth, jeton: string): Promise<string | null> {
  const maintenant = deps.horloge();
  // Mise à jour conditionnelle : deux clics simultanés ne peuvent pas utiliser le lien deux fois.
  const utilises = await deps.bdd.lienConnexion.updateMany({
    where: {
      jeton_hash: hacherJeton(jeton),
      utilise_le: null,
      expire_le: { gt: maintenant.toJSDate() },
    },
    data: { utilise_le: maintenant.toJSDate() },
  });
  if (utilises.count !== 1) return null;

  const lien = await deps.bdd.lienConnexion.findUniqueOrThrow({
    where: { jeton_hash: hacherJeton(jeton) },
    include: { utilisateur: true },
  });
  if (!lien.utilisateur.actif) return null;

  const jetonSession = genererJetonAleatoire();
  await deps.bdd.session.create({
    data: {
      utilisateur_id: lien.utilisateur_id,
      jeton_hash: hacherJeton(jetonSession),
      expire_le: maintenant.plus({ days: DUREE_SESSION_JOURS }).toJSDate(),
    },
  });
  await deps.bdd.utilisateur.update({
    where: { id: lien.utilisateur_id },
    data: { derniere_connexion_le: maintenant.toJSDate() },
  });
  await deps.bdd.journalAudit.create({
    data: {
      entreprise_id: lien.utilisateur.entreprise_id,
      utilisateur_id: lien.utilisateur_id,
      action: 'connexion',
    },
  });
  return jetonSession;
}

export async function utilisateurDeSession(
  deps: Pick<Dependances, 'bdd'>,
  jetonSession: string | undefined,
  maintenant: DateTime,
): Promise<UtilisateurConnecte | null> {
  if (jetonSession === undefined || jetonSession === '') return null;
  const session = await deps.bdd.session.findUnique({
    where: { jeton_hash: hacherJeton(jetonSession) },
    include: { utilisateur: true },
  });
  if (session === null || session.expire_le.getTime() <= maintenant.toMillis()) return null;
  const u = session.utilisateur;
  if (!u.actif) return null;
  return { id: u.id, entreprise_id: u.entreprise_id, email: u.email, nom: u.nom, role: u.role };
}

export async function fermerSession(
  deps: Pick<Dependances, 'bdd'>,
  jetonSession: string | undefined,
): Promise<void> {
  if (jetonSession === undefined || jetonSession === '') return;
  await deps.bdd.session.deleteMany({ where: { jeton_hash: hacherJeton(jetonSession) } });
}

/** Lit un cookie dans l'en-tête « Cookie » (évite d'ajouter une dépendance pour si peu). */
export function lireCookie(entete: string | undefined, nom: string): string | undefined {
  if (entete === undefined) return undefined;
  for (const morceau of entete.split(';')) {
    const [cle, ...valeur] = morceau.trim().split('=');
    if (cle === nom) return decodeURIComponent(valeur.join('='));
  }
  return undefined;
}

export function cookieDeSession(jeton: string, securise: boolean): string {
  const duree = DUREE_SESSION_JOURS * 24 * 3600;
  return (
    `${NOM_COOKIE}=${encodeURIComponent(jeton)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${String(duree)}` +
    (securise ? '; Secure' : '')
  );
}

export function cookieEfface(securise: boolean): string {
  return `${NOM_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${securise ? '; Secure' : ''}`;
}

/** Limiteur simple en mémoire : au plus `max` tentatives par clé sur une fenêtre glissante. */
export class Limiteur {
  private readonly tentatives = new Map<string, number[]>();
  private readonly max: number;
  private readonly fenetreMs: number;

  constructor(max: number, fenetreMs: number) {
    this.max = max;
    this.fenetreMs = fenetreMs;
  }

  autorise(cle: string, maintenantMs: number): boolean {
    const recentes = (this.tentatives.get(cle) ?? []).filter(
      (t) => maintenantMs - t < this.fenetreMs,
    );
    if (recentes.length >= this.max) {
      this.tentatives.set(cle, recentes);
      return false;
    }
    recentes.push(maintenantMs);
    this.tentatives.set(cle, recentes);
    return true;
  }
}
