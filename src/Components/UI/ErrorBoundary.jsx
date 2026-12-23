import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    console.error('[LOOP ErrorBoundary]:', error?.message || error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role='alert'
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            backgroundColor: 'var(--bg, #000)',
            color: 'var(--text, #f5f5f7)'
          }}
        >
          <div
            style={{
              maxWidth: '420px',
              width: '100%',
              padding: '1.5rem',
              borderRadius: '16px',
              background: 'var(--surface, #121214)',
              border: '1px solid var(--border, rgba(255,255,255,0.1))',
              textAlign: 'center'
            }}
          >
            <h2 style={{ margin: '0 0 0.5rem' }}>Algo salió mal en LOOP</h2>
            <p style={{ margin: '0 0 1.25rem', color: 'var(--text-muted, #8e8e93)', fontSize: '0.9rem' }}>
              Ocurrió un error inesperado al renderizar esta vista. Podés recargar la página para continuar.
            </p>
            <button
              type='button'
              onClick={() => window.location.reload()}
              style={{
                padding: '0.6rem 1.2rem',
                borderRadius: '999px',
                border: 'none',
                background: 'var(--primary, #8b5cf6)',
                color: '#fff',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Recargar LOOP
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
