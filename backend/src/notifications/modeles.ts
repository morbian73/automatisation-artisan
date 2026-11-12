// Textes des SMS et e-mails : fonctions PURES (faciles à relire et à tester).
// Les textes destinés à l'artisan contiennent les coordonnées de SON client : c'est voulu.
// Les textes destinés à un partenaire AVANT acceptation ne contiennent ni nom, ni rue, ni téléphone.
import { formaterTelephone } from '../commun/telephone.ts';

export interface ResumeAppelPourArtisan {
  heure: string;
  urgence: boolean;
  categorie: string | null;
  nomClient: string | null;
  telephoneClient: string | null;
  commune: string | null;
  issue: string;
  rendezVous: string | null;
  description: string | null;
}

const LIBELLES_ISSUE: Record<string, string> = {
  rdv: 'RDV pris',
  mission: 'transmis à un confrère',
  message: 'message à rappeler',
  transfert: 'appel transféré',
  abandon: 'appel interrompu, à rappeler',
  hors_sujet: 'hors sujet',
  hors_zone: 'adresse hors zone',
  faux_appel: 'faux appel',
  erreur: 'erreur technique, à rappeler',
};

export function libelleIssue(issue: string): string {
  return LIBELLES_ISSUE[issue] ?? issue;
}

function tel(numero: string | null): string {
  return numero === null ? 'numéro inconnu' : formaterTelephone(numero);
}

/** SMS court envoyé à l'artisan après chaque appel utile (tâche 1.09). */
export function smsResumeAppel(r: ResumeAppelPourArtisan): string {
  const morceaux = [
    `${r.urgence ? 'URGENT - ' : ''}Appel ${r.heure} : ${libelleIssue(r.issue)}`,
    r.categorie,
    [r.nomClient, tel(r.telephoneClient)].filter((x) => x !== null).join(' '),
    r.commune,
    r.rendezVous === null ? null : `RDV ${r.rendezVous}`,
    r.description,
  ].filter((x): x is string => x !== null && x !== '');
  return morceaux.join(' | ');
}

export function emailResumeAppel(r: ResumeAppelPourArtisan): { sujet: string; texte: string } {
  const lignes = [
    `Appel reçu à ${r.heure}`,
    `Résultat : ${libelleIssue(r.issue)}`,
    `Urgence : ${r.urgence ? 'OUI' : 'non'}`,
    `Type de demande : ${r.categorie ?? 'non précisé'}`,
    `Client : ${r.nomClient ?? 'nom non donné'} — ${tel(r.telephoneClient)}`,
    `Commune : ${r.commune ?? 'non précisée'}`,
    r.rendezVous === null ? null : `Rendez-vous : ${r.rendezVous}`,
    r.description === null ? null : `Demande : ${r.description}`,
    '',
    'Le détail de l’appel est disponible dans votre tableau de bord.',
  ].filter((x): x is string => x !== null);
  return {
    sujet: `${r.urgence ? '[URGENT] ' : ''}Nouvel appel : ${libelleIssue(r.issue)}`,
    texte: lignes.join('\n'),
  };
}

/** Alerte immédiate, envoyée PENDANT l'appel (urgence ou danger). */
export function smsAlerteUrgence(p: {
  motif: 'gaz' | 'urgence';
  categorie: string | null;
  telephoneClient: string | null;
  commune: string | null;
}): string {
  const titre =
    p.motif === 'gaz'
      ? 'ALERTE GAZ : un client signale une odeur de gaz. Consignes de sécurité données, aucun RDV pris.'
      : `URGENCE en cours d’appel${p.categorie === null ? '' : ` (${p.categorie})`}.`;
  return [titre, `Client : ${tel(p.telephoneClient)}`, p.commune]
    .filter((x) => x !== null)
    .join(' ');
}

export function smsConfirmationRdv(p: {
  entreprise: string;
  prenomArtisan: string;
  creneau: string;
  adresse: string | null;
}): string {
  return (
    `${p.entreprise} : votre rendez-vous est confirmé. ${p.prenomArtisan} passera ${p.creneau}` +
    `${p.adresse === null ? '' : `, ${p.adresse}`}. Pour annuler ou déplacer, rappelez ce numéro.`
  );
}

