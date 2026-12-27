// CONEXIÓN CON FIRESTORE. Se activa sola al rellenar js/config.js.
//
// Cómo se guarda:
//   listas/{id}                    nombre, sorpresa (si es para quien hace la lista)
//   listas/{id}/secreto/llave      llave de edición (solo la lee la cuenta de administración)
//   listas/{id}/regalos/{rid}      texto, foto, enlace, orden, varios (si la foto tiene varios
//                                  regalos) y objetos: [{ id, x, y, texto, enlace }]
//   listas/{id}/marcas/{rid}       regalo entero: tachado sí o no, y un candado aleatorio
//   listas/{id}/marcas/{rid}_{x}   objeto numerado de una foto, o raya sobre ella con
//                                  su posición (x1, y1, x2, y2)
//   privado/{pid}                  nombre de la persona, orden
//   privado/{pid}/ideas/{iid}      texto, foto, enlace, orden
//
// Privacidad: quien tacha no inicia sesión y no se guarda nombre, dispositivo
// ni hora. El candado es distinto en cada tachado, así que tampoco se puede
// saber si dos regalos los ha tachado la misma persona.
import { firebaseConfig, RECORDAR_SESION } from '../config.js';
import { idAleatorio, sha256, fallo } from '../util.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const [{ initializeApp }, fs] = await Promise.all([
  import(`${SDK}/firebase-app.js`),
  import(`${SDK}/firebase-firestore.js`),
]);
const app = initializeApp(firebaseConfig);
const db = fs.getFirestore(app);
const { doc, collection, onSnapshot, writeBatch, runTransaction, serverTimestamp } = fs;

const refLista = (id) => doc(db, 'listas', id);
const refLlave = (id) => doc(db, 'listas', id, 'secreto', 'llave');
const refRegalo = (id, rid) => doc(db, 'listas', id, 'regalos', rid);
const refMarca = (id, mid) => doc(db, 'listas', id, 'marcas', mid);
const refMarcas = (id) => collection(db, 'listas', id, 'marcas');

function traducir(e, siDenegado) {
  if (e.codigo) return e;
  if (e.code === 'permission-denied') return siDenegado;
  if (e.code === 'unavailable') return fallo('red', 'Sin conexión. Inténtalo cuando vuelvas a tener internet.');
  if (e.code === 'resource-exhausted') return fallo('cuota', 'Se ha alcanzado el límite gratuito de Firestore por hoy.');
  return e;
}

// Sin conexión, Firestore puede responder "no hay nada" sin haberlo comprobado.
// Por eso se ignoran los vacíos que vienen de la caché y se espera al servidor.
const ATENTO = { includeMetadataChanges: true };
function observarDoc(ref, cb, alFallar = console.error) {
  return onSnapshot(ref, ATENTO, (s) => {
    if (!s.exists() && s.metadata.fromCache) return;
    cb(s.exists() ? s.data() : null);
  }, alFallar);
}
const observarOrdenados = (ref, cb, alFallar = console.error) => onSnapshot(fs.query(ref, fs.orderBy('orden')), ATENTO,
  (s) => { if (!(s.empty && s.metadata.fromCache)) cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))); }, alFallar);

export const origen = async () => location.origin;

// ── Listas ───────────────────────────────────────────────────────────────────
export async function crearLista(nombre, sorpresa) {
  const id = idAleatorio(), llave = idAleatorio(28);
  const lote = writeBatch(db);
  lote.set(refLlave(id), { llave, nonce: '', prueba: '', hora: serverTimestamp() });
  lote.set(refLista(id), { nombre, sorpresa });
  try { await lote.commit(); } catch (e) { throw traducir(e, fallo('reglas', 'Firestore ha rechazado la lista. Revisa que hayas publicado firestore.rules.')); }
  return { id, llave };
}

