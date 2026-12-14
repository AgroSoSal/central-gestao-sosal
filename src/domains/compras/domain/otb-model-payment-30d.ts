/** Projeção 12M!C678:N692: compras do modelo (não parcelas reais).
 * O Excel converte cada prazo em meses de 30 dias e reparte entre dois meses. */
export function modelPaymentFractions(paymentDays:number) {
 const offset=Math.floor(paymentDays/30),remainder=paymentDays%30
 return {offset,first:(30-remainder)/30,second:remainder/30}
}
