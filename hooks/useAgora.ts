import { useEffect, useState } from 'react'

/** Hora atual, atualizada a cada segundo. */
export function useAgora(): number {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return agora
}
