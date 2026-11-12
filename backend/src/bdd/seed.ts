// Données de départ : référentiel (métiers, catégories) et entreprises de DÉMONSTRATION.
// Tous les numéros de téléphone utilisés ici appartiennent aux plages réservées par l'ARCEP
// pour la fiction (04 65 71 xx xx et 06 39 98 xx xx) : ils n'appartiennent à personne.
import { CATEGORIES, METIERS } from '../referentiel/metiers.ts';
import type { Bdd } from './client.ts';

export async function semerReferentiel(bdd: Bdd): Promise<void> {
  for (const m of METIERS) {
    await bdd.metier.upsert({
      where: { code: m.code },
      create: { code: m.code, nom: m.nom, actif: m.actif },
      update: { nom: m.nom, actif: m.actif },
    });
  }
  for (const c of CATEGORIES) {
    const metier = await bdd.metier.findUniqueOrThrow({ where: { code: c.metier } });
    const donnees = {
      metier_id: metier.id,
      nom: c.nom,
      duree_defaut_min: c.dureeMin,
      questions: c.questions,
    };
    await bdd.categorieIntervention.upsert({
      where: { code: c.code },
      create: { code: c.code, ...donnees },
      update: donnees,
    });
  }
}

export interface NouvelleEntreprise {
  raison_sociale: string;
  prenom: string;
  nom: string;
  /** Numéro de l'assistant (celui que les clients appellent), format E.164. */
  numero: string;
  /** Mobile de l'artisan, format E.164. */
  mobile: string;
  email?: string;
  metier?: string;
  /** Codes INSEE des communes couvertes. */
  communes: string[];
  centre?: { latitude: number; longitude: number; rayon_km: number };
  accepte_missions?: boolean;
  accepte_urgences?: boolean;
  accepte_weekend?: boolean;
  transfert_actif?: boolean;
  /** Vrai : le compte créé est administrateur de la plateforme. */
  admin?: boolean;
  /** Codes des catégories réalisées ; par défaut : toutes. */
  categories?: string[];
  /** Plages hebdomadaires ; par défaut : du lundi au vendredi, 8 h–12 h et 13 h 30–18 h. */
  horaires?: { jour: number; debut: string; fin: string }[];
}

export interface EntrepriseCreee {
  entreprise_id: string;
  artisan_id: string;
  numero: string;
  mobile: string;
}

const HORAIRES_STANDARD = [1, 2, 3, 4, 5].flatMap((jour) => [
  { jour, debut: '08:00', fin: '12:00' },
  { jour, debut: '13:30', fin: '18:00' },
]);

/** Crée une entreprise prête à recevoir des appels (un artisan, son numéro, ses réglages). */
export async function creerEntrepriseComplete(
  bdd: Bdd,
  e: NouvelleEntreprise,
): Promise<EntrepriseCreee> {
  const metier = await bdd.metier.findUnique({ where: { code: e.metier ?? 'plomberie' } });
  const entreprise = await bdd.entreprise.create({
    data: {
      raison_sociale: e.raison_sociale,
      email_contact: e.email ?? null,
      telephone_contact: e.mobile,
      metier_id: metier?.id ?? null,
    },
  });
  const artisan = await bdd.artisan.create({
    data: {
      entreprise_id: entreprise.id,
      prenom: e.prenom,
      nom: e.nom,
      telephone_mobile: e.mobile,
      email: e.email ?? null,
      accepte_missions: e.accepte_missions ?? false,
      accepte_urgences: e.accepte_urgences ?? false,
      accepte_weekend: e.accepte_weekend ?? false,
    },
  });
  await bdd.numeroTelephone.create({
    data: { entreprise_id: entreprise.id, numero: e.numero, fournisseur: 'faux' },
  });
  await bdd.parametresAssistant.create({
    data: {
      entreprise_id: entreprise.id,
      numero_transfert: e.mobile,
      transfert_actif: e.transfert_actif ?? false,
    },
  });
  await bdd.horaireTravail.createMany({
    data: (e.horaires ?? HORAIRES_STANDARD).map((h) => ({ artisan_id: artisan.id, ...h })),
  });
  await bdd.zoneIntervention.create({
    data: {
      artisan_id: artisan.id,
      communes: e.communes,
      centre_latitude: e.centre?.latitude ?? null,
      centre_longitude: e.centre?.longitude ?? null,
      rayon_km: e.centre?.rayon_km ?? null,
    },
  });
  const categories = await bdd.categorieIntervention.findMany({
    where: e.categories === undefined ? {} : { code: { in: e.categories } },
  });
  await bdd.artisanCategorie.createMany({
    data: categories.map((c) => ({ artisan_id: artisan.id, categorie_id: c.id })),
  });
  await bdd.connexionCalendrier.create({ data: { artisan_id: artisan.id, fournisseur: 'faux' } });
  if (e.email !== undefined) {
    await bdd.utilisateur.create({
      data: {
        entreprise_id: entreprise.id,
        email: e.email.toLowerCase(),
        nom: `${e.prenom} ${e.nom}`,
        role: e.admin === true ? 'admin_plateforme' : 'proprietaire',
      },
    });
  }
  return {
    entreprise_id: entreprise.id,
    artisan_id: artisan.id,
    numero: e.numero,
    mobile: e.mobile,
  };
}

