/** Liquidação Lojas!K25 e Estoque Parado!H8 (2.3.14). Somente
 * indicação gerencial de um SKU; nenhuma movimentação automática. */
export type LiquidationPosition2314={filial:string;produto_cod:string;situacao:string;qtde_estoque:number|string|null;valor_estoque:number|string|null;previsto_90d:number|string|null;valor_parado:number|string|null;motivo_exclusao:string|null}
const branches=["BDS","CG","RIO","CX","PG","AN"]
const n=(x:unknown):number|null=>{if(typeof x!=="number"&&(typeof x!=="string"||!x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&v>=0?v:null}
export function liquidationSku2314(rows:readonly LiquidationPosition2314[],limit:number){
 if(!rows.length||!Number.isInteger(limit)||limit<1||limit>365||new Set(rows.map(r=>r.produto_cod)).size!==1||new Set(rows.map(r=>r.filial)).size!==rows.length||rows.some(r=>!branches.includes(r.filial)||r.motivo_exclusao||r.situacao==="excluido"||r.situacao==="indisponivel"))return null
 const data=rows.map(r=>({...r,q:n(r.qtde_estoque),stock:n(r.valor_estoque),demand:n(r.previsto_90d),frozen:n(r.valor_parado)}))
 if(data.some(r=>r.q===null||r.stock===null||r.demand===null||r.frozen===null||r.frozen>r.stock))return null
 const stock=data.reduce((s,r)=>s+r.stock!,0),quantity=data.reduce((s,r)=>s+r.q!,0),demand=data.reduce((s,r)=>s+r.demand!,0),storeFrozen=data.reduce((s,r)=>s+r.frozen!,0)
 if(quantity<=0||stock<=0)return null
 const networkFrozen=demand<=0?stock:Math.max(0,stock-stock/quantity*demand/90*limit)
 const actions=data.filter(r=>r.frozen!>0&&["sem_giro","excesso"].includes(r.situacao)).map(origin=>{
  // N="" também quando estoque é zero. Não confundir falta de dado com zero.
  const dest=data.filter(t=>t.filial!==origin.filial&&t.demand!>0&&["regular","sem_estoque"].includes(t.situacao)).sort((a,b)=>b.demand!-a.demand!||branches.indexOf(a.filial)-branches.indexOf(b.filial))[0]
  return {origem:origin.filial,destino:dest?.filial??null,demandaDestino:dest?.demand??null,acao:dest?"Transferir":origin.situacao==="sem_giro"?"Liquidar (promoção forte)":"Promoção e parar de comprar"}
 })
 return {stock,quantity,demand,dde:demand>0?quantity/(demand/90):null,storeFrozen,networkFrozen,transferDifference:storeFrozen-networkFrozen,actions,authorizesTransfer:false as const}
}
