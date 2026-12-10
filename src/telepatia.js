// Integración con el servicio de autorización del middleware (ms-telepatia-middleware):
// POST /api-telepathy/v1/authorization → URL temporal de Telepatía para el evento clínico.
// Los datos de prueba del body van quemados aquí a propósito; los headers con secretos van en el .env.

export const DEFAULT_API = '/api-telepathy/v1/authorization'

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

// Headers X-API-Key, Doctor-Key y userApp: no van en el bundle. Los agrega el proxy del mismo origen (vite.config.js o
// server.mjs) desde X_API_KEY, DOCTOR_KEY y USER_APP del .env, solo si la petición no los trae (el HIS puede enviarlos
// en TELEPATIA_INIT). USER_APP es usuario|contraseña de la BD del HIS ya cifrado con la llave pública del middleware,
// como lo envía el HIS: la contraseña nunca llega al navegador.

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
  NOT_FOUND: 'El middleware no tiene esa ruta: revisa apiUrl o SERVICE_URL',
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
 * X-API-Key, Doctor-Key y userApp los pone el proxy desde el .env, salvo que el HIS los envíe en headers.
 *
 * @returns {Promise<{requestId, consultationInternalId, redirectUrl, expiresAt, expiresIn, replayed, idempotencyKey}>}
 */
export async function requestAuthorization({ apiUrl, body, headers = {} }) {
  const idempotencyKey = crypto.randomUUID()
  const requestHeaders = {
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
