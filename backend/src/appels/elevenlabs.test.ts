import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  extrairePrompt,
  urlPubliqueValide,
  versOutilElevenLabs,
  type OutilDeclare,
} from '../agent/elevenlabs.ts';
import { chargerConfig } from '../config.ts';
import { creerBancAvecConfig } from '../banc/banc.ts';
import { configDeTest, idAppel, type Banc } from '../test-utils.ts';
import { convertirFinAppelElevenLabs, signerElevenLabs } from './elevenlabs.ts';

const SECRET = 'wsec_secret-de-test-elevenlabs-0123456789';
const DOSSIER = path.join(import.meta.dirname, '..', '..', '..', 'voice-agent');

let banc: Banc;
beforeAll(async () => {
  const base = configDeTest();
  banc = await creerBancAvecConfig(
    chargerConfig({
      ...Object.fromEntries(Object.entries(base).map(([c, v]) => [c, String(v)])),
      ELEVENLABS_WEBHOOK_SECRET: SECRET,
    }),
  );
});
afterAll(() => banc.fermer());

/** Message de fin d'appel au format documenté par ElevenLabs (post_call_transcription). */
function messageElevenLabs(
  conversationId: string,
  numeroAssistant: string,
  appelant: string,
): object {
  return {
    type: 'post_call_transcription',
    event_timestamp: 1794470400,
    data: {
      agent_id: 'agent_test',
      conversation_id: conversationId,
      status: 'done',
      transcript: [
        {
          role: 'agent',
          message: 'Bonjour, vous êtes bien chez Plomberie Test.',
          tool_calls: null,
          time_in_call_secs: 0,
        },
        {
          role: 'user',
          message: 'Bonjour, j’ai une fuite sous l’évier.',
          tool_calls: null,
          time_in_call_secs: 4,
        },
        {
          role: 'agent',
          message: null,
          tool_calls: [{ tool_name: 'qualifier_demande' }],
          time_in_call_secs: 6,
        },
      ],
      metadata: {
        start_time_unix_secs: 1794470300,
        call_duration_secs: 87,
        cost: 296,
        termination_reason: '',
      },
      analysis: {
        data_collection_results: { nom: { value: 'M. Voix' } },
        call_successful: 'success',
        transcript_summary: '…',
      },
      conversation_initiation_client_data: {
        dynamic_variables: {
          numero_assistant: numeroAssistant,
          numero_client_test: appelant,
          system__conversation_id: conversationId,
        },
      },
    },
  };
}

function envoyer(corps: string, entete: string | undefined) {
  return banc.app.inject({
    method: 'POST',
    url: '/webhooks/voix/elevenlabs',
    headers: {
      'content-type': 'application/json',
      ...(entete === undefined ? {} : { 'elevenlabs-signature': entete }),
    },
    payload: corps,
  });
}
const maintenantS = (): number => Math.floor(banc.temps.horloge().toSeconds());

