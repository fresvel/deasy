/* LAS ILUSTRACIONES DE LAS TARJETAS DE MENÚ — un solo registro para toda la aplicación.
 *
 * Cada menú de tarjetas (`AppNavCard` con `simple`) pide aquí su imagen por CLAVE: la del grupo,
 * la de la categoría o la de la sección. Las tarjetas que abren una tabla la piden por el nombre
 * de la tabla. Lo que no esté declarado cae en `IlusDataSheet`, para que una tarjeta nueva no
 * salga nunca sin imagen.
 *
 * Los componentes `Ilus*.vue` son la geometría de Icons8 Flat Color Icons (MIT, ver
 * frontend/NOTICE) con los rellenos sustituidos por clases `deasy-ilus-*`, que leen de un token.
 */
import IlusApproval from "./IlusApproval.vue";
import IlusCheckmark from "./IlusCheckmark.vue";
import IlusDownload from "./IlusDownload.vue";
import IlusFluentWastebasket from "./IlusFluentWastebasket.vue";
import IlusOk from "./IlusOk.vue";
import IlusSettings from "./IlusSettings.vue";
import IlusAddressBook from "./IlusAddressBook.vue";
import IlusApprove from "./IlusApprove.vue";
import IlusAutomatic from "./IlusAutomatic.vue";
import IlusBiotech from "./IlusBiotech.vue";
import IlusBriefcase from "./IlusBriefcase.vue";
import IlusBusinessContact from "./IlusBusinessContact.vue";
import IlusBusinessman from "./IlusBusinessman.vue";
import IlusCalendar from "./IlusCalendar.vue";
import IlusCancel from "./IlusCancel.vue";
import IlusUndo from "./IlusUndo.vue";
import IlusClock from "./IlusClock.vue";
import IlusCollaboration from "./IlusCollaboration.vue";
import IlusConferenceCall from "./IlusConferenceCall.vue";
import IlusContacts from "./IlusContacts.vue";
import IlusDataConfiguration from "./IlusDataConfiguration.vue";
import IlusDataEncryption from "./IlusDataEncryption.vue";
import IlusDataSheet from "./IlusDataSheet.vue";
import IlusDepartment from "./IlusDepartment.vue";
import IlusDiploma1 from "./IlusDiploma1.vue";
import IlusDiploma2 from "./IlusDiploma2.vue";
import IlusDocument from "./IlusDocument.vue";
import IlusFeedback from "./IlusFeedback.vue";
import IlusFile from "./IlusFile.vue";
import IlusFilingCabinet from "./IlusFilingCabinet.vue";
import IlusFlowChart from "./IlusFlowChart.vue";
import IlusFluentBookmarkTabs from "./IlusFluentBookmarkTabs.vue";
import IlusFluentInboxTray from "./IlusFluentInboxTray.vue";
import IlusFluentPencil from "./IlusFluentPencil.vue";
import IlusFluentWarning from "./IlusFluentWarning.vue";
import IlusHighPriority from "./IlusHighPriority.vue";
import IlusFolder from "./IlusFolder.vue";
import IlusGlobe from "./IlusGlobe.vue";
import IlusGraduationCap from "./IlusGraduationCap.vue";
import IlusInspection from "./IlusInspection.vue";
import IlusInvite from "./IlusInvite.vue";
import IlusKey from "./IlusKey.vue";
import IlusLibrary from "./IlusLibrary.vue";
import IlusList from "./IlusList.vue";
import IlusLock from "./IlusLock.vue";
import IlusMaterialPdf from "./IlusMaterialPdf.vue";
import IlusMaterialPowerpoint from "./IlusMaterialPowerpoint.vue";
import IlusMaterialTable from "./IlusMaterialTable.vue";
import IlusMaterialWord from "./IlusMaterialWord.vue";
import IlusMindMap from "./IlusMindMap.vue";
import IlusOrgUnit from "./IlusOrgUnit.vue";
import IlusOrganization from "./IlusOrganization.vue";
import IlusParallelTasks from "./IlusParallelTasks.vue";
import IlusPlanner from "./IlusPlanner.vue";
import IlusPlus from "./IlusPlus.vue";
import IlusPrivacy from "./IlusPrivacy.vue";
import IlusProcess from "./IlusProcess.vue";
import IlusReading from "./IlusReading.vue";
import IlusRules from "./IlusRules.vue";
import IlusSearch from "./IlusSearch.vue";
import IlusSerialTasks from "./IlusSerialTasks.vue";
import IlusSignature from "./IlusSignature.vue";
import IlusSms from "./IlusSms.vue";
import IlusStart from "./IlusStart.vue";
import IlusSurvey from "./IlusSurvey.vue";
import IlusSynchronize from "./IlusSynchronize.vue";
import IlusTemplate from "./IlusTemplate.vue";
import IlusTimeline from "./IlusTimeline.vue";
import IlusTodoList from "./IlusTodoList.vue";
import IlusTreeStructure from "./IlusTreeStructure.vue";
import IlusUpload from "./IlusUpload.vue";
import IlusViewDetails from "./IlusViewDetails.vue";
import IlusWorkflow from "./IlusWorkflow.vue";

