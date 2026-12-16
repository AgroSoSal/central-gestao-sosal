import {declaredCostRows} from "../domain/purchase-declared-costs"
import {canExportWebOrderPng,webOrderNumber,webOrderStatus,type WebOrderDetail} from "../domain/web-order-detail"

const W=1024, M=44, E=W-M
const ink="#142d47", muted="#526679", rule="#d4dee8", light="#eef3f7"
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const qty=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:4})
const branchNames:Record<string,string>={BDS:"Bandeirantes",CG:"Campo Grande",RIO:"Rio Verde",CX:"Coxim",PG:"Pedro Gomes",AN:"Anastácio",CASSILANDIA:"Cassilândia",REDE:"Rede com rateio"}

const ratedBranches=["BDS","CG","RIO","CX","PG","AN"]
export function purchaseOrderDeliveryCity(o:Pick<WebOrderDetail,"filial"|"itens">):string {
 if(o.filial!=="REDE"){
  const city=branchNames[o.filial]
  return city?city+" / MS":"Cidade de destino não informada"
 }
 const branches=ratedBranches.filter((_,index)=>o.itens.some(item=>Array.isArray(item.rateio)&&Number(item.rateio[index])>0))
 if(branches.length===1)return branchNames[branches[0]]+" / MS (rede com rateio)"
 if(branches.length===0)return "Rede com rateio · sem cidade única"
 return branches.map(branch=>branchNames[branch]).join(", ")+" / MS"
}

function amount(n:unknown,fmt=money){
 if(n===null||n===undefined||n===""||!Number.isFinite(Number(n)))return "—"
 return fmt.format(Number(n))
}
export function purchaseOrderInvoiceNotice(o:Pick<WebOrderDetail,"numero">):string {
 const n=webOrderNumber(o.numero)
 return n===undefined?"Este pedido ainda não tem número oficial. Aguarde a ordem numerada antes de faturar.":
  "É obrigatório informar o número do pedido de compra "+n+" na nota fiscal."
}
export function purchaseOrderPngFilename(o:Pick<WebOrderDetail,"numero"|"protocolo"|"filial">){
 const branch=String(o.filial).replace(/[^A-Z0-9_-]/gi,"").slice(0,24)
 const n=webOrderNumber(o.numero),p=webOrderNumber(o.protocolo)
 return (n?"pedido-"+n:"protocolo-"+(p??"sem-numero"))+(branch?"-"+branch:"")+".png"
}

function wrap(text:string,width:number,ctx:CanvasRenderingContext2D):string[]{
 const lines:string[]=[]
 for(const para of text.split(/\r?\n/)){
  let line=""
  for(const word of para.trim().split(/\s+/).filter(Boolean)){
   const combined=line?line+" "+word:word
   if(ctx.measureText(combined).width<=width){line=combined;continue}
   if(line){lines.push(line);line=""}
   if(ctx.measureText(word).width<=width){line=word;continue}
   for(const ch of word){
    if(ctx.measureText(line+ch).width>width&&line){lines.push(line);line=ch}else line+=ch
   }
  }
  lines.push(line)
 }
 return lines
}

