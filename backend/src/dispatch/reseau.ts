// Réseau de partenaires : questions simples posées par les outils de l'agent.
// La vraie réponse arrive avec les tables de la Phase 3 (partenariats) ; d'ici là, aucun
// partenaire n'existe, donc la réponse est toujours « non ».
import type { Dependances } from '../dependances.ts';

export interface LieuIntervention {
  codeInsee: string;
  position?: { latitude: number; longitude: number } | undefined;
}

/** Vrai si au moins un partenaire actif de l'entreprise couvre ce lieu. */
export function partenairePossible(
  ...parametres: [deps: Pick<Dependances, 'bdd'>, entrepriseId: string, lieu: LieuIntervention]
): Promise<boolean> {
  void parametres;
  return Promise.resolve(false);
}
