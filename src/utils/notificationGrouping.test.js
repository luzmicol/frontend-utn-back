import test from 'node:test'
import assert from 'node:assert/strict'
import { groupNotifications } from './notificationGrouping.js'

test('notificationGrouping: agrupa likes de una misma publicacion sin mezclar publicaciones distintas', () => {
  const list = [
    { _id: 'n1', tipo: 'like', leida: false, fk_id_publicacion: 'p1', fk_id_emisor: { _id: 'u1', nombre: 'Mateo' } },
    { _id: 'n2', tipo: 'like', leida: true, fk_id_publicacion: 'p1', fk_id_emisor: { _id: 'u2', nombre: 'Sofía' } },
    { _id: 'n3', tipo: 'like', leida: true, fk_id_publicacion: 'p1', fk_id_emisor: { _id: 'u3', nombre: 'Lucas' } },
    { _id: 'n4', tipo: 'like', leida: true, fk_id_publicacion: 'p2', fk_id_emisor: { _id: 'u4', nombre: 'Ana' } }
  ]

  const grouped = groupNotifications(list)
  assert.equal(grouped.length, 2)

  // Primer grupo: 3 likes en p1, conserva unread=true porque n1 no fue leida
  assert.equal(grouped[0].isGroup, true)
  assert.equal(grouped[0].count, 3)
  assert.equal(grouped[0].unread, true)
  assert.equal(grouped[0].postId, 'p1')
  assert.equal(grouped[0].description.lead, 'Mateo y 2 personas más')

  // Segundo item: like individual en p2 (no mezclado con p1)
  assert.equal(grouped[1].isGroup, false)
  assert.equal(grouped[1].postId, 'p2')
  assert.equal(grouped[1].unread, false)
})

test('notificationGrouping: agrupa seguidores y nunca agrupa moderacion ni mensajes', () => {
  const list = [
    { _id: 'm1', tipo: 'moderation_warning', leida: false, titulo: 'Aviso', mensaje: 'Detalle 1' },
    { _id: 'm2', tipo: 'moderation_warning', leida: false, titulo: 'Aviso 2', mensaje: 'Detalle 2' },
    { _id: 'msg1', tipo: 'message', leida: false, fk_id_conversacion: 'c1', fk_id_emisor: { _id: 'u1', nombre: 'Mateo' } },
    { _id: 'msg2', tipo: 'message', leida: false, fk_id_conversacion: 'c1', fk_id_emisor: { _id: 'u1', nombre: 'Mateo' } },
    { _id: 'f1', tipo: 'follow', leida: true, fk_id_emisor: { _id: 'u1', nombre: 'Mateo' } },
    { _id: 'f2', tipo: 'follow', leida: true, fk_id_emisor: { _id: 'u2', nombre: 'Sofía' } }
  ]

  const grouped = groupNotifications(list)
  // 2 moderacion individuales + 2 mensajes individuales + 1 grupo de follows = 5 entradas
  assert.equal(grouped.length, 5)
  assert.equal(grouped[0].isGroup, false)
  assert.equal(grouped[1].isGroup, false)
  assert.equal(grouped[2].isGroup, false)
  assert.equal(grouped[3].isGroup, false)

  const followGroup = grouped[4]
  assert.equal(followGroup.isGroup, true)
  assert.equal(followGroup.count, 2)
  assert.equal(followGroup.description.lead, 'Mateo y Sofía')
  assert.equal(followGroup.description.action, 'comenzaron a seguirte')
})
