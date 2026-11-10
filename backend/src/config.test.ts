import { describe, expect, it } from 'vitest';

import { chargerConfig, ErreurConfiguration } from './config.ts';
import { configDeTest } from './test-utils.ts';

const envValide = (): Record<string, string> => ({
  DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/base',
  AGENT_TOOLS_SECRET: 'a'.repeat(40),
  JETON_CRENEAU_SECRET: 'b'.repeat(40),
  JETON_MISSION_SECRET: 'c'.repeat(40),
  SESSION_SECRET: 'd'.repeat(40),
  VOIX_WEBHOOK_SECRET: 'e'.repeat(40),
  CHIFFREMENT_CLE: Buffer.alloc(32, 7).toString('base64'),
});

describe('configuration (tâche 1.03)', () => {
  it('accepte un environnement complet et applique les valeurs par défaut', () => {
    const config = chargerConfig(envValide());
    expect(config.PORT).toBe(4000);
    expect(config.HOTE).toBe('127.0.0.1');
    expect(config.SMS_FOURNISSEUR).toBe('faux');
    expect(config.RETENTION_TRANSCRIPTIONS_JOURS).toBe(90);
  });

  it('refuse de démarrer s’il manque une variable, en la nommant', () => {
    const env = envValide();
    delete env['AGENT_TOOLS_SECRET'];
    expect(() => chargerConfig(env)).toThrow(ErreurConfiguration);
    try {
      chargerConfig(env);
    } catch (erreur) {
      expect((erreur as ErreurConfiguration).variables).toEqual(['AGENT_TOOLS_SECRET']);
    }
  });

  it('traite une valeur vide comme absente', () => {
    expect(() => chargerConfig({ ...envValide(), DATABASE_URL: '   ' })).toThrow(/DATABASE_URL/);
  });

  it('refuse un secret trop court et une clé de chiffrement de mauvaise taille', () => {
    expect(() => chargerConfig({ ...envValide(), SESSION_SECRET: 'court' })).toThrow(
      /SESSION_SECRET/,
    );
    expect(() => chargerConfig({ ...envValide(), CHIFFREMENT_CLE: 'abcd' })).toThrow(
      /CHIFFREMENT_CLE/,
    );
  });

  it('n’écrit jamais la valeur d’une variable dans le message d’erreur', () => {
    const secret = 'valeur-tres-secrete';
    try {
      chargerConfig({ ...envValide(), SESSION_SECRET: secret });
      expect.unreachable();
    } catch (erreur) {
      expect((erreur as Error).message).not.toContain(secret);
    }
  });

  it('fournit une configuration de test valide', () => {
    expect(configDeTest().NODE_ENV).toBe('test');
  });
});
