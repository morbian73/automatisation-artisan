// Règles de zone d'intervention : fonctions PURES.
// Une adresse est dans la zone si sa commune (code INSEE) est dans la liste,
// OU si elle se trouve à moins de `rayon_km` du centre déclaré par l'artisan.

export interface Position {
  latitude: number;
  longitude: number;
}

export interface Zone {
  communes: readonly string[];
  centre?: Position | undefined;
  rayonKm?: number | undefined;
}

export interface Lieu {
  codeInsee: string;
  position?: Position | undefined;
}

const RAYON_TERRE_KM = 6371;
const radians = (degres: number): number => (degres * Math.PI) / 180;

/** Distance à vol d'oiseau entre deux points (formule de haversine), en kilomètres. */
export function distanceKm(a: Position, b: Position): number {
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAYON_TERRE_KM * Math.asin(Math.sqrt(h));
}

export function distanceAuCentreKm(lieu: Lieu, zone: Zone): number | undefined {
  if (lieu.position === undefined || zone.centre === undefined) return undefined;
  return distanceKm(lieu.position, zone.centre);
}

export function estDansZone(lieu: Lieu, zones: readonly Zone[]): boolean {
  return zones.some((zone) => {
    if (zone.communes.includes(lieu.codeInsee)) return true;
    const distance = distanceAuCentreKm(lieu, zone);
    return distance !== undefined && zone.rayonKm !== undefined && distance <= zone.rayonKm;
  });
}
