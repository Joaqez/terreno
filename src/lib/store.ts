import { create } from 'zustand';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { escribirConCola, guardarCache, leerCache, reintentarPendientes } from './offline';
import { productosParaTienda } from './catalogo';
import { ConfigObjetivo, OBJETIVO_POR_DEFECTO } from './objetivos';
import { BorradorReporte, guardarBorradorReporte, leerBorradorReporte, presenciaDeStock, semanaISO } from './reportes';
import {
  ComentarioIncidencia,
  Contenido,
  EstadoIncidencia,
  EventoAuditoria,
  FueraDeRango,
  Incidencia,
  IntentoCuestionario,
  InventarioTienda,
  ItemChecklist,
  ItemPedido,
  JefeTienda,
  JornadaVendedor,
  LineaStock,
  PreguntaMantencion,
  Producto,
  ReporteTienda,
  RevisionReporte,
  RolVendedor,
  SolicitudAcceso,
  Tienda,
  UbicacionVisita,
  Vendedor,
  Visita,
} from '../types';

/** Datos editables de un jefe de tienda (lo que pide el formulario). */
export type DatosJefeTienda = Pick<JefeTienda, 'nombre' | 'telefono' | 'email'>;

const vendedorVacio: Vendedor = { id: '', nombre: '', email: '', rol: 'vendedor', minimoDiario: 0 };

/**
 * Estado global de la app, con la misma forma que el `state` del mockup
 * interactivo (terreno.html) — se mantiene así a propósito para que sea
 * fácil trazar cada pantalla contra la especificación validada con el equipo.
 *
 * Cada acción actualiza el estado local de inmediato (misma UX que antes,
 * las pantallas no esperan una respuesta de red para navegar) y en paralelo
 * persiste el cambio en Firestore sin bloquear. `inicializar()` se llama una
 * vez al abrir la app: suscribe la lista de tiendas en vivo y, si ya existe
 * una jornada de hoy en Firestore (ej. la app se cerró a mitad del día), la
 * recupera junto con sus visitas en vez de partir de cero.
 */

/** Borrador de la visita presencial en curso: se va llenando pantalla por
 * pantalla (foto antes → jefe de tienda → productos en tienda → ¿pedido? → pedido → checklist → foto después
 * → observaciones) y se vuelca a una Visita real recién en "Finalizar visita". */
export interface BorradorVisita {
  tiendaId: string;
  tipo?: 'venta' | 'mantencion';
  pedido?: ItemPedido[];
  /** Cantidades que el vendedor cambió a mano en el pedido (productoId → cantidad).
   * El resto se recalcula desde el inventario (ver PedidoScreen). No se guarda en la visita. */
  pedidoManual?: Record<string, number>;
  fotoAntesUrl?: string;
  fotoDespuesUrl?: string;
  /** "No aplica" en la foto (solo si el perfil tiene `puedeOmitirFotos`). */
  fotoAntesNoAplica?: boolean;
  fotoDespuesNoAplica?: boolean;
  jefeTiendaId?: string;
  jefeTiendaNombre?: string;
  checklist?: ItemChecklist[];
  inventario?: InventarioTienda;
  ubicacionVendedor?: UbicacionVisita;
  /** Lo fija RutaScreen al verificar la distancia antes de empezar. */
  fueraDeRango?: FueraDeRango;
  horaInicio: string;
}

const tiendasCol = collection(db, 'tiendas');
const jornadasCol = collection(db, 'jornadas');
const visitasCol = collection(db, 'visitas');
const vendedoresCol = collection(db, 'vendedores');
const productosCol = collection(db, 'productos');
const jefesTiendaCol = collection(db, 'jefesTienda');
const preguntasCol = collection(db, 'preguntasMantencion');
const solicitudesCol = collection(db, 'solicitudesAcceso');
const auditoriaCol = collection(db, 'auditoria');
const reportesCol = collection(db, 'reportesTienda');
const incidenciasCol = collection(db, 'incidencias');
const capacitacionesCol = collection(db, 'capacitaciones');
const intentosCol = collection(db, 'intentosCuestionario');

/** Fecha de hoy (YYYY-MM-DD) en hora de Chile. Antes se usaba
 * `toISOString()`, que es UTC: el día cambiaba a las 21:00 (20:00 en
 * invierno) y una jornada abierta de noche quedaba con la fecha de mañana. */
