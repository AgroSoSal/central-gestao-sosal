import type { User } from "@supabase/supabase-js"
import type { createSupabaseServerClient } from "@/lib/supabase/server"

type PurchaseClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>

/** Only call with the verified user returned by auth.getUser() on this server client. */
export async function hasPurchaseFinancialAccess(supabase: PurchaseClient, user: Pick<User,"app_metadata">): Promise<boolean> {
 const {data,error}=await supabase.rpc("erp_acesso_estado")
 if(error||data?.master!==true)return false
 // app_metadata is administered by Supabase; never use user_metadata or the URL as a role.
 return user.app_metadata?.compras_role==="gerencial"||data.admin_usuarios===true
}
