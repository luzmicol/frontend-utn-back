import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  POST_CARD_INTERACTIVE_SELECTOR,
  shouldOpenPostViewerFromTarget,
  stopCardEventPropagation
} from './postCardInteraction.js'

function createMockTarget({ matches = [] } = {}) {
  const matchedSet = new Set(matches)
  return {
    nodeType: 1,
    closest(selector) {
      const tokens = selector.split(',').map((s) => s.trim())
      return tokens.some((t) => matchedSet.has(t)) ? {} : null
    }
  }
}

test('PostCard: tocar Like o la barra de interacciones NO abre el detalle de la publicacion', () => {
  const likeButton = createMockTarget({ matches: ['button', '.post-card__action-pill'] })
  const likeIconInsideInteractions = createMockTarget({ matches: ['.post-card__interactions'] })
  const textNodeInsideLike = { nodeType: 3, parentElement: likeButton }

  assert.equal(shouldOpenPostViewerFromTarget(likeButton), false)
  assert.equal(shouldOpenPostViewerFromTarget(likeIconInsideInteractions), false)
  assert.equal(shouldOpenPostViewerFromTarget(textNodeInsideLike), false)
})

test('PostCard: Comentarios, Repost, Guardar, menu de opciones y confirmacion NO navegan accidentalmente', () => {
  const controls = [
    createMockTarget({ matches: ['button', '.post-card__action-pill'] }),
    createMockTarget({ matches: ['.post-card__menu-wrap'] }),
    createMockTarget({ matches: ['[role="menu"]'] }),
    createMockTarget({ matches: ['[role="menuitem"]'] }),
    createMockTarget({ matches: ['.post-card__confirm'] }),
    createMockTarget({ matches: ['.comment-section'] }),
    createMockTarget({ matches: ['a'] }),
    createMockTarget({ matches: ['video'] })
  ]

  for (const control of controls) {
    assert.equal(shouldOpenPostViewerFromTarget(control), false)
  }
  assert.equal(POST_CARD_INTERACTIVE_SELECTOR.includes('.post-card__interactions'), true)
})

test('PostCard: click sobre el area normal de la publicacion sigue abriendo el visor', () => {
  const postText = createMockTarget({ matches: ['p', '.post-card__content'] })
  const postImage = createMockTarget({ matches: ['img', '.post-card__image'] })
  const cardSurface = createMockTarget({ matches: ['article', '.post-card'] })

  assert.equal(shouldOpenPostViewerFromTarget(postText), true)
  assert.equal(shouldOpenPostViewerFromTarget(postImage), true)
  assert.equal(shouldOpenPostViewerFromTarget(cardSurface), true)
})

test('stopCardEventPropagation detiene el bubbling sin llamar preventDefault', () => {
  let stopped = false
  let prevented = false
  stopCardEventPropagation({
    stopPropagation() {
      stopped = true
    },
    preventDefault() {
      prevented = true
    }
  })
  assert.equal(stopped, true)
  assert.equal(prevented, false)
})

test('LikeButton, RepostButton y BookmarkButton detienen propagacion, evitan duplicados con ref sincronica y no usan disabled nativo', () => {
  const srcRoot = resolve(import.meta.dirname, '..')
  for (const file of [
    'Components/Post/LikeButton.jsx',
    'Components/Post/RepostButton.jsx',
    'Components/Post/BookmarkButton.jsx'
  ]) {
    const code = readFileSync(resolve(srcRoot, file), 'utf8')
    assert.equal(code.includes('event?.stopPropagation?.()'), true, `${file} debe detener propagacion`)
    assert.equal(code.includes('busyRef.current'), true, `${file} debe proteger duplicados con busyRef`)
    assert.equal(code.includes('aria-disabled={busy}'), true, `${file} debe usar aria-disabled en lugar de disabled nativo`)
    assert.equal(/\sdisabled=\{busy\}/.test(code), false, `${file} no debe usar disabled nativo que retargetea clicks en Android`)
  }

  const postCardCode = readFileSync(resolve(srcRoot, 'Components/Post/PostCard.jsx'), 'utf8')
  assert.equal(
    postCardCode.includes("<footer className='post-card__interactions' onClick={stopCardEventPropagation}>"),
    true
  )
})

test('ScrollToTopButton: sube su posicion en movil respetando safe-area y mantiene intacta la posicion de escritorio', () => {
  const srcRoot = resolve(import.meta.dirname, '..')
  const css = readFileSync(resolve(srcRoot, 'Components/UI/ScrollToTopButton.css'), 'utf8')

  // Posicion de escritorio intacta
  assert.equal(css.includes('right: 24px;'), true)
  assert.equal(css.includes('bottom: 26px;'), true)

  // Posicion movil elevada sobre el footer y respetando safe-area
  const mobileBlockMatch = css.match(/@media\s*\(max-width:\s*767px\)\s*\{[\s\S]*?\n\}/)
  assert.ok(mobileBlockMatch, 'Debe existir bloque @media (max-width: 767px)')
  const mobileBlock = mobileBlockMatch[0]
  assert.equal(mobileBlock.includes('env(safe-area-inset-bottom'), true)
  assert.equal(mobileBlock.includes('var(--mobile-nav-height, 64px)'), true)
  assert.equal(mobileBlock.includes('+ 60px'), true)
})
