import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Zap,
  ShieldCheck,
  CheckCircle2,
  TrendingUp,
  Award,
  Sparkles,
  Building2,
  FileDown,
  Layers,
  MapPin,
  Clock,
  Sun,
  Cpu,
  BarChart3,
  Loader2,
  ArrowRight,
  VolumeX,
  Volume2,
  Camera,
  Flame,
  BatteryCharging,
  Check,
  CheckCircle,
  HelpCircle,
  PiggyBank,
  DollarSign,
  Maximize2,
  CreditCard,
  Wallet,
  Landmark,
  BadgePercent,
} from 'lucide-react'
import officialLogoPng from '@/assets/a-613c6.png'
import type { PublicProposta } from '@/types/crm'
import {
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  calcularGeracaoMensalKwh,
  calcularEconomiaMensal,
  IRRADIACAO_MEDIA_DIARIA_HORAS,
  FATOR_PERDAS_SISTEMA,
} from '@/lib/solarUtils'
import { parseKitDetailedItems } from '@/lib/kitItemsParser'
import { rotuloStringBox } from '@/lib/proposalDadosV2'
import { parseBateriasJson } from '@/services/kitGerador'
import { rotuloBateria, totalKwhBaterias } from '@/lib/propostaBaterias'
import { parseCondicoesPagamento } from '@/lib/paymentConditionsParser'
import { parseModalidade, parseFnoSimulacao } from '@/components/proposta/fnoModalidade'
import { INSTITUTIONAL_INSTALLATION_PHOTOS } from '@/data/socialProofPhotos'
import { MascotSpeechBubble } from '@/components/MascotSpeechBubble'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface PropostaStoryViewerProps {
  proposta: PublicProposta
  onAccept: (nome: string) => Promise<void>
  accepting: boolean
  acceptedSuccess: boolean
  onDownloadPDF: () => void
  onSwitchToClassic?: () => void
  isInternalViewer?: boolean
  onStoryCompleted?: () => void
}

export type StoryScreenKey =
  | 'modulos'
  | 'inversor'
  | 'baterias'
  | 'geracao'
  | 'economia'
  | 'roi'
  | 'qualidades'
  | 'pagamento'
  | 'fno'
  | 'valor_assinatura'

