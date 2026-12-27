// Área privada de quien administra la app:
//   #/privado                      todas las listas
//   #/privado/listas/ID            una lista, con lo tachado
//   #/privado/listas/ID/editar     corregirla
//   #/privado/ideas[/PERSONA]      ideas de regalo que se te van ocurriendo
import { h, idAleatorio, avisarError, confirmar, pedirTexto, copiar, enlaceA } from '../util.js';
import { datos } from '../datos/index.js';
import { cabecera, compositor, filaEditable, filas } from './componentes.js';
import { vista as verLista } from './lista.js';
import { vista as editarLista } from './editar.js';

export function vista(pagina, [seccion, id, accion], { alSalir, vivo }) {
  document.title = 'Área privada';
  let apagar = [];
  const parar = () => { apagar.forEach((f) => f()); apagar = []; };
  alSalir(parar);
  pagina.append(h('p', { class: 'cargando' }, 'Cargando…'));
  let turno = 0;
  alSalir(() => { turno++; });
  alSalir(datos.observarSesion((dentro) => {
    const mio = ++turno;
    parar();
    pagina.replaceChildren();
    const sigue = () => vivo() && mio === turno;
    const apagarLuego = (f) => (sigue() ? apagar.push(f) : f());
    if (!dentro) puerta(pagina, sigue);
    else if (seccion === 'ideas') personas(pagina, id, apagarLuego);
    else if (seccion === 'listas' && id) unaLista(pagina, id, accion, { alSalir: apagarLuego, vivo: sigue }).catch(avisarError);
    else todas(pagina, apagarLuego);
  }));
}

