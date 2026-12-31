// lib/filaBolao.ts — uma gravação por vez em cada bolão.
// Sem isso, dois envios simultâneos passariam juntos pela conferência de limite e de duplicidade, ou
// um jogo entraria no meio de uma edição. Basta em memória, porque o app roda em um processo só;
// fica no globalThis porque cada rota pode carregar a própria cópia deste módulo.
const g = globalThis as typeof globalThis & { __filaBolao?: Map<number, Promise<unknown>> }
const filas = (g.__filaBolao ??= new Map())

export async function emFila<T>(bolaoId: number, tarefa: () => Promise<T>): Promise<T> {
  const vez = (filas.get(bolaoId) ?? Promise.resolve()).then(tarefa)
  const fim = vez.catch(() => {})
  filas.set(bolaoId, fim)
  try {
    return await vez
  } finally {
    if (filas.get(bolaoId) === fim) filas.delete(bolaoId)
  }
}
