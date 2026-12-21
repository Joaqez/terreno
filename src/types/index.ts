/**
 * Modelo de dominio de Terreno.
 * Refleja las reglas de negocio validadas en el mockup + el feedback de la
 * reunión del 2026-09-07 (ver CLAUDE.md para el detalle de cada regla).
 */

export type TipoNegocio =
  | 'Minimarket'
  | 'Almacén de barrio'
  | 'Botillería'
  | 'Supermercado'
  | 'Farmacia'
  | 'Estación de servicio'
  | 'Otro';

/** Cómo se decidió el tipo de visita, y si fue presencial o gestión rápida. */
export type TipoVisita = 'venta' | 'mantencion';
export type ModoVisita = 'presencial' | 'rapida';

/** Producto del catálogo para armar pedidos (colección `productos`, doc id = SKU). */
export interface Producto {
  id: string;
  nombre: string;
  sku: string;
  marca: string;
  /** Unidades mínimas (exhibición + bodega) por tienda bajo las cuales el reporte de tienda avisa
   * "inventario bajo". Sin valor o null = sin alerta. Se fija en el panel (AdminProductosScreen). */
  stockMinimo?: number | null;
}

/** Línea de un pedido. Copia nombre/sku para que el pedido siga legible si el producto cambia o se borra del catálogo. */
export interface ItemPedido {
  productoId: string;
  nombre: string;
  sku: string;
  cantidad: number;
}

/** Producto presente en la tienda (sin cantidad). Copia nombre/sku por lo mismo que ItemPedido. */
export interface ItemInventario {
  productoId: string;
  nombre: string;
  sku: string;
}

/**
 * Qué productos hay en la tienda al llegar (2026-11-18), justo después de la
 * foto de antes. Solo presencia, sin cantidades. Ojo: va anidado en Firestore,
 * así que ningún campo puede quedar `undefined`.
 */
export interface InventarioTienda {
  exhibidor: ItemInventario[];
  /** Vacío si `bodegaRevisada` es false. */
  bodega: ItemInventario[];
  /** false = "No pude revisar la bodega" (no es lo mismo que bodega vacía). */
  bodegaRevisada: boolean;
}

/** Último inventario registrado en una tienda: precarga la visita siguiente y se ve en el panel. */
export interface UltimoInventario extends InventarioTienda {
  fecha: string; // ISO
  /** De una visita de vendedor... */
  visitaId?: string;
  /** ...o de un reporte de tienda aprobado (E3, 2026-12-07; unidades > 0 = presente). */
  reporteId?: string;
  /** Quién lo registró (vendedor o persona de tienda). */
  vendedorId: string;
}

/**
 * Jefe/encargado de una tienda (colección `jefesTienda`). Vive aparte de la
 * visita porque cambian seguido y se reutilizan entre visitas: la visita solo
 * guarda con cuál se habló. Los vendedores los crean, editan y dan de baja
 * desde la visita; dar de baja no borra el documento (queda en el historial).
 */
export interface JefeTienda {
  id: string;
  tiendaId: string;
  nombre: string;
  telefono?: string;
  email?: string;
  /** false = "Ya no trabaja aquí": se oculta de la visita pero sigue en el historial del panel. */
  activo: boolean;
  /** 'importado' = cargado desde el contacto que traía el Excel de tiendas (2026-11-16). */
  origen: 'importado' | 'vendedor';
  creadoPorId?: string;
  creadoEn: string; // ISO
  actualizadoPorId?: string;
  actualizadoEn?: string; // ISO
  bajaPorId?: string;
  bajaEn?: string; // ISO
}

/** Pregunta del checklist de mantención del exhibidor (colección
 * `preguntasMantencion`). La editan los supervisores desde el panel. */
export interface PreguntaMantencion {
  id: string;
  texto: string;
  /** Orden en que se muestra (ascendente). */
  orden: number;
  /** false = no se pregunta en visitas nuevas (se conserva para no perder el historial). */
  activa: boolean;
  /** Dónde se pregunta (E2, 2026-12-07). Sin valor = visitas sí (como antes), tiendas no. */
  paraVendedores?: boolean;
  /** true = también en el reporte de las personas de tienda (paso "Exhibidor"). */
  paraTiendas?: boolean;
}