async function puerta(pagina, sigue) {
  let nueva = false;
  try { nueva = await datos.privadoSinEstrenar(); } catch (e) { avisarError(e); }
  if (!sigue()) return;
  const usuario = h('input', { class: 'campo', id: 'usuario', required: true, maxlength: '100', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' });
  const clave = h('input', { class: 'campo', id: 'clave', type: 'password', required: true, autocomplete: nueva ? 'new-password' : 'current-password' });
  const error = h('p', { class: 'error', role: 'alert' });
  const boton = h('button', { class: 'boton' }, nueva ? 'Crear mi cuenta' : 'Entrar');
  pagina.append(h('main', { class: 'hoja' }, cabecera(h('h1', {}, 'Área privada'), { volver: '#/' }),
    h('form', {
      class: 'crear',
      onsubmit: async (e) => {
        e.preventDefault();
        boton.disabled = true;
        error.textContent = '';
        try { await datos.entrar(usuario.value, clave.value); } catch (err) {
          error.textContent = err.codigo ? err.message : 'No se ha podido entrar. Comprueba la conexión.';
          boton.disabled = false;
          clave.select();
        }
      },
    }, h('label', { for: 'usuario' }, nueva ? 'Elige un usuario' : 'Usuario'), usuario, h('label', { for: 'clave' }, nueva ? 'Elige una contraseña' : 'Contraseña'), clave, error, h('div', { class: 'botonera' }, boton))));
  usuario.focus();
}

const marco = (cual, ...contenido) => h('main', { class: 'hoja' },
  cabecera(h('h1', {}, 'Área privada'), { volver: '#/', accion: h('button', { class: 'enlace', type: 'button', onclick: () => datos.salir().catch(avisarError) }, 'Salir') }),
  h('nav', { class: 'pestanas', 'aria-label': 'Secciones' },
    h('a', { href: '#/privado', 'aria-current': cual === 'listas' ? 'page' : null }, 'Listas'),
    h('a', { href: '#/privado/ideas', 'aria-current': cual === 'ideas' ? 'page' : null }, 'Mis ideas')),
  ...contenido);

function todas(pagina, alSalir) {
  const ul = h('ul', { class: 'guardadas' });
  const vacia = h('p', { class: 'nota', hidden: true }, 'Todavía no hay ninguna lista.');
  pagina.append(marco('listas', vacia, ul));
  alSalir(datos.observarTodas((listas) => {
    vacia.hidden = listas.length > 0;
    ul.replaceChildren(...listas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((l) => h('li', {},
      h('a', { href: `#/privado/listas/${l.id}` }, h('span', { class: 'texto' }, l.nombre),
        h('span', { class: 'detalle' }, !l.regalos ? 'Vacía' : l.tachados === 1 ? '1 tachado' : l.tachados ? `${l.tachados} tachados` : '')))));
  }));
}

// Una lista cualquiera, con las mismas pantallas que usa todo el mundo.
async function unaLista(pagina, id, accion, { alSalir, vivo }) {
  const [llave, origen] = await Promise.all([datos.llaveDeLista(id), datos.origen()]);
  if (!vivo()) return;
  const aqui = `/privado/listas/${id}`;
  if (accion === 'editar') { editarLista(pagina, [id], { alSalir, vivo, admin: { llave, volver: `#${aqui}`, alBorrar: '/privado' } }); return; }
  const copia = (texto, ruta) => h('button', { class: 'enlace', type: 'button', onclick: () => copiar(enlaceA(origen, ruta)) }, texto);
  const pie = h('footer', { class: 'pie' }, h('a', { class: 'enlace', href: `#${aqui}/editar` }, 'Editar'),
    copia('Copiar enlace para regalar', `l/${id}`), copia('Copiar enlace para gestionarla', `editar/${id}/${llave}`));
  verLista(pagina, [id], { alSalir, vivo, admin: { llave, volver: '#/privado', pie } });
}

function personas(pagina, pid, alSalir) {
  const nav = h('nav', { class: 'personas', 'aria-label': 'Personas' });
  const nombre = h('input', { class: 'campo', maxlength: '60', required: true, placeholder: 'Añadir persona', 'aria-label': 'Nombre de la persona', autocomplete: 'off' });
  const zona = h('section', { class: 'ideas' });
  pagina.append(
    marco('ideas',
      h('form', {
        class: 'en-linea nueva-persona',
        onsubmit: (e) => {
          e.preventDefault();
          const n = nombre.value.trim();
          if (!n) return;
          const id = idAleatorio();
          nombre.value = '';
          datos.guardarPersona({ id, nombre: n, orden: Date.now() }).then(() => { location.hash = `/privado/ideas/${id}`; }, avisarError);
        },
      }, nombre, h('button', { class: 'boton' }, 'Añadir')),
      nav, zona));

  let abierta;
  alSalir(datos.observarPersonas((lista) => {
    nav.replaceChildren(...lista.map((p) => h('a', { href: `#/privado/ideas/${p.id}`, 'aria-current': p.id === pid ? 'page' : null }, p.nombre)));
    const p = lista.find((x) => x.id === pid);
    if (!p) {
      abierta?.(); abierta = null;
      zona.replaceChildren(h('p', { class: 'nota' }, lista.length ? 'Elige a una persona.' : 'Añade a la primera persona.'));
    } else if (!abierta) {
      abierta = ideas(zona, p);
    } else {
      zona.querySelector('h2').textContent = `Ideas para ${p.nombre}`;
      abierta.persona = p;
    }
  }));
  alSalir(() => abierta?.());
}

function ideas(zona, inicial) {
  const pid = inicial.id;
  const ul = h('ul', { class: 'regalos' });
  const guardar = (i) => datos.guardarIdea(pid, i);
  const pintar = filas(ul, (r) => filaEditable(r, {
    guardar,
    quitar: async () => { if (await confirmar('¿Quitar esta idea?', 'No se puede recuperar.', 'Quitar')) datos.borrarIdea(pid, r.id).catch(avisarError); },
  }));
  const cortar = datos.observarIdeas(pid, (lista) => { pintar([...lista].reverse()); });
  cortar.persona = inicial;

  zona.replaceChildren(h('h2', {}, `Ideas para ${inicial.nombre}`),
    compositor({ etiqueta: 'Nueva idea', ejemplo: 'Una idea', boton: 'Apuntar', guardar: (r) => guardar({ ...r, id: idAleatorio(), orden: Date.now() }) }),
    ul,
    h('footer', { class: 'pie' },
      h('button', {
        class: 'enlace', type: 'button', onclick: async () => {
          const n = await pedirTexto('Nombre', cortar.persona.nombre, 'Guardar');
          if (n) datos.guardarPersona({ ...cortar.persona, nombre: n }).catch(avisarError);
        },
      }, 'Cambiar nombre'),
      h('button', {
        class: 'enlace', type: 'button', onclick: async () => {
          if (!await confirmar(`¿Borrar a ${cortar.persona.nombre}?`, 'Se borran también todas sus ideas. No se puede recuperar.', 'Borrar')) return;
          datos.borrarPersona(pid).then(() => { location.hash = '/privado/ideas'; }, avisarError);
        },
      }, 'Borrar persona')));
  return cortar;
}