// Cada cambio del dueño lleva, en el mismo lote, la prueba de que tiene la llave.
// Las reglas la comprueban sin que la llave se pueda leer nunca.
async function comoDueno(id, llave, anadirCambios = () => {}) {
  const nonce = idAleatorio();
  const lote = writeBatch(db);
  lote.update(refLlave(id), { nonce, prueba: await sha256(llave + nonce), hora: serverTimestamp() });
  anadirCambios(lote);
  try { await lote.commit(); } catch (e) { throw traducir(e, fallo('llave', 'Este enlace no permite editar la lista.')); }
}

export const comprobarLlave = (id, llave) => comoDueno(id, llave);
export const observarLista = (id, cb) => observarDoc(refLista(id), cb);
export const observarRegalos = (id, cb) => observarOrdenados(collection(db, 'listas', id, 'regalos'), cb);
export const observarMarcas = (id, cb) => onSnapshot(refMarcas(id), ATENTO,
  (s) => !(s.empty && s.metadata.fromCache) && cb(s.docs.filter((d) => d.data().tachado).map((d) => {
    const { x1, y1, x2, y2 } = d.data();
    return { id: d.id, trazo: x1 === undefined ? undefined : { x1, y1, x2, y2 } };
  })), console.error);

export const renombrarLista = (id, llave, nombre) => comoDueno(id, llave, (l) => l.update(refLista(id), { nombre }));
export const guardarRegalo = (id, llave, { id: rid, texto, foto, orden, varios = false, enlace = '', objetos = [] }) =>
  comoDueno(id, llave, (l) => l.set(refRegalo(id, rid), { texto, foto, orden, varios, enlace, objetos }));

// En tandas: las reglas limitan cuántas comprobaciones caben en un lote (20).
async function borrarEnTandas(id, llave, refs) {
  for (let i = 0; i < refs.length; i += 16) {
    await comoDueno(id, llave, (l) => refs.slice(i, i + 16).forEach((r) => l.delete(r)));
  }
}
export async function borrarRegalo(id, llave, rid) {
  const { docs } = await fs.getDocs(refMarcas(id));
  await borrarEnTandas(id, llave, [refRegalo(id, rid), ...docs.filter((d) => d.id.split('_')[0] === rid).map((d) => d.ref)]);
}

export async function borrarLista(id, llave) {
  const [regalos, marcas] = await Promise.all([fs.getDocs(collection(db, 'listas', id, 'regalos')), fs.getDocs(refMarcas(id))]);
  await borrarEnTandas(id, llave, [...regalos.docs, ...marcas.docs].map((d) => d.ref));
  await comoDueno(id, llave, (l) => l.delete(refLista(id)));
}

// ── Tachar ───────────────────────────────────────────────────────────────────
// En transacción: si dos personas tachan a la vez, solo entra una.
// Se tacha el regalo entero, un objeto numerado de la foto o una raya libre sobre ella.
export async function tachar(id, rid, { objeto, trazo } = {}) {
  const mid = objeto ? `${rid}_${objeto}` : trazo ? `${rid}_${idAleatorio(8)}` : rid;
  const secreto = idAleatorio(28), candado = await sha256(secreto);
  try {
    await runTransaction(db, async (t) => {
      const m = await t.get(refMarca(id, mid));
      if (m.exists() && m.data().tachado) throw fallo('ocupado', 'Alguien lo acaba de tachar antes que tú.');
      t.set(refMarca(id, mid), { tachado: true, candado, ...trazo });
    });
  } catch (e) { throw traducir(e, fallo('quitado', 'No se ha podido tachar: puede que ya no esté en la lista.')); }
  return { mid, secreto };
}

// El secreto solo lo tiene el dispositivo que tachó; al usarlo deja de servir.
export async function destachar(id, mid, secreto) {
  try {
    await fs.updateDoc(refMarca(id, mid), { tachado: false, secreto });
  } catch (e) { throw traducir(e, fallo('ajeno', 'Solo puede deshacerlo quien lo tachó.')); }
}
export const liberar = (id, llave, mid) => comoDueno(id, llave, (l) => l.delete(refMarca(id, mid)));

