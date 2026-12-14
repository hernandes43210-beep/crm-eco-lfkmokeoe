/**
 * Dados da proposta clássica REVISADA (navy #0B1E4A + amarelo #FFC629).
 * Substitui a antiga montarDadosV2: lê os MESMOS inputs (proposta pública + kit).
 * Fonte dos números: calcularProposta (economia líquida, Lei 14.300).
 */
import type { PublicProposta } from '@/types/crm'
import {
  parsePaineisLinhas,
  parseInversoresLinhas,
  parseBateriasJson,
  type PainelJsonValor,
  type InversorJsonValor,
} from '@/services/kitGerador'
import { rotuloBateria } from './propostaBaterias'
import { formatarEnderecoCompleto, type DadosLocalizacaoBase } from '@/utils/formatadorLocalizacao'
import { formatarPotenciaW, formatarPotenciaKw } from './quickKitUtils'
import { parseCondicoesPagamento } from './paymentConditionsParser'
import {
  calcularProposta,
  calcularDataValidade,
  formatNumeroBR,
  formatBRL,
  paybackCurto,
  anosEMeses,
  capitalizarNome,
  percentualFioB,
  FAQ_PROPOSTA,
  etapasImplantacao,
  DEPOIMENTO_PROPOSTA,
  GARANTIA_INVERSOR_ANOS,
  GARANTIA_INSTALACAO_ANOS,
  RENDIMENTO_POUPANCA_AO_ANO,
  RENDIMENTO_CDB_LIQUIDO_AO_ANO,
  DIAS_VALIDADE_PADRAO,
  PRAZO_INSTALACAO_DIAS,
  TAXA_DISPONIBILIDADE_KWH,
  type ResultadoCalculoProposta,
  type TipoLigacao,
  type LimiteInversorInfo,
} from './proposalCalculos'

/** Área necessária para instalação do arranjo de painéis (m²).
 *  Área por painel: usa `area_m2` da linha gravada pelo montador quando existe;
 *  caso contrário, deriva da potência do painel. Padrão documentado: um painel
 *  fotovoltaico de alta potência (referência 620 W) ocupa ~2,6 m² — ajuste a
 *  constante abaixo se o padrão de fornecimento mudar. */
export const AREA_PAINEL_PADRAO_M2 = 2.6
/** Potência de referência usada para escalar a área padrão por painel (W). */
const POTENCIA_REFERENCIA_W = 620
/** Fallback grosso por kWp (m²) quando não há painel nem potência de painel. */
const M2_POR_KWP = 5

/** Área (m²) de UM painel: dimensão da linha do montador → potência da linha → padrão. */
export function areaPainelM2DeLinha(
  linha?: { area_m2?: unknown; potencia_w?: unknown } | null,
): number {
  const a = Number(linha?.area_m2)
  if (Number.isFinite(a) && a > 0) return a
  const w = Number(linha?.potencia_w)
  if (Number.isFinite(w) && w > 0) return (w / POTENCIA_REFERENCIA_W) * AREA_PAINEL_PADRAO_M2
  return AREA_PAINEL_PADRAO_M2
}

/** Rótulo pt-BR da área necessária (ex.: "≈ 62,4 m²"); '' quando não calculável. */
export function rotuloAreaInstalacao(areaM2: number): string {
  if (!Number.isFinite(areaM2) || areaM2 <= 0) return ''
  return `≈ ${formatNumeroBR(Math.round(areaM2 * 10) / 10, 1)} m²`
}

export interface FotoProposta {
  url: string
  legenda?: string
}

/** Rótulos amigáveis da string box (mesmos textos usados pelo parser do Story). */
const ROTULOS_STRING_BOX: Record<string, string> = {
  '1_entrada': 'String Box 1 entrada (1E/1S)',
  '2_entradas': 'String Box 2 entradas (2E/2S)',
  '3_entradas': 'String Box 3 entradas (3E/3S)',
}