export function fechaHoyChile(): string {
  try {
    // en-CA formatea como YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
  } catch {
    // Sin soporte de zonas horarias: la hora local del teléfono (en Chile, la misma).
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}

export function idJornadaDeHoy(vendedorId: string) {
  return `${vendedorId}_${fechaHoyChile()}`;
}

/** Tiendas mínimas asignadas a este vendedor (las de su "Ruta del día").
 * Es la base del "X de Y" del inicio y del cierre: antes se contaban todas
 * las tiendas mínimas de Santiago, no solo las del vendedor. */
/** minimoDiario = -1: el vendedor no tiene meta diaria (ej. Santi en la Ruta Sur, 2026-12-07). */
export const SIN_META_DIARIA = -1;

/**
 * Meta de tiendas del día: la fijada en el panel; 0 = el total de sus tiendas
 * mínimas asignadas; -1 (SIN_META_DIARIA) = sin meta (null).
 */
export function metaDiaria(vendedor: Pick<Vendedor, 'minimoDiario'>, totalAsignadas: number): number | null {
  if (vendedor.minimoDiario === SIN_META_DIARIA) return null;
  return vendedor.minimoDiario > 0 ? vendedor.minimoDiario : totalAsignadas;
}

export function tiendasMinimasDe(tiendas: Tienda[], vendedorId: string) {
  return tiendas.filter((t) => t.esMinima && t.vendedorAsignadoId === vendedorId);
}

/** Nombre de un vendedor para mostrar en el panel. Algunas cuentas tienen el
 * correo como nombre (ej. "benjamin@…"): ahí se muestra lo de antes de la @,
 * con mayúscula. El nombre real se corrige en el detalle del vendedor. */
export function nombreVisible(v?: { nombre?: string; email?: string } | null, porDefecto = 'Vendedor') {
  if (!v) return porDefecto;
  const nombre = (v.nombre ?? '').trim();
  if (nombre && !nombre.includes('@')) return nombre;
  const base = (nombre || v.email || '').split('@')[0];
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : porDefecto;
}

/** Nombre para saludar: el primer nombre, o lo de antes de la @ si la cuenta
 * todavía no tiene nombre puesto (`npm run set:nombre`). */
export function primerNombre(nombre: string) {
  return (nombre.includes('@') ? nombre.split('@')[0] : nombre).split(' ')[0];
}

/** Referencia a la suscripción en vivo de `tiendas`, para poder cortarla al
 * cerrar sesión (si no, un segundo login en el mismo dispositivo apilaría
 * un listener nuevo cada vez). */
let unsubTiendas: Unsubscribe | null = null;
let unsubProductos: Unsubscribe | null = null;
let unsubJefes: Unsubscribe | null = null;
let unsubPreguntas: Unsubscribe | null = null;
let unsubSolicitudes: Unsubscribe | null = null;
let unsubReportes: Unsubscribe | null = null;
let unsubPorRevisar: Unsubscribe | null = null;
let unsubObjetivo: Unsubscribe | null = null;
let unsubIncidencias: Unsubscribe | null = null;
let unsubCapacitaciones: Unsubscribe | null = null;
let unsubIntentos: Unsubscribe | null = null;

type SetEstado = (parcial: Partial<TerrenoState>) => void;

/** Qué escucha la sesión actual: 'interno' o 'externo:<tiendaId>'. */
let escuchando: string | null = null;

function detenerEscuchas() {
  unsubTiendas?.();
  unsubTiendas = null;
  unsubProductos?.();
  unsubProductos = null;
  unsubJefes?.();
  unsubJefes = null;
  unsubPreguntas?.();
  unsubPreguntas = null;
  unsubReportes?.();
  unsubReportes = null;
  unsubObjetivo?.();
  unsubObjetivo = null;
  unsubIncidencias?.();
  unsubIncidencias = null;
  unsubCapacitaciones?.();
  unsubCapacitaciones = null;
  unsubIntentos?.();
  unsubIntentos = null;
  escuchando = null;
}

/** Perfil con el que se puede entrar (lo mismo que exigen las reglas). */
export function perfilHabilitado(perfil: Partial<Vendedor>) {
  if (perfil.activo === false) return false;
  if (perfil.rol === 'vendedor' || perfil.rol === 'supervisor') return true;
  return perfil.rol === 'externo' && !!perfil.tiendaId;
}

/**
 * Datos en vivo según el rol. Interno: todas las tiendas, catálogo, jefes y
 * checklist (como siempre). Externo (perfil de tienda, E1 2026-12-07): solo
 * su tienda y el catálogo. No hace nada si ya está escuchando lo mismo.
 */
function escucharSegunRol(set: SetEstado, rol: RolVendedor, tiendaId?: string) {
  const clave = rol === 'externo' ? `externo:${tiendaId ?? ''}` : 'interno';
  if (escuchando === clave) return;
  detenerEscuchas();
  escuchando = clave;

  unsubProductos = onSnapshot(productosCol, (snap) => {
    set({
      productos: snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as Producto)
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    });
  });

  unsubPreguntas = onSnapshot(preguntasCol, (snap) => {
    set({
      preguntasMantencion: snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as PreguntaMantencion)
        .sort((a, b) => a.orden - b.orden),
    });
  });

  // Incidencias (E5): la tienda ve todas las suyas; Brand On, las que no
  // están resueltas (las resueltas se cargan aparte, al pedirlas). La
  // consulta del externo tiene que filtrar por su tienda o las reglas la rechazan.
  unsubIncidencias = onSnapshot(
    rol === 'externo'
      ? query(incidenciasCol, where('tiendaId', '==', tiendaId ?? ''))
      : query(incidenciasCol, where('estado', 'in', ['abierta', 'en_gestion'])),
    (snap) => {
      set({
        incidencias: snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as Incidencia)
          .sort((a, b) => b.actualizadaEn.localeCompare(a.actualizadaEn)),
      });
    }
  );

  // Configuración del objetivo de las tiendas (E4). Sin documento = valores por defecto.
  unsubObjetivo = onSnapshot(doc(db, 'objetivos', 'actual'), (snap) => {
    set({ configObjetivo: { ...OBJETIVO_POR_DEFECTO, ...(snap.data() as Partial<ConfigObjetivo> | undefined) } });
  });

  if (rol === 'externo') {
    if (!tiendaId) return;
    // Biblioteca (E6): solo lo publicado para su cadena (la consulta tiene
    // que pedir exactamente eso o las reglas la rechazan) y sus intentos.
    const cadena = tiendaId.split('-')[0];
    unsubCapacitaciones = onSnapshot(
      query(capacitacionesCol, where('visiblePara', 'array-contains-any', [cadena, 'todas'])),
      (snap) => set({ capacitaciones: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Contenido) })
    );
    unsubIntentos = onSnapshot(query(intentosCol, where('usuarioId', '==', auth.currentUser?.uid ?? '')), (snap) =>
      set({ misIntentos: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as IntentoCuestionario) })
    );
    unsubTiendas = onSnapshot(doc(tiendasCol, tiendaId), (snap) => {
      set({ tiendas: snap.exists() ? [{ id: snap.id, ...snap.data() } as Tienda] : [] });
    });
    // Sus reportes (E2): la consulta tiene que filtrar por su tienda, si no
    // las reglas la rechazan entera.
    unsubReportes = onSnapshot(query(reportesCol, where('tiendaId', '==', tiendaId)), (snap) => {
      set({
        reportesTienda: snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as ReporteTienda)
          .sort((a, b) => b.enviadoEn.localeCompare(a.enviadoEn)),
      });
    });
    set({ jefesTienda: [] });
    return;
  }

  // Lista de tiendas en vivo: refleja altas propias y cambios hechos desde
  // el panel de supervisores.
  unsubTiendas = onSnapshot(tiendasCol, (snap) => {
    set({ tiendas: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Tienda) });
  });
  unsubJefes = onSnapshot(jefesTiendaCol, (snap) => {
    set({
      jefesTienda: snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as JefeTienda)
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    });
  });
}

/** Id para un contenido nuevo de la biblioteca (los archivos se suben bajo ese id). */
export function nuevoIdContenido() {
  return doc(capacitacionesCol).id;
}

