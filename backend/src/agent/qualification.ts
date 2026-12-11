// Qualification d'une demande : catégorie, urgence, consignes de sécurité. Fonction PURE.
// Ces règles vivent dans le backend, jamais dans le prompt de l'agent (CLAUDE.md, règle 1).
// Règles : docs/FLUX_APPEL.md §4. Méthode : mots-clés déterministes (pas d'IA), donc testable.
import type { DateTime } from 'luxon';

import { CONSIGNE_DEGAT_DES_EAUX, CONSIGNE_GAZ } from '../referentiel/metiers.ts';

export type NiveauUrgence = 'aucune' | 'elevee' | 'danger';
export type EtatQualification = 'ok' | 'hors_sujet' | 'danger_gaz' | 'demarchage';

export interface Qualification {
  etat: EtatQualification;
  categorieCode: string | null;
  urgence: boolean;
  niveauUrgence: NiveauUrgence;
  consignes: string | null;
  /** Signaux reconnus, pour le débogage et le résumé (jamais lus au client). */
  signaux: string[];
}

/** Minuscules, sans accents, apostrophes et espaces normalisés. */
export function normaliserTexte(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const GAZ =
  /odeur de gaz|sent le gaz|sens le gaz|fuite de gaz|ca sent fort le gaz|odeur d'?oeuf pourri/;

const DEMARCHAGE =
  /panneaux? (solaires?|photovoltaiques?)|offre commerciale|je vous propose|nous proposons|notre societe propose|referencement|votre site internet|fournisseur d'energie|demarchage|prospection|isolation a 1 euro|compte personnel de formation|responsable des achats/;

// Ordre = priorité : la première catégorie reconnue l'emporte.
const CATEGORIES_MOTS_CLES: readonly (readonly [string, RegExp])[] = [
  ['devis', /\bdevis\b|estimation|chiffrage|refaire (la|ma|une|toute)|renovation|renover/],
  [
    'chauffe_eau',
    /chauffe[- ]?eau|cumulus|ballon (d'eau chaude|electrique|thermodynamique)?|eau chaude/,
  ],
  [
    'chauffage_chaudiere',
    /chaudiere|chauffage|radiateur|pompe a chaleur|\bpac\b|thermostat|plancher chauffant|fioul|granules/,
  ],
  [
    'canalisation_bouchee',
    /bouche|debouch|refoule|ne s'evacue|s'evacue (plus|mal)|evacuation|deborde|engorge/,
  ],
  [
    'fuite',
    /fuite|fuit\b|ca coule|qui coule|goutte|suinte|inond|degat des eaux|tuyau (perce|casse|eclate)/,
  ],
  [
    'installation',
    /install|poser|pose d|remplacer|remplacement|changer (le|la|un|une|mon|ma)|raccorder|raccordement/,
  ],
];

const LEXIQUE_METIER =
  /\beau\b|robinet|tuyau|plomb|sanitaire|\bwc\b|toilettes?|douche|baignoire|evier|lavabo|canalisation|siphon|joint|vanne|compteur|chasse d'eau|mitigeur|salle de bain|cuisine|radiateur|chaudiere|chauffage|depannage|artisan/;

const SIGNAUX_URGENCE: readonly (readonly [string, RegExp])[] = [
  ['inondation', /inond/],
  ['chez_le_voisin', /chez (le|la|les|mon|ma|mes) voisin/],
  ['plafond', /(coule|goutte|fuit|tombe).{0,30}plafond|plafond.{0,30}(coule|goutte|fuit)/],
  ['degat_des_eaux', /degat des eaux/],
  ['plus_d_eau', /plus d'eau du tout|plus une goutte d'eau/],
  ['electricite', /tableau electrique|compteur electrique|prises? (electriques? )?mouille/],
  ['debordement', /deborde|refoule|eaux usees/],
  [
    'fuite_non_maitrisee',
    /en continu|n'arrive pas a couper|impossible de couper|n'arrete pas de couler|ca gicle/,
  ],
  [
    'fuite_du_ballon',
    /(ballon|cumulus|chauffe[- ]?eau).{0,30}(fuit|fuite|coule|perce)|(fuit|fuite|coule).{0,30}(ballon|cumulus|chauffe[- ]?eau)/,
  ],
];

const PERSONNE_VULNERABLE =
  /bebe|nourrisson|nouveau[- ]ne|enfant en bas age|personne agee|personnes agees|\bagee?\b|\d{2} ans seule?|enceinte|handicap|malade|grand[- ]mere|grand[- ]pere/;
const SANS_CHAUFFAGE =
  /plus de chauffage|pas de chauffage|sans chauffage|chauffage (ne marche|ne fonctionne|est en panne|en panne)|chaudiere (en panne|ne (marche|demarre|fonctionne))|radiateurs? froids?/;
const SANS_EAU_CHAUDE = /plus d'eau chaude|pas d'eau chaude|sans eau chaude/;

const CATEGORIES_JAMAIS_URGENTES = new Set(['devis', 'installation']);
const SIGNAUX_EAU = new Set([
  'inondation',
  'chez_le_voisin',
  'plafond',
  'degat_des_eaux',
  'electricite',
  'debordement',
  'fuite_non_maitrisee',
  'fuite_du_ballon',
]);

/**
 * @param description ce que le client a dit (reformulé par l'agent)
 * @param reponses réponses aux questions de qualification (texte libre)
 * @param maintenant sert à savoir si l'on est en période de chauffe (novembre à mars)
 */
export function qualifier(
  description: string,
  reponses: Readonly<Record<string, string>>,
  maintenant: DateTime,
): Qualification {
  const texte = normaliserTexte([description, ...Object.values(reponses)].join(' . '));

  if (GAZ.test(texte)) {
    return {
      etat: 'danger_gaz',
      categorieCode: 'chauffage_chaudiere',
      urgence: true,
      niveauUrgence: 'danger',
      consignes: CONSIGNE_GAZ,
      signaux: ['odeur_de_gaz'],
    };
  }

  if (DEMARCHAGE.test(texte)) {
    return {
      etat: 'demarchage',
      categorieCode: null,
      urgence: false,
      niveauUrgence: 'aucune',
      consignes: null,
      signaux: ['demarchage'],
    };
  }

  let categorieCode: string | null = null;
  for (const [code, motif] of CATEGORIES_MOTS_CLES) {
    if (motif.test(texte)) {
      categorieCode = code;
      break;
    }
  }
  if (categorieCode === null) {
    if (!LEXIQUE_METIER.test(texte)) {
      return {
        etat: 'hors_sujet',
        categorieCode: null,
        urgence: false,
        niveauUrgence: 'aucune',
        consignes: null,
        signaux: [],
      };
    }
    categorieCode = 'depannage_autre';
  }

  const signaux: string[] = [];
  for (const [nom, motif] of SIGNAUX_URGENCE) {
    if (motif.test(texte)) signaux.push(nom);
  }

  // Un débordement ou une inondation prime sur « devis » / « chauffe-eau » mal reconnus :
  // la catégorie reste, mais l'urgence est évaluée sur les signaux.
  const vulnerable = PERSONNE_VULNERABLE.test(texte);
  const periodeDeChauffe = maintenant.month >= 11 || maintenant.month <= 3;
  if (vulnerable && SANS_CHAUFFAGE.test(texte) && periodeDeChauffe) {
    signaux.push('sans_chauffage_personne_vulnerable');
  }
  if (vulnerable && SANS_EAU_CHAUDE.test(texte)) {
    signaux.push('sans_eau_chaude_personne_vulnerable');
  }

  const urgence = signaux.length > 0 && !CATEGORIES_JAMAIS_URGENTES.has(categorieCode);
  const consigneEau = urgence && signaux.some((s) => SIGNAUX_EAU.has(s));

  return {
    etat: 'ok',
    categorieCode,
    urgence,
    niveauUrgence: urgence ? 'elevee' : 'aucune',
    consignes: consigneEau ? CONSIGNE_DEGAT_DES_EAUX : null,
    signaux,
  };
}
