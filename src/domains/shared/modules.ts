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
