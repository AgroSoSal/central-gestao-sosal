import {z} from "zod"
import {supplierSalesperson} from "./purchase-supplier-salesperson"
import {emptyDeclaredCosts} from "./purchase-declared-costs"

const branch=z.enum(["REDE","BDS","CG","RIO","CX","PG","AN","CASSILANDIA"])
const qty=z.record(z.string().max(60),z.string().max(60))
const item=z.object({
 produto_cod:z.string().min(1).max(60),descricao:z.string().max(300).nullable(),
 marca:z.string().max(200).nullable(),fornecedor:z.string().max(200).nullable(),
 grupo_subgrupo:z.string().max(200).nullable(),linha:z.number().nullable(),
})
const amount=z.string().max(20)
const text=z.string().max(500)
export const purchaseWorkInProgress=z.object({
 v:z.literal(1),destinos:z.array(branch).min(1).max(7),
 itens:z.array(item).max(40),quantidades:qty,custos:qty,unidades:z.record(z.string().max(60),z.string().max(12)).default({}),lote:z.record(z.string().max(60),qty),
 dados:z.object({vendedor_fornecedor:supplierSalesperson.default(""),fornecedor:text,codigo:text,comprador:text,pagamento:text,prazo:text,data:text,frete:text,
  transportadora:text,endereco:text,observacoes:text,fiscal:text,desconto:text,finalidade:text,centro_custo:z.string().max(160).default(""),venda_casada:z.boolean().default(false),
  valores:z.object({ipi:amount,icms:amount,st:amount,outros:amount,frete:amount}).default(emptyDeclaredCosts)}),
})
export type PurchaseWorkInProgress=z.input<typeof purchaseWorkInProgress>
export type WorkInProgressListItem={id:string;titulo:string;atualizado_em:string;itens:number}
