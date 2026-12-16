export type WebOrderLine={codigo:string;descricao:string|null;marca:string|null;unidade_medida?:string|null;quantidade:number|string;preco:number|string;desconto:number|string;rateio?:unknown}
export type WebOrderDetail={protocolo:number;numero?:number|null;numero_siscom?:string|null;filial:string;estado:string;registrado_em:string;revisao_editavel?:number|null;png_liberado?:boolean;
 fornecedor?:string|null;codigo_fornecedor?:string|null;cnpj?:string|null;cidade?:string|null;uf?:string|null;
 vendedor_fornecedor?:string|null;comprador?:string|null;pagamento?:string|null;frete?:string|null;entrega?:string|null;transportadora?:string|null;endereco?:string|null;
 finalidade?:string|null;centro_custo?:string|null;venda_casada?:boolean|null;observacoes?:string|null;fiscal?:string|null;custos_informados?:unknown;total:number|string;itens:WebOrderLine[]}

export const webOrderStatus:Record<string,string>={
 RASCUNHO:"Rascunho",EM_REVISAO:"Em revisão",EM_ANALISE:"Em revisão",AUTORIZADO_SISCOM:"Autorizado para lançar no SISCOM",
 VINCULADO_SISCOM:"Vinculado ao SISCOM",REPROVADO:"Reprovado",DEVOLVIDO:"Devolvido",CANCELADO:"Cancelado",
}
export function webOrderNumber(value:unknown){
 const n=Number(value);
 return Number.isSafeInteger(n)&&n>0?n:undefined
}

export function canExportWebOrderPng(o:Pick<WebOrderDetail,"estado"|"numero"|"png_liberado">){
 return o.png_liberado===true&&webOrderNumber(o.numero)!==undefined&&["AUTORIZADO_SISCOM","VINCULADO_SISCOM"].includes(o.estado)
}
