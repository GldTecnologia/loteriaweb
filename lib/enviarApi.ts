/** Grava pelo servidor. Lança com a mensagem a mostrar na tela. */
export async function enviarApi<T = { ok: true }>(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', corpo?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    ...(corpo === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok || !j?.ok) throw new Error(j?.erro || 'Não foi possível concluir. Tente novamente.')
  return j
}

/** Consulta pelo servidor. Lança com a mensagem a mostrar na tela. */
export async function lerApi<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' })
  const j = await r.json().catch(() => null)
  if (!r.ok || !j?.ok) throw new Error(j?.erro || 'Não foi possível carregar. Tente novamente.')
  return j
}
