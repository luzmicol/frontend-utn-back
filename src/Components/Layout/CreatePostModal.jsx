import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import PostComposer from '../Post/PostComposer'
import './CreatePostModal.css'

/**
 * Modal Crystal UI reutilizable que envuelve PostComposer sin cambiar la ruta
 * ni el historial de navegacion. Al cerrar, el usuario permanece en su pantalla actual.
 */
export default function CreatePostModal({ isOpen, onClose, onPostCreated }) {
  const closeBtnRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return undefined
    const prevFocused = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus()
      }
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className='create-post-modal__overlay'
      onClick={onClose}
      role='presentation'
    >
      <div
        className='create-post-modal__dialog'
        role='dialog'
        aria-modal='true'
        aria-labelledby='create-post-modal-title'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='create-post-modal__header'>
          <h2 id='create-post-modal-title' className='create-post-modal__title'>
            Crear publicación
          </h2>
          <button
            ref={closeBtnRef}
            type='button'
            className='create-post-modal__close'
            onClick={onClose}
            aria-label='Cerrar compositor'
          >
            <X size={18} />
          </button>
        </div>

        <div className='create-post-modal__body'>
          <PostComposer
            onPostCreated={(newPost) => {
              onPostCreated?.(newPost)
              onClose()
            }}
          />
        </div>
      </div>
    </div>
  )
}
