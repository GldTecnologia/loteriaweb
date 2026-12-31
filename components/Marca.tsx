// components/Marca.tsx — símbolo do app: o volante do bolão (mesmo desenho do ícone instalado)
const MARCADAS = ['0,1', '1,0', '1,2', '2,1']

export function Marca({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="4" y="2" width="24" height="28" rx="4" fill="#fff" />
      <path d="M4 9V6a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v3Z" fill="var(--color-destaque)" />
      {[0, 1, 2].flatMap(l => [0, 1, 2].map(c => (
        <rect
          key={`${l},${c}`}
          x={7.5 + c * 6} y={11.5 + l * 6} width="5" height="5" rx="1.25"
          fill={MARCADAS.includes(`${l},${c}`) ? 'var(--color-blue-700)' : 'var(--color-blue-200)'}
        />
      )))}
    </svg>
  )
}
