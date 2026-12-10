// Hook to trigger idempotent seed on server bootstrap / first request if records don't exist yet
routerAdd('GET', '/backend/v1/health', (e) => {
  return e.json(200, { status: 'ok' })
})

onBootstrap((e) => {
  e.next()
  try {
    // Credenciais do administrador vêm de variáveis de ambiente (nunca fixas no código).
    // Sem ADMIN_EMAIL e ADMIN_PASSWORD definidas, nenhuma conta é criada.
    let adminEmail = ''
    let adminPassword = ''
    try {
      adminEmail = ($os.getenv('ADMIN_EMAIL') || '').trim()
      adminPassword = ($os.getenv('ADMIN_PASSWORD') || '').trim()
    } catch (_) {}

    if (adminEmail && adminPassword) {
      const usersCol = $app.findCollectionByNameOrId('_pb_users_auth_')
      let adminRecord = null
      try {
        adminRecord = $app.findAuthRecordByEmail('_pb_users_auth_', adminEmail)
      } catch (_) {
        adminRecord = null
      }

      if (adminRecord) {
        if (adminRecord.getString('role') !== 'Admin') {
          adminRecord.set('role', 'Admin')
          $app.save(adminRecord)
        }
      } else {
        const rec = new Record(usersCol)
        rec.setEmail(adminEmail)
        rec.setPassword(adminPassword)
        rec.setVerified(true)
        rec.set('name', 'Administrador')
        rec.set('role', 'Admin')
        $app.save(rec)
      }
    }

    // Nota: Kits de exemplo e convidado vendedor.demo foram permanentemente removidos
    // e NÃO são recriados no bootstrap para permitir exclusão definitiva pelo usuário.
    // Leads de exemplo também permanecem desativados.
  } catch (err) {
    console.error('Bootstrap seed error:', err)
  }
})