/** Un producto en el reporte de tienda: unidades contadas. null = no informado (distinto de 0). */
export interface LineaStock {
  productoId: string;
  nombre: string;
  sku: string;
  exhibicion: number | null;
  /** null también si la bodega no se pudo revisar (`bodegaRevisada: false`). */
  bodega: number | null;
}

export interface FotoReporte {
  url: string;
  /** SHA-256 del archivo original: detecta la misma foto usada dos veces. */
  huella: string;
  tomadaEn: string; // ISO
  /** true = la misma foto ya estaba en otro reporte de la tienda (se avisa, no se bloquea). */
  repetida?: boolean;
}

export type EstadoReporte = 'enviado' | 'aprobado' | 'rechazado' | 'requiere_correccion';

/**
 * Reporte de tienda (colección `reportesTienda`, E2 2026-12-07): lo hace una
 * persona de tienda (perfil externo). Unidades por producto en exhibición y
 * bodega, estado del exhibidor, fotos y observaciones. Es inventario
 * DECLARADO: nunca toca el stock de Bsale ni genera pedidos. El id lo genera
 * el celular al empezar, así un reintento sin señal no lo duplica. Lo revisan
 * y aprueban los internos en E3.
 */
export interface ReporteTienda {
  id: string;
  tiendaId: string;
  autorId: string;
  autorNombre: string;
  creadoEn: string; // ISO, al empezar
  enviadoEn: string; // ISO
  /** Semana ISO en hora de Chile, ej. "2026-W50" (lunes a domingo; para los objetivos de E4). */
  semana: string;
  stock: LineaStock[];
  bodegaRevisada: boolean;
  /** Estado del exhibidor: preguntas del checklist marcadas "reporte de tiendas". */
  exhibicion: ItemChecklist[];
  fotos: FotoReporte[];
  observaciones: string;
  estado: EstadoReporte;
  /** Sube con cada corrección (E3): una corrección no crea otro reporte. */
  version: number;
  /** Última revisión de un supervisor (E3). */
  revision?: RevisionReporte;
  /** Todas las revisiones, de la primera a la última (E3). */
  historial?: RevisionReporte[];
}

export type EstadoIncidencia = 'abierta' | 'en_gestion' | 'resuelta';

export const CATEGORIAS_INCIDENCIA = [
  'Quiebre de stock',
  'Problema del exhibidor',
  'Falla de iluminación',
  'Producto defectuoso',
  'Falta material informativo',
  'Problema de reposición',
  'Otro',
] as const;

/**
 * Incidencia (colección `incidencias`, E5 2026-12-07): un problema que
 * reporta una persona de tienda en cualquier momento, aparte de los reportes
 * y sin límite. La atienden los supervisores y el vendedor asignado a la
 * tienda. Estados: abierta → en gestión → resuelta (la tienda puede
 * reabrirla). La conversación va en la subcolección `comentarios`.
 */
export interface Incidencia {
  id: string;
  /** Número para nombrarla por teléfono o WhatsApp, ej. "251207-K3F9". */
  codigo: string;
  tiendaId: string;
  autorId: string;
  autorNombre: string;
  categoria: string;
  descripcion: string;
  prioridad: 'normal' | 'urgente';
  fotos: { url: string; tomadaEn: string }[];
  estado: EstadoIncidencia;
  creadaEn: string; // ISO
  actualizadaEn: string; // ISO
  resueltaEn?: string; // ISO
  /** Último mensaje, para mostrar "te respondieron" sin leer la conversación. */
  ultimoComentario?: { texto: string; autorNombre: string; deBrandOn: boolean; en: string };
}

export interface ComentarioIncidencia {
  id: string;
  autorId: string;
  autorNombre: string;
  /** true = lo escribió alguien de Brand On (supervisor o vendedor). */
  deBrandOn: boolean;
  texto: string;
  en: string; // ISO
  /** Si el comentario acompañó un cambio de estado. */
  cambioEstado?: EstadoIncidencia;
}

