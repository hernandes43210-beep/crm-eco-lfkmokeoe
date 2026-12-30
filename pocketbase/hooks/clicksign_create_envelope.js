// POST /backend/v1/integrations/clicksign/create-envelope
// Cria um envelope com 1 documento e 2 signatários na API v3 da Clicksign:
// 1) o cliente do lead (informado pelo frontend) e 2) o representante da empresa
// (configurável em integracoes_config: chave='clicksign', dados_extras
// {signatario_nome, signatario_email}; padrão "HERNANDES" / hernandes43210@gmail.com).
// Ambos recebem e-mail da Clicksign para assinar, com requisitos
// agree (qualificação) + provide_evidence (auth email) por par signatário+documento.
// Ativa o envelope e armazena os dados na coleção 'assinaturas_envelopes'.
// Registra o evento na timeline do lead. Requer autenticação.

routerAdd(
  'POST',
  '/backend/v1/integrations/clicksign/create-envelope',
  (e) => {
    let token = ''
    let baseUrl = ''

    // 1. Prioridade: token persistido na coleção clicksign_settings
    try {
      const list = $app.findRecordsByFilter('clicksign_settings', '', '-created', 1, 0)
      if (list && list.length > 0) {
        const savedToken = (list[0].getString('api_token') || '').trim()
        if (savedToken) token = savedToken
        const savedUrl = (list[0].getString('api_url') || '').trim()
        if (savedUrl) baseUrl = savedUrl
      }
    } catch (_) {}

    // 2. Fallback: variável de ambiente
    if (!token) {
      try {
        token = ($os.getenv('CLICKSIGN_API_TOKEN') || '').trim()
      } catch (_) {}
    }

    if (!token) {
      return e.json(400, {
        error:
          'Token da Clicksign não configurado no servidor. Acesse /integracoes para salvar o token.',
      })
    }

    if (!baseUrl) {
      try {
        baseUrl = ($os.getenv('CLICKSIGN_API_URL') || 'https://app.clicksign.com').trim()
      } catch (_) {}
    }
    if (!baseUrl) baseUrl = 'https://app.clicksign.com'
    if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)

    // 2.1 Representante da empresa (2º signatário): integracoes_config (chave='clicksign')
    // > variáveis de ambiente > padrão. Sem spread (JSVM goja não suporta).
    let repNome = ''
    let repEmail = ''
    try {
      const cfgList = $app.findRecordsByFilter(
        'integracoes_config',
        "chave = 'clicksign'",
        '-created',
        1,
        0,
      )
      if (cfgList && cfgList.length > 0) {
        const extras = (cfgList[0].getString('dados_extras') || '').trim()
        if (extras) {
          try {
            const extrasObj = JSON.parse(extras)
            if (extrasObj && typeof extrasObj.signatario_nome === 'string') {
              repNome = extrasObj.signatario_nome.trim()
            }
            if (extrasObj && typeof extrasObj.signatario_email === 'string') {
              repEmail = extrasObj.signatario_email.trim().toLowerCase()
            }
          } catch (_) {}
        }
      }
    } catch (_) {}
    if (!repNome || !repEmail) {
      try {
        if (!repNome) repNome = ($os.getenv('CLICKSIGN_SIGNATARIO_NOME') || '').trim()
        if (!repEmail)
          repEmail = ($os.getenv('CLICKSIGN_SIGNATARIO_EMAIL') || '').trim().toLowerCase()
      } catch (_) {}
    }
    if (!repNome) repNome = 'HERNANDES'
    if (!repEmail || repEmail.indexOf('@') === -1) repEmail = 'hernandes43210@gmail.com'

    const body = e.requestInfo().body || {}
    const leadId = (body.lead_id || '').trim()
    const documentoId = (body.documento_id || '').trim()
    const tipoDocumento = (body.tipo_documento || 'contrato').trim()
    const signerNome = (body.signer_nome || '').trim()
    const signerEmail = (body.signer_email || '').trim().toLowerCase()
    const signerCpf = (body.signer_cpf || '').replace(/\D/g, '')
    const signerTelefone = (body.signer_telefone || '').replace(/\D/g, '')
    const pdfBase64Raw = (body.pdf_base64 || '').trim()
    const envelopeNomeParam = (body.envelope_nome || '').trim()
    // ==== Localização canônica: 0,0 é tratado como "não informado" ====
    // Coordenadas zeradas geravam links google.com/maps?q=0,0 (meio do oceano) no payload do envelope.
    const ZERO_MAPS_LINK_RE =
      /maps[\s\S]*[?&]q=0(?:[.,]0+)?\s*,\s*0(?:[.,]0+)?|maps[\s\S]*@0(?:[.,]0+)?\s*,\s*0(?:[.,]0+)?/i

    const saoZero = (lat, lng) => {
      if (lat === null || lng === null) return false
      const latN = typeof lat === 'number' ? lat : parseFloat(String(lat))
      const lngN = typeof lng === 'number' ? lng : parseFloat(String(lng))
      if (isNaN(latN) || isNaN(lngN)) return false
      return latN === 0 && lngN === 0
    }

    const linkZerado = (url) => (!url ? false : ZERO_MAPS_LINK_RE.test(String(url)))

    const extrairCoordsDoLink = (url) => {
      if (!url) return null
      const m =
        String(url).match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ||
        String(url).match(/[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i)
      if (!m) return null
      const la = parseFloat(m[1])
      const ln = parseFloat(m[2])
      if (isNaN(la) || isNaN(ln)) return null
      if (la < -90 || la > 90 || ln < -180 || ln > 180) return null
      if (saoZero(la, ln)) return null
      return { latitude: la, longitude: ln }
    }

    const numValido = (v) => {
      if (v === undefined || v === null || v === '') return null
      const n = typeof v === 'number' ? v : Number(v)
      return isNaN(n) ? null : n
    }

    // Valores crus vindos do frontend (resolvidos contra o lead após carregá-lo)
    let latitudeParam = numValido(body.latitude)
    let longitudeParam = numValido(body.longitude)
    if (saoZero(latitudeParam, longitudeParam)) {
      latitudeParam = null
      longitudeParam = null
    }
    let localizacaoLink = (body.localizacao_link || '').trim()
    let localizacaoMapsUrl = (body.localizacao_maps_url || '').trim()
    if (linkZerado(localizacaoLink)) localizacaoLink = ''
    if (linkZerado(localizacaoMapsUrl)) localizacaoMapsUrl = ''
    let localizacaoCliente = (body.localizacao_cliente || '').trim()
    if (linkZerado(localizacaoCliente)) localizacaoCliente = ''

    if (!leadId) {
      return e.json(400, { error: 'O identificador do lead (lead_id) é obrigatório.' })
    }
    if (!signerNome) {
      return e.json(400, { error: 'O nome do signatário é obrigatório.' })
    }
    if (!signerEmail || signerEmail.indexOf('@') === -1) {
      return e.json(400, { error: 'E-mail do signatário inválido ou não informado.' })
    }
    // Helper: nome do signatário com pelo menos duas palavras (exigência da API v3)
    const safeSignerNomeTwoWords = (nome, sufixo) => {
      let safe = (nome || '').trim()
      if (!safe) safe = 'Representante ' + sufixo
      if (safe.split(/\s+/).length < 2) {
        safe = safe + ' ' + sufixo
      }
      return safe
    }

    // Não permitir que o cliente e o representante sejam a mesma pessoa/e-mail:
    // desambigua apenas o NOME do representante (o e-mail permanece o mesmo —
    // a Clicksign aceita o mesmo e-mail em dois signatários do envelope).
    if (signerEmail === repEmail) {
      repNome = safeSignerNomeTwoWords(repNome, '(Empresa)')
    }

    // 1. Obter o Lead no banco
    let leadRecord = null
    try {
      leadRecord = $app.findRecordById('leads', leadId)
    } catch (_) {
      return e.json(404, { error: 'Lead não encontrado.' })
    }

    // 1.1 Somente o dono do lead (proprietario) ou Admin/CEO pode criar envelope para ele
    const papelCriacao = e.auth.getString('role')
    const ehAdminCriacao = papelCriacao === 'Admin' || papelCriacao === 'CEO'
    if (!ehAdminCriacao && leadRecord.getString('proprietario') !== e.auth.id) {
      return e.json(403, { error: 'Sem permissão para criar envelope para este lead.' })
    }

    // 2.1 Resolver localização final: prioriza o link real do lead, descarta 0,0
    // e extrai coordenadas de um link válido do Maps quando possível.
    const leadLinkSalvo = leadRecord.getString('localizacao_link') || ''
    if (!localizacaoLink && leadLinkSalvo) {
      localizacaoLink = leadLinkSalvo
    }
    if (linkZerado(localizacaoLink)) localizacaoLink = ''

    let localizacaoMapsUrlFinal = localizacaoMapsUrl
    if (!localizacaoMapsUrlFinal) {
      const leadMapsSalvo = leadRecord.getString('localizacao_maps_url') || ''
      localizacaoMapsUrlFinal = linkZerado(leadMapsSalvo) ? '' : leadMapsSalvo
    }
    if (linkZerado(localizacaoMapsUrlFinal)) localizacaoMapsUrlFinal = ''
    localizacaoMapsUrl = localizacaoMapsUrlFinal

    // Extrair coordenadas do link válido quando não houver coords numéricas
    if (!latitudeParam || !longitudeParam) {
      const coords = extrairCoordsDoLink(localizacaoLink) || extrairCoordsDoLink(localizacaoMapsUrl)
      if (coords) {
        latitudeParam = coords.latitude
        longitudeParam = coords.longitude
        if (!localizacaoLink) {
          localizacaoLink =
            'https://www.google.com/maps?q=' + coords.latitude + ',' + coords.longitude
        }
      }
    }

    if (!localizacaoCliente) {
      localizacaoCliente = localizacaoLink || localizacaoMapsUrl
    }

    // 2. Obter ou validar o documento formalizado
    let docRecord = null
    if (documentoId) {
      try {
        docRecord = $app.findRecordById('formalizacao_documentos', documentoId)
      } catch (_) {}
    }

    // Montar o base64 do PDF com prefixo data:application/pdf;base64,...
    let contentBase64 = ''
    if (pdfBase64Raw) {
      if (pdfBase64Raw.indexOf('data:') === 0) {
        contentBase64 = pdfBase64Raw
      } else {
        contentBase64 = 'data:application/pdf;base64,' + pdfBase64Raw
      }
    } else if (docRecord && docRecord.getString('arquivo_pdf')) {
      // Tentar obter o arquivo do documento armazenado no PocketBase
      try {
        const fileKey = docRecord.getString('arquivo_pdf')
        const fileContent = $app
          .fileSystem()
          .getFile(docRecord.collection().id + '/' + docRecord.id + '/' + fileKey)
        if (fileContent) {
          // Fallback se não enviado base64 do front
        }
      } catch (_) {}
    }

    if (!contentBase64) {
      return e.json(400, {
        error: 'Conteúdo em base64 do PDF não fornecido.',
      })
    }

    const envelopeNome =
      envelopeNomeParam ||
      (tipoDocumento === 'procuracao'
        ? 'Procuração Energisa — ' + signerNome
        : 'Contrato de Prestação de Serviços — ' + signerNome)

    const docFilename =
      (tipoDocumento === 'procuracao' ? 'Procuracao_Energisa_' : 'Contrato_Prestacao_') +
      signerNome.replace(/[^a-zA-Z0-9]/g, '_') +
      '.pdf'

    const headers = {
      Authorization: token,
      'Content-Type': 'application/vnd.api+json',
      Accept: 'application/vnd.api+json',
    }

    console.log(
      '[clicksign_create_envelope] Iniciando criação de envelope para lead:',
      leadId,
      'signatário:',
      signerNome,
      'email:',
      signerEmail,
      'cpf:',
      signerCpf,
      'tel:',
      signerTelefone,
    )
    console.log(
      '[clicksign_create_envelope] Segundo signatário (representante):',
      repNome,
      'email:',
      repEmail,
    )

    // Helper interno para formatar erros da Clicksign ou resposta HTTP
    const formatClicksignError = (res, defaultMsg) => {
      let msg = defaultMsg
      try {
        const bodyObj = res.json || {}
        if (bodyObj.errors && Array.isArray(bodyObj.errors) && bodyObj.errors.length > 0) {
          const errList = bodyObj.errors.map((item) => {
            const ptr = item.source && item.source.pointer ? '(' + item.source.pointer + ') ' : ''
            return ptr + (item.detail || item.title || item.code || JSON.stringify(item))
          })
          msg = errList.join('; ')
        } else if (bodyObj.error) {
          msg = typeof bodyObj.error === 'string' ? bodyObj.error : JSON.stringify(bodyObj.error)
        } else if (res.raw) {
          msg = defaultMsg + ' (HTTP ' + res.statusCode + '): ' + res.raw.slice(0, 300)
        }
      } catch (_) {}
      return msg
    }

    // 3. PASSO 1: Criar Envelope na Clicksign (POST /api/v3/envelopes)
    let envelopeRes = null
    try {
      envelopeRes = $http.send({
        url: baseUrl + '/api/v3/envelopes',
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          data: {
            type: 'envelopes',
            attributes: {
              name: envelopeNome,
              locale: 'pt-BR',
              auto_close: true,
            },
          },
        }),
        timeout: 30,
      })
    } catch (httpErr) {
      console.error('[clicksign_create_envelope] Exceção ao criar envelope:', httpErr.message)
      return e.json(500, {
        error: 'Erro de conexão com o servidor da Clicksign: ' + httpErr.message,
      })
    }

    console.log(
      '[clicksign_create_envelope] Passo 1 (envelopes) status:',
      envelopeRes.statusCode,
      'body:',
      JSON.stringify(envelopeRes.json || envelopeRes.raw),
    )

    if (envelopeRes.statusCode < 200 || envelopeRes.statusCode >= 300) {
      const msg = formatClicksignError(envelopeRes, 'Falha ao criar envelope na Clicksign.')
      console.error(
        '[clicksign_create_envelope] Erro Passo 1 Clicksign:',
        envelopeRes.statusCode,
        msg,
      )
      return e.json(envelopeRes.statusCode, {
        error: 'A Clicksign rejeitou a criação do envelope: ' + msg,
        status: envelopeRes.statusCode,
      })
    }

    const envelopeData = (envelopeRes.json && envelopeRes.json.data) || {}
    const envelopeId = envelopeData.id
    if (!envelopeId) {
      return e.json(500, { error: 'Clicksign não retornou ID do envelope.' })
    }

    // 4. PASSO 2: Fazer upload do documento (POST /api/v3/envelopes/:envelope_id/documents)
    let docRes = null
    try {
      docRes = $http.send({
        url: baseUrl + '/api/v3/envelopes/' + envelopeId + '/documents',
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          data: {
            type: 'documents',
            attributes: {
              filename: docFilename,
              content_base64: contentBase64,
            },
          },
        }),
        timeout: 45,
      })
    } catch (docErr) {
      console.error('[clicksign_create_envelope] Exceção ao enviar documento:', docErr.message)
      return e.json(500, {
        error: 'Erro no envio do documento PDF para a Clicksign: ' + docErr.message,
      })
    }

    console.log(
      '[clicksign_create_envelope] Passo 2 (documents) status:',
      docRes.statusCode,
      'body:',
      JSON.stringify(docRes.json || docRes.raw),
    )

    if (docRes.statusCode < 200 || docRes.statusCode >= 300) {
      const msg = formatClicksignError(
        docRes,
        'Falha ao adicionar documento ao envelope na Clicksign.',
      )
      console.error('[clicksign_create_envelope] Erro Passo 2 Clicksign:', docRes.statusCode, msg)
      return e.json(docRes.statusCode, {
        error: 'A Clicksign rejeitou o documento: ' + msg,
        status: docRes.statusCode,
      })
    }

    const docData = (docRes.json && docRes.json.data) || {}
    const clicksignDocId = docData.id || ''

    // 5. PASSO 3: Criar os DOIS signatários (POST /api/v3/envelopes/:envelope_id/signers)
    // Formatar CPF se tiver 11 dígitos para o padrão esperado 000.000.000-00
    let formattedCpf = ''
    if (signerCpf && signerCpf.length === 11) {
      formattedCpf = signerCpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
    } else if (signerCpf && signerCpf.length === 14) {
      formattedCpf = signerCpf.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
    }

    // Validação de duas palavras para o nome do signatário (exigência da API Clicksign v3)
    let safeSignerNome = signerNome.trim()
    if (safeSignerNome.split(/\s+/).length < 2) {
      safeSignerNome = safeSignerNome + ' (Cliente)'
    }

    const signerAttributes = {
      name: safeSignerNome,
      email: signerEmail,
      has_documentation: !!formattedCpf,
      communicate_events: {
        document_signed: 'email',
        signature_request: 'email',
        signature_reminder: 'email',
      },
    }
    if (formattedCpf) {
      signerAttributes.documentation = formattedCpf
    }
    // Telefone só é enviado se tiver 10 ou 11 dígitos (conforme spec da API v3 Clicksign)
    if (signerTelefone && (signerTelefone.length === 10 || signerTelefone.length === 11)) {
      signerAttributes.phone_number = signerTelefone
    }

    // Atributos do representante da empresa (2º signatário) — mesmos requisitos,
    // sem CPF/telefone (identificação por e-mail via provide_evidence).
    const repAttributes = {
      name: safeSignerNomeTwoWords(repNome, '(Empresa)'),
      email: repEmail,
      has_documentation: false,
      communicate_events: {
        document_signed: 'email',
        signature_request: 'email',
        signature_reminder: 'email',
      },
    }

    // Helper que cria um signatário e devolve { id, data } ou erro já formatado
    const criarSignatario = (attributes) => {
      let res = null
      try {
        res = $http.send({
          url: baseUrl + '/api/v3/envelopes/' + envelopeId + '/signers',
          method: 'POST',
          headers: headers,
          body: JSON.stringify({
            data: {
              type: 'signers',
              attributes: attributes,
            },
          }),
          timeout: 30,
        })
      } catch (sErr) {
        return { erro: 'Erro ao cadastrar signatário na Clicksign: ' + sErr.message }
      }
      console.log(
        '[clicksign_create_envelope] Passo 3 (signers) status:',
        res.statusCode,
        'email:',
        attributes.email,
        'body:',
        JSON.stringify(res.json || res.raw),
      )
      if (res.statusCode < 200 || res.statusCode >= 300) {
        const msg = formatClicksignError(res, 'Falha ao cadastrar signatário na Clicksign.')
        console.error(
          '[clicksign_create_envelope] Erro Passo 3 Clicksign:',
          res.statusCode,
          attributes.email,
          msg,
        )
        return { erro: 'A Clicksign rejeitou o signatário: ' + msg, status: res.statusCode }
      }
      const data = (res.json && res.json.data) || {}
      return { id: data.id || '', data: data }
    }

    const clienteCriado = criarSignatario(signerAttributes)
    if (clienteCriado.erro) {
      return e.json(clienteCriado.status || 500, { error: clienteCriado.erro })
    }
    const clicksignSignerId = clienteCriado.id
    const signerData = clienteCriado.data

    const repCriado = criarSignatario(repAttributes)
    if (repCriado.erro) {
      return e.json(repCriado.status || 500, { error: repCriado.erro })
    }
    const clicksignRepSignerId = repCriado.id
    const repSignerData = repCriado.data

    // 6. PASSO 4: requisitos de qualificação/assinatura (POST .../requirements)
    // Por par signatário+documento: 'agree' (qualificação) e 'provide_evidence' (auth email).
    // A API v3 exige AMBOS para cada signatário — sem o segundo, a ativação falha com 422
    // ("há signatário(s) sem os requisitos necessários") e ninguém recebe o e-mail.
    let clicksignReqId = ''
    if (clicksignDocId) {
      const paresRequisitos = []
      if (clicksignSignerId) {
        paresRequisitos.push({ signerId: clicksignSignerId, acao: 'agree' })
        paresRequisitos.push({ signerId: clicksignSignerId, acao: 'provide_evidence' })
      }
      if (clicksignRepSignerId) {
        paresRequisitos.push({ signerId: clicksignRepSignerId, acao: 'agree' })
        paresRequisitos.push({ signerId: clicksignRepSignerId, acao: 'provide_evidence' })
      }

      for (let i = 0; i < paresRequisitos.length; i++) {
        const par = paresRequisitos[i]
        const attrsRequisito =
          par.acao === 'agree'
            ? { action: 'agree', role: 'sign' }
            : { action: 'provide_evidence', auth: 'email' }
        let reqRes = null
        try {
          reqRes = $http.send({
            url: baseUrl + '/api/v3/envelopes/' + envelopeId + '/requirements',
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
              data: {
                type: 'requirements',
                attributes: attrsRequisito,
                relationships: {
                  document: {
                    data: { type: 'documents', id: clicksignDocId },
                  },
                  signer: {
                    data: { type: 'signers', id: par.signerId },
                  },
                },
              },
            }),
            timeout: 30,
          })
          console.log(
            '[clicksign_create_envelope] Passo 4 (requirement ' + par.acao + ') status:',
            reqRes.statusCode,
            'signer:',
            par.signerId,
            'body:',
            JSON.stringify(reqRes.json || reqRes.raw),
          )
        } catch (reqErr) {
          console.warn(
            '[clicksign_create_envelope] Exceção Passo 4 requirement ' + par.acao + ':',
            reqErr.message,
          )
          reqRes = null
        }
        if (reqRes && reqRes.statusCode >= 200 && reqRes.statusCode < 300) {
          const reqData = (reqRes.json && reqRes.json.data) || {}
          if (par.acao === 'agree' && par.signerId === clicksignSignerId && reqData.id) {
            clicksignReqId = reqData.id
          }
        } else {
          // Requisito é OBRIGATÓRIO para a ativação: falhou = abortar com erro real
          const msgReq = reqRes
            ? formatClicksignError(
                reqRes,
                'Falha ao criar requisito ' + par.acao + ' na Clicksign.',
              )
            : 'Erro de conexão ao criar requisito ' + par.acao + ' na Clicksign.'
          console.error(
            '[clicksign_create_envelope] Erro Passo 4 (requirement ' + par.acao + '):',
            reqRes ? reqRes.statusCode : 'sem resposta',
            msgReq,
          )
          return e.json(502, {
            error: 'A Clicksign rejeitou o requisito de assinatura (' + par.acao + '): ' + msgReq,
            envelope_id: envelopeId,
          })
        }
      }
    }

    // 7. PASSO 5: Ativar envelope (PATCH /api/v3/envelopes/:envelope_id com status: "running")
    // A ativação SÓ funciona se cada signatário tiver os dois requisitos no documento:
    // 'agree' (qualificação) e 'provide_evidence' (autenticação). Sem o segundo, a Clicksign
    // responde 422 "há signatário(s) sem os requisitos necessários".
    let ativacaoOk = false
    let ativacaoStatus = 0
    let ativacaoErro = ''
    let activeRes = null
    try {
      activeRes = $http.send({
        url: baseUrl + '/api/v3/envelopes/' + envelopeId,
        method: 'PATCH',
        headers: headers,
        body: JSON.stringify({
          data: {
            id: envelopeId,
            type: 'envelopes',
            attributes: {
              status: 'running',
            },
          },
        }),
        timeout: 30,
      })
      console.log(
        '[clicksign_create_envelope] Passo 5 (activate envelope running) status:',
        activeRes ? activeRes.statusCode : 'none',
        'body:',
        activeRes ? JSON.stringify(activeRes.json || activeRes.raw) : '',
      )
    } catch (actErr) {
      console.error('[clicksign_create_envelope] Exceção Passo 5 ativação:', actErr.message)
      ativacaoErro = 'Erro de conexão com a Clicksign na ativação do envelope: ' + actErr.message
    }
    if (activeRes) {
      ativacaoStatus = activeRes.statusCode
      if (activeRes.statusCode >= 200 && activeRes.statusCode < 300) {
        ativacaoOk = true
      } else {
        ativacaoErro = formatClicksignError(
          activeRes,
          'Falha ao ativar envelope na Clicksign (os signatários não receberam o pedido de assinatura).',
        )
      }
    }
    if (!ativacaoErro && !ativacaoOk) {
      ativacaoErro = 'Falha ao ativar envelope na Clicksign (sem resposta do servidor).'
    }

    if (!ativacaoOk) {
      // Ativação falhou: gravar o envelope com o STATUS REAL (draft na Clicksign) + o erro,
      // e devolver erro ao vendedor — nunca 'running' nem "enviado com sucesso".
      console.error(
        '[clicksign_create_envelope] Ativação falhou (HTTP',
        ativacaoStatus,
        '):',
        ativacaoErro,
      )
      try {
        const colFalha = $app.findCollectionByNameOrId('assinaturas_envelopes')
        const recFalha = new Record(colFalha)
        recFalha.set('lead', leadId)
        if (documentoId) recFalha.set('documento', documentoId)
        recFalha.set('tipo_documento', tipoDocumento)
        recFalha.set('clicksign_envelope_id', envelopeId)
        recFalha.set('clicksign_document_id', clicksignDocId)
        recFalha.set('clicksign_signer_id', clicksignSignerId)
        recFalha.set('clicksign_requirement_id', clicksignReqId)
        recFalha.set('status', 'draft')
        recFalha.set('nome_envelope', envelopeNome)
        recFalha.set('signatario_nome', signerNome)
        recFalha.set('signatario_email', signerEmail)
        if (signerCpf) recFalha.set('signatario_cpf', signerCpf)
        if (signerTelefone) recFalha.set('signatario_telefone', signerTelefone)
        recFalha.set('mensagem_erro', ativacaoErro)
        recFalha.set(
          'dados_resposta',
          JSON.stringify({
            envelope: envelopeData,
            document: docData,
            signer: signerData,
            signatario_representante: repSignerData,
            ativacao_erro: ativacaoErro,
          }),
        )
        let authIdFalha = ''
        try {
          authIdFalha = e.auth ? e.auth.id : ''
        } catch (_) {}
        if (authIdFalha) recFalha.set('criado_por', authIdFalha)
        $app.save(recFalha)
      } catch (saveFalhaErr) {
        console.error(
          '[clicksign_create_envelope] Falha ao gravar envelope com erro de ativação:',
          saveFalhaErr.message,
        )
      }
      return e.json(ativacaoStatus >= 400 && ativacaoStatus < 500 ? ativacaoStatus : 502, {
        error:
          'A Clicksign NÃO ativou o envelope — os signatários não receberam o pedido de assinatura. Motivo: ' +
          ativacaoErro,
        envelope_id: envelopeId,
        status: 'draft',
      })
    }

    // 7.1 Enviar notificação para os signatários (POST .../notifications)
    // O envelope já está ativo (running): a Clicksign notifica os e-mails cadastrados
    // (cliente E representante). Se falhar, avisamos no retorno, sem desfazer o envio.
    let notifOk = false
    let notifErro = ''
    try {
      const notifRes = $http.send({
        url: baseUrl + '/api/v3/envelopes/' + envelopeId + '/notifications',
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          data: {
            type: 'notifications',
            attributes: {},
          },
        }),
        timeout: 15,
      })
      console.log(
        '[clicksign_create_envelope] Passo 7.1 (notifications) status:',
        notifRes ? notifRes.statusCode : 'none',
      )
      if (notifRes && notifRes.statusCode >= 200 && notifRes.statusCode < 300) {
        notifOk = true
      } else if (notifRes) {
        notifErro = formatClicksignError(
          notifRes,
          'Falha ao notificar os signatários na Clicksign.',
        )
      }
    } catch (notifErr) {
      console.error('[clicksign_create_envelope] Exceção Passo 7.1 notificações:', notifErr.message)
      notifErro = 'Erro de conexão ao notificar os signatários: ' + notifErr.message
    }
    if (!notifOk && !notifErro) {
      notifErro = 'Não foi possível confirmar a notificação dos signatários na Clicksign.'
    }
    if (notifErro) {
      console.warn('[clicksign_create_envelope] Envelope ativo, mas notificação falhou:', notifErro)
    }

    // 8. PASSO 6: Buscar link de assinatura do signatário CLIENTE (o link usado no CRM)
    let linkAssinatura = ''
    try {
      const getSignerRes = $http.send({
        url: baseUrl + '/api/v3/envelopes/' + envelopeId + '/signers/' + clicksignSignerId,
        method: 'GET',
        headers: headers,
        timeout: 20,
      })
      if (getSignerRes.statusCode === 200 && getSignerRes.json && getSignerRes.json.data) {
        const sData = getSignerRes.json.data
        const sAttrs = sData.attributes || {}
        const sLinks = sData.links || {}
        linkAssinatura =
          sAttrs.url ||
          sAttrs.sign_url ||
          sAttrs.signature_url ||
          sLinks.signature ||
          sLinks.sign_url ||
          sLinks.self ||
          ''
      }
    } catch (_) {}

    // Fallback: se a API não expuser link direto via signers, gerar URL pública de assinatura padrão Clicksign
    if (!linkAssinatura) {
      linkAssinatura = baseUrl + '/envelopes/' + envelopeId
    }

    // 9. Persistir na coleção 'assinaturas_envelopes'
    const assinaturasCol = $app.findCollectionByNameOrId('assinaturas_envelopes')
    const envelopeRec = new Record(assinaturasCol)
    envelopeRec.set('lead', leadId)
    if (documentoId) {
      envelopeRec.set('documento', documentoId)
    }
    envelopeRec.set('tipo_documento', tipoDocumento)
    envelopeRec.set('clicksign_envelope_id', envelopeId)
    envelopeRec.set('clicksign_document_id', clicksignDocId)
    envelopeRec.set('clicksign_signer_id', clicksignSignerId)
    envelopeRec.set('clicksign_requirement_id', clicksignReqId)
    if (notifErro) {
      envelopeRec.set('mensagem_erro', 'Notificação aos signatários falhou: ' + notifErro)
    }
    envelopeRec.set('status', 'running')
    envelopeRec.set('nome_envelope', envelopeNome)
    envelopeRec.set('signatario_nome', signerNome)
    envelopeRec.set('signatario_email', signerEmail)
    if (signerCpf) envelopeRec.set('signatario_cpf', signerCpf)
    if (signerTelefone) envelopeRec.set('signatario_telefone', signerTelefone)
    envelopeRec.set('link_assinatura', linkAssinatura)
    if (localizacaoCliente) {
      envelopeRec.set('localizacao_cliente', localizacaoCliente)
    }
    envelopeRec.set(
      'dados_resposta',
      JSON.stringify({
        envelope: envelopeData,
        document: docData,
        signer: signerData,
        signatario_representante: repSignerData,
        signatario_representante_nome: repNome,
        signatario_representante_email: repEmail,
      }),
    )

    let authUserId = ''
    try {
      authUserId = e.auth ? e.auth.id : ''
    } catch (_) {}
    if (authUserId) {
      envelopeRec.set('criado_por', authUserId)
    }

    try {
      $app.save(envelopeRec)
    } catch (saveErr) {
      return e.json(500, {
        error: 'Envelope criado na Clicksign, mas falhou ao gravar no CRM: ' + saveErr.message,
        envelope_id: envelopeId,
      })
    }

    // 10. Atualizar dados de localização e histórico do Lead
    try {
      let updatedLead = false
      if (localizacaoLink && !leadRecord.getString('localizacao_link')) {
        leadRecord.set('localizacao_link', localizacaoLink)
        updatedLead = true
      }
      if (localizacaoMapsUrl && !leadRecord.getString('localizacao_maps_url')) {
        leadRecord.set('localizacao_maps_url', localizacaoMapsUrl)
        updatedLead = true
      }
      if (latitudeParam !== null && !isNaN(latitudeParam)) {
        leadRecord.set('latitude', latitudeParam)
        updatedLead = true
      }
      if (longitudeParam !== null && !isNaN(longitudeParam)) {
        leadRecord.set('longitude', longitudeParam)
        updatedLead = true
      }

      let rawHist = leadRecord.get('historico')
      let hist = []
      if (rawHist) {
        if (typeof rawHist === 'string') {
          try {
            hist = JSON.parse(rawHist)
          } catch (_) {
            hist = []
          }
        } else if (Array.isArray(rawHist)) {
          hist = rawHist
        }
      }
      const tipoNome =
        tipoDocumento === 'procuracao' ? 'Procuração Energisa' : 'Contrato de Prestação'
      let desc =
        'Envelope de assinatura digital criado na Clicksign para ' +
        tipoNome +
        ' (Signatários: ' +
        signerNome +
        ' <' +
        signerEmail +
        '> e ' +
        repNome +
        ' <' +
        repEmail +
        '>).'
      if (localizacaoCliente) {
        desc += ' 📍 Localização de instalação: ' + localizacaoCliente
      }
      hist.push({
        data: new Date().toISOString(),
        tipo: 'fechamento',
        descricao: desc,
      })
      leadRecord.set('historico', JSON.stringify(hist))
      $app.save(leadRecord)
    } catch (_) {}

    // Envelope ATIVO: sucesso. Se a notificação por e-mail falhou, avisar no retorno
    // (o envelope já está running — os signatários também podem ser notificados manualmente).
    let msgSucesso =
      'Envelope ativado com sucesso na Clicksign! Cliente e representante da empresa receberão o e-mail para assinar.'
    if (notifErro) {
      msgSucesso =
        'Envelope ativado na Clicksign, mas a notificação por e-mail FALHOU: ' +
        notifErro +
        ' Envie o link de assinatura manualmente ao cliente.'
    }
    return e.json(200, {
      success: true,
      envelope_id: envelopeId,
      document_id: clicksignDocId,
      signer_id: clicksignSignerId,
      signer_representante_id: clicksignRepSignerId,
      status: 'running',
      link_assinatura: linkAssinatura,
      record_id: envelopeRec.id,
      localizacao_cliente: localizacaoCliente,
      notificado: notifOk,
      aviso_notificacao: notifErro || '',
      message: msgSucesso,
    })
  },
  $apis.requireAuth(),
)
