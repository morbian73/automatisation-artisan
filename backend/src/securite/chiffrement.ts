// Chiffrement applicatif AES-256-GCM (jetons OAuth Google stockés en base).
// La clé vient de la variable d'environnement CHIFFREMENT_CLE (32 octets en base64), jamais du code.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 'v1';

function lireCle(cleBase64: string): Buffer {
  const cle = Buffer.from(cleBase64, 'base64');
  if (cle.length !== 32) throw new Error('CHIFFREMENT_CLE doit contenir 32 octets en base64');
  return cle;
}

/** Renvoie « v1.<iv>.<étiquette>.<données> » (base64url). Un IV aléatoire est tiré à chaque appel. */
export function chiffrer(texte: string, cleBase64: string): string {
  const iv = randomBytes(12);
  const chiffreur = createCipheriv('aes-256-gcm', lireCle(cleBase64), iv);
  const donnees = Buffer.concat([chiffreur.update(texte, 'utf8'), chiffreur.final()]);
  const etiquette = chiffreur.getAuthTag();
  return [VERSION, iv, etiquette, donnees]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

/** Lève une erreur si la clé est mauvaise ou si le texte chiffré a été modifié. */
export function dechiffrer(chiffre: string, cleBase64: string): string {
  const [version, iv, etiquette, donnees] = chiffre.split('.');
  if (version !== VERSION || iv === undefined || etiquette === undefined || donnees === undefined) {
    throw new Error('Format de donnée chiffrée inconnu');
  }
  const dechiffreur = createDecipheriv(
    'aes-256-gcm',
    lireCle(cleBase64),
    Buffer.from(iv, 'base64url'),
  );
  dechiffreur.setAuthTag(Buffer.from(etiquette, 'base64url'));
  return Buffer.concat([
    dechiffreur.update(Buffer.from(donnees, 'base64url')),
    dechiffreur.final(),
  ]).toString('utf8');
}
