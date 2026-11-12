// Calcul de la commission d'apport d'affaires : fonction PURE.
// Tous les montants sont manipulés en CENTIMES (entiers) pour éviter les erreurs d'arrondi.
// Rappel (PRD §6) : aucun paiement ni redistribution automatique. On ne fait que calculer et suivre.

export type StatutCommission = 'prevue' | 'due' | 'payee' | 'annulee';

/** « 123,45 » ou 123.45 → 12345 centimes. Lève une erreur si le montant est invalide ou négatif. */
export function eurosVersCentimes(montant: string | number): number {
  const texte = String(montant).trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(texte)) {
    throw new Error('Montant invalide : nombre positif avec au plus 2 décimales attendu');
  }
  const [euros, decimales = ''] = texte.split('.');
  return Number(euros) * 100 + Number(decimales.padEnd(2, '0'));
}

export function centimesVersEuros(centimes: number): string {
  return `${Math.trunc(centimes / 100)}.${String(centimes % 100).padStart(2, '0')}`;
}

/**
 * Commission = montant HT × taux, arrondie au centime le plus proche (0,5 centime arrondi au-dessus).
 * `tauxPourcent` : 10 pour 10 %, 12.5 pour 12,5 %. Au plus 2 décimales.
 */
export function calculerCommissionCentimes(
  montantHtCentimes: number,
  tauxPourcent: number,
): number {
  if (!Number.isInteger(montantHtCentimes) || montantHtCentimes < 0) {
    throw new Error('Montant HT invalide');
  }
  if (!(tauxPourcent >= 0 && tauxPourcent <= 100)) throw new Error('Taux invalide (0 à 100 %)');
  const tauxCentiemes = Math.round(tauxPourcent * 100);
  // Entiers uniquement : montant (centimes) × taux (centièmes de %) / 10 000.
  return Math.floor((montantHtCentimes * tauxCentiemes + 5000) / 10000);
}

const TRANSITIONS: Record<StatutCommission, readonly StatutCommission[]> = {
  prevue: ['due', 'annulee'],
  due: ['payee', 'annulee'],
  payee: [],
  annulee: [],
};

export function transitionCommissionPermise(de: StatutCommission, vers: StatutCommission): boolean {
  return TRANSITIONS[de].includes(vers);
}
