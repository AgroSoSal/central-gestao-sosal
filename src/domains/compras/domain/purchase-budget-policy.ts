/** Regra efetiva de OTB!R24 da Gestão Zacarini 2.3.14.
 * 85% permanece aceito apenas como entrada explícita para cenários anteriores. */
export const PURCHASE_BUYER_SHARE=0.9
export const PURCHASE_DIRECTOR_SHARE=0.1
export function isSupportedBuyerShare(share:number){
 return Number.isFinite(share)&&(Math.abs(share-PURCHASE_BUYER_SHARE)<1e-9||Math.abs(share-0.85)<1e-9)
}
