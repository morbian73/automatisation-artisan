// Données de référence (docs/MODELE_DONNEES.md §5 et docs/FLUX_APPEL.md §4).
// Ajouter un métier = ajouter des lignes ici : aucun autre code à modifier.

export interface MetierReference {
  code: string;
  nom: string;
  actif: boolean;
}

export interface CategorieReference {
  code: string;
  metier: string;
  nom: string;
  dureeMin: number;
  questions: string[];
}

export const METIERS: readonly MetierReference[] = [
  { code: 'plomberie', nom: 'Plomberie', actif: true },
  { code: 'chauffage', nom: 'Chauffage', actif: true },
  { code: 'electricite', nom: 'Électricité', actif: false },
  { code: 'serrurerie', nom: 'Serrurerie', actif: false },
  { code: 'vitrerie', nom: 'Vitrerie', actif: false },
];

export const CATEGORIES: readonly CategorieReference[] = [
  {
    code: 'fuite',
    metier: 'plomberie',
    nom: 'Fuite d’eau',
    dureeMin: 90,
    questions: [
      'Où se trouve la fuite (sous l’évier, WC, plafond, compteur) ?',
      'L’eau coule-t-elle en continu ?',
      'Avez-vous pu couper l’arrivée d’eau ?',
    ],
  },
  {
    code: 'canalisation_bouchee',
    metier: 'plomberie',
    nom: 'Canalisation bouchée',
    dureeMin: 90,
    questions: [
      'Quel équipement est bouché (évier, WC, douche, toutes les évacuations) ?',
      'Y a-t-il un débordement ?',
    ],
  },
  {
    code: 'chauffe_eau',
    metier: 'plomberie',
    nom: 'Chauffe-eau',
    dureeMin: 120,
    questions: [
      'Quel type de chauffe-eau (électrique, gaz, thermodynamique) ?',
      'Connaissez-vous sa marque ou son âge ?',
      'Quel est le symptôme (plus d’eau chaude, fuite, disjoncte) ?',
    ],
  },
  {
    code: 'chauffage_chaudiere',
    metier: 'chauffage',
    nom: 'Chauffage / chaudière',
    dureeMin: 120,
    questions: [
      'Quel type de chauffage (gaz, fioul, granulés, pompe à chaleur) ?',
      'Y a-t-il un message d’erreur ?',
      'Les radiateurs sont-ils froids ?',
    ],
  },
  {
    code: 'installation',
    metier: 'plomberie',
    nom: 'Installation',
    dureeMin: 60,
    questions: [
      'Que souhaitez-vous installer (sanitaire, cuisine, salle de bain, chauffe-eau neuf) ?',
      'Le matériel est-il déjà acheté ?',
    ],
  },
  {
    code: 'devis',
    metier: 'plomberie',
    nom: 'Devis',
    dureeMin: 60,
    questions: ['Quelle est la nature des travaux ?', 'Quel délai souhaitez-vous ?'],
  },
  {
    code: 'depannage_autre',
    metier: 'plomberie',
    nom: 'Autre dépannage',
    dureeMin: 90,
    questions: ['Pouvez-vous décrire le problème ?'],
  },
];

export const CONSIGNE_DEGAT_DES_EAUX =
  'Si vous le pouvez, coupez l’arrivée d’eau générale, souvent près du compteur. ' +
  'Évitez de toucher aux prises ou appareils électriques mouillés.';

export const CONSIGNE_GAZ =
  'Ne touchez à aucun interrupteur, n’allumez rien, ouvrez les fenêtres, sortez du logement ' +
  'et appelez Urgence Sécurité Gaz au 0 800 47 33 33 ou le 112.';
