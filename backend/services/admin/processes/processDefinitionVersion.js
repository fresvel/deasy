// ProcessDefinitionVersionService — lineas, versionado, clonado y contexto de borrador de las
// process definitions. Extraido de SqlAdminService.js (God #1) por Extract Class (cut #4). El cluster
// solo depende de this.pool + getByKeys, inyectado;
// los helpers puros (nombres de version, semver, ids) se importan de los modulos hermanos. SqlAdminService
// mantiene delegadores; el controller y los grafts de create()/update() (que llaman resolve/ensure/clone/
// refresh...) no se tocan.
import { bumpSemanticVersion } from "../kernel/versioning.js";
import { normalizeNumericId } from "../kernel/primitives.js";

export default class ProcessDefinitionVersionService {
  constructor(pool, { getByKeys } = {}) {
    this.pool = pool;
    this._getByKeys = getByKeys;
  }

  ensurePool() {
    if (!this.pool) {
      throw new Error("La conexión con PostgreSQL no está disponible.");
    }
  }


  // LA IDENTIDAD DE UNA CONFIGURACION ES (LINEA, version). Era `(process_id, variation_key,
  // definition_version)` —tres columnas, una de ellas una COPIA de `series.code`— y el proceso
  // sobra porque la linea ya es de un proceso.
  async ensureProcessDefinitionVersionAvailable(candidate, { excludeId = null } = {}) {
    this.ensurePool();
    const lineaId = normalizeNumericId(candidate?.linea_id);
    const definitionVersion = String(candidate?.definition_version || "").trim();

    if (!lineaId || !definitionVersion) {
      return;
    }

    const params = [lineaId, definitionVersion];
    let query = `
      SELECT id
      FROM process_definition_versions
      WHERE linea_id = ?
        AND definition_version = ?`;

    if (excludeId !== null && excludeId !== undefined && excludeId !== "") {
      query += "\n        AND id <> ?";
      params.push(Number(excludeId));
    }

    query += "\n      LIMIT 1";

    const [rows] = await this.pool.query(query, params);
    if (rows?.length) {
      throw new Error("Ya existe una configuración con esa versión para la línea seleccionada.");
    }
  }


  // LA LINEA de una configuracion. Sustituye a `resolveProcessDefinitionSeries` (frente 25, P9).
  //
  // La serie admitia UN EJE O EL OTRO —su `CHECK` lo imponia y `validation.js` lo repetia—, y como
  // los cargos del catalogo son GENERICOS (`Coordinador`, no «Coordinador de Carrera»), el eje que
  // no cabia habia que ponerlo en `process_target_rules`. Se podia elegir cual iba donde, las dos
  // formas pasaban y significaban cosas distintas: la variacion estaba PARTIDA EN DOS TABLAS. La
  // linea lleva los dos.
  async resolveLinea(candidate, { connection = this.pool } = {}) {
    this.ensurePool();
    const lineaId = normalizeNumericId(candidate?.linea_id);
    if (!lineaId) {
      throw new Error("Selecciona una línea válida para la configuración.");
    }
    const [rows] = await connection.query(
      `SELECT
         l.id,
         l.process_id,
         l.nombre,
         l.cargo_id,
         l.unit_scope_type,
         l.unit_type_id,
         l.unit_id,
         l.unit_naturaleza,
         l.effective_to,
         ut.name AS unit_type_name,
         u.name AS unit_name,
         c.name AS cargo_name
       FROM lineas l
       LEFT JOIN unit_types ut ON ut.id = l.unit_type_id
       LEFT JOIN units u ON u.id = l.unit_id
       LEFT JOIN cargos c ON c.id = l.cargo_id
       WHERE l.id = ?
       LIMIT 1`,
      [lineaId]
    );
    const linea = rows?.[0] || null;
    if (!linea) {
      throw new Error("La línea seleccionada no existe.");
    }
    // Una linea RETIRADA ya no admite configuraciones nuevas: si la obligacion paso a otras manos,
    // lo que sigue viva es su sucesora. Es la mitad en JavaScript de lo que el disparador
    // `trg_linea_anterior_retirada` impone por el otro lado.
    if (linea.effective_to) {
      throw new Error("La línea seleccionada está retirada y no admite configuraciones nuevas.");
    }
    const processId = normalizeNumericId(candidate?.process_id);
    if (processId && Number(linea.process_id) !== processId) {
      throw new Error("La línea seleccionada pertenece a otro proceso.");
    }
    return linea;
  }


