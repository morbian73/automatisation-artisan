// Point d'entrée des outils de l'agent vocal : POST /agent/tools/:nom (docs/API.md §1).
// - Authentification par secret partagé (en-tête X-Agent-Secret) → 401 sinon.
// - Toujours HTTP 200 ensuite, avec un `etat` explicite.
// - L'entreprise vient du numéro APPELÉ (ou de l'appel déjà ouvert), jamais des arguments du LLM.
// - Idempotence : un `tool_call_id` rejoué renvoie la réponse déjà enregistrée.
import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { enJson } from '../bdd/client.ts';
import { normaliserTelephone } from '../commun/telephone.ts';
import type { Dependances } from '../dependances.ts';
import type { Appel } from '../generated/prisma/client.ts';
import { secretsEgaux } from '../securite/jetons.ts';
import { artisansActifs } from './contexte.ts';
import { OUTILS } from './outils/index.ts';
import { messageRepli, type ReponseOutil } from './types.ts';

const schemaEnveloppe = z.object({
  call_id: z.string().trim().min(1).max(200),
  // Facultatif : ElevenLabs ne fournit pas d'identifiant par appel d'outil. Sans lui, pas de
  // rejeu « à l'identique », mais les doublons qui comptent (rendez-vous, mission, SMS) restent
  // bloqués par leurs propres protections.
  tool_call_id: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .transform((id) => id ?? `auto-${randomUUID()}`),
  numero_appele: z.string().trim().max(40).optional(),
  numero_appelant: z.string().trim().max(40).nullish(),
  arguments: z.record(z.string(), z.unknown()).default({}),
});

const MESSAGE_GENERIQUE =
  'Bonjour. Je suis un assistant virtuel. Je ne peux pas traiter votre demande pour l’instant ; ' +
  'merci de rappeler un peu plus tard.';

/** Trouve l'appel en cours, ou l'ouvre à partir du numéro appelé. */
async function ouvrirAppel(
  deps: Dependances,
  enveloppe: z.infer<typeof schemaEnveloppe>,
): Promise<Appel | null> {
  const existant = await deps.bdd.appel.findUnique({
    where: { fournisseur_call_id: enveloppe.call_id },
  });
  if (existant !== null) return existant;

  const numeroAppele = normaliserTelephone(enveloppe.numero_appele);
  if (numeroAppele === null) return null;
  const numero = await deps.bdd.numeroTelephone.findUnique({ where: { numero: numeroAppele } });
  if (numero === null || !numero.actif) return null;

  try {
    return await deps.bdd.appel.create({
      data: {
        entreprise_id: numero.entreprise_id,
        fournisseur_call_id: enveloppe.call_id,
        numero_appele: numeroAppele,
        numero_appelant: normaliserTelephone(enveloppe.numero_appelant),
        debut: deps.horloge().toJSDate(),
      },
    });
  } catch {
    // Deux outils du même appel arrivés en même temps : l'autre a créé la ligne.
    return deps.bdd.appel.findUnique({ where: { fournisseur_call_id: enveloppe.call_id } });
  }
}

export function enregistrerRoutesAgent(app: FastifyInstance, deps: Dependances): void {
  app.post<{ Params: { nom: string } }>('/agent/tools/:nom', async (requete, reponse) => {
    const secret = requete.headers['x-agent-secret'];
    if (typeof secret !== 'string' || !secretsEgaux(secret, deps.config.AGENT_TOOLS_SECRET)) {
      return reponse.code(401).send({ etat: 'non_autorise' });
    }

    const debut = performance.now();
    const enveloppe = schemaEnveloppe.safeParse(requete.body);
    if (!enveloppe.success) {
      return { etat: 'requete_invalide', message_agent: MESSAGE_GENERIQUE, donnees: {} };
    }
    const outil = OUTILS.get(requete.params.nom);
    if (outil === undefined) {
      return { etat: 'outil_inconnu', message_agent: MESSAGE_GENERIQUE, donnees: {} };
    }

    const appel = await ouvrirAppel(deps, enveloppe.data);
    if (appel === null) {
      return { etat: 'numero_inconnu', message_agent: MESSAGE_GENERIQUE, donnees: {} };
    }

    const dejaFait = await deps.bdd.appelOutil.findUnique({
      where: {
        appel_id_tool_call_id: { appel_id: appel.id, tool_call_id: enveloppe.data.tool_call_id },
      },
    });
    if (dejaFait?.sortie !== null && dejaFait?.sortie !== undefined) return dejaFait.sortie;

    const [entreprise, parametres, artisans] = await Promise.all([
      deps.bdd.entreprise.findUniqueOrThrow({ where: { id: appel.entreprise_id } }),
      deps.bdd.parametresAssistant.findUnique({ where: { entreprise_id: appel.entreprise_id } }),
      artisansActifs(deps.bdd, appel.entreprise_id),
    ]);
    const prenomArtisan = artisans[0]?.prenom ?? 'l’artisan';

    let sortie: ReponseOutil;
    const args = outil.schema.safeParse(enveloppe.data.arguments);
    if (!args.success) {
      sortie = {
        etat: 'arguments_invalides',
        message_agent: 'Il me manque une information. Pouvez-vous répéter, s’il vous plaît ?',
        donnees: { champs: [...new Set(args.error.issues.map((i) => i.path.join('.')))] },
      };
    } else {
      try {
        sortie = await outil.executer(
          { deps, appel, entreprise, parametres, prenomArtisan, maintenant: deps.horloge() },
          args.data,
        );
      } catch (erreur) {
        // Jamais de données personnelles ici : seulement le nom de l'outil et le type d'erreur.
        requete.log.error(
          { outil: outil.nom, erreur: erreur instanceof Error ? erreur.name : 'inconnue' },
          'outil en erreur',
        );
        sortie = { etat: 'erreur', message_agent: messageRepli(prenomArtisan), donnees: {} };
      }
    }

    const latence = Math.round(performance.now() - debut);
    try {
      await deps.bdd.appelOutil.create({
        data: {
          appel_id: appel.id,
          tool_call_id: enveloppe.data.tool_call_id,
          nom: outil.nom,
          entree: enJson(enveloppe.data.arguments),
          sortie: enJson(sortie),
          etat: sortie.etat,
          latence_ms: latence,
        },
      });
    } catch {
      // Même tool_call_id traité deux fois en parallèle : on renvoie la première réponse.
      const premier = await deps.bdd.appelOutil.findUnique({
        where: {
          appel_id_tool_call_id: { appel_id: appel.id, tool_call_id: enveloppe.data.tool_call_id },
        },
      });
      if (premier?.sortie !== null && premier?.sortie !== undefined) return premier.sortie;
    }
    return sortie;
  });
}
