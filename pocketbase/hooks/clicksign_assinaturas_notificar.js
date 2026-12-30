// Notificação de assinaturas Clicksign no sino do CRM (v0.0.256/v0.0.257)
// Compara as signaturas já notificadas (campo JSON 'signaturas_notificadas' do
// envelope) com os requisitos 'signed' retornados pela API v3. Para cada
// signatário novo: grava um registro na coleção 'notificacoes' para o DONO do
// lead. Quando TODAS as partes assinam, cria o aviso final "Contrato assinado
// por todas as partes — concluído" uma única vez.
// Sem spread (...), sem $app.db() — compatível com JSVM (goja).

// Notifica o dono do lead de UMA assinatura nova. Nunca lança.
function notificarAssinaturaUnica(envelopeRec, leadRec, nomeSignatario, agoraIso) {
  try {
    var leadId = envelopeRec.getString('lead')
    var proprietarioId = leadRec.getString('proprietario')
    if (!proprietarioId) return

    var notifCol = $app.findCollectionByNameOrId('notificacoes')

    var docNome =
      envelopeRec.getString('tipo_documento') === 'procuracao' ? 'Procuração Energisa' : 'Contrato'

    var titulo = nomeSignatario + ' assinou o ' + docNome
    var msg =
      nomeSignatario +
      ' assinou digitalmente o ' +
      docNome +
      ' do lead ' +
      (leadRec.getString('nome') || '—') +
      '. Abrindo a ficha para acompanhar o contrato.'

    var notifRec = new Record(notifCol)
    notifRec.set('usuario', proprietarioId)
    notifRec.set('lead', leadId)
    notifRec.set('titulo', titulo)
    notifRec.set('mensagem', msg)
    notifRec.set('tipo', 'assinatura')
    notifRec.set('lida', false)
    notifRec.set('lead_nome', leadRec.getString('nome') || '')
    notifRec.set('lead_cidade', leadRec.getString('cidade') || '')
    notifRec.set('lead_bairro', leadRec.getString('bairro') || '')
    notifRec.set('lead_telefone', leadRec.getString('telefone') || '')
    notifRec.set(
      'metadados',
      JSON.stringify({
        envelope_id: envelopeRec.id,
        clicksign_envelope_id: envelopeRec.getString('clicksign_envelope_id'),
        signatario: nomeSignatario,
        tipo_documento: envelopeRec.getString('tipo_documento'),
        data_assinatura: agoraIso,
      }),
    )
    $app.save(notifRec)
    console.log('[clicksign_assinaturas] Notificação criada para ' + proprietarioId)
  } catch (err) {
    console.error('[clicksign_assinaturas] Erro ao criar notificação de assinatura:', err)
  }
}

// Notifica o dono do lead de que TODAS as partes assinaram. Nunca lança.
function notificarConclusao(envelopeRec, leadRec, nomes, agoraIso) {
  try {
    var proprietarioId = leadRec.getString('proprietario')
    if (!proprietarioId) return

    var notifCol = $app.findCollectionByNameOrId('notificacoes')

    var docNome =
      envelopeRec.getString('tipo_documento') === 'procuracao' ? 'Procuração Energisa' : 'Contrato'
    var listaNomes = nomes.join(', ')

    var notifRec = new Record(notifCol)
    notifRec.set('usuario', proprietarioId)
    notifRec.set('lead', envelopeRec.getString('lead'))
    notifRec.set('titulo', 'Contrato assinado por todas as partes — concluído')
    notifRec.set(
      'mensagem',
      'O ' +
        docNome +
        ' do lead ' +
        (leadRec.getString('nome') || '—') +
        ' foi assinado por todos: ' +
        listaNomes +
        '. Documento pronto para download na ficha do lead.',
    )
    notifRec.set('tipo', 'assinatura')
    notifRec.set('lida', false)
    notifRec.set('lead_nome', leadRec.getString('nome') || '')
    notifRec.set('lead_cidade', leadRec.getString('cidade') || '')
    notifRec.set('lead_bairro', leadRec.getString('bairro') || '')
    notifRec.set('lead_telefone', leadRec.getString('telefone') || '')
    notifRec.set(
      'metadados',
      JSON.stringify({
        envelope_id: envelopeRec.id,
        clicksign_envelope_id: envelopeRec.getString('clicksign_envelope_id'),
        concluido: true,
        signatarios: nomes,
        data_conclusao: agoraIso,
      }),
    )
    $app.save(notifRec)
    console.log('[clicksign_assinaturas] Notificação de conclusão criada')
  } catch (err) {
    console.error('[clicksign_assinaturas] Erro ao criar notificação de conclusão:', err)
  }
}

