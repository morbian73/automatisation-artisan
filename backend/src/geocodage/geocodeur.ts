// Géocodage : transformer une adresse dictée en adresse normalisée (commune, code INSEE, position).
// - FauxGeocodeur : petite table de communes, sans réseau (développement et tests).
// - GeocodeurGeoplateforme : service public français (IGN), gratuit et sans clé.
import { z } from 'zod';

import { normaliserTexte } from '../agent/qualification.ts';
import type { Position } from '../calendrier/zone.ts';

export interface AdresseTrouvee {
  libelle: string;
  code_postal: string;
  commune: string;
  code_insee: string;
  position: Position;
  /** Confiance entre 0 et 1. */
  score: number;
  /** Vrai si le résultat désigne une rue ou un numéro, pas seulement une commune. */
  precise: boolean;
}

export interface Geocodeur {
  readonly nom: string;
  chercher: (texte: string) => Promise<AdresseTrouvee[]>;
}

export class ErreurGeocodage extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErreurGeocodage';
  }
}

interface CommuneConnue {
  nom: string;
  code_insee: string;
  codes_postaux: string[];
  position: Position;
}

/** Communes du pilote (Grand Chambéry, Grand Lac, Grand Annecy) et quelques villes hors zone. */
export const COMMUNES_CONNUES: readonly CommuneConnue[] = [
  {
    nom: 'Chambéry',
    code_insee: '73065',
    codes_postaux: ['73000'],
    position: { latitude: 45.5646, longitude: 5.9178 },
  },
  {
    nom: 'La Motte-Servolex',
    code_insee: '73179',
    codes_postaux: ['73290'],
    position: { latitude: 45.5969, longitude: 5.8778 },
  },
  {
    nom: 'Cognin',
    code_insee: '73087',
    codes_postaux: ['73160'],
    position: { latitude: 45.5606, longitude: 5.8914 },
  },
  {
    nom: 'La Ravoire',
    code_insee: '73213',
    codes_postaux: ['73490'],
    position: { latitude: 45.5556, longitude: 5.9606 },
  },
  {
    nom: 'Bassens',
    code_insee: '73031',
    codes_postaux: ['73000'],
    position: { latitude: 45.5764, longitude: 5.9428 },
  },
  {
    nom: 'Barberaz',
    code_insee: '73029',
    codes_postaux: ['73000'],
    position: { latitude: 45.5544, longitude: 5.9397 },
  },
  {
    nom: 'Aix-les-Bains',
    code_insee: '73008',
    codes_postaux: ['73100'],
    position: { latitude: 45.6886, longitude: 5.9153 },
  },
  {
    nom: 'Le Bourget-du-Lac',
    code_insee: '73051',
    codes_postaux: ['73370'],
    position: { latitude: 45.6456, longitude: 5.8558 },
  },
  {
    nom: 'Grésy-sur-Aix',
    code_insee: '73128',
    codes_postaux: ['73100'],
    position: { latitude: 45.7222, longitude: 5.9278 },
  },
  {
    nom: 'Tresserve',
    code_insee: '73300',
    codes_postaux: ['73100'],
    position: { latitude: 45.6756, longitude: 5.8989 },
  },
  {
    nom: 'Annecy',
    code_insee: '74010',
    codes_postaux: ['74000', '74600', '74940', '74960', '74370'],
    position: { latitude: 45.8992, longitude: 6.1294 },
  },
  {
    nom: 'Épagny Metz-Tessy',
    code_insee: '74112',
    codes_postaux: ['74330', '74370'],
    position: { latitude: 45.9361, longitude: 6.0892 },
  },
  {
    nom: 'Poisy',
    code_insee: '74213',
    codes_postaux: ['74330'],
    position: { latitude: 45.9206, longitude: 6.0631 },
  },
  {
    nom: 'Rumilly',
    code_insee: '74225',
    codes_postaux: ['74150'],
    position: { latitude: 45.8661, longitude: 5.9442 },
  },
  {
    nom: 'Albertville',
    code_insee: '73011',
    codes_postaux: ['73200'],
    position: { latitude: 45.6758, longitude: 6.3925 },
  },
  {
    nom: 'Lyon',
    code_insee: '69123',
    codes_postaux: [
      '69001',
      '69002',
      '69003',
      '69004',
      '69005',
      '69006',
      '69007',
      '69008',
      '69009',
    ],
    position: { latitude: 45.764, longitude: 4.8357 },
  },
  {
    nom: 'Grenoble',
    code_insee: '38185',
    codes_postaux: ['38000', '38100'],
    position: { latitude: 45.1885, longitude: 5.7245 },
  },
  {
    nom: 'Paris',
    code_insee: '75056',
    codes_postaux: ['75001'],
    position: { latitude: 48.8566, longitude: 2.3522 },
  },
];

