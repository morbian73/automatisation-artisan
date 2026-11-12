// Planificateur : déclenche les tâches périodiques avec pg-boss (file de tâches stockée dans
// PostgreSQL, donc reprise automatique après un redémarrage, et une seule exécution même si
// plusieurs serveurs tournent).
//   - toutes les minutes : échéances (rappels de la veille, délais des missions) ;
//   - chaque nuit à 3 h : purges RGPD.
// Les tâches elles-mêmes sont « rejouables » : en cas de doublon ou de retard, rien n'est cassé.
import { FUSEAU_HORAIRE } from '@secretaire/shared';
import { PgBoss } from 'pg-boss';

import type { Dependances } from '../dependances.ts';
import { traiterEcheances } from './echeances.ts';
import { purgerDonnees } from './purges.ts';

export interface Planificateur {
  arreter: () => Promise<void>;
}

export async function demarrerPlanificateur(
  deps: Dependances,
  journal: {
    info: (objet: object, message: string) => void;
    error: (objet: object, message: string) => void;
  },
): Promise<Planificateur> {
  const boss = new PgBoss(deps.config.DATABASE_URL);
  boss.on('error', (erreur: Error) => {
    journal.error({ type: erreur.name }, 'planificateur : erreur pg-boss');
  });
  await boss.start();

  const taches: [string, string, () => Promise<object>][] = [
    ['echeances', '* * * * *', () => traiterEcheances(deps)],
    ['purges-rgpd', '0 3 * * *', () => purgerDonnees(deps)],
  ];
  for (const [nom, cron, executer] of taches) {
    await boss.createQueue(nom);
    await boss.schedule(nom, cron, null, { tz: FUSEAU_HORAIRE });
    await boss.work(nom, async () => {
      try {
        const bilan = await executer();
        if (nom !== 'echeances') journal.info({ tache: nom, bilan }, 'tâche planifiée terminée');
      } catch (erreur) {
        journal.error(
          { tache: nom, type: erreur instanceof Error ? erreur.name : 'inconnue' },
          'tâche planifiée en erreur',
        );
        throw erreur;
      }
    });
  }
  return { arreter: () => boss.stop() };
}
