/** Títulos vencidos não integram a agenda futura. A reserva é apenas
 * uma simulação de pagamento integral na data-base, sem alterar títulos. */
export function readOverduePayables2314(raw:unknown,error:unknown,base:string,expectedImport:string|null|undefined){
 if(error||!Array.isArray(raw)||raw.length!==1||!expectedImport)return null
 const r=raw[0]
 if(!r||typeof r!=="object"||r.data_base!==base||typeof r.ultima_importacao!=="string"||!Number.isFinite(Date.parse(expectedImport))||Date.parse(r.ultima_importacao)!==Date.parse(expectedImport))return null
 if(r.titulos_invalidos===null||r.titulos_vencidos===null||r.valor_vencido===null||r.valor_vencido==="")return null
 const invalid=Number(r.titulos_invalidos),count=Number(r.titulos_vencidos),amount=Number(r.valor_vencido)
 if(invalid!==0||!Number.isSafeInteger(count)||count<0||!Number.isFinite(amount)||amount<0||amount>1e12||(!count&&amount!==0))return null
 return {amount,count,importedAt:r.ultima_importacao as string}
}
