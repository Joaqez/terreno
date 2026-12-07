/**
 * Prueba firestore.rules y storage.rules SIN desplegarlas, contra la API de
 * Firebase Rules (projects.test). No lee ni escribe datos reales: cada caso
 * simula un usuario, una ruta y una operación, y dice si debe permitirse.
 *
 * Uso: npm run probar:reglas
 * Necesita GOOGLE_APPLICATION_CREDENTIALS en .env (la misma cuenta de
 * servicio del deploy). Sale con código 1 si algún caso falla.
 *
 * Agregar casos aquí cada vez que cambien las reglas (E1 en adelante:
 * externos, reportes, incidencias...). Ver docs/plan-perfil-externo.md.
 */
const fs = require('fs');
const path = require('path');
const { cuentaServicio, tokenGoogle: token } = require('./googleToken');

const PROYECTO = cuentaServicio.project_id;
const BUCKET = process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || `${PROYECTO}.appspot.com`;
const raiz = path.join(__dirname, '..');

// ---- Usuarios simulados ----
const USUARIOS = {
  supervisor: { rol: 'supervisor' },
  supervisor2: { rol: 'supervisor' },
  vendedor: { rol: 'vendedor' },
  inactivo: { rol: 'vendedor', activo: false },
  externo: { rol: 'externo', tiendaId: 'copec-prueba' },
  externoInactivo: { rol: 'externo', tiendaId: 'copec-prueba', activo: false },
  externoSinTienda: { rol: 'externo' },
  sinPerfil: null, // cuenta de Auth sin documento en `vendedores`
};
// Tienda de los externos de prueba: su ejecutivo es `vendedor`.
const TIENDA_EXTERNO = { nombre: 'Copec prueba', esMinima: true, vendedorAsignadoId: 'uid-vendedor' };
const uidDe = (u) => `uid-${u}`;
const correoDe = (u) => `${u.toLowerCase()}@prueba.cl`;
const DOCS = '/databases/(default)/documents';

function mocks(usuario) {
  if (!usuario) return [];
  const ruta = `${DOCS}/vendedores/${uidDe(usuario)}`;
  const datos = USUARIOS[usuario];
  const lista = [
    { function: 'exists', args: [{ exactValue: ruta }], result: { value: !!datos } },
    datos
      ? { function: 'get', args: [{ exactValue: ruta }], result: { value: { data: datos } } }
      : { function: 'get', args: [{ exactValue: ruta }], result: { undefined: {} } },
  ];
  if (datos?.tiendaId) {
    lista.push({
      function: 'get',
      args: [{ exactValue: `${DOCS}/tiendas/${datos.tiendaId}` }],
      result: { value: { data: TIENDA_EXTERNO } },
    });
  }
  return lista;
}

/** usuario: clave de USUARIOS o null (sin sesión). */
/** docs: { 'tiendas/x': {...datos} } — documentos que las reglas leen con get(). */
function caso(nombre, esperado, usuario, metodo, ruta, { nuevo, actual, storage, docs = {} } = {}) {
  const request = {
    auth: usuario ? { uid: uidDe(usuario), token: { email: correoDe(usuario) } } : null,
    path: storage ? `/b/${BUCKET}/o/${ruta}` : `${DOCS}/${ruta}`,
    method: metodo,
  };
  if (nuevo) request.resource = storage ? nuevo : { data: nuevo };
  const extra = Object.entries(docs).map(([r, data]) => ({
    function: 'get',
    args: [{ exactValue: `${DOCS}/${r}` }],
    result: { value: { data } },
  }));
  // Los documentos del caso reemplazan a los por defecto con la misma ruta.
  const base = mocks(usuario).filter((m) => !extra.some((e) => e.args[0].exactValue === m.args[0].exactValue && e.function === m.function));
  const tc = { expectation: esperado ? 'ALLOW' : 'DENY', request, functionMocks: [...base, ...extra] };
  if (actual) tc.resource = { data: actual };
  return { nombre, tc };
}
const SI = true;
const NO = false;
const hoy = (u) => `${uidDe(u)}_2026-12-07`;
const solicitud = (u, extra = {}) => ({
  nombre: 'Persona Nueva',
  email: correoDe(u),
  tipo: 'brandon',
  tiendaTexto: '',
  estado: 'pendiente',
  creadaEn: '2026-12-07T12:00:00Z',
  ...extra,
});
const reporte = (extra = {}) => ({
  tiendaId: 'copec-prueba',
  autorId: uidDe('externo'),
  autorNombre: 'Externo',
  creadoEn: '2026-12-07T12:00:00Z',
  enviadoEn: '2026-12-07T12:03:00Z',
  semana: '2026-W50',
  stock: [{ productoId: 'p1', nombre: 'P1', sku: 'p1', exhibicion: 3, bodega: 0 }],
  bodegaRevisada: true,
  exhibicion: [],
  fotos: [{ url: 'https://x', huella: 'abc', tomadaEn: '2026-12-07T12:02:00Z' }],
  observaciones: '',
  estado: 'enviado',
  version: 1,
  ...extra,
});
const incidencia = (extra = {}) => ({
  codigo: '261207-ABCD',
  tiendaId: 'copec-prueba',
  autorId: uidDe('externo'),
  autorNombre: 'Externo',
  categoria: 'Falla de iluminación',
  descripcion: 'No prende la luz',
  prioridad: 'normal',
  fotos: [],
  estado: 'abierta',
  creadaEn: '2026-12-07T14:00:00Z',
  actualizadaEn: '2026-12-07T14:00:00Z',
  ...extra,
});
const comentario = (u, extra = {}) => ({
  autorId: uidDe(u),
  autorNombre: u,
  deBrandOn: u !== 'externo',
  texto: 'Mensaje',
  en: '2026-12-07T15:00:00Z',
  ...extra,
});
const contenido = (extra = {}) => ({
  tipo: 'capacitacion',
  titulo: 'Uso seguro',
  descripcion: '',
  cuerpo: 'Texto',
  videoUrl: '',
  archivos: [],
  cadenas: ['todas'],
  visiblePara: [],
  obligatoria: false,
  cuestionario: null,
  estado: 'borrador',
  creadoPorId: uidDe('supervisor'),
  creadoPorNombre: 'Sup',
  creadoEn: '2026-12-07T10:00:00Z',
  editadoPorId: uidDe('supervisor'),
  editadoPorNombre: 'Sup',
  actualizadoEn: '2026-12-07T10:00:00Z',
  ...extra,
});
const publicado = (extra = {}) =>
  contenido({ estado: 'publicada', visiblePara: ['todas'], aprobadoPorId: uidDe('supervisor2'), ...extra });