  // El proceso por defecto (slug 'default') es un comodin especial (emision multiple, recorrido libre): solo puede tener UNA
  // linea — la «sin variacion»: cualquier cargo, todas las unidades. Se permite versionarla (N
  // configuraciones), pero no crear otra linea por cargo o por alcance.
  //
  // ⚠️ ESTE GUARDIA ESTUVO APAGADO, y el apagon no lo delato nada (frente 25, P23 — 2026-10-14).
  // Recibia `processId` del payload del CRUD, y `P22` quito `process_id` del catalogo de la tabla:
  // desde entonces `pickPayload` --que solo copia campos declarados-- le pasaba `undefined` y la
  // primera linea del cuerpo, un `if (!processId) return`, lo devolvia sin comprobar nada. O sea
  // que la regla «el proceso por defecto solo admite la linea sin variacion» dejo de imponerse en
  // silencio, y ningun test lo cubria. Ahora el proceso lo trae LA LINEA, que es quien lo sabe:
  // sin parametro que pueda faltar, no hay nada que apagar.
  async ensureDefaultProcessSingleLinea(linea, { connection = this.pool } = {}) {
    this.ensurePool();
    const processId = normalizeNumericId(linea?.process_id);
    if (!processId) {
      throw new Error("La línea seleccionada no dice de qué proceso es.");
    }
    const [rows] = await connection.query(
      "SELECT slug FROM processes WHERE id = ? LIMIT 1",
      [processId]
    );
    if (String(rows?.[0]?.slug || "") !== "default") {
      return;
    }
    // «Todas» de verdad: una acotada por naturaleza ya es una variacion (frente 28).
    const sinVariacion = !linea?.cargo_id && String(linea?.unit_scope_type || "") === "all_units" && !linea?.unit_naturaleza;
    if (!sinVariacion) {
      throw new Error("El proceso por defecto solo admite la línea \"sin variación\" (cualquier cargo, todas las unidades). Puedes crear nuevas versiones de ella, pero no otra línea por cargo o por alcance.");
    }
  }


  // AQUI VIVIAN LAS DOS RUTINAS DEL NOMBRE ALMACENADO, y se van con la columna (frente 25, P23 —
  // 2026-10-14): `resolveProcessDefinitionVersionName`, que leia `lineas.nombre` para escribirlo en
  // `pdv.name`, y `refreshProcessDefinitionVersionNames`, que recorria las configuraciones de un
  // proceso o de una linea reescribiendo las que se habian quedado atras.
  //
  // La segunda es la prueba de que la copia no se sostenia: existia para arreglar a mano lo que la
  // copia rompia, colgaba del unico gancho que ya no podia cambiar nada (`processes.afterUpdate`,
  // y el nombre es el de la LINEA desde `P9`) y hacia su UPDATE fila a fila fuera de transaccion.
  // Con el nombre derivado en el SELECT no hay nada que resincronizar.

  // Retira las configuraciones activas de UNA LINEA. Se llamaba `...InSeries` y recibia
  // `(processId, variationKey)`: la pareja mas la copia. La linea es una columna.
  async retireActiveDefinitionsInLinea({ lineaId, excludeId = null, connection = this.pool }) {
    this.ensurePool();
    const normalizedLineaId = normalizeNumericId(lineaId);
    if (!normalizedLineaId) {
      return 0;
    }

    const params = [normalizedLineaId];
    let excludeSql = "";
    if (excludeId !== null && excludeId !== undefined && excludeId !== "") {
      excludeSql = " AND id <> ?";
      params.push(Number(excludeId));
    }

    const [activeRows] = await connection.query(
      `SELECT id
       FROM process_definition_versions
       WHERE linea_id = ?
         AND status = 'active'${excludeSql}`,
      params
    );

    if (!activeRows?.length) {
      return 0;
    }

    await connection.query(
      `UPDATE process_definition_versions
       SET status = 'retired',
           effective_to = COALESCE(effective_to, CURDATE())
       WHERE linea_id = ?
         AND status = 'active'${excludeSql}`,
      params
    );

    return activeRows.length;
  }