// ---- Biblioteca y capacitaciones (E6, 2026-12-07) ----

export type TipoContenido = 'capacitacion' | 'manual' | 'ficha' | 'otro';
/** borrador → en_revision → publicada (la publica OTRO supervisor) → despublicada. */
export type EstadoContenido = 'borrador' | 'en_revision' | 'publicada' | 'despublicada';

export interface PreguntaCuestionario {
  texto: string;
  /** unica = una correcta; multiple = varias; vf = verdadero/falso (opciones fijas). */
  tipo: 'unica' | 'multiple' | 'vf';
  opciones: string[];
  /** Índices de las opciones correctas. */
  correctas: number[];
  /** Se muestra después de responder. */
  explicacion: string;
}

export interface Cuestionario {
  preguntas: PreguntaCuestionario[];
  /** Porcentaje mínimo para aprobar (0–100). */
  minimoAprobacion: number;
  /** 0 = sin límite. */
  maxIntentos: number;
}

/**
 * Contenido de la biblioteca (colección `capacitaciones`, E6): manual, ficha
 * técnica o capacitación con cuestionario opcional. Lo crea un supervisor y lo
 * publica OTRO (decisión 2026-12-07: el contenido sobre productos regulados se
 * revisa antes de que lo vean las tiendas). `visiblePara` = cadenas que lo ven
 * ('todas' o 'copec'/'shell'/'aramco'); solo tiene valores si está publicada.
 */
export interface Contenido {
  id: string;
  tipo: TipoContenido;
  titulo: string;
  descripcion: string;
  /** Texto del contenido (instrucciones, protocolo, etc.). */
  cuerpo: string;
  /** Link a YouTube, Drive u otro (no se suben videos a la app). */
  videoUrl: string;
  archivos: { url: string; nombre: string; tipo: 'pdf' | 'imagen' }[];
  /** A qué cadenas va: ['todas'] o algunas de 'copec' | 'shell' | 'aramco'. */
  cadenas: string[];
  /** Igual a `cadenas` si está publicada; vacío si no (las reglas lo exigen). */
  visiblePara: string[];
  obligatoria: boolean;
  cuestionario: Cuestionario | null;
  estado: EstadoContenido;
  creadoPorId: string;
  creadoPorNombre: string;
  creadoEn: string;
  /** Último que cambió el contenido: no puede ser quien lo publica. */
  editadoPorId: string;
  editadoPorNombre: string;
  actualizadoEn: string;
  aprobadoPorId?: string;
  aprobadoPorNombre?: string;
  aprobadoEn?: string;
  /** Si el revisor lo devolvió a borrador, por qué. */
  comentarioRevision?: string;
}

/** Un intento de cuestionario (colección `intentosCuestionario`, E6). No se edita. */
export interface IntentoCuestionario {
  id: string;
  capacitacionId: string;
  usuarioId: string;
  usuarioNombre: string;
  tiendaId: string;
  /** Opciones marcadas por pregunta (objeto y no lista: Firestore no acepta listas dentro de listas). */
  respuestas: { marcadas: number[] }[];
  correctas: number;
  total: number;
  porcentaje: number;
  aprobado: boolean;
  en: string; // ISO
}

/** Lo que decide un supervisor sobre un reporte (E3, 2026-12-07). Solo aprueban supervisores. */
export interface RevisionReporte {
  estado: Exclude<EstadoReporte, 'enviado'>;
  /** Obligatorio al rechazar o pedir corrección. */
  motivo: string;
  porId: string;
  porNombre: string;
  en: string; // ISO
  /** Versión del reporte que se revisó. */
  version: number;
}

export type RespuestaChecklist = 'si' | 'no' | 'na';

/** Respuesta guardada en la visita. Copia el texto de la pregunta para que
 * siga legible si la pregunta se edita o se desactiva después. */
export interface ItemChecklist {
  preguntaId: string;
  pregunta: string;
  respuesta: RespuestaChecklist;
  /** Cuál es el problema. Obligatorio si la respuesta es "No"; solo existe en ese caso. */
  comentario?: string;
}

