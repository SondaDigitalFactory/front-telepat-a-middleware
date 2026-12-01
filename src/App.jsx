import { useEffect, useState } from 'react'
import './styles.css'

const DEFAULT_API = '/api-telepathy/v1/authorization'

function text(value) {
  return value == null ? '' : String(value).trim()
}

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

/** Misma origen: ruta relativa. Evita CORS en local y en AWS. */
function resolveFetchUrl(value) {
  const raw = text(value) || DEFAULT_API
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw
  return assertHttpUrl(raw, 'La URL de la API no es válida.')
}

let configPromise
function loadConfig() {
  if (!configPromise) {
    configPromise = fetch('./config.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}))
  }
  return configPromise
}

async function resolveApi() {
  const config = await loadConfig()
  return text(config.apiUrl) || DEFAULT_API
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
  return (
    <div className="page">
      <header className="top">
        <div className="brand">HISS</div>
        <div className="patient">
          <strong>HISTORIA CLÍNICA AMBULATORIA</strong>
          <span>
            Paciente: Juan Perez <i>|</i> DNI: 12345678 <i>|</i> Edad: 45 años <i>|</i> Sexo: Masculino
          </span>
        </div>
        <div className="session">
          <span>
            Centro: Hospital General <i>|</i> Usuario: Dr. García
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
            <FakeSelect value="Consulta Ambulatoria" />
          </div>
        </div>
        <div className="field grow">
          <label>Tratante</label>
          <FakeSelect value="Dr. García" />
        </div>
        <div className="actions">
          <TelepatiaButton />
          <FakeButton icon={ICONS.printer} label="Imprimir" />
        </div>
      </section>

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

function TelepatiaButton() {
  const [body, setBody] = useState(null)
  const [headers, setHeaders] = useState(null)
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const onMessage = (event) => {
      const data = event.data
      if (!data || data.type !== 'TELEPATIA_INIT') return
      const { type, headers: extraHeaders, ...payload } = data
      setBody(payload)
      setHeaders(extraHeaders ?? null)
      setMessage('')
      setStatus('idle')
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  async function onClick() {
    setMessage('')

    const popup = window.open('about:blank', '_blank')
    if (popup && !popup.closed) {
      try {
        popup.document.write('<!doctype html><title>Telepatía</title><p style="font-family:sans-serif">Abriendo Telepatía…</p>')
        popup.document.close()
      } catch {
        /* si el navegador no entrega la ventana, se reintenta al recibir la URL */
      }
    }
    setStatus('loading')

    try {
      const config = await loadConfig()
      const apiUrl = resolveFetchUrl(await resolveApi())
      const payload = { ...(body ?? config.body ?? {}) }
      if (!payload.eventId) payload.eventId = String(Date.now())

      // Solo Idempotency-Key y Content-Type salen del browser.
      // X-API-Key / Doctor-Key / userApp los pone el proxy del mismo origen (Vite o server.mjs).
      // Si el HIS manda headers por postMessage, también se reenvían.
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          ...(config.headers ?? {}),
          ...(headers ?? {}),
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify(payload),
      })

      const data = await res.json().catch(() => null)
      if (!res.ok) {
        const detail = text(data?.detail || data?.message || data?.code || data?.error)
        throw new Error(`La API respondió ${res.status}${detail ? `: ${detail}` : ''}.`)
      }
      const redirectUrl = text(data?.redirectUrl)
      if (!redirectUrl) throw new Error('La API no envió redirectUrl.')

      openInBrowser(popup, assertHttpUrl(redirectUrl, 'redirectUrl no es una URL válida.'))
      setStatus('idle')
    } catch (err) {
      if (popup && !popup.closed) popup.close()
      setStatus('error')
      setMessage(err instanceof Error ? err.message : 'No se pudo abrir Telepatía.')
    }
  }

  return (
    <div className="tp-wrap">
      <button
        type="button"
        className="telepatia"
        onClick={onClick}
        disabled={status === 'loading'}
        aria-busy={status === 'loading'}
      >
        <Stethoscope />
        <span>{status === 'loading' ? 'Abriendo…' : 'Telepatía'}</span>
        <OpenIcon />
      </button>
      {message ? (
        <p className="error" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  )
}