const REVISION = (estado) => ({
  estado,
  motivo: estado === 'aprobado' ? '' : 'Falta foto',
  porId: uidDe('supervisor'),
  porNombre: 'Sup',
  en: '2026-12-07T13:00:00Z',
  version: 1,
});
const tiendaRuta = { id: 't1', nombre: 'Tienda', esMinima: true, vendedorAsignadoId: uidDe('vendedor') };

const FIRESTORE = [
  // Perfiles
  caso('vendedor lee su perfil', SI, 'vendedor', 'get', `vendedores/${uidDe('vendedor')}`),
  caso('vendedor NO lee otro perfil', NO, 'vendedor', 'get', `vendedores/${uidDe('supervisor')}`),
  caso('vendedor NO lista perfiles', NO, 'vendedor', 'list', 'vendedores/x'),
  caso('vendedor NO se cambia el rol', NO, 'vendedor', 'update', `vendedores/${uidDe('vendedor')}`, {
    actual: { rol: 'vendedor' },
    nuevo: { rol: 'supervisor' },
  }),
  caso('cuenta sin perfil lee su perfil (para saber que no está habilitada)', SI, 'sinPerfil', 'get', `vendedores/${uidDe('sinPerfil')}`),
  caso('cuenta sin perfil NO se crea perfil', NO, 'sinPerfil', 'create', `vendedores/${uidDe('sinPerfil')}`, {
    nuevo: { rol: 'vendedor', nombre: 'x' },
  }),
  caso('externo NO se cambia el rol', NO, 'externo', 'update', `vendedores/${uidDe('externo')}`, {
    actual: { rol: 'externo' },
    nuevo: { rol: 'supervisor' },
  }),
  caso('supervisor lista perfiles', SI, 'supervisor', 'list', 'vendedores/x'),
  caso('supervisor cambia rol de otro', SI, 'supervisor', 'update', `vendedores/${uidDe('vendedor')}`, {
    actual: { rol: 'vendedor' },
    nuevo: { rol: 'supervisor' },
  }),
  caso('supervisor crea perfil', SI, 'supervisor', 'create', 'vendedores/nuevo', { nuevo: { rol: 'vendedor', nombre: 'x' } }),

  // Solicitudes de acceso ("Crear cuenta")
  caso('cuenta nueva crea su solicitud', SI, 'sinPerfil', 'create', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    nuevo: solicitud('sinPerfil'),
  }),
  caso('cuenta nueva crea solicitud de tienda', SI, 'sinPerfil', 'create', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    nuevo: solicitud('sinPerfil', { tipo: 'tienda', tiendaTexto: 'Pronto Trapenses' }),
  }),
  caso('cuenta nueva NO crea solicitud con otro uid', NO, 'sinPerfil', 'create', 'solicitudesAcceso/otro', {
    nuevo: solicitud('sinPerfil'),
  }),
  caso('cuenta nueva NO se autoaprueba al crear', NO, 'sinPerfil', 'create', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    nuevo: solicitud('sinPerfil', { estado: 'aprobada' }),
  }),
  caso('cuenta nueva NO agrega campos (ej. rol)', NO, 'sinPerfil', 'create', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    nuevo: solicitud('sinPerfil', { rol: 'supervisor' }),
  }),
  caso('cuenta nueva NO usa un correo ajeno', NO, 'sinPerfil', 'create', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    nuevo: solicitud('sinPerfil', { email: 'jefe@brand-on.cl' }),
  }),
  caso('cuenta nueva NO manda tipo inventado', NO, 'sinPerfil', 'create', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    nuevo: solicitud('sinPerfil', { tipo: 'supervisor' }),
  }),
  caso('cuenta nueva lee su solicitud', SI, 'sinPerfil', 'get', `solicitudesAcceso/${uidDe('sinPerfil')}`),
  caso('cuenta nueva NO lee solicitud ajena', NO, 'sinPerfil', 'get', 'solicitudesAcceso/otro'),
  caso('cuenta nueva NO lista solicitudes', NO, 'sinPerfil', 'list', 'solicitudesAcceso/x'),
  caso('cuenta nueva NO cambia su solicitud a aprobada', NO, 'sinPerfil', 'update', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    actual: solicitud('sinPerfil'),
    nuevo: solicitud('sinPerfil', { estado: 'aprobada' }),
  }),
  caso('sin sesión NO crea solicitudes', NO, null, 'create', 'solicitudesAcceso/x', { nuevo: solicitud('sinPerfil') }),
  caso('vendedor NO lista solicitudes', NO, 'vendedor', 'list', 'solicitudesAcceso/x'),
  caso('supervisor lista solicitudes', SI, 'supervisor', 'list', 'solicitudesAcceso/x'),
  caso('supervisor aprueba solicitud', SI, 'supervisor', 'update', `solicitudesAcceso/${uidDe('sinPerfil')}`, {
    actual: solicitud('sinPerfil'),
    nuevo: solicitud('sinPerfil', { estado: 'aprobada', resueltaPorId: uidDe('supervisor'), resueltaEn: '2026-12-07T12:00:00Z' }),
  }),
  caso('supervisor crea el perfil al aprobar', SI, 'supervisor', 'create', `vendedores/${uidDe('sinPerfil')}`, {
    nuevo: { nombre: 'Nuevo', email: correoDe('sinPerfil'), rol: 'vendedor', minimoDiario: 0, activo: true },
  }),

  // Perfil externo (E1)
  caso('externo lee su tienda', SI, 'externo', 'get', 'tiendas/copec-prueba'),
  caso('externo NO lee otra tienda', NO, 'externo', 'get', 'tiendas/copec-60512'),
  caso('externo NO lista tiendas', NO, 'externo', 'list', 'tiendas/copec-prueba'),
  caso('externo NO edita su tienda', NO, 'externo', 'update', 'tiendas/copec-prueba', {
    actual: TIENDA_EXTERNO,
    nuevo: { ...TIENDA_EXTERNO, ultimoInventario: { exhibidor: [], bodega: [], bodegaRevisada: true } },
  }),
  caso('externo desactivado NO lee su tienda', NO, 'externoInactivo', 'get', 'tiendas/copec-prueba'),
  caso('externo sin tienda NO lee nada', NO, 'externoSinTienda', 'get', 'tiendas/copec-prueba'),
  caso('externo lee el catálogo', SI, 'externo', 'list', 'productos/x'),
  caso('externo NO edita el catálogo', NO, 'externo', 'update', 'productos/x', { actual: { nombre: 'a' }, nuevo: { nombre: 'b' } }),
  caso('supervisor fija el stock mínimo', SI, 'supervisor', 'update', 'productos/x', {
    actual: { nombre: 'a' },
    nuevo: { nombre: 'a', stockMinimo: 5 },
  }),
  caso('externo NO fija el stock mínimo', NO, 'externo', 'update', 'productos/x', {
    actual: { nombre: 'a' },
    nuevo: { nombre: 'a', stockMinimo: 0 },
  }),
  caso('externo lee su perfil', SI, 'externo', 'get', `vendedores/${uidDe('externo')}`),
  caso('externo lee a su ejecutivo', SI, 'externo', 'get', `vendedores/${uidDe('vendedor')}`),
  caso('externo NO lee otros perfiles', NO, 'externo', 'get', `vendedores/${uidDe('supervisor')}`),
  caso('externo NO lista perfiles', NO, 'externo', 'list', 'vendedores/x'),
  caso('externo NO se cambia de tienda', NO, 'externo', 'update', `vendedores/${uidDe('externo')}`, {
    actual: USUARIOS.externo,
    nuevo: { ...USUARIOS.externo, tiendaId: 'copec-60512' },
  }),
  caso('externo NO lee jornadas', NO, 'externo', 'get', `jornadas/${hoy('externo')}`),
  caso('externo NO crea jornadas', NO, 'externo', 'create', `jornadas/${hoy('externo')}`, {
    nuevo: { vendedorId: uidDe('externo') },
  }),
  caso('externo NO registra visitas', NO, 'externo', 'create', 'visitas/v1', { nuevo: { vendedorId: uidDe('externo') } }),
  caso('externo lee el checklist (paso Exhibidor)', SI, 'externo', 'list', 'preguntasMantencion/x'),
  caso('externo NO edita el checklist', NO, 'externo', 'update', 'preguntasMantencion/p1', {
    actual: { texto: 'a' },
    nuevo: { texto: 'b' },
  }),

  // Reporte de tienda (E2)
  caso('externo envía reporte de su tienda', SI, 'externo', 'create', 'reportesTienda/r1', { nuevo: reporte() }),
  caso('externo NO envía reporte de otra tienda', NO, 'externo', 'create', 'reportesTienda/r1', {
    nuevo: reporte({ tiendaId: 'copec-60512' }),
  }),
  caso('externo NO envía a nombre de otro', NO, 'externo', 'create', 'reportesTienda/r1', {
    nuevo: reporte({ autorId: uidDe('vendedor') }),
  }),
  caso('externo NO envía un reporte ya aprobado', NO, 'externo', 'create', 'reportesTienda/r1', {
    nuevo: reporte({ estado: 'aprobado' }),
  }),
  caso('externo NO agrega campos al reporte', NO, 'externo', 'create', 'reportesTienda/r1', {
    nuevo: reporte({ aprobadoPorId: 'x' }),
  }),
  caso('externo reescribe su reporte (reintento)', SI, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte(),
    nuevo: reporte(),
  }),
  caso('externo NO se aprueba el reporte', NO, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte(),
    nuevo: reporte({ estado: 'aprobado' }),
  }),
  caso('externo NO edita un reporte ya revisado', NO, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte({ estado: 'aprobado' }),
    nuevo: reporte({ estado: 'aprobado' }),
  }),
  caso('externo NO borra reportes', NO, 'externo', 'delete', 'reportesTienda/r1', { actual: reporte() }),

  // Incidencias (E5)
  caso('externo abre incidencia de su tienda', SI, 'externo', 'create', 'incidencias/i1', { nuevo: incidencia() }),
  caso('externo NO abre incidencia de otra tienda', NO, 'externo', 'create', 'incidencias/i1', {
    nuevo: incidencia({ tiendaId: 'copec-60512' }),
  }),
  caso('externo NO abre incidencia ya resuelta', NO, 'externo', 'create', 'incidencias/i1', { nuevo: incidencia({ estado: 'resuelta' }) }),
  caso('externo NO abre incidencia sin descripción', NO, 'externo', 'create', 'incidencias/i1', { nuevo: incidencia({ descripcion: '' }) }),
  caso('externo NO agrega campos a la incidencia', NO, 'externo', 'create', 'incidencias/i1', {
    nuevo: incidencia({ asignadoA: 'x' }),
  }),
  caso('externo lista las incidencias de su tienda', SI, 'externo', 'list', 'incidencias/i1', { actual: incidencia() }),
  caso('externo NO lee incidencias de otra tienda', NO, 'externo', 'list', 'incidencias/i1', {
    actual: incidencia({ tiendaId: 'copec-60512' }),
  }),
  caso('vendedor lista incidencias', SI, 'vendedor', 'list', 'incidencias/i1', { actual: incidencia() }),
  caso('cuenta sin perfil NO lee incidencias', NO, 'sinPerfil', 'list', 'incidencias/i1', { actual: incidencia() }),
  caso('externo deja un mensaje (último comentario)', SI, 'externo', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ actualizadaEn: '2026-12-07T15:00:00Z', ultimoComentario: { texto: 'hola', deBrandOn: false } }),
  }),
  caso('externo NO se pone "en gestión"', NO, 'externo', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ estado: 'en_gestion' }),
  }),
  caso('externo NO marca resuelta', NO, 'externo', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ estado: 'resuelta' }),
  }),
  caso('externo reabre una resuelta', SI, 'externo', 'update', 'incidencias/i1', {
    actual: incidencia({ estado: 'resuelta' }),
    nuevo: incidencia({ estado: 'abierta' }),
  }),
  caso('externo NO cambia lo que reportó', NO, 'externo', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ descripcion: 'otra cosa' }),
  }),
  caso('vendedor asignado la pone en gestión', SI, 'vendedor', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ estado: 'en_gestion' }),
    docs: { 'tiendas/copec-prueba': TIENDA_EXTERNO },
  }),
  caso('vendedor NO asignado NO la cambia', NO, 'vendedor', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ estado: 'en_gestion' }),
    docs: { 'tiendas/copec-prueba': { ...TIENDA_EXTERNO, vendedorAsignadoId: 'otro' } },
  }),
  caso('supervisor la marca resuelta', SI, 'supervisor', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ estado: 'resuelta', resueltaEn: '2026-12-07T16:00:00Z' }),
  }),
  caso('supervisor NO pone un estado inventado', NO, 'supervisor', 'update', 'incidencias/i1', {
    actual: incidencia(),
    nuevo: incidencia({ estado: 'cerrada' }),
  }),
  caso('externo comenta en su incidencia', SI, 'externo', 'create', 'incidencias/i1/comentarios/c1', {
    nuevo: comentario('externo'),
    docs: { 'incidencias/i1': incidencia() },
  }),
  caso('externo NO comenta como Brand On', NO, 'externo', 'create', 'incidencias/i1/comentarios/c1', {
    nuevo: comentario('externo', { deBrandOn: true }),
    docs: { 'incidencias/i1': incidencia() },
  }),
  caso('externo NO comenta a nombre de otro', NO, 'externo', 'create', 'incidencias/i1/comentarios/c1', {
    nuevo: comentario('externo', { autorId: uidDe('vendedor') }),
    docs: { 'incidencias/i1': incidencia() },
  }),
  caso('externo NO comenta en incidencia de otra tienda', NO, 'externo', 'create', 'incidencias/i1/comentarios/c1', {
    nuevo: comentario('externo'),
    docs: { 'incidencias/i1': incidencia({ tiendaId: 'copec-60512' }) },
  }),
  caso('externo lee la conversación de su incidencia', SI, 'externo', 'list', 'incidencias/i1/comentarios/c1', {
    docs: { 'incidencias/i1': incidencia() },
  }),
  caso('externo NO lee conversación de otra tienda', NO, 'externo', 'list', 'incidencias/i1/comentarios/c1', {
    docs: { 'incidencias/i1': incidencia({ tiendaId: 'copec-60512' }) },
  }),
  caso('vendedor asignado responde', SI, 'vendedor', 'create', 'incidencias/i1/comentarios/c1', {
    nuevo: comentario('vendedor', { deBrandOn: true }),
    docs: { 'incidencias/i1': incidencia(), 'tiendas/copec-prueba': TIENDA_EXTERNO },
  }),
  caso('nadie edita un mensaje', NO, 'supervisor', 'update', 'incidencias/i1/comentarios/c1', {
    actual: comentario('supervisor'),
    nuevo: comentario('supervisor', { texto: 'cambiado' }),
    docs: { 'incidencias/i1': incidencia() },
  }),

  // Biblioteca y capacitaciones (E6)
  caso('supervisor crea contenido en borrador', SI, 'supervisor', 'create', 'capacitaciones/c1', { nuevo: contenido() }),
  caso('supervisor NO crea contenido ya publicado', NO, 'supervisor', 'create', 'capacitaciones/c1', { nuevo: publicado() }),
  caso('vendedor NO crea contenido', NO, 'vendedor', 'create', 'capacitaciones/c1', {
    nuevo: contenido({ creadoPorId: uidDe('vendedor'), editadoPorId: uidDe('vendedor') }),
  }),
  caso('supervisor envía a revisión', SI, 'supervisor', 'update', 'capacitaciones/c1', {
    actual: contenido(),
    nuevo: contenido({ estado: 'en_revision' }),
  }),
  caso('quien lo editó NO lo publica', NO, 'supervisor', 'update', 'capacitaciones/c1', {
    actual: contenido({ estado: 'en_revision' }),
    nuevo: publicado({ aprobadoPorId: uidDe('supervisor') }),
  }),
  caso('otro supervisor lo publica', SI, 'supervisor2', 'update', 'capacitaciones/c1', {
    actual: contenido({ estado: 'en_revision' }),
    nuevo: publicado(),
  }),
  caso('NO se publica a nombre de otro', NO, 'supervisor2', 'update', 'capacitaciones/c1', {
    actual: contenido({ estado: 'en_revision' }),
    nuevo: publicado({ aprobadoPorId: uidDe('supervisor') }),
  }),
  caso('NO se publica sin hacerlo visible', NO, 'supervisor2', 'update', 'capacitaciones/c1', {
    actual: contenido({ estado: 'en_revision' }),
    nuevo: publicado({ visiblePara: [] }),
  }),
  caso('NO queda visible si no está publicada', NO, 'supervisor', 'update', 'capacitaciones/c1', {
    actual: contenido(),
    nuevo: contenido({ estado: 'en_revision', visiblePara: ['todas'] }),
  }),
  caso('NO se cambia una publicada sin volver a revisión', NO, 'supervisor2', 'update', 'capacitaciones/c1', {
    actual: publicado(),
    nuevo: publicado({ cuerpo: 'Otro texto', editadoPorId: uidDe('supervisor2') }),
  }),
  caso('cambiar una publicada la devuelve a revisión', SI, 'supervisor2', 'update', 'capacitaciones/c1', {
    actual: publicado(),
    nuevo: contenido({ cuerpo: 'Otro texto', estado: 'en_revision', editadoPorId: uidDe('supervisor2'), aprobadoPorId: uidDe('supervisor2') }),
  }),
  caso('supervisor despublica', SI, 'supervisor', 'update', 'capacitaciones/c1', {
    actual: publicado(),
    nuevo: publicado({ estado: 'despublicada', visiblePara: [] }),
  }),
  caso('externo lee lo publicado para todas', SI, 'externo', 'list', 'capacitaciones/c1', { actual: publicado() }),
  caso('externo lee lo publicado para su cadena', SI, 'externo', 'list', 'capacitaciones/c1', {
    actual: publicado({ cadenas: ['copec'], visiblePara: ['copec'] }),
  }),
  caso('externo NO lee lo de otra cadena', NO, 'externo', 'list', 'capacitaciones/c1', {
    actual: publicado({ cadenas: ['shell'], visiblePara: ['shell'] }),
  }),
  caso('externo NO lee borradores', NO, 'externo', 'list', 'capacitaciones/c1', { actual: contenido() }),
  caso('externo NO edita contenido', NO, 'externo', 'update', 'capacitaciones/c1', {
    actual: publicado(),
    nuevo: publicado({ titulo: 'x' }),
  }),
  caso('externo registra su intento', SI, 'externo', 'create', 'intentosCuestionario/i1', {
    nuevo: { capacitacionId: 'c1', usuarioId: uidDe('externo'), tiendaId: 'copec-prueba', porcentaje: 80, aprobado: true },
  }),
  caso('externo NO registra intento a nombre de otro', NO, 'externo', 'create', 'intentosCuestionario/i1', {
    nuevo: { capacitacionId: 'c1', usuarioId: uidDe('vendedor'), tiendaId: 'copec-prueba' },
  }),
  caso('externo NO cambia su intento', NO, 'externo', 'update', 'intentosCuestionario/i1', {
    actual: { usuarioId: uidDe('externo'), aprobado: false },
    nuevo: { usuarioId: uidDe('externo'), aprobado: true },
  }),
  caso('externo lee sus intentos', SI, 'externo', 'list', 'intentosCuestionario/i1', { actual: { usuarioId: uidDe('externo') } }),
  caso('externo NO lee intentos de otros', NO, 'externo', 'list', 'intentosCuestionario/i1', { actual: { usuarioId: uidDe('vendedor') } }),
  caso('supervisor lee los intentos', SI, 'supervisor', 'list', 'intentosCuestionario/i1', { actual: { usuarioId: uidDe('externo') } }),

  // Objetivos (E4)
  caso('externo lee la configuración del objetivo', SI, 'externo', 'get', 'objetivos/actual'),
  caso('vendedor lee la configuración del objetivo', SI, 'vendedor', 'get', 'objetivos/actual'),
  caso('cuenta sin perfil NO lee el objetivo', NO, 'sinPerfil', 'get', 'objetivos/actual'),
  caso('externo NO cambia el objetivo', NO, 'externo', 'update', 'objetivos/actual', {
    actual: { reportesRequeridos: 8 },
    nuevo: { reportesRequeridos: 1 },
  }),
  caso('vendedor NO cambia el objetivo', NO, 'vendedor', 'create', 'objetivos/actual', { nuevo: { reportesRequeridos: 1 } }),
  caso('supervisor cambia el objetivo', SI, 'supervisor', 'create', 'objetivos/actual', { nuevo: { reportesRequeridos: 8 } }),

  // Revisión (E3): solo supervisores; el autor reenvía correcciones.
  caso('supervisor aprueba un reporte', SI, 'supervisor', 'update', 'reportesTienda/r1', {
    actual: reporte(),
    nuevo: reporte({ estado: 'aprobado', revision: REVISION('aprobado'), historial: [REVISION('aprobado')] }),
  }),
  caso('supervisor pide corrección', SI, 'supervisor', 'update', 'reportesTienda/r1', {
    actual: reporte(),
    nuevo: reporte({ estado: 'requiere_correccion', revision: REVISION('requiere_correccion'), historial: [REVISION('requiere_correccion')] }),
  }),
  caso('vendedor NO aprueba reportes', NO, 'vendedor', 'update', 'reportesTienda/r1', {
    actual: reporte(),
    nuevo: reporte({ estado: 'aprobado', revision: REVISION('aprobado') }),
  }),
  caso('externo reenvía una corrección (versión + 1)', SI, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte({ estado: 'requiere_correccion', revision: REVISION('requiere_correccion'), historial: [REVISION('requiere_correccion')] }),
    nuevo: reporte({ version: 2, revision: REVISION('requiere_correccion'), historial: [REVISION('requiere_correccion')] }),
  }),
  caso('externo NO reenvía corrección sin subir la versión', NO, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte({ estado: 'requiere_correccion', revision: REVISION('requiere_correccion'), historial: [REVISION('requiere_correccion')] }),
    nuevo: reporte({ revision: REVISION('requiere_correccion'), historial: [REVISION('requiere_correccion')] }),
  }),
  caso('externo NO borra el historial al corregir', NO, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte({ estado: 'requiere_correccion', revision: REVISION('requiere_correccion'), historial: [REVISION('requiere_correccion')] }),
    nuevo: reporte({ version: 2 }),
  }),
  caso('externo NO reabre un reporte rechazado', NO, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte({ estado: 'rechazado', revision: REVISION('rechazado'), historial: [REVISION('rechazado')] }),
    nuevo: reporte({ version: 2, revision: REVISION('rechazado'), historial: [REVISION('rechazado')] }),
  }),
  caso('externo NO corrige un reporte de otro', NO, 'externo', 'update', 'reportesTienda/r1', {
    actual: reporte({ autorId: uidDe('otroExterno'), estado: 'requiere_correccion' }),
    nuevo: reporte({ autorId: uidDe('otroExterno'), version: 2 }),
  }),
  caso('externo lista los reportes de su tienda', SI, 'externo', 'list', 'reportesTienda/r1', { actual: reporte() }),
  caso('externo NO lee reportes de otra tienda', NO, 'externo', 'list', 'reportesTienda/r1', {
    actual: reporte({ tiendaId: 'copec-60512' }),
  }),
  caso('vendedor lee reportes', SI, 'vendedor', 'list', 'reportesTienda/r1', { actual: reporte() }),
  caso('vendedor NO envía reportes de tienda', NO, 'vendedor', 'create', 'reportesTienda/r1', {
    nuevo: reporte({ autorId: uidDe('vendedor') }),
  }),
  caso('cuenta sin perfil NO lee reportes', NO, 'sinPerfil', 'list', 'reportesTienda/r1', { actual: reporte() }),
  caso('externo desactivado NO envía reportes', NO, 'externoInactivo', 'create', 'reportesTienda/r1', {
    nuevo: reporte({ autorId: uidDe('externoInactivo') }),
  }),
  caso('externo NO lista solicitudes', NO, 'externo', 'list', 'solicitudesAcceso/x'),
  caso('externo NO lee auditoría', NO, 'externo', 'list', 'auditoria/x'),
  caso('supervisor crea perfil externo con tienda', SI, 'supervisor', 'create', 'vendedores/nuevo', {
    nuevo: { rol: 'externo', tiendaId: 'copec-prueba', nombre: 'x' },
  }),
  caso('supervisor NO crea perfil externo sin tienda', NO, 'supervisor', 'create', 'vendedores/nuevo', {
    nuevo: { rol: 'externo', nombre: 'x' },
  }),

  // Auditoría
  caso('supervisor registra en auditoría', SI, 'supervisor', 'create', 'auditoria/a1', {
    nuevo: { accion: 'desactivar', porId: uidDe('supervisor'), cuentaId: 'x', detalle: '', en: '2026-12-07' },
  }),
  caso('supervisor NO registra a nombre de otro', NO, 'supervisor', 'create', 'auditoria/a1', {
    nuevo: { accion: 'desactivar', porId: 'otro', cuentaId: 'x', detalle: '', en: '2026-12-07' },
  }),
  caso('supervisor NO edita la auditoría', NO, 'supervisor', 'update', 'auditoria/a1', {
    actual: { accion: 'desactivar', porId: uidDe('supervisor') },
    nuevo: { accion: 'reactivar', porId: uidDe('supervisor') },
  }),
  caso('supervisor NO borra la auditoría', NO, 'supervisor', 'delete', 'auditoria/a1', { actual: { porId: uidDe('supervisor') } }),
  caso('supervisor lee la auditoría', SI, 'supervisor', 'list', 'auditoria/x'),
  caso('vendedor NO registra en auditoría', NO, 'vendedor', 'create', 'auditoria/a1', {
    nuevo: { accion: 'desactivar', porId: uidDe('vendedor'), cuentaId: 'x', detalle: '', en: '2026-12-07' },
  }),

  // Tiendas
  caso('vendedor lista tiendas', SI, 'vendedor', 'list', 'tiendas/x'),
  caso('supervisor lista tiendas', SI, 'supervisor', 'list', 'tiendas/x'),
  caso('sin sesión NO lista tiendas', NO, null, 'list', 'tiendas/x'),
  caso('cuenta sin perfil NO lista tiendas', NO, 'sinPerfil', 'list', 'tiendas/x'),
  caso('cuenta inactiva NO lista tiendas', NO, 'inactivo', 'list', 'tiendas/x'),
  caso('externo NO lista tiendas', NO, 'externo', 'list', 'tiendas/x'),
  caso('vendedor crea tienda de "Nueva visita"', SI, 'vendedor', 'create', 'tiendas/nueva', {
    nuevo: { nombre: 'X', esMinima: false, agregadaPorVendedor: true },
  }),
  caso('vendedor NO crea tienda mínima', NO, 'vendedor', 'create', 'tiendas/nueva', {
    nuevo: { nombre: 'X', esMinima: true, agregadaPorVendedor: true },
  }),
  caso('vendedor actualiza último inventario', SI, 'vendedor', 'update', 'tiendas/t1', {
    actual: tiendaRuta,
    nuevo: { ...tiendaRuta, ultimoInventario: { exhibidor: [], bodega: [], bodegaRevisada: true } },
  }),
  caso('vendedor reescribe su tienda nueva igual (reintento)', SI, 'vendedor', 'update', 'tiendas/t1', {
    actual: tiendaRuta,
    nuevo: tiendaRuta,
  }),
  caso('vendedor NO se asigna tiendas', NO, 'vendedor', 'update', 'tiendas/t1', {
    actual: tiendaRuta,
    nuevo: { ...tiendaRuta, vendedorAsignadoId: 'otro' },
  }),
  caso('vendedor NO borra tiendas', NO, 'vendedor', 'delete', 'tiendas/t1', { actual: tiendaRuta }),
  caso('supervisor asigna tienda', SI, 'supervisor', 'update', 'tiendas/t1', {
    actual: tiendaRuta,
    nuevo: { ...tiendaRuta, vendedorAsignadoId: '' },
  }),

  // Jornadas
  caso('vendedor lee su jornada de hoy (aunque no exista)', SI, 'vendedor', 'get', `jornadas/${hoy('vendedor')}`),
  caso('vendedor NO lee jornada ajena', NO, 'vendedor', 'get', `jornadas/${hoy('supervisor')}`),
  caso('supervisor lee jornada ajena', SI, 'supervisor', 'get', `jornadas/${hoy('vendedor')}`),
  caso('vendedor crea su jornada', SI, 'vendedor', 'create', `jornadas/${hoy('vendedor')}`, {
    nuevo: { vendedorId: uidDe('vendedor'), tiendaIds: [], visitaIds: [] },
  }),
  caso('vendedor actualiza su jornada', SI, 'vendedor', 'update', `jornadas/${hoy('vendedor')}`, {
    actual: { vendedorId: uidDe('vendedor'), tiendaIds: [], visitaIds: [] },
    nuevo: { vendedorId: uidDe('vendedor'), tiendaIds: [], visitaIds: ['v1'] },
  }),
  caso('vendedor NO crea jornada a nombre de otro', NO, 'vendedor', 'create', `jornadas/${hoy('vendedor')}`, {
    nuevo: { vendedorId: uidDe('supervisor') },
  }),
  caso('vendedor NO escribe jornada ajena', NO, 'vendedor', 'create', `jornadas/${hoy('supervisor')}`, {
    nuevo: { vendedorId: uidDe('supervisor') },
  }),
  caso('cuenta sin perfil NO crea jornada', NO, 'sinPerfil', 'create', `jornadas/${hoy('sinPerfil')}`, {
    nuevo: { vendedorId: uidDe('sinPerfil') },
  }),

  // Visitas
  caso('vendedor lista visitas', SI, 'vendedor', 'list', 'visitas/x'),
  caso('cuenta sin perfil NO lista visitas', NO, 'sinPerfil', 'list', 'visitas/x'),
  caso('externo NO lista visitas', NO, 'externo', 'list', 'visitas/x'),
  caso('vendedor registra su visita', SI, 'vendedor', 'create', 'visitas/v1', { nuevo: { vendedorId: uidDe('vendedor'), tiendaId: 't1' } }),
  caso('vendedor NO registra visita a nombre de otro', NO, 'vendedor', 'create', 'visitas/v1', {
    nuevo: { vendedorId: uidDe('supervisor') },
  }),
  caso('vendedor reescribe su visita (reintento)', SI, 'vendedor', 'update', 'visitas/v1', {
    actual: { vendedorId: uidDe('vendedor') },
    nuevo: { vendedorId: uidDe('vendedor') },
  }),
  caso('vendedor NO edita visita ajena', NO, 'vendedor', 'update', 'visitas/v1', {
    actual: { vendedorId: uidDe('supervisor') },
    nuevo: { vendedorId: uidDe('vendedor') },
  }),
  caso('vendedor NO borra visitas', NO, 'vendedor', 'delete', 'visitas/v1', { actual: { vendedorId: uidDe('vendedor') } }),

  // Jefes, checklist, catálogo
  caso('vendedor crea jefe de tienda', SI, 'vendedor', 'create', 'jefesTienda/j1', { nuevo: { tiendaId: 't1', nombre: 'X' } }),
  caso('cuenta sin perfil NO lee jefes', NO, 'sinPerfil', 'list', 'jefesTienda/x'),
  caso('externo NO lee jefes', NO, 'externo', 'list', 'jefesTienda/x'),
  caso('vendedor lee checklist', SI, 'vendedor', 'list', 'preguntasMantencion/x'),
  caso('vendedor NO edita checklist', NO, 'vendedor', 'update', 'preguntasMantencion/p1', {
    actual: { texto: 'a' },
    nuevo: { texto: 'b' },
  }),
  caso('supervisor edita checklist', SI, 'supervisor', 'update', 'preguntasMantencion/p1', {
    actual: { texto: 'a' },
    nuevo: { texto: 'b' },
  }),
  caso('vendedor lee catálogo', SI, 'vendedor', 'list', 'productos/x'),
  caso('vendedor NO edita catálogo', NO, 'vendedor', 'create', 'productos/x', { nuevo: { nombre: 'x' } }),
  caso('cuenta sin perfil NO lee catálogo', NO, 'sinPerfil', 'list', 'productos/x'),
  caso('supervisor NO lee colecciones no declaradas', NO, 'supervisor', 'get', 'otraColeccion/x'),
];

