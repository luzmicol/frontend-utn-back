import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import './LegalScreen.css'

const DOCS = {
  terms: {
    title: 'Bases y Condiciones de Uso',
    version: '1.0.0 (Borrador sujeto a revisión legal)',
    sections: [
      {
        heading: '1. Objeto y alcance',
        body: 'LOOP es una plataforma social que permite a los usuarios registrados crear perfiles, publicar contenido multimedia, participar en comunidades, interactuar con otros miembros y comunicarse mediante mensajería.'
      },
      {
        heading: '2. Registro, cuenta y edad mínima',
        body: 'Para utilizar LOOP es necesario registrar una cuenta con correo electrónico válido y verificarlo. La edad mínima de acceso y el procedimiento de verificación de edad están sujetos a definición legal/producto previa al lanzamiento público masivo.'
      },
      {
        heading: '3. Responsabilidades del usuario',
        body: 'Cada persona es responsable del contenido que publica, comparte o envía en LOOP, así como de mantener la confidencialidad de sus credenciales de acceso.'
      },
      {
        heading: '4. Moderación, denuncias, sanciones y apelaciones',
        body: 'LOOP cuenta con un sistema de Trust & Safety para recibir denuncias, investigar incidentes y aplicar medidas progresivas (advertencias, restricciones temporales, suspensiones temporales o permanentes). Las personas sancionadas pueden presentar apelaciones para revisión independiente.'
      },
      {
        heading: '5. Modificaciones',
        body: 'LOOP podrá actualizar estas Bases y Condiciones. Cuando existan cambios sustanciales, se registrará una nueva versión y se solicitará la aceptación correspondiente.'
      }
    ]
  },
  privacy: {
    title: 'Política de Privacidad',
    version: '1.0.0 (Borrador sujeto a revisión legal — Ref. Ley 25.326 Argentina)',
    sections: [
      {
        heading: '1. Datos que recopila y procesa LOOP',
        body: 'LOOP almacena únicamente los datos necesarios para operar la plataforma: nombre, nombre de usuario, correo electrónico, contraseña cifrada (bcrypt), avatar, biografía, publicaciones, comentarios, comunidades, relaciones de seguimiento/bloqueo, mensajes, denuncias, sanciones y registros de auditoría administrativa.'
      },
      {
        heading: '2. Proveedores técnicos de infraestructura',
        body: 'Los datos y archivos multimedia se procesan mediante la infraestructura técnica de la aplicación (MongoDB Atlas para base de datos, Vercel Blob y Cloudinary para archivos multimedia, Upstash Redis para caché/rate limiting y servicio SMTP para correos transaccionales).'
      },
      {
        heading: '3. Acceso a mensajes privados',
        body: 'Las conversaciones privadas no son explorables de forma general. El acceso administrativo está restringido exclusivamente a mensajes concretamente denunciados, con permiso específico y registro obligatorio en el historial de auditoría.'
      },
      {
        heading: '4. Conservación, derechos y eliminación',
        body: 'Conforme a los principios de la Ley 25.326 de Protección de Datos Personales (Argentina), los titulares pueden solicitar acceso, rectificación o supresión de sus datos. Las cuentas no verificadas abandonadas se eliminan periódicamente de forma controlada; la política definitiva de baja autogestionada y conservación legal se definirá junto al responsable del tratamiento antes del lanzamiento público.'
      }
    ]
  },
  guidelines: {
    title: 'Normas de Comunidad',
    version: '1.0.0 (Borrador sujeto a revisión legal)',
    sections: [
      {
        heading: '1. Convivencia respetuosa',
        body: 'LOOP busca ser un espacio seguro y respetuoso. No se toleran el acoso, bullying, amenazas, discurso de odio, discriminación ni hostigamiento coordinado.'
      },
      {
        heading: '2. Contenido prohibido',
        body: 'Está estrictamente prohibido publicar contenido ilegal, material que ponga en riesgo la seguridad de menores, contenido sexual no consentido o inapropiado, violencia gráfica, doxxing (exposición de datos privados) o suplantación de identidad.'
      },
      {
        heading: '3. Spam y autenticidad',
        body: 'No se permite el spam masivo, estafas, publicidad engañosa, automatización abusiva ni creación de cuentas falsas para evadir sanciones.'
      },
      {
        heading: '4. Cumplimiento y apelaciones',
        body: 'Cualquier persona puede denunciar contenido o conductas desde el botón de reporte. El equipo de moderación evalúa cada caso y aplica sanciones proporcionales, garantizando la posibilidad de apelar.'
      }
    ]
  }
}

export default function LegalScreen({ docType = 'terms' }) {
  const doc = DOCS[docType] || DOCS.terms

  return (
    <div className='legal-page'>
      <div className='legal-shell'>
        <div className='legal-topbar'>
          <Link to='/' className='legal-back'>
            <ArrowLeft size={16} /> Volver a LOOP
          </Link>
          <nav className='legal-tabs' aria-label='Documentos legales'>
            <Link to='/legal/terms' className={`legal-tab${docType === 'terms' ? ' legal-tab--active' : ''}`}>Bases y Condiciones</Link>
            <Link to='/legal/privacy' className={`legal-tab${docType === 'privacy' ? ' legal-tab--active' : ''}`}>Privacidad</Link>
            <Link to='/legal/guidelines' className={`legal-tab${docType === 'guidelines' ? ' legal-tab--active' : ''}`}>Normas de Comunidad</Link>
          </nav>
        </div>

        <article className='legal-card'>
          <div className='legal-draft-note'>
            Documento borrador inicial sujeto a revisión legal profesional antes del lanzamiento público masivo.
          </div>
          <h1>{doc.title}</h1>
          <p className='legal-meta'>Versión vigente: {doc.version}</p>
          {doc.sections.map((sec) => (
            <section key={sec.heading}>
              <h2>{sec.heading}</h2>
              <p>{sec.body}</p>
            </section>
          ))}
        </article>
      </div>
    </div>
  )
}
