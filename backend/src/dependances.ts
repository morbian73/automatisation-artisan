// Tout ce dont les modules ont besoin pour fonctionner, créé une seule fois au démarrage.
// Les tests fournissent les mêmes objets avec de faux fournisseurs et une horloge réglable.
import type { Bdd } from './bdd/client.ts';
import type { FournisseurAgenda } from './calendrier/agenda.ts';
import type { Horloge } from './commun/horloge.ts';
import type { Config } from './config.ts';
import type { FournisseurEmail, FournisseurSms } from './fournisseurs/messagerie.ts';
import type { Geocodeur } from './geocodage/geocodeur.ts';

export interface Dependances {
  config: Config;
  bdd: Bdd;
  horloge: Horloge;
  sms: FournisseurSms;
  email: FournisseurEmail;
  agenda: FournisseurAgenda;
  geocodeur: Geocodeur;
}