/** Dónde estaba el vendedor al empezar la visita (respaldo + sirve para
 * corregir coordenadas de tiendas mal ubicadas). */
export interface UbicacionVisita {
  lat: number;
  lng: number;
  precisionM: number | null;
  /** Distancia a la tienda en metros; null si la tienda no tiene coordenadas. */
  distanciaTiendaM: number | null;
}

/** Visita iniciada con "Iniciar igual" sin estar dentro del rango de la tienda
 * (regla del equipo 2026-11-19, ver "Bloqueo de visitas fuera de rango" en CLAUDE.md). */
export interface FueraDeRango {
  /** lejos = a más de 200 m (descontando el error del GPS); imprecisa = el GPS
   * reportó un error mayor a 100 m; sin_ubicacion = sin permiso, sin GPS o no respondió. */
  motivo: 'lejos' | 'imprecisa' | 'sin_ubicacion';
  distanciaM: number | null;
  precisionM: number | null;
  justificacion: string;
}

export interface Tienda {
  id: string;
  nombre: string;
  direccion: string;
  comuna: string;
  tipoNegocio: TipoNegocio;
  telefono?: string;
  contacto?: string;
  notas?: string;
  /** true = viene de la ruta mínima asignada por la empresa (Santiago, visita presencial);
   * false = de región (seguimiento remoto) o agregada por el vendedor — ver `agregadaPorVendedor`. */
  esMinima: boolean;
  /** true = el vendedor la creó sobre la marcha ("Nueva visita"), no viene de la base oficial
   * de la empresa. Distingue esas de las tiendas oficiales de región (ambas tienen esMinima:
   * false, pero son cosas distintas — ver "Tiendas de región" en CLAUDE.md). */
  agregadaPorVendedor?: boolean;
  /** distancia en km desde la posición actual del vendedor; null si aún no se calcula (tienda recién creada) */
  distanciaKm: number | null;
  /** uid del vendedor responsable de esta tienda (panel de administración). Sin asignar todavía
   * no se usa para filtrar "Ruta del día" — ver CLAUDE.md antes de cambiar eso. */
  vendedorAsignadoId?: string;
  /** coordenadas para "cómo llegar" (Waze / Google Maps) */
  lat?: number;
  lng?: number;
  /** true = las coordenadas son aproximadas (centro de comuna, dirección por km): no se
   * bloquean visitas por distancia hasta que un supervisor fije la ubicación desde una visita. */
  ubicacionPorConfirmar?: boolean;
  /** Se actualiza al finalizar cada visita presencial (ver InventarioScreen). */
  ultimoInventario?: UltimoInventario;
}

export interface Visita {
  id: string;
  tiendaId: string;
  vendedorId: string;
  /** id de la JornadaVendedor a la que pertenece — permite recuperar las visitas del día desde Firestore */
  jornadaId: string;
  modo: ModoVisita;

  // Presente solo si modo === 'presencial'
  /** 'venta' = "Con pedido", 'mantencion' = "Sin pedido" (desde 2026-11-18 la
   * app ya no habla de venta/mantención; el valor interno se mantiene). */
  tipo?: TipoVisita;
  /** Productos solicitados — solo si tipo === 'venta'. */
  pedido?: ItemPedido[];
  /** Checklist de mantención del exhibidor (todas las visitas presenciales desde 2026-11-18). */
  checklist?: ItemChecklist[];
  /** Productos en exhibidor y bodega al llegar (visitas presenciales desde 2026-11-18). */
  inventario?: InventarioTienda;
  ubicacionVendedor?: UbicacionVisita;
  /** Solo si se inició con "Iniciar igual" fuera del rango de la tienda. */
  fueraDeRango?: FueraDeRango;
  fotoAntesUrl?: string;
  fotoDespuesUrl?: string;
  /** El vendedor (con `Vendedor.puedeOmitirFotos`) tocó "No aplica" en esa foto
   * (ej. tienda nueva que aún no tiene nuestro exhibidor). */
  fotoAntesNoAplica?: boolean;
  fotoDespuesNoAplica?: boolean;
  observaciones?: string;
  /** Con qué jefe de tienda se habló. Sin valor = el vendedor tocó "Omitir"
   * (o es una visita anterior a 2026-11-16). El nombre se copia para que siga
   * legible si después se edita el jefe. */
  jefeTiendaId?: string;
  jefeTiendaNombre?: string;

