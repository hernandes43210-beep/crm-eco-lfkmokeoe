import pb from '@/lib/pocketbase/client'
import type {
  Proposta,
  PublicProposta,
  PropostaFotoSelecionada,
  BateriasPropostaJson,
  FnoSimulacaoResumoJson,
} from '@/types/crm'

export interface CreatePropostaPayload {
  lead: string
  kit?: string
  criado_por?: string
  kit_nome: string
  kit_potencia_kw?: number
  kit_fabricante?: string
  custo: number
  margem: number
  preco_venda: number
  desconto_percentual?: number
  valor_desconto?: number
  valor_bruto?: number
  validade_dias: number
  data_validade: string
  condicoes_pagamento?: string
  observacoes?: string
  status: 'Rascunho' | 'Enviada' | 'Aceita' | 'Recusada'
  formato?: 'story' | 'classica' | 'enxuta'
  token_publico: string
  kit_marca_painel?: string
  kit_marca_inversor?: string
  kit_qtd_inversores?: number
  kit_tipo_estrutura?: string
  kit_potencia_painel_w?: number
  kit_potencia_inversor_kw?: number
  kit_descricao?: string
  kit_string_box?: string
  kit_baterias?: BateriasPropostaJson | string
  modalidade_venda?: 'avista' | 'fno'
  fno_simulacao?: FnoSimulacaoResumoJson
  fotos_selecionadas?: PropostaFotoSelecionada[]
}

export interface GetPropostasParams {
  page?: number
  perPage?: number
  leadId?: string
  status?: string
  sort?: string
}

/** Valores aceitos pelo select `propostas.formato` (migration 0095). */
const FORMATOS_VALIDOS = ['classica', 'enxuta', 'story'] as const

/**
 * Garante que o valor de `formato` enviado ao PocketBase esteja sempre entre
 * as opções válidas do select — evita o erro validation_invalid_value quando
 * um chamador repassa um valor antigo/desconhecido.
 */
export function normalizarFormatoProposta(valor: unknown): 'story' | 'classica' | 'enxuta' {
  return FORMATOS_VALIDOS.includes(valor as (typeof FORMATOS_VALIDOS)[number])
    ? (valor as 'story' | 'classica' | 'enxuta')
    : 'classica'
}

/** Remove acentos e põe em minúsculas, para comparar textos livres com as opções do select. */
function textoSemAcento(valor: unknown): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

/**
 * Converte texto livre (ex.: "2 Entradas", "duas entradas") para o valor exato
 * do select `propostas.kit_string_box`. Texto vazio ou não reconhecido → ''.
 */
export function normalizarStringBoxProposta(
  valor: unknown,
): '' | '1_entrada' | '2_entradas' | '3_entradas' {
  const t = textoSemAcento(valor)
  if (!t) return ''
  if (t === '1_entrada' || t === '2_entradas' || t === '3_entradas') return t
  if (/\b3\b|tres|3 ?e\b|3 ?entrada/.test(t)) return '3_entradas'
  if (/\b2\b|duas|dois|2 ?e\b|2 ?entrada/.test(t)) return '2_entradas'
  if (/\b1\b|uma|um\b|1 ?e\b|1 ?entrada/.test(t)) return '1_entrada'
  return ''
}

/**
 * Converte texto livre para o valor exato do select `propostas.kit_tipo_estrutura`.
 * Qualquer texto não vazio que não case com as opções conhecidas vira 'outro'.
 */
export function normalizarTipoEstruturaProposta(
  valor: unknown,
): '' | 'solo_monoposte' | 'mini_trilho' | 'fibrocimento' | 'outro' {
  const t = textoSemAcento(valor)
  if (!t) return ''
  if (t.includes('solo') || t.includes('monoposte')) return 'solo_monoposte'
  if (t.includes('mini') || t.includes('trilho')) return 'mini_trilho'
  if (t.includes('fibro')) return 'fibrocimento'
  return 'outro'
}

/** Valores aceitos pelo select `propostas.status`. */
const STATUS_VALIDOS = ['Rascunho', 'Enviada', 'Aceita', 'Recusada'] as const

