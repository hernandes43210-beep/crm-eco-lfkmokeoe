/**
 * Itens avulsos do Gerador de Kit — produtos vendidos avulsos, fora do kit.
 * Persistidos em kit_gerados.itens_avulsos (JSON: [{nome, qtd, custo_unitario}]).
 * Usados pelo montador, pelo ResumoKit, por Kits Salvos e pela proposta (v2/Clássica e Enxuta).
 */

export interface ItemAvulsoForm {
  id: string
  nome: string
  qtd: number
  custoUnitario: number
}

export interface ItemAvulsoJson {
  nome: string
  qtd: number
  custo_unitario: number
}

export function novoItemAvulso(): ItemAvulsoForm {
  return {
    id: `av-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    nome: '',
    qtd: 1,
    custoUnitario: 0,
  }
}

/** Linhas válidas (com nome e quantidade) prontas para persistir na proposta/kit. */
export function itensAvulsosValidos(linhas: ItemAvulsoForm[] | null | undefined): ItemAvulsoForm[] {
  if (!linhas || !Array.isArray(linhas)) return []
  return linhas.filter(
    (i) => i && typeof i.nome === 'string' && i.nome.trim() !== '' && Number(i.qtd) > 0,
  )
}

export function custoTotalItensAvulsos(linhas: ItemAvulsoForm[] | null | undefined): number {
  return itensAvulsosValidos(linhas).reduce(
    (acc, i) => acc + Number(i.qtd || 0) * Number(i.custoUnitario || 0),
    0,
  )
}

/** Converte as linhas do form para o JSON do banco — tolerante a valores nulos/inválidos. */
export function itensAvulsosParaJson(
  linhas: ItemAvulsoForm[] | null | undefined,
): ItemAvulsoJson[] {
  return itensAvulsosValidos(linhas).map((i) => ({
    nome: i.nome.trim(),
    qtd: Number(i.qtd) || 1,
    custo_unitario: Number(i.custoUnitario) || 0,
  }))
}

/**
 * Lê o campo kit_gerados.itens_avulsos do banco. Pode chegar como string JSON,
 * array já parseado ou objeto { itens: [...] } — aceita tudo, devolve lista tipada.
 */
export function parseItensAvulsos(valor: unknown): ItemAvulsoForm[] {
  if (!valor) return []
  let arr: unknown = valor
  if (typeof valor === 'string') {
    try {
      arr = JSON.parse(valor)
    } catch {
      return []
    }
  }
  if (arr && !Array.isArray(arr) && typeof arr === 'object') {
    const obj = arr as { itens?: unknown }
    if (Array.isArray(obj.itens)) arr = obj.itens
  }
  if (!Array.isArray(arr)) return []
  return arr
    .map((raw, idx) => {
      const o = (raw ?? {}) as Record<string, unknown>
      const nome = String(o.nome ?? o.descricao ?? o.item ?? '').trim()
      if (nome === '') return null
      return {
        id: `av-salvo-${idx}-${Date.now()}`,
        nome,
        qtd: Number(o.qtd) || 1,
        custoUnitario: Number(o.custo_unitario ?? o.custoUnitario ?? o.custo ?? o.valor ?? 0) || 0,
      } satisfies ItemAvulsoForm
    })
    .filter((i): i is ItemAvulsoForm => i !== null)
}

/** Texto do item para a proposta: "2x Suporte adicional" + valor unitário quando informado. */
export function rotuloItemAvulso(item: ItemAvulsoJson | ItemAvulsoForm): string {
  const nome = String(item.nome || '').trim() || 'Item avulso'
  const custo = Number((item as ItemAvulsoJson).custo_unitario ?? 0)
  return custo > 0
    ? `${nome} (R$ ${custo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} un.)`
    : nome
}
