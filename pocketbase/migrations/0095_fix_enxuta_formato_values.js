// Reparo da v0.0.237: a migration 0094 foi marcada como aplicada, mas os selects
// `propostas.formato` e `configuracoes_app.modelo_proposta_padrao` continuavam com
// apenas { classica, story } — o PocketBase recusava o valor "enxuta" enviando
// "validation_invalid_value". Esta migration completa as opções (idempotente).
migrate(
  (app) => {
    // propostas.formato
    const propostas = app.findCollectionByNameOrId('propostas')
    const formato = propostas.fields.getByName('formato')
    if (!formato) {
      throw new Error("campo 'formato' não encontrado em propostas")
    }
    const valoresFormato = formato.values ? formato.values.slice() : []
    ;['classica', 'enxuta', 'story'].forEach((v) => {
      if (valoresFormato.indexOf(v) === -1) {
        valoresFormato.push(v)
      }
    })
    formato.values = valoresFormato
    app.save(propostas)

    // configuracoes_app.modelo_proposta_padrao
    const configs = app.findCollectionByNameOrId('configuracoes_app')
    const padrao = configs.fields.getByName('modelo_proposta_padrao')
    if (!padrao) {
      throw new Error("campo 'modelo_proposta_padrao' não encontrado em configuracoes_app")
    }
    const valoresPadrao = padrao.values ? padrao.values.slice() : []
    ;['classica', 'enxuta', 'story'].forEach((v) => {
      if (valoresPadrao.indexOf(v) === -1) {
        valoresPadrao.push(v)
      }
    })
    padrao.values = valoresPadrao
    app.save(configs)
  },
  (app) => {
    // down: remove "enxuta" (não afeta dados existentes, o valor não pode estar em uso
    // quando o deploy rodar o down)
    const propostas = app.findCollectionByNameOrId('propostas')
    const formato = propostas.fields.getByName('formato')
    if (formato && formato.values) {
      formato.values = formato.values.filter((v) => v !== 'enxuta')
      app.save(propostas)
    }
    const configs = app.findCollectionByNameOrId('configuracoes_app')
    const padrao = configs.fields.getByName('modelo_proposta_padrao')
    if (padrao && padrao.values) {
      padrao.values = padrao.values.filter((v) => v !== 'enxuta')
      app.save(configs)
    }
  },
)
