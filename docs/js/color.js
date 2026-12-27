// Color del rotulador según la foto: se toma el tono que manda en ella y se
// ajusta para que combine y a la vez se distinga del fondo. Los cálculos van en
// OKLCH, donde «igual de claro» y «igual de vivo» se parecen a lo que ve el ojo.
const GRADO = Math.PI / 180;
const lineal = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function aOklch(r, g, b) {
  const [R, G, B] = [lineal(r / 255), lineal(g / 255), lineal(b / 255)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Z = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { claro: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, vivo: Math.hypot(A, Z), tono: (Math.atan2(Z, A) / GRADO + 360) % 360 };
}

function aRgb(claro, vivo, tono) {
  // Si el color no existe en pantalla, se le quita viveza hasta que exista.
  for (let c = vivo; ; c -= 0.01) {
    const [A, Z] = [c * Math.cos(tono * GRADO), c * Math.sin(tono * GRADO)];
    const l = (claro + 0.3963377774 * A + 0.2158037573 * Z) ** 3;
    const m = (claro - 0.1055613458 * A - 0.0638541728 * Z) ** 3;
    const s = (claro - 0.0894841775 * A - 1.291485548 * Z) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c <= 0 || rgb.every((v) => v >= -0.001 && v <= 1.001)) return `rgb(${rgb.map((v) => Math.round(255 * gamma(Math.min(1, Math.max(0, v))))).join(' ')})`;
  }
}

// Pone en "destino" el color para tachar esa foto. apagada: la foto se aclara al tacharla.
export function colorDeFoto(img, destino, { apagada = false } = {}) {
  const LADO = 48;
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = LADO;
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  let datos;
  try {
    ctx.drawImage(img, 0, 0, LADO, LADO);
    datos = ctx.getImageData(0, 0, LADO, LADO).data;
  } catch { return; } // se queda el rojo de siempre
  const tonos = new Float32Array(36);
  let claridad = 0;
  for (let i = 0; i < datos.length; i += 4) {
    const { claro, vivo, tono } = aOklch(datos[i], datos[i + 1], datos[i + 2]);
    claridad += claro;
    if (vivo > 0.05) tonos[Math.floor(tono / 10) % 36] += vivo * vivo; // lo apagado (beis, grises) casi no cuenta
  }
  const puntos = LADO * LADO;
  claridad /= puntos;
  let mejor = -1, fuerza = 0;
  for (let i = 0; i < 36; i++) {
    const suma = tonos[(i + 35) % 36] * 0.7 + tonos[i] + tonos[(i + 1) % 36] * 0.7;
    if (suma > fuerza) { fuerza = suma; mejor = i; }
  }
  const oscura = claridad < 0.42 && !apagada;
  const sinColor = fuerza / puntos < 0.00015; // foto en blanco y negro
  let tono = sinColor ? 25 : mejor * 10 + 5;
  if (!oscura && tono > 40 && tono < 112) tono = 38; // un ocre oscurecido queda marrón sucio: mejor teja
  destino.style.setProperty('--rotulador', aRgb(oscura ? 0.8 : 0.5, oscura ? 0.15 : 0.2, tono));
  destino.style.setProperty('--borde', oscura ? 'rgb(0 0 0 / .6)' : 'rgb(255 255 255 / .8)');
}
