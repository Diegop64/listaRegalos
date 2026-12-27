// Rutas (van detrás de # para que la app funcione en cualquier alojamiento y
// para que los identificadores de las listas no lleguen al servidor web):
//   #/                    inicio
//   #/l/ID                lista para quien va a regalar
//   #/editar/ID           editar una lista creada en este dispositivo
//   #/editar/ID/LLAVE     lo mismo desde otro dispositivo (enlace para gestionarla)
//   #/hecha/ID            lista terminada: los dos enlaces
//   #/privado...           área privada (administración e ideas)
import { h } from './util.js';

const raiz = document.getElementById('app');
let limpiar = () => {};
let turno = 0;

const VISTAS = {
  '': () => import('./vistas/inicio.js'),
  l: () => import('./vistas/lista.js'),
  editar: () => import('./vistas/editar.js'),
  hecha: () => import('./vistas/hecha.js'),
  privado: () => import('./vistas/privado.js'),
};

async function navegar() {
  const mio = ++turno;
  const [nombre = '', ...partes] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  limpiar();
  limpiar = () => {};
  document.querySelectorAll('dialog').forEach((d) => d.close());
  try {
    const { vista } = await (VISTAS[nombre] ?? VISTAS[''])();
    if (mio !== turno) return;
    // Cada vista recibe una función para registrar lo que hay que apagar al salir.
    const apagar = [];
    limpiar = () => apagar.forEach((f) => f());
    const vivo = () => mio === turno;
    const pagina = h('div', { class: 'pagina' });
    raiz.replaceChildren(pagina);
    scrollTo(0, 0);
    await vista(pagina, partes, { alSalir: (f) => (vivo() ? apagar.push(f) : f()), vivo });
  } catch (e) {
    console.error(e);
    if (mio !== turno) return;
    raiz.replaceChildren(h('main', { class: 'hoja' },
      h('h1', {}, 'No se ha podido abrir'),
      h('p', {}, 'Comprueba tu conexión y vuelve a intentarlo.'),
      h('button', { class: 'boton', onclick: () => location.reload() }, 'Reintentar')));
  }
}

addEventListener('hashchange', navegar);
navegar();
