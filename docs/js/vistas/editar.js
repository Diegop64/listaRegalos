// Lo que ve quien ha creado la lista. No muestra lo tachado: es sorpresa.
import { h, idAleatorio, avisar, avisarError, confirmar, pedirTexto } from '../util.js';
import { datos } from '../datos/index.js';
import * as disp from '../dispositivo.js';
import { cabecera, compositor, filaEditable, filas } from './componentes.js';

const AVISO_QUITAR = ['¿Seguro que quieres quitarlo?', 'Es posible que alguien lo haya comprado ya. Si es así, le saldrá un aviso de que lo has quitado.', 'Quitar'];

// admin: { llave, volver, alBorrar } cuando se abre desde la administración.
export async function vista(pagina, [id, llaveEnlace], { alSalir, vivo, admin }) {
  let llave = admin?.llave ?? disp.llaveDe(id);
  if (!llave && llaveEnlace) {
    try {
      await datos.comprobarLlave(id, llaveEnlace);
      llave = llaveEnlace;
      disp.recordarLista(id, { nombre: '…', llave });
    } catch (e) { avisarError(e); }
    if (!vivo()) return;
  }
  if (!llave) { location.replace(`#/l/${id}`); return; }
  // La llave no se queda en la barra de direcciones, por si alguien copia de ahí el enlace.
  if (llaveEnlace) history.replaceState(null, '', `#/editar/${id}`);

  const titulo = h('h1', {}, '…');
  const ul = h('ul', { class: 'regalos' });
  const verTachado = h('a', { class: 'enlace', href: `#/l/${id}`, hidden: true }, 'Ver lo tachado');
  const main = h('main', { class: 'hoja' },
    cabecera(titulo, { volver: admin?.volver ?? '#/', accion: !admin && h('button', { class: 'boton', type: 'button', onclick: terminar }, 'Terminar') }),
    compositor({
      etiqueta: 'Nuevo regalo', ejemplo: 'Un regalo', boton: 'Añadir', conVarios: true,
      guardar: (r) => datos.guardarRegalo(id, llave, { ...r, id: idAleatorio(), orden: Date.now() }),
    }),
    ul,
    h('footer', { class: 'pie' }, verTachado,
      h('button', { class: 'enlace', type: 'button', onclick: renombrar }, 'Cambiar nombre'),
      h('button', { class: 'enlace', type: 'button', onclick: borrar }, 'Borrar lista')));
  let nombre = '';
  let cuantos = 0;
  pagina.append(main);

  function terminar() {
    if (!cuantos) { avisar('Apunta al menos un regalo antes de compartirla.'); return; }
    location.hash = `/hecha/${id}`;
  }

  async function renombrar() {
    const n = await pedirTexto('¿Para quién son los regalos?', nombre, 'Guardar');
    if (n && n !== nombre) datos.renombrarLista(id, llave, n).catch(avisarError);
  }
  async function borrar() {
    if (!await confirmar(`¿Borrar la lista de ${nombre}?`, 'Desaparecerá para todos, con lo que ya estuviera tachado. No se puede recuperar.', 'Borrar lista')) return;
    borrando = true;
    try {
      await datos.borrarLista(id, llave);
      disp.olvidarLista(id);
      location.hash = admin?.alBorrar ?? '/';
      avisar('Lista borrada.');
    } catch (e) { borrando = false; avisarError(e); }
  }
  let borrando = false;

  const pintar = filas(ul, (r) => filaEditable(r, {
    conVarios: true,
    guardar: async (nuevo) => {
      // Las rayas dependen de la foto: si cambia, lo tachado encima ya no vale.
      const otra = nuevo.varios !== !!r.varios || (nuevo.varios && nuevo.foto !== r.foto);
      const quitaObjetos = r.objetos?.some((o) => !nuevo.objetos.some((n) => n.id === o.id));
      if (!otra && quitaObjetos && !await confirmar(...AVISO_QUITAR)) return false;
      if (!otra) return datos.guardarRegalo(id, llave, nuevo);
      if (!await confirmar('¿Cambiar la foto?', 'Es posible que alguien haya comprado ya algo de aquí. Se borrará lo tachado y le saldrá un aviso.', 'Cambiar')) return false;
      await datos.guardarRegalo(id, llave, { ...nuevo, id: idAleatorio() });
      await datos.borrarRegalo(id, llave, r.id);
    },
    quitar: async () => {
      if (await confirmar(...AVISO_QUITAR)) {
        datos.borrarRegalo(id, llave, r.id).catch(avisarError);
      }
    },
  }));

  alSalir(datos.observarLista(id, (l) => {
    if (borrando) return;
    if (!l) {
      disp.olvidarLista(id);
      titulo.textContent = 'Esta lista ya no existe';
      main.replaceChildren(titulo, h('a', { class: 'boton', href: '#/' }, 'Ir al inicio'));
      return;
    }
    nombre = l.nombre;
    titulo.textContent = nombre;
    document.title = `Regalos para ${nombre}`;
    verTachado.hidden = !!admin || l.sorpresa !== false; // en la propia, lo tachado es sorpresa
    if (!admin) disp.recordarLista(id, { nombre });
  }));
  alSalir(datos.observarRegalos(id, (lista) => {
    cuantos = lista.length;
    // Lo último que apuntas, arriba del todo.
    pintar([...lista].reverse());
  }));
}
