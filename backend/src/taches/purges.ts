// Purges automatiques RGPD (tâche 5.05, docs/RGPD_ET_JURIDIQUE.md §3.2).
// - Transcriptions et textes libres : effacés après 90 jours (le résumé structuré est conservé,
//   sans le texte libre).
// - Faux appels et démarchage : supprimés après 30 jours.
// - Liens de connexion et sessions expirés : supprimés.
// Les durées viennent de la configuration (RETENTION_*). Fonction relançable sans risque.
import { enJson } from '../bdd/client.ts';
import type { Dependances } from '../dependances.ts';

export interface BilanPurge {
  transcriptions: number;
  faux_appels: number;
  demarchages: number;
  notifications: number;
  sessions: number;
}

const PURGE = '(contenu purgé)';

export async function purgerDonnees(
  deps: Pick<Dependances, 'bdd' | 'horloge' | 'config'>,
): Promise<BilanPurge> {
  const { bdd } = deps;
  const maintenant = deps.horloge();
  const limiteTextes = maintenant
    .minus({ days: deps.config.RETENTION_TRANSCRIPTIONS_JOURS })
    .toJSDate();
  const limiteFaux = maintenant.minus({ days: deps.config.RETENTION_FAUX_APPELS_JOURS }).toJSDate();
  const bilan: BilanPurge = {
    transcriptions: 0,
    faux_appels: 0,
    demarchages: 0,
    notifications: 0,
    sessions: 0,
  };

  // 1. Faux appels : la ligne entière disparaît (les appels d'outils suivent, par cascade).
  bilan.faux_appels = (
    await bdd.appel.deleteMany({ where: { issue: 'faux_appel', debut: { lt: limiteFaux } } })
  ).count;

  // 2. Démarchage : la demande est supprimée, l'appel est vidé de son contenu.
  const demarchages = await bdd.demande.findMany({
    where: { etiquette: 'demarchage', cree_le: { lt: limiteFaux } },
    select: { id: true, appel_id: true },
  });
  for (const d of demarchages) {
    await bdd.demande.delete({ where: { id: d.id } });
    if (d.appel_id !== null) {
      await bdd.appelOutil.deleteMany({ where: { appel_id: d.appel_id } });
      await bdd.appel.update({
        where: { id: d.appel_id },
        data: { transcription: null, numero_appelant: null, resume: { purge: true } },
      });
    }
  }
  bilan.demarchages = demarchages.length;

  // 3. Transcriptions, descriptions libres et arguments des outils de plus de 90 jours.
  const anciens = await bdd.appel.findMany({
    where: {
      debut: { lt: limiteTextes },
      OR: [
        { transcription: { not: null } },
        { demande: { description: { not: null } } },
        { outils: { some: { OR: [{ entree: { not: {} } }, { sortie: { not: {} } }] } } },
        { resume: { path: ['description'], string_starts_with: '' } },
      ],
    },
    select: { id: true, resume: true },
    take: 500,
  });
  for (const appel of anciens) {
    const resume =
      appel.resume !== null && typeof appel.resume === 'object' && !Array.isArray(appel.resume)
        ? enJson({ ...appel.resume, description: null })
        : undefined;
    await bdd.$transaction([
      bdd.appel.update({
        where: { id: appel.id },
        data: { transcription: null, ...(resume === undefined ? {} : { resume }) },
      }),
      bdd.appelOutil.updateMany({
        where: { appel_id: appel.id },
        data: { entree: {}, sortie: {} },
      }),
      bdd.demande.updateMany({ where: { appel_id: appel.id }, data: { description: null } }),
    ]);
  }
  bilan.transcriptions = anciens.length;

  // 4. Contenu des SMS et e-mails de plus de 90 jours (on garde la trace de l'envoi).
  bilan.notifications = (
    await bdd.notification.updateMany({
      where: { cree_le: { lt: limiteTextes }, contenu: { not: PURGE } },
      data: { contenu: PURGE, sujet: null },
    })
  ).count;

  // 5. Sessions et liens de connexion périmés.
  const hier = maintenant.minus({ days: 1 }).toJSDate();
  await bdd.invitationInscription.deleteMany({ where: { expire_le: { lt: hier } } });
  const sessions = await bdd.session.deleteMany({
    where: { expire_le: { lt: maintenant.toJSDate() } },
  });
  const liens = await bdd.lienConnexion.deleteMany({ where: { expire_le: { lt: hier } } });
  bilan.sessions = sessions.count + liens.count;

  if (Object.values(bilan).some((n) => n > 0)) {
    await bdd.journalAudit.create({ data: { action: 'purge_rgpd', details: enJson(bilan) } });
  }
  return bilan;
}
