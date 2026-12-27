// Servidor local: sirve la app y guarda los datos en bbdd.json.
//   npm start            este ordenador y los dispositivos de tu misma wifi
//   npm run solo-aqui    únicamente este ordenador
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirBase } from './bbdd.mjs';

const RAIZ = fileURLToPath(new URL('./docs', import.meta.url));
const ARCHIVO = process.env.BBDD || fileURLToPath(new URL('./bbdd.json', import.meta.url));
const PUERTO = Number(process.env.PORT) || 5173;
const EN_WIFI = !process.argv.includes('--solo-aqui');
const ABRIR = process.argv.includes('--abrir');
const LOCAL = `http://localhost:${PUERTO}`;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const CUERPO_MAX = 2_000_000;

const peso = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
const direcciones = EN_WIFI
  ? Object.values(networkInterfaces()).flat().filter((r) => r.family === 'IPv4' && !r.internal).map((r) => r.address)
    // Primero la de casa; las 172.x suelen ser de máquinas virtuales.
    .sort((a, b) => peso(a) - peso(b)) : [];
// Solo se atiende a quien llega por estas direcciones; así otra web abierta en
// el navegador no puede colarse en los datos.
const ANFITRIONES = new Set(['localhost', '127.0.0.1', ...direcciones].map((a) => `${a}:${PUERTO}`));

const desdeAqui = (req) => ['127.0.0.1', '::1', ...direcciones].includes(req.socket.remoteAddress?.replace('::ffff:', ''));

const base = abrirBase(ARCHIVO);
try { base.leer(); } catch (e) { console.error(`\n  ${e.message}\n`); process.exit(1); }

// Avisa al momento a todas las pantallas abiertas cuando cambian los datos.
const pantallas = new Set();
let ultima = base.version();
function avisarCambios() {
  const v = base.version();
  if (v === ultima) return;
  ultima = v;
  for (const p of pantallas) p.write(`data: ${v}\n\n`);
}
setInterval(avisarCambios, 1000).unref(); // por si alguien edita bbdd.json a mano
setInterval(() => { for (const p of pantallas) p.write(':\n\n'); }, 5000).unref(); // mantiene viva la conexión

const json = (res, estado, cuerpo) => res.writeHead(estado, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(cuerpo));

async function leerCuerpo(req) {
  const trozos = [];
  let peso = 0;
  for await (const t of req) {
    peso += t.length;
    if (peso > CUERPO_MAX) throw Object.assign(new Error('La foto pesa demasiado.'), { codigo: 'peso' });
    trozos.push(t);
  }
  return JSON.parse(Buffer.concat(trozos).toString('utf8'));
}

async function api(req, res, ruta) {
  if (req.method === 'GET' && ruta === '/api/cambios') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write(`retry: 1500\ndata: ${base.version()}\n\n`);
    pantallas.add(res);
    res.on('close', () => pantallas.delete(res));
    return;
  }
  if (req.method === 'GET' && ruta === '/api/origen') return json(res, 200, direcciones[0] ? `http://${direcciones[0]}:${PUERTO}` : null);
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return json(res, 400, { codigo: 'datos', mensaje: 'Petición no válida.' });
  try {
    json(res, 200, { ok: base.operar(ruta.slice('/api/'.length), { ...await leerCuerpo(req), desdeAqui: desdeAqui(req) }) ?? null });
    avisarCambios();
  } catch (e) {
    if (!e.codigo) console.error(e);
    json(res, 400, { codigo: e.codigo ?? 'error', mensaje: e.codigo ? e.message : 'Error en el servidor local.' });
  }
}

const servidor = createServer(async (req, res) => {
  if (!ANFITRIONES.has(req.headers.host)) return res.writeHead(403).end('Dirección no permitida');
  const ruta = new URL(req.url, LOCAL).pathname;
  if (ruta.startsWith('/api/')) return api(req, res, ruta);
  // En este mismo ordenador, el enlace de la wifi lleva a localhost: así el
  // navegador reconoce tus listas y no te enseña lo que han tachado.
  if (ruta === '/' && !req.headers.host.startsWith('localhost') && desdeAqui(req)) return res.writeHead(302, { Location: `${LOCAL}/`, 'Cache-Control': 'no-store' }).end();
  try {
    const limpia = normalize(decodeURIComponent(ruta));
    const archivo = join(RAIZ, limpia.endsWith(sep) ? join(limpia, 'index.html') : limpia);
    if (!archivo.startsWith(RAIZ + sep)) throw new Error('fuera');
    const cuerpo = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(cuerpo);
  } catch {
    res.writeHead(404).end('No encontrado');
  }
});

function abrirNavegador() {
  if (!ABRIR) return;
  const [orden, ...args] = process.platform === 'win32' ? ['cmd', '/c', 'start', '', LOCAL] : [process.platform === 'darwin' ? 'open' : 'xdg-open', LOCAL];
  spawn(orden, args, { stdio: 'ignore' }).on('error', () => {});
}

servidor.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log(`\n  El puerto ${PUERTO} ya está ocupado: seguramente la app ya está en marcha en otra ventana.\n  Ábrela en ${LOCAL}\n`);
  abrirNavegador();
  process.exitCode = 1;
});

servidor.listen(PUERTO, EN_WIFI ? '0.0.0.0' : 'localhost', () => {
  console.log(`\n  Listas de regalos en marcha: ${LOCAL}`);
  if (EN_WIFI) direcciones.forEach((d) => console.log(`  Desde otro dispositivo de tu wifi: http://${d}:${PUERTO}`));
  console.log(`\n  Los datos se guardan en ${ARCHIVO}\n  Para apagarla, cierra esta ventana o pulsa Ctrl+C.\n`);
  abrirNavegador();
});
