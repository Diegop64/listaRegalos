// Lo que recuerda ESTE dispositivo y nunca sale de él: qué listas has abierto,
// las llaves de las listas que has creado y qué regalos has tachado tú.
const CLAVE = 'listaRegalos.dispositivo';

function leer() {
  try { return { listas: {}, tachados: {}, ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return { listas: {}, tachados: {} }; }
}
function cambiar(fn) {
  const d = leer();
  fn(d);
  try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch { /* navegación privada sin almacenamiento */ }
}

export const nombreDe = (id) => leer().listas[id]?.nombre ?? '';
export const llaveDe = (id) => leer().listas[id]?.llave ?? null;
// 'mia' si los regalos son para quien usa este dispositivo; 'regalo' si viene a comprar.
export const papelEn = (id) => leer().listas[id]?.papel ?? (Object.keys(misTachados(id)).length ? 'regalo' : null);
export const recordarLista = (id, datos) => cambiar((d) => { d.listas[id] = { ...d.listas[id], ...datos }; });
export const olvidarLista = (id) => cambiar((d) => { delete d.listas[id]; delete d.tachados[id]; });

export const modoVista = () => (leer().modo === 'cuadricula' ? 'cuadricula' : 'lista');
export const recordarModo = (modo) => cambiar((d) => { d.modo = modo; });

// Cierto solo la primera vez que se pregunta por algo en este dispositivo.
export function primeraVez(que) {
  if (leer().visto?.[que]) return false;
  cambiar((d) => { d.visto = { ...d.visto, [que]: true }; });
  return true;
}

export const misTachados = (id) => leer().tachados[id] ?? {};
export const recordarTachado = (id, regalo, datos) => cambiar((d) => { (d.tachados[id] ??= {})[regalo] = datos; });
export const olvidarTachado = (id, regalo) => cambiar((d) => { delete d.tachados[id]?.[regalo]; });