  // EL ALCANCE DE PUBLICAR UNA EDICION (frente 25, D-28): que lineas tienen vigente una version
  // que usa OTRA edicion del mismo formato. Es lo que el arrastre de abajo va a mover, dicho antes
  // de moverlo, para la advertencia de la pantalla. Solo lee.
  //
  // `exceptoLineaId` es la linea que se esta activando en ese mismo acto: su version vigente la
  // sustituye la que se activa, no el arrastre.
  async alcanceDePublicar({ edicionIds = [], exceptoLineaId = null } = {}, connection = this.pool) {
    this.ensurePool();
    const excepto = normalizeNumericId(exceptoLineaId);
    const alcance = [];
    for (const edicionId of [...new Set(edicionIds.map(normalizeNumericId).filter(Boolean))]) {
      const [rows] = await connection.query(
        `SELECT pdv.id AS definicion_id, pdv.linea_id, pdv.definition_version,
                lin.nombre AS linea_nombre, pr.name AS proceso_nombre,
                COALESCE(d.display_name, d.code) AS formato_nombre,
                usada.storage_version AS de_edicion, nueva.storage_version AS a_edicion
           FROM ediciones nueva
           INNER JOIN catalogo_documental d ON d.id = nueva.catalogo_documental_id
           INNER JOIN ediciones usada
                   ON usada.catalogo_documental_id = nueva.catalogo_documental_id
                  AND usada.id <> nueva.id
           INNER JOIN vinculos v ON v.edicion_id = usada.id
           INNER JOIN process_definition_versions pdv ON pdv.id = v.process_definition_id
           INNER JOIN lineas lin ON lin.id = pdv.linea_id
           INNER JOIN processes pr ON pr.id = lin.process_id
          WHERE nueva.id = ?
            AND pdv.status = 'active'
          ORDER BY pr.name, lin.nombre, pdv.id`,
        [edicionId]
      );
      for (const row of rows || []) {
        if (excepto && Number(row.linea_id) === excepto) continue;
        alcance.push({
          linea_id: Number(row.linea_id),
          linea_nombre: row.linea_nombre,
          proceso_nombre: row.proceso_nombre,
          formato_nombre: row.formato_nombre,
          de_edicion: row.de_edicion,
          a_edicion: row.a_edicion,
          de_version: row.definition_version,
          a_version: bumpSemanticVersion(row.definition_version, "patch")
        });
      }
    }
    return alcance;
  }