const POR_CLAVE = {
  /* La portada de /admin, en su cabecera: el panel que configura todo lo demás. */
  "panel-de-administracion": IlusSettings,
  "grupo:institucion": IlusLibrary,
  "grupo:procesos": IlusWorkflow,
  "grupo:tareas": IlusTodoList,
  "grupo:documentos": IlusDocument,
  "grupo:usuarios": IlusConferenceCall,
  "grupo:contratos": IlusDiploma2,
  "grupo:seguridad": IlusLock,
  "grupo:otros": IlusFolder,
  "unidades-y-cargos": IlusDepartment,
  "geografia": IlusGlobe,
  "periodos": IlusCalendar,
  "organigrama": IlusFlowChart,
  "canales": IlusSms,
  "legales": IlusRules,
  "procesos": IlusProcess,
  "entregables": IlusTemplate,
  "plantillas": IlusTemplate,
  "mapa-de-procesos": IlusMindMap,
  "tareas": IlusInspection,
  "documentos": IlusFile,
  "recorrido": IlusTimeline,
  "firmas": IlusSignature,
  "personas": IlusBusinessman,
  "datos-personales": IlusContacts,
  "vacantes-y-contratos": IlusBriefcase,
  "roles-y-permisos": IlusKey,
  "nueva-plantilla": IlusPlus,
  "mis-procesos": IlusWorkflow,
  "centro-de-firmas": IlusSignature,
  "centro-documental": IlusFilingCabinet,
  /* «Mis plantillas» (/home/plantillas): las que la persona creó al encargar. La misma imagen que
     «plantillas» en /admin, porque es la misma cosa vista por su dueño. */
  "mis-plantillas": IlusTemplate,
  "mi-dossier": IlusBusinessContact,
  "mis-unidades": IlusOrganization,
  "formacion": IlusGraduationCap,
  "experiencia": IlusBriefcase,
  "referencias": IlusAddressBook,
  "capacitacion": IlusReading,
  "certificacion": IlusDiploma1,
  "investigacion": IlusBiotech,
  "certificados-firma": IlusDataEncryption,
  "solicitar-firmas": IlusInvite,
  "validar-documento": IlusApproval,
  "al-dia": IlusApproval,
  /* El multifirmador es desde 2026-12-01 la única forma de firmar un documento suelto (la tarjeta
     «Firmar documento» se retiró): lleva la firma, no la carpeta, en la tarjeta y en sus modales. */
  "multifirmador": IlusSignature,
  "turnos-recibidos": IlusClock,
  /* Las cabeceras de los modales y las zonas de soltar archivo. */
  "sesion-por-expirar": IlusHighPriority,
  // La cabecera de todo modal que advierte antes de hacer algo: confirmar una activación, una
  // publicación, un retiro o un borrado, y las observaciones de un nodo. Amarillo, no el rojo de la
  // sesión: aquí se avisa, no se corta.
  advertencia: IlusFluentWarning,
  /* Las acciones de la fila de un certificado (`AppBotonImagen`) y su marca de predeterminado: el
     círculo con check es el que ya lo es; el check suelto, la acción de hacerlo. */
  "descargar": IlusDownload,
  /* Eliminar es la papelera de rejilla de Fluent (dueño, 2026-12-02): el bote azul de Icons8
     («esa imagen no me gusta, está muy fea») sobre el rosa pálido no se leía. La papelera es gris,
     así que el rojo del peligro lo pone el MARCO del botón, no un fondo: sobre rosa se perdía. */
  "eliminar": IlusFluentWastebasket,
  /* Las acciones de la fila de una plantilla propia (2026-12-04). Renombrar es el lápiz de Fluent:
     Icons8 sólo trae `edit_image`, que es editar una foto. Retirar lleva la papelera del botón de
     peligro, que es la única imagen para la que ese botón está afinado (20×16 px sobre `error-200`:
     el círculo de prohibido salía ovalado y rojo sobre rosa). La que ya está retirada se marca con
     el círculo de prohibido: sigue existiendo, pero no se ofrece. */
  "renombrar": IlusFluentPencil,
  "retirar": IlusFluentWastebasket,
  "retirada": IlusCancel,
  /* Restaurar una plantilla propia retirada (D-45, F25.P9.T38): deshacer el retiro. */
  "restaurar": IlusUndo,
  "predeterminado": IlusOk,
  /* La marca de «una de varias» (F36.P2.T1; dueño, 2026-12-08, elegida entre siete candidatas): dos
     hojas apiladas, junto al «n de m» de la tarjeta de un entregable de emisión múltiple. Es de
     Fluent porque Icons8 no tiene nada que diga «copias» (`stack_of_photos`, `gallery`, `document`
     y `file` no lo dicen). No es un botón: dice que esta entrega es una de una serie. */
  "una-de-varias": IlusFluentBookmarkTabs,
  "usar-por-defecto": IlusCheckmark,
  "soltar-archivo": IlusUpload,
  /* El modal de validar documento (2026-12-02): el veredicto de cada firma es el sello verde de
     «validar documento» si vale y el círculo rojo de prohibido si no; el detalle de una firma se
     abre con la hoja de datos, y la cédula se busca con la lupa. */
  "firma-valida": IlusApproval,
  "firma-invalida": IlusCancel,
  "ver-detalle": IlusViewDetails,
  "buscar": IlusSearch,
  /* Solicitar firmas (2026-12-02): «ver dónde firma» lleva a la caja en el documento; es buscarla. */
  "ver-en-documento": IlusSearch,
  /* La zona de soltar dice QUÉ archivo espera. Icons8 no trae iconos de formato, y éstos cuatro
     son la única excepción a su colección: vienen de Material Icon Theme (MIT, ver
     frontend/NOTICE), decisión del dueño del 2026-12-01. El certificado .p12 sigue en Icons8. */
  "archivo-pdf": IlusMaterialPdf,
  "archivo-word": IlusMaterialWord,
  "archivo-excel": IlusMaterialTable,
  "archivo-powerpoint": IlusMaterialPowerpoint,
  "archivo-certificado": IlusDataEncryption,
  /* «MIS PROCESOS» (2026-12-04): las columnas del tablero. (La relación con el entregable iba en
     tres tarjetas con imagen y el dueño las pasó a pestañas, que llevan icono de trazo: quitaban
     demasiado espacio de trabajo.) Cada columna reutiliza la imagen que ya dice eso en otra pantalla: iniciar es la tarea por empezar, entregar es subir, en firma es la
     firma, en espera es el reloj de los turnos y terminado es el sello de «al día». */
  "columna-start": IlusInspection,
  "columna-upload": IlusUpload,
  "columna-sign": IlusSignature,
  "columna-idle": IlusClock,
  "columna-done": IlusApproval,
  /* LOS BOTONES DE LA TARJETA DEL ENTREGABLE (2026-12-04). Iniciar es el «play» de la colección;
     aprobar, el visto verde de «predeterminado» (lo que ya está bien); el chat, la gente hablando
     del botón flotante. Firmar, descargar, plantilla, ver detalle y el PDF reutilizan sus claves. */
  "iniciar": IlusStart,
  "aprobar": IlusOk,
  "chat": IlusCollaboration,
  /* «BANDEJAS» (/home/bandejas, D-55). La página y su aviso en la portada llevan la bandeja de
     Fluent, la misma del estado vacío: es literalmente eso. «Encargo» es el sobre que sale
     (`feedback`): la colección no trae nada que diga «encargar a alguien», y es lo más cercano a
     «le mando algo a otra persona» sin repetir `invite`, que ya es «solicitar firmas». La tarjeta
     de un proceso permanente reutiliza «procesos». */
  "bandejas": IlusFluentInboxTray,
  "encargo": IlusFeedback,
  /* EL PIE DE ACCIONES DEL DETALLE DE UN ENTREGABLE (F36.P5.T3). Las utilidades reutilizan las
     claves de la tarjeta (chat, archivo-pdf, descargar, plantillas, encargo) y cambiar el archivo es
     la flecha de subir de «soltar-archivo». Devolver es la flecha de deshacer (`undo`, la misma de
     «restaurar»): el entregable vuelve a quien lo entregó. Rechazar es el círculo de prohibido de
     «retirada» y de la firma que no vale. Reiniciar es el par de flechas en círculo naranja
     (`synchronize`): empezar el recorrido otra vez; `refresh` es azul y se confundía con las
     utilidades. */
  "devolver": IlusUndo,
  "rechazar": IlusCancel,
  "reiniciar": IlusSynchronize,
};

