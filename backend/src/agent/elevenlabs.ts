// Conversion de voice-agent/outils.json vers le format des « webhook tools » d'ElevenLabs.
// Fonctions PURES (aucun appel réseau) : la publication est faite par `pnpm agent:publier`.
//
// Point de sécurité essentiel (CLAUDE.md, règle 9) : `call_id`, `numero_appele` et
// `numero_appelant` sont remplis par des VARIABLES d'ElevenLabs, jamais par le LLM. Le LLM ne
// remplit que le contenu de `arguments`.

export interface OutilDeclare {
  nom: string;
  description: string;
  arguments: SchemaJson;
}

export interface SchemaJson {
  type?: string;
  description?: string;
  enum?: string[];
  required?: string[];
  properties?: Record<string, SchemaJson>;
  items?: SchemaJson;
  additionalProperties?: unknown;
}

export interface OptionsConversion {
  /** Adresse publique du backend (tunnel ou serveur), sans barre finale. */
  urlBase: string;
  /** Identifiant, chez ElevenLabs, du secret qui contient AGENT_TOOLS_SECRET. */
  secretId: string;
  /**
   * « essai » : appel d'essai depuis le site d'ElevenLabs, sans numéro de téléphone. Les numéros
   * viennent alors de deux variables de l'agent (`numero_assistant`, `numero_client_test`).
   * « telephone » : vrai appel ; les numéros viennent des variables système d'ElevenLabs.
   */
  mode: 'essai' | 'telephone';
  delaiReponseS?: number;
}

/** Variables de l'agent utilisées en mode « essai », avec leur valeur par défaut. */
export function variablesEssai(
  numeroAssistant: string,
  numeroClient: string,
): Record<string, string> {
  return { numero_assistant: numeroAssistant, numero_client_test: numeroClient };
}

type Propriete = Record<string, unknown>;

/** Convertit un schéma JSON « classique » vers le schéma de paramètres d'ElevenLabs. */
export function versProprieteElevenLabs(schema: SchemaJson, nom: string): Propriete {
  const description = schema.description ?? nom;
  if (schema.type === 'object' || schema.properties !== undefined) {
    const proprietes = Object.entries(schema.properties ?? {}).map(
      ([cle, valeur]) => [cle, versProprieteElevenLabs(valeur, cle)] as const,
    );
    return {
      type: 'object',
      description,
      properties: Object.fromEntries(proprietes),
      ...(schema.required === undefined ? {} : { required: schema.required }),
    };
  }
  if (schema.type === 'array') {
    return {
      type: 'array',
      description,
      items: versProprieteElevenLabs(schema.items ?? { type: 'string' }, `${nom} (élément)`),
    };
  }
  const type = ['boolean', 'integer', 'number'].includes(schema.type ?? '')
    ? schema.type
    : 'string';
  return { type, description, ...(schema.enum === undefined ? {} : { enum: schema.enum }) };
}

/** Configuration complète d'un outil, prête pour l'API d'ElevenLabs. */
export function versOutilElevenLabs(outil: OutilDeclare, o: OptionsConversion): Propriete {
  const essai = o.mode === 'essai';
  const argumentsLlm = versProprieteElevenLabs(
    { ...outil.arguments, type: 'object' },
    'Informations fournies par la conversation',
  );
  return {
    type: 'webhook',
    name: outil.nom,
    description: outil.description,
    responseTimeoutSecs: o.delaiReponseS ?? 5,
    apiSchema: {
      url: `${o.urlBase.replace(/\/$/, '')}/agent/tools/${outil.nom}`,
      method: 'POST',
      contentType: 'application/json',
      requestHeaders: { 'X-Agent-Secret': { secretId: o.secretId } },
      requestBodySchema: {
        type: 'object',
        description: 'Appel d’un outil du backend',
        required: ['call_id', 'numero_appele', 'arguments'],
        properties: {
          call_id: {
            type: 'string',
            description: 'Identifiant de la conversation',
            dynamicVariable: 'system__conversation_id',
          },
          numero_appele: {
            type: 'string',
            description: 'Numéro appelé par le client',
            dynamicVariable: essai ? 'numero_assistant' : 'system__called_number',
          },
          numero_appelant: {
            type: 'string',
            description: 'Numéro du client',
            dynamicVariable: essai ? 'numero_client_test' : 'system__caller_id',
          },
          arguments: argumentsLlm,
        },
      },
    },
    // Le numéro de transfert renvoyé par le backend devient une variable de la conversation,
    // utilisable plus tard par la règle de transfert d'appel (tâche 1.10).
    ...(outil.nom === 'transferer_artisan'
      ? {
          assignments: [
            {
              source: 'response',
              dynamicVariable: 'numero_transfert',
              valuePath: 'donnees.numero_transfert',
            },
          ],
        }
      : {}),
  };
}

/** Extrait le prompt à publier : tout ce qui suit la ligne « --- » de voice-agent/prompt-v0.md. */
export function extrairePrompt(markdown: string): string {
  const separateur = markdown.indexOf('\n---');
  const texte = separateur < 0 ? markdown : markdown.slice(separateur + 4);
  return texte.trim();
}

/** Vrai si l'adresse est joignable depuis Internet en HTTPS (donc utilisable par ElevenLabs). */
export function urlPubliqueValide(url: string): boolean {
  try {
    const u = new URL(url);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    return u.protocol === 'https:' && !local && u.hostname.includes('.');
  } catch {
    return false;
  }
}
