import './AppFooter.css'

const AUTHOR_LINKEDIN_URL = 'https://www.linkedin.com/in/luz-moscardi-7349b7209'

export default function AppFooter({ className = '' }) {
  return (
    <footer className={`app-footer${className ? ` ${className}` : ''}`}>
      <p className='app-footer__text'>
        © 2026 LOOP · Diseñado y desarrollado por{' '}
        <a
          href={AUTHOR_LINKEDIN_URL}
          target='_blank'
          rel='noopener noreferrer'
          className='app-footer__link'
        >
          Luz Moscardi
        </a>
      </p>
    </footer>
  )
}