describe('webhook de fin d’appel ElevenLabs', () => {
  it('accepte un message signé, enregistre transcription et résumé, prévient l’artisan', async () => {
    const e = await banc.entreprise();
    const appelant = '+33639400001';
    const conversation = idAppel('conv');
    // Pendant l'appel : outils appelés SANS tool_call_id, comme le fera ElevenLabs.
    for (const [nom, args] of [
      ['debut_appel', {}],
      ['qualifier_demande', { description: 'J’ai une fuite sous l’évier' }],
      [
        'prendre_message',
        { client: { nom: 'M. Voix' }, message: 'Fuite sous l’évier, à rappeler' },
      ],
    ] as const) {
      const r = await banc.app.inject({
        method: 'POST',
        url: `/agent/tools/${nom}`,
        headers: { 'x-agent-secret': banc.deps.config.AGENT_TOOLS_SECRET },
        payload: {
          call_id: conversation,
          numero_appele: e.numero,
          numero_appelant: appelant,
          arguments: args,
        },
      });
      expect(r.json<{ etat: string }>().etat).toBe('ok');
    }

    const corps = JSON.stringify(messageElevenLabs(conversation, e.numero, appelant));
    const reponse = await envoyer(corps, signerElevenLabs(corps, SECRET, maintenantS()).entete);
    expect(reponse.statusCode).toBe(200);
    expect(reponse.json()).toMatchObject({ etat: 'traite', issue: 'message' });

    const appel = await banc.bdd.appel.findUniqueOrThrow({
      where: { fournisseur_call_id: conversation },
    });
    expect(appel.duree_s).toBe(87);
    expect(appel.transcription).toBe(
      'agent : Bonjour, vous êtes bien chez Plomberie Test.\nclient : Bonjour, j’ai une fuite sous l’évier.',
    );
    expect(appel.cout_eur).toBeNull();
    expect(appel.resume).toMatchObject({ issue: 'message', categorie_code: 'fuite' });
    expect(banc.deps.sms.envoyes.filter((s) => s.destinataire === e.mobile)).toHaveLength(1);
    expect(await banc.bdd.appelOutil.count({ where: { appel_id: appel.id } })).toBe(3);

    // Rejeu du même message par ElevenLabs : aucun doublon.
    const rejoue = await envoyer(corps, signerElevenLabs(corps, SECRET, maintenantS()).entete);
    expect(rejoue.json()).toMatchObject({ etat: 'deja_traite' });
    expect(banc.deps.sms.envoyes.filter((s) => s.destinataire === e.mobile)).toHaveLength(1);
  });

  it('refuse : signature absente, fausse, calculée avec un autre secret, corps modifié, message trop ancien', async () => {
    const corps = JSON.stringify(
      messageElevenLabs(idAppel('conv'), '+33465000000', '+33639400002'),
    );
    const bonne = signerElevenLabs(corps, SECRET, maintenantS()).entete;
    expect((await envoyer(corps, undefined)).statusCode).toBe(401);
    expect((await envoyer(corps, 't=abc,v0=00')).statusCode).toBe(401);
    expect(
      (
        await envoyer(
          corps,
          signerElevenLabs(corps, 'autre-secret-quelconque', maintenantS()).entete,
        )
      ).statusCode,
    ).toBe(401);
    expect((await envoyer(corps.replace('87', '88'), bonne)).statusCode).toBe(401);
    const ancienne = signerElevenLabs(corps, SECRET, maintenantS() - 31 * 60).entete;
    expect((await envoyer(corps, ancienne)).statusCode).toBe(401);
    // La signature de notre format interne n'ouvre pas la route ElevenLabs.
    const interne = await banc.finAppel({ call_id: 'x' });
    expect(interne.statusCode).not.toBe(401);
  });

  it('répond 200 sans rien faire pour les autres événements, et signale un appel inconnu', async () => {
    const audio = JSON.stringify({
      type: 'post_call_audio',
      data: { conversation_id: 'c', full_audio: 'AAAA' },
    });
    const r = await envoyer(audio, signerElevenLabs(audio, SECRET, maintenantS()).entete);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ etat: 'ignore' });

    const inconnu = JSON.stringify(
      messageElevenLabs(idAppel('conv'), '+33465999999', '+33639400003'),
    );
    const r2 = await envoyer(inconnu, signerElevenLabs(inconnu, SECRET, maintenantS()).entete);
    expect(r2.json()).toEqual({ etat: 'appel_inconnu' });
  });

  it('traite comme un silence un appel où le client n’a rien dit', () => {
    const conversion = convertirFinAppelElevenLabs({
      type: 'post_call_transcription',
      data: {
        conversation_id: 'c1',
        transcript: [{ role: 'agent', message: 'Je ne vous entends pas.' }],
        metadata: { call_duration_secs: 21.4 },
      },
    });
    expect(conversion).toMatchObject({
      etat: 'ok',
      fin: { call_id: 'c1', duree_s: 21, raison_fin: 'silence' },
    });
    expect(convertirFinAppelElevenLabs({ type: 'post_call_transcription', data: {} })).toEqual({
      etat: 'invalide',
    });
    expect(convertirFinAppelElevenLabs('texte')).toEqual({ etat: 'invalide' });
  });

  it('sans ELEVENLABS_WEBHOOK_SECRET, la route est fermée (503)', async () => {
    const sans = await creerBancAvecConfig(configDeTest());
    const r = await sans.app.inject({
      method: 'POST',
      url: '/webhooks/voix/elevenlabs',
      payload: {},
    });
    expect(r.statusCode).toBe(503);
    await sans.fermer();
  });
});