export function normalizarStatusProposta(valor: unknown): (typeof STATUS_VALIDOS)[number] {
  const achado = STATUS_VALIDOS.find((s) => textoSemAcento(s) === textoSemAcento(valor))
  return achado ?? 'Rascunho'
}

/** Valores aceitos pelo select `propostas.modalidade_venda`. */
export function normalizarModalidadeVendaProposta(valor: unknown): 'avista' | 'fno' {
  const t = textoSemAcento(valor)
  return t === 'fno' ? 'fno' : 'avista'
}

/**
 * Normaliza todos os campos select de `propostas` presentes no objeto (valores
 * undefined/null são preservados como estão, para não sobrescrever no update).
 */
export function normalizarCamposSelectProposta<T extends object>(dados: T): T {
  const saida: Record<string, unknown> = { ...(dados as Record<string, unknown>) }
  const normalizadores: Record<string, (v: unknown) => unknown> = {
    formato: normalizarFormatoProposta,
    status: normalizarStatusProposta,
    modalidade_venda: normalizarModalidadeVendaProposta,
    kit_string_box: normalizarStringBoxProposta,
    kit_tipo_estrutura: normalizarTipoEstruturaProposta,
  }
  for (const campo of Object.keys(normalizadores)) {
    const valor = saida[campo]
    if (valor === undefined || valor === null) continue
    saida[campo] = normalizadores[campo](valor)
  }
  return saida as T
}

function generateRandomToken(length = 32): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let result = ''
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