// ── Área privada ─────────────────────────────────────────────────────────────
// Firebase Auth solo se carga al entrar aquí; quien ve o tacha listas no la usa.
let promesaAuth;
function cargarAuth() {
  return (promesaAuth ??= (async () => {
    const m = await import(`${SDK}/firebase-auth.js`);
    const auth = m.getAuth(app);
    await m.setPersistence(auth, RECORDAR_SESION ? m.browserLocalPersistence : m.browserSessionPersistence);
    return { m, auth };
  })());
}

export const privadoSinEstrenar = () => false;
// Firebase pide un correo; si se escribe un usuario a secas, se le pone este final.
const comoCorreo = (usuario) => (usuario.includes('@') ? usuario.trim() : `${usuario.trim().toLowerCase()}@listaregalos.example`);
const oyentesSesion = new Set();
let comprobando = false; // mientras se comprueba la cuenta, aún no se da por dentro
export async function entrar(usuario, clave) {
  const { m, auth } = await cargarAuth();
  comprobando = true;
  try {
    await m.signInWithEmailAndPassword(auth, comoCorreo(usuario), clave);
    // Quién administra lo deciden las reglas, no la web.
    await fs.getDocs(fs.query(collection(db, 'privado'), fs.limit(1)));
  } catch (e) {
    if (e.code === 'permission-denied') { await m.signOut(auth); throw fallo('clave', 'Esta cuenta no es la de administración. Revisa el correo en firestore.rules.'); }
    if (e.code === 'auth/too-many-requests') throw fallo('clave', 'Demasiados intentos. Espera unos minutos.');
    if (e.code === 'auth/network-request-failed') throw fallo('red', 'Sin conexión. Inténtalo cuando vuelvas a tener internet.');
    if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials', 'auth/invalid-email'].includes(e.code)) throw fallo('clave', 'El usuario o la contraseña no son correctos.');
    throw fallo('auth', `Falta activar el acceso con contraseña en Firebase (${e.code}).`);
  } finally { comprobando = false; }
  oyentesSesion.forEach((o) => o(true));
}
export async function salir() { const { m, auth } = await cargarAuth(); await m.signOut(auth); }
export function observarSesion(cb) {
  let cortar = () => {}, vivo = true;
  cargarAuth().then(({ m, auth }) => { if (vivo) cortar = m.onAuthStateChanged(auth, (u) => { if (!comprobando) cb(!!u); }); }, console.error);
  oyentesSesion.add(cb);
  return () => { vivo = false; oyentesSesion.delete(cb); cortar(); };
}

// Todas las listas, con cuánto hay tachado en cada una. Solo lo permite la cuenta de administración.
export const observarTodas = (cb) => onSnapshot(collection(db, 'listas'), async ({ docs }) => {
  const contar = async (consulta) => (await fs.getCountFromServer(consulta)).data().count;
  cb(await Promise.all(docs.map(async (d) => ({
    id: d.id, nombre: d.data().nombre,
    regalos: await contar(collection(db, 'listas', d.id, 'regalos')),
    tachados: await contar(fs.query(refMarcas(d.id), fs.where('tachado', '==', true))),
  }))));
}, console.error);
export const llaveDeLista = async (id) => (await fs.getDoc(refLlave(id))).data().llave;

const refPersona = (pid) => doc(db, 'privado', pid);
const refIdeas = (pid) => collection(db, 'privado', pid, 'ideas');
export const observarPersonas = (cb) => observarOrdenados(collection(db, 'privado'), cb);
export const guardarPersona = ({ id, nombre, orden }) => fs.setDoc(refPersona(id), { nombre, orden });
export async function borrarPersona(pid) {
  const { docs } = await fs.getDocs(refIdeas(pid));
  for (let i = 0; i < docs.length; i += 400) {
    const lote = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
    await lote.commit();
  }
  await fs.deleteDoc(refPersona(pid));
}
export const observarIdeas = (pid, cb) => observarOrdenados(refIdeas(pid), cb);
export const guardarIdea = (pid, { id, texto, foto, orden, enlace = '' }) => fs.setDoc(doc(refIdeas(pid), id), { texto, foto, orden, enlace });
export const borrarIdea = (pid, id) => fs.deleteDoc(doc(refIdeas(pid), id));