  // EL ARRASTRE (frente 25, D-28). Publicar una edicion retira la anterior, y las lineas que la
  // tenian en su version vigente se quedarian apuntando a una retirada. Aqui cada una recibe, en la
  // misma transaccion, su version siguiente: copia de la vigente con ese entregable movido a la
  // edicion publicada, ya activa. La vigente anterior queda retirada y lo que se lanzo con ella
  // sigue con ella.
  //
  // NO RECIBE QUE EDICION SE PUBLICO, y es a proposito: busca toda version vigente que apunte a una
  // edicion retirada cuyo formato tiene una publicada. Asi vale igual para los tres caminos que
  // publican (publicar a secas, activar una version, la actualizacion guiada) y no hay que decirle
  // que linea se esta activando: su vigente anterior ya esta retirada cuando se llama.
  //
  // Si no se llamara, `trg_edicion_en_uso_sigue_publicada` desharia la transaccion al confirmar.
  //
  // EL NUMERO ES UN PARCHE DE LA VIGENTE (1.2.0 -> 1.2.1), no el siguiente de la linea: la linea
  // puede tener un borrador en preparacion con el menor siguiente (1.3.0) y no se le quita.
  async arrastrarLineasALaEdicionPublicada(connection) {
    this.ensurePool();
    // Los borradores no son fotos: el que apuntaba a la edicion retirada pasa a la publicada sin
    // sacar version, para que no nazca caducado.
    await connection.query(
      `UPDATE vinculos v
          SET edicion_id = nueva.id
         FROM ediciones vieja
         INNER JOIN ediciones nueva
                 ON nueva.catalogo_documental_id = vieja.catalogo_documental_id
                AND nueva.lifecycle_state = 'published'
         INNER JOIN process_definition_versions pdv ON pdv.status = 'draft'
        WHERE vieja.id = v.edicion_id
          AND vieja.lifecycle_state = 'retired'
          AND pdv.id = v.process_definition_id`
    );

    const [rows] = await connection.query(
      `SELECT pdv.id AS definicion_id, pdv.linea_id, pdv.definition_version,
              lin.process_id, lin.nombre AS linea_nombre,
              vieja.id AS edicion_vieja_id, nueva.id AS edicion_nueva_id,
              nueva.storage_version AS a_edicion,
              COALESCE(d.display_name, d.code) AS formato_nombre
         FROM process_definition_versions pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
         INNER JOIN vinculos v ON v.process_definition_id = pdv.id
         INNER JOIN ediciones vieja ON vieja.id = v.edicion_id
         INNER JOIN ediciones nueva
                 ON nueva.catalogo_documental_id = vieja.catalogo_documental_id
                AND nueva.lifecycle_state = 'published'
         INNER JOIN catalogo_documental d ON d.id = vieja.catalogo_documental_id
        WHERE pdv.status = 'active'
          AND vieja.lifecycle_state = 'retired'
        ORDER BY pdv.id, v.id`
    );

    const porDefinicion = new Map();
    for (const row of rows || []) {
      const clave = Number(row.definicion_id);
      if (!porDefinicion.has(clave)) porDefinicion.set(clave, { ...row, cambios: [] });
      porDefinicion.get(clave).cambios.push(row);
    }

    const arrastradas = [];
    for (const vigente of porDefinicion.values()) {
      const version = await this._versionDeArrastreLibre(vigente.linea_id, vigente.definition_version, connection);
      const nota = vigente.cambios
        .map((c) => `«${c.formato_nombre}» pasa a la edición v${c.a_edicion}`)
        .join("; ");
      const [insertado] = await connection.query(
        `INSERT INTO process_definition_versions
           (linea_id, definition_version, description, status)
         VALUES (?, ?, ?, 'draft')`,
        [vigente.linea_id, version, nota.slice(0, 255)]
      );
      const nuevaId = Number(insertado.insertId);
      await this.cloneProcessDefinitionChildren({
        sourceDefinitionId: vigente.definicion_id,
        targetDefinitionId: nuevaId,
        targetProcessId: vigente.process_id,
        connection
      });
      for (const cambio of vigente.cambios) {
        await connection.query(
          `UPDATE vinculos SET edicion_id = ?
            WHERE process_definition_id = ? AND edicion_id = ?`,
          [cambio.edicion_nueva_id, nuevaId, cambio.edicion_vieja_id]
        );
      }
      await this.retireActiveDefinitionsInLinea({ lineaId: vigente.linea_id, excludeId: nuevaId, connection });
      await connection.query(
        "UPDATE process_definition_versions SET status = 'active' WHERE id = ?",
        [nuevaId]
      );
      arrastradas.push({
        linea_id: Number(vigente.linea_id),
        linea_nombre: vigente.linea_nombre,
        de_version: vigente.definition_version,
        a_version: version
      });
    }
    return arrastradas;
  }

  async _versionDeArrastreLibre(lineaId, versionVigente, connection) {
    const [rows] = await connection.query(
      `SELECT definition_version FROM process_definition_versions WHERE linea_id = ?`,
      [normalizeNumericId(lineaId)]
    );
    const usadas = new Set((rows || []).map((r) => String(r.definition_version)));
    let candidata = bumpSemanticVersion(versionVigente, "patch");
    while (usadas.has(candidata)) candidata = bumpSemanticVersion(candidata, "patch");
    return candidata;
  }


  async getProcessDefinitionVersion(definitionId, connection = this.pool) {
    this.ensurePool();
    const [rows] = await connection.query(
      // `process_id` SALE DE LA LINEA (frente 25, P22). Se mantiene el NOMBRE del campo porque
      // sus consumidores preguntan «de que proceso es esta configuracion», que sigue siendo la
      // pregunta correcta — lo que cambia es de donde se lee, no lo que significa.
      `SELECT pdv.id, lin.process_id, pdv.linea_id, pdv.status
       FROM process_definition_versions pdv
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       WHERE pdv.id = ?
       LIMIT 1`,
      [definitionId]
    );
    return rows?.[0] ?? null;
  }


