"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

const retryDelays = [6000, 16000] as const

// The server already starts revalidation when this panel opens. Pick up the
// fresh result without requiring a click or repeatedly hammering the sources.
export function BuyerAutoRefresh({ needed }: { needed: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [attempt, setAttempt] = useState(0)
  const routerRef = useRef(router)
  useEffect(() => { routerRef.current = router }, [router])

  useEffect(() => {
    const delay = retryDelays[attempt]
    if (!needed || pending || delay === undefined) return
    const id = setTimeout(() => {
      setAttempt(attempt + 1)
      if (document.visibilityState === "hidden") return
      startTransition(() => routerRef.current.refresh())
    }, delay)
    return () => clearTimeout(id)
  }, [attempt, needed, pending])

  if (!needed || (!pending && attempt >= retryDelays.length)) return null
  return <p role="status" className="mt-2 text-xs text-muted-foreground">Buscando a atualização da OTB automaticamente…</p>
}
