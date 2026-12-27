// Crea elementos sin innerHTML: lo que escribe la gente nunca se interpreta como HTML.
export function h(etiqueta, props = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat().filter((x) => x != null && x !== false));
  return el;
}

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function idAleatorio(largo = 14) {
  let id = '';
  while (id.length < largo) {
    for (const b of crypto.getRandomValues(new Uint8Array(largo))) {
      // Se descartan los bytes altos para que todas las letras salgan igual de probables.
      if (b < LETRAS.length * 4 && id.length < largo) id += LETRAS[b % LETRAS.length];
    }
  }
  return id;
}

export async function sha256(texto) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function fallo(codigo, mensaje) {
  return Object.assign(new Error(mensaje), { codigo });
}

// ── Fotos ────────────────────────────────────────────────────────────────────
// Se reducen en el propio móvil y se guardan dentro del documento de Firestore,
// así no hace falta Storage. De paso se pierden los datos ocultos de la foto
// (ubicación, modelo de móvil...).
// Pesos en caracteres; firestore.rules admite hasta 700 000.
const NORMAL = { ladoMax: 1000, pesoMax: 260_000 };
const GRANDE = { ladoMax: 1700, pesoMax: 640_000 }; // para que se lea una lista escrita a mano

export async function comprimirFoto(archivo, grande = false) {
  const { ladoMax, pesoMax } = grande ? GRANDE : NORMAL;
  let mapa;
  try {
    mapa = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw fallo('foto', 'No se puede leer esa foto. Prueba con una en JPG o PNG.');
  }
  const lienzo = document.createElement('canvas');
  const ctx = lienzo.getContext('2d');
  try {
    for (let lado = ladoMax; lado >= 300; lado *= 0.75) {
      const escala = Math.min(1, lado / Math.max(mapa.width, mapa.height));
      lienzo.width = Math.max(1, Math.round(mapa.width * escala));
      lienzo.height = Math.max(1, Math.round(mapa.height * escala));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
      for (const calidad of [0.82, 0.68, 0.54]) {
        const datos = lienzo.toDataURL('image/jpeg', calidad);
        if (datos.length <= pesoMax) return datos;
      }
    }
  } finally {
    mapa.close();
  }
  throw fallo('foto', 'Esa foto pesa demasiado. Prueba con otra.');
}

export const esFoto = (f) => typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(f);

const comoUrl = (t) => { try { return new URL(t); } catch { return null; } };

// ── Enlaces de tienda ────────────────────────────────────────────────────────
// Acepta lo que la gente pega: la dirección sola, sin https, o el texto que
// comparte la app de Amazon con el enlace en medio. Devuelve null si no hay enlace.
export function leerEnlace(escrito) {
  const t = escrito.trim();
  if (!t) return '';
  const dentro = t.match(/https?:\/\/\S+/i)?.[0] ?? (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? `https://${t}` : null);
  const url = dentro && comoUrl(dentro);
  return url && url.href.length <= 2000 ? url.href : null;
}

// Solo se enlaza http y https, venga lo que venga de la base de datos.
export function enlaceTienda(direccion) {
  const url = typeof direccion === 'string' && /^https?:\/\//i.test(direccion) && comoUrl(direccion);
  if (!url) return null;
  return h('a', { class: 'tienda', href: url.href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Ver en ${tienda(direccion)}` }, tienda(direccion));
}

export const tienda = (direccion) => comoUrl(direccion)?.hostname.replace(/^www\./, '') ?? '';

// Separa las direcciones que haya dentro de un texto.
export function sinEnlaces(texto) {
  const enlaces = texto.match(/https?:\/\/\S+/gi) ?? [];
  return { limpio: enlaces.reduce((t, e) => t.replace(e, ''), texto).trim(), enlaces };
}

// ── Texto con enlaces ────────────────────────────────────────────────────────
// Si alguien pega la dirección de una tienda, se muestra como enlace corto.
export function conEnlaces(texto) {
  return texto.split(/(https?:\/\/\S+)/g).filter(Boolean).map((trozo) => {
    if (!/^https?:\/\//.test(trozo)) return trozo;
    try {
      const url = new URL(trozo);
      return h('a', { href: url.href, target: '_blank', rel: 'noopener noreferrer' }, `Ver en ${url.hostname.replace(/^www\./, '')}`);
    } catch {
      return trozo;
    }
  });
}

// ── Avisos y diálogos ────────────────────────────────────────────────────────
const caja = document.getElementById('aviso');
let temporizador;
export function avisar(mensaje, accion) {
  // Si hay una ventana abierta, dentro de ella: si no, quedaría tapado.
  (document.querySelector('dialog[open]') ?? document.body).append(caja);
  clearTimeout(temporizador);
  const cerrar = () => caja.replaceChildren();
  caja.replaceChildren(
    h('div', { class: 'aviso' }, h('span', {}, mensaje),
      accion && h('button', { type: 'button', onclick: () => { cerrar(); accion.hacer(); } }, accion.texto)),
  );
  temporizador = setTimeout(cerrar, accion ? 8000 : 5000);
}

export function avisarError(e) {
  console.error(e);
  avisar(e.codigo ? e.message : 'No se ha podido guardar. Comprueba la conexión e inténtalo otra vez.');
}

function dialogo(contenido, valorDe) {
  return new Promise((resolver) => {
    const d = h('dialog', { class: 'dialogo' }, contenido);
    d.addEventListener('close', () => { d.remove(); resolver(d.returnValue === 'si' ? valorDe() : null); });
    document.body.append(d);
    d.showModal();
  });
}

const botonera = (si, peligro) => h('div', { class: 'botonera' },
  h('button', { class: 'boton suave', value: 'no', formnovalidate: true }, 'Cancelar'),
  h('button', { class: peligro ? 'boton peligro' : 'boton', value: 'si' }, si));

export const confirmar = (titulo, texto, si, peligro = true) => dialogo(
  h('form', { method: 'dialog' }, h('h2', {}, titulo), h('p', {}, texto), botonera(si, peligro)), () => true);

export function pedirTexto(titulo, valor, si) {
  const campo = h('input', { class: 'campo', value: valor, maxlength: '60', required: true, 'aria-label': titulo, autocomplete: 'off' });
  // El botón de guardar va primero en el orden del formulario para que Intro guarde.
  const forma = h('form', { method: 'dialog' }, h('h2', {}, titulo), campo, botonera(si));
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); forma.querySelector('[value=si]').click(); }
  });
  return dialogo(forma, () => campo.value.trim());
}

export function verFoto(foto, texto) {
  const d = h('dialog', { class: 'visor', onclick: () => d.close() },
    h('div', { class: 'marco' }, h('img', { src: foto, alt: texto || 'Foto del regalo' })),
    h('div', { class: 'botonera' },
      h('button', { class: 'boton claro', type: 'button' }, 'Cerrar')));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

export async function compartir(url, titulo) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: titulo, url }); } catch (e) { if (e.name !== 'AbortError') copiar(url); }
    return;
  }
  copiar(url);
}

export async function copiar(url) {
  try {
    await navigator.clipboard.writeText(url);
    avisar('Enlace copiado.');
  } catch {
    pedirTexto('Copia este enlace', url, 'Hecho');
  }
}

export const enlaceA = (origen, ruta) => `${origen}${location.pathname}#/${ruta}`;
