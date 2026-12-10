import pb from '@/lib/pocketbase/client'

// A coleção fno_feriados só permite leitura a superusers: para o usuário comum a
// chamada devolve 403. Por isso a busca é feita no máximo uma vez por sessão de
// página (resultado em cache) e, após falha, não é repetida por um tempo.
const TENTATIVA_NOVA_APOS_FALHA_MS = 10 * 60 * 1000

let cacheFeriados: Set<string> | null = null
let emAndamento: Promise<Set<string>> | null = null
let falhouEm = 0

async function buscarFeriados(): Promise<Set<string>> {
  const set = new Set<string>()
  try {
    const rows = await pb.collection('fno_feriados').getFullList({
      sort: 'data',
      $autoCancel: false,
    } as never)
    for (const r of rows) {
      if (r?.data) set.add(String(r.data).substring(0, 10))
    }
    cacheFeriados = set
    falhouEm = 0
  } catch (err) {
    // Coleção vazia ou sem acesso: segue sem feriados (só fim de semana).
    falhouEm = Date.now()
    console.warn('[fnoFeriados] falha ao carregar feriados:', err)
  }
  return set
}

export const FnoFeriadosService = {
  /** Carrega todos os feriados bancários da coleção fno_feriados (com cache). */
  async carregarFeriados(): Promise<Set<string>> {
    if (cacheFeriados) return cacheFeriados
    if (falhouEm && Date.now() - falhouEm < TENTATIVA_NOVA_APOS_FALHA_MS) {
      return new Set<string>()
    }
    if (!emAndamento) {
      emAndamento = buscarFeriados().finally(() => {
        emAndamento = null
      })
    }
    return emAndamento
  },
}
