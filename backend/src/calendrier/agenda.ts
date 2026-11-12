// Agenda externe de l'artisan (Google Agenda en production).
// Une interface commune + un « faux » agenda stocké dans notre base pour le développement.
// L'adaptateur Google sera ajouté quand le fondateur aura créé le projet Google Cloud
// (tâches 2.03 et 2.04) : voir docs/JOURNAL_AUTONOME.md.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { DateTime } from 'luxon';

import type { Bdd } from '../bdd/client.ts';
import type { Intervalle } from './creneaux.ts';

export interface NouvelEvenement {
  artisanId: string;
  debut: DateTime;
  fin: DateTime;
  titre: string;
}

/** Client Prisma ou transaction en cours (pour que l'agenda local participe à la transaction). */
export type BddOuTransaction = Pick<Bdd, 'evenementAgendaLocal'>;

export interface FournisseurAgenda {
  readonly nom: string;
  /** Périodes occupées dans l'agenda de l'artisan entre deux dates. */
  occupations: (
    artisanId: string,
    debut: DateTime,
    fin: DateTime,
    tx?: BddOuTransaction,
  ) => Promise<Intervalle[]>;
  /** Crée l'événement et renvoie son identifiant. */
  creerEvenement: (evenement: NouvelEvenement, tx?: BddOuTransaction) => Promise<string>;
  supprimerEvenement: (
    artisanId: string,
    evenementId: string,
    tx?: BddOuTransaction,
  ) => Promise<void>;
}

/** Erreur de l'agenda externe (panne, jeton révoqué…) : l'outil répondra `erreur_calendrier`. */
export class ErreurAgenda extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErreurAgenda';
  }
}

/** Faux Google Agenda : table `agenda_local_evenements`. `enPanne` simule une panne (tests). */
export class AgendaLocal implements FournisseurAgenda {
  readonly nom = 'faux';
  enPanne = false;
  private readonly bdd: Bdd;

  constructor(bdd: Bdd) {
    this.bdd = bdd;
  }

  private verifier(): void {
    if (this.enPanne) throw new ErreurAgenda('Faux agenda en panne (simulation)');
  }

  async occupations(
    artisanId: string,
    debut: DateTime,
    fin: DateTime,
    tx: BddOuTransaction = this.bdd,
  ): Promise<Intervalle[]> {
    this.verifier();
    const evenements = await tx.evenementAgendaLocal.findMany({
      where: {
        artisan_id: artisanId,
        debut: { lt: fin.toJSDate() },
        fin: { gt: debut.toJSDate() },
      },
      orderBy: { debut: 'asc' },
    });
    return evenements.map((e) => ({
      debut: DateTime.fromJSDate(e.debut, { zone: FUSEAU_HORAIRE }),
      fin: DateTime.fromJSDate(e.fin, { zone: FUSEAU_HORAIRE }),
    }));
  }

  async creerEvenement(e: NouvelEvenement, tx: BddOuTransaction = this.bdd): Promise<string> {
    this.verifier();
    const cree = await tx.evenementAgendaLocal.create({
      data: {
        artisan_id: e.artisanId,
        debut: e.debut.toJSDate(),
        fin: e.fin.toJSDate(),
        titre: e.titre,
      },
    });
    return cree.id;
  }

  async supprimerEvenement(
    artisanId: string,
    evenementId: string,
    tx: BddOuTransaction = this.bdd,
  ): Promise<void> {
    this.verifier();
    await tx.evenementAgendaLocal.deleteMany({ where: { id: evenementId, artisan_id: artisanId } });
  }
}