/** Faux géocodeur : reconnaît le nom d'une commune connue (ou son code postal) dans le texte. */
export class FauxGeocodeur implements Geocodeur {
  readonly nom = 'faux';
  enPanne = false;

  chercher(texte: string): Promise<AdresseTrouvee[]> {
    if (this.enPanne) return Promise.reject(new ErreurGeocodage('Faux géocodeur en panne'));
    const t = ` ${normaliserTexte(texte).replace(/[,;]/g, ' ').replace(/-/g, ' ')} `;
    const codePostal = /\b(\d{5})\b/.exec(t)?.[1];
    const precise = /\b\d{1,4}( ?(bis|ter))? /.test(t.replace(/\b\d{5}\b/, ''));

    const parNom = COMMUNES_CONNUES.filter((c) =>
      t.includes(` ${normaliserTexte(c.nom).replace(/-/g, ' ')} `),
    );
    let trouvees = parNom;
    if (parNom.length === 0 && codePostal !== undefined) {
      trouvees = COMMUNES_CONNUES.filter((c) => c.codes_postaux.includes(codePostal));
    } else if (parNom.length > 1) {
      const affinees =
        codePostal === undefined ? [] : parNom.filter((c) => c.codes_postaux.includes(codePostal));
      if (affinees.length > 0) {
        trouvees = affinees;
      } else {
        // « 3 route de Lyon à Cognin » : la commune est celle qui est citée en dernier.
        const position = (c: CommuneConnue): number =>
          t.lastIndexOf(` ${normaliserTexte(c.nom).replace(/-/g, ' ')} `);
        trouvees = [...parNom].sort((x, y) => position(y) - position(x)).slice(0, 1);
      }
    }

    const rue = texte
      .replace(/\b\d{5}\b/g, '')
      .replace(/,/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return Promise.resolve(
      trouvees.map((c) => {
        const cp =
          codePostal !== undefined && c.codes_postaux.includes(codePostal)
            ? codePostal
            : (c.codes_postaux[0] ?? '');
        const sansCommune = rue
          // Retire la commune en fin de texte (« … à Cognin »), pas un nom de rue (« route de Lyon »).
          .replace(new RegExp(`(\\s+à)?\\s*${c.nom.replace(/[-\s]/g, '[-\\s]')}\\s*$`, 'i'), '')
          .trim();
        return {
          libelle:
            precise && sansCommune !== '' ? `${sansCommune}, ${cp} ${c.nom}` : `${cp} ${c.nom}`,
          code_postal: cp,
          commune: c.nom,
          code_insee: c.code_insee,
          position: c.position,
          score: trouvees.length === 1 ? 0.9 : 0.5,
          precise,
        };
      }),
    );
  }
}

const schemaReponse = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        label: z.string(),
        score: z.number(),
        postcode: z.string().optional(),
        citycode: z.string().optional(),
        city: z.string().optional(),
        type: z.string().optional(),
      }),
    }),
  ),
});

/** Géoplateforme (IGN) : https://data.geopf.fr/geocodage — service public, sans clé. */
export class GeocodeurGeoplateforme implements Geocodeur {
  readonly nom = 'geoplateforme';
  private readonly url: string;
  private readonly delaiMs: number;

  constructor(url: string, delaiMs = 1200) {
    this.url = url.replace(/\/$/, '');
    this.delaiMs = delaiMs;
  }

  async chercher(texte: string): Promise<AdresseTrouvee[]> {
    const adresse = `${this.url}/search?${new URLSearchParams({ q: texte, limit: '3' }).toString()}`;
    let brut: unknown;
    try {
      const reponse = await fetch(adresse, { signal: AbortSignal.timeout(this.delaiMs) });
      if (!reponse.ok) throw new ErreurGeocodage(`Géocodage : HTTP ${String(reponse.status)}`);
      brut = await reponse.json();
    } catch (erreur) {
      if (erreur instanceof ErreurGeocodage) throw erreur;
      throw new ErreurGeocodage('Géocodage injoignable ou trop lent');
    }
    const analyse = schemaReponse.safeParse(brut);
    if (!analyse.success) throw new ErreurGeocodage('Géocodage : réponse inattendue');

    const resultats: AdresseTrouvee[] = [];
    for (const f of analyse.data.features) {
      const p = f.properties;
      if (p.postcode === undefined || p.citycode === undefined || p.city === undefined) continue;
      resultats.push({
        libelle: p.label,
        code_postal: p.postcode,
        commune: p.city,
        code_insee: p.citycode,
        position: { latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0] },
        score: p.score,
        precise: p.type === 'housenumber' || p.type === 'street',
      });
    }
    return resultats;
  }
}

export function creerGeocodeur(nom: 'faux' | 'geoplateforme', url: string): Geocodeur {
  return nom === 'faux' ? new FauxGeocodeur() : new GeocodeurGeoplateforme(url);
}
