const POST_GROUPABLE_TYPES = new Set(['like', 'comment', 'repost', 'mention'])

function extractId(value) {
  if (!value) return null
  if (typeof value === 'object') return value._id ? String(value._id) : null
  return String(value)
}

function getGroupKey(notif) {
  if (!notif || !notif.tipo) return null
  const tipo = String(notif.tipo)
  // Nunca agrupar notificaciones de moderacion/seguridad ni mensajes directos
  if (tipo.startsWith('moderation_') || tipo === 'message') return null

  if (tipo === 'follow') {
    return 'follow:all'
  }

  if (POST_GROUPABLE_TYPES.has(tipo)) {
    const postId = extractId(notif.fk_id_publicacion)
    if (!postId) return null
    return `${tipo}:post:${postId}`
  }

  return null
}

function buildGroupDescription(tipo, actors, totalCount) {
  const uniqueNames = actors.map((a) => a.nombre || 'Usuario')
  const first = uniqueNames[0] || 'Alguien'
  const second = uniqueNames[1]
  const othersCount = Math.max(0, totalCount - 1)

  const pluralVerb = {
    like: 'les gustó tu publicación',
    comment: 'comentaron tu publicación',
    repost: 'repostearon tu publicación',
    mention: 'te mencionaron en una publicación',
    follow: 'comenzaron a seguirte'
  }[tipo] || 'interactuaron contigo'

  if (totalCount <= 1) {
    return null
  }

  if (totalCount === 2 && second && second !== first) {
    return {
      lead: `${first} y ${second}`,
      action: pluralVerb
    }
  }

  const label = othersCount === 1 ? '1 persona más' : `${othersCount} personas más`
  return {
    lead: `${first} y ${label}`,
    action: pluralVerb
  }
}

/**
 * Agrupa notificaciones repetidas o relacionadas de forma segura:
 * - Nunca agrupa moderacion/seguridad ni mensajes directos.
 * - Nunca mezcla publicaciones distintas.
 * - Conserva estado unread si al menos una notificacion del grupo no fue leida.
 * - Mantiene el orden cronologico de la notificacion mas reciente de cada grupo.
 */
export function groupNotifications(notifications) {
  if (!Array.isArray(notifications) || notifications.length === 0) {
    return []
  }

  const result = []
  const groupIndexByKey = new Map()

  for (const notif of notifications) {
    const key = getGroupKey(notif)
    if (!key) {
      result.push({
        id: String(notif._id),
        isGroup: false,
        tipo: notif.tipo,
        items: [notif],
        latest: notif,
        actors: notif.fk_id_emisor && typeof notif.fk_id_emisor === 'object' ? [notif.fk_id_emisor] : [],
        count: 1,
        unread: !notif.leida,
        postId: extractId(notif.fk_id_publicacion)
      })
      continue
    }

    if (groupIndexByKey.has(key)) {
      const idx = groupIndexByKey.get(key)
      const entry = result[idx]
      entry.items.push(notif)
      entry.count = entry.items.length
      if (!notif.leida) entry.unread = true

      const actorObj = notif.fk_id_emisor && typeof notif.fk_id_emisor === 'object' ? notif.fk_id_emisor : null
      const actorId = extractId(notif.fk_id_emisor)
      if (actorObj && actorId && !entry.actors.some((a) => String(a._id) === actorId)) {
        entry.actors.push(actorObj)
      }
      entry.isGroup = entry.items.length > 1
    } else {
      const actorObj = notif.fk_id_emisor && typeof notif.fk_id_emisor === 'object' ? notif.fk_id_emisor : null
      const entry = {
        id: key,
        isGroup: false,
        tipo: notif.tipo,
        items: [notif],
        latest: notif,
        actors: actorObj ? [actorObj] : [],
        count: 1,
        unread: !notif.leida,
        postId: extractId(notif.fk_id_publicacion)
      }
      groupIndexByKey.set(key, result.length)
      result.push(entry)
    }
  }

  return result.map((entry) => {
    if (!entry.isGroup) {
      return {
        ...entry,
        id: String(entry.latest._id),
        description: null
      }
    }
    return {
      ...entry,
      description: buildGroupDescription(entry.tipo, entry.actors, entry.count)
    }
  })
}
