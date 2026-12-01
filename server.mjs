import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { dirname, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DIST = join(__dirname, 'dist')
const PORT = Number(process.env.PORT || 3000)
const SERVICE_URL = (process.env.SERVICE_URL || 'http://localhost:8080').replace(/\/+$/, '')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function rewriteApiPath(urlPath) {
  if (urlPath.startsWith('/api-telepathy/')) {
    return urlPath.replace(/^\/api-telepathy/, '/api')
  }
  if (urlPath.startsWith('/api/')) return urlPath
  return null
}

function buildUpstreamHeaders(req) {
  const headers = {
    Accept: req.headers.accept || 'application/json',
    'Content-Type': req.headers['content-type'] || 'application/json',
  }

  const pass = ['idempotency-key', 'doctor-key', 'userapp', 'x-api-key', 'x-correlation-id', 'authorization']
  for (const name of pass) {
    const value = req.headers[name]
    if (value) headers[name] = value
  }

  // Secretos institucionales solo en el servidor (cluster / local). Nunca van al browser.
  if (process.env.X_API_KEY && !headers['x-api-key']) headers['x-api-key'] = process.env.X_API_KEY
  if (process.env.DOCTOR_KEY && !headers['doctor-key']) headers['doctor-key'] = process.env.DOCTOR_KEY
  if (process.env.USER_APP && !headers.userapp) headers.userapp = process.env.USER_APP

  return headers
}

async function proxyApi(req, res, targetPath) {
  const body = ['GET', 'HEAD'].includes(req.method || 'GET') ? undefined : await readBody(req)
  const upstreamUrl = `${SERVICE_URL}${targetPath}`

  let upstream
  try {
    upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers: buildUpstreamHeaders(req),
      body,
    })
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ detail: 'No se pudo contactar el microservicio', error: String(err) }))
    return
  }

  const outHeaders = {}
  const contentType = upstream.headers.get('content-type')
  if (contentType) outHeaders['Content-Type'] = contentType
  const retryAfter = upstream.headers.get('retry-after')
  if (retryAfter) outHeaders['Retry-After'] = retryAfter
  const correlation = upstream.headers.get('x-correlation-id')
  if (correlation) outHeaders['X-Correlation-Id'] = correlation

  const buffer = Buffer.from(await upstream.arrayBuffer())
  res.writeHead(upstream.status, outHeaders)
  res.end(buffer)
}

function safeFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^(\.\.[/\\])+/, '')
  const filePath = join(DIST, clean === '/' || clean === '\\' ? 'index.html' : clean)
  if (!filePath.startsWith(DIST)) return null
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    const fallback = join(DIST, 'index.html')
    return existsSync(fallback) ? fallback : null
  }
  return filePath
}

function serveStatic(req, res) {
  const filePath = safeFile(req.url || '/')
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not found')
    return
  }
  const type = MIME[extname(filePath)] || 'application/octet-stream'
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
  res.end(readFileSync(filePath))
}

const server = createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0]

  if (urlPath === '/health' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify({ status: 'ok' }))
    return
  }

  const apiPath = rewriteApiPath(urlPath)

  if (apiPath) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }
    await proxyApi(req, res, apiPath + ((req.url || '').includes('?') ? `?${req.url.split('?')[1]}` : ''))
    return
  }

  serveStatic(req, res)
})

server.listen(PORT, () => {
  console.log(`[telepatia-mf] http://localhost:${PORT}`)
  console.log(`[telepatia-mf] proxy -> ${SERVICE_URL} (/api-telepathy/* => /api/*)`)
})