export const NUMERO_DEMO = '+33465710001';

export const ENTREPRISES_DEMO: readonly NouvelleEntreprise[] = [
  {
    raison_sociale: 'Plomberie Démo Chambéry',
    prenom: 'Julien',
    nom: 'Démo',
    numero: NUMERO_DEMO,
    mobile: '+33639980001',
    email: 'julien@demo.invalid',
    communes: ['73065', '73179', '73087', '73213', '73031', '73029'],
    centre: { latitude: 45.5646, longitude: 5.9178, rayon_km: 10 },
    transfert_actif: true,
  },
  {
    raison_sociale: 'Chauffage Démo Aix',
    prenom: 'Sophie',
    nom: 'Démo',
    numero: '+33465710002',
    mobile: '+33639980002',
    email: 'sophie@demo.invalid',
    metier: 'chauffage',
    communes: ['73008', '73128', '73300', '73051', '73065'],
    centre: { latitude: 45.6886, longitude: 5.9153, rayon_km: 20 },
    accepte_missions: true,
    accepte_urgences: true,
  },
  {
    raison_sociale: 'Sanitaire Démo Annecy',
    prenom: 'Marc',
    nom: 'Démo',
    numero: '+33465710003',
    mobile: '+33639980003',
    email: 'marc@demo.invalid',
    communes: ['74010', '74112', '74213', '73008', '73065'],
    centre: { latitude: 45.8992, longitude: 6.1294, rayon_km: 15 },
    accepte_missions: true,
    accepte_urgences: false,
  },
];

/** Crée les entreprises de démonstration si elles n'existent pas encore. */
export async function semerDemo(bdd: Bdd): Promise<void> {
  await semerReferentiel(bdd);
  for (const e of ENTREPRISES_DEMO) {
    const existe = await bdd.numeroTelephone.findUnique({ where: { numero: e.numero } });
    if (existe === null) await creerEntrepriseComplete(bdd, e);
  }

  // Réseau de démonstration : Chambéry transmet à Aix (favori) puis à Annecy.
  const idDe = async (numero: string): Promise<string> =>
    (await bdd.numeroTelephone.findUniqueOrThrow({ where: { numero } })).entreprise_id;
  const [chambery, aix, annecy] = await Promise.all(ENTREPRISES_DEMO.map((e) => idDe(e.numero)));
  if (chambery === undefined || aix === undefined || annecy === undefined) return;
  for (const [partenaire, priorite] of [
    [aix, 1],
    [annecy, 2],
  ] as const) {
    await bdd.partenariat.upsert({
      where: { apporteur_id_partenaire_id: { apporteur_id: chambery, partenaire_id: partenaire } },
      create: {
        apporteur_id: chambery,
        partenaire_id: partenaire,
        taux_commission: 10,
        priorite,
        statut: 'actif',
      },
      update: {},
    });
  }
}
