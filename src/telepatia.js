// Integración con el servicio de autorización del middleware (ms-telepatia-middleware):
// POST /api/v1/authorization → URL temporal de Telepatía para el evento clínico.
// Todo va como constante a propósito (sin .env): URL, headers y body de prueba.

// URL del middleware en dev (API Gateway). El navegador no puede llamarla directo (el middleware no responde CORS),
// así que llama a la ruta relativa DEFAULT_API y el servidor del front (vite.config.js en local, server.mjs en el
// contenedor) la reenvía sin cambios a BACKEND_URL: BACKEND_URL + /api/v1/authorization.
export const BACKEND_URL = 'https://0mca4l0lt4.execute-api.us-east-1.amazonaws.com/jvmiddleware'
export const DEFAULT_API = '/api/v1/authorization'

// Headers del servicio de autorización.
// X_API_KEY: la de pruebas del consumidor "his" en dev.
export const X_API_KEY = '21611cd29e2fda54767f98ec6b9fff90d305dbf5eccb35e9942a46b5dac752a5'
// API key del médico en Telepatía.
export const DOCTOR_KEY = 'sk_prod_DOWbfjmaxH2kfoBpyuY8XBTmx4FcHSOy'
// FSM04645:contraseña de la BD del HIS, ya cifrado (RSA-OAEP SHA-256, Base64) con la llave pública del middleware de dev.
// Va con ':' porque dev todavía corre la versión anterior al cambio a '|'. Cuando se despliegue develop (con '|'),
// cambiar por: 'qKYPqga3hV1nvcJz3n+xOok6zfS6xJNinBiKrQ08IrCXYtYRS8axOtcR8camCGJ9st+VzrqKSrP52MJFMVJtfJN/VRBD6NIkeFGaSe2wAvOH+dCXNY3VpiBtv9DA0aSfzNtBQkpDwtwAtGK5J9PPY0StNblzqNh+tlA2yZFY7C+glezfRuBKWigbTzEF0UHnGBBtJ/15iCQ9VOtSQLhmo7TjSDNGDI1DA0nc4IbpZeHJRYTwI5wV2GCpDqyAbL4wHgIcrRKw8YDbPshXGpTcngsIz87A3Jc/DuJPdREWq78DzAmY67xU7xZq3+IWaYcHvk+yo38kgwDIXcUZ5tro+A=='
export const USER_APP = 'EiZgLc+UWmP0cMZxDTxyOA++hi8NbKNNf9ENM3y1uGeJfsECLRrBx9M5zUazHgqnXV3EP72G2lB7O095cVSb0e/sTlm4Y2Nw0UhKap4MgDT3P4cDroS6OBT7Ff7RXQu98DoTSK/56iDInQmxIEvRbIDBE4ilNUdbQhInwUeuQDvebu1vPZpHPntrMCeFv83oPZ/GBruTya6HkTZrRf7UbBxF1FsWVersyHWYdZSU7qolQexrOj0thjdK1M0IxbigVbLtDqu6Qf8GzjU3mk7KOnscoAAffYXflzWffBEGXeP2TixFmzlokSiM1Ha9wLaPCSMta/f/Das6lk3wWvhdIw=='

// Body completo del contrato (AuthorizationRequestDto), con los datos de prueba del HIS. El backend rechaza campos que
// no estén aquí.
export const AUTHORIZATION_BODY = {
  historyId: '877539',
  // Fijo a propósito: el mismo evento reutiliza la consulta abierta en Telepatía; un eventId nuevo crea otra
  // consulta real.
  eventId: '1',
  // Opcional: sin él se usa TELEPATHY_DEFAULT_TEMPLATE_ID del middleware.
  templateId: 'mrc_e7kstckql8ckb4m6',
  // patientId, correlative y tabEncounter numéricos: el flujo 2 los pasa como números a los SP de Oracle.
  correlative: '1',
  tabEncounter: '1',
  // Opcional: valores que necesitan los paquetes de Oracle; Telepatía los recibe unidos con comas como antecedentes.
  additional: ['valor 1', 'secuencia 1'],
  patient: {
    patientId: '877539',
    idCountry: 'CO',
    idDocument: 'CC',
    numDocument: '1014233508',
    namePatient: 'SONDA 877539 PACIENTE PRUEBA 877539',
  },
  doctor: {
    doctorId: '1090511049',
  },
}

export const DOCTOR_NAME = 'Dr. García'

const MAX_RETRIES = 2
const MAX_RETRY_WAIT_SECONDS = 10

