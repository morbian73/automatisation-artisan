// Envoi de SMS et d'e-mails : une interface commune, et des « faux » fournisseurs pour le
// développement (aucun compte, aucune dépense). Les vrais adaptateurs (Twilio, Brevo) seront
// ajoutés quand le fondateur aura créé les comptes : voir docs/JOURNAL_AUTONOME.md.

export interface MessageSms {
  destinataire: string;
  texte: string;
}

export interface MessageEmail {
  destinataire: string;
  sujet: string;
  texte: string;
}

export interface ResultatEnvoi {
  /** Identifiant du message chez le fournisseur. */
  id: string;
}

export interface FournisseurSms {
  readonly nom: string;
  envoyer: (message: MessageSms) => Promise<ResultatEnvoi>;
}

export interface FournisseurEmail {
  readonly nom: string;
  envoyer: (message: MessageEmail) => Promise<ResultatEnvoi>;
}

/**
 * Faux fournisseur de SMS : n'envoie rien. Le message reste consultable dans la table
 * `notifications` (et via GET /dev/notifications en développement).
 * `enPanne = true` simule une panne du fournisseur (tests).
 */
export class FauxSms implements FournisseurSms {
  readonly nom = 'faux';
  readonly envoyes: MessageSms[] = [];
  enPanne = false;

  envoyer(message: MessageSms): Promise<ResultatEnvoi> {
    if (this.enPanne)
      return Promise.reject(new Error('Faux fournisseur SMS en panne (simulation)'));
    this.envoyes.push(message);
    return Promise.resolve({ id: `faux-sms-${String(this.envoyes.length)}` });
  }
}

export class FauxEmail implements FournisseurEmail {
  readonly nom = 'faux';
  readonly envoyes: MessageEmail[] = [];
  enPanne = false;

  envoyer(message: MessageEmail): Promise<ResultatEnvoi> {
    if (this.enPanne) {
      return Promise.reject(new Error('Faux fournisseur e-mail en panne (simulation)'));
    }
    this.envoyes.push(message);
    return Promise.resolve({ id: `faux-email-${String(this.envoyes.length)}` });
  }
}

export class FournisseurNonBranche extends Error {
  constructor(nom: string) {
    super(
      `Le fournisseur « ${nom} » n'est pas encore branché. Utilisez la valeur « faux » dans .env ` +
        `(voir docs/JOURNAL_AUTONOME.md, section « À faire par le fondateur »).`,
    );
    this.name = 'FournisseurNonBranche';
  }
}

export function creerFournisseurSms(nom: 'faux' | 'twilio'): FournisseurSms {
  if (nom === 'faux') return new FauxSms();
  throw new FournisseurNonBranche(nom);
}

export function creerFournisseurEmail(nom: 'faux' | 'brevo'): FournisseurEmail {
  if (nom === 'faux') return new FauxEmail();
  throw new FournisseurNonBranche(nom);
}
