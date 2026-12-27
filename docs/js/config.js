// ─────────────────────────────────────────────────────────────────────────────
//  CONEXIÓN CON FIRESTORE. Con estos datos la app guarda todo en tu proyecto.
//
//  Si dejas apiKey vacío, vuelve al "modo local": los datos se guardan en
//  bbdd.json, en este ordenador.
//
//  Los datos salen de: consola de Firebase > Configuración del proyecto >
//  Tus apps > App web. No son secretos; lo que protege los datos son las reglas
//  de firestore.rules.
// ─────────────────────────────────────────────────────────────────────────────
export const firebaseConfig = {
  apiKey: 'AIzaSyCTRXQDXV66aF2AD5D-rWyLHQZMeZDp-Rg',
  authDomain: 'listaregalos-f73cf.firebaseapp.com',
  projectId: 'listaregalos-f73cf',
  appId: '1:845903635390:web:850ee9720a180f5af30fef',
};

// false: el área privada vuelve a pedir la contraseña al cerrar la pestaña.
// true: recuerda la sesión en este dispositivo.
export const RECORDAR_SESION = false;
