import type { User } from "@supabase/supabase-js"
import type { createSupabaseServerClient } from "@/lib/supabase/server"

type PurchaseClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>

type PurchaseAccessState = { master?: boolean; admin_usuarios?: boolean }

/** Only use server-verified auth.getUser() and erp_acesso_estado results. */
export function userCanManagePurchases(
 user: Pick<User, "app_metadata">, state: PurchaseAccessState | null | undefined,
): boolean {
 return state?.master===true && (state.admin_usuarios===true || user.app_metadata?.compras_role==="gerencial")
}

/** Only call with the verified user returned by auth.getUser() on this server client. */
export async function hasPurchaseFinancialAccess(supabase: PurchaseClient, user: Pick<User,"app_metadata">): Promise<boolean> {
 const {data,error}=await supabase.rpc("erp_acesso_estado")
 return !error && userCanManagePurchases(user,data)
}
