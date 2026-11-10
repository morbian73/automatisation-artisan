import { afterAll, describe, expect, inject, it } from 'vitest';

import { creerBdd } from './client.ts';

const bdd = creerBdd(inject('urlBdd'));
afterAll(() => bdd.$disconnect());

describe('base de données (test d’intégration, tâche 1.02)', () => {
  it('insère puis relit une entreprise', async () => {
    const creee = await bdd.entreprise.create({
      data: { raison_sociale: 'Plomberie Test 1.02', offre: 'essentiel' },
    });

    const relue = await bdd.entreprise.findUniqueOrThrow({ where: { id: creee.id } });

    expect(relue.raison_sociale).toBe('Plomberie Test 1.02');
    expect(relue.fuseau).toBe('Europe/Paris');
    expect(relue.actif).toBe(true);
    expect(relue.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rattache artisan, client, appel et demande à leur entreprise', async () => {
    const entreprise = await bdd.entreprise.create({ data: { raison_sociale: 'Chauffage Test' } });
    const artisan = await bdd.artisan.create({
      data: {
        entreprise_id: entreprise.id,
        prenom: 'Camille',
        nom: 'Martin',
        telephone_mobile: '+33600000001',
      },
    });
    const client = await bdd.client.create({
      data: { entreprise_id: entreprise.id, telephone: '+33600000002', nom: 'Dupont' },
    });
    const appel = await bdd.appel.create({
      data: {
        entreprise_id: entreprise.id,
        fournisseur_call_id: `test-1.02-${entreprise.id}`,
        numero_appele: '+33400000000',
        debut: new Date('2026-11-10T09:00:00Z'),
      },
    });
    const demande = await bdd.demande.create({
      data: {
        entreprise_id: entreprise.id,
        appel_id: appel.id,
        client_id: client.id,
        description: 'Fuite sous l’évier',
      },
    });

    expect(artisan.accepte_missions).toBe(false);
    expect(demande.statut).toBe('nouvelle');
    const comptes = await bdd.demande.count({ where: { entreprise_id: entreprise.id } });
    expect(comptes).toBe(1);
  });

  it('refuse deux appels avec le même identifiant fournisseur', async () => {
    const entreprise = await bdd.entreprise.create({ data: { raison_sociale: 'Doublon Test' } });
    const donnees = {
      entreprise_id: entreprise.id,
      fournisseur_call_id: `doublon-${entreprise.id}`,
      numero_appele: '+33400000000',
      debut: new Date('2026-11-10T09:00:00Z'),
    };
    await bdd.appel.create({ data: donnees });
    await expect(bdd.appel.create({ data: donnees })).rejects.toThrow();
  });
});
