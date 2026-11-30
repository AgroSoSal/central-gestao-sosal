"use client"
import { Download } from "lucide-react"
export function csvCell(value: string): string {
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(value) && !/^-\s*(?:R\$\s*)?[\d.,]+%?$/.test(value) ? "'"+value : value
  return '"'+safe.replace(/"/g,'""')+'"'
}
export function ExportDashboardCsv({title,headers,values,warning,source}:{title:string;headers:string[];values:string[][];warning?:string;source:string}) {
  function download() {
    const records=[[title],[source],...(warning?[[warning]]:[]),headers,...values]
    const csv="\uFEFF"+records.map(row=>row.map(csvCell).join(";")).join("\r\n")
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8;"}))
    const anchor=document.createElement("a")
    anchor.href=url
    anchor.download=title.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".csv"
    anchor.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <button type="button" onClick={download} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-xs text-cyan-200 hover:bg-slate-800"><Download size={14}/> Exportar CSV</button>
}