/** Intentos de un cuestionario (panel, E6). */
export async function cargarIntentos(capacitacionId: string): Promise<IntentoCuestionario[]> {
  const snap = await getDocs(query(intentosCol, where('capacitacionId', '==', capacitacionId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as IntentoCuestionario).sort((a, b) => b.en.localeCompare(a.en));
}

/** Id para una incidencia nueva (se genera al abrir el formulario: las fotos se suben bajo ese id). */
export function nuevoIdIncidencia() {
  return doc(incidenciasCol).id;
}

/** Perfil de otra cuenta. El externo la usa para leer a su ejecutivo (el
 * vendedor asignado a su tienda; las reglas solo le dejan leer ese). */
export async function leerPerfil(id: string): Promise<Vendedor | null> {
  const snap = await getDoc(doc(vendedoresCol, id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Vendedor) : null;
}

interface TerrenoState {
  vendedor: Vendedor;
  tiendas: Tienda[];
  productos: Producto[];
  /** Todos los jefes de tienda (activos y dados de baja) de todas las tiendas. */
  jefesTienda: JefeTienda[];
  /** Checklist de mantención, ordenado por `orden` (activas e inactivas). */
  preguntasMantencion: PreguntaMantencion[];
  jornada: JornadaVendedor | null;
  visitas: Visita[];
  borrador: BorradorVisita | null;
  cargandoInicial: boolean;
  /** true = la cuenta existe en Firebase Auth pero un supervisor no le ha
   * creado perfil en `vendedores` (o está desactivada). No ve nada. */
  cuentaNoHabilitada: boolean;
  /** Lista de vendedores para el panel de administración (asignar tiendas,
   * editar rol/meta) — no se carga en el arranque normal, solo cuando se
   * entra a esa sección. */
  vendedoresDisponibles: Vendedor[];
  /** Visitas de todos los vendedores, para revisarlas desde el panel de administración. */
  visitasAdmin: Visita[];
  cargandoVisitasAdmin: boolean;

  /** Vuelca a `vendedor` los datos del usuario ya autenticado en Firebase Auth
   * (el nombre viene del "display name" configurado al crear la cuenta en la
   * consola). Se llama desde App.tsx cuando `onAuthStateChanged` entrega un
   * usuario válido, antes de `inicializar()`. */
  setVendedorAutenticado: (usuario: { uid: string; email: string | null; displayName: string | null }) => void;
  /** Limpia el estado local al cerrar sesión — no borra nada de Firestore. */
  cerrarSesionLocal: () => void;

  inicializar: () => Promise<void>;
  iniciarJornada: () => void;
  finalizarJornada: () => void;
  agregarTiendaCreadaPorVendedor: (tienda: Omit<Tienda, 'id' | 'esMinima' | 'distanciaKm'>) => void;
  registrarVisita: (visita: Omit<Visita, 'id' | 'vendedorId' | 'jornadaId'>) => Visita;
  marcarGestionRapida: (tiendaId: string, motivo: string) => void;

  /** Jefes de tienda: los vendedores los crean, editan y dan de baja desde la visita. */
  crearJefeTienda: (tiendaId: string, datos: DatosJefeTienda) => JefeTienda;
  actualizarJefeTienda: (jefeId: string, datos: DatosJefeTienda) => void;
  darDeBajaJefeTienda: (jefeId: string) => void;
  reactivarJefeTienda: (jefeId: string) => void;

  /** Checklist de mantención (panel de administración). */
  crearPreguntaMantencion: (texto: string) => void;
  actualizarPreguntaMantencion: (
    id: string,
    cambios: Partial<Pick<PreguntaMantencion, 'texto' | 'activa' | 'paraVendedores' | 'paraTiendas'>>
  ) => void;
  moverPreguntaMantencion: (id: string, direccion: -1 | 1) => void;

  iniciarBorrador: (tiendaId: string) => void;
  actualizarBorrador: (cambios: Partial<BorradorVisita>) => void;
  finalizarBorrador: (observaciones?: string) => void;
  /** "Cancelar visita": bota la visita a medias sin guardar nada. */
  descartarBorrador: () => void;

  /** Panel de administración (solo para vendedor.rol === 'supervisor'). */
  cargarVendedores: () => Promise<void>;
  cargarVisitasAdmin: () => Promise<void>;
  actualizarTienda: (tiendaId: string, cambios: Partial<Omit<Tienda, 'id'>>) => void;
  actualizarVendedor: (
    vendedorId: string,
    cambios: Partial<Pick<Vendedor, 'rol' | 'minimoDiario' | 'nombre' | 'activo' | 'tiendaId' | 'telefono' | 'jefeTiendaId' | 'puedeOmitirFotos'>>
  ) => void;
  /** Solicitudes de acceso (solo se cargan para supervisores, en vivo). */
  solicitudesAcceso: SolicitudAcceso[];
  /** Crea el perfil en `vendedores` con ese rol y marca la solicitud como aprobada. */
  aprobarSolicitud: (solicitud: SolicitudAcceso, rol: RolVendedor, tiendaId?: string) => void;

  // ---- Reporte de tienda (persona de tienda, E2) ----
  /** Reportes de su tienda (solo para el perfil externo), del más nuevo al más antiguo. */
  reportesTienda: ReporteTienda[];
  /** Reporte en curso; se guarda en el celular hasta enviarlo. */
  borradorReporte: BorradorReporte | null;
  iniciarReporte: () => void;
  actualizarBorradorReporte: (cambios: Partial<BorradorReporte>) => void;
  descartarBorradorReporte: () => void;
  /** Envía el reporte (por la cola: sin señal queda pendiente y se manda solo). */
  enviarReporte: () => ReporteTienda | null;
  /** Abre un reporte devuelto para corregir como borrador. false si hay otro reporte a medias. */
  corregirReporte: (reporte: ReporteTienda) => boolean;

  // ---- Revisión de reportes (supervisores, E3) ----
  /** Reportes "enviado" esperando revisión, en vivo (solo supervisores). */
  reportesPorRevisar: ReporteTienda[];
  /** Últimos 500 reportes de todas las tiendas, para el panel (se cargan al entrar). */
  reportesAdmin: ReporteTienda[];
  cargandoReportesAdmin: boolean;
  cargarReportesAdmin: () => Promise<void>;
  revisarReporte: (reporte: ReporteTienda, estado: RevisionReporte['estado'], motivo: string) => void;

  // ---- Incidencias (E5) ----
  /** Tienda: todas las suyas. Brand On: las abiertas y en gestión (de todas las tiendas). */
  incidencias: Incidencia[];
  /** Resueltas (Brand On), se cargan al pedirlas. */
  incidenciasResueltas: Incidencia[];
  cargarIncidenciasResueltas: () => Promise<void>;
  crearIncidencia: (datos: Pick<Incidencia, 'categoria' | 'descripcion' | 'prioridad' | 'fotos'> & { id: string }) => Incidencia | null;
  /** Agrega un mensaje y, si se indica, cambia el estado. */
  comentarIncidencia: (incidencia: Incidencia, texto: string, nuevoEstado?: EstadoIncidencia) => void;

  /** Catálogo (supervisores): por ahora solo el stock mínimo de cada producto. */
  actualizarProducto: (productoId: string, cambios: Pick<Producto, 'stockMinimo'>) => void;

  // ---- Biblioteca y capacitaciones (E6) ----
  /** Supervisor: todo. Persona de tienda: lo publicado para su cadena. */
  capacitaciones: Contenido[];
  /** Intentos de cuestionario de la persona de tienda. */
  misIntentos: IntentoCuestionario[];
  /** Crea o reemplaza un contenido (supervisores). */
  guardarContenido: (contenido: Contenido) => void;
  registrarIntento: (capacitacionId: string, respuestas: number[][], resultado: Pick<IntentoCuestionario, 'correctas' | 'total' | 'porcentaje' | 'aprobado'>) => void;

  // ---- Objetivos de las tiendas (E4) ----
  configObjetivo: ConfigObjetivo;
  /** Solo supervisores (lo exigen las reglas). */
  guardarConfigObjetivo: (cambios: Partial<ConfigObjetivo>) => void;
  rechazarSolicitud: (solicitud: SolicitudAcceso) => void;
}

export const useTerrenoStore = create<TerrenoState>((set, get) => ({
  vendedor: vendedorVacio,
  tiendas: [],
  productos: [],
  jefesTienda: [],
  preguntasMantencion: [],
  jornada: null,
  visitas: [],
  borrador: null,
  cargandoInicial: true,
  cuentaNoHabilitada: false,
  vendedoresDisponibles: [],
  visitasAdmin: [],
  cargandoVisitasAdmin: false,
  solicitudesAcceso: [],
  reportesTienda: [],
  borradorReporte: null,
  reportesPorRevisar: [],
  reportesAdmin: [],
  cargandoReportesAdmin: false,
  configObjetivo: OBJETIVO_POR_DEFECTO,
  incidencias: [],
  incidenciasResueltas: [],

  cargarIncidenciasResueltas: async () => {
    // Sin orderBy (evita crear un índice compuesto): se ordena acá.
    const snap = await getDocs(query(incidenciasCol, where('estado', '==', 'resuelta'), limit(300)));
    set({
      incidenciasResueltas: snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as Incidencia)
        .sort((a, b) => b.actualizadaEn.localeCompare(a.actualizadaEn)),
    });
  },

  crearIncidencia: (datos) => {
    const { vendedor } = get();
    if (!vendedor.tiendaId) return null;
    const ahora = new Date().toISOString();
    const fecha = fechaHoyChile().slice(2).replace(/-/g, '');
    const incidencia: Incidencia = {
      id: datos.id,
      codigo: `${fecha}-${datos.id.slice(0, 4).toUpperCase()}`,
      tiendaId: vendedor.tiendaId,
      autorId: vendedor.id,
      autorNombre: vendedor.nombre,
      categoria: datos.categoria,
      descripcion: datos.descripcion.trim(),
      prioridad: datos.prioridad,
      fotos: datos.fotos,
      estado: 'abierta',
      creadaEn: ahora,
      actualizadaEn: ahora,
    };
    const { id, ...resto } = incidencia;
    set({ incidencias: [incidencia, ...get().incidencias.filter((i) => i.id !== id)] });
    escribirConCola('incidencias', id, 'set', resto);
    return incidencia;
  },

  comentarIncidencia: (incidencia, texto, nuevoEstado) => {
    const { vendedor } = get();
    const ahora = new Date().toISOString();
    const deBrandOn = vendedor.rol !== 'externo';
    const autorNombre = deBrandOn
      ? nombreVisible(get().vendedoresDisponibles.find((v) => v.id === vendedor.id) ?? vendedor)
      : vendedor.nombre;
    const limpio = texto.trim();
    const comentarioRef = doc(collection(db, 'incidencias', incidencia.id, 'comentarios'));
    const comentario: Omit<ComentarioIncidencia, 'id'> = {
      autorId: vendedor.id,
      autorNombre,
      deBrandOn,
      texto: limpio,
      en: ahora,
      ...(nuevoEstado && nuevoEstado !== incidencia.estado ? { cambioEstado: nuevoEstado } : {}),
    };
    const cambios: Partial<Incidencia> = {
      actualizadaEn: ahora,
      ...(limpio ? { ultimoComentario: { texto: limpio, autorNombre, deBrandOn, en: ahora } } : {}),
      ...(nuevoEstado ? { estado: nuevoEstado } : {}),
      ...(nuevoEstado === 'resuelta' ? { resueltaEn: ahora } : {}),
    };
    const aplicar = (lista: Incidencia[]) => lista.map((i) => (i.id === incidencia.id ? { ...i, ...cambios } : i));
    set({ incidencias: aplicar(get().incidencias), incidenciasResueltas: aplicar(get().incidenciasResueltas) });
    if (limpio || comentario.cambioEstado) {
      escribirConCola(`incidencias/${incidencia.id}/comentarios`, comentarioRef.id, 'set', comentario);
    }
    escribirConCola('incidencias', incidencia.id, 'update', cambios);
  },

  capacitaciones: [],
  misIntentos: [],

  guardarContenido: (contenido) => {
    const { id, ...datos } = contenido;
    set({ capacitaciones: [...get().capacitaciones.filter((c) => c.id !== id), contenido] });
    escribirConCola('capacitaciones', id, 'set', datos);
  },

  registrarIntento: (capacitacionId, respuestas, resultado) => {
    const { vendedor } = get();
    const ref = doc(intentosCol);
    const intento: IntentoCuestionario = {
      id: ref.id,
      capacitacionId,
      usuarioId: vendedor.id,
      usuarioNombre: vendedor.nombre,
      tiendaId: vendedor.tiendaId ?? '',
      respuestas: respuestas.map((marcadas) => ({ marcadas })),
      ...resultado,
      en: new Date().toISOString(),
    };
    const { id, ...datos } = intento;
    set({ misIntentos: [...get().misIntentos, intento] });
    escribirConCola('intentosCuestionario', id, 'set', datos);
  },

  actualizarProducto: (productoId, cambios) => {
    set({ productos: get().productos.map((p) => (p.id === productoId ? { ...p, ...cambios } : p)) });
    // null (no undefined) para "sin mínimo": la cola descarta los undefined.
    escribirConCola('productos', productoId, 'update', { stockMinimo: cambios.stockMinimo ?? null });
  },

  guardarConfigObjetivo: (cambios) => {
    const configObjetivo = { ...get().configObjetivo, ...cambios };
    set({ configObjetivo });
    escribirConCola('objetivos', 'actual', 'set', configObjetivo);
  },

  setVendedorAutenticado: (usuario) => {
    set({
      vendedor: {
        id: usuario.uid,
        nombre: usuario.displayName || usuario.email || 'Vendedor',
        email: usuario.email ?? '',
        rol: 'vendedor',
        minimoDiario: 0,
      },
    });
  },

  cerrarSesionLocal: () => {
    detenerEscuchas();
    unsubPorRevisar?.();
    unsubPorRevisar = null;
    unsubSolicitudes?.();
    unsubSolicitudes = null;
    set({
      vendedor: vendedorVacio,
      tiendas: [],
      productos: [],
      jefesTienda: [],
      preguntasMantencion: [],
      jornada: null,
      visitas: [],
      borrador: null,
      cargandoInicial: true,
      cuentaNoHabilitada: false,
      vendedoresDisponibles: [],
      visitasAdmin: [],
      solicitudesAcceso: [],
      reportesTienda: [],
      borradorReporte: null,
      reportesPorRevisar: [],
      reportesAdmin: [],
      incidencias: [],
      incidenciasResueltas: [],
      capacitaciones: [],
      misIntentos: [],
    });
  },

  inicializar: async () => {
    const vendedorId = get().vendedor.id;

    // Caché local primero: no depende de señal. Si no hay conexión, esto es
    // todo lo que el vendedor va a ver hasta que vuelva — mejor eso que un
    // spinner infinito esperando una respuesta que puede no llegar.
    const cache = await leerCache(vendedorId);
    if (cache) {
      set({
        tiendas: cache.tiendas,
        productos: cache.productos ?? [],
        jefesTienda: cache.jefesTienda ?? [],
        preguntasMantencion: cache.preguntasMantencion ?? [],
        jornada: cache.jornada,
        visitas: cache.visitas,
      });
    }
    // Con el rol de la caché se puede mostrar la app al tiro. Sin él (primera
    // vez en este equipo) se espera a leer el perfil: si no, una persona de
    // tienda vería un instante el Inicio de vendedor.
    if (cache?.perfil) {
      set({
        vendedor: { ...get().vendedor, rol: cache.perfil.rol, tiendaId: cache.perfil.tiendaId },
        cargandoInicial: false,
      });
    }

    // Reintenta escrituras que quedaron pendientes de una sesión anterior
    // sin señal (no bloquea, no hace falta esperarla).
    reintentarPendientes();

    // Datos en vivo según el rol. Se arranca con el rol que quedó en caché
    // (para que sin señal igual se conecte cuando vuelva) y se corrige si el
    // perfil leído de Firestore dice otra cosa. Un externo solo escucha su
    // tienda y el catálogo: escuchar todas las tiendas le daría
    // "permission-denied" (las reglas no filtran, rechazan la consulta entera).
    escucharSegunRol(set, cache?.perfil?.rol ?? 'vendedor', cache?.perfil?.tiendaId);

    try {
      // Perfil del vendedor (rol, meta diaria) — vive aparte de Firebase Auth
      // porque Auth no tiene "rol" ni lo necesita el panel de administración
      // para listar vendedores. Desde 2026-12-07 (E0, seguridad) ya NO se crea
      // solo al primer login: antes cualquier cuenta nueva quedaba como
      // vendedor y veía todo. Sin perfil (o con `activo: false`) la cuenta no
      // ve nada; el perfil lo crea un supervisor al aprobar su solicitud de
      // acceso. Las reglas de Firestore exigen lo mismo.
      const perfilSnap = await getDoc(doc(vendedoresCol, vendedorId));
      const perfil = perfilSnap.exists() ? (perfilSnap.data() as Partial<Vendedor>) : null;
      if (!perfil || !perfilHabilitado(perfil)) {
        get().cerrarSesionLocal();
        set({ cuentaNoHabilitada: true, cargandoInicial: false });
        return;
      }
      set({
        vendedor: {
          ...get().vendedor,
          rol: perfil.rol!,
          minimoDiario: perfil.minimoDiario ?? 0,
          tiendaId: perfil.tiendaId,
          telefono: perfil.telefono,
          puedeOmitirFotos: perfil.puedeOmitirFotos === true,
        },
        cargandoInicial: false,
      });
      escucharSegunRol(set, perfil.rol!, perfil.tiendaId);
      // Un externo no tiene jornada ni visitas: solo retoma su reporte a medias.
      if (perfil.rol === 'externo') {
        const borradorReporte = await leerBorradorReporte(vendedorId);
        set({ borradorReporte: borradorReporte?.tiendaId === perfil.tiendaId ? borradorReporte : null });
        return;
      }

      // Supervisores: solicitudes de acceso en vivo (aviso en Inicio y lista
      // en el panel de vendedores).
      unsubSolicitudes?.();
      unsubSolicitudes = null;
      unsubPorRevisar?.();
      unsubPorRevisar = null;
      if (perfil.rol === 'supervisor') {
        unsubSolicitudes = onSnapshot(solicitudesCol, (snap) => {
          set({
            solicitudesAcceso: snap.docs
              .map((d) => ({ id: d.id, ...d.data() }) as SolicitudAcceso)
              .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn)),
          });
        });
        // Reportes de tiendas esperando revisión (E3): aviso en Inicio y en el panel.
        // Biblioteca (E6): los supervisores ven todo el contenido, en cualquier estado.
        unsubCapacitaciones?.();
        unsubCapacitaciones = onSnapshot(capacitacionesCol, (snap) =>
          set({ capacitaciones: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Contenido) })
        );
        unsubPorRevisar = onSnapshot(query(reportesCol, where('estado', '==', 'enviado')), (snap) => {
          set({
            reportesPorRevisar: snap.docs
              .map((d) => ({ id: d.id, ...d.data() }) as ReporteTienda)
              .sort((a, b) => a.enviadoEn.localeCompare(b.enviadoEn)),
          });
        });
      }

      // Si ya existe una jornada de hoy en Firestore (ej. la app se cerró a
      // mitad del día y se volvió a abrir), la recuperamos junto a sus
      // visitas en vez de quedarnos solo con lo que había en caché. Si NO
      // existe, hay que limpiar explícitamente `jornada`/`visitas` — si no,
      // se queda mostrando lo que trajo la caché de un día anterior (bug
      // real encontrado 2026-09-15: al loguearse un día nuevo sin haber
      // iniciado jornada todavía, aparecían visitas de días previos).
      const idHoy = idJornadaDeHoy(vendedorId);
      const jornadaSnap = await getDoc(doc(jornadasCol, idHoy));
      if (jornadaSnap.exists()) {
        const jornada = jornadaSnap.data() as JornadaVendedor;
        const visitasSnap = await getDocs(query(visitasCol, where('jornadaId', '==', jornada.id)));
        set({
          jornada,
          visitas: visitasSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Visita),
        });
      } else if (get().jornada?.id !== idHoy) {
        // La caché tenía una jornada que no es la de hoy (de otro día) — se limpia.
        set({ jornada: null, visitas: [] });
      }
    } catch (err) {
      // Sin señal, típicamente — la app ya sigue andando con lo que había
      // en caché; esto se reintenta solo la próxima vez que se abra.
      console.error('No se pudo sincronizar con Firestore al iniciar', err);
      set({ cargandoInicial: false });
    }
  },

  iniciarJornada: () => {
    const vendedorId = get().vendedor.id;
    const jornada: JornadaVendedor = {
      id: idJornadaDeHoy(vendedorId),
      vendedorId,
      fecha: fechaHoyChile(),
      horaInicio: new Date().toISOString(),
      tiendaIds: get()
        .tiendas.filter((t) => t.esMinima && t.vendedorAsignadoId === vendedorId)
        .map((t) => t.id),
      visitaIds: [],
    };
    set({ jornada });
    escribirConCola('jornadas', jornada.id, 'set', jornada);
  },

  finalizarJornada: () => {
    const jornada = get().jornada;
    if (!jornada) return;
    const cambios = { horaFin: new Date().toISOString() };
    set({ jornada: { ...jornada, ...cambios } });
    escribirConCola('jornadas', jornada.id, 'update', cambios);
  },

  agregarTiendaCreadaPorVendedor: (tienda) => {
    const ref = doc(tiendasCol);
    const nueva: Tienda = { ...tienda, id: ref.id, esMinima: false, distanciaKm: null, agregadaPorVendedor: true };
    set({ tiendas: [...get().tiendas, nueva] });
    escribirConCola('tiendas', nueva.id, 'set', nueva);
    // El contacto que se anota al crear la tienda pasa a ser su primer jefe de tienda.
    if (tienda.contacto) {
      get().crearJefeTienda(nueva.id, { nombre: tienda.contacto, telefono: tienda.telefono });
    }

    const jornada = get().jornada;
    if (jornada) {
      const tiendaIds = [...jornada.tiendaIds, nueva.id];
      set({ jornada: { ...jornada, tiendaIds } });
      escribirConCola('jornadas', jornada.id, 'update', { tiendaIds });
    }
  },

  registrarVisita: (visita) => {
    const jornada = get().jornada;
    const ref = doc(visitasCol);
    const nueva: Visita = {
      ...visita,
      id: ref.id,
      vendedorId: get().vendedor.id,
      jornadaId: jornada?.id ?? '',
    };
    set({ visitas: [...get().visitas, nueva] });
    escribirConCola('visitas', nueva.id, 'set', nueva);

    if (jornada) {
      const visitaIds = [...jornada.visitaIds, nueva.id];
      set({ jornada: { ...jornada, visitaIds } });
      escribirConCola('jornadas', jornada.id, 'update', { visitaIds });
    }
    return nueva;
  },

  marcarGestionRapida: (tiendaId, motivo) => {
    get().registrarVisita({
      tiendaId,
      modo: 'rapida',
      motivoGestionRapida: motivo,
      horaInicio: new Date().toISOString(),
      horaFin: new Date().toISOString(),
    });
  },

  crearJefeTienda: (tiendaId, datos) => {
    const ref = doc(jefesTiendaCol);
    const nuevo: JefeTienda = {
      id: ref.id,
      tiendaId,
      nombre: datos.nombre.trim(),
      telefono: datos.telefono?.trim() || undefined,
      email: datos.email?.trim() || undefined,
      activo: true,
      origen: 'vendedor',
      creadoPorId: get().vendedor.id,
      creadoEn: new Date().toISOString(),
    };
    set({ jefesTienda: [...get().jefesTienda, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)) });
    escribirConCola('jefesTienda', nuevo.id, 'set', nuevo);
    return nuevo;
  },

  actualizarJefeTienda: (jefeId, datos) => {
    // Vacío = '' (no undefined): la cola descarta los undefined y entonces
    // borrar un teléfono no llegaría nunca a Firestore.
    const cambios = {
      nombre: datos.nombre.trim(),
      telefono: datos.telefono?.trim() ?? '',
      email: datos.email?.trim() ?? '',
      actualizadoPorId: get().vendedor.id,
      actualizadoEn: new Date().toISOString(),
    };
    set({ jefesTienda: get().jefesTienda.map((j) => (j.id === jefeId ? { ...j, ...cambios } : j)) });
    escribirConCola('jefesTienda', jefeId, 'update', cambios);
  },

  darDeBajaJefeTienda: (jefeId) => {
    const cambios = { activo: false, bajaPorId: get().vendedor.id, bajaEn: new Date().toISOString() };
    set({ jefesTienda: get().jefesTienda.map((j) => (j.id === jefeId ? { ...j, ...cambios } : j)) });
    escribirConCola('jefesTienda', jefeId, 'update', cambios);
  },

  reactivarJefeTienda: (jefeId) => {
    // '' en vez de undefined, por el mismo motivo que en actualizarJefeTienda.
    const cambios = { activo: true, bajaPorId: '', bajaEn: '' };
    set({ jefesTienda: get().jefesTienda.map((j) => (j.id === jefeId ? { ...j, ...cambios } : j)) });
    escribirConCola('jefesTienda', jefeId, 'update', cambios);
  },

  crearPreguntaMantencion: (texto) => {
    const ref = doc(preguntasCol);
    const preguntas = get().preguntasMantencion;
    const nueva: PreguntaMantencion = {
      id: ref.id,
      texto: texto.trim(),
      orden: preguntas.length ? Math.max(...preguntas.map((p) => p.orden)) + 1 : 1,
      activa: true,
    };
    set({ preguntasMantencion: [...preguntas, nueva] });
    escribirConCola('preguntasMantencion', nueva.id, 'set', nueva);
  },

  actualizarPreguntaMantencion: (id, cambios) => {
    const limpios = cambios.texto != null ? { ...cambios, texto: cambios.texto.trim() } : cambios;
    set({ preguntasMantencion: get().preguntasMantencion.map((p) => (p.id === id ? { ...p, ...limpios } : p)) });
    escribirConCola('preguntasMantencion', id, 'update', limpios);
  },

  moverPreguntaMantencion: (id, direccion) => {
    const lista = [...get().preguntasMantencion];
    const i = lista.findIndex((p) => p.id === id);
    const j = i + direccion;
    if (i < 0 || j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    // Renumera todo 1..n: deja el orden limpio aunque haya habido empates.
    const renumeradas = lista.map((p, k) => ({ ...p, orden: k + 1 }));
    const cambiadas = renumeradas.filter((p) => get().preguntasMantencion.find((x) => x.id === p.id)?.orden !== p.orden);
    set({ preguntasMantencion: renumeradas });
    cambiadas.forEach((p) => escribirConCola('preguntasMantencion', p.id, 'update', { orden: p.orden }));
  },

  iniciarBorrador: (tiendaId) => {
    set({ borrador: { tiendaId, horaInicio: new Date().toISOString() } });
  },

  actualizarBorrador: (cambios) => {
    const actual = get().borrador;
    if (!actual) return;
    set({ borrador: { ...actual, ...cambios } });
  },

  finalizarBorrador: (observaciones) => {
    const b = get().borrador;
    if (!b || !b.tipo) return;
    const visita = get().registrarVisita({
      tiendaId: b.tiendaId,
      modo: 'presencial',
      tipo: b.tipo,
      pedido: b.pedido,
      fotoAntesUrl: b.fotoAntesUrl,
      fotoDespuesUrl: b.fotoDespuesUrl,
      // JSON de la cola offline: solo se escribe si aplica.
      ...(b.fotoAntesNoAplica ? { fotoAntesNoAplica: true } : {}),
      ...(b.fotoDespuesNoAplica ? { fotoDespuesNoAplica: true } : {}),
      jefeTiendaId: b.jefeTiendaId,
      jefeTiendaNombre: b.jefeTiendaNombre,
      checklist: b.checklist,
      inventario: b.inventario,
      ubicacionVendedor: b.ubicacionVendedor,
      fueraDeRango: b.fueraDeRango,
      observaciones,
      horaInicio: b.horaInicio,
      horaFin: new Date().toISOString(),
    });
    // Copia en la tienda: precarga la próxima visita (sin red, porque las
    // tiendas ya están en caché) y es el "último inventario" del panel.
    if (b.inventario) {
      get().actualizarTienda(b.tiendaId, {
        ultimoInventario: { ...b.inventario, fecha: visita.horaFin, visitaId: visita.id, vendedorId: visita.vendedorId },
      });
    }
    set({ borrador: null });
  },

  descartarBorrador: () => {
    set({ borrador: null });
  },

  cargarVendedores: async () => {
    const snap = await getDocs(vendedoresCol);
    set({ vendedoresDisponibles: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Vendedor) });
  },

  cargarVisitasAdmin: async () => {
    set({ cargandoVisitasAdmin: true });
    try {
      const snap = await getDocs(query(visitasCol, orderBy('horaInicio', 'desc'), limit(1000)));
      set({ visitasAdmin: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Visita) });
    } finally {
      set({ cargandoVisitasAdmin: false });
    }
  },

  actualizarTienda: (tiendaId, cambios) => {
    set({ tiendas: get().tiendas.map((t) => (t.id === tiendaId ? { ...t, ...cambios } : t)) });
    escribirConCola('tiendas', tiendaId, 'update', cambios);
  },

  actualizarVendedor: (vendedorId, cambios) => {
    const antes = get().vendedoresDisponibles.find((v) => v.id === vendedorId);
    set({
      vendedoresDisponibles: get().vendedoresDisponibles.map((v) => (v.id === vendedorId ? { ...v, ...cambios } : v)),
    });
    if (get().vendedor.id === vendedorId) {
      set({ vendedor: { ...get().vendedor, ...cambios } });
    }
    escribirConCola('vendedores', vendedorId, 'update', cambios);

    // Auditoría de los cambios que dan o quitan acceso (E1).
    const yo = get().vendedor.id;
    const tiendaNombre = (id?: string) => get().tiendas.find((t) => t.id === id)?.nombre ?? id ?? '—';
    if (cambios.rol && cambios.rol !== antes?.rol) {
      registrarAuditoria(yo, 'cambiar_rol', vendedorId, `${antes?.rol ?? '—'} → ${cambios.rol}`);
    }
    if (cambios.tiendaId && cambios.tiendaId !== antes?.tiendaId) {
      registrarAuditoria(yo, 'cambiar_tienda', vendedorId, `${tiendaNombre(antes?.tiendaId)} → ${tiendaNombre(cambios.tiendaId)}`);
    }
    if (cambios.activo === false && antes?.activo !== false) registrarAuditoria(yo, 'desactivar', vendedorId, '');
    if (cambios.activo === true && antes?.activo === false) registrarAuditoria(yo, 'reactivar', vendedorId, '');
  },

  aprobarSolicitud: (solicitud, rol, tiendaId) => {
    if (rol === 'externo' && !tiendaId) return;
    const ahora = new Date().toISOString();
    const yo = get().vendedor.id;
    const perfil: Omit<Vendedor, 'id'> = {
      nombre: solicitud.nombre,
      email: solicitud.email,
      rol,
      minimoDiario: 0,
      activo: true,
      creadoPorId: yo,
      creadoEn: ahora,
      ...(rol === 'externo' ? { tiendaId } : {}),
    };
    // Aprobada como vendedor/supervisor = es de Brand On, aunque haya marcado
    // "En una tienda" por error (el supervisor lo corrige al aprobar).
    const resolucion = {
      estado: 'aprobada' as const,
      tipo: rol === 'externo' ? ('tienda' as const) : ('brandon' as const),
      resueltaPorId: yo,
      resueltaEn: ahora,
    };
    set({
      vendedoresDisponibles: [...get().vendedoresDisponibles.filter((v) => v.id !== solicitud.id), { id: solicitud.id, ...perfil }],
      solicitudesAcceso: get().solicitudesAcceso.map((s) => (s.id === solicitud.id ? { ...s, ...resolucion } : s)),
    });
    escribirConCola('vendedores', solicitud.id, 'set', perfil);
    escribirConCola('solicitudesAcceso', solicitud.id, 'update', resolucion);
    const tienda = get().tiendas.find((t) => t.id === tiendaId);
    registrarAuditoria(yo, 'aprobar_solicitud', solicitud.id, rol === 'externo' ? `externo · ${tienda?.nombre ?? tiendaId}` : rol);
  },

  rechazarSolicitud: (solicitud) => {
    const resolucion = { estado: 'rechazada' as const, resueltaPorId: get().vendedor.id, resueltaEn: new Date().toISOString() };
    set({ solicitudesAcceso: get().solicitudesAcceso.map((s) => (s.id === solicitud.id ? { ...s, ...resolucion } : s)) });
    escribirConCola('solicitudesAcceso', solicitud.id, 'update', resolucion);
    registrarAuditoria(get().vendedor.id, 'rechazar_solicitud', solicitud.id, solicitud.email);
  },

  iniciarReporte: () => {
    const { vendedor, tiendas, productos } = get();
    const tienda = tiendas.find((t) => t.id === vendedor.tiendaId);
    if (!tienda) return;
    // Una línea por producto de la cadena, sin informar (null ≠ 0).
    const stock: LineaStock[] = productosParaTienda(productos, tienda).map((p) => ({
      productoId: p.id,
      nombre: p.nombre,
      sku: p.sku,
      exhibicion: null,
      bodega: null,
    }));
    const borradorReporte: BorradorReporte = {
      id: doc(reportesCol).id,
      tiendaId: tienda.id,
      creadoEn: new Date().toISOString(),
      stock,
      bodegaRevisada: true,
      exhibicion: [],
      fotos: [],
      observaciones: '',
    };
    set({ borradorReporte });
    guardarBorradorReporte(vendedor.id, borradorReporte);
  },

  actualizarBorradorReporte: (cambios) => {
    const actual = get().borradorReporte;
    if (!actual) return;
    const borradorReporte = { ...actual, ...cambios };
    set({ borradorReporte });
    guardarBorradorReporte(get().vendedor.id, borradorReporte);
  },

  descartarBorradorReporte: () => {
    set({ borradorReporte: null });
    guardarBorradorReporte(get().vendedor.id, null);
  },

  enviarReporte: () => {
    const { borradorReporte: b, vendedor } = get();
    if (!b) return null;
    const enviadoEn = new Date().toISOString();
    const c = b.corrigiendo;
    const reporte: ReporteTienda = {
      id: b.id,
      tiendaId: b.tiendaId,
      autorId: vendedor.id,
      autorNombre: vendedor.nombre,
      creadoEn: b.creadoEn,
      enviadoEn,
      // Una corrección mantiene la semana del envío original (para los objetivos).
      semana: c?.semana ?? semanaISO(fechaHoyChile()),
      stock: b.bodegaRevisada ? b.stock : b.stock.map((l) => ({ ...l, bodega: null })),
      bodegaRevisada: b.bodegaRevisada,
      exhibicion: b.exhibicion,
      // Sin `repetida: undefined`: Firestore rechaza undefined dentro de arrays.
      fotos: b.fotos.map((f) => ({ url: f.url, huella: f.huella, tomadaEn: f.tomadaEn, ...(f.repetida ? { repetida: true } : {}) })),
      observaciones: b.observaciones.trim(),
      estado: 'enviado',
      version: c ? c.version + 1 : 1,
      // Las reglas exigen que una corrección no toque las revisiones.
      ...(c?.revision ? { revision: c.revision } : {}),
      ...(c?.historial ? { historial: c.historial } : {}),
    };
    const { id, ...datos } = reporte;
    set({ reportesTienda: [reporte, ...get().reportesTienda.filter((r) => r.id !== id)], borradorReporte: null });
    guardarBorradorReporte(vendedor.id, null);
    escribirConCola('reportesTienda', id, 'set', datos);
    return reporte;
  },

  corregirReporte: (reporte) => {
    const actual = get().borradorReporte;
    if (actual && actual.id !== reporte.id) return false;
    const borradorReporte: BorradorReporte = {
      id: reporte.id,
      tiendaId: reporte.tiendaId,
      creadoEn: reporte.creadoEn,
      stock: reporte.stock,
      bodegaRevisada: reporte.bodegaRevisada,
      exhibicion: reporte.exhibicion,
      fotos: reporte.fotos,
      observaciones: reporte.observaciones,
      corrigiendo: {
        version: reporte.version,
        semana: reporte.semana,
        ...(reporte.revision ? { revision: reporte.revision } : {}),
        ...(reporte.historial ? { historial: reporte.historial } : {}),
      },
    };
    set({ borradorReporte });
    guardarBorradorReporte(get().vendedor.id, borradorReporte);
    return true;
  },

  cargarReportesAdmin: async () => {
    set({ cargandoReportesAdmin: true });
    try {
      const snap = await getDocs(query(reportesCol, orderBy('enviadoEn', 'desc'), limit(500)));
      set({ reportesAdmin: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ReporteTienda) });
    } finally {
      set({ cargandoReportesAdmin: false });
    }
  },

  revisarReporte: (reporte, estado, motivo) => {
    const { vendedor } = get();
    const revision: RevisionReporte = {
      estado,
      motivo: motivo.trim(),
      porId: vendedor.id,
      // El nombre corregido en el panel si existe; si la cuenta solo tiene el
      // correo, la parte antes de la @ (como en el resto del panel).
      porNombre: nombreVisible(get().vendedoresDisponibles.find((v) => v.id === vendedor.id) ?? vendedor),
      en: new Date().toISOString(),
      version: reporte.version,
    };
    const cambios = { estado, revision, historial: [...(reporte.historial ?? []), revision] };
    const aplicar = (lista: ReporteTienda[]) => lista.map((r) => (r.id === reporte.id ? { ...r, ...cambios } : r));
    set({
      reportesAdmin: aplicar(get().reportesAdmin),
      reportesPorRevisar: get().reportesPorRevisar.filter((r) => r.id !== reporte.id),
    });
    escribirConCola('reportesTienda', reporte.id, 'update', cambios);

    // Aprobado: pasa a ser lo precargado en "Productos en tienda" de los
    // vendedores, si es más nuevo que lo que había (E3, decisión 2026-12-07).
    const tienda = get().tiendas.find((t) => t.id === reporte.tiendaId);
    if (estado === 'aprobado' && tienda && (!tienda.ultimoInventario || tienda.ultimoInventario.fecha < reporte.enviadoEn)) {
      get().actualizarTienda(tienda.id, {
        ultimoInventario: {
          ...presenciaDeStock(reporte.stock, reporte.bodegaRevisada),
          fecha: reporte.enviadoEn,
          reporteId: reporte.id,
          vendedorId: reporte.autorId,
        },
      });
    }
    const accion = estado === 'aprobado' ? 'aprobar_reporte' : estado === 'rechazado' ? 'rechazar_reporte' : 'pedir_correccion';
    registrarAuditoria(vendedor.id, accion, reporte.autorId, `${tienda?.nombre ?? reporte.tiendaId} · reporte ${reporte.id} v${reporte.version}${motivo.trim() ? ` · ${motivo.trim()}` : ''}`);
  },
}));

