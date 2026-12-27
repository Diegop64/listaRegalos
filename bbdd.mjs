// Base de datos local: un único archivo JSON (bbdd.json) que se lee y se escribe
// en cada operación. Puedes abrirlo, editarlo o borrarlo para empezar de cero.
// Imita las normas de firestore.rules para que aquí pase lo mismo que en Firestore.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';

const huella = (t) => createHash('sha256').update(t).digest('hex');
const fallo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });
const DATOS_MAL = () => fallo('datos', 'Los datos no son válidos.');

const id = (v) => { if (typeof v !== 'string' || !/^[A-Za-z0-9]{1,40}(_[A-Za-z0-9]{1,20})?$/.test(v)) throw DATOS_MAL(); return v; };
const cadena = (v, max, min = 0) => { if (typeof v !== 'string' || v.length < min || v.length > max) throw DATOS_MAL(); return v; };
const numero = (v) => { if (!Number.isFinite(v)) throw DATOS_MAL(); return v; };
const toma = (mapa, clave) => (mapa && Object.hasOwn(mapa, id(clave)) ? mapa[clave] : undefined);
const enOrden = (mapa = {}) => Object.entries(mapa).map(([k, v]) => ({ id: k, ...v })).sort((a, b) => a.orden - b.orden);
const posicion = (v) => { if (numero(v) < 0 || v > 1) throw DATOS_MAL(); return v; };
const enlaceOk = (v = '') => { if (cadena(v, 2000) && !/^https?:\/\//i.test(v)) throw DATOS_MAL(); return v; };
const apunte = ({ texto, foto, orden, enlace }) => ({ texto: cadena(texto, 1000), foto: cadena(foto, 700_000), orden: numero(orden), enlace: enlaceOk(enlace) });
function objetosOk(lista = []) {
  if (!Array.isArray(lista) || lista.length > 40) throw DATOS_MAL();
  return lista.map((o) => ({ id: id(o.id), x: posicion(o.x), y: posicion(o.y), texto: cadena(o.texto, 200), enlace: enlaceOk(o.enlace) }));
}

export function abrirBase(archivo) {
  const sesiones = new Set();
  let cache = { version: null, datos: null };

  const version = () => (existsSync(archivo) ? String(statSync(archivo).mtimeMs) : '0');

  function leer() {
    const v = version();
    if (v !== cache.version) {
      let datos = {};
      if (v !== '0') {
        // Si el archivo está mal escrito no se toca, para no perder nada.
        try { datos = JSON.parse(readFileSync(archivo, 'utf8')); } catch { throw fallo('json', 'bbdd.json tiene un error de formato. Corrígelo o bórralo para empezar de cero.'); }
      }
      cache = { version: v, datos: { listas: {}, ...datos, privado: { personas: {}, ...datos.privado } } };
    }
    return cache.datos;
  }

  function cambiar(fn) {
    const datos = structuredClone(leer());
    const resultado = fn(datos);
    const json = JSON.stringify(datos, null, 2);
    // Se escribe aparte y se cambia de golpe: un corte de luz no deja el archivo a medias.
    const temporal = `${archivo}.tmp`;
    writeFileSync(temporal, json);
    try { renameSync(temporal, archivo); } catch { writeFileSync(archivo, json); } // Windows, si otro programa lo tiene abierto
    cache = { version: version(), datos };
    return resultado;
  }

  const lista = (d, i) => { const l = toma(d.listas, i); if (!l) throw fallo('quitado', 'Esa lista ya no existe.'); return l; };
  const comoDueno = (d, i, llave) => { const l = toma(d.listas, i); if (!l || l.llave !== llave) throw fallo('llave', 'Este enlace no permite editar la lista.'); return l; };
  const persona = (d, p) => { const x = toma(d.privado.personas, p); if (!x) throw fallo('quitado', 'Esa persona ya no existe.'); return x; };
  const enSesion = (s) => { if (!sesiones.has(s)) throw fallo('sesion', 'Vuelve a escribir la contraseña.'); };
  const resumen = (clave, sal) => scryptSync(cadena(clave, 200, 1), sal, 32);

  // Lo único que se puede pedir desde el navegador.
  const operaciones = {
    // Listas
    crearLista({ id: i, llave, nombre, sorpresa }) {
      cambiar((d) => {
        if (toma(d.listas, i)) throw DATOS_MAL();
        d.listas[i] = { nombre: cadena(nombre, 60, 1), sorpresa: sorpresa !== false, llave: cadena(llave, 64, 28), regalos: {}, marcas: {} };
      });
    },
    comprobarLlave({ id: i, llave }) { comoDueno(leer(), i, llave); },
    lista({ id: i }) { const l = toma(leer().listas, i); return l ? { nombre: l.nombre, sorpresa: l.sorpresa !== false } : null; },
    regalos({ id: i }) { return enOrden(toma(leer().listas, i)?.regalos); },
    marcas({ id: i }) {
      return Object.entries(toma(leer().listas, i)?.marcas ?? {}).filter(([, m]) => m.tachado).map(([k, m]) => ({ id: k, trazo: m.trazo }));
    },
    renombrarLista({ id: i, llave, nombre }) { cambiar((d) => { comoDueno(d, i, llave).nombre = cadena(nombre, 60, 1); }); },
    guardarRegalo({ id: i, llave, regalo }) {
      cambiar((d) => { comoDueno(d, i, llave).regalos[id(regalo.id)] = { ...apunte(regalo), varios: regalo.varios === true, objetos: objetosOk(regalo.objetos) }; });
    },
    borrarRegalo({ id: i, llave, rid }) {
      cambiar((d) => {
        const l = comoDueno(d, i, llave);
        delete l.regalos[id(rid)];
        for (const m of Object.keys(l.marcas)) if (m.split('_')[0] === rid) delete l.marcas[m];
      });
    },
    borrarLista({ id: i, llave }) { cambiar((d) => { comoDueno(d, i, llave); delete d.listas[i]; }); },

    // Tachar: no se guarda quién ni cuándo, igual que en Firestore.
    tachar({ id: i, mid, secreto, trazo }) {
      cambiar((d) => {
        const l = lista(d, i);
        const [rid, parte] = id(mid).split('_');
        const regalo = toma(l.regalos, rid);
        if (!regalo || (parte && !trazo && !regalo.objetos?.some((o) => o.id === parte))) throw fallo('quitado', 'Ese regalo ya no está en la lista.');
        if (toma(l.marcas, mid)?.tachado) throw fallo('ocupado', 'Alguien lo acaba de tachar antes que tú.');
        const marca = { tachado: true, candado: huella(cadena(secreto, 64, 28)) };
        if (parte && trazo) marca.trazo = Object.fromEntries(['x1', 'y1', 'x2', 'y2'].map((k) => [k, posicion(trazo[k])]));
        l.marcas[mid] = marca;
      });
    },
    destachar({ id: i, mid, secreto }) {
      cambiar((d) => {
        const l = lista(d, i);
        if (toma(l.marcas, mid)?.candado !== huella(cadena(secreto, 64))) throw fallo('ajeno', 'Solo puede deshacerlo quien lo tachó.');
        delete l.marcas[mid];
      });
    },
    liberar({ id: i, llave, mid }) { cambiar((d) => { delete comoDueno(d, i, llave).marcas[id(mid)]; }); },

    // Área privada
    estrenado() { return !!leer().privado.clave; },
    // desdeAqui lo pone el servidor: solo se puede estrenar la cuenta en el ordenador de la app.
    entrar({ usuario, clave, desdeAqui }) {
      const { privado } = leer();
      const quien = cadena(usuario, 100, 1).trim().toLowerCase();
      if (!privado.clave) {
        if (!desdeAqui) throw fallo('clave', 'La primera vez hay que entrar desde el ordenador donde está la app.');
        const sal = randomBytes(16).toString('hex');
        const guardada = resumen(clave, sal).toString('hex');
        cambiar((d) => { Object.assign(d.privado, { usuario: quien, sal, clave: guardada }); });
      } else if (!timingSafeEqual(resumen(clave, privado.sal), Buffer.from(privado.clave, 'hex')) || quien !== privado.usuario) {
        throw fallo('clave', 'El usuario o la contraseña no son correctos.');
      }
      const sesion = randomBytes(24).toString('hex');
      sesiones.add(sesion);
      return sesion;
    },
    salir({ sesion }) { sesiones.delete(sesion); },
    sesionViva({ sesion }) { return sesiones.has(sesion); },
    todas({ sesion }) {
      enSesion(sesion);
      return Object.entries(leer().listas).map(([k, l]) => ({
        id: k, nombre: l.nombre, regalos: Object.keys(l.regalos).length, tachados: Object.values(l.marcas).filter((m) => m.tachado).length,
      }));
    },
    llaveDeLista({ sesion, id: i }) { enSesion(sesion); return lista(leer(), i).llave; },
    personas({ sesion }) { enSesion(sesion); return enOrden(leer().privado.personas).map(({ ideas, ...p }) => p); },
    guardarPersona({ sesion, persona: p }) {
      enSesion(sesion);
      cambiar((d) => {
        const ideas = toma(d.privado.personas, p.id)?.ideas ?? {};
        d.privado.personas[p.id] = { nombre: cadena(p.nombre, 60, 1), orden: numero(p.orden), ideas };
      });
    },
    borrarPersona({ sesion, pid }) { enSesion(sesion); cambiar((d) => { delete d.privado.personas[id(pid)]; }); },
    ideas({ sesion, pid }) { enSesion(sesion); return enOrden(toma(leer().privado.personas, pid)?.ideas); },
    guardarIdea({ sesion, pid, idea }) { enSesion(sesion); cambiar((d) => { persona(d, pid).ideas[id(idea.id)] = apunte(idea); }); },
    borrarIdea({ sesion, pid, iid }) { enSesion(sesion); cambiar((d) => { delete persona(d, pid).ideas[id(iid)]; }); },
  };

  return {
    version,
    leer,
    operar(nombre, datos) {
      if (!Object.hasOwn(operaciones, nombre) || !datos || typeof datos !== 'object') throw DATOS_MAL();
      return operaciones[nombre](datos);
    },
  };
}
