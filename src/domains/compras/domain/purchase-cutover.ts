// Protocolos confirmados como testes e cancelados na virada. Preservados no banco para auditoria.
// Numeração comercial é por filial: nunca usar 9701 como corte numérico para toda a rede.
const archivedTestProtocols=new Set([15,20,21,22])
export function isArchivedPurchaseTest(protocol:number):boolean {
 return archivedTestProtocols.has(protocol)
}
