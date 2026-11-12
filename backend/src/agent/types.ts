// Types communs aux outils de l'agent vocal (docs/API.md §1).
import type { DateTime } from 'luxon';
import type { z } from 'zod';

import type { Dependances } from '../dependances.ts';
import type { Appel, Entreprise, ParametresAssistant } from '../generated/prisma/client.ts';

/** Réponse commune à tous les outils : toujours HTTP 200 avec un `etat` explicite. */
export interface ReponseOutil {
  etat: string;
  /** Phrase suggérée à l'agent. Il ne doit rien affirmer de plus que ce que dit `etat`. */
  message_agent: string;
  donnees: Record<string, unknown>;
}

export interface ContexteOutil {
  deps: Dependances;
  /** Appel en cours : c'est lui qui porte l'entreprise (jamais un paramètre du LLM). */
  appel: Appel;
  entreprise: Entreprise;
  parametres: ParametresAssistant | null;
  /** Prénom de l'artisan principal, pour les formulations. */
  prenomArtisan: string;
  maintenant: DateTime;
}

export interface Outil<S extends z.ZodType = z.ZodType> {
  nom: string;
  schema: S;
  executer: (ctx: ContexteOutil, args: z.infer<S>) => Promise<ReponseOutil>;
}

/** Aide à la déclaration d'un outil avec des arguments correctement typés. */
export function definirOutil<S extends z.ZodType>(outil: Outil<S>): Outil {
  return outil;
}

/** Message de repli quand un outil échoue : prise de message, jamais de confirmation. */
export function messageRepli(prenomArtisan: string): string {
  return (
    `Je n’arrive pas à traiter cela pour l’instant. Je transmets votre demande, ` +
    `${prenomArtisan} vous rappelle rapidement.`
  );
}
