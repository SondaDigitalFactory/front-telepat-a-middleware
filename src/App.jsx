import { useEffect, useState } from 'react'
import './styles.css'
import { AUTHORIZATION_BODY, DEFAULT_API, DOCTOR_NAME, requestAuthorization } from './telepatia'

function assertHttpUrl(value, errorMessage) {
  let parsed
  try {
    parsed = new URL(value, window.location.href)
  } catch {
    throw new Error(errorMessage)
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(errorMessage)
  }
  return parsed.href
}

/** La ventana se abre en el clic (si no, el navegador la bloquea) y recibe la URL cuando llega. */
function openPlaceholder() {
  const popup = window.open('about:blank', '_blank')
  if (popup && !popup.closed) {
    try {
      popup.document.write('<!doctype html><title>Telepatía</title><p style="font-family:sans-serif">Abriendo Telepatía…</p>')
      popup.document.close()
    } catch {
      /* si el navegador no entrega la ventana, se reintenta al recibir la URL */
    }
  }
  return popup
}

function openInBrowser(popup, url) {
  if (popup && !popup.closed) {
    try {
      popup.location.replace(url)
      try {
        popup.opener = null
      } catch {
        /* el navegador puede impedir soltar el opener */
      }
      return
    } catch {
      try {
        popup.close()
      } catch {
        /* ignore */
      }
    }
  }

  const retry = window.open(url, '_blank')
  if (retry) {
    try {
      retry.opener = null
    } catch {
      /* ignore */
    }
    return
  }
  ;(window.top || window).location.assign(url)
}

function formatTime(iso) {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}

/**
 * Estado de la integración: body quemado (o el que mande el HIS por postMessage), llamada al middleware y resultado.
 */
function useTelepatia() {
  const [hisBody, setHisBody] = useState(null)
  const [hisHeaders, setHisHeaders] = useState(null)
  const [status, setStatus] = useState('idle')
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const onMessage = (event) => {
      const data = event.data
      if (!data || data.type !== 'TELEPATIA_INIT') return
      const { type, headers, ...payload } = data
      setHisBody(Object.keys(payload).length ? payload : null)
      setHisHeaders(headers ?? null)
      setResult(null)
      setError(null)
      setStatus('idle')
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const body = hisBody ?? AUTHORIZATION_BODY

  async function open() {
    setError(null)
    const popup = openPlaceholder()
    setStatus('loading')

    try {
      const authorization = await requestAuthorization({ apiUrl: DEFAULT_API, body, headers: hisHeaders ?? {} })
      openInBrowser(popup, assertHttpUrl(authorization.redirectUrl, 'redirectUrl no es una URL válida.'))
      setResult(authorization)
      setStatus('idle')
    } catch (err) {
      if (popup && !popup.closed) popup.close()
      setResult(null)
      setError(err instanceof Error ? err : new Error('No se pudo abrir Telepatía.'))
      setStatus('error')
    }
  }

  return { body, status, result, error, open }
}

function Stethoscope() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 3.5v6.2a4 4 0 0 0 8 0V3.5" />
      <path d="M6 3.5h.01M14 3.5h.01" />
      <path d="M10 13.7V16a4.2 4.2 0 0 0 4.2 4.2H16" />
      <circle cx="18.2" cy="18.2" r="2.1" />
    </svg>
  )
}

function OpenIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14 5h5v5" />
      <path d="M19 5 10.5 13.5" />
      <path d="M17 13v6H5V7h6" />
    </svg>
  )
}

