/** Política de verba confirmada pela Só Sal em 08/12/2026.
 * 90% permanece reconhecido somente para comparação histórica de fixtures. */
export const PURCHASE_BUYER_SHARE=0.85
export const PURCHASE_DIRECTOR_SHARE=0.15
export function isSupportedBuyerShare(share:number){
 return Number.isFinite(share)&&(Math.abs(share-PURCHASE_BUYER_SHARE)<1e-9||Math.abs(share-0.9)<1e-9)
}
