import {buyerBudgetForMonth238} from "@/domains/compras/domain/automatic-purchase-preview"
import type {OtbMonth} from "@/domains/compras/domain/otb-calculation"
import {addPlanMonths} from "@/domains/compras/domain/otb-monthly-plan"

export const buyerPanelRevalidateSeconds=60
const maxAgeMs=48*60*60*1000

type BuyerPanelReference={start:string;months:readonly OtbMonth[];calculatedAt:string}

export function makeBuyerPanelReference(start:string,months:readonly OtbMonth[],now=new Date()):BuyerPanelReference{
 const expected=[0,1,2].map(offset=>addPlanMonths(start,offset))
 if(months.length!==expected.length||expected.some((month,i)=>months[i].month!==month))throw new Error("Competências da OTB incompletas")
 for(const month of months){
  const budget=buyerBudgetForMonth238(month)
  if(!Number.isSafeInteger(Math.round(budget.buyerTotal*100))||!Number.isFinite(month.mpNeed)
    ||[1,2,3,4].some(i=>!budget.lines.some(line=>line.line==="Linha "+i&&Number.isSafeInteger(Math.round(line.buyer*100)))))
   throw new Error("Linhas da verba indicativa incompletas")
 }
 return {start,months,calculatedAt:now.toISOString()}
}

export function readBuyerPanelReference(entry:BuyerPanelReference,start:string,now=new Date()){
 const age=now.getTime()-Date.parse(entry.calculatedAt)
 if(entry.start!==start||!Number.isFinite(age)||age<0||age>maxAgeMs)return null
 return entry
}