const MESSAGES = {
  INVALID_REQUEST: 'La petición no es válida',
  UNAUTHORIZED: 'No autorizado: revisa X-API-Key, userApp o la Doctor-Key del médico',
  FORBIDDEN: 'Este consumidor no tiene permiso para crear autorizaciones',
  IDEMPOTENCY_IN_PROGRESS: 'La petición anterior todavía está en curso; intenta de nuevo en unos segundos',
  IDEMPOTENCY_KEY_REUSED: 'La Idempotency-Key ya se usó con otra petición',
  CONSULTATION_CONFLICT: 'Telepatía no pudo crear la consulta (por ejemplo, la plantilla no está activa)',
  BUSINESS_VALIDATION_FAILED: 'Telepatía rechazó los datos del evento clínico',
  RATE_LIMIT_EXCEEDED: 'Telepatía está limitando las peticiones; espera un momento',
  UPSTREAM_ERROR: 'Telepatía no está disponible o respondió algo inválido',
  UPSTREAM_TIMEOUT: 'Telepatía no respondió a tiempo',
  SERVICE_UNAVAILABLE: 'La base de datos del middleware no está disponible',
  INTERNAL_ERROR: 'Error interno del middleware',
  NOT_FOUND: 'El middleware no tiene esa ruta: revisa BACKEND_URL y DEFAULT_API',
}

// Errores en los que el detalle del backend ayuda a corregir el dato.
const SHOW_DETAIL = new Set(['INVALID_REQUEST', 'BUSINESS_VALIDATION_FAILED', 'CONSULTATION_CONFLICT'])

/** Error de la API con lo que necesita soporte: código, estado y correlationId. */
export class AuthorizationError extends Error {
  constructor(message, { status, code, correlationId } = {}) {
    super(message)
    this.name = 'AuthorizationError'
    this.status = status
    this.code = code
    this.correlationId = correlationId
  }
}

function text(value) {
  return value == null ? '' : String(value).trim()
}

function retryAfterSeconds(response) {
  const seconds = Number(response.headers.get('Retry-After'))
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, MAX_RETRY_WAIT_SECONDS) : 2
}

function isRetryable(status, code) {
  return status === 503 || status === 429 || (status === 409 && code === 'IDEMPOTENCY_IN_PROGRESS')
}

function toError(status, problem) {
  const code = text(problem?.code)
  const detail = text(problem?.detail)
  const base = MESSAGES[code] || `La API respondió ${status}`
  const message = (SHOW_DETAIL.has(code) || !MESSAGES[code]) && detail ? `${base}: ${detail}` : base
  return new AuthorizationError(`${message}.`, { status, code, correlationId: text(problem?.correlationId) })
}

const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000))

/**
 * Pide la URL de Telepatía. Una operación usa la misma Idempotency-Key en todos sus reintentos: si el primero sigue en
 * curso (409), el middleware no está disponible (503) o Telepatía limita (429), se espera Retry-After y se reintenta.
 * X-API-Key, Doctor-Key y userApp salen de las constantes, salvo que el HIS los envíe en headers.
 *
 * @returns {Promise<{requestId, consultationInternalId, redirectUrl, expiresAt, expiresIn, replayed, idempotencyKey}>}
 */
export async function requestAuthorization({ apiUrl, body, headers = {} }) {
  const idempotencyKey = crypto.randomUUID()
  const requestHeaders = {
    'X-API-Key': X_API_KEY,
    'Doctor-Key': DOCTOR_KEY,
    userApp: USER_APP,
    ...headers,
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Idempotency-Key': idempotencyKey,
  }
  const payload = JSON.stringify(body)

  for (let attempt = 0; ; attempt++) {
    let response
    try {
      response = await fetch(apiUrl, { method: 'POST', headers: requestHeaders, body: payload, cache: 'no-store' })
    } catch {
      throw new AuthorizationError('No se pudo contactar el middleware: revisa que esté corriendo.')
    }
    const data = await response.json().catch(() => null)

    if (response.ok) {
      const redirectUrl = text(data?.redirectUrl)
      if (!redirectUrl) throw new AuthorizationError('La API no envió redirectUrl.', { status: response.status })
      return {
        requestId: text(data.requestId),
        consultationInternalId: text(data.consultationInternalId),
        redirectUrl,
        expiresAt: text(data.expiresAt),
        expiresIn: Number(data.expiresIn) || 0,
        replayed: response.headers.get('Idempotency-Replayed') === 'true',
        idempotencyKey,
      }
    }

    const code = text(data?.code)
    if (attempt < MAX_RETRIES && isRetryable(response.status, code)) {
      await wait(retryAfterSeconds(response))
      continue
    }
    throw toError(response.status, data)
  }
}