  // Presente solo si modo === 'rapida'
  motivoGestionRapida?: string;

  horaInicio: string; // ISO
  horaFin: string; // ISO
}

export interface JornadaVendedor {
  id: string;
  vendedorId: string;
  fecha: string; // YYYY-MM-DD
  horaInicio?: string; // ISO
  horaFin?: string; // ISO
  tiendaIds: string[]; // ruta del día (mínimas + agregadas)
  visitaIds: string[];
}

/** 'externo' = persona que trabaja en una tienda (jefe o vendedor de punto de
 * venta, E1 2026-12-07): solo ve su tienda (`tiendaId`). Ver docs/plan-perfil-externo.md. */
export type RolVendedor = 'vendedor' | 'supervisor' | 'externo';

export interface Vendedor {
  id: string;
  nombre: string;
  email: string;
  rol: RolVendedor;
  /** Meta de tiendas a visitar hoy, fijada por un supervisor desde el panel
   * de administración. 0 = sin fijar todavía → se usa el total de tiendas
   * asignadas como meta (ver HomeScreen/ResumenDiaScreen). */
  minimoDiario: number;
  /** false = cuenta desactivada: no ve nada (lo exigen las reglas). Sin valor = activa. */
  activo?: boolean;
  /** Si es true, en las fotos de la visita ve el botón "No aplica" (ej. José
   * Luis, que abre canales nuevos: tiendas sin nuestro exhibidor). Lo fija un
   * supervisor desde el panel; sin valor = las fotos son obligatorias. */
  puedeOmitirFotos?: boolean;
  /** Solo externos: la única tienda que ve (una tienda por persona). */
  tiendaId?: string;
  /** Teléfono de contacto: el externo lo ve para llamar o escribir a su
   * ejecutivo (el vendedor asignado a su tienda). Lo fija un supervisor. */
  telefono?: string;
  /** Solo externos: el jefe de `jefesTienda` que es esta persona, si ya estaba
   * registrado por los vendedores. '' o sin valor = sin enlazar. */
  jefeTiendaId?: string;
  /** Quién la habilitó y cuándo (desde 2026-12-07, al aprobar una solicitud). */
  creadoPorId?: string;
  creadoEn?: string; // ISO
}

/**
 * Solicitud de acceso (colección `solicitudesAcceso`, doc id = uid), desde
 * 2026-12-07. Cualquiera puede crearse una cuenta desde "Crear cuenta" en el
 * inicio de sesión, pero no ve nada hasta que un supervisor aprueba su
 * solicitud (eso crea su perfil en `vendedores`). La persona solo puede crear
 * la suya; aprobar o rechazar lo hace un supervisor (ver firestore.rules).
 */
/**
 * Registro de acciones de supervisores sobre cuentas (colección `auditoria`,
 * E1 2026-12-07). Solo se crea: las reglas no dejan editarlo ni borrarlo.
 */
export interface EventoAuditoria {
  id: string;
  accion:
    | 'aprobar_solicitud'
    | 'rechazar_solicitud'
    | 'cambiar_rol'
    | 'cambiar_tienda'
    | 'desactivar'
    | 'reactivar'
    | 'aprobar_reporte'
    | 'rechazar_reporte'
    | 'pedir_correccion';
  porId: string;
  /** uid de la cuenta afectada. */
  cuentaId: string;
  detalle: string;
  en: string; // ISO
}

export interface SolicitudAcceso {
  id: string;
  nombre: string;
  email: string;
  /** 'brandon' = vendedor de la empresa; 'tienda' = trabaja en una tienda (perfil externo, E1). */
  tipo: 'brandon' | 'tienda';
  /** Dónde dice trabajar, en texto libre (solo si tipo === 'tienda'). */
  tiendaTexto: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  creadaEn: string; // ISO
  resueltaPorId?: string;
  resueltaEn?: string; // ISO
}
