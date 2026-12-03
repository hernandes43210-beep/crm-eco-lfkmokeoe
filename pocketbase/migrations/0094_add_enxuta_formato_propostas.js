// Adiciona a opção 'enxuta' aos selects de modelo de proposta:
// - propostas.formato (select: story | classica | enxuta)
// - configuracoes_app.modelo_proposta_padrao (select: classica | story | enxuta)
// Idempotente: só altera o campo quando 'enxuta' ainda não está entre os valores.
migrate(
  (app) => {
    // 1) propostas.formato
    try {
      const col = app.findCollectionByNameOrId('propostas')
      const field = col.fields.getByName('formato')
      if (field && field.type === 'select') {
        const valores = field.values || []
        if (!valores.includes('enxuta')) {
          field.values = [...valores, 'enxuta']
          app.save(col)
        }
      }
    } catch (e) {
      console.log('migration 0094: erro em propostas.formato: ' + e)
    }

    // 2) configuracoes_app.modelo_proposta_padrao
    try {
      const colCfg = app.findCollectionByNameOrId('configuracoes_app')
      const fieldCfg = colCfg.fields.getByName('modelo_proposta_padrao')
      if (fieldCfg && fieldCfg.type === 'select') {
        const valoresCfg = fieldCfg.values || []
        if (!valoresCfg.includes('enxuta')) {
          fieldCfg.values = [...valoresCfg, 'enxuta']
          app.save(colCfg)
        }
      }
    } catch (e) {
      console.log('migration 0094: erro em configuracoes_app.modelo_proposta_padrao: ' + e)
    }
  },
  (app) => {
    // Down: apenas remove 'enxuta' de volta (dados existentes em 'enxuta' voltam a falhar
    // validação de select, mas nenhuma linha é apagada).
    try {
      const col = app.findCollectionByNameOrId('propostas')
      const field = col.fields.getByName('formato')
      if (field && field.type === 'select') {
        field.values = (field.values || []).filter((v) => v !== 'enxuta')
        app.save(col)
      }
    } catch (_) {}

    try {
      const colCfg = app.findCollectionByNameOrId('configuracoes_app')
      const fieldCfg = colCfg.fields.getByName('modelo_proposta_padrao')
      if (fieldCfg && fieldCfg.type === 'select') {
        fieldCfg.values = (fieldCfg.values || []).filter((v) => v !== 'enxuta')
        app.save(colCfg)
      }
    } catch (_) {}
  },
)