/** Deja registro en `auditoria` (solo se crea; las reglas no dejan editar ni borrar). */
function registrarAuditoria(porId: string, accion: EventoAuditoria['accion'], cuentaId: string, detalle: string) {
  const ref = doc(auditoriaCol);
  const evento: Omit<EventoAuditoria, 'id'> = { accion, porId, cuentaId, detalle, en: new Date().toISOString() };
  escribirConCola('auditoria', ref.id, 'set', evento);
}

/** Cachea tiendas/jornada/visitas en disco cada vez que cambian, sin
 * importar qué acción los cambió — así una reapertura sin señal tiene algo
 * que mostrar. Se salta mientras no hay sesión (vendedor.id vacío, ej. justo
 * después de cerrar sesión) para no escribir una entrada de caché vacía. */
useTerrenoStore.subscribe((estado, anterior) => {
  if (
    estado.vendedor.id &&
    (estado.tiendas !== anterior.tiendas ||
      estado.productos !== anterior.productos ||
      estado.jefesTienda !== anterior.jefesTienda ||
      estado.preguntasMantencion !== anterior.preguntasMantencion ||
      estado.jornada !== anterior.jornada ||
      estado.visitas !== anterior.visitas ||
      estado.vendedor !== anterior.vendedor)
  ) {
    guardarCache(estado.vendedor.id, {
      perfil: { rol: estado.vendedor.rol, tiendaId: estado.vendedor.tiendaId },
      tiendas: estado.tiendas,
      productos: estado.productos,
      jefesTienda: estado.jefesTienda,
      preguntasMantencion: estado.preguntasMantencion,
      jornada: estado.jornada,
      visitas: estado.visitas,
    });
  }
});