  async ensureDraftDefinitionContext(definitionId, { connection = this.pool, entityLabel = "registros asociados" } = {}) {
    const definition = await this.getProcessDefinitionVersion(definitionId, connection);
    if (!definition) {
      throw new Error("La configuración de proceso seleccionada no existe.");
    }
    if (String(definition.status || "") !== "draft") {
      throw new Error(`Solo se pueden modificar ${entityLabel} cuando la configuración está en borrador.`);
    }
    return definition;
  }


  async cloneProcessDefinitionChildren({
    sourceDefinitionId,
    targetDefinitionId,
    targetProcessId,
    templateRemap = null,
    connection = this.pool
  }) {
    const normalizedSourceId = Number(sourceDefinitionId);
    const normalizedTargetId = Number(targetDefinitionId);
    const normalizedTargetProcessId = Number(targetProcessId);

    if (!normalizedSourceId || !normalizedTargetId) {
      return { clonedTemplates: 0, clonedPeriodTypes: 0 };
    }

    const sourceDefinition = await this.getProcessDefinitionVersion(normalizedSourceId, connection);
    if (!sourceDefinition) {
      throw new Error("La configuración origen para clonar no existe.");
    }
    // ESTE GUARDIA SE QUEDA, Y PROTEGE ALGO QUE NINGUN INDICE MIRA (frente 23, F1.3 — 2026-10-04).
    // Comprueba el proceso pero no la variacion, y por eso parecia un duplicado blando del guardia
    // de pertenencia que se retiro. No lo es: lo que este clon copia no son solo los vinculos de
    // plantilla, son tambien `process_target_rules` y `process_definition_period_types`, que no
    // tienen artefacto y que ninguna restriccion sobre `vinculos` alcanza. Sin
    // esta linea, clonar desde la configuracion de OTRO proceso se traeria sus reglas de alcance y
    // sus tipos de periodo.
    //
    // Y OJO: este clon es lo que hizo imposible F1.1 tal como la escribia el plan. Copia el MISMO
    // `edicion_id` a una definicion nueva de la MISMA linea, asi que un unico sobre esa
    // columna sola lo rechazaba. La regla la impone hoy `trg_vinculo_formato_un_proceso`, que compara la LINEA
    // y por tanto deja pasar este clon — y sigue rechazando el que cruce de linea, que es algo que
    // este guardia no mira porque solo compara el proceso. Ver la nota de `postgres_schema.sql`.
    //
    // EL PROCESO DESTINO SE LEE DE LA VERSION DESTINO (frente 25, F25.P4.T8). Se comparaba contra el
    // `targetProcessId` que pasaba quien llama, y el camino del editor generico pasaba un campo que
    // ya no existe en la tabla: llegaba vacio y el guardia no comparaba nada (medido en F25.P4.T5).
    const targetDefinition = await this.getProcessDefinitionVersion(normalizedTargetId, connection);
    // Lo que diga quien llama se sigue comparando: si lo dice, tiene que coincidir tambien.
    const procesosDestino = [Number(targetDefinition?.process_id), normalizedTargetProcessId].filter(Boolean);
    if (procesosDestino.some((proceso) => proceso !== Number(sourceDefinition.process_id))) {
      throw new Error("Solo se puede clonar desde una configuración del mismo proceso.");
    }

    // `emision` Y `recorrido` VIAJAN CON EL VÍNCULO, y no son opcionales. Las dos columnas son NOT
    // NULL con valor por defecto (`unica`, `fijo`), así que dejarlas fuera del clon no da error:
    // convierte EN SILENCIO en única y fija toda entrega múltiple o de recorrido libre de la
    // configuración clonada. Como clonar es lo que hace la actualización guiada de plantillas, cada
    // actualización deshacía lo configurado. Le pasó al Proceso por defecto en la base de dev cuando
    // esto era una sola columna: el vínculo original era de recorrido libre y el de la configuración
    // ACTIVA salió con el valor por defecto. Al añadir una columna de datos a esta tabla, añádela
    // también aquí y al INSERT de abajo.
    const [templateRows] = await connection.query(
      `SELECT edicion_id, sort_order, emision, recorrido
       FROM vinculos
       WHERE process_definition_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [normalizedSourceId]
    );

    // Aquí se acumulaban avisos no bloqueantes de sincronización de flujos, porque clonar una
    // configuración proyectaba el `meta.yaml` de cada plantilla vinculada y eso podía fallar. Con el
    // sync retirado (sub-paso 8 del §0.8) clonar NO toca ninguna tabla de flujo: el flujo cuelga del
    // ENTREGABLE y las configuraciones lo comparten, así que copiar los vínculos ya lo lleva consigo.
    // Remap opcional de plantilla: re-apunta enlaces de una versión a otra (acción guiada de "actualizar
    // plantilla de config activa": la nueva config debe pinear la NUEVA versión de plantilla).
    const remap = templateRemap && typeof templateRemap === "object" ? templateRemap : null;
    const remapArtifactId = (artifactId) => {
      if (!remap || artifactId == null) return artifactId;
      const mapped = remap[String(artifactId)] ?? remap[Number(artifactId)];
      return mapped != null ? Number(mapped) : artifactId;
    };

    for (const row of templateRows) {
      const targetArtifactId = remapArtifactId(row.edicion_id);
      await connection.query(
        `INSERT INTO vinculos (
          process_definition_id,
          edicion_id,
          sort_order,
          emision,
          recorrido
        ) VALUES (?, ?, ?, ?, ?)`,
        [
          normalizedTargetId,
          targetArtifactId,
          row.sort_order,
          row.emision,
          row.recorrido
        ]
      );
    }

    // AQUI SE CLONABAN LAS REGLAS, y era donde la copia costaba mas: versionar arrastraba el ambito
    // VERBATIM, asi que una configuracion nueva nacia con el reparto congelado en el instante del
    // clon aunque su linea hubiera cambiado despues. Empezo con ocho columnas, `P10` la dejo en dos,
    // `P25` en una, y `P26` retiro la tabla: el afinado es de la LINEA, y las dos versiones de una
    // configuracion comparten linea, asi que no hay nada que copiar — lo comparten de verdad.

    const [periodTypeRows] = await connection.query(
      `SELECT term_type_id,
              is_active
       FROM process_definition_period_types
       WHERE process_definition_id = ?
       ORDER BY id ASC`,
      [normalizedSourceId]
    );

    for (const row of periodTypeRows) {
      await connection.query(
        `INSERT INTO process_definition_period_types (
          process_definition_id,
          term_type_id,
          is_active
        ) VALUES (?, ?, ?)`,
        [
          normalizedTargetId,
          row.term_type_id,
          row.is_active
        ]
      );
    }

    return {
      clonedTemplates: templateRows.length,
      clonedPeriodTypes: periodTypeRows.length
    };
  }


  // AQUI VIVIA `applyTargetRuleLineaConstraints`, 45 lineas que comprobaban que el PUESTO EXACTO de
  // una regla perteneciera al cargo, al tipo de unidad y a la unidad de su linea. Era lo ultimo que
  // quedaba del guardia de 60 lineas de `P10`, y se fue con el puesto (frente 25, P25): la politica
  // que lo pedia no existe, asi que no hay nada que pueda contradecir a la obligacion.

  // Proxima version semver de una configuracion dentro de su LINEA.
  //
  // ⚠️ Esto se contaba por `(process_id, variation_key)`, y ahi habia un defecto real que la linea
  // cierra: `series_id` se elegia EN CADA VERSION, asi que se podia escribir «v1 por Coordinador,
  // v2 por Director» —dos versiones que obligan a gente distinta sin que nada dijera que hubo un
  // traspaso— y encima esa «v2» era la PRIMERA version de la linea del Director, numerada 2. El
  // contador y la realidad dejaban de coincidir y nada lo impedia.
  async getNextProcessDefinitionVersion(lineaId, level = "minor", connection = this.pool) {
    const [rows] = await connection.query(
      `SELECT definition_version FROM process_definition_versions
        WHERE linea_id = ?`,
      [normalizeNumericId(lineaId)]
    );
    let maxKey = -1;
    let maxVersion = "";
    for (const row of rows || []) {
      const m = String(row.definition_version || "").trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
      if (!m) continue;
      const key = Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]);
      if (key > maxKey) {
        maxKey = key;
        maxVersion = `${m[1]}.${m[2]}.${m[3]}`;
      }
    }
    if (!maxVersion) return "1.0.0";
    return bumpSemanticVersion(maxVersion, level);
  }
}
