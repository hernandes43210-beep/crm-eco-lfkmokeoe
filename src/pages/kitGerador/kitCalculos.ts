// Cálculos centralizados do Kit Solar para suportar múltiplos painéis e inversores
import {
  kwpDePaineis,
  geracaoPorKwp,
  lucroReal,
  margemReal,
  precoFinalReal,
  tipoRelacao,
  type Ligacao,
  type TipoInstalacao,
} from './logica'
import { round2 } from '@/lib/fnoSimulador'
import type { PainelItemForm, InversorItemForm, BateriaItemForm } from './formTipos'
import type { DadosResumo } from './resumoTipos'
import type { PainelLinha, InversorLinha, BateriaLinha } from '@/services/kitGerador'

export interface EstadoCalculo {
  kwp: number
  kwCa: number
  relacao: number | null
  relacaoTipo: 'sub' | 'ok' | 'sobre' | 'critica'
  geracaoMensal: number
  precoItens: number
  precoFinal: number
  lucro: number
  margemPct: number
  areaM2: number
  qtdPaineisTotal: number
  qtdInversoresTotal: number
  // Cartão da distribuidora (usarCartao = false mantém tudo como antes)
  usarCartao: boolean
  parcelasCartao: number
  taxaCartaoPct: number
  valorTaxaCartao: number
  custoComCartao: number
}

// Converte do estado do formulário para o formato de persistência
export function toPainelLinhas(linhas: PainelItemForm[]): PainelLinha[] {
  return linhas
    .filter((l) => (l.qtd || 0) > 0 && (l.potenciaW || 0) > 0)
    .map((l) => ({
      marca: l.marca || 'Padrão',
      modelo: l.modelo || '',
      potencia_w: Number(l.potenciaW) || 0,
      qtd: Number(l.qtd) || 0,
      area_m2: Number(l.areaM2) || 0,
    }))
}

export function toInversorLinhas(linhas: InversorItemForm[]): InversorLinha[] {
  return linhas
    .filter((l) => (l.qtd || 0) > 0 && (l.potenciaKw || 0) > 0)
    .map((l) => ({
      marca: l.marca || 'Padrão',
      modelo: l.modelo || '',
      potencia_kw: Number(l.potenciaKw) || 0,
      qtd: Number(l.qtd) || 0,
      tipo: l.tipo || 'Monofásico',
    }))
}

// Monta o payload de salvamento em JSON
export function montarPayloadPaineis(linhas: PainelItemForm[], outrosDados: string): string {
  const arr = toPainelLinhas(linhas)
  return JSON.stringify({
    linhas: arr,
    outros_dados: outrosDados.trim(),
  })
}

export function toBateriaLinhas(linhas: BateriaItemForm[]): BateriaLinha[] {
  return linhas
    .filter((l) => (l.qtd || 0) > 0 && ((l.capacidadeKwh || 0) > 0 || l.marca.trim() !== ''))
    .map((l) => ({
      marca: l.marca || 'Padrão',
      modelo: l.modelo || '',
      capacidade_kwh: Number(l.capacidadeKwh) || 0,
      qtd: Number(l.qtd) || 0,
      tensao: l.tensao?.trim() || undefined,
    }))
}

export function montarPayloadInversores(linhas: InversorItemForm[], outrosDados: string): string {
  const arr = toInversorLinhas(linhas)
  return JSON.stringify({
    linhas: arr,
    outros_dados: outrosDados.trim(),
  })
}

/** Payload JSON do campo `bateria` do kit (linhas informativas, fora da fórmula de preço). */
export function montarPayloadBaterias(linhas: BateriaItemForm[]): string {
  return JSON.stringify({ linhas: toBateriaLinhas(linhas) })
}

