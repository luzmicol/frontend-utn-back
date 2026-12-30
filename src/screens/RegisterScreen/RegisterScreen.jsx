import { useState } from 'react'
import { Link } from 'react-router-dom'
import useForm from '../../hooks/useForm'
import useRequest from '../../hooks/useRequest'
import { register } from '../../services/authService'
import AuthLayout from '../../Components/AuthLayout/AuthLayout'
import Alert from '../../Components/Alert/Alert'
import { Form, FormField, FormButton } from '../../Components/Form/Form'

function calculateClientAge(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const birth = new Date(year, month - 1, day)
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return null
  const now = new Date()
  if (birth.getTime() > now.getTime()) return -1
  let age = now.getFullYear() - year
  const monthDiff = now.getMonth() - (month - 1)
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < day)) age -= 1
  return age
}

function RegisterScreen() {
  const initial_state = { name: '', email: '', birthDate: '', password: '', confirmPassword: '' }
  const { formState, handleChangeInput } = useForm(initial_state)
  const { loading, response, error, sendRequest } = useRequest()
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [underageBlocked, setUnderageBlocked] = useState(false)
  const [validationError, setValidationError] = useState(null)

  function handleFieldChange(event) {
    if (validationError) setValidationError(null)
    handleChangeInput(event)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const name = formState.name.trim()
    const email = formState.email.trim()
    const birthDate = formState.birthDate
    const password = formState.password
    const confirmPassword = formState.confirmPassword

    if (!name || !email || !birthDate || !password || !confirmPassword) {
      setValidationError('Completá todos los campos obligatorios para registrarte.')
      return
    }

    const age = calculateClientAge(birthDate)
    if (age === null || age < 0 || age > 120) {
      setValidationError('Ingresá una fecha de nacimiento válida (no puede ser futura).')
      return
    }
    if (age < 16) {
      setUnderageBlocked(true)
      return
    }

    if (password.length < 8) {
      setValidationError('La contraseña debe tener al menos 8 caracteres.')
      return
    }

    if (password !== confirmPassword) {
      setValidationError('Las contraseñas no coinciden.')
      return
    }

    if (!acceptedTerms) {
      setValidationError('Debés aceptar las Bases y Condiciones, la Política de Privacidad y las Normas de Comunidad.')
      return
    }

    setValidationError(null)
    sendRequest(
      () => register(name, email, password, true, birthDate)
    )
  }

  if (underageBlocked) {
    return (
      <AuthLayout title='LOOP'>
        <div
          style={{
            textAlign: 'center',
            padding: '1.25rem 0.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
            alignItems: 'center'
          }}
        >
          <span
            style={{
              fontSize: '0.78rem',
              letterSpacing: '0.08em',
              fontWeight: 700,
              color: 'var(--primary-soft, #a78bfa)',
              background: 'var(--primary-halo, rgba(139,92,246,0.16))',
              border: '1px solid rgba(139,92,246,0.35)',
              borderRadius: '999px',
              padding: '0.35rem 0.9rem'
            }}
          >
            GO PLAY OUTSIDE THE PHONE 🌱
          </span>
          <h2 style={{ margin: 0, fontSize: '1.35rem', color: 'var(--text)' }}>
            Hay vida más allá de la pantalla.
          </h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.93rem', lineHeight: 1.55 }}>
            Todavía no tenés 16 años para entrar a LOOP. Salí, explorá y disfrutá un rato. Te esperamos cuando llegue tu momento.
          </p>
          <p style={{ margin: '0.5rem 0 0', fontWeight: 600, color: 'var(--primary-soft)', fontSize: '0.88rem' }}>
            LOOP · See you soon.
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title='Crear cuenta'
      footer={
        <span>
          ¿Ya tenés una cuenta? <Link to='/login'>Iniciar sesión</Link>
        </span>
      }
    >
      <Form onSubmit={handleSubmit}>
        <FormField
          label='Nombre'
          name='name'
          type='text'
          placeholder='Nombre'
          autoComplete='name'
          value={formState.name}
          onChange={handleFieldChange}
          required
        />
        <FormField
          label='Correo electrónico'
          name='email'
          type='email'
          placeholder='Correo electrónico'
          autoComplete='email'
          value={formState.email}
          onChange={handleFieldChange}
          required
        />
        <FormField
          label='Fecha de nacimiento (mínimo 16 años)'
          name='birthDate'
          type='date'
          value={formState.birthDate}
          onChange={handleFieldChange}
          required
        />
        <FormField
          label='Contraseña'
          name='password'
          type='password'
          placeholder='Contraseña'
          autoComplete='new-password'
          value={formState.password}
          onChange={handleFieldChange}
          required
        />
        <FormField
          label='Repetir contraseña'
          name='confirmPassword'
          type='password'
          placeholder='Repetir contraseña'
          autoComplete='new-password'
          value={formState.confirmPassword}
          onChange={handleFieldChange}
          required
        />
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-muted)', cursor: 'pointer', lineHeight: 1.45 }}>
          <input
            type='checkbox'
            checked={acceptedTerms}
            onChange={(e) => {
              if (validationError) setValidationError(null)
              setAcceptedTerms(e.target.checked)
            }}
            style={{ marginTop: '0.2rem', accentColor: 'var(--primary)' }}
          />
          <span>
            Acepto las <Link to='/legal/terms' target='_blank' rel='noreferrer'>Bases y Condiciones</Link>, la{' '}
            <Link to='/legal/privacy' target='_blank' rel='noreferrer'>Política de Privacidad</Link> y las{' '}
            <Link to='/legal/guidelines' target='_blank' rel='noreferrer'>Normas de Comunidad</Link> de LOOP.
          </span>
        </label>
        <FormButton loading={loading}>Registrarse</FormButton>
        {validationError && <Alert variant='error'>{validationError}</Alert>}
        {!validationError && error && !loading && (
          <Alert variant='error'>
            <div>{error}</div>
            {String(error).toLowerCase().includes('verificac') && (
              <Link className='alert__action' to='/resend-email-verification'>
                Reenviar correo de verificación
              </Link>
            )}
          </Alert>
        )}
        {response && !loading && (
          response.data?.verification_email_sent === false ? (
            <Alert variant='error'>
              <div>
                Tu cuenta fue creada y quedó pendiente de verificación, pero ocurrió un error al enviar el correo.
              </div>
              <Link className='alert__action' to='/resend-email-verification'>
                Reenviar correo de verificación
              </Link>
            </Alert>
          ) : (
            <Alert variant='success'>
              <div>
                Registro exitoso. Verificá tu correo electrónico para activar tu cuenta. Revisá tu bandeja de entrada y también Spam o Correo no deseado.
              </div>
              <Link className='alert__action' to='/resend-email-verification'>
                Solicitar otro correo de verificación
              </Link>
            </Alert>
          )
        )}
      </Form>
    </AuthLayout>
  )
}

export default RegisterScreen