/** Rótulo amigável da string box (ex.: "String Box 2 entradas (2E/2S)"); '' quando vazio. */
export function rotuloStringBox(valor: unknown): string {
  const v = String(valor ?? '').trim()
  if (!v) return ''
  return ROTULOS_STRING_BOX[v] || `String Box ${v.replace(/_/g, ' ')}`
}

export interface EmpresaProposta {
  nome: string
  slogan: string
  cnpj: string
  endereco: string
  whatsapp: string
  email: string
  instagram: string
  engenheiro: string
  crea: string
}

export const EMPRESA_PADRAO: EmpresaProposta = {
  nome: 'ECO SOLAR ENERGY',
  slogan: 'Do sol até a sua conta de luz',
  cnpj: '',
  endereco: '',
  whatsapp: '',
  email: '',
  instagram: '',
  engenheiro: '',
  crea: '',
}

export interface KitItensProposta {
  nome: string
  qtd: string
  obs: string
}

export interface DadosV2 {
  empresa: EmpresaProposta
  numero: string
  dataEmissao: Date
  dataValidade: Date
  validadeDias: number
  clienteNome: string
  clientePrimeiroNome: string
  /** Segundo depoimento (placeholder até o CRM ter depoimentos reais). */
  depoimentoExtra: { nome: string; txt: string } | null
  precoAVistaRS: string
  cartaoTxt: string
  prazoInstalacaoDias: number
  cidade: string
  uf: string
  cidadeUf: string
  consumoKwh: number
  tipoTelhado: string
  tipoLigacao: TipoLigacao
  concessLabel: string
  concessionaria: string
  consultorNome: string
  potenciaKwp: number
  geracaoMensalKwh: number
  areaM2: number
  /** Rótulo pronto (pt-BR) da área necessária, ex.: "≈ 62,4 m²" — '' se não calculável. */
  areaInstalacaoTxt: string
  /** Endereço completo do cliente em uma linha (rua/número, bairro, cidade/UF, CEP) — '' quando o lead não tem endereço. */
  enderecoClienteTxt: string
  painelModelo: string
  painelQtd: number
  painelGarantiaProduto: string
  painelGarantiaDesempenho: string
  inversorModelo: string
  inversorKw: number
  inversorQtd: number
  kitItens: KitItensProposta[]
  /** Tabela completa do kit (página 3): colunas Qtd./Item/Para que serve/Incluso. */
  itensKit: { qtd: string; item: string; paraQue: string; incluso: string }[]
  coberturaPct: number
  fotoCapa: FotoProposta | null
  calc: ResultadoCalculoProposta
  fioBPct: number
  simultaneidadePct: number
  tarifaFioB: number
  aceiteUrl: string
  financiamentoTxt: string
  faq: typeof FAQ_PROPOSTA
  etapas: ReturnType<typeof etapasImplantacao>
  depoimento: typeof DEPOIMENTO_PROPOSTA
  garantiaInversorAnos: number | null
  garantiaInstalacaoAnos: number | null
  rendPoupancaPct: number
  rendCdbPct: number
  /** Etapas da implantação (página 5) — quem/título/texto. */
  garantias: string[]
  incluso: string[]
  naoIncluso: string[]
  formasPagamento: { titulo: string; descricao: string }[]
  alertaInversor: LimiteInversorInfo | null
  txt: {
    contaHojeRS: string
    contaNovaRS: string
    economiaMensalRS: string
    economiaAnualRS: string
    retornoPctAA: string
    paybackCurto: string
    paybackExtenso: string
    anosEMeses: (m: number) => string
    economia25RS: string
    potenciaTxt: string
    geracaoTxt: string
    precoFinalRS: string
    precoCheioRS: string
    descontoRS: string
    descontoPct: string
    tarifaRS: string
    taxaMinimaRS: string
    fioBRS: string
    coberturaPctTxt: string
    coberturaTxt: string
    formulaTxt: string
    descontoBadge: string
    parcelasTxt: string
    rendPoupanca: string
    rendCdb: string
    rendimentoSolar: string
    comoCalculamos: string[]
    continuaNaConta: string[]
  }
}

export type PropostaInput = PublicProposta

