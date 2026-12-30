import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import './LegalScreen.css'

const DOCS = {
  terms: {
    title: 'Bases y Condiciones de Uso',
    version: '1.1.0 (Borrador sujeto a revisión legal profesional)',
    sections: [
      {
        heading: '1. Naturaleza de LOOP y estado Beta',
        body: 'LOOP es una plataforma social independiente actualmente en etapa beta, desarrollada como proyecto de portfolio y demostración tecnológica. La condición de proyecto beta se informa de manera transparente para explicar el estado evolutivo de la plataforma y no constituye una exención general de las obligaciones legales aplicables en la República Argentina.'
      },
      {
        heading: '2. Disponibilidad, cambios y respaldo de información',
        body: 'Debido a su carácter beta, las funcionalidades de LOOP pueden modificarse, interrumpirse temporalmente, dejar de estar disponibles o presentar errores técnicos. No se garantiza disponibilidad ininterrumpida ni continuidad permanente del servicio. Los usuarios no deben utilizar LOOP como único lugar de almacenamiento o respaldo de información, archivos o contenidos importantes.'
      },
      {
        heading: '3. Registro, cuenta y edad mínima',
        body: 'Para utilizar LOOP es obligatorio registrar una cuenta con correo electrónico válido, ingresar una fecha de nacimiento real que acredite una edad mínima de 16 años, aceptar estas Bases y Condiciones, la Política de Privacidad y las Normas de Comunidad durante el registro, y verificar el correo electrónico antes de acceder a las funcionalidades sociales. Los usuarios de 16 y 17 años cuentan con protecciones adicionales de privacidad y mensajería.'
      },
      {
        heading: '4. Responsabilidades del usuario y uso aceptable',
        body: 'Cada persona es responsable del contenido que publica, comparte o envía en LOOP, así como de mantener la confidencialidad de sus credenciales de acceso y respetar las Normas de Comunidad vigentes.'
      },
      {
        heading: '5. Moderación, denuncias, sanciones y apelaciones',
        body: 'LOOP cuenta con un sistema de Trust & Safety para recibir denuncias, investigar incidentes y aplicar medidas progresivas (advertencias, restricciones temporales, suspensiones temporales o permanentes). Las personas sancionadas pueden presentar apelaciones para revisión. Para reportar problemas técnicos, incidentes de seguridad o situaciones relevantes, los usuarios pueden utilizar las herramientas de reporte integradas en la plataforma.'
      },
      {
        heading: '6. Modificaciones y versionado',
        body: 'LOOP podrá actualizar estas Bases y Condiciones cuando evolucione la plataforma. Ante cambios sustanciales, se incrementará la versión vigente y se solicitará a los usuarios existentes su revisión y aceptación para continuar utilizando las funciones sociales.'
      }
    ]
  },
  privacy: {
    title: 'Política de Privacidad',
    version: '1.1.0 (Borrador sujeto a revisión legal profesional — Ref. Ley 25.326 Argentina)',
    sections: [
      {
        heading: '1. Datos recopilados y finalidad',
        body: 'LOOP recopila y procesa únicamente los datos necesarios para operar la red social en etapa beta: nombre, nombre de usuario, correo electrónico, contraseña cifrada con bcrypt, fecha de nacimiento, avatar, biografía, publicaciones, comentarios, comunidades, relaciones de seguimiento y bloqueo, mensajes, registros de aceptación legal (versión y fecha), denuncias, sanciones y registros de auditoría.'
      },
      {
        heading: '2. Información pública y privada',
        body: 'Son públicos para otros usuarios verificados el nombre, nombre de usuario, avatar, biografía, fecha de creación de la cuenta y el contenido publicado en espacios públicos o comunidades. Son estrictamente privados el correo electrónico, la contraseña cifrada, la fecha de nacimiento, las conversaciones privadas, los marcadores guardados y los registros internos de seguridad y moderación.'
      },
      {
        heading: '3. Tratamiento de la fecha de nacimiento y menores de 18 años',
        body: 'La fecha de nacimiento se utiliza exclusivamente para verificar la edad mínima de acceso (16 años) y aplicar protecciones de seguridad a usuarios de 16 y 17 años (como la restricción de mensajes directos no solicitados por parte de adultos). La fecha de nacimiento nunca se expone en perfiles públicos ni en respuestas públicas de la API.'
      },
      {
        heading: '4. Almacenamiento, protección e infraestructura',
        body: 'Los datos y archivos multimedia se protegen mediante cifrado de contraseñas, control de sesiones, validación de permisos y controles anti-abuso, procesándose sobre la infraestructura técnica de la aplicación (MongoDB Atlas para base de datos, Vercel Blob y Cloudinary para multimedia, Upstash Redis para caché y rate limiting, y servicio SMTP para correos transaccionales). Las conversaciones privadas no son explorables de forma general; el acceso administrativo se restringe a mensajes concretamente denunciados y queda auditado.'
      },
      {
        heading: '5. Eliminación de cuenta y conservación legítima',
        body: 'Conforme a los principios de la Ley 25.326 de Protección de Datos Personales (Argentina), los usuarios pueden solicitar la eliminación autogestionada de su cuenta desde Configuración. Al eliminarla, se anonimizan los datos personales identificatorios (nombre, correo, username, avatar, biografía y fecha de nacimiento) y se revocan todas las sesiones activas. Determinados registros técnicos, de moderación, denuncias o auditoría pueden conservarse de forma acotada cuando resulte necesario por motivos legítimos de seguridad, prevención de abuso y cumplimiento de obligaciones aplicables. Las cuentas no verificadas abandonadas se depuran periódicamente.'
      }
    ]
  },
  guidelines: {
    title: 'Normas de Comunidad',
    version: '1.1.0 (Borrador sujeto a revisión legal profesional)',
    sections: [
      {
        heading: '1. Convivencia respetuosa',
        body: 'LOOP busca ser un espacio seguro y respetuoso. No se toleran el acoso, bullying, amenazas, discurso de odio, discriminación ni hostigamiento coordinado.'
      },
      {
        heading: '2. Protección de menores y contenido prohibido',
        body: 'Está estrictamente prohibido publicar contenido ilegal, material que ponga en riesgo la seguridad de menores, contenido sexual no consentido o inapropiado, violencia gráfica, doxxing (exposición de datos privados) o suplantación de identidad. Los intentos de contacto inapropiado hacia menores de 18 años se tratan con máxima prioridad.'
      },
      {
        heading: '3. Spam, automatización y autenticidad',
        body: 'No se permite el spam masivo, estafas, publicidad engañosa, automatización abusiva ni creación de cuentas falsas para evadir sanciones o bloqueos.'
      },
      {
        heading: '4. Cumplimiento, moderación y apelaciones',
        body: 'Cualquier persona puede denunciar publicaciones, comentarios, perfiles, comunidades o mensajes desde los controles de reporte. El sistema de Trust & Safety evalúa cada caso y aplica sanciones proporcionales (advertencias, restricciones o suspensiones), garantizando la posibilidad de apelar.'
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
