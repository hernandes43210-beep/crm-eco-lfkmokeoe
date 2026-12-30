// 0097: notificação de assinaturas Clicksign no sino do CRM (v0.0.256)
// 1. Campo JSON 'signaturas_notificadas' em assinaturas_envelopes — registra quais
//    signatários já geraram aviso no CRM (delta entre verificações de status).
// 2. Valor 'assinatura' no select 'notificacoes.tipo' — avisos de assinatura do sino.
// Idempotente.
migrate(
  (app) => {
    const envelopes = app.findCollectionByNameOrId('assinaturas_envelopes')
    if (!envelopes.fields.getByName('signaturas_notificadas')) {
      envelopes.fields.add(new JSONField({ name: 'signaturas_notificadas', maxSize: 100000 }))
      app.save(envelopes)
    }

    const notificacoes = app.findCollectionByNameOrId('notificacoes')
    const tipo = notificacoes.fields.getByName('tipo')
    if (!tipo) {
      throw new Error("campo 'tipo' não encontrado em notificacoes")
    }
    const valores = tipo.values ? tipo.values.slice() : []
    if (valores.indexOf('assinatura') === -1) {
      valores.push('assinatura')
      tipo.values = valores
      app.save(notificacoes)
    }
  },
  (app) => {
    const notificacoes = app.findCollectionByNameOrId('notificacoes')
    const tipo = notificacoes.fields.getByName('tipo')
    if (tipo && tipo.values) {
      tipo.values = tipo.values.filter((v) => v !== 'assinatura')
      app.save(notificacoes)
    }
    const envelopes = app.findCollectionByNameOrId('assinaturas_envelopes')
    if (envelopes.fields.getByName('signaturas_notificadas')) {
      envelopes.fields.removeByName('signaturas_notificadas')
      app.save(envelopes)
    }
  },
)
