import React, { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Save,
  Clock,
  Sparkles,
  Zap,
  Building,
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  AlertCircle,
  Loader2,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react'
import { LeadsService } from '@/services/leads'
import { useAuth } from '@/context/AuthContext'
import type { Lead, LeadOrigem, LeadStatus } from '@/types/crm'
import pb from '@/lib/pocketbase/client'
import { extractFieldErrors, getErrorMessage } from '@/lib/pocketbase/errors'
import { formatDateBR } from '@/lib/solarUtils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from '@/hooks/use-toast'
import { ESTADOS_BRASILEIROS, obterEnderecoPorEstado } from '@/hooks/useEnderecoAutocomplete'
import { resolverLocalizacao } from '@/utils/formatadorLocalizacao'

const ORIGENS: LeadOrigem[] = ['Indicação', 'Site', 'Redes Sociais', 'Evento', 'Parceria', 'Outros']

const STATUSES: LeadStatus[] = [
  'Novo',
  'Contato Feito',
  'Proposta Enviada',
  'Negociação',
  'Fechado Ganho',
  'Fechado Perdido',
]

export default function LeadForm() {
  const { id } = useParams<{ id: string }>()
  const isEditing = Boolean(id)
  const navigate = useNavigate()
  const { user } = useAuth()

  const [loading, setLoading] = useState(isEditing)
  const [submitting, setSubmitting] = useState(false)
  const [errorBanner, setErrorBanner] = useState('')

  // Form Fields
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [telefone, setTelefone] = useState('')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [nacionalidade, setNacionalidade] = useState('Brasileiro(a)')
  const [estadoCivil, setEstadoCivil] = useState('')
  const [profissao, setProfissao] = useState('')
  const [cep, setCep] = useState('')
  const [origem, setOrigem] = useState<LeadOrigem>('Site')
  const [consumoMensal, setConsumoMensal] = useState<number | string>(450)
  const [endereco, setEndereco] = useState('')
  const [bairro, setBairro] = useState('')
  const [cidade, setCidade] = useState('')
  const [estado, setEstado] = useState('RO')
  // Armazena os dados originais salvos do lead para autopreenchimento dinâmico ao selecionar UF
  const [leadOriginal, setLeadOriginal] = useState<Lead | null>(null)
  const [localizacaoLink, setLocalizacaoLink] = useState('')
  const [latitude, setLatitude] = useState<number | string>('')
  const [longitude, setLongitude] = useState<number | string>('')
  const [status, setStatus] = useState<LeadStatus>('Novo')
  const [motivoPerda, setMotivoPerda] = useState('')
  const [prPostEncerramento, setPrPostEncerramento] = useState('')
  const [proximoContato, setProximoContato] = useState('')
  const [proximoContatoData, setProximoContatoData] = useState('')
  const [proximoContatoObs, setProximoContatoObs] = useState('')
  const [slaDias, setSlaDias] = useState<number>(7)
  const [precoVenda, setPrecoVenda] = useState<number | string>(18000)
  const [modalidadeVenda, setModalidadeVenda] = useState<'avista' | 'fno'>('avista')

  // Load existing lead if editing
  useEffect(() => {
    if (isEditing && id) {
      LeadsService.getLeadById(id)
        .then((lead) => {
          setLeadOriginal(lead)
          setNome(lead.nome)
          setEmail(lead.email)
          setTelefone(lead.telefone || '')
          setCpfCnpj(lead.cpf_cnpj || '')
          setNacionalidade(lead.nacionalidade || 'Brasileiro(a)')
          setEstadoCivil(lead.estado_civil || '')
          setProfissao(lead.profissao || '')
          setCep(lead.cep || '')
          setOrigem(lead.origem || 'Site')
          setConsumoMensal(lead.consumo_mensal_kwh || '')
          setEndereco(lead.endereco || '')
          setBairro(lead.bairro || '')
          setCidade(lead.cidade || '')
          setEstado(lead.estado || 'RO')
          setLocalizacaoLink(lead.localizacao_link || lead.localizacao_maps_url || '')
          // 0,0 é tratado como "não informado"; se só houver link de Maps, extrai as coords dele
          const coordsZeradas =
            lead.latitude !== undefined &&
            lead.latitude !== null &&
            Number(lead.latitude) === 0 &&
            Number(lead.longitude) === 0
          const locResolvida = resolverLocalizacao(lead)
          setLatitude(
            !coordsZeradas && lead.latitude !== undefined && lead.latitude !== null
              ? lead.latitude
              : (locResolvida.latitude ?? ''),
          )
          setLongitude(
            !coordsZeradas && lead.longitude !== undefined && lead.longitude !== null
              ? lead.longitude
              : (locResolvida.longitude ?? ''),
          )
          setStatus(lead.status)
          setMotivoPerda(lead.motivo_perda || '')
          setPrPostEncerramento(
            lead.pr_post_encerramento ? lead.pr_post_encerramento.substring(0, 10) : '',
          )
          setProximoContato(lead.proximo_contato || '')
          setProximoContatoObs(lead.proximo_contato_obs || lead.proximo_contato || '')
          if (lead.proximo_contato_data) {
            try {
              const d = new Date(lead.proximo_contato_data)
              if (!isNaN(d.getTime())) {
                const pad = (n: number) => String(n).padStart(2, '0')
                setProximoContatoData(
                  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
                )
              }
            } catch {
              /* intentionally ignored */
            }
          }
          setSlaDias(lead.sla_dias || 7)
          setPrecoVenda(lead.preco_venda || '')
          setModalidadeVenda(lead.modalidade_venda === 'fno' ? 'fno' : 'avista')
        })
        .catch((err) => {
          console.error('Error loading lead:', err)
          toast({
            title: 'Erro ao carregar',
            description: 'Lead não encontrado ou sem permissão.',
            variant: 'destructive',
          })
          navigate('/leads')
        })
        .finally(() => setLoading(false))
    }
  }, [id, isEditing, navigate])

  // SLA Live preview calculation
  const computedDeadlineDate = React.useMemo(() => {
    const days = Number(slaDias) || 7
    const now = new Date()
    const target = new Date(now.getTime() + days * 86400000)
    return formatDateBR(target.toISOString())
  }, [slaDias])

  const applyRecommendedSla = (days: number) => {
    setSlaDias(days)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorBanner('')

    const cleanNome = nome.trim()
    const cleanEmail = email.trim().toLowerCase()

    if (!cleanNome) {
      setErrorBanner('Por favor, preencha o Nome Completo do lead.')
      return
    }

    if (!cleanEmail) {
      setErrorBanner('Por favor, preencha o E-mail do lead.')
      return
    }

    // Validação básica de formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(cleanEmail)) {
      setErrorBanner('Por favor, insira um endereço de e-mail válido (ex: cliente@email.com).')
      return
    }

    const numConsumo = Number(consumoMensal)
    if (isNaN(numConsumo) || numConsumo <= 0) {
      setErrorBanner('Por favor, informe um Consumo Mensal Médio válido em kWh maior que zero.')
      return
    }

    // Formatar estado: max 2 caracteres maiúsculos (ex: 'SP')
    const cleanEstado = estado.trim().toUpperCase().slice(0, 2)

    // Formatar pr_post_encerramento: campo tipo date do PocketBase aceita 'YYYY-MM-DD 00:00:00.000Z' ou 'YYYY-MM-DD'
    let formattedPrPost: string | undefined = undefined
    if (prPostEncerramento && prPostEncerramento.trim()) {
      const dateVal = prPostEncerramento.trim()
      // Se já está no formato YYYY-MM-DD
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
        formattedPrPost = `${dateVal} 00:00:00.000Z`
      } else {
        const d = new Date(dateVal)
        if (!isNaN(d.getTime())) {
          formattedPrPost = d.toISOString().substring(0, 10) + ' 00:00:00.000Z'
        }
      }
    }

    // Obter ID do proprietário
    let ownerId = user?.id || pb.authStore.record?.id || ''

    // Se estiver deslogado ou sem authStore, tentar recuperar token ou avisar
    if (!pb.authStore.isValid || !ownerId) {
      // Tentar refresh rápido de autenticação
      if (pb.authStore.token) {
        try {
          const authData = await pb.collection('users').authRefresh()
          ownerId = authData.record.id
        } catch (_) {
          // Token expirado
        }
      }
    }

    if (!isEditing && !ownerId) {
      setErrorBanner(
        'Sua sessão expirou ou não está identificada. Por favor, acesse a tela de login para se autenticar antes de cadastrar leads.',
      )
      return
    }

    try {
      setSubmitting(true)

      // Localização canônica: 0,0 = não informado; link real do Maps tem prioridade
      const locResolvidaSubmit = resolverLocalizacao({
        latitude: latitude !== '' && !isNaN(Number(latitude)) ? Number(latitude) : null,
        longitude: longitude !== '' && !isNaN(Number(longitude)) ? Number(longitude) : null,
        localizacao_link: localizacaoLink.trim() || null,
        localizacao_maps_url: null,
      })
      const latFinal = locResolvidaSubmit.latitude
      const lngFinal = locResolvidaSubmit.longitude

      const payload: Record<string, unknown> = {
        nome: cleanNome,
        email: cleanEmail,
        telefone: telefone.trim(),
        cpf_cnpj: cpfCnpj.trim(),
        nacionalidade: nacionalidade.trim(),
        estado_civil: estadoCivil.trim(),
        profissao: profissao.trim(),
        cep: cep.trim(),
        origem,
        consumo_mensal_kwh: numConsumo,
        endereco: endereco.trim(),
        bairro: bairro.trim(),
        cidade: cidade.trim(),
        estado: cleanEstado || 'RO',
        localizacao_link: localizacaoLink.trim(),
        latitude: latFinal,
        longitude: lngFinal,
        // URL canônica só quando há coordenadas reais (nunca 0,0); sem coords, o link digitado
        localizacao_maps_url:
          latFinal !== null && lngFinal !== null
            ? `https://www.google.com/maps?q=${latFinal},${lngFinal}`
            : localizacaoLink.trim(),
        status: status || 'Novo',
        sla_dias: Math.max(1, Number(slaDias) || 7),
        preco_venda: Math.max(0, Number(precoVenda) || 0),
        modalidade_venda: modalidadeVenda,
        proximo_contato: proximoContato.trim(),
      }

      if (proximoContatoData) {
        const parsedDate = new Date(proximoContatoData)
        if (!isNaN(parsedDate.getTime())) {
          payload.proximo_contato_data = parsedDate.toISOString()
        }
      } else {
        payload.proximo_contato_data = ''
      }

      if (proximoContatoObs.trim()) {
        payload.proximo_contato_obs = proximoContatoObs.trim()
      } else {
        payload.proximo_contato_obs = ''
      }

      // Se informou data ou obs, atualizar resumo em proximo_contato
      if (payload.proximo_contato_data && payload.proximo_contato_obs) {
        payload.proximo_contato = `${formatDateBR(payload.proximo_contato_data as string)} - ${payload.proximo_contato_obs}`
      } else if (payload.proximo_contato_data) {
        payload.proximo_contato = `Agendado para ${formatDateBR(payload.proximo_contato_data as string)}`
      } else if (payload.proximo_contato_obs) {
        payload.proximo_contato = payload.proximo_contato_obs
      }

      if (status === 'Fechado Perdido') {
        payload.motivo_perda = motivoPerda.trim()
      }

      if (formattedPrPost) {
        payload.pr_post_encerramento = formattedPrPost
      }

      let savedId = id

      if (isEditing && id) {
        await LeadsService.updateLead(id, payload as Partial<Lead>)
        toast({
          title: 'Lead atualizado com sucesso!',
          description: 'As alterações foram salvas com sucesso.',
        })
      } else {
        payload.proprietario = ownerId
        // Lead criado no CRM já entra no funil (filtro funil_ativo): status_qualificacao explícito.
        payload.status_qualificacao = 'qualificado'
        payload.historico = JSON.stringify([
          {
            data: new Date().toISOString(),
            tipo: 'criacao',
            descricao: `Lead cadastrado no sistema com status inicial '${status || 'Novo'}'.`,
          },
        ])
        const created = await LeadsService.createLead(payload as Partial<Lead>)
        savedId = created.id
        toast({
          title: 'Lead cadastrado com sucesso!',
          description: 'Nova oportunidade registrada no funil com SLA ativo.',
        })
      }

      navigate(`/leads/${savedId}`)
    } catch (err: unknown) {
      console.error('Error saving lead:', err)
      const fieldErrors = extractFieldErrors(err)
      let friendlyMsg = getErrorMessage(err)

      // Tratamento específico e claro para erro de unicidade de e-mail se a constraint ocorrer
      if (
        fieldErrors.email &&
        (fieldErrors.email.toLowerCase().includes('unique') ||
          fieldErrors.email.toLowerCase().includes('e-mail') ||
          fieldErrors.email.toLowerCase().includes('email'))
      ) {
        fieldErrors.email = 'Já existe um lead com este e-mail.'
      }

      // Montar mensagem detalhada caso haja erros de campos específicos
      let displayError = friendlyMsg
      const specificFieldList = Object.entries(fieldErrors)
        .map(([field, msg]) => {
          const fieldLabel =
            field === 'email'
              ? 'E-mail'
              : field === 'nome'
                ? 'Nome'
                : field === 'consumo_mensal_kwh'
                  ? 'Consumo mensal (kWh)'
                  : field === 'proprietario'
                    ? 'Proprietário'
                    : field
          return `• ${fieldLabel}: ${msg}`
        })
        .join('\n')

      if (fieldErrors.email && fieldErrors.email.includes('Já existe')) {
        friendlyMsg = 'Já existe um lead cadastrado com este e-mail.'
        displayError = 'Já existe um lead cadastrado com este e-mail.'
      } else if (specificFieldList && !friendlyMsg.includes('•')) {
        displayError = `${friendlyMsg}\n${specificFieldList}`
      }

      setErrorBanner(displayError)
      toast({
        title: 'Erro ao salvar lead',
        description:
          displayError.length > 120 ? displayError.substring(0, 117) + '...' : displayError,
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#0B7A5B] mx-auto mb-2" />
        <p className="text-sm">Carregando dados do lead...</p>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 select-none animate-fade-in-up pb-12">
      {/* Breadcrumb Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/leads')}
            className="text-slate-500 hover:text-slate-900 -ml-2 h-9 px-2 gap-1 text-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para Leads</span>
          </Button>
          <div className="h-4 w-px bg-slate-300"></div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {isEditing ? 'Editar Lead' : 'Novo Lead'}
          </h2>
        </div>
      </div>

      {errorBanner && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-rose-700 text-sm animate-fade-in-up">
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
          <div className="w-full">
            <p className="font-semibold">Erro ao salvar lead</p>
            <div className="text-xs text-rose-600 mt-1 whitespace-pre-line leading-relaxed">
              {errorBanner}
            </div>
            {errorBanner.includes('sessão') && (
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate('/login')}
                  className="bg-white border-rose-300 text-rose-700 hover:bg-rose-100 text-xs h-8"
                >
                  Ir para página de Login
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Dados do Lead */}
        <Card className="border-slate-200/80 shadow-xs bg-white">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <User className="w-4 h-4 text-[#0B7A5B]" />
              <span>Dados do Lead</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                  Nome Completo *
                </Label>
                <Input
                  id="nome"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Carlos Menezes"
                  className="h-10 text-sm border-slate-200 focus-visible:ring-[#0B7A5B]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                  E-mail do Lead *
                </Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="carlos@empresa.com.br"
                  className="h-10 text-sm border-slate-200 focus-visible:ring-[#0B7A5B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="telefone" className="text-xs font-semibold text-slate-700">
                  Telefone / WhatsApp
                </Label>
                <Input
                  id="telefone"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="(11) 98765-4321"
                  className="h-10 text-sm border-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="origem" className="text-xs font-semibold text-slate-700">
                  Origem do Contato
                </Label>
                <select
                  id="origem"
                  value={origem}
                  onChange={(e) => setOrigem(e.target.value as LeadOrigem)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B7A5B]"
                >
                  {ORIGENS.map((orig) => (
                    <option key={orig} value={orig}>
                      {orig}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Consumo e Endereço */}
        <Card className="border-slate-200/80 shadow-xs bg-white">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>Consumo Solar & Localização</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="consumo" className="text-xs font-semibold text-slate-700">
                  Consumo Mensal Médio (kWh) *
                </Label>
                <Input
                  id="consumo"
                  type="number"
                  min="0"
                  required
                  value={consumoMensal}
                  onChange={(e) => setConsumoMensal(e.target.value)}
                  placeholder="Ex: 500"
                  className="h-10 text-sm font-semibold border-slate-200 focus-visible:ring-[#0B7A5B]"
                />
                <p className="text-[11px] text-slate-400">
                  Base utilizada para dimensionar o kit solar sugerido.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="precoVenda" className="text-xs font-semibold text-slate-700">
                  Preço de Venda Proposto (R$)
                </Label>
                <Input
                  id="precoVenda"
                  type="number"
                  min="0"
                  step="0.01"
                  value={precoVenda}
                  onChange={(e) => setPrecoVenda(e.target.value)}
                  placeholder="Ex: 18500"
                  className="h-10 text-sm font-semibold border-slate-200 focus-visible:ring-[#0B7A5B]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Modalidade da Venda</Label>
              <div className="grid grid-cols-2 gap-2 max-w-md">
                <button
                  type="button"
                  onClick={() => setModalidadeVenda('avista')}
                  className={`h-10 rounded-md border text-sm font-semibold transition-colors ${
                    modalidadeVenda === 'avista'
                      ? 'bg-[#0B7A5B] text-white border-[#0B7A5B]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  À Vista
                </button>
                <button
                  type="button"
                  onClick={() => setModalidadeVenda('fno')}
                  className={`h-10 rounded-md border text-sm font-semibold transition-colors ${
                    modalidadeVenda === 'fno'
                      ? 'bg-[#0B7A5B] text-white border-[#0B7A5B]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  Financiada (FNO)
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Financiada usa o simulador FNO (BASA) na geração da proposta.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="endereco" className="text-xs font-semibold text-slate-700">
                  Endereço / Logradouro
                </Label>
                <Input
                  id="endereco"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  placeholder="Rua, Número"
                  className="h-10 text-sm border-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bairro" className="text-xs font-semibold text-slate-700">
                  Bairro
                </Label>
                <Input
                  id="bairro"
                  value={bairro}
                  onChange={(e) => setBairro(e.target.value)}
                  placeholder="Centro"
                  className="h-10 text-sm border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="cep" className="text-xs font-semibold text-slate-700">
                  CEP
                </Label>
                <Input
                  id="cep"
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  placeholder="76934-000"
                  className="h-10 text-sm border-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cidade" className="text-xs font-semibold text-slate-700">
                  Cidade
                </Label>
                <Input
                  id="cidade"
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                  placeholder="Seringueiras"
                  className="h-10 text-sm border-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="estado" className="text-xs font-semibold text-slate-700">
                  UF
                </Label>
                <select
                  id="estado"
                  value={estado}
                  onChange={(e) => {
                    const novaUf = e.target.value
                    setEstado(novaUf)
                    const auto = obterEnderecoPorEstado(novaUf, leadOriginal)
                    setCidade(auto.cidade)
                    setCep(auto.cep)
                  }}
                  className="w-full h-10 px-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B7A5B]"
                >
                  {ESTADOS_BRASILEIROS.map((item) => (
                    <option key={item.sigla} value={item.sigla}>
                      {item.sigla} - {item.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Aviso: cidade/UF vazias impedem a localização correta na engenharia */}
            {isEditing && (!cidade.trim() || !estado.trim()) && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <p className="text-xs font-semibold leading-relaxed">
                  Cidade {(!cidade.trim() && 'ou UF ') || 'ou UF '}
                  não informada(s). Sem cidade/UF, o local de instalação aparece em branco para a
                  engenharia e o link do Maps pode não abrir no local correto.
                </p>
              </div>
            )}

            {/* Sub-bloco: Localização Georreferenciada do Cliente / Instalação */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Localização do Cliente (Link do Maps ou Latitude / Longitude)</span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Facilita a vistoria técnica, a entrega de materiais e o envio para assinatura
                    digital.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-3 space-y-1">
                  <Label htmlFor="localizacaoLink" className="text-xs font-semibold text-slate-700">
                    Link do Google Maps / Compartilhamento
                  </Label>
                  <Input
                    id="localizacaoLink"
                    value={localizacaoLink}
                    onChange={(e) => setLocalizacaoLink(e.target.value)}
                    placeholder="https://maps.app.goo.gl/... ou https://www.google.com/maps?q=..."
                    className="h-9 text-xs border-slate-200 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="latitude" className="text-xs font-semibold text-slate-700">
                    Latitude (-90 a 90)
                  </Label>
                  <Input
                    id="latitude"
                    type="text"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="Ex: -11.834123"
                    className="h-9 text-xs border-slate-200 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="longitude" className="text-xs font-semibold text-slate-700">
                    Longitude (-180 a 180)
                  </Label>
                  <Input
                    id="longitude"
                    type="text"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="Ex: -62.345123"
                    className="h-9 text-xs border-slate-200 font-mono"
                  />
                </div>

                <div className="flex items-end">
                  {(localizacaoLink ||
                    (latitude &&
                      longitude &&
                      !(Number(latitude) === 0 && Number(longitude) === 0))) && (
                    <a
                      href={
                        localizacaoLink ||
                        `https://www.google.com/maps?q=${Number(latitude)},${Number(longitude)}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Ver no Google Maps</span>
                      <ExternalLink className="w-3 h-3 text-emerald-600" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Sub-bloco: Dados para Formalização Contratual & Concessionária */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Dados Civis para Formalização (Contrato e Procuração)
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Opcionais no primeiro contato. Se preenchidos, geram os documentos
                    automaticamente sem campos em branco.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="cpfCnpj" className="text-xs font-semibold text-slate-700">
                    CPF ou CNPJ
                  </Label>
                  <Input
                    id="cpfCnpj"
                    value={cpfCnpj}
                    onChange={(e) => setCpfCnpj(e.target.value)}
                    placeholder="000.000.000-00"
                    className="h-9 text-xs border-slate-200"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="nacionalidade" className="text-xs font-semibold text-slate-700">
                    Nacionalidade
                  </Label>
                  <Input
                    id="nacionalidade"
                    value={nacionalidade}
                    onChange={(e) => setNacionalidade(e.target.value)}
                    placeholder="Brasileiro(a)"
                    className="h-9 text-xs border-slate-200"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="estadoCivil" className="text-xs font-semibold text-slate-700">
                    Estado Civil
                  </Label>
                  <Input
                    id="estadoCivil"
                    value={estadoCivil}
                    onChange={(e) => setEstadoCivil(e.target.value)}
                    placeholder="Casado(a) / Solteiro(a)"
                    className="h-9 text-xs border-slate-200"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="profissao" className="text-xs font-semibold text-slate-700">
                    Profissão
                  </Label>
                  <Input
                    id="profissao"
                    value={profissao}
                    onChange={(e) => setProfissao(e.target.value)}
                    placeholder="Produtor Rural, Autônomo..."
                    className="h-9 text-xs border-slate-200"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Funil & SLA */}
        <Card className="border-slate-200/80 shadow-xs bg-white">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0B7A5B]" />
              <span>Funil & Controle de SLA (Aceleração de Venda)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="space-y-3 p-3.5 rounded-lg bg-amber-50/50 border border-amber-200/70">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Próximo Contato & Lembretes Automáticos</span>
              </div>
              <p className="text-[11px] text-slate-600">
                Selecione a data e hora do contato. O backend enviará e-mails automáticos para{' '}
                <code className="text-[10px] font-mono text-[#0B7A5B] bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200">
                  ecosolarenergy2022@gmail.com
                </code>{' '}
                (1 dia antes, 4 horas antes e 20 minutos antes).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="proximoContatoData"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Data e Hora do Agendamento
                  </Label>
                  <Input
                    id="proximoContatoData"
                    type="datetime-local"
                    value={proximoContatoData}
                    onChange={(e) => setProximoContatoData(e.target.value)}
                    className="h-10 text-xs font-semibold border-amber-200 focus-visible:ring-amber-500 bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="proximoContatoObs"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Observação / Motivo do Contato
                  </Label>
                  <Input
                    id="proximoContatoObs"
                    value={proximoContatoObs}
                    onChange={(e) => {
                      setProximoContatoObs(e.target.value)
                      setProximoContato(e.target.value)
                    }}
                    placeholder="Ex: Ligar para confirmar assinatura da proposta"
                    className="h-10 text-xs border-amber-200 focus-visible:ring-amber-500 bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="status" className="text-xs font-semibold text-slate-700">
                  Estágio no Funil
                </Label>
                <select
                  id="status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LeadStatus)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0B7A5B]"
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {status === 'Fechado Perdido' && (
                <div className="space-y-1.5 sm:col-span-2 p-3 rounded-lg bg-rose-50/70 border border-rose-200 animate-fade-in">
                  <Label htmlFor="motivoPerda" className="text-xs font-semibold text-rose-800">
                    Motivo da Perda
                  </Label>
                  <Input
                    id="motivoPerda"
                    value={motivoPerda}
                    onChange={(e) => setMotivoPerda(e.target.value)}
                    placeholder="Ex: Preço alto / Optou por concorrente / Sem limite no banco"
                    className="h-10 text-sm bg-white border-rose-300 focus-visible:ring-rose-500"
                  />
                  <p className="text-[11px] text-rose-600">
                    Explique a razão pela qual a negociação foi perdida.
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="prPost" className="text-xs font-semibold text-slate-700">
                  Previsão Encerramento Proposta (Opcional)
                </Label>
                <Input
                  id="prPost"
                  type="date"
                  value={prPostEncerramento}
                  onChange={(e) => setPrPostEncerramento(e.target.value)}
                  className="h-10 text-sm border-slate-200"
                />
              </div>
            </div>

            {/* SLA Days & live calculation */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Label htmlFor="slaDias" className="text-xs font-bold text-slate-800">
                    Prazo SLA Máximo (em dias)
                  </Label>
                  <p className="text-[11px] text-slate-500">
                    Atrasos após esta janela acionam alertas visuais em vermelho para a equipe.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    id="slaDias"
                    type="number"
                    min="1"
                    max="90"
                    value={slaDias}
                    onChange={(e) => setSlaDias(Number(e.target.value))}
                    className="w-24 h-10 text-center font-bold font-mono-numbers text-base border-slate-300 bg-white"
                  />
                  <span className="text-xs font-semibold text-slate-600">dias</span>
                </div>
              </div>

              {/* Recommended chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="text-slate-400 text-[11px] font-semibold uppercase">
                  Recomendados:
                </span>
                <button
                  type="button"
                  onClick={() => applyRecommendedSla(7)}
                  className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-medium"
                >
                  7d (Novo)
                </button>
                <button
                  type="button"
                  onClick={() => applyRecommendedSla(10)}
                  className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-medium"
                >
                  10d (Contato)
                </button>
                <button
                  type="button"
                  onClick={() => applyRecommendedSla(15)}
                  className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-medium"
                >
                  15d (Proposta)
                </button>
                <button
                  type="button"
                  onClick={() => applyRecommendedSla(21)}
                  className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-medium"
                >
                  21d (Negociação)
                </button>
              </div>

              {/* Live computed deadline preview */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 text-xs">
                <span className="text-slate-600">
                  Data Limite estimada com base no SLA:{' '}
                  <span className="font-bold text-[#0B7A5B] font-mono-numbers">
                    {computedDeadlineDate}
                  </span>
                </span>
                <span className="text-[11px] text-slate-400 italic">
                  Computada automaticamente no salvamento
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/leads')}
            className="text-slate-600 border-slate-200"
          >
            Cancelar
          </Button>

          <Button
            type="submit"
            disabled={submitting}
            className="bg-[#0B7A5B] hover:bg-[#095C44] text-white font-semibold shadow-sm shadow-[#0B7A5B]/30 gap-1.5 px-6 h-10 rounded-lg"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Salvando...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Salvar Lead</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}
