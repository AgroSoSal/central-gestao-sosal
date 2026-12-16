import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {searchPurchaseSuppliers} from "@/app/compras/novo-pedido/supplier-search"
import {SupplierPicker} from "./supplier-picker"
const sample={codigo:"777",nome:"Empresa de teste",cnpj:"00.000.000/0001-91",cidade:"CAMPO GRANDE",uf:"MS"}
vi.mock("@/app/compras/novo-pedido/supplier-search",()=>({searchPurchaseSuppliers:vi.fn()}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
it("mostra CNPJ e cidade e seleciona pelo código do cadastro",()=>{
 const change=vi.fn()
 render(<SupplierPicker branch="CG" label="Fornecedor" value="777" initial={[sample]} onChange={change}/>)
 fireEvent.focus(screen.getByRole("combobox",{name:"Fornecedor"}))
 expect(screen.getByRole("option")).toHaveTextContent("CNPJ 00.000.000/0001-91")
 expect(screen.getByRole("option")).toHaveTextContent("CAMPO GRANDE/MS")
 fireEvent.keyDown(screen.getByRole("combobox",{name:"Fornecedor"}),{key:"Enter"})
 expect(change).toHaveBeenCalledWith(sample.nome,sample)
})

it("consulta a filial e não mostra documento que não veio no cadastro",async()=>{
 vi.mocked(searchPurchaseSuppliers).mockResolvedValue([{codigo:"777",nome:"Empresa de teste"}])
 render(<SupplierPicker branch="CG" label="Fornecedor" value="Empresa" onChange={vi.fn()}/>)
 fireEvent.focus(screen.getByRole("combobox",{name:"Fornecedor"}))
 expect(await screen.findByRole("option")).toHaveTextContent("CNPJ não informado · Cidade não informada")
 expect(searchPurchaseSuppliers).toHaveBeenCalledWith("CG","Empresa")
})
