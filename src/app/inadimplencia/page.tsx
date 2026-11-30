import { ManagementDashboard } from "@/components/gestao/management-dashboard"

export default function Page({ searchParams }: { searchParams: Promise<{mes?: string; filial?: string}> }) {
  return <ManagementDashboard module="inadimplencia" searchParams={searchParams} />
}
