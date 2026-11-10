// Base PostgreSQL « embarquée » pour le développement et les tests : un vrai PostgreSQL,
// téléchargé par pnpm, sans Docker ni installation (voir ADR 0013).
// En production, on utilise le PostgreSQL managé de l'hébergeur : ce fichier ne sert pas.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';

import EmbeddedPostgres from 'embedded-postgres';

export const RACINE_PROJET = path.join(import.meta.dirname, '..', '..');
export const DOSSIER_BDD_LOCALE = path.join(RACINE_PROJET, '.bdd-locale');

export interface AccesBdd {
  hote: string;
  port: number;
  utilisateur: string;
  motDePasse: string;
  base: string;
}

export function lireUrlBdd(url: string): AccesBdd {
  const u = new URL(url);
  return {
    hote: u.hostname,
    port: Number(u.port || 5432),
    utilisateur: decodeURIComponent(u.username),
    motDePasse: decodeURIComponent(u.password),
    base: u.pathname.replace(/^\//, ''),
  };
}

export function estLocale(acces: AccesBdd): boolean {
  return acces.hote === '127.0.0.1' || acces.hote === 'localhost';
}

/** Vrai si un serveur écoute déjà sur ce port (la base locale tourne peut-être déjà). */
export function portOuvert(hote: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: hote, port });
    socket.setTimeout(1500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    const non = (): void => {
      socket.destroy();
      resolve(false);
    };
    socket.once('error', non);
    socket.once('timeout', non);
  });
}

/** Demande au système un port libre (pour la base temporaire des tests). */
export function portLibre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const serveur = net.createServer();
    serveur.once('error', reject);
    serveur.listen(0, '127.0.0.1', () => {
      const adresse = serveur.address();
      const port = typeof adresse === 'object' && adresse !== null ? adresse.port : 0;
      serveur.close(() => resolve(port));
    });
  });
}

export interface BddLocale {
  /** Arrête le serveur PostgreSQL embarqué. */
  arreter: () => Promise<void>;
}

/** Chemin de l'outil officiel `pg_ctl`, livré avec les binaires embarqués. */
function cheminPgCtl(): string {
  const ici = createRequire(import.meta.url);
  const depuisPaquet = createRequire(ici.resolve('embedded-postgres'));
  const systeme = process.platform === 'win32' ? 'windows' : process.platform;
  const entree = depuisPaquet.resolve(`@embedded-postgres/${systeme}-${process.arch}`);
  const binaire = process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl';
  return path.join(path.dirname(entree), '..', 'native', 'bin', binaire);
}

/**
 * Démarre un PostgreSQL embarqué. `dossier` contient les données ; il est créé au premier
 * lancement. Avec `persistant = false`, les données sont effacées à l'arrêt (tests).
 */
export async function demarrerBddLocale(
  acces: AccesBdd,
  dossier: string = DOSSIER_BDD_LOCALE,
  persistant = true,
): Promise<BddLocale> {
  const serveur = new EmbeddedPostgres({
    databaseDir: dossier,
    user: acces.utilisateur,
    password: acces.motDePasse,
    port: acces.port,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => undefined,
    onError: () => undefined,
  });
  const dejaInitialisee = existsSync(path.join(dossier, 'PG_VERSION'));
  if (!dejaInitialisee) await serveur.initialise();
  await serveur.start();
  if (!dejaInitialisee) await serveur.createDatabase(acces.base);

  return {
    arreter: async () => {
      // Arrêt propre avec l'outil officiel : sous Windows, l'arrêt « forcé » du paquet
      // laissait des processus postgres orphelins qui verrouillaient le dossier.
      const arret = spawnSync(cheminPgCtl(), ['stop', '-D', dossier, '-m', 'fast', '-w'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      if (arret.status !== 0) await serveur.stop();
      if (!persistant)
        rmSync(dossier, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    },
  };
}
