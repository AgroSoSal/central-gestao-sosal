export function PurchaseOrderReference({id,number,status="ready",internalId,confirmation=false}:{
 id:number|null;number?:number;status?:"loading"|"ready"|"error";internalId?:number|null;confirmation?:boolean
}){
 const ref=number!==undefined?"Pedido nº "+number:status==="loading"?"Consultando número do pedido…":status==="error"?"Número do pedido indisponível":"Sem número oficial";
 return <div aria-label="Identificação do pedido" className="mt-1">
  <p className={confirmation?"text-lg font-bold text-primary":"font-semibold"}>{ref}</p>
  {id!==null&&<p className="text-xs font-normal text-muted-foreground">Protocolo interno #{id}{internalId!=null?" · Registro interno #"+internalId:""}</p>}
 </div>
}
