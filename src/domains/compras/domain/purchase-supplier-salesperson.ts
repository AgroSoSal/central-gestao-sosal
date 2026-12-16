import {z} from "zod"

export const supplierSalesperson=z.string().trim().max(120).refine(value=>![...value].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127))
export function readSupplierSalesperson(value:unknown):string{
 const parsed=supplierSalesperson.safeParse(value)
 return parsed.success?parsed.data:""
}
