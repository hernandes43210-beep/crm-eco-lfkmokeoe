// Itens padrão do cartão 4 — nomes no formato do texto de WhatsApp/comunicacao Ecosolar.
import type { TipoInstalacao } from './logica'

export interface ItemLinha {
  nome: string
  qtd: number
  incluido: boolean
  padrao: boolean
}

export const ROTULO_INSTALACAO: Record<TipoInstalacao, string> = {
  Fibrocimento: 'telhado de fibrocimento',
  Cerâmico: 'telhado cerâmico',
  Metálico: 'telha metálica trapezoidal',
  Laje: 'laje de concreto',
  Solo: 'estrutura de solo',
  'Solo monoposte': 'solo monoposte',
  Carport: 'carport (estacionamento)',
}

// 4 DPS por orçamento (regra comercial da Ecosolar)
export const NOME_DPS = 'DPS CC 1000V 40 kA Clamper — proteção contra surtos'
// Com microinversor não há strings CC: a proteção fica no lado CA (quadro)
export const NOME_DPS_CA = 'DPS CA 275V 45 kA Clamper — proteção contra surtos no quadro'

// Texto da estrutura de acordo com o tipo de instalação (solo não sai mais como "telhado")
const ESTRUTURA_DETALHE: Record<TipoInstalacao, string> = {
  Fibrocimento: 'Estrutura para telhado de fibrocimento — perfis de alumínio + haste inox',
  Cerâmico: 'Estrutura para telhado cerâmico — perfis de alumínio + gancho inox',
  Metálico: 'Estrutura para telha metálica — perfis de alumínio + suporte pé em L / mini trilho',
  Laje: 'Estrutura para laje — triângulos de alumínio com inclinação',
  Solo: 'Estrutura de solo — mesa em aço zinco-magnésio, isopleta 45 m/s',
  'Solo monoposte': 'Estrutura de solo monoposte — poste e mesa em aço galvanizado',
  Carport: 'Estrutura carport (estacionamento) — pórtico metálico',
}

export function nomeItemEstrutura(tipo: TipoInstalacao): string {
  return ESTRUTURA_DETALHE[tipo] || `Estrutura para ${ROTULO_INSTALACAO[tipo] || tipo}`
}

export const ehItemEstrutura = (nome: string) => /^estrutura/i.test(nome.trim())
export const ehItemStringBox = (nome: string) => /^string box/i.test(nome.trim())
export const ehItemDps = (nome: string) => /^dps/i.test(nome.trim())

export const itensPadrao = (
  qtdInversores: number = 1,
  tipo: TipoInstalacao = 'Fibrocimento',
): ItemLinha[] => [
  {
    nome: 'String box (proteção CC/CA) — DPS contra surtos e sobrecorrente',
    qtd: qtdInversores,
    incluido: true,
    padrao: true,
  },
  {
    nome: NOME_DPS,
    qtd: 4,
    incluido: true,
    padrao: true,
  },
  {
    nome: nomeItemEstrutura(tipo),
    qtd: 1,
    incluido: true,
    padrao: true,
  },
  {
    nome: 'Cabos solares e conectores MC4 — dupla isolação, proteção UV, IP68',
    qtd: 1,
    incluido: true,
    padrao: true,
  },
  { nome: 'Monitoramento Wi-Fi 24 h — app iOS e Android', qtd: 1, incluido: true, padrao: true },
  {
    nome: 'Projeto, ART e homologação — engenheiro eletricista responsável',
    qtd: 1,
    incluido: true,
    padrao: true,
  },
  {
    nome: 'Instalação NR10/NR35 — mão de obra da equipe Ecosolar',
    qtd: 1,
    incluido: true,
    padrao: true,
  },
]