export function PropostaStoryViewer({
  proposta,
  onAccept,
  accepting,
  acceptedSuccess,
  onDownloadPDF,
  onSwitchToClassic,
  isInternalViewer,
  onStoryCompleted,
}: PropostaStoryViewerProps) {
  const [currentScreenIndex, setCurrentScreenIndex] = useState(0)
  const [nomeConfirmacao, setNomeConfirmacao] = useState(proposta.lead?.nome || '')
  const [selectedPhotoModal, setSelectedPhotoModal] = useState<{
    id?: string
    url: string
    titulo: string
    legenda: string
    descricao: string
    tag: string
    local: string
  } | null>(null)

  // Autoplay pausável (estilo Instagram Story com 8.5 segundos por tela, exceto a tela final de aceite)
  const [isPaused, setIsPaused] = useState(false)
  const [progressPercent, setProgressPercent] = useState(0)
  const [hasTriggeredCompletion, setHasTriggeredCompletion] = useState(false)

  // Decompor as condições de pagamento reais da proposta
  const pagamentoParsed = useMemo(() => {
    return parseCondicoesPagamento(proposta.condicoes_pagamento, proposta.preco_venda)
  }, [proposta.condicoes_pagamento, proposta.preco_venda])

  // Baterias do kit (campo kit_baterias da proposta) — tela extra só quando houver.
  const bateriasKit = useMemo(() => parseBateriasJson((proposta as any)?.kit_baterias), [proposta])

  // Simulação FNO gravada (só considerada válida quando proposta financiada com dados mínimos)
  const fnoSimulacao = useMemo(() => {
    if (parseModalidade((proposta as any)?.modalidade_venda) !== 'fno') return null
    const parsed = parseFnoSimulacao((proposta as any)?.fno_simulacao)
    if (!parsed || (parsed.valor_financiado ?? 0) <= 0 || (parsed.prazo_meses ?? 0) <= 0) {
      return null
    }
    return parsed
  }, [proposta])

  // Lista dinâmica de telas do Story: se não houver condição de pagamento definida, omite graciosamente
  const screens: StoryScreenKey[] = useMemo(() => {
    const list: StoryScreenKey[] = ['modulos', 'inversor']

    if (bateriasKit.length > 0) {
      list.push('baterias')
    }

    list.push('geracao', 'economia', 'roi', 'qualidades')

    if (pagamentoParsed.temCondicoes) {
      list.push('pagamento')
    }

    // Slide FNO: só quando a proposta é financiada e tem simulação gravada válida
    if (fnoSimulacao) {
      list.push('fno')
    }

    list.push('valor_assinatura')
    return list
  }, [pagamentoParsed.temCondicoes, fnoSimulacao])

  const totalScreens = screens.length
  const activeScreenKey = screens[currentScreenIndex] || screens[0]

  // Decompor o kit em componentes detalhados
  const specs = useMemo(() => {
    return parseKitDetailedItems({
      kitNome: proposta.kit_nome,
      kitPotenciaKw: proposta.kit_potencia_kw,
      kitFabricante: proposta.kit_fabricante,
      descricao: (proposta as any)?.kit_descricao || proposta.kit?.descricao,
      observacoes: proposta.observacoes,
      consumoKwh: proposta.lead?.consumo_mensal_kwh,
      stringBox: (proposta as any)?.kit_string_box || proposta.kit?.string_box,
      marcaPainel: (proposta as any)?.kit_marca_painel || proposta.kit?.marca_painel,
      marcaInversor: (proposta as any)?.kit_marca_inversor || proposta.kit?.marca_inversor,
      potenciaPainelW: (proposta as any)?.kit_potencia_painel_w || proposta.kit?.potencia_painel_w,
      potenciaInversorKw:
        (proposta as any)?.kit_potencia_inversor_kw || proposta.kit?.potencia_inversor_kw,
      tipoEstrutura: (proposta as any)?.kit_tipo_estrutura || proposta.kit?.tipo_estrutura,
    })
  }, [proposta])

  // Dados técnicos específicos dos módulos
  const moduloItem = specs.itens.find((it) => it.tipo === 'modulo')
  const quantidadeModulos = specs.quantidadeModulosTotal || moduloItem?.quantidade || 10

  const marcaPainel =
    (proposta as any)?.kit_marca_painel ||
    proposta.kit?.marca_painel ||
    moduloItem?.fabricanteModelo?.split(' ')[0] ||
    (proposta.kit_fabricante ? proposta.kit_fabricante.split('/')[0]?.trim() : '') ||
    'Tier 1'

  const potenciaPainelW =
    (proposta as any)?.kit_potencia_painel_w ||
    proposta.kit?.potencia_painel_w ||
    (moduloItem?.potenciaUnit ? parseInt(moduloItem.potenciaUnit.replace(/\D/g, ''), 10) : 0) ||
    (proposta.kit_potencia_kw && quantidadeModulos
      ? Math.round((Number(proposta.kit_potencia_kw) * 1000) / Number(quantidadeModulos))
      : 630)

  const potenciaPainelFormatada = `${potenciaPainelW}W`

  // Dados técnicos específicos dos inversores (um kit pode ter vários modelos)
  const inversoresItens = specs.itens.filter((it) => it.tipo === 'inversor')
  const inversorItem = inversoresItens[0]
  // Prioriza o snapshot da proposta (kit_qtd_inversores, ex.: 52 microinversores),
  // depois o extraído da descrição do kit e, por último, o fallback 1.
  const rawQtdInversoresProposta = Number(
    (proposta as any)?.kit_qtd_inversores ?? proposta.kit?.qtd_inversores,
  )
  const qtdInversoresProposta =
    Number.isFinite(rawQtdInversoresProposta) && rawQtdInversoresProposta > 0
      ? Math.round(rawQtdInversoresProposta)
      : 0
  const quantidadeInversores = qtdInversoresProposta || Number(inversorItem?.quantidade) || 1

  const marcaInversor =
    (proposta as any)?.kit_marca_inversor ||
    proposta.kit?.marca_inversor ||
    inversorItem?.fabricanteModelo?.split(' ')[0] ||
    (proposta.kit_fabricante?.includes('/')
      ? proposta.kit_fabricante.split('/')[1]?.trim()
      : proposta.kit_fabricante) ||
    'Homologado INMETRO'

  const rawPotenciaInversor =
    (proposta as any)?.kit_potencia_inversor_kw ||
    proposta.kit?.potencia_inversor_kw ||
    (inversorItem?.potenciaUnit
      ? parseFloat(inversorItem.potenciaUnit.replace(/[^\d.,]/g, '').replace(',', '.'))
      : undefined)

  const potenciaInversorKw =
    rawPotenciaInversor && !isNaN(rawPotenciaInversor) && rawPotenciaInversor > 0
      ? rawPotenciaInversor
      : undefined

  const inversorPrincipal =
    inversorItem?.fabricanteModelo ||
    (potenciaInversorKw ? `${marcaInversor} ${potenciaInversorKw} kW` : marcaInversor)

  // Rótulos das linhas de inversor (para a lista de múltiplos modelos):
  // "46× Sungrow SH-RS 2,5 kW" — quantidade de cada linha + modelo completo.
  const rotulosInversores = inversoresItens.map((it) => {
    const qtd = Number(it.quantidade) || 1
    const modelo = it.fabricanteModelo || it.nome
    return `${qtd}× ${modelo}`
  })
  const totalUnidadesInversores = inversoresItens.reduce(
    (acc, it) => acc + (Number(it.quantidade) || 1),
    0,
  )
  const temMultiplosInversores = inversoresItens.length > 1

  const stringBoxDesc =
    rotuloStringBox((proposta as any)?.kit_string_box || proposta.kit?.string_box || '') ||
    specs.itens.find((it) => it.tipo === 'string_box')?.nome ||
    ''

  // Dados de tipo de instalação e estrutura de fixação:
  // Vêm de dossies_engenharia (tipo_instalacao/tipo_estrutura_detalhe) ou da proposta (kit_tipo_estrutura)
  const infoInstalacaoEstrutura = useMemo(() => {
    const dossie = proposta.dossie_engenharia
    const tipoInstDossie = (dossie?.tipo_instalacao || '').trim().toLowerCase()
    const detalheDossie = (dossie?.tipo_estrutura_detalhe || '').trim()
    const propTipoEstrutura = (
      (proposta as any)?.kit_tipo_estrutura ||
      proposta.kit?.tipo_estrutura ||
      ''
    ).trim()

    // Rótulo amigável de instalação
    let rotuloInstalacao = ''
    if (tipoInstDossie === 'telhado') {
      rotuloInstalacao = detalheDossie ? `Telhado (${detalheDossie})` : 'Instalação em Telhado'
    } else if (tipoInstDossie === 'solo') {
      rotuloInstalacao = detalheDossie ? `Solo (${detalheDossie})` : 'Instalação em Solo'
    } else if (tipoInstDossie === 'outro') {
      rotuloInstalacao = detalheDossie || 'Instalação Especial'
    } else if (detalheDossie) {
      rotuloInstalacao = detalheDossie
    }

    // Se não veio do dossiê, tentar inferir do kit_tipo_estrutura da proposta
    if (!rotuloInstalacao && propTipoEstrutura) {
      if (propTipoEstrutura === 'solo_monoposte') {
        rotuloInstalacao = 'Instalação em Solo (Monoposte)'
      } else if (propTipoEstrutura === 'mini_trilho') {
        rotuloInstalacao = 'Telhado Metálico (Mini Trilho)'
      } else if (propTipoEstrutura === 'fibrocimento') {
        rotuloInstalacao = 'Telhado de Fibrocimento'
      } else if (propTipoEstrutura !== 'outro') {
        rotuloInstalacao = propTipoEstrutura
      }
    }

    // Estrutura de fixação correspondente
    let rotuloFixacao = ''
    if (detalheDossie) {
      const dLower = detalheDossie.toLowerCase()
      if (dLower.includes('fibrocimento')) {
        rotuloFixacao = 'Hastes em inox com vedação e trilhos de alumínio'
      } else if (dLower.includes('cerâmic') || dLower.includes('colonial')) {
        rotuloFixacao = 'Ganchos estruturais em inox para telha cerâmica'
      } else if (
        dLower.includes('metálic') ||
        dLower.includes('mini') ||
        dLower.includes('trapezoidal')
      ) {
        rotuloFixacao = 'Mini trilhos em alumínio com fita EPDM estanque'
      } else if (dLower.includes('laje')) {
        rotuloFixacao = 'Triângulos inclinados em alumínio de alta resistência'
      } else if (dLower.includes('solo') || dLower.includes('monoposte')) {
        rotuloFixacao = 'Monoposte / perfis em aço galvanizado a fogo'
      } else {
        rotuloFixacao = `Suportes e perfis específicos para ${detalheDossie}`
      }
    } else if (propTipoEstrutura) {
      if (propTipoEstrutura === 'solo_monoposte') {
        rotuloFixacao = 'Estrutura monoposte em aço galvanizado a fogo'
      } else if (propTipoEstrutura === 'mini_trilho') {
        rotuloFixacao = 'Mini trilhos em alumínio anodizado com vedação EPDM'
      } else if (propTipoEstrutura === 'fibrocimento') {
        rotuloFixacao = 'Parafusos prisioneiros em inox e perfis de alumínio'
      }
    }

    // Fallback de especificação detalhada da estrutura se houver item
    const itemEstrutura = specs.itens.find((it) => it.tipo === 'estrutura')
    if (!rotuloFixacao && itemEstrutura && itemEstrutura.nome) {
      rotuloFixacao = itemEstrutura.especificacao || itemEstrutura.nome
    }

    const temDados = Boolean(rotuloInstalacao || rotuloFixacao)

    return {
      temDados,
      tipoInstalacao: rotuloInstalacao,
      estruturaFixacao: rotuloFixacao,
    }
  }, [proposta, specs])

  const tipoEstruturaRotulo =
    infoInstalacaoEstrutura.tipoInstalacao ||
    (proposta as any)?.kit_tipo_estrutura ||
    proposta.kit?.tipo_estrutura ||
    specs.itens.find((it) => it.tipo === 'estrutura')?.nome

  // Cálculos solares
  const consumoKwh = proposta.lead?.consumo_mensal_kwh || 400
  const geracaoEstimadaKwh =
    specs.geracaoMensalEstimadaKwh ||
    (proposta.kit_potencia_kw
      ? calcularGeracaoMensalKwh(proposta.kit_potencia_kw)
      : Math.round(consumoKwh))
  const economiaMensal = calcularEconomiaMensal(consumoKwh)
  const economiaAnual = economiaMensal * 12
  const economia30Anos = economiaAnual * 30 // 30 anos
  const investimentoTotal = proposta.preco_venda || 0
  const paybackAnos =
    investimentoTotal > 0 && economiaAnual > 0
      ? (investimentoTotal / economiaAnual).toFixed(1).replace('.', ',')
      : '3,2'

  const proposalNumber = (proposta.id || 'ECO').slice(-6).toUpperCase()
  const localCliente =
    [proposta.lead?.cidade, proposta.lead?.estado].filter(Boolean).join(' - ') || 'Brasil'

  // Identificação do inversor e marca em destaque
  const marcaInversorLower = (
    marcaInversor ||
    proposta.kit_nome ||
    proposta.kit_fabricante ||
    ''
  ).toLowerCase()
  const isInversorSungrow = marcaInversorLower.includes('sungrow')
  const isInversorHuawei = marcaInversorLower.includes('huawei')
  const isInversorDestaque = isInversorSungrow || isInversorHuawei

  // Resolver foto de abertura / kit IA / obra
  const fotoAbertura = useMemo(() => {
    if (Array.isArray(proposta.fotos_selecionadas) && proposta.fotos_selecionadas.length > 0) {
      const primeiro = proposta.fotos_selecionadas[0]
      if (primeiro.origem === 'lead') {
        const leadPh = (proposta.fotos_obra || []).find((p) => p.id === primeiro.id)
        const url = leadPh?.url || leadPh?.foto || ''
        if (url) {
          return {
            url,
            origem: 'lead' as const,
            tag: 'Foto da Obra',
            legenda: primeiro.legenda || leadPh?.legenda || 'Instalação Real do Cliente',
            isKitIa: false,
          }
        }
      } else {
        const inst = INSTITUTIONAL_INSTALLATION_PHOTOS.find((p) => p.id === primeiro.id)
        if (inst) {
          return {
            url: inst.src,
            origem: 'institucional' as const,
            tag: inst.tag,
            legenda: primeiro.legenda || inst.legenda,
            isKitIa: false,
          }
        } else if (primeiro.id && primeiro.id.startsWith('kit_')) {
          const kitUrl =
            proposta.kit?.imagem_ia_url ||
            (proposta.kit?.imagem_ia && proposta.kit?.id
              ? `/api/files/kits/${proposta.kit.id}/${proposta.kit.imagem_ia}`
              : '')
          if (kitUrl) {
            return {
              url: kitUrl,
              origem: 'kit_ia' as const,
              tag: 'IA • Kit',
              legenda: primeiro.legenda || 'Simulação fotorrealista do kit solar homologado',
              isKitIa: true,
            }
          }
        } else if (primeiro.id) {
          const pbHost = window.location.origin
          const url = `${pbHost}/api/files/fotos_institucionais/${primeiro.id}/${primeiro.id}.jpg`
          return {
            url,
            origem: 'institucional' as const,
            tag: 'IA • Galeria',
            legenda: primeiro.legenda || 'Instalação Solar Homologada',
            isKitIa: false,
          }
        }
      }
    }

    const kitImgUrl =
      proposta.kit?.imagem_ia_url ||
      (proposta.kit?.imagem_ia && proposta.kit?.id
        ? `/api/files/kits/${proposta.kit.id}/${proposta.kit.imagem_ia}`
        : '')

    if (kitImgUrl) {
      return {
        url: kitImgUrl,
        origem: 'kit_ia' as const,
        tag: 'IA • Kit',
        legenda: `Simulação fotorrealista do ${proposta.kit_nome || 'kit solar'}`,
        isKitIa: true,
      }
    }

    return null
  }, [proposta])

  // Resolver fotos selecionadas para a prova social discreta na tela de qualidades
  const resolvedPhotos = useMemo(() => {
    const list: Array<{
      id: string
      url: string
      titulo: string
      legenda: string
      descricao: string
      tag: string
      local: string
    }> = []

    if (Array.isArray(proposta.fotos_selecionadas) && proposta.fotos_selecionadas.length > 0) {
      proposta.fotos_selecionadas.forEach((sel, i) => {
        if (sel.origem === 'lead') {
          const leadPh = (proposta.fotos_obra || []).find((p) => p.id === sel.id)
          const url = leadPh?.url || leadPh?.foto || ''
          if (url) {
            list.push({
              id: `lead-${sel.id}-${i}`,
              url,
              titulo: sel.legenda || leadPh?.legenda || `Instalação do Cliente #${i + 1}`,
              legenda: sel.legenda || leadPh?.legenda || 'Instalação executada pela Ecosolar',
              descricao: 'Acompanhamento de engenharia e ART assinada.',
              tag: 'Obra do Cliente',
              local: localCliente,
            })
          }
        } else {
          const inst = INSTITUTIONAL_INSTALLATION_PHOTOS.find((p) => p.id === sel.id)
          if (inst) {
            list.push({
              id: inst.id,
              url: inst.src,
              titulo: inst.titulo,
              legenda: sel.legenda || inst.legenda,
              descricao: inst.descricao,
              tag: inst.tag,
              local: inst.local,
            })
          } else if (sel.id) {
            const pbHost = window.location.origin
            const url = `${pbHost}/api/files/fotos_institucionais/${sel.id}/${sel.id}.jpg`
            list.push({
              id: sel.id,
              url,
              titulo: sel.legenda || 'Instalação Solar Homologada',
              legenda: sel.legenda || 'Instalação Solar Homologada',
              descricao: 'Acompanhamento de engenharia e ART assinada.',
              tag: 'Galeria Inst.',
              local: localCliente,
            })
          }
        }
      })
    } else if (proposta.fotos_obra && proposta.fotos_obra.length > 0) {
      proposta.fotos_obra.slice(0, 3).forEach((ph, i) => {
        list.push({
          id: ph.id || `lead-${i}`,
          url: ph.url || ph.foto || '',
          titulo: ph.legenda || `Obra Homologada #${i + 1}`,
          legenda: ph.legenda || 'Instalação executada pela Ecosolar',
          descricao: 'Instalação homologada com acompanhamento de engenharia.',
          tag: 'Obra Homologada',
          local: localCliente,
        })
      })
    } else {
      INSTITUTIONAL_INSTALLATION_PHOTOS.slice(0, 3).forEach((inst) => {
        list.push({
          id: inst.id,
          url: inst.src,
          titulo: inst.titulo,
          legenda: inst.legenda,
          descricao: inst.descricao,
          tag: inst.tag,
          local: inst.local,
        })
      })
    }
    return list
  }, [proposta, localCliente])

  // Navegação
  const handleNext = useCallback(() => {
    if (currentScreenIndex < totalScreens - 1) {
      setCurrentScreenIndex((prev) => prev + 1)
      setProgressPercent(0)
    }
  }, [currentScreenIndex, totalScreens])

  const handlePrev = useCallback(() => {
    if (currentScreenIndex > 0) {
      setCurrentScreenIndex((prev) => prev - 1)
      setProgressPercent(0)
    }
  }, [currentScreenIndex])

  // Timer de avanço estilo Instagram Story (pausado na última tela de assinatura)
  useEffect(() => {
    if (currentScreenIndex === totalScreens - 1 || isPaused) {
      return
    }

    const interval = 80 // ms
    const step = 100 / (8500 / interval) // 8.5 segundos por tela

    const timer = setInterval(() => {
      setProgressPercent((old) => {
        if (old >= 100) {
          handleNext()
          return 0
        }
        return old + step
      })
    }, interval)

    return () => clearInterval(timer)
  }, [currentScreenIndex, totalScreens, isPaused, handleNext])

  // Disparar evento de conclusão de visualização quando o cliente atinge a ÚLTIMA tela da sequência (valor_assinatura)
  useEffect(() => {
    const isLastScreen = currentScreenIndex === totalScreens - 1
    if (isLastScreen && !hasTriggeredCompletion) {
      setHasTriggeredCompletion(true)
      if (onStoryCompleted) {
        onStoryCompleted()
      }
    }
  }, [currentScreenIndex, totalScreens, hasTriggeredCompletion, onStoryCompleted])

  // Controle por teclado
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault()
        handleNext()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handlePrev()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleNext, handlePrev])

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nomeConfirmacao.trim()) return
    await onAccept(nomeConfirmacao.trim())
  }

  return (
    <div className="min-h-screen bg-[#060F1E] text-white flex flex-col items-center justify-center p-2 sm:p-4 selection:bg-amber-400 selection:text-slate-950">
      {/* Contêiner Estilo Story: proporção vertical de smartphone/story */}
      <div
        className="relative w-full max-w-[500px] h-[94vh] max-h-[880px] bg-gradient-to-b from-[#0A192F] via-[#0D2340] to-[#071324] rounded-3xl overflow-hidden shadow-2xl border border-white/10 flex flex-col justify-between"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {/* Barra de Progresso Estilo Story (Segmentada no topo) */}
        <div className="absolute top-0 left-0 right-0 z-30 pt-3 px-3 pb-2 bg-gradient-to-b from-[#060F1E]/95 to-transparent">
          <div className="flex items-center gap-1">
            {screens.map((_, idx) => {
              let fillWidth = '0%'
              if (idx < currentScreenIndex) {
                fillWidth = '100%'
              } else if (idx === currentScreenIndex) {
                fillWidth = `${progressPercent}%`
              }
              return (
                <button
                  type="button"
                  key={`progress-${idx}`}
                  onClick={() => {
                    setCurrentScreenIndex(idx)
                    setProgressPercent(0)
                  }}
                  className="flex-1 h-1 sm:h-1.5 bg-white/25 rounded-full overflow-hidden cursor-pointer p-0 border-0 focus:outline-hidden"
                  title={`Tela ${idx + 1}`}
                  aria-label={`Ir para a tela ${idx + 1} de ${totalScreens}`}
                >
                  <div
                    className="h-full bg-amber-400 transition-all duration-75 ease-linear rounded-full shadow-[0_0_8px_rgba(251,191,36,0.8)]"
                    style={{ width: fillWidth }}
                  />
                </button>
              )
            })}
          </div>

          {/* Top Bar Header: Logo Ecosolar, Nome do Cliente, Botão PDF e Trocar para Clássica */}
          <div className="flex items-center justify-between gap-2 mt-2 pt-1 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-white p-1 flex items-center justify-center shadow-xs">
                <img
                  src={officialLogoPng}
                  alt="Ecosolar"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <span className="font-black text-xs text-white block leading-tight">
                  ECO<span className="text-[#F5C518]">SOLAR</span>
                </span>
                <span className="text-[10px] text-amber-300 font-medium block leading-tight truncate max-w-[150px]">
                  {proposta.lead?.nome ? `${proposta.lead.nome.split(' ')[0]}` : 'Cliente'} • Nº{' '}
                  {proposalNumber}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {onSwitchToClassic && (
                <button
                  type="button"
                  onClick={onSwitchToClassic}
                  className="text-[10px] px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 transition-colors font-medium border border-white/15"
                  title="Alternar para o formato de proposta clássico (completo e rolável)"
                >
                  Ver Clássica
                </button>
              )}
              <button
                type="button"
                onClick={onDownloadPDF}
                className="text-[10px] px-2 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition-colors flex items-center gap-1 shadow-xs"
                title="Baixar proposta em PDF"
              >
                <FileDown className="w-3 h-3 stroke-[2.5]" />
                <span>PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* Zonas de Toque Laterais estilo Instagram (Toque esquerdo = voltar, Toque direito = avançar) */}
        <button
          type="button"
          onClick={handlePrev}
          disabled={currentScreenIndex === 0}
          aria-label="Voltar tela anterior"
          className="absolute left-0 top-16 bottom-20 w-1/4 z-20 opacity-0 focus:opacity-10 focus:bg-white/10 disabled:pointer-events-none text-left pl-2 cursor-pointer flex items-center"
        >
          <ChevronLeft className="w-6 h-6 text-white drop-shadow-md" />
        </button>
        <button
          type="button"
          onClick={handleNext}
          disabled={currentScreenIndex === totalScreens - 1}
          aria-label="Avançar próxima tela"
          className="absolute right-0 top-16 bottom-20 w-1/4 z-20 opacity-0 focus:opacity-10 focus:bg-white/10 disabled:pointer-events-none text-right pr-2 cursor-pointer flex items-center justify-end"
        >
          <ChevronRight className="w-6 h-6 text-white drop-shadow-md" />
        </button>

        {/* Conteúdo Central da Tela Ativa */}
        <div className="flex-1 flex flex-col justify-between pt-16 pb-3 px-4 sm:px-6 relative z-10 overflow-y-auto">
          {/* ======================================================== */}
          {/* TELA 1: CARROSSEL DE EQUIPAMENTOS — (1) MÓDULOS SOLARES  */}
          {/* ======================================================== */}
          {activeScreenKey === 'modulos' && (
            <div className="flex-1 flex flex-col justify-between space-y-3 animate-in fade-in duration-300 py-1">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[11px] font-black uppercase tracking-wider">
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Equipamento: Módulos Fotovoltaicos
                  </span>
                </div>

                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Painéis de <span className="text-amber-400">Alta Potência</span>
                </h1>
                <p className="text-xs text-slate-300">
                  Módulos fotovoltaicos Tier 1 com tecnologia de captação solar contínua.
                </p>
              </div>

              {/* CARD DESTAQUE GIGANTE: Quantidade, Marca e Potência bem grandes */}
              <div className="relative rounded-2xl overflow-hidden border-2 border-amber-400/70 shadow-2xl bg-gradient-to-br from-[#0F284E] via-[#0A192F] to-[#153460] p-4 sm:p-5 text-center">
                {/* Glow decorativo de fundo */}
                <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-amber-400/20 blur-2xl pointer-events-none" />
                <div className="absolute -bottom-10 -left-10 w-36 h-36 rounded-full bg-sky-500/15 blur-2xl pointer-events-none" />

                <span className="text-[10px] uppercase tracking-widest text-amber-300 font-extrabold block">
                  Configuração Homologada dos Painéis
                </span>

                {/* Bloco com Quantidade e Potência Grandes */}
                <div className="my-3 space-y-1">
                  <div className="text-3xl sm:text-4xl font-black text-white tracking-tight flex items-baseline justify-center gap-2">
                    <span className="text-amber-400 text-4xl sm:text-5xl font-mono-numbers">
                      {quantidadeModulos}
                    </span>
                    <span>painéis de</span>
                    <span className="text-amber-300 text-3xl sm:text-4xl font-mono-numbers">
                      {potenciaPainelFormatada}
                    </span>
                  </div>

                  {/* Marca em Destaque Especial */}
                  <div className="inline-block mt-2 px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black text-sm sm:text-base uppercase tracking-wider shadow-md">
                    Marca: {marcaPainel}
                  </div>
                </div>

                {/* Faixa técnica rápida */}
                <div className="grid grid-cols-2 gap-2 pt-3 border-t border-white/10 text-xs">
                  <div className="bg-black/30 rounded-lg p-2 text-left">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">
                      Potência Total
                    </span>
                    <strong className="text-white text-sm font-mono-numbers">
                      {specs.potenciaTotalFormatada}
                    </strong>
                  </div>
                  <div className="bg-black/30 rounded-lg p-2 text-right">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">
                      Geração Linear
                    </span>
                    <strong className="text-emerald-300 text-sm">30 Anos de Geração Linear</strong>
                  </div>
                </div>
              </div>

              {/* Bloco discreto de Tipo de Instalação e Estrutura de Fixação (omitido graciosamente se vazio) */}
              {infoInstalacaoEstrutura.temDados && (
                <div className="rounded-xl bg-white/5 border border-amber-400/30 p-2.5 text-xs space-y-1 text-left">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] uppercase font-bold text-amber-300 flex items-center gap-1">
                      <Layers className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>Instalação do Projeto</span>
                    </span>
                    {infoInstalacaoEstrutura.tipoInstalacao && (
                      <span className="text-[10px] font-bold text-white px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40">
                        {infoInstalacaoEstrutura.tipoInstalacao}
                      </span>
                    )}
                  </div>
                  {infoInstalacaoEstrutura.estruturaFixacao && (
                    <p className="text-[11px] text-slate-300 leading-tight">
                      <strong className="text-slate-200">Fixação:</strong>{' '}
                      {infoInstalacaoEstrutura.estruturaFixacao}
                    </p>
                  )}
                </div>
              )}

              {/* Tecnologias dos módulos em pílulas */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 space-y-0.5">
                  <span className="text-[10px] text-amber-300 font-bold block">
                    ⚡ Células Half-Cell & PERC
                  </span>
                  <p className="text-[11px] text-slate-300 leading-tight">
                    Alta eficiência mesmo em dias nublados e menor perda térmica.
                  </p>
                </div>
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 space-y-0.5">
                  <span className="text-[10px] text-amber-300 font-bold block">
                    🛡️ Vidro Anti-Reflexo
                  </span>
                  <p className="text-[11px] text-slate-300 leading-tight">
                    Vidro temperado autolimpante com resistência a chuvas de granizo.
                  </p>
                </div>
              </div>

              {/* GUIA AMIGÁVEL: Mascote da Ecosolar dando vida aos números dos módulos */}
              <MascotSpeechBubble
                titulo="O Mascote Explica:"
                fala={
                  infoInstalacaoEstrutura.tipoInstalacao
                    ? `Com esses ${quantidadeModulos} painéis de ${potenciaPainelFormatada} da ${marcaPainel} instalados sob medida em seu ${infoInstalacaoEstrutura.tipoInstalacao.toLowerCase()}, seu imóvel vai gerar energia limpa todos os dias!`
                    : `Com esses ${quantidadeModulos} painéis de ${potenciaPainelFormatada} da ${marcaPainel}, seu imóvel vai gerar energia limpa todos os dias direto do sol!`
                }
                dica={
                  infoInstalacaoEstrutura.estruturaFixacao
                    ? `Fixação segura: ${infoInstalacaoEstrutura.estruturaFixacao}.`
                    : '30 anos de geração linear: seu sistema gerando energia por décadas.'
                }
                destaqueBadge={`${specs.potenciaTotalFormatada}`}
                humor="animado"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA 2: CARROSSEL DE EQUIPAMENTOS — (2) INVERSOR SOLAR    */}
          {/* ======================================================== */}
          {activeScreenKey === 'inversor' && (
            <div className="flex-1 flex flex-col justify-between space-y-3 animate-in fade-in duration-300 py-1">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-400/40 text-blue-300 text-[11px] font-black uppercase tracking-wider">
                  <Cpu className="w-3.5 h-3.5 text-blue-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Equipamento: Inversor Fotovoltaico
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  O Coração do Sistema: <span className="text-amber-400">{marcaInversor}</span>
                </h2>
                <p className="text-xs text-slate-300">
                  Converte a energia solar em eletricidade perfeita para o padrão da sua casa.
                </p>
              </div>

              {/* CARD DESTAQUE GIGANTE: Inversor com Potência, Marca e Quantidade */}
              <div className="relative rounded-2xl overflow-hidden border-2 border-blue-400/70 shadow-2xl bg-gradient-to-br from-[#0B254E] via-[#0A192F] to-[#122A4E] p-4 sm:p-5 text-center">
                <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-blue-400/20 blur-2xl pointer-events-none" />

                <span className="text-[10px] uppercase tracking-widest text-sky-300 font-extrabold block">
                  Inversor Interativo On-Grid
                </span>

                {/* Potência e Marca em Letras Garrafais */}
                <div className="my-3 space-y-1">
                  <div className="text-3xl sm:text-4xl font-black text-white tracking-tight flex items-baseline justify-center gap-2 flex-wrap">
                    <span className="text-sky-300 text-3xl sm:text-4xl font-mono-numbers">
                      {marcaInversor}
                    </span>
                    {potenciaInversorKw ? (
                      <span className="text-amber-400 text-4xl sm:text-5xl font-mono-numbers">
                        {potenciaInversorKw} kW
                      </span>
                    ) : null}
                  </div>

                  <div className="inline-flex items-center gap-2 mt-2 px-3 py-1 rounded-lg bg-blue-500/20 border border-blue-400/40 text-blue-200 text-xs font-bold">
                    <span>Quantidade:</span>
                    <strong className="text-white text-sm">
                      {quantidadeInversores} {quantidadeInversores === 1 ? 'unidade' : 'unidades'}
                    </strong>
                    {isInversorDestaque && (
                      <span className="ml-1 text-[9px] bg-amber-400 text-slate-950 font-black px-1.5 py-0.5 rounded uppercase">
                        Líder Mundial
                      </span>
                    )}
                  </div>
                </div>

                {/* Descrição técnica do inversor */}
                <p className="text-xs text-slate-200 leading-relaxed pt-1">
                  {isInversorSungrow
                    ? 'Inversor Sungrow com eficiência superior a 98,5%, proteção contra surtos DPS integrada e assistência técnica ágil no Brasil garantida pela Ecosolar.'
                    : isInversorHuawei
                      ? 'Inversor Huawei FusionSolar com inteligência artificial, máxima segurança AFCI e monitoramento inteligente pelo celular.'
                      : `${inversorPrincipal} com homologação INMETRO, alta confiabilidade e conexão autorizada na rede da concessionária Energisa.`}
                </p>

                {/* Kit com múltiplos modelos de inversor: uma linha por modelo */}
                {temMultiplosInversores && (
                  <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5 text-left">
                    <span className="text-[10px] uppercase tracking-widest text-sky-300 font-extrabold block">
                      Inversores do Kit ({totalUnidadesInversores}{' '}
                      {totalUnidadesInversores === 1 ? 'unidade' : 'unidades'})
                    </span>
                    {rotulosInversores.map((rotulo, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2 bg-black/30 rounded-lg p-2 border border-blue-400/20"
                      >
                        <Cpu className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                        <span className="text-xs text-slate-100 font-semibold leading-snug">
                          {rotulo}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {stringBoxDesc && (
                  <div className="mt-3 pt-2 border-t border-white/10 text-[11px] text-slate-300">
                    Proteção: <strong className="text-amber-300">{stringBoxDesc}</strong>
                  </div>
                )}
              </div>

              {/* BLOCO EM DESTAQUE: Kit Completo e Protegido com String box CC (DPS/Disjuntores), Cabos MC4 e String box AC */}
              <div className="rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-r from-emerald-950/60 via-[#0A192F] to-emerald-900/40 p-3 shadow-xl space-y-2 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Proteção Elétrica Completa</span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-md">
                    <CheckCircle2 className="w-3 h-3 stroke-[3]" />
                    <span>Kit Completo e Protegido</span>
                  </span>
                </div>

                <div className="rounded-xl bg-black/40 border border-emerald-400/30 p-2.5 space-y-1">
                  <div className="text-xs font-bold text-amber-300 flex items-start gap-1.5 leading-snug">
                    <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      String box CC com disjuntores e DPS — protege o inversor contra surtos
                      elétricos
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-tight">
                    Segurança total contra descargas atmosféricas e sobretensões na corrente
                    contínua dos painéis.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-white/5 rounded-lg p-2 border border-white/10 space-y-0.5">
                    <span className="text-[10px] font-bold text-emerald-300 block">
                      ✓ Cabos Solares MC4
                    </span>
                    <p className="text-[10px] text-slate-300 leading-tight">
                      Cabos solares com conectores MC4 estanques IP68 com proteção anti-chama e UV.
                    </p>
                  </div>
                  <div className="bg-white/5 rounded-lg p-2 border border-white/10 space-y-0.5">
                    <span className="text-[10px] font-bold text-emerald-300 block">
                      ✓ String Box AC / CA
                    </span>
                    <p className="text-[10px] text-slate-300 leading-tight">
                      Disjuntor CA e proteção na saída do inversor até o quadro geral da
                      concessionária.
                    </p>
                  </div>
                </div>
              </div>

              {/* Pilares do Inversor */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 space-y-0.5">
                  <span className="text-[10px] text-emerald-400 font-bold block flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Garantia Oficial
                  </span>
                  <p className="text-[11px] text-slate-300 leading-tight">
                    Até 10-12 anos de garantia de fábrica com troca ágil.
                  </p>
                </div>
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 space-y-0.5">
                  <span className="text-[10px] text-amber-300 font-bold block flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> Wi-Fi no Celular
                  </span>
                  <p className="text-[11px] text-slate-300 leading-tight">
                    Acompanhe em tempo real a geração e economia na palma da mão.
                  </p>
                </div>
              </div>

              {/* GUIA AMIGÁVEL: Mascote da Ecosolar dando vida ao inversor */}
              <MascotSpeechBubble
                titulo="O Mascote Explica:"
                fala={
                  potenciaInversorKw
                    ? `O inversor ${marcaInversor} de ${potenciaInversorKw} kW é o maestro da usina! E aqui seu kit é 100% completo e protegido com string box CC (DPS contra surtos), string box AC e cabos solares MC4.`
                    : `O inversor ${marcaInversor} é o maestro da usina! E aqui seu kit é 100% completo e protegido com string box CC (DPS contra surtos), string box AC e cabos solares MC4.`
                }
                dica="Kit Completo e Protegido: segurança absoluta para seu patrimônio."
                destaqueBadge={potenciaInversorKw ? `${potenciaInversorKw} kW` : undefined}
                humor="conselheiro"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA (OPCIONAL): BATERIAS DO KIT                          */}
          {/* ======================================================== */}
          {activeScreenKey === 'baterias' && (
            <div className="flex-1 flex flex-col justify-between space-y-3 animate-in fade-in duration-300 py-1">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/40 text-violet-300 text-[11px] font-black uppercase tracking-wider">
                  <BatteryCharging className="w-3.5 h-3.5 text-violet-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Equipamento: Banco de Baterias
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Autonomia com <span className="text-violet-400">Baterias de Lítio</span>
                </h2>
                <p className="text-xs text-slate-300">
                  Energia armazenada para usar à noite, em apagões ou fora dos horários de sol.
                </p>
              </div>

              {/* CARD DESTAQUE: Total de armazenamento */}
              <div className="relative rounded-2xl overflow-hidden border-2 border-violet-400/70 shadow-2xl bg-gradient-to-br from-[#1B1040] via-[#0A192F] to-[#241452] p-4 sm:p-5 text-center">
                <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-violet-500/20 blur-2xl pointer-events-none" />

                <span className="text-[10px] uppercase tracking-widest text-violet-300 font-extrabold block">
                  Armazenamento Total do Kit
                </span>

                <div className="my-3">
                  <div className="text-4xl sm:text-5xl font-black text-white font-mono-numbers tracking-tight">
                    {totalKwhBaterias(bateriasKit).toLocaleString('pt-BR', {
                      maximumFractionDigits: 2,
                    })}
                    <span className="text-lg text-violet-300 font-bold ml-1">kWh</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1">
                    de capacidade instalada em baterias
                  </p>
                </div>

                {/* Linhas reais de bateria gravadas no kit */}
                <div className="space-y-1.5 pt-3 border-t border-white/10 text-left">
                  {bateriasKit.map((b, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 bg-black/30 rounded-lg p-2 border border-violet-400/20"
                    >
                      <BatteryCharging className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                      <span className="text-xs text-slate-200 font-semibold leading-snug">
                        {rotuloBateria(b)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Benefícios rápidos */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 space-y-0.5">
                  <span className="text-[10px] text-violet-300 font-bold block">
                    🌙 Energia à Noite
                  </span>
                  <p className="text-[11px] text-slate-300 leading-tight">
                    Consuma a energia gerada durante o dia mesmo após o pôr do sol.
                  </p>
                </div>
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 space-y-0.5">
                  <span className="text-[10px] text-violet-300 font-bold block">
                    🛡️ Proteção contra Apagões
                  </span>
                  <p className="text-[11px] text-slate-300 leading-tight">
                    Seus equipamentos essenciais continuam funcionando em quedas de energia.
                  </p>
                </div>
              </div>

              {/* GUIA AMIGÁVEL: Mascote explicando o banco de baterias */}
              <MascotSpeechBubble
                titulo="O Mascote Explica:"
                fala={`Além dos painéis, seu kit tem banco de baterias com ${totalKwhBaterias(bateriasKit).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kWh: energia guardada para você usar quando quiser, até de madrugada!`}
                dica="Baterias de lítio com BMS integrado e longa vida útil."
                destaqueBadge={`${totalKwhBaterias(bateriasKit).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kWh`}
                humor="animado"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA: GERAÇÃO MENSAL ESTIMADA                             */}
          {/* ======================================================== */}
          {activeScreenKey === 'geracao' && (
            <div className="flex-1 flex flex-col justify-between space-y-3 animate-in fade-in duration-300 py-1">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[11px] font-black uppercase tracking-wider">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Geração Mensal de Energia
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Produção de <span className="text-amber-400">Energia Limpa</span>
                </h2>
                <p className="text-xs text-slate-300">
                  Dimensionamento sob medida para zerar a conta de luz de{' '}
                  <strong className="text-white">{proposta.lead?.nome || 'você'}</strong>.
                </p>
              </div>

              {/* Imagem do Kit ou Card de Geração Estimada */}
              {fotoAbertura ? (
                <div className="relative rounded-2xl overflow-hidden border border-amber-400/50 shadow-xl bg-slate-950">
                  <div className="h-36 sm:h-40 w-full relative overflow-hidden bg-slate-900">
                    <img
                      src={fotoAbertura.url}
                      alt={fotoAbertura.legenda}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A192F] via-[#0A192F]/40 to-transparent" />

                    <div className="absolute top-2 right-2">
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 shadow-md">
                        {fotoAbertura.tag}
                      </span>
                    </div>

                    <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] text-white">
                      <span className="font-bold truncate max-w-[65%]">
                        {proposta.kit_nome || 'Kit Solar Ecosolar'}
                      </span>
                      <span className="text-amber-300 font-extrabold">
                        {specs.potenciaTotalFormatada}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-gradient-to-r from-[#0A192F] via-[#0E274A] to-[#0A192F] flex items-center justify-between border-t border-white/10">
                    <div>
                      <span className="text-[9px] uppercase tracking-widest text-slate-400 font-extrabold block">
                        Geração Mensal Estimada
                      </span>
                      <span className="text-2xl font-black text-amber-300 font-mono-numbers">
                        ~{geracaoEstimadaKwh} kWh/mês
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] uppercase tracking-widest text-slate-400 font-extrabold block">
                        Cobertura
                      </span>
                      <span className="text-xs font-black text-emerald-400 block">
                        100% do consumo
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-gradient-to-br from-white/10 to-white/5 backdrop-blur-md rounded-2xl p-5 border border-amber-400/40 text-center relative overflow-hidden shadow-xl">
                  <span className="text-[10px] uppercase tracking-widest text-slate-400 font-extrabold block">
                    Geração Mensal Estimada
                  </span>
                  <div className="text-4xl sm:text-5xl font-black text-amber-300 font-mono-numbers my-1.5 tracking-tight flex items-baseline justify-center gap-1.5">
                    <span>~{geracaoEstimadaKwh}</span>
                    <span className="text-lg text-white font-bold">kWh/mês</span>
                  </div>
                  <div className="inline-block bg-[#0A192F]/80 px-3 py-1 rounded-lg border border-white/10 text-xs font-semibold text-emerald-300">
                    Supre 100% do seu consumo médio de {consumoKwh} kWh/mês
                  </div>
                </div>
              )}

              {/* Métricas de radiação e local */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Localização
                  </span>
                  <p className="text-white font-bold truncate mt-0.5">{localCliente}</p>
                  <p className="text-[10px] text-amber-300">Alta irradiação solar</p>
                </div>
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Fixação Estrutural
                  </span>
                  <p className="text-white font-bold truncate mt-0.5">
                    {tipoEstruturaRotulo || 'Telhado / Solo'}
                  </p>
                  <p className="text-[10px] text-emerald-400">Alumínio naval reforçado</p>
                </div>
              </div>

              {/* GUIA AMIGÁVEL: Mascote da Ecosolar dando vida à geração */}
              <MascotSpeechBubble
                titulo="O Mascote Explica:"
                fala={`Com cerca de ${geracaoEstimadaKwh} kWh gerados todo mês, você nunca mais vai se preocupar em ligar o ar-condicionado nos dias mais quentes!`}
                dica={`Dimensionado exatamente para o perfil de ${localCliente}.`}
                destaqueBadge={`~${geracaoEstimadaKwh} kWh`}
                humor="feliz"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA 4: ECONOMIA NA CONTA DE LUZ                          */}
          {/* ======================================================== */}
          {activeScreenKey === 'economia' && (
            <div className="flex-1 flex flex-col justify-between space-y-3 animate-in fade-in duration-300 py-1">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Economia na Fatura de Energia
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Alívio Imediato no <span className="text-emerald-400">Seu Bolso</span>
                </h2>
                <p className="text-xs text-slate-300">
                  Veja a diferença drástica do que você paga hoje vs o que pagará com a Ecosolar.
                </p>
              </div>

              {/* Comparativo de Economia Mensal e Anual */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-gradient-to-br from-emerald-950/60 to-emerald-900/40 rounded-2xl p-3.5 border-2 border-emerald-400/60 text-center shadow-lg">
                  <span className="text-[10px] uppercase tracking-widest text-emerald-300 font-extrabold block">
                    Economia Todo Mês
                  </span>
                  <p className="text-2xl sm:text-3xl font-black text-emerald-300 font-mono-numbers my-1">
                    {formatBRL(economiaMensal)}
                  </p>
                  <p className="text-[10px] text-slate-200">Deixa de ir para a distribuidora</p>
                </div>

                <div className="bg-gradient-to-br from-amber-950/40 to-amber-900/30 rounded-2xl p-3.5 border border-amber-400/50 text-center shadow-lg">
                  <span className="text-[10px] uppercase tracking-widest text-amber-300 font-extrabold block">
                    Economia em 1 Ano
                  </span>
                  <p className="text-2xl sm:text-3xl font-black text-amber-300 font-mono-numbers my-1">
                    {formatBRL(economiaAnual)}
                  </p>
                  <p className="text-[10px] text-slate-200">Dinheiro livre para investir</p>
                </div>
              </div>

              {/* Card visual comparando Antes x Depois */}
              <div className="bg-black/30 rounded-2xl p-3 border border-white/10 space-y-2 text-xs">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    <span>Conta Atual (Sem Solar):</span>
                  </span>
                  <strong className="text-rose-400 font-mono-numbers">
                    ~{formatBRL(economiaMensal + 60)}/mês
                  </strong>
                </div>

                <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span>Conta Nova (Com Ecosolar):</span>
                  </span>
                  <strong className="text-emerald-300 font-mono-numbers">
                    Apenas taxa mínima da Energisa
                  </strong>
                </div>

                <div className="flex items-center justify-between text-[11px] text-amber-300 font-bold pt-0.5">
                  <span>Redução direta na fatura:</span>
                  <span className="bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full">
                    Até 95% de economia
                  </span>
                </div>
              </div>

              {/* GUIA AMIGÁVEL: Mascote da Ecosolar dando vida à economia */}
              <MascotSpeechBubble
                titulo="O Mascote Explica:"
                fala={`São ${formatBRL(economiaMensal)} a mais no seu bolso todo santo mês! Em um ano, são ${formatBRL(economiaAnual)} que viram viagens, reformas ou investimentos.`}
                dica="Energia solar se paga sozinha com o valor que você já gasta hoje na conta."
                destaqueBadge={`${formatBRL(economiaMensal)}/mês`}
                humor="animado"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA 5: RETORNO SOBRE O INVESTIMENTO (ROI 30 ANOS)        */}
          {/* ======================================================== */}
          {activeScreenKey === 'roi' && (
            <div className="flex-1 flex flex-col justify-between space-y-3 animate-in fade-in duration-300 py-1">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Retorno sobre Investimento (ROI)
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Seu Dinheiro Rendendo <span className="text-emerald-400">Muito Mais</span>
                </h2>
                <p className="text-xs text-slate-300">
                  Energia solar não é gasto, é o investimento mais seguro e rentável do Brasil.
                </p>
              </div>

              {/* Card Destaque da Economia em 30 Anos */}
              <div className="bg-gradient-to-r from-emerald-950/70 via-emerald-900/50 to-[#0A192F] rounded-2xl p-4 border-2 border-emerald-400 text-center shadow-xl">
                <span className="text-[10px] uppercase tracking-widest text-emerald-300 font-extrabold block">
                  Economia Acumulada em 30 Anos
                </span>
                <p className="text-3xl sm:text-4xl font-black text-emerald-300 font-mono-numbers my-1 tracking-tight">
                  {formatBRL(economia30Anos)}
                </p>
                <p className="text-[11px] text-slate-300">
                  Patrimônio protegido contra a inflação e aumento contínuo da tarifa elétrica.
                </p>
              </div>

              {/* Payback e Comparativo */}
              <div className="grid grid-cols-2 gap-2 text-center text-xs">
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Payback Estimado
                  </span>
                  <p className="text-xl font-black text-amber-300 font-mono-numbers mt-0.5">
                    ~{paybackAnos} anos
                  </p>
                  <p className="text-[10px] text-slate-400">Retorno integral do valor</p>
                </div>

                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Rentabilidade Média
                  </span>
                  <p className="text-xl font-black text-emerald-300 font-mono-numbers mt-0.5">
                    25% a 32% a.a.
                  </p>
                  <p className="text-[10px] text-slate-400">Isento de Imposto de Renda</p>
                </div>
              </div>

              {/* Comparativo Resumido com Poupança e CDB */}
              <div className="bg-black/30 rounded-xl p-2.5 border border-white/10 text-xs space-y-1">
                <div className="flex items-center justify-between text-emerald-300 font-bold">
                  <span>☀️ Energia Solar Ecosolar:</span>
                  <span>~28% a.a. líquido</span>
                </div>
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>🏦 CDB 100% CDI:</span>
                  <span>~8,5% a.a. (com IR retido)</span>
                </div>
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>💰 Poupança Bancária:</span>
                  <span>~6,5% a.a. (perde da inflação)</span>
                </div>
              </div>

              {/* GUIA AMIGÁVEL: Mascote da Ecosolar dando vida ao ROI */}
              <MascotSpeechBubble
                titulo="O Mascote Explica:"
                fala={`Em ~${paybackAnos} anos o sistema se paga integralmente e você tem quase 30 anos de energia gratuita gerando mais de ${formatBRL(economia30Anos)} no seu bolso com 30 anos de geração linear garantida!`}
                dica="Nenhum investimento de banco bate o retorno da energia solar."
                destaqueBadge={`Payback ~${paybackAnos} anos`}
                humor="comemorando"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA 6: QUALIDADES DA ECOSOLAR ENERGY                     */}
          {/* ======================================================== */}
          {activeScreenKey === 'qualidades' && (
            <div className="flex-1 flex flex-col justify-between space-y-3 animate-in fade-in duration-300 py-1">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Por que Escolher a Ecosolar?
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Engenharia Própria & <span className="text-amber-400">Homologação</span>
                </h2>
                <p className="text-xs text-slate-300">
                  Solução Chave na Mão: nós cuidamos de 100% da burocracia e entregamos funcionando.
                </p>
              </div>

              {/* 3 Pilares Ecosolar */}
              <div className="space-y-2">
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-400/20 text-amber-400 flex items-center justify-center shrink-0 font-bold text-xs">
                    1
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      Projeto com Emissão de ART no CREA
                    </h4>
                    <p className="text-[11px] text-slate-300">
                      Engenheiro responsável habilitado com rigor total de segurança e cálculo
                      eólico.
                    </p>
                  </div>
                </div>

                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-400/20 text-emerald-400 flex items-center justify-center shrink-0 font-bold text-xs">
                    2
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      Homologação Inclusa na Energisa
                    </h4>
                    <p className="text-[11px] text-slate-300">
                      Parecer de acesso, vistoria e troca para o relógio bidirecional sem dor de
                      cabeça.
                    </p>
                  </div>
                </div>

                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-400/20 text-blue-400 flex items-center justify-center shrink-0 font-bold text-xs">
                    3
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">Pós-Venda e Suporte Regional</h4>
                    <p className="text-[11px] text-slate-300">
                      Garantia de instalação com equipe técnica local pronta para atender você.
                    </p>
                  </div>
                </div>
              </div>

              {/* Prova Social Discreta (fotos de instalações reais) */}
              {resolvedPhotos.length > 0 && (
                <div className="bg-black/30 rounded-xl p-2 border border-white/10">
                  <div className="flex items-center justify-between mb-1.5 text-[10px]">
                    <span className="font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Camera className="w-3 h-3 text-amber-400" />
                      <span>Instalações Homologadas</span>
                    </span>
                    <span className="text-emerald-400 font-semibold">✓ Padrão NR10/NR35</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {resolvedPhotos.slice(0, 3).map((ph, idx) => (
                      <button
                        key={`story-photo-${idx}`}
                        type="button"
                        onClick={() => setSelectedPhotoModal(ph)}
                        className="group relative aspect-4/3 rounded-lg overflow-hidden border border-white/15 bg-slate-900 focus:outline-hidden"
                      >
                        <img
                          src={ph.url}
                          alt={ph.legenda}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-1">
                          <span className="text-[8px] text-white font-medium truncate block w-full text-left">
                            {ph.tag}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* GUIA AMIGÁVEL: Mascote da Ecosolar garantindo a tranquilidade */}
              <MascotSpeechBubble
                titulo="O Mascote Garante:"
                fala="Aqui na Ecosolar você não precisa esquentar a cabeça com nada! Nossa engenharia cuida do projeto, da Energisa e da instalação com padrão de excelência."
                dica="Mais de centenas de clientes satisfeitos gerando sua própria energia."
                destaqueBadge="100% Chave na Mão"
                humor="animado"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA MEIO DE PAGAMENTO: Modalidades Genéricas sem Bancos   */}
          {/* ======================================================== */}
          {activeScreenKey === 'pagamento' && (
            <div className="flex-1 flex flex-col justify-between space-y-2.5 animate-in fade-in duration-300 py-1">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[11px] font-black uppercase tracking-wider">
                  <Wallet className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Meio & Modalidades de Pagamento
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Opções de <span className="text-amber-400">Pagamento</span>
                </h2>
                <p className="text-xs text-slate-300">
                  Condições flexíveis para você começar a gerar a sua própria energia limpa hoje
                  mesmo.
                </p>
              </div>

              {/* MODALIDADES GENÉRICAS APRESENTADAS COM DESTAQUE CONVIDATIVO */}
              <div className="space-y-2">
                {/* 1. PAGAMENTO À VISTA — A MELHOR OPÇÃO EM DESTAQUE VISUAL MÁXIMO */}
                <div className="relative rounded-2xl p-3 sm:p-3.5 border-2 border-emerald-400 bg-gradient-to-br from-emerald-950/80 via-[#0A192F] to-[#0A192F] shadow-xl text-left ring-2 ring-emerald-400/30">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0 text-emerald-300">
                        <BadgePercent className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-black text-white tracking-tight">
                            Pagamento à Vista
                          </span>
                        </div>
                        <span className="text-[10px] text-emerald-300 font-bold uppercase tracking-wider block">
                          ⭐ A Melhor Opção
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 shadow-sm shrink-0">
                      Melhor Retorno
                    </span>
                  </div>

                  <p className="text-xs text-emerald-100/90 leading-snug pl-10 font-medium">
                    A melhor opção de rentabilidade: garanta o desconto máximo e tenha retorno
                    financeiro imediato desde o primeiro dia de sol.
                  </p>
                </div>

                {/* 2. CARTÃO DE CRÉDITO — EM ATÉ 24X, DEPENDENDO DA BANDEIRA */}
                <div className="relative rounded-2xl p-3 sm:p-3.5 border border-sky-400/70 bg-gradient-to-br from-sky-950/50 via-[#0A192F] to-[#0A192F] shadow-md text-left">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0 text-sky-300">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs sm:text-sm font-black text-white tracking-tight block">
                          Cartão de Crédito
                        </span>
                        <span className="text-[10px] text-sky-300 font-semibold block">
                          Praticidade e rapidez
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-sky-400/90 text-slate-950 shadow-sm shrink-0">
                      Até 24x
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 leading-snug pl-10 font-medium">
                    Em até 24 vezes, dependendo da bandeira do seu cartão, sem comprometer o limite
                    global em operadoras selecionadas.
                  </p>
                </div>

                {/* 3. FINANCIAMENTO BANCÁRIO — PARCERIAS ECOSOLAR ENERGY */}
                <div className="relative rounded-2xl p-3 sm:p-3.5 border border-amber-400/70 bg-gradient-to-br from-amber-950/50 via-[#0A192F] to-[#0A192F] shadow-md text-left">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0 text-amber-300">
                        <Landmark className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs sm:text-sm font-black text-white tracking-tight block">
                          Financiamento Bancário
                        </span>
                        <span className="text-[10px] text-amber-300 font-semibold block">
                          Parcerias Ecosolar Energy
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow-sm shrink-0">
                      Taxas Especiais
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 leading-snug pl-10 font-medium">
                    Com as parcerias que a nossa própria empresa, Ecosolar Energy, tem com os bancos
                    e financeiras — a economia na conta quita as parcelas.
                  </p>
                </div>
              </div>

              {/* CONVITE FINAL COM O MASCOTE DA ECOSOLAR */}
              <MascotSpeechBubble
                titulo="Escolha a sua melhor opção!"
                fala="O pagamento à vista é a melhor opção, mas você também conta com cartão em até 24x ou financiamento pelas parcerias da nossa própria Ecosolar Energy com bancos e financeiras. Escolha a sua melhor opção e comece a economizar!"
                dica="Escolha a sua melhor opção na assinatura do projeto."
                destaqueBadge="Sua Escolha"
                humor="animado"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA FINANCIAMENTO FNO: Resumo da simulação financiada    */}
          {/* ======================================================== */}
          {activeScreenKey === 'fno' && fnoSimulacao && (
            <div className="flex-1 flex flex-col justify-between space-y-2.5 animate-in fade-in duration-300 py-1">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[11px] font-black uppercase tracking-wider">
                  <Landmark className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Financiamento FNO
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Financiada pelo <span className="text-amber-400">FNO</span>
                </h2>
                <p className="text-[11px] text-slate-300">
                  Condições especiais negociadas para você: entrada reduzida e parcelas que cabem no
                  seu bolso.
                </p>
              </div>

              {/* Resumo da simulação em cards discretos no padrão corporativo */}
              <div className="space-y-2">
                <div className="rounded-2xl p-3.5 border-2 border-amber-400/70 bg-gradient-to-br from-amber-950/50 via-[#0A192F] to-[#0A192F] shadow-md text-center space-y-1">
                  <span className="text-[10px] uppercase tracking-widest text-slate-300 font-extrabold block">
                    Valor Financiado
                  </span>
                  <div className="text-2xl sm:text-3xl font-black text-amber-300 font-mono-numbers tracking-tight">
                    {formatBRL(fnoSimulacao.valor_financiado || 0)}
                  </div>
                  {(fnoSimulacao.valor_entrada ?? 0) > 0 && (
                    <span className="text-[10.5px] text-emerald-300 font-semibold block">
                      Entrada de {formatBRL(fnoSimulacao.valor_entrada || 0)} no ato
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl p-2.5 border border-white/10 bg-white/5 text-center">
                    <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">
                      Parcelas
                    </span>
                    <span className="text-sm font-black text-white font-mono-numbers block">
                      {fnoSimulacao.prazo_meses}x
                    </span>
                    <span className="text-[10px] text-slate-300 font-mono-numbers block">
                      ≈ {formatBRL(fnoSimulacao.parcela_mensal_estimada || 0)}/mês
                    </span>
                  </div>
                  <div className="rounded-xl p-2.5 border border-white/10 bg-white/5 text-center">
                    <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">
                      Taxa
                    </span>
                    <span className="text-sm font-black text-white font-mono-numbers block">
                      {(fnoSimulacao.taxa_anual_aa ?? 0).toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                      % a.a.
                    </span>
                    {(fnoSimulacao.carencia_meses ?? 0) > 0 && (
                      <span className="text-[10px] text-slate-300 block">
                        Carência de {fnoSimulacao.carencia_meses} meses
                      </span>
                    )}
                  </div>
                </div>

                {(fnoSimulacao.total_a_pagar ?? 0) > 0 && (
                  <div className="rounded-xl p-2.5 border border-white/10 bg-white/5 flex items-center justify-between px-3">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      Total a pagar
                    </span>
                    <span className="text-sm font-black text-white font-mono-numbers">
                      {formatBRL(fnoSimulacao.total_a_pagar || 0)}
                    </span>
                  </div>
                )}
              </div>

              <MascotSpeechBubble
                titulo="Fique tranquilo!"
                fala="O financiamento FNO tem taxa especial e parcelas que cabem no seu bolso — e a economia na conta de energia ajuda a pagar o financiamento todos os meses."
                dica="A data e o valor das parcelas ficam detalhados na proposta completa."
                destaqueBadge="Taxa Especial FNO"
                humor="animado"
              />
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA FINAL: VALOR FINAL COM CTA DE ASSINATURA / ACEITE    */}
          {/* ======================================================== */}
          {activeScreenKey === 'valor_assinatura' && (
            <div className="flex-1 flex flex-col justify-between space-y-2.5 animate-in fade-in duration-300 py-1">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[11px] font-black uppercase tracking-wider">
                  <Award className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {currentScreenIndex + 1} de {totalScreens} • Fechamento & Assinatura Digital
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Investimento Total <span className="text-amber-400">Chave na Mão</span>
                </h2>
                <p className="text-[11px] text-slate-300">
                  Equipamentos {marcaPainel} + {marcaInversor}, engenharia, ART e instalação
                  inclusos.
                </p>
              </div>

              {/* Card de Preço Oficial com Desconto */}
              <div className="bg-gradient-to-br from-white/10 via-[#0A192F] to-[#163868] rounded-2xl p-3.5 border-2 border-amber-400 text-center shadow-xl space-y-1 relative">
                <span className="text-[10px] uppercase tracking-widest text-slate-300 font-extrabold block">
                  Valor Final da Proposta Comercial
                </span>

                {proposta.desconto_percentual && proposta.desconto_percentual > 0 ? (
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-center gap-2">
                      <span className="line-through text-slate-400 text-xs sm:text-sm font-mono-numbers">
                        {formatBRL(proposta.valor_bruto || proposta.preco_venda)}
                      </span>
                      <span className="bg-emerald-500 text-white font-black text-[9px] uppercase px-1.5 py-0.5 rounded">
                        -{proposta.desconto_percentual}% OFF
                      </span>
                    </div>
                    <div className="text-3xl sm:text-4xl font-black text-amber-300 font-mono-numbers tracking-tight">
                      {formatBRL(proposta.preco_venda)}
                    </div>
                    <span className="text-[10px] text-emerald-300 font-semibold block">
                      Economia imediata de{' '}
                      {formatBRL(
                        proposta.valor_desconto ||
                          Math.max(
                            0,
                            (proposta.valor_bruto || proposta.preco_venda) - proposta.preco_venda,
                          ),
                      )}
                    </span>
                  </div>
                ) : (
                  <div className="text-3xl sm:text-4xl font-black text-amber-300 font-mono-numbers tracking-tight my-0.5">
                    {formatBRL(proposta.preco_venda)}
                  </div>
                )}

                {/* Destaque sutil da condição de pagamento também no resumo final */}
                {pagamentoParsed.temCondicoes && (
                  <div className="pt-1.5 pb-1 border-t border-white/10 text-[10.5px] text-left flex items-start gap-1.5 text-slate-200">
                    <Wallet className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">
                      <strong className="text-amber-300">Pagamento:</strong>{' '}
                      {pagamentoParsed.textoSanitizado || proposta.condicoes_pagamento}
                    </span>
                  </div>
                )}

                <div className="pt-1 border-t border-white/10 text-[10px] text-slate-300 flex items-center justify-between">
                  <span>Validade garantida até:</span>
                  <strong className="text-white">{formatDateBR(proposta.data_validade)}</strong>
                </div>
              </div>

              {/* GUIA AMIGÁVEL: Mascote da Ecosolar chamando para a assinatura */}
              <MascotSpeechBubble
                titulo="O Mascote Comemora:"
                fala={
                  pagamentoParsed.temCondicoes
                    ? `Tudo pronto e com as melhores condições de pagamento aprovadas! Preencha seu nome abaixo e garanta sua economia solar.`
                    : 'Tudo pronto para você dar adeus às contas de luz caras! Preencha seu nome abaixo e formalize sua adesão agora mesmo.'
                }
                dica="Aceite eletrônico simples, seguro e com validade jurídica."
                destaqueBadge="Aceite Digital"
                humor="comemorando"
              />

              {/* Formulário de Aceite Digital ou Confirmação */}
              {acceptedSuccess ? (
                <div className="p-3 rounded-2xl bg-emerald-600/90 text-white border border-emerald-400 space-y-1.5 text-center">
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="font-black text-xs sm:text-sm">
                    ✓ Proposta Assinada & Aceita com Sucesso!
                  </h3>
                  <p className="text-[10px] text-emerald-100 leading-tight">
                    Aceite registrado por{' '}
                    <strong>{proposta.aceito_por_nome || proposta.lead?.nome}</strong> em{' '}
                    {formatDateTimeBR(proposta.data_aceite || new Date().toISOString())}.
                  </p>
                  <Button
                    onClick={onDownloadPDF}
                    size="sm"
                    className="bg-white text-emerald-950 hover:bg-slate-100 font-black text-xs gap-1.5 h-8 mt-1"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Baixar Documento Assinado</span>
                  </Button>
                </div>
              ) : (
                <form
                  onSubmit={handleFormSubmit}
                  className="bg-white/5 rounded-2xl p-3 border border-white/15 space-y-2"
                >
                  <div className="space-y-1 text-left">
                    <Label
                      htmlFor="storyNomeAceite"
                      className="text-[11px] font-bold text-slate-200"
                    >
                      Nome Completo do Cliente Contratante (para assinatura eletrônica)
                    </Label>
                    <Input
                      id="storyNomeAceite"
                      value={nomeConfirmacao}
                      onChange={(e) => setNomeConfirmacao(e.target.value)}
                      placeholder="Ex: João da Silva"
                      required
                      className="h-9 text-xs bg-black/40 border-white/20 text-white font-medium"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={accepting}
                    className="w-full h-10 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-xl gap-2 border border-amber-400"
                  >
                    {accepting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                        <span>Formalizando Assinatura Digital...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-slate-950 stroke-[3]" />
                        <span>Assinar & Aceitar Proposta Agora</span>
                      </>
                    )}
                  </Button>

                  <div className="text-[9px] text-slate-400 flex items-center justify-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Aceite auditável com registro de IP e data/hora oficial</span>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Barra Inferior com Controles: Voltar / Contador / Avançar */}
        <div className="relative z-30 px-4 py-2.5 bg-[#060F1E]/95 border-t border-white/10 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrev}
            disabled={currentScreenIndex === 0}
            className="text-xs h-8.5 font-semibold bg-white/5 hover:bg-white/15 text-white border-white/15 disabled:opacity-30 gap-1 px-3"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Voltar</span>
          </Button>

          <div className="text-[11px] font-bold text-slate-300">
            {currentScreenIndex + 1} de {totalScreens}
          </div>

          {currentScreenIndex < totalScreens - 1 ? (
            <Button
              type="button"
              size="sm"
              onClick={handleNext}
              className="text-xs h-8.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black gap-1 px-4 shadow-md"
            >
              <span>Avançar</span>
              <ChevronRight className="w-4 h-4 stroke-[3]" />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const el = document.getElementById('storyNomeAceite')
                if (el) el.focus()
              }}
              className="text-xs h-8.5 bg-emerald-500 hover:bg-emerald-400 text-white font-black gap-1 px-3 shadow-md"
            >
              <span>Assinar</span>
              <Check className="w-4 h-4 stroke-[3]" />
            </Button>
          )}
        </div>
      </div>

      {/* Modal de Zoom da Foto da Prova Social */}
      <Dialog
        open={!!selectedPhotoModal}
        onOpenChange={(open) => !open && setSelectedPhotoModal(null)}
      >
        <DialogContent className="sm:max-w-2xl p-4 bg-[#0A192F] text-white border border-white/20">
          {selectedPhotoModal && (
            <div className="space-y-3">
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Badge className="bg-amber-400 text-slate-950 font-black text-xs uppercase px-2 py-0.5">
                    {selectedPhotoModal.tag}
                  </Badge>
                  <DialogTitle className="text-sm font-bold text-white">
                    {selectedPhotoModal.titulo}
                  </DialogTitle>
                </div>
              </DialogHeader>

              <div className="rounded-xl overflow-hidden bg-black/60 border border-white/15 max-h-[55vh] flex items-center justify-center">
                <img
                  src={selectedPhotoModal.url}
                  alt={selectedPhotoModal.legenda}
                  className="max-h-[55vh] w-auto max-w-full object-contain"
                />
              </div>

              <div className="p-3 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-300 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Local: {selectedPhotoModal.local}</span>
                  <span className="text-emerald-400 font-bold">✓ Homologação Ecosolar</span>
                </div>
                <p className="text-slate-200">{selectedPhotoModal.descricao}</p>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedPhotoModal(null)}
                  className="text-xs bg-white/10 hover:bg-white/20 text-white border-white/20"
                >
                  Fechar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
