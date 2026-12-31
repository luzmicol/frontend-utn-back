# LOOP — Frontend Web

Aplicación web de **LOOP**, una red social Full Stack construida con **React 19**, **Vite 8**, **React Router 7** y sistema de diseño **Crystal UI / Liquid Glass**, desarrollada como proyecto de portfolio profesional.

> **Alcance del proyecto:** Interfaz completa y responsive (320 px a 2000 px) pensada para demostrar calidad de producto, accesibilidad, seguridad en cliente y experiencia social de punta a punta en una beta de portfolio.

---

## 1. Funcionalidades principales

- **Autenticación y seguridad de cuenta:** registro con validación de edad mínima (`>= 16`), verificación de email, inicio/cierre de sesión con JWT, recuperación de contraseña, cierre de todas las sesiones activas y puerta de aceptación legal versionada.
- **Feed (`/`):** publicaciones de cuentas y comunidades seguidas, compositor con texto, emojis, menciones `@username`, carrusel de hasta 5 imágenes/GIFs o editor/reproductor de video horizontal con pausa automática al salir de pantalla y coordinación de reproductor único; etiqueta «Editado» en publicaciones modificadas.
- **Visor global (`PostViewerModal`):** zoom interactivo en imágenes, navegación por teclado (`Escape`, flechas) y sincronización de likes, comentarios, reposts y guardados.
- **Explorar (`/explore`):** 5 pestañas (*Para vos*, *Tendencias*, *Publicaciones*, *Personas* y *Comunidades*) con búsqueda real en backend y paginación.
- **Comunidades (`/communities` y `/communities/:community_id`):** creación, búsqueda, membresía, edición, publicación fijada y gestión de miembros.
- **Perfiles (`/profile` y `/users/:user_id`):** perfil propio y de terceros, edición de bio/avatar/`@username`, seguidores/seguidos, reposts, guardados, bloqueo/desbloqueo y silencio diferenciado (publicaciones / notificaciones).
- **Mensajes (`/messages`):** chats 1-a-1 y grupales, solicitudes de mensaje, menú contextual estilo WhatsApp/Instagram (ver perfil, silenciar notificaciones de conversación, reportar, bloquear, eliminar conversación individual), respuestas con cita, reenvío, compartir publicaciones y sincronización Socket.IO con fallback de polling.
- **Notificaciones (`/notifications`):** contador en vivo, marcado individual/masivo, borrado y navegación directa al contenido.
- **Configuración (`/settings`):**
  - Apariencia: modos **Claro**, **Oscuro** y **Automático** + **6 acentos cromáticos Crystal UI** (*Violet*, *Amber*, *Ice*, *Ruby*, *Emerald*, *Silver*).
  - Privacidad y seguridad: privacidad de mensajes directos (`Todos`, `Personas que sigo`, `Nadie`), gestión de usuarios bloqueados y silenciados, preferencias granulares de notificaciones in-app y cierre de todas las sesiones.
- **Moderación (`/moderation`):** panel de Trust & Safety para roles staff (`moderator`, `admin`, `superadmin`) con KPIs, gráficos SVG adaptados al tema activo, gestión de denuncias, sanciones y apelaciones.

---

## 2. Sistema Crystal UI, Accesibilidad y Responsive

- **6 acentos cromáticos y 2 modos:** centralizados en [`src/styles/tokens.css`](./src/styles/tokens.css) y [`src/styles/themes.css`](./src/styles/themes.css) con script anti-flash en [`index.html`](./index.html).
- **Accesibilidad:** foco visible global (`:focus-visible`), soporte de `Escape` y gestión/restauración de foco en modales, etiquetas ARIA, títulos dinámicos por ruta (`document.title`), indicador de estado sin conexión (offline banner) y soporte para `prefers-reduced-motion`.
- **Responsive:** diseñado y validado desde `320 px` hasta `2000 px`, con navegación inferior flotante en móvil, sidebar en escritorio y sin desbordamiento horizontal.

---

## 3. Stack técnico

- **UI:** React `^19.3.1`, React Router DOM `^7.18.5`, Lucide React `^1.77.0`
- **Build & Dev:** Vite `^8.3.5`
- **Tiempo real:** `socket.io-client` `^4.8.4`
- **Calidad:** ESLint `^10.13.0` (`eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`)

---

## 4. Instalación y ejecución local

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp .env.example .env
# Definir VITE_APP_URL_BACKEND=http://localhost:8080

# 3. Iniciar entorno de desarrollo
npm run dev
```

La aplicación queda disponible en `http://localhost:5173`.

### Scripts disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia Vite en modo desarrollo con HMR. |
| `npm run build` | Genera el build de producción en `dist/`. |
| `npm run lint` | Ejecuta ESLint sobre todo el proyecto (0 errores, 0 warnings). |
| `npm run preview` | Previsualiza localmente el build de producción. |

---

## 5. Variables de entorno

Referencia: [`.env.example`](./.env.example).

| Variable | Obligatoria | Descripción | Ejemplo |
| :--- | :---: | :--- | :--- |
| `VITE_APP_URL_BACKEND` | Sí | URL base de la API backend (sin barra final). | `http://localhost:8080` |

---

## 6. Arquitectura del proyecto

```text
Frontend/
├── public/                 # Íconos y logotipos oficiales
├── src/
│   ├── Components/         # Layout, Post (VideoPlayer/VideoEditor/PostCard/Composer), Messages, Moderation, Legal, UI
│   ├── Middleware/         # AuthMiddleware (protección de rutas privadas)
│   ├── context/            # AuthContext, ThemeContext, SocketContext, NotificationContext, UnreadMessagesContext, PostViewerContext
│   ├── hooks/              # useForm y useRequest (race-safe)
│   ├── screens/            # Feed, Explore, Communities, Messages, Notifications, Profile, Settings, Moderation, Auth, Legal
│   ├── services/           # apiClient (timeouts, manejo de errores HTTP/JSON) y servicios por módulo
│   ├── styles/             # tokens.css y themes.css (Crystal UI)
│   ├── utils/              # memoryCache (LRU acotada + epoch por cuenta), imageOptimizer, videoTrimmer, emojiUtils
│   ├── App.jsx             # Enrutamiento lazy, títulos dinámicos y banner offline
│   └── main.jsx            # Entrypoint y providers globales
├── index.html
└── vite.config.js
```

---

## 7. Resiliencia y rendimiento en cliente

- **Cliente HTTP (`src/services/apiClient.js`):** timeouts con `AbortController` (`20 s` general / `60 s` subidas), parseo seguro de JSON, mensajes diferenciados para `401/403/404/409/413/429/5xx` y limpieza automática ante `401`.
- **Caché aislada por cuenta (`src/utils/memoryCache.js`):** política LRU acotada (`150` entradas), deduplicación de requests en vuelo y control de época (`cacheEpoch`) que evita contaminación entre cuentas tras cerrar sesión.
- **Multimedia:** `VideoPlayer` pausa automáticamente al salir del viewport (`IntersectionObserver`) y coordina pausa mutua entre reproductores activos.