// Cálculo principal somando todas as linhas de painéis e inversores
export function calcularTudo({
  paineisLinhas,
  inversoresLinhas,
  sol,
  perdas,
  custo,
  acrescimoPct,
  descontoTipo,
  descontoValor,
  itens,
  usarCartao,
  parcelasCartao,
  taxaCartaoPct,
}: {
  paineisLinhas: PainelItemForm[]
  inversoresLinhas: InversorItemForm[]
  sol: number
  perdas: number
  custo: number
  acrescimoPct: number
  descontoTipo: '%' | 'R$'
  descontoValor: number
  itens: Array<{ custo?: number; qtd?: number }>
  // Cartão da distribuidora — quando usarCartao = false, o cálculo é idêntico ao de antes
  usarCartao?: boolean
  parcelasCartao?: number
  taxaCartaoPct?: number
}): EstadoCalculo {
  // Potência CC total (kWp) somando todas as linhas de módulos
  const kwp = paineisLinhas.reduce((acc, p) => {
    return acc + kwpDePaineis(Number(p.qtd) || 0, Number(p.potenciaW) || 0)
  }, 0)

  // Potência CA total (kW) somando todos os inversores
  const kwCa = inversoresLinhas.reduce((acc, inv) => {
    return acc + (Number(inv.qtd) || 0) * (Number(inv.potenciaKw) || 0)
  }, 0)

  // Área total estimada de telhado em m²
  const areaM2 = paineisLinhas.reduce((acc, p) => {
    const areaUnit =
      Number(p.areaM2) > 0 ? Number(p.areaM2) : (Number(p.potenciaW) || 550) >= 500 ? 2.79 : 2.0
    return acc + (Number(p.qtd) || 0) * areaUnit
  }, 0)

  // FDR / Sobrecarga
  let relacao: number | null = null
  if (kwCa > 0 && kwp > 0) {
    relacao = kwp / kwCa
  }
  const relacaoTipo = tipoRelacao(relacao)

  // Geração mensal estimada (kWh/mês = kWp × sol × 30 × (1 − perdas/100))
  const geracaoMensal = kwp * geracaoPorKwp(sol, perdas)

  // Itens adicionais (caso possuam custo opcional)
  const precoItens = itens.reduce(
    (acc, it: any) => acc + (Number(it.custo) || 0) * (Number(it.qtd) || 1),
    0,
  )

  const custoTotal = Number(custo) + precoItens

  // Cartão da distribuidora: taxa sobre o custo do kit (não inclui itens adicionais).
  // Com a chave desligada, taxa = 0 e o cálculo fica exatamente como antes.
  const cartaoAtivo = !!usarCartao
  const taxaPct = cartaoAtivo ? Math.max(0, Number(taxaCartaoPct) || 0) : 0
  const valorTaxa = cartaoAtivo ? round2((Number(custo) || 0) * (taxaPct / 100)) : 0
  const custoComCartao = custoTotal + valorTaxa

  const precoFinal = precoFinalReal(custoComCartao, acrescimoPct, descontoTipo, descontoValor)

  const lucro = lucroReal(custoComCartao, precoFinal)
  const margemPct = margemReal(custoComCartao, precoFinal)

  const qtdPaineisTotal = paineisLinhas.reduce((acc, p) => acc + (Number(p.qtd) || 0), 0)
  const qtdInversoresTotal = inversoresLinhas.reduce((acc, inv) => acc + (Number(inv.qtd) || 0), 0)

  return {
    kwp,
    kwCa,
    relacao,
    relacaoTipo,
    geracaoMensal,
    precoItens,
    precoFinal,
    lucro,
    margemPct,
    areaM2,
    qtdPaineisTotal,
    qtdInversoresTotal,
    usarCartao: cartaoAtivo,
    parcelasCartao: Math.round(Number(parcelasCartao) || 1),
    taxaCartaoPct: taxaPct,
    valorTaxaCartao: valorTaxa,
    custoComCartao,
  }
}

// Monta os dados para o Cartão de Resumo
export function montarDadosResumo({
  calc,
  paineisLinhas,
  inversoresLinhas,
  bateriasLinhas,
  outrosDadosPaineis,
  outrosDadosInversores,
  tipoInstalacao,
  distribuidora,
  ligacao,
  frete,
}: {
  calc: EstadoCalculo
  paineisLinhas: PainelItemForm[]
  inversoresLinhas: InversorItemForm[]
  bateriasLinhas?: BateriaItemForm[]
  outrosDadosPaineis: string
  outrosDadosInversores: string
  tipoInstalacao: TipoInstalacao
  distribuidora: string
  ligacao: Ligacao
  // Novos: frete e cartão da distribuidora (só exibição no resumo)
  frete?: number
  usarCartao?: boolean
  parcelasCartao?: number
  taxaCartaoPct?: number
  valorTaxaCartao?: number
}): DadosResumo {
  return {
    kwp: calc.kwp,
    geracaoMensal: calc.geracaoMensal,
    coberturaPct: null,
    kwCa: calc.kwCa,
    linhaInversor: '',
    areaM2: calc.areaM2,
    tipoInstalacao,
    relacao: calc.relacao,
    itens: [],
    distribuidora,
    custo: 0,
    precoVenda: calc.precoFinal,
    descontoRs: 0,
    precoFinal: calc.precoFinal,
    lucro: calc.lucro,
    margemPct: calc.margemPct,
    paineisLinhas: toPainelLinhas(paineisLinhas),
    inversoresLinhas: toInversorLinhas(inversoresLinhas),
    bateriasLinhas: bateriasLinhas ? toBateriaLinhas(bateriasLinhas) : [],
    outrosDadosPaineis: outrosDadosPaineis.trim(),
    outrosDadosInversores: outrosDadosInversores.trim(),
    relacaoTipo: calc.relacaoTipo,
    ligacao,
    frete: Number(frete) || 0,
    usarCartao: calc.usarCartao,
    parcelasCartao: calc.parcelasCartao,
    taxaCartaoPct: calc.taxaCartaoPct,
    valorTaxaCartao: calc.valorTaxaCartao,
  }
}
