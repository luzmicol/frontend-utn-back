import { useState } from 'react'
import { Link } from 'react-router-dom'
import useForm from '../../hooks/useForm'
import useRequest from '../../hooks/useRequest'
import { register } from '../../services/authService'
import AuthLayout from '../../Components/AuthLayout/AuthLayout'
import Alert from '../../Components/Alert/Alert'
import './RegisterScreen.css'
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
      <main className='age-gate' aria-labelledby='age-gate-title'>
        <section className='age-gate__card'>
          <img
            src='/loop-wordmark.png'
            alt=''
            aria-hidden='true'
            className='age-gate__logo'
          />
          <h1 id='age-gate-title' className='age-gate__title'>
            Hay vida más allá de la pantalla.
          </h1>
          <p className='age-gate__message'>
            Para crear una cuenta en LOOP necesitás tener al menos 16 años. Te esperamos cuando llegue tu momento.
          </p>
        </section>
      </main>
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