const MB = 1024 * 1024;
const foto = (u, n = 'antes.jpg') => `jornadas/${hoy(u)}/visitas/t1/${n}`;
const STORAGE = [
  caso('vendedor sube foto a su jornada', SI, 'vendedor', 'create', foto('vendedor'), {
    storage: true,
    nuevo: { size: 500 * 1024, contentType: 'image/jpeg' },
  }),
  caso('vendedor sube foto original grande (9 MB)', SI, 'vendedor', 'create', foto('vendedor'), {
    storage: true,
    nuevo: { size: 9 * MB, contentType: 'image/jpeg' },
  }),
  caso('vendedor lee su foto (URL de descarga)', SI, 'vendedor', 'get', foto('vendedor'), { storage: true }),
  caso('vendedor NO sube a jornada ajena', NO, 'vendedor', 'create', foto('supervisor'), {
    storage: true,
    nuevo: { size: 500 * 1024, contentType: 'image/jpeg' },
  }),
  caso('vendedor NO sube algo que no es imagen', NO, 'vendedor', 'create', foto('vendedor', 'a.pdf'), {
    storage: true,
    nuevo: { size: 500 * 1024, contentType: 'application/pdf' },
  }),
  caso('vendedor NO sube más de 20 MB', NO, 'vendedor', 'create', foto('vendedor'), {
    storage: true,
    nuevo: { size: 25 * MB, contentType: 'image/jpeg' },
  }),
  caso('vendedor NO lee foto ajena por ruta', NO, 'vendedor', 'get', foto('supervisor'), { storage: true }),
  caso('vendedor NO borra fotos', NO, 'vendedor', 'delete', foto('vendedor'), { storage: true }),
  caso('sin sesión NO lee fotos', NO, null, 'get', foto('vendedor'), { storage: true }),
  caso('externo sube foto de su reporte', SI, 'externo', 'create', `reportes/${uidDe('externo')}/r1/1.jpg`, {
    storage: true,
    nuevo: { size: 400 * 1024, contentType: 'image/jpeg' },
  }),
  caso('externo lee su foto de reporte', SI, 'externo', 'get', `reportes/${uidDe('externo')}/r1/1.jpg`, { storage: true }),
  caso('externo sube foto de una incidencia', SI, 'externo', 'create', `incidencias/${uidDe('externo')}/i1/1.jpg`, {
    storage: true,
    nuevo: { size: 400 * 1024, contentType: 'image/jpeg' },
  }),
  caso('externo NO sube incidencias en la carpeta de otro', NO, 'externo', 'create', `incidencias/${uidDe('vendedor')}/i1/1.jpg`, {
    storage: true,
    nuevo: { size: 400 * 1024, contentType: 'image/jpeg' },
  }),
  caso('externo NO sube en la carpeta de otro', NO, 'externo', 'create', `reportes/${uidDe('vendedor')}/r1/1.jpg`, {
    storage: true,
    nuevo: { size: 400 * 1024, contentType: 'image/jpeg' },
  }),
  caso('externo NO sube a jornadas de vendedores', NO, 'externo', 'create', foto('vendedor'), {
    storage: true,
    nuevo: { size: 400 * 1024, contentType: 'image/jpeg' },
  }),
  caso('externo NO sube algo que no es imagen al reporte', NO, 'externo', 'create', `reportes/${uidDe('externo')}/r1/a.pdf`, {
    storage: true,
    nuevo: { size: 1000, contentType: 'application/pdf' },
  }),
  caso('supervisor sube un PDF a la biblioteca', SI, 'supervisor', 'create', `capacitaciones/${uidDe('supervisor')}/c1/manual.pdf`, {
    storage: true,
    nuevo: { size: 2 * MB, contentType: 'application/pdf' },
  }),
  caso('NO se sube un video a la biblioteca', NO, 'supervisor', 'create', `capacitaciones/${uidDe('supervisor')}/c1/v.mp4`, {
    storage: true,
    nuevo: { size: 2 * MB, contentType: 'video/mp4' },
  }),
  caso('NO se sube a la biblioteca de otro', NO, 'externo', 'create', `capacitaciones/${uidDe('supervisor')}/c1/x.pdf`, {
    storage: true,
    nuevo: { size: 1000, contentType: 'application/pdf' },
  }),
  caso('NO se sube fuera de jornadas/', NO, 'supervisor', 'create', 'otra/cosa.jpg', {
    storage: true,
    nuevo: { size: 1000, contentType: 'image/jpeg' },
  }),
];