// Lê a lista de signatários já notificados (JSON do envelope).
function lerNotificadas(envelopeRec) {
  var raw = envelopeRec.get('signaturas_notificadas')
  var lista = []
  if (raw) {
    if (typeof raw === 'string') {
      try {
        lista = JSON.parse(raw)
      } catch (_) {
        lista = []
      }
    } else if (Array.isArray(raw)) {
      lista = raw
    }
  }
  return lista
}

// Ponto de entrada: chamado APÓS salvar o envelope com os requisitos atualizados.
// `requisitos` = array de { nome, email, status } vindos da API Clicksign v3
// (GET /api/v3/envelopes/:id/signers, status 'sign' = já assinou / 'sign' pendente).
function notificarAssinaturasClicksign(envelopeRec, requisitos, statusNovo) {
  try {
    if (!envelopeRec || !requisitos || requisitos.length === 0) return

    var leadId = envelopeRec.getString('lead')
    if (!leadId) return
    var leadRec = null
    try {
      leadRec = $app.findRecordById('leads', leadId)
    } catch (_) {}
    if (!leadRec) return

    var notificadas = lerNotificadas(envelopeRec)
    var notificadasIds = {}
    for (var i = 0; i < notificadas.length; i++) {
      var k = (notificadas[i] && notificadas[i].key) || ''
      if (k) notificadasIds[k] = true
    }

    var agoraIso = new Date().toISOString()
    var novos = []
    var todosAssinados = true
    var totalRequisitos = 0

    for (var r = 0; r < requisitos.length; r++) {
      var req = requisitos[r]
      var nome = req.nome || 'Signatário'
      var email = (req.email || '').toLowerCase()
      var statusReq = (req.status || '').toLowerCase()
      totalRequisitos++

      // Na Clicksign v3, status 'sign' do signatário = já assinou.
      var assinado = statusReq === 'sign' || statusReq === 'signed' || statusReq === 'done'
      if (!assinado) {
        todosAssinados = false
        continue
      }

      var key = (email || nome).toLowerCase()
      if (notificadasIds[key]) continue // já avisado antes — não duplica

      novos.push({ key: key, nome: nome, quando: agoraIso })
      notificadasIds[key] = true
    }

    // Assinaturas novas → aviso individual para o dono do lead
    for (var n = 0; n < novos.length; n++) {
      notificarAssinaturaUnica(envelopeRec, leadRec, novos[n].nome, novos[n].quando)
    }

    // Todas as partes assinaram → aviso final (uma única vez)
    if (todosAssinados && totalRequisitos > 0) {
      var jaConcluido = false
      for (var c = 0; c < notificadas.length; c++) {
        if (notificadas[c] && notificadas[c].key === '__concluido__') jaConcluido = true
      }
      if (!jaConcluido) {
        var nomes = []
        for (var q = 0; q < requisitos.length; q++) {
          nomes.push(requisitos[q].nome || 'Signatário')
        }
        notificarConclusao(envelopeRec, leadRec, nomes, agoraIso)
        notificadasIds['__concluido__'] = true
      }
    }

    // Persistir o delta (mesmo sem assinatura nova, grava flag de conclusão)
    if (novos.length > 0 || notificadasIds['__concluido__']) {
      var listaParaSalvar = []
      var jaVistos = {}
      var fontes = notificadas
      for (var s = 0; s < fontes.length; s++) {
        var item = fontes[s]
        var kk = (item && item.key) || ''
        if (kk && !jaVistos[kk]) {
          jaVistos[kk] = true
          listaParaSalvar.push({ key: kk, nome: item.nome || kk, quando: item.quando || '' })
        }
      }
      for (var t = 0; t < novos.length; t++) {
        var nn = novos[t]
        if (!jaVistos[nn.key]) {
          jaVistos[nn.key] = true
          listaParaSalvar.push({ key: nn.key, nome: nn.nome, quando: nn.quando })
        }
      }
      if (notificadasIds['__concluido__']) {
        listaParaSalvar.push({ key: '__concluido__', nome: 'Concluído', quando: agoraIso })
      }
      envelopeRec.set('signaturas_notificadas', JSON.stringify(listaParaSalvar))
      try {
        $app.save(envelopeRec)
      } catch (saveErr) {
        console.error('[clicksign_assinaturas] Erro ao salvar signaturas_notificadas:', saveErr)
      }
    }
  } catch (err) {
    console.error('[clicksign_assinaturas] Erro inesperado:', err)
  }
}
