import { useEffect, useRef } from 'react'
import { LogOut, X } from 'lucide-react'
import './LogoutConfirmModal.css'

export default function LogoutConfirmModal({ isOpen, onCancel, onConfirm }) {
  const cancelBtnRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    const prevFocused = document.activeElement
    cancelBtnRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus()
      }
    }
  }, [isOpen, onCancel])

  if (!isOpen) return null

  return (
    <div
      className='logout-modal__overlay'
      onClick={onCancel}
      role='presentation'
    >
      <div
        className='logout-modal__dialog'
        role='dialog'
        aria-modal='true'
        aria-labelledby='logout-modal-title'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='logout-modal__header'>
          <span className='logout-modal__icon' aria-hidden='true'>
            <LogOut size={18} />
          </span>
          <button
            type='button'
            className='logout-modal__close'
            onClick={onCancel}
            aria-label='Cerrar diálogo'
          >
            <X size={18} />
          </button>
        </div>

        <h2 id='logout-modal-title' className='logout-modal__title'>
          ¿Cerrar sesión?
        </h2>
        <p className='logout-modal__text'>
          Vas a salir de tu cuenta en LOOP y tendrás que volver a iniciar sesión para continuar.
        </p>

        <div className='logout-modal__actions'>
          <button
            ref={cancelBtnRef}
            type='button'
            className='logout-modal__btn logout-modal__btn--ghost'
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type='button'
            className='logout-modal__btn logout-modal__btn--danger'
            onClick={onConfirm}
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  )
}
