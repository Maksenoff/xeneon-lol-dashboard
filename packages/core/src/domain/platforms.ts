/**
 * Plateformes de jeu et régions de routage de l'API Riot.
 * Account-V1 et Match-V5 passent par la région ; les autres APIs par la plateforme.
 */

export const PLATFORM_TO_REGION = {
  euw1: 'europe',
  eun1: 'europe',
  tr1: 'europe',
  ru: 'europe',
  me1: 'europe',
  na1: 'americas',
  br1: 'americas',
  la1: 'americas',
  la2: 'americas',
  kr: 'asia',
  jp1: 'asia',
  oc1: 'sea',
  ph2: 'sea',
  sg2: 'sea',
  th2: 'sea',
  tw2: 'sea',
  vn2: 'sea',
} as const;

export type Platform = keyof typeof PLATFORM_TO_REGION;
export type RoutingRegion = (typeof PLATFORM_TO_REGION)[Platform];

export const PLATFORMS = Object.keys(PLATFORM_TO_REGION) as Platform[];

export function isPlatform(value: string): value is Platform {
  return Object.prototype.hasOwnProperty.call(PLATFORM_TO_REGION, value);
}

export function regionOf(platform: Platform): RoutingRegion {
  return PLATFORM_TO_REGION[platform];
}