/** O expand do kit, em runtime, traz também os campos JSON do kit gerado. */
type KitCamposJson = { painel?: PainelJsonValor; inversor?: InversorJsonValor }

function parseTipoLigacao(p: PropostaInput): TipoLigacao {
  const t = ((p as unknown as Record<string, unknown>).tipo_ligacao as string) || ''
  const tl = t.toLowerCase()
  if (tl.includes('tri')) return 'tri'
  if (tl.includes('bi')) return 'bi'
  // dica pelo texto do kit (ex.: "Monofásico")
  const kitTxt = String(p.kit_descricao || '')
  if (kitTxt.toLowerCase().includes('trif')) return 'tri'
  if (kitTxt.toLowerCase().includes('bif')) return 'bi'
  return 'mono'
}

export function proposalDataDePublica(
  p: PropostaInput,
  empresa: Partial<EmpresaProposta> = {},
  aceiteUrl = '',
): DadosV2 {
  const emp: EmpresaProposta = { ...EMPRESA_PADRAO, ...empresa }
  const kit = p.kit
  const kitJson = (kit ?? {}) as unknown as KitCamposJson
  const paineisLinhas = parsePaineisLinhas(kitJson.painel ?? null)
  const painel =
    paineisLinhas[0] ??
    (kit?.marca_painel || p.kit_marca_painel
      ? {
          marca: kit?.marca_painel || p.kit_marca_painel || '',
          modelo: '',
          potencia_w: Number(kit?.potencia_painel_w || p.kit_potencia_painel_w || 0),
          area_m2: 0,
          qtd: 0,
        }
      : null)
  const inversoresLinhas = parseInversoresLinhas(kitJson.inversor ?? null)
  // Quantidade real de inversores = soma das linhas gravadas pelo montador (campo JSON `inversor`).
  // O escalar legado kit.qtd_inversores / kit_qtd_inversores só entra quando NÃO há linhas.
  const qtdInversoresLinhas = inversoresLinhas.reduce((acc, inv) => acc + (Number(inv.qtd) || 0), 0)
  const qtdInversores =
    qtdInversoresLinhas > 0
      ? qtdInversoresLinhas
      : Math.max(1, Number(kit?.qtd_inversores || p.kit_qtd_inversores || 1))
  const tipoLigacao = parseTipoLigacao(p)
  const dataEmissao = p.created ? new Date(p.created) : new Date()
  const dataValidade = p.data_validade
    ? new Date(p.data_validade)
    : calcularDataValidade(dataEmissao)

  const potenciaKwp = Number(p.kit_potencia_kw || kit?.potencia_kw || 0)
  const precoFinal = Number(p.preco_venda || 0)
  const precoCheio = Number(p.valor_bruto || p.preco_venda || 0)

  const calc = calcularProposta({
    consumoKwh: Number(p.lead?.consumo_mensal_kwh || 0),
    potenciaKwp,
    precoFinal,
    precoCheio,
    tarifaKwh: undefined,
    tipoLigacao,
    dataEmissao,
    kwInversor: Number(kit?.potencia_inversor_kw || p.kit_potencia_inversor_kw || 0) || undefined,
    qtdInversores,
  })

  // FOTOS: somente a CAPA — nenhuma foto de obras destacada (decisão do usuário).
  let fotoCapa: FotoProposta | null = null
  const kitImg = kit?.imagem_ia_url || kit?.imagem_ia
  if (kitImg) {
    fotoCapa = { url: kitImg, legenda: 'Imagem ilustrativa do sistema proposto' }
  }

  const financiamentoTxt = 'ou financiamento com carência — consulte condições'

  // Endereço completo do cliente (formatador único do CRM): monta a linha só com
  // os campos existentes; sem endereço nenhum, a linha simplesmente não aparece.
  const enderecoClienteTxt = (() => {
    const linha = formatarEnderecoCompleto((p.lead ?? null) as unknown as DadosLocalizacaoBase)
    return linha === 'Localização não informada' ? '' : linha
  })()

  const fioBPctAtual = percentualFioB(dataEmissao)
  const fioBPctInt = Math.round(fioBPctAtual * 100)
  const anoEmissao = dataEmissao.getFullYear()
  const fioBTexto =
    anoEmissao >= 2028
      ? 'sobe para 90% em 2028'
      : anoEmissao === 2027
        ? 'sobe para 75% em 2027'
        : `hoje ${fioBPctInt}% (sobe para 75% em 2027 e 90% em 2028)`
  const painelQtdCalc =
    painel?.qtd && Number(painel.qtd) > 0
      ? Number(painel.qtd)
      : painel?.potencia_w
        ? Math.max(1, Math.round((potenciaKwp * 1000) / Number(painel.potencia_w)))
        : 0
  // Potência do painel entra no rótulo do item (ex.: "550W") quando o kit informa.
  // Fallbacks: potência da linha → potência de painel do kit → potência total ÷ qtd de painéis.
  const potPainelDireta = Number(painel?.potencia_w) > 0 ? Number(painel?.potencia_w) : 0
  const potPainelKit =
    Number(
      kit?.potencia_painel_w ?? (p as unknown as Record<string, unknown>).kit_potencia_painel_w,
    ) || 0
  const potPainelDerivada =
    painelQtdCalc > 0 && potenciaKwp > 0 ? Math.round((potenciaKwp * 1000) / painelQtdCalc) : 0
  const potPainelW = potPainelDireta || potPainelKit || potPainelDerivada
  const potPainelTxt = potPainelW > 0 ? ` ${formatarPotenciaW(potPainelW)}` : ''
  const painelNome =
    painel && (painel.marca || painel.modelo)
      ? `${painel.marca} ${painel.modelo || ''}`.trim() + potPainelTxt
      : potPainelW > 0
        ? `Painel fotovoltaico monocristalino ${formatarPotenciaW(potPainelW)}`
        : 'Painel fotovoltaico monocristalino'
  // Potência do inversor entra no rótulo do item (ex.: "5 kW") quando o kit informa.
  const potInversorTxtDe = (kw: unknown): string => {
    const n = Number(kw)
    return Number.isFinite(n) && n > 0 ? ` ${formatarPotenciaKw(n)}` : ''
  }
  const inversorNome = (() => {
    const inv = inversoresLinhas[0]
    if (inv) {
      const nm = `${inv.marca} ${inv.modelo || ''}`.trim()
      const comPot = nm + potInversorTxtDe(inv.potencia_kw)
      return comPot.trim() || 'Inversor string'
    }
    const marcaFallback = (kit?.marca_inversor || p.kit_marca_inversor || '').trim()
    const potKitKw = Number(
      kit?.potencia_inversor_kw ??
        (p as unknown as Record<string, unknown>).kit_potencia_inversor_kw,
    )
    if (marcaFallback) {
      const comPot = marcaFallback + potInversorTxtDe(potKitKw)
      return comPot.trim() || 'Inversor string'
    }
    if (Number.isFinite(potKitKw) && potKitKw > 0)
      return `Inversor string ${formatarPotenciaKw(potKitKw)}`
    return 'Inversor string'
  })()
  const tipoEstruturaTxt = p.kit_tipo_estrutura || kit?.tipo_estrutura || 'telhado'
  const stringBoxTxt = String(kit?.string_box || p.kit_string_box || '').trim()
  const bateriasKit = parseBateriasJson(p.kit_baterias)
  const itensKit: { qtd: string; item: string; paraQue: string; incluso: string }[] = []
  itensKit.push({
    qtd: painelQtdCalc > 0 ? String(painelQtdCalc) : '—',
    item: painelNome,
    paraQue: 'Geração de energia limpa a partir do sol',
    incluso: '✓ Incluso',
  })
  if (
    inversoresLinhas.length > 1 ||
    (inversoresLinhas.length === 1 && (Number(inversoresLinhas[0]?.qtd) || 0) > 1)
  ) {
    // Uma linha por modelo; a qtd de cada linha mostra "4×" quando o montador gravou 4.
    inversoresLinhas.forEach((inv, i) => {
      const nome =
        `${inv.marca} ${inv.modelo || ''}`.trim() + potInversorTxtDe(inv.potencia_kw) ||
        'Inversor string'
      itensKit.push({
        qtd: String(Number(inv.qtd) > 0 ? Number(inv.qtd) : 1),
        item: nome,
        paraQue:
          i === 0
            ? 'Converte a energia para uso na casa (monitoramento incluso)'
            : 'Conversão adicional de energia (2º inversor)',
        incluso: '✓ Incluso',
      })
    })
  } else {
    itensKit.push({
      qtd: String(qtdInversores),
      item: inversorNome,
      paraQue: 'Converte a energia para uso na casa (monitoramento incluso)',
      incluso: '✓ Incluso',
    })
  }
  itensKit.push({
    qtd: '1',
    item: `Estrutura de fixação (${tipoEstruturaTxt})`,
    paraQue: 'Fixação e montagem dos painéis',
    incluso: '✓ Incluso',
  })
  if (stringBoxTxt) {
    itensKit.push({
      qtd: '1',
      item: rotuloStringBox(stringBoxTxt),
      paraQue: 'Proteção e comando do sistema (disjuntores e DPS)',
      incluso: '✓ Incluso',
    })
  }
  itensKit.push({
    qtd: '1',
    item: 'Cabos solares com conectores MC4',
    paraQue: 'Ligação dos painéis ao inversor e à casa',
    incluso: '✓ Incluso',
  })
  itensKit.push({
    qtd: '1',
    item: 'Monitoramento no celular',
    paraQue: 'Acompanhe a geração de energia em tempo real pelo aplicativo',
    incluso: '✓ Incluso',
  })
  itensKit.push({
    qtd: '1',
    item: 'Projeto elétrico + ART/CREA',
    paraQue: 'Projeto assinado por engenheiro eletricista, com ART registrada no CREA',
    incluso: '✓ Incluso',
  })
  itensKit.push({
    qtd: '1',
    item: 'Homologação na concessionária',
    paraQue: 'Aprovação e liberação do sistema na rede da distribuidora',
    incluso: '✓ Incluso',
  })
  for (const b of bateriasKit) {
    itensKit.push({
      qtd: String(b.qtd || 1),
      item: rotuloBateria(b),
      paraQue: 'Armazenamento de energia (ampliação opcional)',
      incluso: '✓ Incluso',
    })
  }
  const matchParcelas = String(
    (p as unknown as Record<string, unknown>).condicoes_pagamento || '',
  ).match(/(\d{1,3}\s*x)/i)
  const parcelasTxt = matchParcelas
    ? `Em até ${matchParcelas[1].replace(/\s+/g, '')} no cartão ou ${financiamentoTxt}`
    : financiamentoTxt
  const formasPagamento = ((p as unknown as Record<string, unknown>).condicoes_pagamento as string)
    ? parseCondicoesPagamento(
        (p as unknown as Record<string, unknown>).condicoes_pagamento as string,
        precoFinal,
      ).itens.map((i) => ({ titulo: i.titulo, descricao: i.descricao }))
    : [
        { titulo: 'À vista', descricao: 'PIX ou TED — melhor condição e retorno imediato.' },
        { titulo: 'Financiamento', descricao: 'Com carência — consulte as condições.' },
      ]

  // Área necessária para instalação: soma das linhas de painel do montador
  // (qtd × área por painel, todas as linhas — não só a primeira); fallback pela
  // potência de painel do kit; último caso: ~5 m² por kWp.
  const qtdTotalPaineis = (() => {
    const dasLinhas = paineisLinhas.reduce(
      (acc, l) => acc + (Number(l.qtd) > 0 ? Number(l.qtd) : 1),
      0,
    )
    return dasLinhas > 0 ? dasLinhas : painelQtdCalc
  })()
  const areaInstalacaoM2 = (() => {
    if (paineisLinhas.length > 0) {
      return paineisLinhas.reduce(
        (acc, l) => acc + areaPainelM2DeLinha(l) * (Number(l.qtd) > 0 ? Number(l.qtd) : 1),
        0,
      )
    }
    const areaTotalKitEscalar = Number((kit as unknown as Record<string, unknown>)?.area_m2)
    if (qtdTotalPaineis > 0 && potPainelW > 0) {
      return qtdTotalPaineis * areaPainelM2DeLinha({ potencia_w: potPainelW })
    }
    if (Number.isFinite(areaTotalKitEscalar) && areaTotalKitEscalar > 0 && qtdTotalPaineis <= 0) {
      return areaTotalKitEscalar
    }
    return potenciaKwp * M2_POR_KWP
  })()

  return {
    empresa: emp,
    numero: p.token_publico || p.id || '',
    dataEmissao,
    dataValidade,
    validadeDias: Number(p.validade_dias || DIAS_VALIDADE_PADRAO),
    clienteNome: capitalizarNome(p.lead?.nome || 'Cliente'),
    clientePrimeiroNome: capitalizarNome(p.lead?.nome || 'Cliente').split(' ')[0] || 'Cliente',
    cidade: p.lead?.cidade || '',
    uf: p.lead?.estado || '',
    cidadeUf: [p.lead?.cidade, p.lead?.estado].filter(Boolean).join(' - '),
    consumoKwh: Number(p.lead?.consumo_mensal_kwh || 0),
    tipoTelhado: p.kit_tipo_estrutura || kit?.tipo_estrutura || 'telhado',
    tipoLigacao,
    concessLabel: p.lead?.cidade ? `a ${p.lead.cidade}` : 'à sua região',
    concessionaria: 'concessionária local',
    consultorNome: p.vendedor?.name || '',
    potenciaKwp,
    geracaoMensalKwh: calc.geracaoMensalKwh,
    areaM2: areaInstalacaoM2,
    areaInstalacaoTxt: rotuloAreaInstalacao(areaInstalacaoM2),
    enderecoClienteTxt,
    painelModelo: painelNome,
    painelQtd: painelQtdCalc,
    painelGarantiaProduto: '12 anos',
    painelGarantiaDesempenho: '30 anos',
    inversorModelo: inversorNome,
    inversorKw: Number(kit?.potencia_inversor_kw || p.kit_potencia_inversor_kw || 0),
    inversorQtd: qtdInversores,
    kitItens: bateriasKit.map((b) => ({
      nome: rotuloBateria(b),
      qtd: String(b.qtd || 1),
      obs: 'Armazenamento de energia (ampliação opcional)',
    })),
    itensKit,
    coberturaPct: calc.coberturaPct,
    fotoCapa,
    calc,
    fioBPct: fioBPctAtual,
    simultaneidadePct: 30,
    tarifaFioB: calc.tarifaFioB,
    aceiteUrl,
    financiamentoTxt,
    cartaoTxt: '',
    prazoInstalacaoDias: PRAZO_INSTALACAO_DIAS,
    depoimentoExtra: {
      nome: 'Marcos R. – Porto Velho/RO',
      txt: 'Do orçamento à ligação, tudo aconteceu no prazo combinado. Equipe organizada e o monitoramento no celular funcionando perfeitamente.',
    },
    precoAVistaRS: formatBRL(precoFinal),
    faq: FAQ_PROPOSTA,
    etapas: etapasImplantacao('concessionária local'),
    depoimento: DEPOIMENTO_PROPOSTA,
    garantiaInversorAnos: GARANTIA_INVERSOR_ANOS,
    garantiaInstalacaoAnos: GARANTIA_INSTALACAO_ANOS,
    rendPoupancaPct: Math.round(RENDIMENTO_POUPANCA_AO_ANO * 100),
    rendCdbPct: Math.round(RENDIMENTO_CDB_LIQUIDO_AO_ANO * 100),
    garantias: [
      `Painéis ${painelNome}: garantia de produto de 12 anos e desempenho linear de 30 anos.`,
      `Inversor ${inversorNome}: ${GARANTIA_INVERSOR_ANOS} anos de garantia.`,
      `Instalação: ${GARANTIA_INSTALACAO_ANOS} anos de garantia e suporte técnico pós-venda.`,
      'Projeto assinado por engenheiro eletricista, com ART registrada no CREA.',
    ],
    incluso: [
      'Todos os equipamentos e a estrutura de fixação',
      'Projeto, ART e homologação na concessionária',
      'Mão de obra de instalação e frete do material',
      'Configuração do monitoramento no seu celular',
    ],
    naoIncluso: [] as string[],
    formasPagamento,
    alertaInversor: calc.alertaInversor,
    txt: {
      contaHojeRS: formatBRL(calc.contaHoje),
      contaNovaRS: formatBRL(calc.contaNova),
      economiaMensalRS: formatBRL(calc.economiaMensal),
      economiaAnualRS: formatBRL(calc.economiaAnual),
      retornoPctAA: `${formatNumeroBR(calc.rendimentoSolarPct, 1)}% a.a.`,
      paybackCurto: paybackCurto(calc.paybackMeses),
      paybackExtenso: paybackExtensoTxt(calc.paybackMeses),
      anosEMeses,
      economia25RS: formatBRL(calc.economia25Anos),
      potenciaTxt: `${formatNumeroBR(potenciaKwp, 2)} kWp`,
      geracaoTxt: `${formatNumeroBR(calc.geracaoMensalKwh)} kWh/mês`,
      precoFinalRS: formatBRL(precoFinal),
      precoCheioRS: formatBRL(precoCheio),
      descontoRS: formatBRL(calc.descontoRs),
      descontoPct: `${formatNumeroBR(calc.descontoPct, 0)}%`,
      descontoBadge: calc.descontoRs > 0 ? `-${formatNumeroBR(calc.descontoPct, 0)}% OFF` : '',
      parcelasTxt,
      tarifaRS: formatBRL(calc.tarifaKwh),
      taxaMinimaRS: formatBRL(calc.taxaMinimaMensal),
      fioBRS: formatBRL(calc.custoFioBMensal),
      coberturaPctTxt: `${calc.coberturaPct}%`,
      coberturaTxt: `${calc.coberturaPct}%`,
      formulaTxt: `${formatNumeroBR(potenciaKwp, 2)} kWp × ~4,6 h de sol/dia × 30 dias × 80% = ~${formatNumeroBR(calc.geracaoMensalKwh)} kWh/mês`,
      rendPoupanca: `${Math.round(RENDIMENTO_POUPANCA_AO_ANO * 100)}%`,
      rendCdb: `${Math.round(RENDIMENTO_CDB_LIQUIDO_AO_ANO * 100)}%`,
      rendimentoSolar: `${formatNumeroBR(calc.rendimentoSolarPct, 1)}%`,
      comoCalculamos: [
        `Geração de ~${formatNumeroBR(calc.geracaoMensalKwh)} kWh/mês, com 20% de perdas já descontadas.`,
        `Tarifa média de ${formatBRL(calc.tarifaKwh)}/kWh — ${formatBRL(calc.taxaMinimaMensal)} de taxa mínima já considerada.`,
        `Fio B da Lei 14.300 descontado: ${formatBRL(calc.custoFioBMensal)}/mês — e ele sobe todo ano.`,
        'Em 25 anos já descontamos o desgaste natural dos painéis (~0,4% ao ano).',
      ],
      continuaNaConta: [
        'A taxa mínima da concessionária (custo de disponibilidade) — todo cliente conectado à rede paga.',
        `O Fio B (Lei 14.300): parte do uso da rede sobre a energia que vai e volta como crédito — ${fioBTexto}.`,
        'O consumo que passar do que o sistema gera.',
        'Por isso falamos em economia ESTIMADA: a conta não zera, mas cai muito.',
      ],
    },
  }
}

function paybackExtensoTxt(meses: number): string {
  const t = anosEMeses(meses)
  return t === '—' ? '' : `cerca de ${t}`
}

/** Compat: nome antigo mantido exportado. */
export const montarDadosV2 = proposalDataDePublica

export { TAXA_DISPONIBILIDADE_KWH }
export type { TipoLigacao }
