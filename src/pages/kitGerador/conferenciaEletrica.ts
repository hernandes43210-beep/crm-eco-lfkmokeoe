// Conferência elétrica do kit: strings × MPPT, string box por inversor, ligação, overload e geração.
// Lógica pura (sem React) para poder ser testada.
import type { PainelItemForm, InversorItemForm } from './formTipos'
import type { Ligacao } from './logica'

export interface InfoInversor {
  mppt: number
  entradasPorMppt: number
  vMaxCc: number
  /** Microinversor: 1 módulo por entrada, sem strings CC (não usa string box) */
  micro?: boolean
}

// MPPT dos inversores vendidos pela BelEnergy (lidos no "Detalhes" do configurador em 02/12/2026).
// A ordem importa: a primeira regra que casar vale.
const TABELA_INVERSORES: Array<[RegExp, InfoInversor]> = [
  [/S2500|MINVSG-MO-220V-2\.5KW/i, { mppt: 4, entradasPorMppt: 1, vMaxCc: 60, micro: true }],
  [
    /SUN2000-(7\.5|8|10)K-LC0|INVHW-MO-220V-(7\.5|10)KW/i,
    { mppt: 3, entradasPorMppt: 1, vMaxCc: 600 },
  ],
  [
    /SUN2000-[2-6](\.\d+)?KTL-L1|INVHW-MO-220V-[3-6]KW/i,
    { mppt: 2, entradasPorMppt: 1, vMaxCc: 600 },
  ],
  [
    /SG(7\.5|8\.0|10)RS-L2|INVSG-MO-220V-(7\.5|10)KW/i,
    { mppt: 3, entradasPorMppt: 1, vMaxCc: 600 },
  ],
  [/SG3(\.0)?RS-L|INVSG-MO-220V-3KW/i, { mppt: 1, entradasPorMppt: 1, vMaxCc: 600 }],
  [
    /SG(4\.0|4\.6|5\.0|6\.0)RS-L|INVSG-MO-220V-[56]KW/i,
    { mppt: 2, entradasPorMppt: 1, vMaxCc: 600 },
  ],
]

// Tensão de circuito aberto (Voc) dos painéis mais usados. Sem cadastro, usa estimativa conservadora.
const TABELA_PAINEIS: Array<[RegExp, number]> = [
  [/RONMA|MFRB-0\.3-BF-132-620W|RM-620W/i, 49.6],
  [/JAM66D45|MFJA-1\.\d-BF-132-6[12]\dW/i, 49.4],
  [/DMEGC|DM62\dG12RT|MFDM-1\.2-BF-132-625W/i, 49.8],
  [/RSM132-8-6[89]\d|MFRI-.*-HJ-132-6[89]\dW|HJT 6[89]\d/i, 48.9],
]
export const VOC_PADRAO = 50
// Voc sobe no frio: −0,25 %/°C, mínima de 10 °C em Rondônia → +4 %
export const FATOR_FRIO = 1.04

export function infoInversor(marca: string, modelo: string): InfoInversor | null {
  const texto = `${marca || ''} ${modelo || ''}`
  for (const [re, info] of TABELA_INVERSORES) if (re.test(texto)) return info
  return null
}

export function vocPainel(marca: string, modelo: string): { voc: number; estimado: boolean } {
  const texto = `${marca || ''} ${modelo || ''}`
  for (const [re, voc] of TABELA_PAINEIS) if (re.test(texto)) return { voc, estimado: false }
  return { voc: VOC_PADRAO, estimado: true }
}

export function maxModulosPorString(voc: number, vMaxCc: number): number {
  if (voc <= 0 || vMaxCc <= 0) return 0
  return Math.floor(vMaxCc / (voc * FATOR_FRIO))
}

/** Modelo de string box Clamper para N strings em um inversor (1 entrada por MPPT). */
export function stringBoxParaStrings(strings: number): string | null {
  if (strings <= 0) return null
  if (strings === 1) return '1E/1S'
  if (strings === 2) return '1-2E/2S'
  if (strings === 3) return '3E/3S'
  return null
}

/** Divide n painéis em s strings o mais iguais possível (ex.: 17 em 2 → [9, 8]). */
export function dividirStrings(n: number, s: number): number[] {
  if (n <= 0 || s <= 0) return []
  const base = Math.floor(n / s)
  const resto = n % s
  return Array.from({ length: s }, (_, i) => base + (i < resto ? 1 : 0))
}

export type NivelCheck = 'ok' | 'aviso' | 'erro'
export interface CheckConferencia {
  nivel: NivelCheck
  texto: string
}

export interface UnidadeInversor {
  rotulo: string
  potenciaKw: number
  info: InfoInversor | null
  micro: boolean
  paineis: number
  strings: number[]
  stringBox: string | null
}

