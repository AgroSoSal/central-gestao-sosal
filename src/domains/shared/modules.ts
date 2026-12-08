export type ModuleStatus = "disponível" | "em-desenvolvimento" | "em-breve"

export interface Module {
  id: string
  label: string
  path: string
  icon: string
  status: ModuleStatus
}

export const MODULES: Module[] = [
  { id: "compras", label: "Compras", path: "/compras", icon: "ShoppingCart", status: "disponível" },
  { id: "estoque", label: "Estoque", path: "/estoque", icon: "Package", status: "disponível" },
  { id: "financeiro", label: "Financeiro", path: "/financeiro", icon: "CreditCard", status: "disponível" },
  { id: "comercial", label: "Comercial", path: "/comercial", icon: "Store", status: "disponível" },
  { id: "sop", label: "S&OP", path: "/sop", icon: "BarChart", status: "disponível" },
  { id: "diretoria", label: "Diretoria", path: "/diretoria", icon: "Building", status: "disponível" },
  { id: "comissoes", label: "Comissões", path: "/comissoes", icon: "CreditCard", status: "disponível" },
  { id: "inadimplencia", label: "Inadimplência", path: "/inadimplencia", icon: "BarChart", status: "disponível" },
  { id: "metas-remuneracao", label: "Metas e Remuneração", path: "/metas-remuneracao", icon: "BarChart", status: "disponível" },
  { id: "qualidade", label: "Central de Qualidade", path: "/qualidade", icon: "Settings", status: "disponível" },
  { id: "administracao", label: "Administração", path: "/administracao", icon: "Settings", status: "em-breve" },
]

export const isModuleAvailable = (module: Module) => module.status === "disponível"

/** A mesma organização alimenta o menu e a página inicial. */
export const MODULE_SECTORS = [
 {id:"operacoes",title:"Operações e Suprimentos",icon:"Package",description:"Compras, reposição e controle de estoque.",modules:["compras","estoque"]},
 {id:"financeiro",title:"Financeiro",icon:"CreditCard",description:"Acompanhamento financeiro e inadimplência.",modules:["financeiro","inadimplencia"]},
 {id:"comercial",title:"Comercial",icon:"Store",description:"Vendas, comissões e metas.",modules:["comercial","comissoes","metas-remuneracao"]},
 {id:"gestao",title:"Planejamento e Gestão",icon:"BarChart",description:"S&OP, diretoria e qualidade dos dados.",modules:["sop","diretoria","qualidade"]},
] as const
export function sectorModules(ids:readonly string[]){return MODULES.filter(m=>ids.includes(m.id)&&isModuleAvailable(m))}
export function moduleHref(module:Module){return module.id==="compras"?"/compras/portal/comprador":module.path}
export function activeModule(path:string){return MODULES.filter(m=>isModuleAvailable(m)&&(path===m.path||path.startsWith(m.path+"/"))).sort((a,b)=>b.path.length-a.path.length)[0]}