export const ProposalsService = {
  generateToken(): string {
    return generateRandomToken(32)
  },

  // O formato do link segue o modelo padrão configurado em /configuracoes
  // (modelo_proposta_padrao); o leitor ainda permite trocar pelo botão interno.
  getPublicUrl(
    token: string,
    options?: { preview?: boolean; formato?: 'story' | 'classica' | 'enxuta' },
  ): string {
    const baseUrl = `${window.location.origin}/proposta/${token}`
    const params: string[] = []
    if (options?.preview) params.push('preview=true')
    params.push(`formato=${options?.formato ?? 'classica'}`)
    return `${baseUrl}?${params.join('&')}`
  },

  async getAllPropostas(params: GetPropostasParams = {}) {
    const { page = 1, perPage = 50, leadId, status, sort = '-created' } = params
    const filters: string[] = []

    if (leadId) {
      filters.push(`lead = "${leadId}"`)
    }
    if (status && status !== 'all') {
      filters.push(`status = "${status}"`)
    }

    return await pb.collection('propostas').getList<Proposta>(page, perPage, {
      filter: filters.length ? filters.join(' && ') : undefined,
      sort,
      expand: 'lead,kit,criado_por',
    })
  },

  async getPropostasByLead(leadId: string) {
    return await pb.collection('propostas').getFullList<Proposta>({
      filter: `lead = "${leadId}"`,
      sort: '-created',
      expand: 'lead,kit,criado_por',
    })
  },

  async getPropostaById(id: string) {
    return await pb.collection('propostas').getOne<Proposta>(id, {
      expand: 'lead,kit,criado_por',
    })
  },

  async createProposta(dataBruta: CreatePropostaPayload) {
    // Normaliza os selects (formato, status, modalidade, string box, estrutura) para os
    // valores exatos do PocketBase e remove campos opcionais vazios/nulos: selects vazios
    // ou fora da lista geram 400 (validation_invalid_value).
    const data = normalizarCamposSelectProposta(dataBruta)
    const payloadLimpo: Record<string, unknown> = {}
    for (const [chave, valor] of Object.entries(data)) {
      if (valor === '' || valor === null || valor === undefined) continue
      if (typeof valor === 'number' && !Number.isFinite(valor)) continue
      payloadLimpo[chave] = valor
    }
    const payloadFormato = {
      ...payloadLimpo,
      formato: normalizarFormatoProposta(data.formato),
    }
    const created = await pb.collection('propostas').create<Proposta>(payloadFormato, {
      expand: 'lead,kit,criado_por',
    })

    // Sincronizar o preco_venda final da proposta no lead para garantir que o KPI "Receita em Jogo" reflita o valor com desconto
    if (data.lead && data.preco_venda && data.preco_venda > 0) {
      try {
        await pb.collection('leads').update(data.lead, {
          preco_venda: data.preco_venda,
        })
      } catch (leadSyncErr) {
        console.warn(
          'Aviso: Não foi possível atualizar preco_venda no lead ao criar proposta:',
          leadSyncErr,
        )
      }
    }

    return created
  },

  async updateProposta(
    id: string,
    data: Partial<Proposta>,
    options?: { registrarHistoricoLead?: boolean; resumoAlteracao?: string },
  ) {
    const dadosNormalizados = normalizarCamposSelectProposta(data)
    const updated = await pb.collection('propostas').update<Proposta>(id, dadosNormalizados, {
      expand: 'lead,kit,criado_por',
    })

    // Se solicitado (ou por padrão quando há lead vinculado), registrar no histórico do lead
    const leadId = updated.lead || (data as any).lead
    if (leadId && options?.registrarHistoricoLead !== false) {
      try {
        const currentLead = await pb.collection('leads').getOne(leadId)
        let historicoList: any[] = []
        if (Array.isArray(currentLead.historico)) {
          historicoList = [...currentLead.historico]
        } else if (typeof currentLead.historico === 'string') {
          try {
            historicoList = JSON.parse(currentLead.historico) || []
          } catch {
            historicoList = []
          }
        }

        const nowIso = new Date().toISOString()
        const autorNome = pb.authStore.record?.name || pb.authStore.record?.email || 'Equipe'
        const precoFormatado = updated.preco_venda
          ? ` - R$ ${updated.preco_venda.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
          : ''
        const descBase = options?.resumoAlteracao
          ? `Proposta comercial editada: ${options.resumoAlteracao} (${updated.kit_nome}${precoFormatado})`
          : `Proposta comercial editada (${updated.kit_nome}${precoFormatado})`

        historicoList.push({
          id: `hist-edit-prop-${Date.now()}`,
          data: nowIso,
          tipo: 'proposta',
          descricao: descBase,
          autor: autorNome,
        })

        const leadUpdates: Record<string, any> = {
          historico: historicoList,
        }

        // Se o lead estiver em Proposta Enviada ou se o preço negociado do lead for atualizado
        if (updated.preco_venda && updated.preco_venda > 0) {
          leadUpdates.preco_venda = updated.preco_venda
        }

        await pb.collection('leads').update(leadId, leadUpdates)
      } catch (histErr) {
        console.warn(
          'Aviso: Não foi possível atualizar histórico do lead após edição da proposta:',
          histErr,
        )
      }
    }

    return updated
  },

  async deleteProposta(id: string) {
    // 1. Obter dados da proposta antes de excluir para registrar no histórico ou atualizar o lead se aplicável
    let leadId: string | undefined
    let propKitNome: string = 'Proposta'
    let propPrecoVenda: number = 0

    try {
      const existing = await pb.collection('propostas').getOne<Proposta>(id)
      leadId = existing.lead
      propKitNome = existing.kit_nome || 'Proposta comercial'
      propPrecoVenda = existing.preco_venda || 0
    } catch {
      // Se não conseguiu buscar antes, prossegue diretamente com o delete
    }

    // 2. Exclui a proposta da collection
    const result = await pb.collection('propostas').delete(id)

    // 3. Se houver lead vinculado, verificar se restam outras propostas para atualizar o status e histórico do lead
    if (leadId) {
      try {
        const remaining = await pb.collection('propostas').getList<Proposta>(1, 1, {
          filter: `lead = "${leadId}"`,
          sort: '-created',
        })

        // Buscar dados atuais do lead para atualizar histórico e status se aplicável
        const currentLead = await pb.collection('leads').getOne(leadId)
        let historicoList: any[] = []
        if (Array.isArray(currentLead.historico)) {
          historicoList = [...currentLead.historico]
        } else if (typeof currentLead.historico === 'string') {
          try {
            historicoList = JSON.parse(currentLead.historico) || []
          } catch {
            historicoList = []
          }
        }

        const nowIso = new Date().toISOString()
        historicoList.push({
          id: `hist-del-prop-${Date.now()}`,
          data: nowIso,
          tipo: 'proposta',
          descricao: `Proposta comercial excluída (${propKitNome}${propPrecoVenda ? ` - R$ ${propPrecoVenda.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''})`,
          autor: pb.authStore.record?.name || pb.authStore.record?.email || 'Equipe',
        })

        const leadUpdates: Record<string, any> = {
          historico: historicoList,
        }

        // Se não restou nenhuma proposta e o status do lead for "Proposta Enviada", voltar para "Contato Feito"
        if (remaining.totalItems === 0) {
          if (currentLead.status === 'Proposta Enviada') {
            leadUpdates.status = 'Contato Feito'
          }
          // Se o lead tiver preco_venda exatamente igual ao da proposta excluída, zera ou mantém
          if (currentLead.preco_venda === propPrecoVenda) {
            leadUpdates.preco_venda = 0
          }
        } else {
          // Se ainda restam outras propostas, atualizar preco_venda para a mais recente se necessário
          const latest = remaining.items[0]
          if (currentLead.preco_venda === propPrecoVenda && latest?.preco_venda) {
            leadUpdates.preco_venda = latest.preco_venda
          }
        }

        await pb.collection('leads').update(leadId, leadUpdates)
      } catch (leadSyncErr) {
        // Falhas não críticas no histórico do lead não impedem o sucesso da exclusão
        console.warn(
          'Aviso: Não foi possível atualizar histórico do lead após exclusão da proposta:',
          leadSyncErr,
        )
      }
    }

    return result
  },

  // Consulta pública por token (não exige auth)
  async getPublicProposta(token: string, options?: { preview?: boolean }): Promise<PublicProposta> {
    const rawToken = token.trim()
    const cleanToken = encodeURIComponent(rawToken)

    // Se o usuário estiver autenticado no PocketBase ou for explicitamente preview, repassa
    const isAuth = Boolean(pb.authStore.isValid && pb.authStore.token)
    const isPreview = options?.preview ?? isAuth

    const queryParams: string[] = []
    if (isPreview) {
      queryParams.push('preview=true')
    }
    const queryString = queryParams.length > 0 ? `?${queryParams.join('&')}` : ''

    const headers: Record<string, string> = {
      Accept: 'application/json',
    }

    if (isAuth && pb.authStore.token) {
      headers['Authorization'] = `Bearer ${pb.authStore.token}`
      headers['x-crm-internal'] = 'true'
    } else if (isPreview) {
      headers['x-crm-internal'] = 'true'
    }

    // 1. Tentar primeiro o endpoint customizado do backend
    try {
      return await pb.send<PublicProposta>(
        `/backend/v1/propostas/public/${cleanToken}${queryString}`,
        {
          method: 'GET',
          headers,
        },
      )
    } catch (err: unknown) {
      console.warn(
        'Endpoint customizado falhou, tentando fallback direto na coleção propostas:',
        err,
      )

      // 2. Fallback direto via SDK na collection "propostas" filtrando por token_publico
      try {
        const found = await pb
          .collection('propostas')
          .getFirstListItem<Proposta>(`token_publico = "${rawToken}"`, {
            expand: 'lead,kit,criado_por',
          })

        // Mapear Proposta para PublicProposta
        const expandedLead = found.expand?.lead as
          | {
              id?: string
              nome?: string
              email?: string
              telefone?: string
              cidade?: string
              estado?: string
              endereco?: string
              bairro?: string
              cep?: string
              consumo_mensal_kwh?: number
              status?: string
            }
          | undefined

        const expandedKit = found.expand?.kit as
          | {
              id?: string
              nome?: string
              fabricante?: string
              potencia_kw?: number
              categoria?: string
              descricao?: string
              imagem_ia?: string
            }
          | undefined

        const expandedVendedor = found.expand?.criado_por as
          | {
              id?: string
              name?: string
              email?: string
            }
          | undefined

        // Fallback: tentar carregar fotos_obra se disponível
        let fallbackFotos: Array<{ id: string; foto: string; legenda?: string; url?: string }> = []
        try {
          const leadId = found.lead
          let records: any[] = []
          if (leadId) {
            const res = await pb.collection('lead_photos').getList(1, 4, {
              filter: `lead = "${leadId}"`,
              sort: 'ordem,created',
            })
            records = res.items
          }
          if (records.length === 0) {
            const res = await pb.collection('lead_photos').getList(1, 4, {
              filter: `foto != ""`,
              sort: '-created',
            })
            records = res.items
          }
          if (records.length > 0) {
            fallbackFotos = records.map((p) => ({
              id: p.id,
              foto: p.foto,
              legenda: p.legenda,
              url: pb.files.getURL(p, p.foto, { thumb: '800x600' }),
            }))
          }
        } catch {
          /* intentionally ignored */
        }

        let parsedFotosSelecionadas: PropostaFotoSelecionada[] | undefined
        try {
          if (found.fotos_selecionadas) {
            if (Array.isArray(found.fotos_selecionadas)) {
              parsedFotosSelecionadas = found.fotos_selecionadas
            } else if (typeof found.fotos_selecionadas === 'string') {
              parsedFotosSelecionadas = JSON.parse(found.fotos_selecionadas)
            }
          }
        } catch {
          parsedFotosSelecionadas = undefined
        }

        return {
          id: found.id,
          token_publico: found.token_publico,
          status: found.status,
          formato: (found.formato as any) || 'classica',
          kit_nome: found.kit_nome,
          kit_potencia_kw: found.kit_potencia_kw,
          kit_fabricante: found.kit_fabricante,
          custo: found.custo,
          margem: found.margem,
          preco_venda: found.preco_venda,
          desconto_percentual: found.desconto_percentual ?? 0,
          valor_desconto: found.valor_desconto ?? 0,
          valor_bruto: found.valor_bruto ?? found.preco_venda,
          validade_dias: found.validade_dias,
          data_validade: found.data_validade,
          condicoes_pagamento: found.condicoes_pagamento,
          observacoes: found.observacoes,
          data_aceite: found.data_aceite,
          aceito_por_nome: found.aceito_por_nome,
          visualizacoes_count: found.visualizacoes_count,
          primeira_visualizacao: found.primeira_visualizacao,
          ultima_visualizacao: found.ultima_visualizacao,
          visualizacoes_historico: found.visualizacoes_historico,
          created: found.created,
          kit_marca_painel: (found as any).kit_marca_painel || undefined,
          kit_marca_inversor: (found as any).kit_marca_inversor || undefined,
          kit_tipo_estrutura: (found as any).kit_tipo_estrutura || undefined,
          kit_potencia_painel_w: (found as any).kit_potencia_painel_w || undefined,
          kit_qtd_inversores: (found as any).kit_qtd_inversores || undefined,
          kit_potencia_inversor_kw: (found as any).kit_potencia_inversor_kw || undefined,
          kit_descricao: (found as any).kit_descricao || undefined,
          kit_string_box: (found as any).kit_string_box || undefined,
          kit_baterias: (found as any).kit_baterias || undefined,
          lead: expandedLead
            ? {
                id: expandedLead.id,
                nome: expandedLead.nome || '',
                email: expandedLead.email || '',
                telefone: expandedLead.telefone || '',
                cidade: expandedLead.cidade,
                estado: expandedLead.estado,
                endereco: expandedLead.endereco,
                bairro: expandedLead.bairro,
                cep: expandedLead.cep,
                consumo_mensal_kwh: expandedLead.consumo_mensal_kwh,
                status: expandedLead.status,
              }
            : null,
          kit: expandedKit
            ? {
                id: expandedKit.id,
                nome: expandedKit.nome,
                fabricante: expandedKit.fabricante,
                potencia_kw: expandedKit.potencia_kw,
                categoria: expandedKit.categoria,
                descricao: expandedKit.descricao,
                string_box: (expandedKit as any).string_box || undefined,
                painel: (expandedKit as any).painel || undefined,
                // Potência/área por painel (para calcular a área necessária de instalação)
                potencia_painel_w: (expandedKit as any).potencia_painel_w || undefined,
                area_m2: (expandedKit as any).area_m2 || undefined,
                inversor: (expandedKit as any).inversor || undefined,
                bateria: (expandedKit as any).bateria || undefined,
                imagem_ia: expandedKit.imagem_ia,
                imagem_ia_url:
                  expandedKit.id && expandedKit.imagem_ia
                    ? pb.files.getURL(expandedKit as any, expandedKit.imagem_ia)
                    : undefined,
              }
            : null,
          vendedor: expandedVendedor
            ? {
                name: expandedVendedor.name,
                email: expandedVendedor.email,
              }
            : null,
          fotos_selecionadas: parsedFotosSelecionadas,
          fotos_obra: fallbackFotos,
        }
      } catch (fallbackErr: unknown) {
        // Se ambos falharem, tratar mensagem de erro amigável
        if (err && typeof err === 'object') {
          const pbErr = err as {
            response?: { error?: string; message?: string }
            message?: string
            status?: number
          }
          const message = pbErr.response?.error || pbErr.response?.message || pbErr.message
          if (pbErr.status === 404) {
            throw new Error('Proposta não encontrada ou link inválido.')
          }
          if (message) {
            throw new Error(message)
          }
        }
        throw new Error('Erro ao carregar proposta: proposta não encontrada ou link expirado.')
      }
    }
  },

  // Notificação pública de conclusão de visualização (chegada à última tela)
  async notifyProposalCompleteView(
    token: string,
    formato: 'story' | 'classica' | 'enxuta' = 'story',
  ): Promise<{ success: boolean; throttled?: boolean; ignored?: boolean }> {
    const rawToken = token.trim()
    const cleanToken = encodeURIComponent(rawToken)

    const isAuth = Boolean(pb.authStore.isValid && pb.authStore.token)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }

    if (isAuth && pb.authStore.token) {
      headers['Authorization'] = `Bearer ${pb.authStore.token}`
      headers['x-crm-internal'] = 'true'
    }

    try {
      return await pb.send<{
        success: boolean
        throttled?: boolean
        ignored?: boolean
      }>(`/backend/v1/propostas/public/${cleanToken}/concluir-visualizacao`, {
        method: 'POST',
        headers,
        body: { formato },
      })
    } catch (err) {
      console.warn('Aviso: Não foi possível registrar conclusão de visualização:', err)
      return { success: false }
    }
  },

  // Aceite público por token (não exige auth)
  async acceptPublicProposta(
    token: string,
    nome?: string,
  ): Promise<{ success: boolean; message: string; status: string; data_aceite: string }> {
    const rawToken = token.trim()
    const cleanToken = encodeURIComponent(rawToken)
    const clientName = (nome || '').trim()

    try {
      return await pb.send<{
        success: boolean
        message: string
        status: string
        data_aceite: string
      }>(`/backend/v1/propostas/public/${cleanToken}/aceitar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: { nome: clientName },
      })
    } catch (err: unknown) {
      console.warn('Endpoint customizado de aceite falhou, tentando fallback direto:', err)

      try {
        const found = await pb
          .collection('propostas')
          .getFirstListItem<Proposta>(`token_publico = "${rawToken}"`)

        const now = new Date()
        const nowIso = now.toISOString()
        const nowFormatted = nowIso.replace('T', ' ').substring(0, 19) + 'Z'

        const updated = await pb.collection('propostas').update<Proposta>(found.id, {
          status: 'Aceita',
          data_aceite: nowFormatted,
          aceito_por_nome: clientName || undefined,
        })

        // Tentar atualizar lead se permissões permitirem
        if (found.lead) {
          try {
            await pb.collection('leads').update(found.lead, {
              status: 'Fechado Ganho',
              pr_assinada_ganho: true,
              pr_post_encerramento: nowIso.substring(0, 10),
            })
          } catch {
            /* intentionally ignored */
          }
        }

        return {
          success: true,
          message: 'Proposta aceita com sucesso!',
          status: updated.status,
          data_aceite: updated.data_aceite || nowFormatted,
        }
      } catch (fallbackErr: unknown) {
        if (err && typeof err === 'object') {
          const pbErr = err as {
            response?: { error?: string; message?: string }
            message?: string
            status?: number
          }
          const message = pbErr.response?.error || pbErr.response?.message || pbErr.message
          if (pbErr.status === 404) {
            throw new Error('Proposta não encontrada.')
          }
          if (message) {
            throw new Error(message)
          }
        }
        throw new Error('Erro ao aceitar proposta: verifique se o link ainda é válido.')
      }
    }
  },
}