function Icon({ d }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

const ICONS = {
  chevronRight: 'M9 6l6 6-6 6',
  chevronDown: 'M6 9l6 6 6-6',
  chevronLeft: 'M15 6l-6 6 6 6',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10',
  printer: 'M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M8 14h8v6H8z',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  check: 'M5 12l5 5 9-10',
  info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 11v5M12 8h.01',
}

const SECTIONS = [
  'Motivo de Consulta',
  'Enfermedad Actual',
  'Antecedentes',
  'Revisión por Sistemas',
  'Examen Físico',
  'Diagnósticos',
  'Plan',
  'Órdenes Médicas',
  'Registro Historia Clínica Remisión',
]

function Radio({ label, checked }) {
  return (
    <span className="radio">
      <span className={checked ? 'dot on' : 'dot'} />
      {label}
    </span>
  )
}

function FakeSelect({ value }) {
  return (
    <span className="select">
      {value}
      <Icon d={ICONS.chevronDown} />
    </span>
  )
}

function FakeButton({ icon, label, className = '', iconAfter = false }) {
  return (
    <span className={`fbtn ${className}`}>
      {!iconAfter && icon ? <Icon d={icon} /> : null}
      {label}
      {iconAfter && icon ? <Icon d={icon} /> : null}
    </span>
  )
}

export default function App() {
  const telepatia = useTelepatia()
  const { patient, historyId, eventId } = telepatia.body

  return (
    <div className="page">
      <header className="top">
        <div className="brand">HISS</div>
        <div className="patient">
          <strong>HISTORIA CLÍNICA AMBULATORIA</strong>
          <span>
            Paciente: {patient?.namePatient} <i>|</i> {patient?.idDocument}: {patient?.numDocument} <i>|</i> Edad: 45
            años <i>|</i> Sexo: Masculino
          </span>
        </div>
        <div className="session">
          <span>
            Centro: Hospital General <i>|</i> Usuario: {DOCTOR_NAME}
          </span>
          <span className="logout">
            <Icon d={ICONS.logout} />
            Cerrar sesión
          </span>
        </div>
      </header>

      <section className="toolbar">
        <div className="field">
          <label>Tipo de Consulta</label>
          <div className="radios">
            <Radio label="Nueva" checked />
            <Radio label="Control" />
            <Radio label="Exámenes" />
          </div>
        </div>
        <div className="field grow">
          <label>Evento</label>
          <div className="event">
            <span className="globe" />
            <FakeSelect value={`Consulta Ambulatoria · ${historyId}-${eventId}`} />
          </div>
        </div>
        <div className="field grow">
          <label>Tratante</label>
          <FakeSelect value={DOCTOR_NAME} />
        </div>
        <div className="actions">
          <TelepatiaButton loading={telepatia.status === 'loading'} onClick={telepatia.open} />
          <FakeButton icon={ICONS.printer} label="Imprimir" />
        </div>
      </section>

      <TelepatiaStatus result={telepatia.result} error={telepatia.error} />

      <main className="body">
        <aside className="side">
          <nav className="menu">
            {SECTIONS.map((name, i) => (
              <span key={name} className={i === 0 ? 'item active' : 'item'}>
                {name}
                {i < SECTIONS.length - 1 ? <Icon d={ICONS.chevronRight} /> : null}
              </span>
            ))}
          </nav>
          <div className="advance">
            <span className="adv-title">
              Voluntad Anticipada <Icon d={ICONS.info} />
            </span>
            <div className="radios">
              <Radio label="Sí" />
              <Radio label="No" checked />
            </div>
          </div>
        </aside>

        <div className="content">
          {SECTIONS.map((name, i) => (
            <div key={name} className={i === 0 ? 'acc open' : 'acc'}>
              <div className="acc-head">
                {name}
                <Icon d={ICONS.chevronDown} />
              </div>
              {i === 0 ? (
                <div className="acc-body">
                  <div className="textarea">Ingrese el motivo de consulta...</div>
                  <div className="count">0 / 1000</div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </main>

      <footer className="bottom">
        <div className="group">
          <FakeButton icon={ICONS.chevronLeft} label="Anterior" className="disabled" />
          <FakeButton icon={ICONS.chevronRight} label="Siguiente" className="outline" iconAfter />
          <FakeButton icon={ICONS.search} label="Seguimiento" />
        </div>
        <div className="group">
          <FakeButton icon={ICONS.trash} label="Limpiar" />
          <FakeButton icon={ICONS.save} label="Guardar" />
          <FakeButton icon={ICONS.check} label="Finalizar Consulta" className="disabled wide" />
        </div>
      </footer>
    </div>
  )
}

function TelepatiaButton({ loading, onClick }) {
  return (
    <button type="button" className="telepatia" onClick={onClick} disabled={loading} aria-busy={loading}>
      <Stethoscope />
      <span>{loading ? 'Abriendo…' : 'Telepatía'}</span>
      <OpenIcon />
    </button>
  )
}

/** Resultado de la última llamada: los ids de la consulta o el error con lo que pide soporte. */
function TelepatiaStatus({ result, error }) {
  if (error) {
    return (
      <div className="tp-status error" role="alert">
        <strong>{error.message}</strong>
        {error.code || error.correlationId ? (
          <span>
            {error.status ? `HTTP ${error.status}` : null}
            {error.code ? <> · código <code>{error.code}</code></> : null}
            {error.correlationId ? <> · correlationId <code>{error.correlationId}</code></> : null}
          </span>
        ) : null}
      </div>
    )
  }
  if (!result) return null

  const expires = formatTime(result.expiresAt)
  return (
    <div className="tp-status ok" role="status">
      <strong>
        Telepatía abierta{result.replayed ? ' (respuesta reutilizada por idempotencia)' : ''}
        {expires ? ` · el enlace vence a las ${expires}` : ''}
      </strong>
      <span>
        consultationInternalId <code>{result.consultationInternalId || '—'}</code> · requestId{' '}
        <code>{result.requestId || '—'}</code>
      </span>
    </div>
  )
}
