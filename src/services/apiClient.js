const RAW_API_URL = import.meta.env.VITE_APP_URL_BACKEND
const API_URL = typeof RAW_API_URL === 'string' ? RAW_API_URL.trim().replace(/\/+$/, '') : ''

if (!API_URL && import.meta.env.DEV) {
    console.warn('[apiClient] VITE_APP_URL_BACKEND no esta configurada en el entorno.')
}
export const AUTH_TOKEN_KEY = 'auth_token'

let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
    unauthorizedHandler = handler
}

export function getAuthToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY)
}

export function setAuthToken(token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token)
}

export function clearAuthToken() {
    localStorage.removeItem(AUTH_TOKEN_KEY)
}

export function isAuthTokenExpired(token) {
    if (!token || typeof token !== 'string') return true
    const parts = token.split('.')
    if (parts.length !== 3) return true
    try {
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
        const payload = JSON.parse(atob(padded))
        if (typeof payload?.exp !== 'number') return false
        return payload.exp * 1000 <= Date.now() + 5000
    } catch {
        return true
    }
}

const DEFAULT_REQUEST_TIMEOUT_MS = 20000
const UPLOAD_REQUEST_TIMEOUT_MS = 60000

function getNonJsonErrorMessage(status) {
    if (status === 413) {
        return 'Las imágenes seleccionadas superan el tamaño máximo permitido por el servidor. Probá con menos fotos o imágenes más livianas.'
    }
    if (status === 415) {
        return 'Formato de archivo no soportado por el servidor.'
    }
    if (status === 401) {
        return 'Tu sesión expiró. Volvé a iniciar sesión.'
    }
    if (status === 403) {
        return 'No tenés permisos para realizar esta acción.'
    }
    if (status === 404) {
        return 'El recurso solicitado no fue encontrado.'
    }
    if (status === 409) {
        return 'La acción entró en conflicto con el estado actual. Actualizá e intentá nuevamente.'
    }
    if (status === 429) {
        return 'Demasiadas solicitudes en poco tiempo. Esperá unos segundos e intentá nuevamente.'
    }
    if (status >= 500) {
        return `El servidor encontró un error al procesar la solicitud (HTTP ${status}).`
    }
    return `La solicitud no pudo completarse (HTTP ${status}).`
}

async function readResponseBody(response_http) {
    const content_type = response_http.headers.get('content-type') || ''

    if (!content_type.includes('application/json')) {
        return {
            ok: false,
            status: response_http.status,
            message: getNonJsonErrorMessage(response_http.status)
        }
    }

    try {
        return await response_http.json()
    } catch {
        return {
            ok: false,
            status: response_http.status,
            message: getNonJsonErrorMessage(response_http.status)
        }
    }
}

function createApiError(response_body, status) {
    const error = new Error(response_body.message || 'Ocurrio un error inesperado')
    error.code = response_body.code ?? null
    error.status = response_body.status ?? status
    return error
}

export async function apiRequest(
    endpoint,
    { method = 'GET', body, headers = {}, auth = true, keepalive = false, timeoutMs = null, signal = null } = {}
) {
    if (!API_URL) {
        const config_error = new Error('La configuracion del servidor no esta disponible.')
        config_error.status = null
        config_error.code = 'CONFIG_ERROR'
        throw config_error
    }

    const request_headers = { ...headers }
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData

    if (body !== undefined && !isFormData && !request_headers['Content-Type']) {
        request_headers['Content-Type'] = 'application/json'
    }

    if (auth) {
        const token = getAuthToken()
        if (!token) {
            const auth_error = new Error('Tu sesión no está activa. Iniciá sesión nuevamente.')
            auth_error.status = 401
            auth_error.code = 'NO_AUTH_TOKEN'
            throw auth_error
        }
        request_headers['Authorization'] = `Bearer ${token}`
    }

    const effectiveTimeoutMs = typeof timeoutMs === 'number' && timeoutMs > 0
        ? timeoutMs
        : (isFormData ? UPLOAD_REQUEST_TIMEOUT_MS : DEFAULT_REQUEST_TIMEOUT_MS)

    const controller = !keepalive && typeof AbortController !== 'undefined' ? new AbortController() : null
    let timedOut = false
    let timeoutId = null

    const onExternalAbort = () => {
        if (controller) controller.abort()
    }

    if (controller) {
        if (signal?.aborted) {
            controller.abort()
        } else if (signal) {
            signal.addEventListener('abort', onExternalAbort, { once: true })
        }
        timeoutId = setTimeout(() => {
            timedOut = true
            controller.abort()
        }, effectiveTimeoutMs)
    }

    let response_http

    try {
        response_http = await fetch(API_URL + endpoint, {
            method,
            headers: request_headers,
            body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
            ...(keepalive ? { keepalive: true } : {}),
            ...(controller ? { signal: controller.signal } : signal ? { signal } : {})
        })
    } catch (fetchErr) {
        if (timedOut) {
            const timeout_error = new Error('La solicitud tardó demasiado en responder. Probá de nuevo en unos segundos.')
            timeout_error.status = null
            timeout_error.code = 'TIMEOUT_ERROR'
            timeout_error.isTimeout = true
            timeout_error.isNetworkError = true
            throw timeout_error
        }
        if (fetchErr?.name === 'AbortError' && signal?.aborted) {
            const abort_error = new Error('La solicitud fue cancelada.')
            abort_error.status = null
            abort_error.code = 'ABORTED'
            abort_error.isAbort = true
            throw abort_error
        }
        const network_error = new Error('No se pudo conectar con el servidor. Probá de nuevo en unos minutos.')
        network_error.status = null
        network_error.code = 'NETWORK_ERROR'
        network_error.isNetworkError = true
        throw network_error
    } finally {
        if (timeoutId) clearTimeout(timeoutId)
        if (signal && controller) {
            signal.removeEventListener('abort', onExternalAbort)
        }
    }

    const response_body = await readResponseBody(response_http)

    if (response_http.status === 401 && auth) {
        clearAuthToken()
        if (typeof unauthorizedHandler === 'function') {
            unauthorizedHandler()
        }
    }

    if (!response_http.ok || response_body.ok === false) {
        throw createApiError(response_body, response_http.status)
    }

    return response_body
}