/* En orden: gana la primera regla que case con el nombre de la tabla. */
const POR_TABLA = [
  [/^accesos_sensibles$/, IlusPrivacy],
  [/signature/, IlusSignature],
  [/^turnos$/, IlusClock],
  [/^recorridos$/, IlusTimeline],
  [/^pasos_/, IlusSerialTasks],
  [/^participantes_/, IlusCollaboration],
  [/upload/, IlusUpload],
  [/^document_|^acto_documentos$/, IlusDocument],
  [/tenure/, IlusApprove],
  [/^task_items$/, IlusInspection],
  [/^tasks$/, IlusTodoList],
  [/^process_runs$/, IlusParallelTasks],
  [/^generadores_/, IlusAutomatic],
  [/^ediciones_de_formato$/, IlusTemplate],
  [/^vinculos$/, IlusTreeStructure],
  [/period_types$/, IlusPlanner],
  [/^process_definition/, IlusDataConfiguration],
  [/^process/, IlusProcess],
  [/^lineas$/, IlusList],
  [/^term/, IlusCalendar],
  [/^cargo_role_map$|^role|^permission/, IlusKey],
  [/^cargos$/, IlusBriefcase],
  [/position/, IlusBusinessContact],
  [/^unit_relations$|^relation_unit_types$/, IlusOrgUnit],
  [/^unit/, IlusDepartment],
  [/^instituciones$/, IlusLibrary],
  [/^actos$|^tipos_de_acto$/, IlusDiploma1],
  [/^correcciones_/, IlusSurvey],
  [/^paises$|^provincias$|^cantones$|^parroquias$|^clases_parroquia$|^nomenclatura_territorial$/, IlusGlobe],
  [/^persons$/, IlusBusinessman],
  [/^direcciones$/, IlusAddressBook],
  [/^telefono|^canales_/, IlusSms],
  [/^emails$/, IlusInvite],
  [/^documentos_identidad$/, IlusBusinessContact],
  [/^categorias_visa$|^generos$|^estados_civiles$|^autoidentificaciones_|^tipos_discapacidad$|^parentescos$|^persona_/, IlusContacts],
  [/^vacanc/, IlusBriefcase],
  [/^contracts$/, IlusDiploma2],
];

export const ILUSTRACION_POR_DEFECTO = IlusDataSheet;

export const tieneIlustracion = (clave = "") => Object.hasOwn(POR_CLAVE, String(clave));

export const ilustracionDe = (clave = "") => POR_CLAVE[String(clave)] || ILUSTRACION_POR_DEFECTO;

export const ilustracionDeTabla = (tabla = "") => {
  const nombre = String(tabla).toLowerCase();
  const regla = POR_TABLA.find(([patron]) => patron.test(nombre));
  return regla ? regla[1] : ILUSTRACION_POR_DEFECTO;
};