export function paintPurchaseOrderPng(ctx:CanvasRenderingContext2D,o:WebOrderDetail,draw:boolean){
 let y=56
 const g=(text:string,x:number,yPos:number,size=15,bold=false,color=ink,align:CanvasTextAlign="left")=>{
  ctx.font=(bold?"700 ":"400 ")+size+"px Arial, sans-serif"
  if(draw){ctx.textAlign=align;ctx.textBaseline="alphabetic";ctx.fillStyle=color;ctx.fillText(text,x,yPos)}
 }
 const bar=(x:number,yPos:number,w:number,h:number,fill:string)=>{
  if(draw){ctx.fillStyle=fill;ctx.fillRect(x,yPos,w,h)}
 }
 const paragraph=(text:string|undefined|null,x:number,yPos:number,width:number,size=15,bold=false,color=ink)=>{
  g("",x,yPos,size,bold,color)
  const lines=wrap(text?.trim()||"—",width,ctx)
  const lineHeight=size+6
  lines.forEach((line,i)=>g(line,x,yPos+i*lineHeight,size,bold,color))
  return lines.length*lineHeight
 }
 const section=(name:string)=>{
  y+=17;bar(M,y-14,4,17,"#bd4527");g(name,M+12,y,15,true);y+=24
 }
 const facts=(values:[string,string|null|undefined][])=>{
  for(let i=0;i<values.length;i+=2){
   let h=0
   values.slice(i,i+2).forEach(([label,value],col)=>{
     const x=M+col*480
     g(label,x,y,12,true,muted)
     h=Math.max(h,paragraph(value,x,y+21,444))
   })
   y+=h+23
  }
 }
 const number=webOrderNumber(o.numero)
 const registered=new Date(o.registrado_em)
 const day=Number.isNaN(registered.getTime())?"—":registered.toLocaleDateString("pt-BR",{timeZone:"America/Campo_Grande"})
 const status=Object.hasOwn(webOrderStatus,o.estado)?webOrderStatus[o.estado]:"Status a confirmar"
 const submitted=o.estado==="AUTORIZADO_SISCOM"||o.estado==="VINCULADO_SISCOM"
 bar(0,0,W,9,ink);bar(M,y-22,3,43,"#bd4527")
 g("SÓ SAL GESTÃO",M+13,y,23,true);g("CENTRAL DE COMPRAS",M+13,y+22,12,true,muted)
 g("PEDIDO DE COMPRA",E,y,25,true,ink,"right")
 g(number?"Nº "+number:"Sem número oficial",E,y+29,21,true,ink,"right")
 const p=webOrderNumber(o.protocolo)
 g(p?"Protocolo interno #"+p:"Protocolo não informado",E,y+50,12,false,muted,"right")
 y+=78
 bar(M,y-14,E-M,36,submitted?light:"#fff3dd")
 g("SITUAÇÃO  ·  "+status+(submitted?"":" · NÃO AUTORIZADO PARA ENVIO"),M+12,y+9,13,true,submitted?ink:"#6e4311")
 y+=38
 g("",0,0,22,true)
 const destination=purchaseOrderDeliveryCity(o), destHeight=wrap(destination,E-M-24,ctx).length*28
 bar(M,y-8,E-M,destHeight+43,light)
 bar(M,y-8,4,destHeight+43,ink)
 g("CIDADE DE DESTINO DA ENTREGA",M+12,y+13,13,true,muted)
 paragraph(destination,M+12,y+40,E-M-24,22,true)
 y+=destHeight+60
 facts([
  ["FILIAL",branchNames[o.filial]??o.filial],["DATA DO PEDIDO",day],
  ["FORNECEDOR",[o.codigo_fornecedor,o.fornecedor].filter(Boolean).join(" · ")],["CNPJ / CIDADE DO FORNECEDOR",[o.cnpj,[o.cidade,o.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ")],
  ["COMPRADOR",o.comprador],["FINALIDADE",o.finalidade],
  ["PAGAMENTO",o.pagamento],["MODALIDADE DE FRETE",o.frete],
  ["ENTREGA PREVISTA",/^\d{4}-\d{2}-\d{2}$/.test(o.entrega??"")?o.entrega!.split("-").reverse().join("/"):null],["TRANSPORTADORA",o.transportadora],
 ])
 g("ENDEREÇO DE ENTREGA",M,y,12,true,muted)
 y+=21+paragraph(o.endereco,M,y+21,E-M)
 if(o.numero_siscom){g("Nº SISCOM VINCULADO",M,y,12,true,muted);y+=21+paragraph(String(o.numero_siscom),M,y+21,E-M)}
 section("ITENS DO PEDIDO")
 const columns=[M+10,570,711,813,E-10]
 const header=["CÓDIGO / DESCRIÇÃO","QTD.","PREÇO UN.","DESCONTO","TOTAL DO ITEM"]
 bar(M,y-17,E-M,31,ink)
 header.forEach((txt,i)=>g(txt,columns[i],y+3,12,true,"#ffffff",i===0?"left":"right"))
 y+=22
 for(const [i,item] of o.itens.entries()){
  const d=[item.codigo,item.descricao].filter(Boolean).join(" · ")
  const chunks=Array.isArray(item.rateio)&&item.rateio.length===6?item.rateio.flatMap((q,n)=>Number(q)>0?[["BDS","CG","RIO","CX","PG","AN"][n]+" "+amount(q,qty)]:[]):[]
  const sub=[item.marca,chunks.length?"Rateio: "+chunks.join(" · "):null].filter(Boolean).join(" | ")
  g("",0,0,15,true)
  const dh=wrap(d||"—",425,ctx).length*21
  g("",0,0,12)
  const sh=sub?wrap(sub,425,ctx).length*18:0
  const h=Math.max(37,dh+sh+16)
  if(i%2===0)bar(M,y,E-M,h,"#f5f8fa")
  paragraph(d,columns[0],y+16,425,15,true)
  if(sub)paragraph(sub,columns[0],y+16+dh,425,12,false,muted)
  const values=[amount(item.quantidade,qty)+(item.unidade_medida?" "+item.unidade_medida:""),amount(item.preco),amount(item.desconto,qty),amount(Number(item.quantidade)*Number(item.preco)*(1-Number(item.desconto??0)/100))]
  values.forEach((txt,n)=>g(n===2&&txt!=="—"?txt+"%":txt,columns[n+1],y+16,14,n===3,ink,"right"))
  bar(M,y+h-1,E-M,1,rule);y+=h
 }
 if(!o.itens.length)y+=paragraph("Nenhum item na ficha.",M,y+15,E-M)+15
 y+=24;bar(M,y,E-M,46,light);g("TOTAL NEGOCIADO",M+12,y+29,15,true);g(amount(o.total),E-12,y+29,23,true,ink,"right");y+=50
 const costs=declaredCostRows({custos_informados_centavos:o.custos_informados})
 if(costs.length){section("IMPOSTOS E FRETE INFORMADOS À PARTE");facts(costs.map(c=>[c.label,c.value]))}
 y+=14
 const invoiceNotice=purchaseOrderInvoiceNotice(o)
 g("",0,0,16,true)
 const noticeHeight=wrap(invoiceNotice,E-M-24,ctx).length*22
 bar(M,y,E-M,noticeHeight+53,"#fff3dd")
 bar(M,y,4,noticeHeight+53,"#b85428")
 g("OBSERVAÇÃO PARA O FORNECEDOR",M+12,y+23,13,true,"#6e4311")
 paragraph(invoiceNotice,M+12,y+45,E-M-24,16,true,"#6e4311")
 y+=noticeHeight+65
 if(o.observacoes){section("OBSERVAÇÕES");y+=paragraph(o.observacoes,M,y,E-M)}
 if(o.fiscal){section("INFORMAÇÕES FISCAIS");y+=paragraph(o.fiscal,M,y,E-M)}
 y+=16;bar(M,y,E-M,1,rule);g("Só Sal Gestão · Cópia de consulta. A exportação não lança o pedido no SISCOM.",M,y+24,12,false,muted)
 return Math.ceil(y+50)
}

export async function downloadPurchaseOrderPng(o:WebOrderDetail){
 if(!canExportWebOrderPng(o))throw Error("Exportação não autorizada.")
 const canvas=document.createElement("canvas")
 const probe=canvas.getContext("2d")
 if(!probe)throw Error("Canvas indisponível")
 const height=paintPurchaseOrderPng(probe,o,false)
 const scale=Math.min(2,Math.sqrt(8_000_000/(W*height)),7600/height)
 canvas.width=Math.floor(W*scale);canvas.height=Math.ceil(height*scale)
 const ctx=canvas.getContext("2d")
 if(!ctx)throw Error("Canvas indisponível")
 ctx.setTransform(canvas.width/W,0,0,canvas.height/height,0,0)
 ctx.fillStyle="#ffffff";ctx.fillRect(0,0,W,height)
 paintPurchaseOrderPng(ctx,o,true)
 const file=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("PNG indisponível")),"image/png"))
 const url=URL.createObjectURL(file)
 try{
  const a=document.createElement("a")
  a.href=url;a.download=purchaseOrderPngFilename(o);a.rel="noopener"
  document.body.append(a)
  try{a.click()}finally{a.remove()}
 }finally{window.setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
