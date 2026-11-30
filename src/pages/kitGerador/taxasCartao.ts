// Tabela de taxas de parcelamento no cartão de crédito da distribuidora (Bel Energy).
// ARQUIVO ÚNICO E DEDICADO — quando a distribuidora mudar as taxas, edite só aqui.
// As chaves são o número de parcelas (1 a 24) e os valores são percentuais (%).

export const TAXAS_CARTAO_BEL: Record<number, number> = {
  1: 2.87,
  2: 4.5,
  3: 5.15,
  4: 5.8,
  5: 6.45,
  6: 7.1,
  7: 8.13,
  8: 8.79,
  9: 9.47,
  10: 10.14,
  11: 10.81,
  12: 11.49,
  13: 12.73,
  14: 13.41,
  15: 14.1,
  16: 14.8,
  17: 15.49,
  18: 16.2,
  19: 17.45,
  20: 18.16,
  21: 18.88,
  22: 19.59,
  23: 20.32,
  24: 21.05,
}

export const PARCELAS_MIN = 1
export const PARCELAS_MAX = 24

/** Lista de parcelas disponíveis (1x … 24x) para a lista do montador. */
export function opcoesParcelasCartao(): number[] {
  const opcoes: number[] = []
  for (let n = PARCELAS_MIN; n <= PARCELAS_MAX; n++) opcoes.push(n)
  return opcoes
}

/** Taxa da tabela para N parcelas (ou null se N estiver fora da tabela). */
export function taxaCartaoParaParcelas(parcelas: number): number | null {
  if (!Number.isFinite(parcelas)) return null
  const n = Math.round(parcelas)
  return TAXAS_CARTAO_BEL[n] ?? null
}
