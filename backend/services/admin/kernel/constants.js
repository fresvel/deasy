// Constantes de almacenamiento y formato de las plantillas documentales.
//
// POR QUÉ EXISTE. El cut #3 (Extract Class de `TemplateArtifactService`) se llevó métodos que
// usaban estas constantes, y en vez de compartirlas las COPIÓ al módulo nuevo. Quedaron
// espejadas en dos ficheros: si mañana cambia el bucket y solo se toca una
// copia, el servicio y el motor apuntan a sitios distintos y el fallo aparece lejos de la causa.
// Un valor con dos dueños no es una constante, es un bug esperando.

/** Bucket del almacén donde viven las plantillas. */
export const ALMACEN_TEMPLATES_BUCKET = process.env.ALMACEN_TEMPLATES_BUCKET || "deasy-templates";

// Aqui vivian ademas `CONTRACT_FORMAT` ("jinja2") y `EDITABLE_CONTENT_SUBPATH`. Se fueron con la
// semilla LaTeX y el editor de codigo (F25.P7.T16): una plantilla solo tiene archivos subidos.