export function smsRdvArtisan(p: {
  creneau: string;
  categorie: string | null;
  nomClient: string | null;
  telephoneClient: string | null;
  adresse: string | null;
}): string {
  return [
    `Nouveau RDV ${p.creneau}`,
    p.categorie,
    [p.nomClient, tel(p.telephoneClient)].filter((x) => x !== null).join(' '),
    p.adresse,
  ]
    .filter((x): x is string => x !== null && x !== '')
    .join(' | ');
}

export function smsAnnulationRdv(p: { entreprise: string; creneau: string }): string {
  return `${p.entreprise} : votre rendez-vous prévu ${p.creneau} est bien annulé.`;
}

export function smsRappelVeille(p: {
  entreprise: string;
  prenomArtisan: string;
  creneau: string;
}): string {
  return (
    `Rappel ${p.entreprise} : ${p.prenomArtisan} passe demain, ${p.creneau}. ` +
    `En cas d’empêchement, rappelez ce numéro.`
  );
}

// ───────────── Réseau de partenaires ─────────────

/** Proposition de mission : volontairement SANS nom, rue ni téléphone du client (RGPD). */
export function smsSollicitation(p: {
  apporteur: string;
  categorie: string;
  commune: string;
  codePostal: string | null;
  creneau: string;
  urgence: boolean;
  tauxCommission: string;
  repondreAvant: string;
  lien: string;
}): string {
  return (
    `${p.urgence ? 'URGENT - ' : ''}Mission proposée par ${p.apporteur} : ${p.categorie}, ` +
    `${p.commune}${p.codePostal === null ? '' : ` (${p.codePostal})`}, ${p.creneau}. ` +
    `Commission convenue : ${p.tauxCommission} %. Répondez avant ${p.repondreAvant} : ${p.lien}`
  );
}

/** Coordonnées complètes, envoyées au partenaire APRÈS son acceptation uniquement. */
export function smsMissionAccepteePartenaire(p: {
  creneau: string;
  nomClient: string | null;
  telephoneClient: string | null;
  adresse: string | null;
  description: string | null;
}): string {
  return [
    `Mission confirmée ${p.creneau}`,
    [p.nomClient, tel(p.telephoneClient)].filter((x) => x !== null).join(' '),
    p.adresse,
    p.description,
  ]
    .filter((x): x is string => x !== null && x !== '')
    .join(' | ');
}

export function smsMissionAccepteeClient(p: {
  apporteur: string;
  partenaire: string;
  creneau: string;
}): string {
  return (
    `${p.apporteur} : votre demande est prise en charge par ${p.partenaire}, artisan partenaire. ` +
    `Rendez-vous confirmé ${p.creneau}. Pour annuler, rappelez ce numéro.`
  );
}

export function smsMissionAccepteeApporteur(p: {
  partenaire: string;
  creneau: string;
  tauxCommission: string;
}): string {
  return (
    `Votre mission a été acceptée par ${p.partenaire} (${p.creneau}). ` +
    `Commission prévue : ${p.tauxCommission} % du montant HT.`
  );
}

export function smsMissionEchecClient(p: { apporteur: string }): string {
  return `Aucun artisan n’est disponible sur ce créneau. ${p.apporteur} vous recontacte rapidement.`;
}

export function smsMissionEchecApporteur(p: {
  telephoneClient: string | null;
  categorie: string | null;
}): string {
  return (
    `Aucun partenaire disponible pour la demande${p.categorie === null ? '' : ` (${p.categorie})`}. ` +
    `Client à rappeler : ${tel(p.telephoneClient)}.`
  );
}

export function emailLienMagique(p: { lien: string; minutes: number }): {
  sujet: string;
  texte: string;
} {
  return {
    sujet: 'Votre lien de connexion',
    texte:
      `Bonjour,\n\nCliquez sur ce lien pour vous connecter à votre tableau de bord :\n${p.lien}\n\n` +
      `Ce lien est valable ${String(p.minutes)} minutes et ne peut servir qu’une fois.\n` +
      `Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.`,
  };
}