describe('publication de l’agent : conversion des outils', () => {
  const { outils } = JSON.parse(readFileSync(path.join(DOSSIER, 'outils.json'), 'utf8')) as {
    outils: OutilDeclare[];
  };
  const convertir = (nom: string, mode: 'essai' | 'telephone') => {
    const outil = outils.find((o) => o.nom === nom);
    if (outil === undefined) throw new Error(`outil ${nom} absent`);
    return versOutilElevenLabs(outil, {
      urlBase: 'https://tunnel.exemple.dev/',
      secretId: 'sec_1',
      mode,
    }) as {
      apiSchema: {
        url: string;
        requestHeaders: Record<string, unknown>;
        requestBodySchema: {
          properties: Record<
            string,
            { dynamicVariable?: string; properties?: Record<string, unknown>; required?: string[] }
          >;
        };
      };
      assignments?: unknown[];
    };
  };

  it('l’identité de l’appel vient des variables d’ElevenLabs, jamais du LLM', () => {
    const tel = convertir('reserver_creneau', 'telephone').apiSchema;
    expect(tel.url).toBe('https://tunnel.exemple.dev/agent/tools/reserver_creneau');
    expect(tel.requestHeaders).toEqual({ 'X-Agent-Secret': { secretId: 'sec_1' } });
    const p = tel.requestBodySchema.properties;
    expect(p['call_id']?.dynamicVariable).toBe('system__conversation_id');
    expect(p['numero_appele']?.dynamicVariable).toBe('system__called_number');
    expect(p['numero_appelant']?.dynamicVariable).toBe('system__caller_id');
    // Seul « arguments » est laissé au LLM, avec les champs prévus et rien d'autre.
    expect(p['arguments']?.dynamicVariable).toBeUndefined();
    expect(Object.keys(p['arguments']?.properties ?? {}).sort()).toEqual([
      'client',
      'description',
      'jeton_creneau',
      'rendez_vous_a_deplacer_id',
    ]);
    expect(p['arguments']?.required).toEqual(['jeton_creneau', 'client']);

    const essai = convertir('reserver_creneau', 'essai').apiSchema.requestBodySchema.properties;
    expect(essai['numero_appele']?.dynamicVariable).toBe('numero_assistant');
    expect(essai['numero_appelant']?.dynamicVariable).toBe('numero_client_test');
  });

  it('convertit les 11 outils sans y glisser de secret, et prépare le transfert', () => {
    for (const mode of ['essai', 'telephone'] as const) {
      const tous = outils.map((o) =>
        versOutilElevenLabs(o, { urlBase: 'https://t.exemple.dev', secretId: 'sec_1', mode }),
      );
      expect(tous).toHaveLength(11);
      expect(JSON.stringify(tous)).not.toContain(banc.deps.config.AGENT_TOOLS_SECRET);
    }
    expect(convertir('transferer_artisan', 'telephone').assignments).toEqual([
      {
        source: 'response',
        dynamicVariable: 'numero_transfert',
        valuePath: 'donnees.numero_transfert',
      },
    ]);
  });

  it('extrait le prompt sans l’en-tête de documentation, et refuse une adresse locale', () => {
    const prompt = extrairePrompt(readFileSync(path.join(DOSSIER, 'prompt-v0.md'), 'utf8'));
    expect(prompt.startsWith('Tu es l')).toBe(true);
    expect(prompt).not.toContain('jamais testé avec une vraie voix');
    expect(urlPubliqueValide('https://abc.trycloudflare.com')).toBe(true);
    for (const url of [
      'http://abc.trycloudflare.com',
      'https://localhost:4000',
      'http://127.0.0.1:4000',
      'pas une url',
      '',
    ]) {
      expect(urlPubliqueValide(url)).toBe(false);
    }
  });
});
