// Adaptateur ElevenLabs pour la fin d'appel : vérifie la signature du webhook, puis convertit
// leur message « post_call_transcription » vers notre format interne (`FinAppel`).
// Références : documentation « Post-call webhooks » et bibliothèque officielle
// @elevenlabs/elevenlabs-js 2.78 (même calcul de signature, réécrit ici pour pouvoir le tester
// avec une horloge simulée).
// ⚠️ Écrit d'après la documentation, pas encore essayé avec un vrai appel : les champs marqués
// « à confirmer » sont lus s'ils existent et ignorés sinon.
import { createHmac } from 'node:crypto';

import { z } from 'zod';

import { secretsEgaux } from '../securite/jetons.ts';
import type { FinAppel } from './fin-appel.ts';

/** Un message plus vieux que cela est refusé (protection contre le rejeu). */
const TOLERANCE_MS = 30 * 60 * 1000;

/**
 * En-tête `ElevenLabs-Signature: t=<secondes>,v0=<HMAC-SHA256 hexadécimal de "t.corps">`.
 * Le corps doit être le texte BRUT reçu, pas un JSON re-généré.
 */
export function signatureElevenLabsValide(
  corpsBrut: string,
  entete: string | undefined,
  secret: string,
  maintenantMs: number,
): boolean {
  if (entete === undefined) return false;
  const morceaux = entete.split(',').map((m) => m.trim());
  const horodatage = morceaux.find((m) => m.startsWith('t='))?.slice(2);
  const recue = morceaux.find((m) => m.startsWith('v0='));
  if (horodatage === undefined || recue === undefined || !/^\d+$/.test(horodatage)) return false;
  if (Math.abs(maintenantMs - Number(horodatage) * 1000) > TOLERANCE_MS) return false;
  return secretsEgaux(recue, signerElevenLabs(corpsBrut, secret, Number(horodatage)).v0);
}

/** Calcule la signature (utilisé par la vérification et par les tests). */
export function signerElevenLabs(
  corpsBrut: string,
  secret: string,
  horodatageS: number,
): { v0: string; entete: string } {
  const hex = createHmac('sha256', secret)
    .update(`${String(horodatageS)}.${corpsBrut}`)
    .digest('hex');
  return { v0: `v0=${hex}`, entete: `t=${String(horodatageS)},v0=${hex}` };
}

const texteOuRien = z.string().nullish();

const schemaMessage = z.object({
  type: z.string(),
  data: z
    .object({
      conversation_id: z.string().min(1).max(200),
      transcript: z.array(z.object({ role: z.string(), message: texteOuRien }).loose()).nullish(),
      metadata: z
        .object({
          call_duration_secs: z.number().nullish(),
          termination_reason: texteOuRien,
          // « à confirmer » : la documentation annonce des détails téléphoniques sans les montrer.
          phone_call: z
            .object({ agent_number: texteOuRien, external_number: texteOuRien })
            .loose()
            .nullish(),
        })
        .loose()
        .nullish(),
      analysis: z
        .object({ data_collection_results: z.record(z.string(), z.unknown()).nullish() })
        .loose()
        .nullish(),
      conversation_initiation_client_data: z
        .object({ dynamic_variables: z.record(z.string(), z.unknown()).nullish() })
        .loose()
        .nullish(),
    })
    .loose(),
});

const texte = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;

/** Valeur d'un résultat de « data collection » : soit le texte, soit `{ value: … }`. */
function valeurCollectee(resultats: Record<string, unknown> | null | undefined, cle: string) {
  const brut = resultats?.[cle];
  if (brut !== null && typeof brut === 'object' && 'value' in brut) return texte(brut.value);
  return texte(brut);
}

export type ConversionElevenLabs =
  { etat: 'ok'; fin: FinAppel } | { etat: 'ignore'; type: string } | { etat: 'invalide' };

export function convertirFinAppelElevenLabs(corps: unknown): ConversionElevenLabs {
  const type = z.object({ type: z.string() }).safeParse(corps);
  if (!type.success) return { etat: 'invalide' };
  // Les autres événements (audio, échec d'appel sortant…) ne nous concernent pas.
  if (type.data.type !== 'post_call_transcription') return { etat: 'ignore', type: type.data.type };

  const message = schemaMessage.safeParse(corps);
  if (!message.success) return { etat: 'invalide' };
  const d = message.data.data;
  const variables = d.conversation_initiation_client_data?.dynamic_variables;

  const transcription = (d.transcript ?? [])
    .filter((ligne) => texte(ligne.message) !== undefined)
    .map((ligne) => ({
      role: ligne.role === 'user' ? 'client' : ligne.role.slice(0, 20),
      texte: (ligne.message ?? '').slice(0, 10_000),
    }));
  const clientAParle = transcription.some((ligne) => ligne.role === 'client');

  const nom = valeurCollectee(d.analysis?.data_collection_results, 'nom');
  const telephone = valeurCollectee(d.analysis?.data_collection_results, 'telephone');

  const fin: FinAppel = {
    type: 'fin_appel',
    call_id: d.conversation_id,
    numero_appele:
      texte(d.metadata?.phone_call?.agent_number) ??
      texte(variables?.['system__called_number']) ??
      texte(variables?.['numero_assistant']),
    numero_appelant:
      texte(d.metadata?.phone_call?.external_number) ??
      texte(variables?.['system__caller_id']) ??
      texte(variables?.['numero_client_test']),
    ...(typeof d.metadata?.call_duration_secs === 'number'
      ? { duree_s: Math.max(0, Math.round(d.metadata.call_duration_secs)) }
      : {}),
    ...(transcription.length > 0 ? { transcription } : {}),
    // Le client n'a jamais parlé : traité comme un silence (faux appel si rien d'autre).
    ...(clientAParle ? {} : { raison_fin: 'silence' as const }),
    ...(nom !== undefined || telephone !== undefined
      ? {
          donnees_collectees: {
            ...(nom === undefined ? {} : { nom: nom.slice(0, 120) }),
            ...(telephone === undefined ? {} : { telephone: telephone.slice(0, 40) }),
          },
        }
      : {}),
    // Le coût est exprimé en crédits ElevenLabs, pas en euros : on ne le stocke pas tel quel.
  };
  return { etat: 'ok', fin };
}
