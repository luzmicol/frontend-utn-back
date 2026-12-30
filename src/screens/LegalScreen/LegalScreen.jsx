import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import AppFooter from '../../Components/Layout/AppFooter'
import './LegalScreen.css'

const PUBLISHED_VERSION = '1.0.0'
const PUBLISHED_DATE = '30 de diciembre de 2026'
const CONTACT_EMAIL = 'luzmicolprogram@gmail.com'

const DOCS = {
  terms: {
    title: 'Bases y Condiciones de Uso',
    version: PUBLISHED_VERSION,
    publishedAt: PUBLISHED_DATE,
    sections: [
      {
        heading: '1. Naturaleza de LOOP y estado beta',
        body: 'LOOP es una red social independiente actualmente en etapa beta, desarrollada como proyecto de portfolio. Su condición beta se informa de manera transparente para reflejar que la plataforma continúa en evolución y no constituye una exención general de las obligaciones legales aplicables.'
      },
      {
        heading: '2. Registro y edad mínima',
        body: 'Para utilizar las funcionalidades sociales de LOOP es obligatorio crear una cuenta con un correo electrónico válido, declarar una fecha de nacimiento real que acredite una edad mínima de 16 años, aceptar de forma expresa estas Bases y Condiciones, la Política de Privacidad y las Normas de Comunidad, y verificar el correo electrónico. Los usuarios de 16 y 17 años cuentan con protecciones adicionales de privacidad y mensajería.'
      },
      {
        heading: '3. Responsabilidad sobre las cuentas',
        body: 'Cada persona usuaria es responsable de la veracidad de los datos ingresados, de mantener la confidencialidad de sus credenciales de acceso y de toda actividad realizada desde su cuenta, incluidos los contenidos que publique, comparta o envíe.'
      },
      {
        heading: '4. Uso aceptable y conductas prohibidas',
        body: 'El uso de LOOP debe respetar la ley y las Normas de Comunidad. Están prohibidos el spam, el fraude, la suplantación de identidad, el scraping masivo o automatizado no autorizado, los ataques informáticos, los intentos de acceso no autorizado, la manipulación indebida de APIs y la explotación maliciosa de vulnerabilidades.'
      },
      {
        heading: '5. Contenido y propiedad intelectual',
        body: 'El código fuente, el diseño, la marca y la identidad visual de LOOP pertenecen a su creadora y están protegidos por la normativa de propiedad intelectual. Cada persona usuaria conserva la titularidad sobre los contenidos que publica en LOOP, pero otorga a la plataforma una licencia limitada, no exclusiva, gratuita y revocable únicamente para alojar, procesar, mostrar y distribuir dichos contenidos en la medida necesaria para operar el servicio.'
      },
      {
        heading: '6. Disponibilidad y cambios',
        body: 'Por tratarse de un proyecto independiente en etapa beta, LOOP puede presentar errores técnicos, interrupciones temporales o modificaciones en sus funciones sin garantía de disponibilidad ininterrumpida ni permanencia indefinida. No utilices LOOP como único respaldo de archivos o información importante.'
      },
      {
        heading: '7. Moderación, sanciones y apelaciones',
        body: 'LOOP dispone de herramientas de denuncias y moderación. Ante incumplimientos de estas Bases o de las Normas de Comunidad, LOOP podrá emitir advertencias, eliminar contenido, restringir funcionalidades, suspender temporalmente o cancelar cuentas. Frente a infracciones graves o riesgos para la seguridad de las personas o de la plataforma, estas medidas podrán aplicarse de forma inmediata. Las personas sancionadas pueden presentar apelaciones a través de los mecanismos habilitados en la plataforma o escribiendo a luzmicolprogram@gmail.com.'
      },
      {
        heading: '8. Reporte de vulnerabilidades',
        body: 'Si detectás una vulnerabilidad o incidente de seguridad en LOOP, te pedimos reportarlo de manera responsable a luzmicolprogram@gmail.com, absteniéndote de explotar el fallo, acceder a datos de terceros o interrumpir el servicio.'
      },
      {
        heading: '9. Responsabilidad y servicios de terceros',
        body: 'LOOP se apoya en proveedores tecnológicos externos para infraestructura, almacenamiento multimedia, caché y envío de correos transaccionales. En la medida permitida por la ley aplicable, LOOP no asume responsabilidad por fallas ajenas a su control razonable, interrupciones de servicios de terceros ni por los contenidos generados por otras personas usuarias.'
      },
      {
        heading: '10. Modificaciones y legislación aplicable',
        body: 'Estas Bases y Condiciones podrán actualizarse en el futuro a medida que evolucione LOOP; ante cambios sustanciales se informará la nueva versión vigente para su revisión. Estas condiciones se rigen por las leyes de la República Argentina.'
      }
    ]
  },
  privacy: {
    title: 'Política de Privacidad',
    version: PUBLISHED_VERSION,
    publishedAt: PUBLISHED_DATE,
    sections: [
      {
        heading: '1. Datos recopilados y finalidades',
        body: 'LOOP recopila únicamente los datos necesarios para operar la red social en etapa beta: nombre, nombre de usuario, correo electrónico, contraseña cifrada, fecha de nacimiento, avatar, biografía, publicaciones, comentarios, comunidades, relaciones de seguimiento y bloqueo, mensajes, registros de aceptación legal (versión y fecha), denuncias, sanciones y registros técnicos de seguridad y auditoría. Estos datos se utilizan exclusivamente para brindar el servicio, proteger a la comunidad y prevenir abusos.'
      },
      {
        heading: '2. Información pública y privada',
        body: 'Son visibles para otras personas usuarias verificadas el nombre, nombre de usuario, avatar, biografía, fecha de creación de la cuenta y los contenidos publicados en espacios públicos o comunidades. Son privados el correo electrónico, la contraseña cifrada, la fecha de nacimiento, los mensajes privados, los elementos guardados y los registros internos de seguridad y moderación. La fecha de nacimiento, el correo electrónico, las contraseñas y los registros internos nunca se exponen en perfiles ni en endpoints públicos.'
      },
      {
        heading: '3. Fecha de nacimiento y protección de menores',
        body: 'La fecha de nacimiento se solicita exclusivamente para verificar el requisito de edad mínima (16 años) y aplicar protecciones específicas para personas de 16 y 17 años, incluyendo restricciones en mensajería directa no solicitada por parte de personas adultas.'
      },
      {
        heading: '4. Almacenamiento y proveedores externos',
        body: 'Para operar la plataforma, LOOP utiliza los siguientes proveedores externos: MongoDB Atlas (base de datos), Vercel Blob y Cloudinary (almacenamiento y procesamiento de archivos multimedia), Upstash Redis (caché y control de límites de uso) y un servicio SMTP de correos transaccionales (verificación de cuenta y recuperación de contraseña).'
      },
      {
        heading: '5. Seguridad, cookies y almacenamiento local',
        body: 'LOOP aplica medidas técnicas razonables de seguridad, como cifrado de contraseñas, control de sesiones, validación de permisos y límites contra abuso. No obstante, ningún sistema informático puede garantizar seguridad absoluta. En el navegador se utiliza almacenamiento local y mecanismos técnicos equivalentes únicamente para funcionalidades esenciales del servicio, como mantener la sesión iniciada y recordar preferencias de interfaz (por ejemplo, el tema visual).'
      },
      {
        heading: '6. Eliminación y conservación de datos',
        body: 'Podés solicitar la eliminación de tu cuenta desde la sección Configuración. Al hacerlo, se anonimizan los datos personales identificatorios y se revocan las sesiones activas. Esto no implica que todos los registros se eliminen de forma inmediata: LOOP puede conservar de manera acotada determinados registros técnicos, de seguridad, denuncias o moderación cuando exista una justificación legítima vinculada a prevención de abuso, seguridad del servicio o cumplimiento legal.'
      },
      {
        heading: '7. Derechos de los usuarios conforme a la Ley 25.326',
        body: 'Conforme a la Ley 25.326 de Protección de Datos Personales de la República Argentina, podés ejercer los derechos de acceso, rectificación, actualización y supresión de tus datos personales escribiendo a luzmicolprogram@gmail.com. La Agencia de Acceso a la Información Pública, en su carácter de órgano de control de la Ley 25.326, tiene la atribución de atender las denuncias y reclamos que se interpongan con relación al incumplimiento de las normas sobre protección de datos personales.'
      },
      {
        heading: '8. Contacto y modificaciones',
        body: 'Para consultas generales, privacidad, solicitudes vinculadas a cuentas, apelaciones o reportes de seguridad, podés escribir a luzmicolprogram@gmail.com. Esta Política de Privacidad podrá actualizarse en el futuro; cuando existan cambios sustanciales se publicará la nueva versión con su fecha correspondiente.'
      }
    ]
  },
  guidelines: {
    title: 'Normas de Comunidad',
    version: PUBLISHED_VERSION,
    publishedAt: PUBLISHED_DATE,
    sections: [
      {
        heading: '1. Respeto y convivencia',
        body: 'LOOP busca ser un espacio cuidado y respetuoso. Esperamos un trato cordial entre quienes participan, incluso cuando existan diferencias de opinión.'
      },
      {
        heading: '2. Acoso y discriminación',
        body: 'No se permite el acoso, bullying, hostigamiento coordinado, amenazas, intimidación, discurso de odio ni discriminación por motivos de identidad, género, orientación sexual, origen, religión, discapacidad o cualquier otra condición personal.'
      },
      {
        heading: '3. Protección de menores',
        body: 'Está estrictamente prohibido cualquier contenido o comportamiento que ponga en riesgo a menores de 18 años, incluido el contacto inapropiado, el grooming o la explotación. Estas situaciones se tratan con máxima prioridad y pueden derivar en medidas inmediatas.'
      },
      {
        heading: '4. Contenido prohibido',
        body: 'No se permite publicar contenido ilegal, violencia gráfica extrema, incitación a la autolesión o a delitos, material sexual no consentido o inapropiado, ni exponer datos privados de terceros sin autorización (doxxing).'
      },
      {
        heading: '5. Spam, fraude y cuentas falsas',
        body: 'No están permitidos el spam masivo, las estafas, la publicidad engañosa, la suplantación de identidad ni la creación de cuentas falsas para evadir bloqueos o sanciones.'
      },
      {
        heading: '6. Denuncias y moderación',
        body: 'Si encontrás contenido o conductas que incumplan estas normas, podés reportarlos mediante las herramientas de denuncia de LOOP o escribir a luzmicolprogram@gmail.com. El equipo de moderación revisa los reportes y aplica medidas proporcionales a la gravedad del caso, con posibilidad de apelación.'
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
          <h1>{doc.title}</h1>
          <p className='legal-meta'>
            Versión {doc.version} · Primera publicación: {doc.publishedAt}
          </p>
          {doc.sections.map((sec) => (
            <section key={sec.heading}>
              <h2>{sec.heading}</h2>
              <p>{sec.body}</p>
            </section>
          ))}
          <p className='legal-meta'>
            Canal de contacto: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        </article>

        <AppFooter />
      </div>
    </div>
  )
}