export interface ResultadoConferencia {
  checks: CheckConferencia[]
  unidades: UnidadeInversor[]
  /** string box sugerida agrupada por modelo, ex.: { '1-2E/2S': 2 } */
  stringBoxes: Record<string, number>
  maxPorString: number
  /** true quando todos os inversores são microinversores (sem string box, proteção no lado CA) */
  soMicro: boolean
}

const ehMicro = (tipo: string, info: InfoInversor | null) =>
  !!info?.micro || /micro/i.test(tipo || '')

export function conferirKit(opcoes: {
  paineis: PainelItemForm[]
  inversores: InversorItemForm[]
  ligacao: Ligacao
  consumoKwhMes: number
  geracaoMensal: number
  relacao: number | null
}): ResultadoConferencia {
  const checks: CheckConferencia[] = []
  const paineisValidos = opcoes.paineis.filter((p) => (p.qtd || 0) > 0 && (p.potenciaW || 0) > 0)
  const totalPaineis = paineisValidos.reduce((a, p) => a + (Number(p.qtd) || 0), 0)

  // Voc do pior caso (o maior Voc entre os modelos usados)
  const vocs = paineisValidos.map((p) => vocPainel(p.marca, p.modelo))
  const vocMax = vocs.length ? Math.max(...vocs.map((v) => v.voc)) : VOC_PADRAO
  const vocEstimado = vocs.some((v) => v.estimado)

  // Uma entrada por unidade física de inversor
  const unidades: UnidadeInversor[] = []
  for (const inv of opcoes.inversores) {
    const qtd = Math.max(0, Math.round(Number(inv.qtd) || 0))
    const info = infoInversor(inv.marca, inv.modelo)
    const micro = ehMicro(inv.tipo, info)
    for (let i = 0; i < qtd; i++) {
      unidades.push({
        rotulo: `${inv.marca} ${inv.modelo}`.trim(),
        potenciaKw: Number(inv.potenciaKw) || 0,
        info,
        micro,
        paineis: 0,
        strings: [],
        stringBox: null,
      })
    }
  }

  const unidadesString = unidades.filter((u) => !u.micro)
  const unidadesMicro = unidades.filter((u) => u.micro)
  const soMicro = unidades.length > 0 && unidadesString.length === 0

  const vMaxCc = unidadesString.length
    ? Math.min(...unidadesString.map((u) => u.info?.vMaxCc ?? 600))
    : 600
  const maxPorString = maxModulosPorString(vocMax, vMaxCc)

  if (totalPaineis === 0 || unidades.length === 0) {
    return { checks, unidades, stringBoxes: {}, maxPorString, soMicro }
  }

  // Distribui os painéis entre os inversores na proporção da potência
  const kwTotal = unidades.reduce((a, u) => a + u.potenciaKw, 0) || unidades.length
  let restantes = totalPaineis
  unidades.forEach((u, i) => {
    const parte =
      i === unidades.length - 1
        ? restantes
        : Math.round((totalPaineis * (u.potenciaKw || 1)) / kwTotal)
    u.paineis = Math.max(0, Math.min(parte, restantes))
    restantes -= u.paineis
  })

  // Microinversores: 1 módulo por entrada, sem strings CC e sem string box
  if (unidadesMicro.length) {
    const porMicro = unidadesMicro[0].info
      ? unidadesMicro[0].info.mppt * unidadesMicro[0].info.entradasPorMppt
      : null
    const paineisMicro = unidadesMicro.reduce((a, u) => a + u.paineis, 0)
    const capacidade = porMicro !== null ? porMicro * unidadesMicro.length : null
    if (capacidade === null) {
      checks.push({
        nivel: 'aviso',
        texto:
          'Microinversor sem cadastro de entradas: confira no datasheet quantos módulos cada um aceita.',
      })
    } else if (paineisMicro > capacidade) {
      checks.push({
        nivel: 'erro',
        texto: `Módulos demais para os microinversores: ${paineisMicro} módulos para ${unidadesMicro.length} micro × ${porMicro} entradas = ${capacidade}. Use ${Math.ceil(
          paineisMicro / porMicro,
        )} micros.`,
      })
    } else {
      checks.push({
        nivel: paineisMicro < capacidade ? 'aviso' : 'ok',
        texto: `Microinversor: ${unidadesMicro.length} × ${porMicro} entradas = ${capacidade} módulos (usando ${paineisMicro})${
          paineisMicro < capacidade ? ' — sobram entradas livres' : ''
        }`,
      })
    }
    if (soMicro) {
      checks.push({
        nivel: 'ok',
        texto: 'Sem string box: com microinversor não há strings CC. Proteção: 4 DPS CA no quadro.',
      })
    }
  }

  // Inversores de string: strings por inversor e string box
  let algumErroMppt = false
  let algumDesconhecido = false
  for (const u of unidadesString) {
    const nStrings = u.paineis > 0 && maxPorString > 0 ? Math.ceil(u.paineis / maxPorString) : 0
    u.strings = dividirStrings(u.paineis, nStrings)
    const capacidade = u.info ? u.info.mppt * u.info.entradasPorMppt : null
    if (!u.info) algumDesconhecido = true
    if (capacidade !== null && nStrings > capacidade) algumErroMppt = true
    u.stringBox = stringBoxParaStrings(nStrings)
  }

  const stringBoxes: Record<string, number> = {}
  for (const u of unidadesString)
    if (u.stringBox) stringBoxes[u.stringBox] = (stringBoxes[u.stringBox] || 0) + 1

  if (unidadesString.length) {
    const descricaoStrings = unidadesString
      .map(
        (u, i) =>
          `inv. ${i + 1}: ${u.strings.join('+') || '0'}${u.info ? ` (${u.info.mppt} MPPT)` : ''}`,
      )
      .join(' · ')

    if (algumErroMppt) {
      checks.push({
        nivel: 'erro',
        texto: `Strings demais para os MPPT do inversor (${descricaoStrings}). Use mais inversores ou um modelo com mais MPPT.`,
      })
    } else {
      checks.push({
        nivel: algumDesconhecido ? 'aviso' : 'ok',
        texto: `Strings: ${descricaoStrings} — máx. ${maxPorString} módulos por string${
          vocEstimado ? ' (Voc do painel estimado)' : ''
        }`,
      })
    }
    if (algumDesconhecido) {
      checks.push({
        nivel: 'aviso',
        texto: 'Inversor sem MPPT cadastrado: confira no datasheet quantas strings ele aceita.',
      })
    }

    const semStringBox = unidadesString.some((u) => u.paineis > 0 && !u.stringBox)
    if (semStringBox) {
      checks.push({
        nivel: 'erro',
        texto: 'Nenhuma string box Clamper de 1, 2 ou 3 entradas atende a quantidade de strings.',
      })
    } else {
      const sb = Object.entries(stringBoxes)
        .map(([m, q]) => `${q}× ${m}`)
        .join(' + ')
      checks.push({ nivel: 'ok', texto: `String box Clamper: ${sb} (1 por inversor)` })
    }
  }

  // Ligação do cliente × tipo de inversor
  const algumTrifasico = opcoes.inversores.some((i) => /trif/i.test(i.tipo || ''))
  const algumMonofasico = opcoes.inversores.some((i) => !/trif/i.test(i.tipo || ''))
  if (opcoes.ligacao === 'Monofásica' && algumTrifasico) {
    checks.push({ nivel: 'erro', texto: 'Cliente monofásico com inversor trifásico.' })
  } else if (opcoes.ligacao === 'Trifásica' && algumMonofasico) {
    checks.push({
      nivel: 'aviso',
      texto: 'Cliente trifásico com inversor monofásico: confira o balanceamento entre as fases.',
    })
  } else {
    checks.push({
      nivel: 'ok',
      texto: `Inversor compatível com a ligação ${opcoes.ligacao.toLowerCase()}.`,
    })
  }

  // Overload (sobrecarga CC/CA)
  if (opcoes.relacao !== null && opcoes.relacao > 0) {
    const ov = Math.round((opcoes.relacao - 1) * 1000) / 10
    const nivel: NivelCheck = ov < 0 || ov > 35 ? 'aviso' : 'ok'
    checks.push({
      nivel,
      texto: `Overload ${ov.toLocaleString('pt-BR')}% (faixa recomendada de 0 a 35%)`,
    })
  }

  // Geração × meta de consumo
  if (opcoes.consumoKwhMes > 0 && opcoes.geracaoMensal > 0) {
    const diff = (opcoes.geracaoMensal / opcoes.consumoKwhMes - 1) * 100
    const diffTxt = `${diff >= 0 ? '+' : ''}${(Math.round(diff * 10) / 10).toLocaleString('pt-BR')}%`
    checks.push({
      nivel: Math.abs(diff) <= 5 ? 'ok' : 'aviso',
      texto: `Geração ~${Math.round(opcoes.geracaoMensal).toLocaleString('pt-BR')} kWh/mês contra meta de ${Math.round(
        opcoes.consumoKwhMes,
      ).toLocaleString('pt-BR')} kWh (${diffTxt})`,
    })
  }

  return { checks, unidades, stringBoxes, maxPorString, soMicro }
}

/** Texto do item de string box para a lista de itens do kit. */
export function textoItemStringBox(stringBoxes: Record<string, number>): string {
  const partes = Object.entries(stringBoxes).map(([m, q]) => `${q}× ${m}`)
  return partes.length
    ? `String box Clamper ${partes.join(' + ')} (1 por inversor) — proteção CC`
    : 'String box (proteção CC/CA) — DPS contra surtos e sobrecorrente'
}
