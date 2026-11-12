// Registre des outils exposés à l'agent vocal. Ajouter un outil = l'ajouter à cette liste.
import type { Outil } from '../types.ts';
import { debutAppel, prendreMessage, qualifierDemande, transfererArtisan } from './appel.ts';
import {
  annulerRdv,
  chercherRdvClient,
  reserver,
  verifierDisponibilite,
  verifierZone,
} from './calendrier.ts';

const LISTE: readonly Outil[] = [
  debutAppel,
  qualifierDemande,
  prendreMessage,
  transfererArtisan,
  verifierZone,
  verifierDisponibilite,
  reserver,
  chercherRdvClient,
  annulerRdv,
];

export const OUTILS: ReadonlyMap<string, Outil> = new Map(LISTE.map((o) => [o.nom, o]));
