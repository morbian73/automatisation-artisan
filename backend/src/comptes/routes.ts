// Routes de connexion (docs/API.md §3) et garde « session obligatoire » pour le tableau de bord.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Dependances } from '../dependances.ts';
import {
  cookieDeSession,
  cookieEfface,
  demanderLienMagique,
  fermerSession,
  Limiteur,
  lireCookie,
  NOM_COOKIE,
  ouvrirSession,
  utilisateurDeSession,
  type UtilisateurConnecte,
} from './auth.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Utilisateur connecté (présent sur les routes protégées). */
    utilisateur?: UtilisateurConnecte;
  }
}

/**
 * Garde des routes du tableau de bord :
 * - 401 sans session valide ;
 * - 403 si une requête de modification vient d'un autre site (protection CSRF, en plus du
 *   cookie SameSite=Lax).
 */
export function exigerSession(deps: Dependances) {
  const origines = new Set([
    new URL(deps.config.API_URL).origin,
    new URL(deps.config.APP_URL).origin,
  ]);
  return async (requete: FastifyRequest, reponse: FastifyReply): Promise<void> => {
    if (requete.method !== 'GET' && requete.method !== 'HEAD') {
      const origine = requete.headers.origin;
      if (origine !== undefined && !origines.has(origine)) {
        await reponse.code(403).send({ etat: 'origine_refusee' });
        return;
      }
    }
    const jeton = lireCookie(requete.headers.cookie, NOM_COOKIE);
    const utilisateur = await utilisateurDeSession(deps, jeton, deps.horloge());
    if (utilisateur === null) {
      await reponse.code(401).send({ etat: 'non_connecte' });
      return;
    }
    requete.utilisateur = utilisateur;
  };
}

/** L'utilisateur de la requête (les routes protégées passent toutes par `exigerSession`). */
export function utilisateurDe(requete: FastifyRequest): UtilisateurConnecte {
  if (requete.utilisateur === undefined) throw new Error('route non protégée');
  return requete.utilisateur;
}

export function enregistrerRoutesAuth(app: FastifyInstance, deps: Dependances): void {
  const securise = deps.config.NODE_ENV === 'production' || deps.config.NODE_ENV === 'staging';
  // Au plus 5 demandes de lien par quart d'heure, par adresse IP et par e-mail.
  const limiteur = new Limiteur(5, 15 * 60 * 1000);

  app.post('/auth/lien-magique', async (requete, reponse) => {
    const corps = z.object({ email: z.email().max(254) }).safeParse(requete.body);
    if (!corps.success) return reponse.code(400).send({ etat: 'email_invalide' });
    const maintenant = deps.horloge().toMillis();
    const email = corps.data.email.toLowerCase();
    if (
      !limiteur.autorise(`ip:${requete.ip}`, maintenant) ||
      !limiteur.autorise(`e:${email}`, maintenant)
    ) {
      return reponse.code(429).send({ etat: 'trop_de_demandes' });
    }
    await demanderLienMagique(deps, email);
    // Même réponse que le compte existe ou non.
    return {
      etat: 'ok',
      message: 'Si un compte existe pour cette adresse, un lien vient d’être envoyé.',
    };
  });

  app.get('/auth/callback', async (requete, reponse) => {
    const requeteUrl = z.object({ jeton: z.string().min(20).max(200) }).safeParse(requete.query);
    const jetonSession = requeteUrl.success
      ? await ouvrirSession(deps, requeteUrl.data.jeton)
      : null;
    if (jetonSession === null) {
      return reponse
        .code(410)
        .type('text/html; charset=utf-8')
        .send(
          '<!doctype html><meta charset="utf-8"><title>Lien expiré</title>' +
            '<p style="font-family:system-ui;margin:2rem">Ce lien de connexion n’est plus valable. ' +
            '<a href="/app">Demander un nouveau lien</a>.</p>',
        );
    }
    return reponse
      .header('set-cookie', cookieDeSession(jetonSession, securise))
      .header('cache-control', 'no-store')
      .redirect('/app');
  });

  app.post('/auth/deconnexion', async (requete, reponse) => {
    await fermerSession(deps, lireCookie(requete.headers.cookie, NOM_COOKIE));
    return reponse.header('set-cookie', cookieEfface(securise)).send({ etat: 'ok' });
  });

  app.get('/moi', { preHandler: exigerSession(deps) }, async (requete) => {
    const u = utilisateurDe(requete);
    const entreprise = await deps.bdd.entreprise.findUniqueOrThrow({
      where: { id: u.entreprise_id },
    });
    return { email: u.email, nom: u.nom, role: u.role, entreprise: entreprise.raison_sociale };
  });
}