async function probar(archivo, casos, t) {
  const contenido = fs.readFileSync(path.join(raiz, archivo), 'utf8');
  const r = await fetch(`https://firebaserules.googleapis.com/v1/projects/${PROYECTO}:test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: { files: [{ name: archivo, content: contenido }] },
      testSuite: { testCases: casos.map((c) => c.tc) },
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${archivo}: HTTP ${r.status} ${JSON.stringify(j)}`);
  if (j.issues?.length) console.log(`  Avisos de ${archivo}:`, JSON.stringify(j.issues));
  let fallas = 0;
  j.testResults.forEach((res, i) => {
    const ok = res.state === 'SUCCESS';
    if (!ok) fallas++;
    console.log(`  ${ok ? 'ok   ' : 'FALLA'} ${casos[i].nombre}`);
    if (!ok) console.log('        ', JSON.stringify(res.debugMessages ?? []), JSON.stringify(res.errorPosition ?? {}));
  });
  return fallas;
}

(async () => {
  const t = await token();
  console.log('firestore.rules');
  const f1 = await probar('firestore.rules', FIRESTORE, t);
  console.log('storage.rules');
  const f2 = await probar('storage.rules', STORAGE, t);
  const total = FIRESTORE.length + STORAGE.length;
  console.log(`\n${total - f1 - f2}/${total} casos ok`);
  process.exit(f1 + f2 ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
