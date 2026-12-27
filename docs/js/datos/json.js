// MODO LOCAL: habla con servidor.mjs, que guarda todo en bbdd.json.
// Se usa mientras js/config.js esté vacío.
import { idAleatorio, fallo } from '../util.js';

const SESION = 'listaRegalos.sesion';
let sesion = null;
try { sesion = sessionStorage.getItem(SESION); } catch { /* sin almacenamiento */ }

async function pedir(operacion, datos = {}) {
  let r;
  try {
    r = await fetch(`api/${operacion}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
  } catch {
    throw fallo('red', 'El servidor local está apagado. Vuelve a arrancarlo y prueba otra vez.');
  }
  const cuerpo = await r.json().catch(() => ({ codigo: 'servidor', mensaje: 'La app no encuentra la base de datos local. Arráncala con iniciar.bat o "npm start".' }));
  if (!r.ok) {
    if (cuerpo.codigo === 'sesion') ponerSesion(null);
    throw fallo(cuerpo.codigo, cuerpo.mensaje);
  }
  return cuerpo.ok;
}

// El servidor avisa en cuanto cambia bbdd.json y entonces se releen los datos.
// Las pestañas que no se ven sueltan la conexión: el navegador solo permite unas pocas.
const oyentes = new Set();
let version, canal;
const releer = () => oyentes.forEach((o) => o());
function escuchar() {
  if (document.hidden || !oyentes.size) { canal?.close(); canal = null; return; }
  if (canal && canal.readyState !== EventSource.CLOSED) return;
  canal = new EventSource('api/cambios');
  canal.onmessage = ({ data }) => { if (data !== version) { version = data; releer(); } };
}
document.addEventListener('visibilitychange', escuchar);

function observar(operacion, datos, cb) {
  let anterior, turno = 0, vivo = true;
  const leer = async () => {
    const mio = ++turno;
    try {
      const r = await fetch(`api/${operacion}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos()) });
      const cuerpo = await r.json();
      if (!vivo || mio !== turno) return;
      if (!r.ok) { if (cuerpo.codigo === 'sesion') ponerSesion(null); return; }
      const nueva = JSON.stringify(cuerpo.ok);
      if (nueva !== anterior) { anterior = nueva; cb(cuerpo.ok); }
    } catch { if (vivo && mio === turno) setTimeout(() => vivo && leer(), 1500); }
  };
  oyentes.add(leer);
  leer();
  escuchar();
  return () => { vivo = false; oyentes.delete(leer); escuchar(); };
}

// En "localhost" un enlace solo sirve en este ordenador: para compartir se usa
// la dirección de la wifi.
export async function origen() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return location.origin;
  return (await fetch('api/origen').then((r) => r.json()).catch(() => null)) ?? location.origin;
}

// ── Listas ───────────────────────────────────────────────────────────────────
// sorpresa: los regalos son para quien hace la lista, que no debe ver lo tachado.
export async function crearLista(nombre, sorpresa) {
  const id = idAleatorio(), llave = idAleatorio(28);
  await pedir('crearLista', { id, llave, nombre, sorpresa });
  return { id, llave };
}
export const comprobarLlave = (id, llave) => pedir('comprobarLlave', { id, llave });
export const observarLista = (id, cb) => observar('lista', () => ({ id }), cb);
export const observarRegalos = (id, cb) => observar('regalos', () => ({ id }), cb);
export const observarMarcas = (id, cb) => observar('marcas', () => ({ id }), cb);
export const renombrarLista = (id, llave, nombre) => pedir('renombrarLista', { id, llave, nombre });
export const guardarRegalo = (id, llave, regalo) => pedir('guardarRegalo', { id, llave, regalo });
export const borrarRegalo = (id, llave, rid) => pedir('borrarRegalo', { id, llave, rid });
export const borrarLista = (id, llave) => pedir('borrarLista', { id, llave });

// ── Tachar ───────────────────────────────────────────────────────────────────
// Se tacha el regalo entero, un objeto numerado de la foto o una raya libre sobre ella.
export async function tachar(id, rid, { objeto, trazo } = {}) {
  const mid = objeto ? `${rid}_${objeto}` : trazo ? `${rid}_${idAleatorio(8)}` : rid;
  const secreto = idAleatorio(28);
  await pedir('tachar', { id, mid, secreto, trazo });
  return { mid, secreto };
}
export const destachar = (id, mid, secreto) => pedir('destachar', { id, mid, secreto });
export const liberar = (id, llave, mid) => pedir('liberar', { id, llave, mid });

// ── Área privada ─────────────────────────────────────────────────────────────
// El primer usuario y la primera contraseña que se escriben son los que quedan.
const oyentesSesion = new Set();
function ponerSesion(s) {
  if (s === sesion) return;
  sesion = s;
  try { s ? sessionStorage.setItem(SESION, s) : sessionStorage.removeItem(SESION); } catch { /* sin almacenamiento */ }
  oyentesSesion.forEach((o) => o(!!s));
}

export const privadoSinEstrenar = async () => !(await pedir('estrenado'));
export const entrar = async (usuario, clave) => ponerSesion(await pedir('entrar', { usuario, clave }));
export async function salir() { const s = sesion; ponerSesion(null); await pedir('salir', { sesion: s }); }
export function observarSesion(cb) {
  let vivo = true;
  (async () => {
    // Al reiniciar el servidor las sesiones caducan.
    if (sesion && !(await pedir('sesionViva', { sesion }).catch(() => true))) ponerSesion(null);
    if (!vivo) return;
    oyentesSesion.add(cb);
    cb(!!sesion);
  })();
  return () => { vivo = false; oyentesSesion.delete(cb); };
}
export const observarTodas = (cb) => observar('todas', () => ({ sesion }), cb);
export const llaveDeLista = (id) => pedir('llaveDeLista', { sesion, id });
export const observarPersonas = (cb) => observar('personas', () => ({ sesion }), cb);
export const guardarPersona = ({ id, nombre, orden }) => pedir('guardarPersona', { sesion, persona: { id, nombre, orden } });
export const borrarPersona = (pid) => pedir('borrarPersona', { sesion, pid });
export const observarIdeas = (pid, cb) => observar('ideas', () => ({ sesion, pid }), cb);
export const guardarIdea = (pid, { id, texto, foto, orden, enlace }) => pedir('guardarIdea', { sesion, pid, idea: { id, texto, foto, orden, enlace } });
export const borrarIdea = (pid, iid) => pedir('borrarIdea', { sesion, pid, iid });
