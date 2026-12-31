'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Carregando, EtiquetaModalidade, PageHeader, Vazio } from '@/components/ui/pagina'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { FileText, Download, Search, CheckCircle2, RotateCcw } from 'lucide-react'
import { isAdminEmail } from '@/lib/auth'
import { enviarApi, lerApi } from '@/lib/enviarApi'
import { formatBRL, formatDate } from '@/lib/utils'
import type { Jogo } from '@/types'

function cotaPorJogo(j: Jogo): number {
  return Number(j.bolao?.valor_cota ?? 0) / (Number(j.bolao?.qtd_jogos) || 1)
}

export default function RelatoriosPage() {
  const { toast } = useToast()
  const [jogos, setJogos] = useState<Jogo[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [atualizando, setAtualizando] = useState<number | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [porEmail, setPorEmail] = useState(true)

  useEffect(() => {
    async function load() {
      const supabase = createClient()

      const [sessionRes, jogosRes] = await Promise.all([
        supabase.auth.getUser(),
        lerApi<{ jogos: Jogo[] }>('/api/jogos').then(r => r.jogos, (e: Error) => { toast(e.message, 'error'); return [] }),
      ])

      setIsAdmin(isAdminEmail(sessionRes.data.user?.email))
      setPorEmail(!!sessionRes.data.user)
      setJogos(jogosRes)
      setLoading(false)
    }
    load()
  }, [])

  async function alterarPagamento(id: number, status: 'pago' | 'pendente') {
    setAtualizando(id)
    const erro = await enviarApi(`/api/jogos/${id}`, 'PATCH', { status_pagamento: status }).then(() => null, (e: Error) => e.message)
    if (erro) {
      toast(erro, 'error')
    } else {
      setJogos(prev => prev.map(j => j.id === id ? { ...j, status_pagamento: status } : j))
      toast(status === 'pago' ? 'Pagamento confirmado!' : 'Pagamento estornado', status === 'pago' ? 'success' : 'info')
      // Lote todo pago → envia o comprovante (bilhete) no WhatsApp de quem registrou
      const codigo = jogos.find(j => j.id === id)?.codigo_autenticacao
      if (status === 'pago' && codigo) {
        fetch('/api/bilhete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ codigo_autenticacao: codigo }),
        }).then(r => r.json()).then(j => { if (j.enviado) toast('Comprovante enviado no WhatsApp', 'success') }).catch(() => {})
      }
    }
    setAtualizando(null)
  }

  const jogosFiltrados = jogos
    .filter(j =>
      !busca ||
      j.participante.toLowerCase().includes(busca.toLowerCase()) ||
      j.sequencia.includes(busca) ||
      j.modalidade.toLowerCase().includes(busca.toLowerCase())
    )
    .sort((a, b) => {
      const nome = a.participante.localeCompare(b.participante, 'pt-BR', { sensitivity: 'base' })
      if (nome !== 0) return nome
      return Number(a.sequencia) - Number(b.sequencia)
    })

  async function exportarPDF() {
    const { jsPDF } = await import('jspdf')
    // Marca no cabeçalho; sem ela o relatório sai do mesmo jeito
    const marca = await fetch('/icon-192.png?v=4').then(r => r.ok ? r.arrayBuffer() : null).then(b => b && new Uint8Array(b)).catch(() => null)

    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const W = pdf.internal.pageSize.getWidth()
    const H = pdf.internal.pageSize.getHeight()
    const mL = 12, mR = 12, mB = 12
    const tableW = W - mL - mR

    const MODAL_RGB: Record<string, [number, number, number]> = {
      'Lotofácil':  [145, 39, 143],
      'Mega-Sena':  [0, 166, 81],
      'Quina':      [46, 49, 146],
      'Dupla Sena': [166, 43, 67],
    }

    // col widths must sum to tableW (273)
    const cols = [
      { label: 'SEQ',          w: 15 },
      { label: 'PARTICIPANTE', w: 60 },
      { label: 'MODALIDADE',   w: 33 },
      { label: 'NÚMEROS',      w: 85 },
      { label: 'COTA/JOGO',    w: 25 },
      { label: 'PAGAMENTO',    w: 25 },
      { label: 'DATA',         w: 30 },
    ]

    const rowH = 7
    const thH  = 9
    const barH = 20

    const drawBar = () => {
      pdf.setFillColor(6, 37, 75)
      pdf.rect(0, 0, W, barH, 'F')
      pdf.setFillColor(255, 181, 46)
      pdf.rect(0, barH - 0.6, W, 0.6, 'F')
      if (marca) pdf.addImage(marca, 'PNG', mL, 3, 13.5, 13.5, 'marca', 'FAST')
      pdf.setTextColor(255, 255, 255)
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(12)
      pdf.text('RELATÓRIO DE JOGOS', marca ? mL + 17 : mL, 12)
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7.5)
      pdf.setTextColor(148, 163, 184)
      const dt = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
      pdf.text(`${dt}  ·  ${jogosFiltrados.length} jogos`, W - mR, 13, { align: 'right' })
    }

    const drawTH = (y: number) => {
      pdf.setFillColor(51, 65, 85)
      pdf.rect(mL, y, tableW, thH, 'F')
      pdf.setTextColor(255, 255, 255)
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(7)
      let x = mL
      cols.forEach(c => { pdf.text(c.label, x + 3, y + 6); x += c.w })
      return y + thH
    }

    const drawRow = (j: Jogo, y: number, idx: number) => {
      if (j.status_pagamento === 'pago') {
        pdf.setFillColor(240, 253, 244)
      } else if (idx % 2 === 0) {
        pdf.setFillColor(248, 250, 252)
      } else {
        pdf.setFillColor(255, 255, 255)
      }
      pdf.rect(mL, y, tableW, rowH, 'F')
      pdf.setDrawColor(226, 232, 240)
      pdf.setLineWidth(0.1)
      pdf.line(mL, y + rowH, mL + tableW, y + rowH)

      const cy = y + rowH / 2 + 1.5
      let x = mL

      // Seq
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(7.5)
      pdf.setTextColor(37, 99, 235)
      pdf.text(`#${j.sequencia}`, x + 3, cy)
      x += cols[0].w

      // Participante
      pdf.setFont('helvetica', 'normal')
      pdf.setTextColor(17, 24, 39)
      const nome = j.participante.length > 26 ? j.participante.slice(0, 26) + '…' : j.participante
      pdf.text(nome, x + 3, cy)
      x += cols[1].w

      // Modalidade badge
      const rgb = MODAL_RGB[j.modalidade] ?? [107, 114, 128]
      pdf.setFillColor(rgb[0], rgb[1], rgb[2])
      pdf.roundedRect(x + 2, y + 1.5, cols[2].w - 4, rowH - 3, 1.5, 1.5, 'F')
      pdf.setTextColor(255, 255, 255)
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(6.5)
      pdf.text(j.modalidade, x + cols[2].w / 2, cy, { align: 'center' })
      x += cols[2].w

      // Números
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7)
      pdf.setTextColor(75, 85, 99)
      const num = j.aposta.length > 48 ? j.aposta.slice(0, 48) + '…' : j.aposta
      pdf.text(num, x + 3, cy)
      x += cols[3].w

      // Cota/Jogo
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(7.5)
      pdf.setTextColor(22, 163, 74)
      pdf.text(j.bolao ? formatBRL(cotaPorJogo(j)) : '—', x + 3, cy)
      x += cols[4].w

      // Pagamento
      if (j.status_pagamento === 'pago') {
        pdf.setTextColor(22, 163, 74)
        pdf.text('Pago', x + 3, cy)
      } else {
        pdf.setTextColor(217, 119, 6)
        pdf.text('Pendente', x + 3, cy)
      }
      x += cols[5].w

      // Data
      pdf.setFont('helvetica', 'normal')
      pdf.setTextColor(107, 114, 128)
      pdf.text(formatDate(j.data), x + 3, cy)
    }

    // ── Render ──────────────────────────────────────────────
    drawBar()
    let y = drawTH(barH)

    jogosFiltrados.forEach((j, i) => {
      if (y + rowH > H - mB - 20) {
        pdf.addPage()
        drawBar()
        y = drawTH(barH)
      }
      drawRow(j, y, i)
      y += rowH
    })

    // Summary bar
    y += 5
    if (y + 13 > H - mB) { pdf.addPage(); drawBar(); y = barH + 5 }
    const pagos    = jogosFiltrados.filter(j => j.status_pagamento === 'pago')
    const totalArr = pagos.reduce((s, j) => s + cotaPorJogo(j), 0)

    const byBolao = new Map<number, { count: number; qtd: number }>()
    jogosFiltrados.forEach(j => {
      const bid = Number(j.bolao_id)
      const cur = byBolao.get(bid) ?? { count: 0, qtd: Number(j.bolao?.qtd_jogos) || 1 }
      cur.count++
      byBolao.set(bid, cur)
    })
    const totalPart = [...byBolao.values()].reduce((s, v) => s + Math.floor(v.count / v.qtd), 0)

    pdf.setFillColor(241, 245, 249)
    pdf.roundedRect(mL, y, tableW, 13, 2, 2, 'F')
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8)
    pdf.setTextColor(51, 65, 85)
    pdf.text(`Total de jogos: ${jogosFiltrados.length}`,  mL + 6,   y + 8.5)
    pdf.text(`Participantes: ${totalPart}`,               mL + 65,  y + 8.5)
    pdf.text(`Jogos pagos: ${pagos.length}`,              mL + 125, y + 8.5)
    pdf.text(`Total arrecadado: ${formatBRL(totalArr)}`,  mL + 185, y + 8.5)

    // Page numbers
    const total = (pdf as any).internal.pages.length - 1
    for (let p = 1; p <= total; p++) {
      pdf.setPage(p)
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7)
      pdf.setTextColor(148, 163, 184)
      pdf.text(`Página ${p} de ${total}`, W / 2, H - 4, { align: 'center' })
    }

    pdf.save('relatorio-jogos.pdf')
    toast('PDF exportado!', 'success')
  }

  return (
    <div className="space-y-5">
      <PageHeader icone={FileText} titulo="Relatórios" descricao={`${jogosFiltrados.length} jogos encontrados`}>
        <Button variant="outline" onClick={exportarPDF}>
          <Download className="h-4 w-4" />
          Exportar PDF
        </Button>
      </PageHeader>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input
          type="search"
          aria-label="Buscar jogos"
          placeholder="Participante, sequência ou modalidade"
          value={busca}
          onChange={e => setBusca(e.target.value)}
          className="pl-9"
        />
      </div>

      {loading ? (
        <Carregando texto="Carregando jogos" />
      ) : (
        <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Participante</th>
                    <th>Modalidade</th>
                    <th>Números</th>
                    <th>Cota</th>
                    <th>Pagamento</th>
                    <th className="sm:max-lg:hidden">Data</th>
                    {isAdmin && <th><span className="sr-only">Ações</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {jogosFiltrados.map(j => (
                    <tr key={j.id}>
                      <td className="titulo font-medium text-slate-900">
                        <span>{j.participante} <span className="ml-1 font-normal tabular-nums text-slate-500">#{j.sequencia}</span></span>
                      </td>
                      <td data-rotulo="Modalidade"><EtiquetaModalidade modalidade={j.modalidade} /></td>
                      <td data-rotulo="Números" className="tabular-nums text-slate-600 sm:min-w-36">{j.aposta}</td>
                      <td data-rotulo="Cota" className="whitespace-nowrap font-medium tabular-nums text-slate-900">
                        {j.bolao ? formatBRL(cotaPorJogo(j)) : '—'}
                      </td>
                      <td data-rotulo="Pagamento">
                        <Badge variant={j.status_pagamento === 'pago' ? 'success' : 'warning'}>
                          {j.status_pagamento === 'pago' ? 'Pago' : 'Pendente'}
                        </Badge>
                      </td>
                      <td data-rotulo="Data" className="sm:max-lg:hidden whitespace-nowrap text-slate-500">{formatDate(j.data)}</td>
                      {isAdmin && (
                        <td className="acoes whitespace-nowrap sm:text-right">
                          {j.status_pagamento === 'pendente' ? (
                            <Button
                              size="sm"
                              variant="success"
                              loading={atualizando === j.id}
                              onClick={() => alterarPagamento(j.id, 'pago')}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Pago
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={atualizando === j.id}
                              onClick={() => alterarPagamento(j.id, 'pendente')}
                              className="text-slate-400 hover:text-red-500"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Estornar
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                  {jogosFiltrados.length === 0 && (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} className="vazio">
                        <Vazio icone={FileText} titulo="Nenhum jogo encontrado">
                          {!porEmail && !busca && 'Aqui aparecem os jogos registrados com o seu número de WhatsApp.'}
                        </Vazio>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
        </Card>
      )}
    </div>
  )
}
