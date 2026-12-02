<template>
  <div class="flex flex-col gap-3">
    <AppAlert v-if="feedback.message" :variant="feedback.kind === 'error' ? 'danger' : 'success'">
      {{ feedback.message }}
    </AppAlert>

    <div ref="graphCanvas" class="deasy-card graph-canvas" :style="altoDelLienzo ? { height: `${altoDelLienzo}px` } : null">
      <!-- LOS CONTROLES DEL MAPA, EN UNA COLUMNA (2026-11-27), como en el organigrama. -->
      <GraphRail label="Controles del mapa de procesos">
        <AppButton variant="neutral-outline" icon-only title="Regresar" aria-label="Regresar" @click="$emit('go-back')">
          <IconArrowLeft class="h-4 w-4" />
        </AppButton>
        <template v-if="editable">
          <span class="graph-rail__sep"></span>
          <AppButton variant="primary-outline" icon-only :disabled="loading" title="Agregar proceso raíz" aria-label="Agregar proceso raíz" @click="openCreateProcess('root', null, '')">
            <IconPlus class="h-4 w-4" />
          </AppButton>
        </template>
        <span class="graph-rail__sep"></span>
        <AppButton
          :variant="conGrilla ? 'primary-soft' : 'neutral-outline'"
          icon-only
          :aria-pressed="conGrilla"
          :title="conGrilla ? 'Quitar la grilla del mapa' : 'Poner la grilla del mapa'"
          aria-label="Grilla del mapa"
          @click="alternarGrilla"
        >
          <IconGridDots class="h-4 w-4" />
        </AppButton>
        <GraphRailMenu title="Mostrar">
          <template #icon><IconEye class="h-4 w-4" /></template>
          <label v-for="opcion in OPCIONES_DE_VISTA" :key="opcion.value" class="deasy-check-menu__item">
            <input type="checkbox" :checked="vistaActiva.includes(opcion.value)" @change="alternarLoQueSeVe(opcion.value)" />
            <span>{{ opcion.label }}</span>
          </label>
        </GraphRailMenu>
        <span class="graph-rail__sep"></span>
        <AppButton variant="neutral-outline" icon-only :disabled="loading" title="Refrescar" aria-label="Refrescar" @click="loadGraph">
          <IconRefresh class="h-4 w-4" :class="loading ? 'animate-spin' : ''" />
        </AppButton>
        <AppButton variant="neutral-outline" icon-only :disabled="exporting" title="Exportar PNG" aria-label="Exportar PNG" @click="exportPng">
          <IconDownload class="h-4 w-4" />
        </AppButton>
        <span class="graph-rail__sep"></span>
        <AppInfoTip as-button placement="right" aria-label="Ayuda del mapa de procesos">
          <template v-if="editable">
            Los procesos, de padre a hijo, y de cada uno sus líneas: quién debe un documento y dónde. Cada
            línea lleva dentro su versión vigente y, si la hay, la que se prepara. Pulsa un proceso o una línea
            para abrirlos; pasa el cursor sobre un proceso para agregarle un sub-proceso o una línea, o arrastra
            desde su punto inferior al superior de otro para anidarlo. La flecha discontinua entre dos líneas
            dice cuál sucede a cuál.
          </template>
          <template v-else>
            Los procesos, de padre a hijo, y de cada uno sus líneas: quién debe un documento y dónde. Vista de
            solo lectura: no tienes permisos para editar.
          </template>
        </AppInfoTip>
      </GraphRail>
      <div v-if="loading" class="flex h-full items-center justify-center text-sm text-muted">Cargando mapa de procesos…</div>
      <div v-else-if="error" class="flex h-full items-center justify-center px-6 text-center text-sm text-danger">{{ error }}</div>
      <AppEmpty class="h-full" v-else-if="!nodes.length">No hay procesos para mostrar.</AppEmpty>
      <VueFlow
        v-else
        v-model:nodes="nodes"
        v-model:edges="edges"
        :min-zoom="0.2"
        :max-zoom="2"
        :nodes-connectable="editable"
        :edges-updatable="editable"
        :delete-key-code="null"
        :only-render-visible-elements="true"
        class="h-full"
        @connect="onConnect"
        @node-click="onNodeClick"
        @edge-update="onEdgeUpdate"
      >
        <Background v-if="conGrilla" pattern-color="#98a2b3" :gap="20" :size="1.8" />
        <Controls />
        <template #node-process="nodeProps">
          <ProcessNode :data="nodeProps.data" />
        </template>
        <template #node-linea="nodeProps">
          <ProcessLineaNode :data="nodeProps.data" />
        </template>
        <template #node-template="nodeProps">
          <ProcessTemplateNode :data="nodeProps.data" />
        </template>
        <template #edge-process="edgeProps">
          <UnitEdge v-bind="edgeProps" />
        </template>
      </VueFlow>
    </div>

    <!-- Confirmar desvincular -->
    <NodeMoverModal :mover="moverProceso" :acto-options="vigencia.actoOptions.value" />

    <AppModalShell
      v-if="Boolean(selectedEdge)"
      controlled
      :open="Boolean(selectedEdge)" title="Desvincular proceso" :imagen="ilustracionDe('advertencia')" content-class="max-w-md" @close="selectedEdge = null">
      <p class="m-0 text-sm text-icon">
        ¿Desvincular <strong>{{ selectedEdgeLabel }}</strong>? El sub-proceso quedará como proceso raíz (sin padre).
      </p>
      <template #footer>
        <AppButton variant="danger-outline" @click="selectedEdge = null">Cancelar</AppButton>
        <AppButton variant="danger-outline" @click="confirmDeleteEdge">Desvincular</AppButton>
      </template>
    </AppModalShell>

    <!-- Crear proceso (raíz / hijo / hermano) -->
    <AppModalShell
      v-if="Boolean(createContext)"
      controlled
      :open="Boolean(createContext)" :title="createDialogTitle" content-class="max-w-md" @close="createContext = null">
      <p class="m-0 mb-3 text-sm text-icon">{{ createDialogHint }}</p>
      <div class="flex flex-col gap-3">
        <label class="deasy-form-label">
          Nombre
          <input v-model="createForm.name" type="text" class="deasy-control" placeholder="Nombre del proceso" />
        </label>
        <label class="deasy-form-label">
          Identificador (slug) <span class="font-normal text-muted">(opcional)</span>
          <input v-model="createForm.slug" type="text" class="deasy-control" placeholder="se deriva del nombre" />
        </label>
      </div>
      <template #footer>
        <AppButton variant="danger-outline" @click="createContext = null">Cancelar</AppButton>
        <AppButton variant="primary-outline" :disabled="!createForm.name.trim()" @click="confirmCreateProcess">Crear</AppButton>
      </template>
    </AppModalShell>

    <!-- EL PROCESO, EN UN SOLO MODAL CON PESTAÑAS (2026-11-23). Eran dos sitios: un panel lateral
         con el detalle y, aparte, un modal de edición al que se llegaba por un lápiz flotante sobre
         el nodo o por otro lápiz dentro del panel. Ahora pulsar el nodo abre esto, y editar es una
         pestaña más. Los errores salen DENTRO: antes salían en la página, por detrás del modal. -->
    <AppModalShell
      v-if="Boolean(detailProcess)"
      controlled
      :open="Boolean(detailProcess)" :title="detailProcess.name || 'Proceso'" content-class="deasy-dialog-panel--viewport max-w-3xl" body-class="flex min-h-0 flex-col" footer-class="shrink-0" @close="closeDetail">
      <!-- EL MODAL NO CRECE MÁS QUE LA PANTALLA, y lo que se desplaza es el contenido de la pestaña:
           las pestañas, el aviso y los botones se quedan siempre a la vista. Sin esto, una pestaña
           larga (diez puestos) empujaba la cabecera fuera de la pantalla y no había forma de volver. -->
      <div class="deasy-inline-tabs shrink-0" role="tablist">
        <button
          v-for="pestana in PESTANAS_DEL_PROCESO"
          :key="pestana.id"
          type="button"
          role="tab"
          class="deasy-inline-tab"
          :class="detailTab === pestana.id ? 'deasy-inline-tab--active' : ''"
          :aria-selected="detailTab === pestana.id"
          @click="detailTab = pestana.id"
        >
          <component :is="pestana.icono" class="h-4 w-4" />
          {{ pestana.rotulo }}
        </button>
      </div>

      <AppAlert v-if="modalError" variant="danger" class="mt-3 shrink-0">{{ modalError }}</AppAlert>

      <div class="mt-4 min-h-0 flex-1 overflow-y-auto">
        <!-- Pestaña: Datos — identidad y vigencia -->
        <div v-show="detailTab === 'datos'" class="flex flex-col gap-3">
          <label class="deasy-form-label">
            Nombre
            <input v-model="editForm.name" type="text" class="deasy-control" placeholder="Nombre del proceso" :disabled="!editable" />
          </label>
          <label class="deasy-form-label">
            Identificador (slug)
            <input v-model="editForm.slug" type="text" class="deasy-control" placeholder="identificador" :disabled="!editable" />
          </label>
          <label class="deasy-form-label">
            Proceso padre
            <select v-model="editForm.parent_id" class="deasy-control deasy-control--select" :disabled="!editable">
              <option value="">— Sin padre (raíz) —</option>
              <option v-for="opt in parentOptions" :key="opt.id" :value="String(opt.id)">{{ opt.name }}{{ opt.estado === 'vigente' ? '' : ` (${etiquetaVigencia(opt.estado).toLowerCase()})` }}</option>
            </select>
          </label>
          <AppAlert v-if="cambioProgramado" variant="info">{{ cambioProgramado }}</AppAlert>
        </div>

        <div v-if="detailLoading" v-show="detailTab !== 'datos'" class="text-sm text-muted">Cargando…</div>
        <template v-else>
          <!-- Pestaña: Vigencia — las vidas del proceso (frente 27, D-03). La pieza es la misma
               que usa el organigrama. -->
          <NodeVigenciaPanel
            v-show="detailTab === 'vigencia'"
            :vigencia="vigencia"
            :estado="detailProcess.estado"
            sujeto="Proceso"
            :editable="editable"
            :candidatos="candidatosASuceder"
            @reactivar="empezarVidaNueva"
            @descartar="descartarVida"
          />

<!-- Pestaña: Líneas — las obligaciones del proceso. Cada una se abre en su modal, que es
             donde se ve su versión vigente y se prepara la siguiente. -->
        <div v-show="detailTab === 'lineas'" class="flex flex-col gap-3">
          <div v-if="editable" class="flex justify-end">
            <AppButton variant="primary-outline" @click="nuevaLinea(detailProcess.id)">Nueva línea</AppButton>
          </div>
          <AppEmpty v-if="!lineasDelProceso.length">
            Este proceso no tiene líneas: nadie le debe todavía un documento.
          </AppEmpty>
          <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li
              v-for="linea in lineasDelProceso"
              :key="linea.id"
              class="deasy-elegible cursor-pointer rounded-xl px-3 py-2.5"
              role="button"
              tabindex="0"
              title="Abrir la línea"
              @click="abrirLinea(linea.id)"
              @keydown.enter="abrirLinea(linea.id)"
              @keydown.space.prevent="abrirLinea(linea.id)"
            >
              <div class="flex items-center gap-2">
                <span class="min-w-0 truncate text-sm font-semibold text-strong" :title="linea.nombre">{{ linea.nombre }}</span>
                <AppTag v-if="linea.vigente" variant="success" outlined class-name="ml-auto">v{{ linea.vigente.definition_version }} vigente</AppTag>
                <AppTag v-else :variant="lineaRetirada(linea) ? 'neutral' : 'warning'" outlined class-name="ml-auto">{{ lineaRetirada(linea) ? "Retirada" : "Sin versión vigente" }}</AppTag>
                <AppTag v-if="linea.borrador" variant="warning" outlined>v{{ linea.borrador.definition_version }} en preparación</AppTag>
              </div>
              <p v-if="acotacionDeLaLinea(linea)" class="m-0 mt-1 truncate text-theme-xs text-muted">{{ acotacionDeLaLinea(linea) }}</p>
            </li>
          </ul>
        </div>

        <!-- Pestaña: Actos — los papeles que lo pusieron en vigor, lo suprimieron o lo movieron. -->
        <div v-show="detailTab === 'actos'">
          <ActosLista v-if="detailActos.length" :actos="detailActos" :editable="editable" @cambio="alCambiarUnActo" />
          <AppEmpty v-else :icon="false">Ningún acto ordena nada de este proceso: sus fechas no citan ninguno.</AppEmpty>
        </div>

        <!-- Pestaña: Sub-procesos -->
        <div v-show="detailTab === 'subprocesos'">
          <div v-if="editable" class="mb-3 flex justify-end">
            <AppButton variant="primary-outline" @click="addChildFromModal">Nuevo sub-proceso</AppButton>
          </div>
          <AppEmpty v-if="!detailChildren.length">
            Este proceso no tiene sub-procesos.
          </AppEmpty>
          <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="ch in detailChildren" :key="ch.id" class="rounded-xl border border-line px-3 py-2.5">
              <div class="flex items-center gap-2">
                <span class="truncate text-sm font-semibold text-strong">{{ ch.name }}</span>
                <AppTag v-if="ch.estado !== 'vigente'" :variant="tonoVigencia(ch.estado)" outlined>{{ etiquetaVigencia(ch.estado) }}</AppTag>
                <AppTag
                  class-name="ml-auto"
                  outlined
                  :variant="ch.active_count ? 'success' : (ch.definitions_count ? 'warning' : 'neutral')"
                  :title="ch.definitions_count ? `${ch.active_count} de sus ${ch.definitions_count} versiones rigen` : 'Ninguna de sus líneas tiene versión'"
                >{{ ch.definitions_count ? `${ch.active_count} ${Number(ch.active_count) === 1 ? "versión vigente" : "versiones vigentes"}` : "Sin versiones" }}</AppTag>
              </div>
              <div class="mt-1.5 flex items-center gap-2 text-xs">
                <span class="truncate text-muted">{{ ch.slug }}</span>
                <div class="ml-auto flex items-center gap-2">
                  <AppButton
                    variant="info-soft"
                    icon-only
                    title="Abrir el sub-proceso"
                    aria-label="Abrir el sub-proceso"
                    @click="openProcessDetail(ch.id)"
                  >
                    <IconEye class="h-5 w-5" />
                  </AppButton>
                  <AppButton
                    v-if="editable"
                    variant="danger-soft"
                    icon-only
                    title="Desvincular del proceso padre"
                    aria-label="Desvincular del proceso padre"
                    @click="detachChild(ch.id)"
                  >
                    <IconUnlink class="h-5 w-5" />
                  </AppButton>
                </div>
              </div>
            </li>
          </ul>
        </div>

        <!-- Pestaña: Lanzamientos / corridas -->
        <div v-show="detailTab === 'corridas'">
          <AppEmpty v-if="!detailRuns.length">
            Este proceso no tiene lanzamientos registrados.
          </AppEmpty>
          <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="run in detailRuns" :key="run.id" class="rounded-xl border border-line px-3 py-2.5">
              <div class="flex items-center gap-2">
                <span class="truncate text-sm font-semibold text-strong">{{ run.term_name || "Sin periodo" }}</span>
                <AppTag :variant="tonoCorrida(run.status)" outlined class-name="ml-auto capitalize">{{ run.status }}</AppTag>
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span class="truncate">{{ run.definition_name }}</span>
                <span class="inline-flex items-center rounded-xl bg-surface px-2 py-0.5 font-semibold text-icon ring-1 ring-line">{{ run.run_mode === "automatic" ? "Automática" : "Manual" }}</span>
                <span v-if="run.source_run_id" class="italic text-muted">relanzamiento</span>
              </div>
            </li>
          </ul>
        </div>
        </template>
      </div>

      <template #footer>
        <template v-if="detailTab === 'datos' && editable">
          <AppButton variant="danger-outline" :disabled="savingEdit" @click="closeDetail">Cancelar</AppButton>
          <AppButton variant="primary-outline" :disabled="savingEdit || !editForm.name.trim()" @click="saveProcessEdit">{{ savingEdit ? "Guardando…" : "Guardar" }}</AppButton>
        </template>
        <template v-else-if="detailTab === 'vigencia' && editable && vigencia.vidaModo.value !== 'cerrada'">
          <AppButton variant="danger-outline" :disabled="savingEdit" @click="closeDetail">Cancelar</AppButton>
          <AppButton variant="primary-outline" :disabled="savingEdit || !vigencia.sePuedeGuardar.value" @click="saveVida">{{ savingEdit ? "Guardando…" : vigencia.etiquetaDeGuardarVida.value }}</AppButton>
        </template>
        <AppCloseButton v-else label="Cerrar" @click="closeDetail" />
      </template>
    </AppModalShell>

    <!-- Las observaciones de un proceso, una por una y con adónde ir a resolverla: como en la unidad. -->
    <AppModalShell
      v-if="Boolean(observacionesAbiertas)"
      controlled
      :open="Boolean(observacionesAbiertas)"
      :title="`Observaciones de ${observacionesAbiertas.name}`" :imagen="ilustracionDe('advertencia')"
      content-class="max-w-md"
      @close="observacionesAbiertas = null"
    >
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        <li v-for="observacion in observacionesAbiertas.lista" :key="observacion.clave" class="flex flex-col gap-2 rounded-xl border border-line px-3 py-2.5">
          <p class="m-0 text-sm font-semibold text-strong">{{ observacion.titulo }}</p>
          <p class="m-0 text-sm text-icon">{{ observacion.detalle }}</p>
          <div class="flex justify-end">
            <AppButton variant="primary-outline" @click="resolverObservacion(observacion)">{{ observacion.accion }}</AppButton>
          </div>
        </li>
      </ul>
    </AppModalShell>

    <!-- AQUÍ VIVÍA EL MODAL DE LA «CONFIGURACIÓN» (2026-11-24 → 2026-12-02), con dos pestañas —sus
         datos y sus entregables— y un botón al asistente de cuatro pasos. Lo sustituye el de la
         línea, que dice lo mismo y además de quién es la obligación. -->
    <LineaModal
      v-if="lineaAbierta"
      :linea-id="lineaAbierta.id"
      :pestana-inicial="lineaAbierta.pestana"
      :agregar="lineaAbierta.agregar"
      :editable="editable"
      @close="cerrarLinea"
      @cambio="loadGraph"
      @notify="$emit('notify', $event)"
      @abrir-linea="abrirLinea($event)"
      @abrir-entregable="abrirEntregableDeLaLinea"
      @lanzar="lanzarDesdeLaLinea"
      @crear-plantilla="crearPlantillaDesdeLaLinea"
    />

    <!-- Una línea nueva para un proceso: el mismo plano que abre el asistente de procesos. -->
    <AdminProcessWizardLineaModal
      v-if="lineaNueva.lineaModalOpen.value"
      :open="lineaNueva.lineaModalOpen.value"
      :process-options="lineaNueva.processOptions.value"
      :cargo-options="lineaNueva.cargoOptions.value"
      :unit-type-options="lineaNueva.unitTypeOptions.value"
      :unit-options="lineaNueva.unitOptions.value"
      :process-id-por-defecto="procesoDeLaLineaNueva"
      :creando="lineaNueva.creandoLinea.value"
      :error="lineaNueva.lineaModalError.value"
      @close="lineaNueva.cerrarLineaModal()"
      @crear="crearLineaNueva"
    />

    <!-- EL ENTREGABLE, EN UN MODAL CON PESTAÑAS (2026-11-24), como el proceso y la unidad. Era el único
         nodo del mapa que abría un panel lateral: mismo gesto —pulsar un nodo—, otra forma de
         responder. «Datos» dice qué es y qué edición usa esta versión de la línea; «Ediciones», su
         linaje, desde donde se abre cada una o se cambia la que la versión usa. -->
    <AppModalShell
      v-if="Boolean(templateDetail)"
      controlled
      :open="Boolean(templateDetail)"
      :title="templateDetail.displayName || templateDetail.templateCode"
      content-class="deasy-dialog-panel--viewport max-w-2xl"
      body-class="flex min-h-0 flex-col"
      footer-class="shrink-0"
      @close="closeTemplateVersions"
    >
      <div class="deasy-inline-tabs shrink-0" role="tablist">
        <button
          v-for="pestana in PESTANAS_DEL_ENTREGABLE"
          :key="pestana.id"
          type="button"
          role="tab"
          class="deasy-inline-tab"
          :class="templateTab === pestana.id ? 'deasy-inline-tab--active' : ''"
          :aria-selected="templateTab === pestana.id"
          @click="templateTab = pestana.id"
        >
          <component :is="pestana.icono" class="h-4 w-4" />
          {{ pestana.rotulo }}<span v-if="pestana.id === 'ediciones' && templateDetail.versions.length" class="ml-1 font-semibold">· {{ templateDetail.versions.length }}</span>
        </button>
      </div>

      <!-- Señal de salud: la versión de la línea usa una edición NO publicada de este entregable. Va
           fuera de las pestañas: importa se mire la que se mire. -->
      <AppAlert v-if="drawerHealthWarning" variant="warning" class="mt-3 shrink-0">
        <p class="m-0 font-semibold">Esta versión de la línea usa una edición {{ drawerHealthWarning.pinnedLabel }} de este entregable.</p>
        <p class="m-0 mt-0.5">
          <template v-if="drawerHealthWarning.publishedVersion">
            Debería usar la edición publicada v{{ drawerHealthWarning.publishedVersion.storage_version }}: se cambia en «Ediciones».
          </template>
          <template v-else>Este entregable no tiene ninguna edición publicada. Publica una o crea una edición nueva.</template>
        </p>
      </AppAlert>

      <div class="mt-4 min-h-0 flex-1 overflow-y-auto">
        <!-- Pestaña: Datos -->
        <div v-show="templateTab === 'datos'" class="flex flex-col gap-4">
          <div>
            <p class="deasy-overline m-0">Entregable</p>
            <p class="m-0 mt-1 text-sm font-semibold text-strong">{{ templateDetail.displayName || "—" }}</p>
          </div>
          <div>
            <p class="deasy-overline m-0">Código de plantilla</p>
            <p class="m-0 mt-1 text-sm text-icon">{{ templateDetail.templateCode }}</p>
          </div>
          <div>
            <p class="deasy-overline m-0">Línea y versión</p>
            <p class="m-0 mt-1 flex items-center gap-2 text-sm text-icon">
              {{ templateDetail.configName || "—" }}
              <AppTag v-if="templateDetail.configStatus" :variant="tonoCicloVida(templateDetail.configStatus)" outlined>{{ estadoDeVersion(templateDetail.configStatus) }}</AppTag>
            </p>
          </div>
          <div>
            <p class="deasy-overline m-0">Edición que usa esta versión</p>
            <p v-if="templateDetail.loading" class="m-0 mt-1 text-sm text-muted">Cargando…</p>
            <p v-else-if="versionVinculada" class="m-0 mt-1 flex items-center gap-2 text-sm text-icon">
              <span class="font-semibold text-strong">v{{ versionVinculada.storage_version }}</span>
              <AppTag :variant="tonoCicloVida(versionVinculada.lifecycle_state)" outlined>{{ versionStateLabel(versionVinculada.lifecycle_state) }}</AppTag>
              <span class="text-theme-xs text-muted">{{ formatVersionDate(versionVinculada.created_at) }}</span>
            </p>
            <p v-else class="m-0 mt-1 text-sm text-muted">—</p>
          </div>
        </div>

        <!-- Pestaña: Ediciones -->
        <div v-show="templateTab === 'ediciones'">
          <div v-if="templateDetail.loading" class="text-sm text-muted">Cargando…</div>
          <ul v-else-if="templateDetail.versions.length" class="m-0 flex list-none flex-col gap-2 p-0">
            <li
              v-for="v in templateDetail.versions"
              :key="v.id"
              class="deasy-elegible cursor-pointer rounded-xl px-3 py-2.5"
              :class="[String(v.id) === String(templateDetail.pinnedArtifactId) ? 'deasy-elegible--activa' : '']"
              role="button"
              tabindex="0"
              :title="v.lifecycle_state === 'draft' ? 'Abrir para editar' : 'Abrir (solo lectura)'"
              @click="openVersionFromDrawer(v)"
              @keydown.enter="openVersionFromDrawer(v)"
              @keydown.space.prevent="openVersionFromDrawer(v)"
            >
              <div class="flex items-center gap-2">
                <span class="text-sm font-bold text-strong">v{{ v.storage_version }}</span>
                <AppTag :variant="tonoCicloVida(v.lifecycle_state)" outlined>{{ versionStateLabel(v.lifecycle_state) }}</AppTag>
                <AppTag v-if="String(v.id) === String(templateDetail.pinnedArtifactId)" variant="accent" title="La edición que usa esta versión de la línea">En uso aquí</AppTag>
                <span class="ml-auto text-theme-xs font-semibold text-primary">{{ v.lifecycle_state === 'draft' ? 'Editar' : 'Ver' }} →</span>
              </div>
              <div class="mt-1 flex items-center justify-between gap-2">
                <span class="text-theme-xs text-muted">{{ formatVersionDate(v.created_at) }}</span>
                <AppButton
                  v-if="editable && templateDetail.configStatus !== 'retired' && v.lifecycle_state !== 'retired' && String(v.id) !== String(templateDetail.pinnedArtifactId)"
                  variant="primary-outline"
                  :title="templateDetail.configStatus === 'active' ? 'La versión vigente no se toca: se prepara la versión siguiente de la línea con esta edición' : 'El borrador de la línea usará esta edición'"
                  @click.stop="useVersionInConfig(v)"
                >{{ templateDetail.configStatus === 'active' ? "Usar en la versión siguiente" : "Usar en el borrador" }}</AppButton>
              </div>
            </li>
          </ul>
          <AppEmpty v-else :icon="false">Sin ediciones.</AppEmpty>
        </div>
      </div>

      <template #footer>
        <AppCloseButton label="Cerrar" @click="closeTemplateVersions" />
        <template v-if="editable">
          <AppButton variant="neutral-outline" icon-only title="Nueva edición" aria-label="Nueva edición" @click="versionFromDrawer"><IconVersions class="h-5 w-5" /></AppButton>
          <AppButton v-if="templateDetail.configStatus === 'active'" variant="primary-outline" @click="actualizarPlantillaYLinea">Actualizar la plantilla y la línea</AppButton>
        </template>
      </template>
    </AppModalShell>
  </div>
</template>

<script setup>
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { guardarBlob } from "@/shared/utils/descarga.js";
import { formatearFecha } from "@/shared/utils/fecha.js";
import AppCloseButton from "@/shared/components/buttons/AppCloseButton.vue";
import NodeVigenciaPanel from "./NodeVigenciaPanel.vue";
import NodeMoverModal from "./NodeMoverModal.vue";
import { useMoverNodo, fraseDelCambioProgramado } from "@/modules/admin/composables/estructura/useMoverNodo.js";
import { useNodeVigencia } from "@/modules/admin/composables/estructura/useNodeVigencia.js";
import GraphRail from "@/modules/admin/components/units/GraphRail.vue";
import GraphRailMenu from "@/modules/admin/components/units/GraphRailMenu.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import { tonoCicloVida, tonoCorrida, tonoVigencia, etiquetaVigencia } from "@/shared/utils/estadoTono.js";
import { ref, computed, watch, onMounted } from "vue";
import { VueFlow, MarkerType, useVueFlow } from "@vue-flow/core";
import { toBlob } from "html-to-image";
import { Background } from "@vue-flow/background";
import { useGrillaDelMapa } from "@/modules/admin/composables/estructura/useGrillaDelMapa.js";
import { useAltoDelLienzo } from "@/modules/admin/composables/estructura/useAltoDelLienzo.js";
import { Controls } from "@vue-flow/controls";
import dagre from "dagre";
import { encuadrarAlAbrir, ZOOM_INICIAL } from "@/modules/admin/components/units/graphEncuadre.js";
import ActosLista from "@/modules/admin/components/units/ActosLista.vue";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "@vue-flow/controls/dist/style.css";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppInfoTip from "@/shared/components/widgets/AppInfoTip.vue";
import { IconArrowLeft, IconCalendarEvent, IconDownload, IconEye, IconGridDots, IconId, IconPlus, IconRefresh, IconRocket, IconSitemap, IconTimeline, IconUnlink, IconVersions } from "@tabler/icons-vue";
import ProcessNode from "./ProcessNode.vue";
import ProcessLineaNode from "./ProcessLineaNode.vue";
import LineaModal from "./LineaModal.vue";
import AdminProcessWizardLineaModal from "@/modules/admin/components/modals/AdminProcessWizardLineaModal.vue";
import { useProcessWizard } from "@/modules/admin/composables/processes/useProcessWizard.js";
import { acotacionDeLaLinea, aristasDeSucesion, coberturaDeLineas, entregablesDeLaLinea, lineaRetirada, ordenarPorSucesion } from "./lineaDelGrafo.js";
import ProcessTemplateNode from "./ProcessTemplateNode.vue";
import UnitEdge from "./UnitEdge.vue";
import { adminSqlService } from "@/modules/admin/services/AdminSqlService";

const props = defineProps({
  editable: { type: Boolean, default: true }
});
// Lo que se abre en otra pantalla —lanzar, el editor de una plantilla— lo abre el padre: el modal de
// aquí se cierra primero y emite, para no apilar capas (un modal a la vez), y el padre lo reabre al
// terminar (`reopenLinea`).
const emit = defineEmits([
  "launch-config", "go-back", "version-template", "create-template", "clone-template",
  "guided-update-template", "open-template-editor", "notify"
]);

const { fitView, onNodesInitialized } = useVueFlow();
encuadrarAlAbrir({ onNodesInitialized, fitView });
// El ancho es el de `.graph-node--proceso` en graph.css, y el mismo que el de la unidad.
const NODE_W = 240;
const NODE_H = 89;
// El ancho es el de `.graph-node--linea` en graph.css.
const LINEA_W = 230;
const LINEA_H = 103;
const TEMPLATE_W = 170;
const TEMPLATE_H = 58;
const EDGE_COLOR = "var(--color-edge-proceso)";
const LINEA_EDGE_COLOR = "var(--color-edge-linea)";
// La sucesión entre líneas no es jerarquía: va en otro color, con otro trazo y por debajo de la fila.
const SUCESION_EDGE_COLOR = "var(--color-serie-cuatro)";
const TEMPLATE_EDGE_COLOR = "var(--color-edge-plantilla)";

const nodes = ref([]);
const edges = ref([]);
const rawGraph = ref({ nodes: [], edges: [], lineas: [], templates: [] });
// LAS LÍNEAS SE VEN AL ABRIR EL MAPA (frente 25, P5): son el nodo que una persona reconoce. Antes
// había que pedirlas —la casilla «Configuraciones» nacía apagada— y el mapa abría sólo con procesos.
const expandedLineaIds = ref(new Set());
const expandedTemplateIds = ref(new Set());
const showLineas = ref(true);
const showRetiradas = ref(true);
const showSucesion = ref(true);
const showTemplates = ref(false);
const loading = ref(false);
const error = ref("");
// QUÉ SE MUESTRA, como una lista de casillas: los cuatro estados del proceso —activos, borradores,
// programados y suprimidos— y lo que cuelga de él: sus líneas, las retiradas, la sucesión entre
// ellas y los entregables de cada una. Son interruptores independientes; el
// control segmentado que había los hacía parecer una elección excluyente, y sólo sabía ocultar los
// suprimidos.
const ESTADOS_CON_CASILLA = ["vigente", "borrador", "programado", "suprimido"];
const estadosVisibles = ref(new Set(ESTADOS_CON_CASILLA));
const OPCIONES_DE_VISTA = [
  { value: "vigente", label: "Procesos activos" },
  { value: "borrador", label: "Borradores" },
  { value: "programado", label: "Programados" },
  { value: "suprimido", label: "Procesos suprimidos" },
  { value: "lineas", label: "Líneas" },
  { value: "retiradas", label: "Líneas retiradas" },
  { value: "sucesion", label: "Sucesión entre líneas" },
  { value: "entregables", label: "Entregables" }
];
const vistaActiva = computed({
  get: () => [
    ...ESTADOS_CON_CASILLA.filter((estado) => estadosVisibles.value.has(estado)),
    showLineas.value && "lineas",
    showRetiradas.value && "retiradas",
    showSucesion.value && "sucesion",
    showTemplates.value && "entregables"
  ].filter(Boolean),
  // Las dos capas disparan la MISMA función que disparaba su botón: mostrar entregables arrastra
  // las líneas, y eso lo saben `toggleLineasView` y `toggleTemplatesView`, no este setter.
  set: (marcados) => {
    const quiere = new Set(marcados);
    estadosVisibles.value = new Set(ESTADOS_CON_CASILLA.filter((estado) => quiere.has(estado)));
    showRetiradas.value = quiere.has("retiradas");
    showSucesion.value = quiere.has("sucesion");
    if (quiere.has("lineas") !== showLineas.value) toggleLineasView();
    if (quiere.has("entregables") !== showTemplates.value) toggleTemplatesView();
    buildGraph();
  }
});
// Marcar o desmarcar una casilla del panel «Mostrar» de la columna: pasa por el mismo `set`.
const alternarLoQueSeVe = (valor) => {
  const marcados = new Set(vistaActiva.value);
  if (marcados.has(valor)) marcados.delete(valor);
  else marcados.add(valor);
  vistaActiva.value = OPCIONES_DE_VISTA.map((o) => o.value).filter((v) => marcados.has(v));
};
const selectedEdge = ref(null);
const createContext = ref(null);
const createForm = ref({ name: "", slug: "" });
const highlightId = ref("");
const collapsedIds = ref(new Set());
const exporting = ref(false);
const feedback = ref({ kind: "", message: "" });
let feedbackTimer = null;

// El proceso abierto: un modal con pestañas (datos, vigencia, líneas, actos, sub-procesos, lanzamientos).
const detailProcess = ref(null);
const detailTab = ref("datos");
// El error de lo que se intenta DENTRO del modal se enseña dentro: en la página quedaba tapado.
const modalError = ref("");
const PESTANAS_DEL_PROCESO = [
  { id: "datos", rotulo: "Datos", icono: IconId },
  { id: "vigencia", rotulo: "Vigencia", icono: IconCalendarEvent },
  { id: "lineas", rotulo: "Líneas", icono: IconTimeline },
  { id: "actos", rotulo: "Actos", icono: IconVersions },
  { id: "subprocesos", rotulo: "Sub-procesos", icono: IconSitemap },
  { id: "corridas", rotulo: "Lanzamientos", icono: IconRocket }
];
const detailLoading = ref(false);
const detailChildren = ref([]);
// Los actos que cita el proceso abierto, con su documento.
const detailActos = ref([]);
const alCambiarUnActo = async () => {
  const id = detailProcess.value?.id;
  if (!id) return;
  const { data } = await adminSqlService.getProcessDetail(id);
  detailActos.value = data.actos || [];
  // Y el mapa, que es quien cuenta los actos sin documento de cada proceso para su aviso.
  await loadGraph();
};
const detailRuns = ref([]);
const editForm = ref({ name: "", slug: "", parent_id: "" });
// LAS VIDAS del proceso abierto (frente 27, D-03): el estado de la pestaña «Vigencia». Lo lleva un
// composable compartido con el organigrama; aquí sólo se le dice qué tabla y qué clave son las suyas.
const vigencia = useNodeVigencia({ tabla: "process_vigencias", claveDelNodo: "process_id" });
const empezarVidaNueva = () => {
  vigencia.empezarVidaNueva();
  modalError.value = "";
};
const savingEdit = ref(false);

const nodeNameById = computed(() => {
  const map = new Map();
  (rawGraph.value.nodes || []).forEach((p) => map.set(String(p.id), p.name));
  return map;
});
const edgeLabel = (edge) => {
  if (!edge) return "";
  const p = nodeNameById.value.get(String(edge.source)) || edge.source;
  const c = nodeNameById.value.get(String(edge.target)) || edge.target;
  return `${p} → ${c}`;
};
const selectedEdgeLabel = computed(() => edgeLabel(selectedEdge.value));

const childrenMap = computed(() => {
  const map = new Map();
  (rawGraph.value.edges || []).forEach((e) => {
    const p = String(e.parent_process_id);
    if (!map.has(p)) map.set(p, []);
    map.get(p).push(String(e.child_process_id));
  });
  return map;
});
const hiddenByCollapse = computed(() => {
  const hidden = new Set();
  const walk = (id) => {
    (childrenMap.value.get(String(id)) || []).forEach((childId) => {
      if (!hidden.has(childId)) {
        hidden.add(childId);
        walk(childId);
      }
    });
  };
  collapsedIds.value.forEach((id) => walk(id));
  return hidden;
});

// VER EL MAPA DESDE UN PROCESO HACIA ABAJO, igual que el organigrama desde una unidad: él pasa a
// ser la raíz y lo demás desaparece. Es una pila: «volver» regresa a la vista anterior, no al mapa
// entero. Sus líneas y entregables le siguen, porque cuelgan de procesos que se ven.
const pilaDeEnfoque = ref([]);
const enfocado = computed(() => pilaDeEnfoque.value[pilaDeEnfoque.value.length - 1] || null);
// TAMBIÉN SE PUEDE ENFOCAR UNA LÍNEA (su id en la pila es «l-<id>», como el de su nodo): entonces
// se ve ella sola con sus entregables, sin procesos.
const lineaEnfocada = computed(() => {
  const id = enfocado.value;
  if (!id || !id.startsWith("l-")) return null;
  return (rawGraph.value.lineas || []).find((l) => `l-${l.id}` === id) || null;
});
const ramaEnfocada = computed(() => {
  if (!enfocado.value || enfocado.value.startsWith("l-")) return null;
  const rama = new Set([enfocado.value]);
  const bajar = (id) => {
    (childrenMap.value.get(id) || []).forEach((hijo) => {
      if (!rama.has(hijo)) {
        rama.add(hijo);
        bajar(hijo);
      }
    });
  };
  bajar(enfocado.value);
  return rama;
});
const reencuadrar = () => {
  buildGraph();
  // Con el mismo zoom con que abre el mapa: un nodo no cambia de tamaño por ver menos nodos.
  setTimeout(() => fitView({ duration: 400, minZoom: ZOOM_INICIAL, maxZoom: ZOOM_INICIAL }), 60);
};
const enfocar = (processId) => {
  const id = String(processId);
  if (enfocado.value === id) return;
  if (collapsedIds.value.has(id)) {
    const next = new Set(collapsedIds.value);
    next.delete(id);
    collapsedIds.value = next;
  }
  // Una línea enfocada enseña sus entregables: es lo único que tiene debajo.
  if (id.startsWith("l-")) {
    expandedTemplateIds.value = new Set([...expandedTemplateIds.value, id.slice(2)]);
  }
  pilaDeEnfoque.value = [...pilaDeEnfoque.value, id];
  reencuadrar();
};
const volverDelEnfoque = () => {
  pilaDeEnfoque.value = pilaDeEnfoque.value.slice(0, -1);
  reencuadrar();
};
const quitarElEnfoque = () => {
  pilaDeEnfoque.value = [];
  reencuadrar();
};

const toggleCollapse = (processId) => {
  const id = String(processId);
  const next = new Set(collapsedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsedIds.value = next;
  buildGraph();
};

// Las líneas de cada proceso, con la antecesora antes que su sucesora.
const lineasPorProceso = computed(() => {
  const map = new Map();
  (rawGraph.value.lineas || []).forEach((linea) => {
    const pid = String(linea.process_id);
    if (!map.has(pid)) map.set(pid, []);
    map.get(pid).push(linea);
  });
  map.forEach((lista, pid) => map.set(pid, ordenarPorSucesion(lista)));
  return map;
});
const toggleLineas = (processId) => {
  const id = String(processId);
  const next = new Set(expandedLineaIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedLineaIds.value = next;
  buildGraph();
};

// Los entregables de cada línea: los de la versión que se muestra —la vigente y, si no hay, el
// borrador—. Los de las versiones retiradas no se dibujan.
const entregablesPorLinea = computed(() => {
  const map = new Map();
  (rawGraph.value.lineas || []).forEach((linea) => {
    map.set(String(linea.id), entregablesDeLaLinea(linea, rawGraph.value.templates || []));
  });
  return map;
});
const toggleTemplates = (lineaId) => {
  const id = String(lineaId);
  const next = new Set(expandedTemplateIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedTemplateIds.value = next;
  buildGraph();
};

// Toggles globales de la barra: despliegan o recogen TODAS las líneas o entregables de una vez.
const procesosConLineas = () => new Set((rawGraph.value.lineas || []).map((l) => String(l.process_id)));
const expandAllLineas = (on) => {
  if (on) {
    expandedLineaIds.value = procesosConLineas();
  } else {
    expandedLineaIds.value = new Set();
    expandedTemplateIds.value = new Set();
    showTemplates.value = false;
  }
  buildGraph();
};
const expandAllTemplates = (on) => {
  if (on) {
    if (!showLineas.value) {
      showLineas.value = true;
      expandedLineaIds.value = procesosConLineas();
    }
    expandedTemplateIds.value = new Set((rawGraph.value.lineas || []).map((l) => String(l.id)));
  } else {
    expandedTemplateIds.value = new Set();
  }
  buildGraph();
};

// Solo los ids numéricos son procesos (las líneas usan "l-<id>", los entregables "t-<id>").
const isProcessId = (id) => /^\d+$/.test(String(id));

const setFeedback = (kind, message) => {
  feedback.value = { kind, message };
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { feedback.value = { kind: "", message: "" }; }, 4000);
};

const dimsOf = (n) => {
  if (n.type === "linea") return { width: LINEA_W, height: LINEA_H };
  if (n.type === "template") return { width: TEMPLATE_W, height: TEMPLATE_H };
  return { width: NODE_W, height: NODE_H };
};
const layout = (rawNodes, rawEdges) => {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "TB", nodesep: 45, ranksep: 75 });
  g.setDefaultEdgeLabel(() => ({}));
  rawNodes.forEach((n) => g.setNode(n.id, dimsOf(n)));
  // La sucesión no entra en el reparto: es una relación entre hermanas, y meterla bajaría a la
  // sucesora un piso por debajo de su antecesora como si colgara de ella.
  rawEdges.filter((e) => e.type !== "smoothstep").forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  return rawNodes.map((n) => {
    const p = g.node(n.id);
    const { width, height } = dimsOf(n);
    return { ...n, position: { x: p.x - width / 2, y: p.y - height / 2 } };
  });
};

const buildGraph = () => {
  const hidden = hiddenByCollapse.value;
  // Si lo enfocado ya no está —se eliminó—, se vuelve al mapa entero.
  const existeLoEnfocado = enfocado.value && (enfocado.value.startsWith("l-")
    ? Boolean(lineaEnfocada.value)
    : (rawGraph.value.nodes || []).some((p) => String(p.id) === enfocado.value));
  if (enfocado.value && !existeLoEnfocado) pilaDeEnfoque.value = [];
  const rama = ramaEnfocada.value;
  const soloLinea = lineaEnfocada.value;
  // Con una línea enfocada no se pinta ningún proceso: sólo ella y lo suyo.
  const apiNodes = soloLinea ? [] : (rawGraph.value.nodes || []).filter(
    (p) => estadosVisibles.value.has(p.estado) && !hidden.has(String(p.id)) && (!rama || rama.has(String(p.id)))
  );
  const visibleIds = new Set(apiNodes.map((p) => String(p.id)));
  // Cuántos subprocesos tiene cada uno ENTRE LOS QUE SE ESTÁN ENSEÑANDO por estado: es lo que
  // anuncia su pestaña, y no puede prometer nodos que el filtro esconde.
  const estadoDe = new Map((rawGraph.value.nodes || []).map((p) => [String(p.id), p.estado]));
  const cuantosHijos = (id) =>
    (childrenMap.value.get(String(id)) || []).filter((hijo) => estadosVisibles.value.has(estadoDe.get(hijo))).length;
  const rawNodes = apiNodes.map((p) => ({
    id: String(p.id),
    type: "process",
    position: { x: 0, y: 0 },
    data: {
      ...p,
      editable: props.editable,
      onAddChild,
      onAddLinea: nuevaLinea,
      onToggleCollapse: toggleCollapse,
      onFocus: enfocar,
      onUnfocus: volverDelEnfoque,
      onUnfocusAll: quitarElEnfoque,
      focused: enfocado.value === String(p.id),
      focusDepth: pilaDeEnfoque.value.length,
      hasChildren: childrenMap.value.has(String(p.id)),
      childrenCount: cuantosHijos(p.id),
      observaciones: observacionesDe(p),
      onOpenIssues: abrirObservaciones,
      collapsed: collapsedIds.value.has(String(p.id)),
      lineas: coberturaDeLineas(lineasPorProceso.value.get(String(p.id)) || []),
      lineasExpanded: expandedLineaIds.value.has(String(p.id)),
      onToggleLineas: toggleLineas,
      highlighted: highlightId.value === String(p.id)
    }
  }));
  const rawEdges = (rawGraph.value.edges || [])
    .filter((e) => visibleIds.has(String(e.parent_process_id)) && visibleIds.has(String(e.child_process_id)))
    .map((e) => ({
      id: e.id,
      type: "process",
      source: String(e.parent_process_id),
      // Cada clase de hijo sale de su mitad del pie: los subprocesos, de «sub»; las líneas, de «lin».
      sourceHandle: "sub",
      target: String(e.child_process_id),
      updatable: props.editable,
      markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLOR },
      style: { stroke: EDGE_COLOR, strokeWidth: 1.6 },
      data: {
        childProcessId: e.child_process_id,
        editable: props.editable,
        onDelete: openDeleteEdge
      }
    }));
  // EL NIVEL DE LAS LÍNEAS: por cada proceso visible y desplegado, sus líneas como nodos hijos con
  // una arista punteada proceso→línea. Con una línea enfocada, sólo ella —su proceso no se pinta—.
  const duenos = soloLinea ? [String(soloLinea.process_id)] : apiNodes.map((p) => String(p.id));
  const lineasVisibles = new Set();
  duenos.forEach((pid) => {
    if (!soloLinea && !expandedLineaIds.value.has(pid)) return;
    (lineasPorProceso.value.get(pid) || []).forEach((linea) => {
      if (soloLinea && linea.id !== soloLinea.id) return;
      if (!soloLinea && !showRetiradas.value && lineaRetirada(linea)) return;
      const lid = String(linea.id);
      const entregables = entregablesPorLinea.value.get(lid) || [];
      lineasVisibles.add(Number(linea.id));
      rawNodes.push({
        id: `l-${linea.id}`,
        type: "linea",
        position: { x: 0, y: 0 },
        data: {
          ...linea,
          editable: props.editable,
          entregablesCount: entregables.length,
          entregablesExpanded: expandedTemplateIds.value.has(lid),
          onToggleEntregables: toggleTemplates,
          // El «+» agrega un entregable; la pastilla del borrador sólo lo abre.
          onAgregarEntregable: (id) => abrirLinea(id, "siguiente", { agregar: true }),
          onBorrador: (id) => abrirLinea(id, "siguiente"),
          onFocus: enfocar,
          onUnfocus: volverDelEnfoque,
          onUnfocusAll: quitarElEnfoque,
          focused: enfocado.value === `l-${linea.id}`,
          focusDepth: pilaDeEnfoque.value.length,
          highlighted: false
        }
      });
      if (!soloLinea) rawEdges.push({
        id: `pl-${pid}-${linea.id}`,
        type: "process",
        source: pid,
        sourceHandle: "lin",
        target: `l-${linea.id}`,
        updatable: false,
        markerEnd: { type: MarkerType.ArrowClosed, color: LINEA_EDGE_COLOR },
        style: { stroke: LINEA_EDGE_COLOR, strokeWidth: 1.2, strokeDasharray: "4 3" },
        data: { editable: false }
      });
      // Tercer nivel: los entregables de la versión que la línea muestra, si está desplegada.
      if (!expandedTemplateIds.value.has(lid)) return;
      const estadoDeLaVersion = linea.vigente ? "active" : "draft";
      entregables.forEach((tpl) => {
        rawNodes.push({
          id: `t-${tpl.id}`,
          type: "template",
          position: { x: 0, y: 0 },
          data: {
            ...tpl,
            editable: props.editable,
            parentConfigStatus: estadoDeLaVersion,
            onClone: cloneTemplate,
            highlighted: false
          }
        });
        rawEdges.push({
          id: `lt-${linea.id}-${tpl.id}`,
          type: "process",
          source: `l-${linea.id}`,
          sourceHandle: "ent",
          target: `t-${tpl.id}`,
          updatable: false,
          markerEnd: { type: MarkerType.ArrowClosed, color: TEMPLATE_EDGE_COLOR },
          style: { stroke: TEMPLATE_EDGE_COLOR, strokeWidth: 1.2, strokeDasharray: "3 3" },
          data: { editable: false }
        });
      });
    });
  });
  // LA SUCESIÓN ENTRE LÍNEAS (`linea_anterior_id`), como arista distinta: por debajo de la fila,
  // de esquina a esquina, con otro trazo y su rótulo. Sólo entre dos líneas que se ven; la que no cabe se lee en el modal.
  if (showSucesion.value) {
    // Una línea que se parte tiene varias sucesoras: cada flecha baja un poco más que la anterior,
    // para que no compartan tramo ni se tapen el rótulo.
    const yaSalieron = new Map();
    aristasDeSucesion(rawGraph.value.lineas || [], lineasVisibles).forEach((arista) => {
      const turno = yaSalieron.get(arista.desde) || 0;
      yaSalieron.set(arista.desde, turno + 1);
      rawEdges.push({
        id: arista.id,
        type: "smoothstep",
        pathOptions: { offset: 18 + turno * 16, borderRadius: 6 },
        source: `l-${arista.desde}`,
        sourceHandle: "suc",
        target: `l-${arista.hasta}`,
        targetHandle: "ant",
        updatable: false,
        selectable: false,
        label: "la sucede",
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
        labelStyle: { fill: "var(--color-icon)", fontSize: "10px", fontWeight: 600 },
        labelBgStyle: { fill: "var(--color-white)" },
        markerEnd: { type: MarkerType.ArrowClosed, color: SUCESION_EDGE_COLOR },
        style: { stroke: SUCESION_EDGE_COLOR, strokeWidth: 1.4, strokeDasharray: "8 4" },
        data: { editable: false }
      });
    });
  }
  nodes.value = rawNodes.length ? layout(rawNodes, rawEdges) : [];
  edges.value = rawEdges;
};

let procesosVistosConLineas = new Set();
const loadGraph = async () => {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await adminSqlService.getProcessGraph();
    rawGraph.value = {
      nodes: data.nodes || [],
      edges: data.edges || [],
      lineas: data.lineas || [],
      templates: data.templates || []
    };
    // La primera vez, las líneas de todos los procesos salen desplegadas; después manda lo que la
    // persona haya recogido, más los procesos que estrenen línea.
    const conLineas = procesosConLineas();
    if (showLineas.value) {
      const nuevos = [...conLineas].filter((pid) => !procesosVistosConLineas.has(pid));
      if (nuevos.length) expandedLineaIds.value = new Set([...expandedLineaIds.value, ...nuevos]);
    }
    procesosVistosConLineas = conLineas;
    buildGraph();
  } catch (e) {
    error.value = e?.response?.data?.message || "No se pudo cargar el mapa de procesos.";
  } finally {
    loading.value = false;
  }
};

const rawProcessById = (processId) =>
  (rawGraph.value.nodes || []).find((p) => String(p.id) === String(processId)) || null;

// Clic en un nodo → su modal con pestañas: el del proceso, el de la línea o el del entregable.
const onNodeClick = ({ node }) => {
  if (!node?.data) return;
  if (node.type === "linea") {
    abrirLinea(node.data.id);
    return;
  }
  if (node.type === "template") {
    openTemplateFromNode(node.data);
    return;
  }
  openProcessDetail(node.data.id);
};
// LAS OBSERVACIONES DE UN PROCESO: lo que le falta. Son lo que cuenta el aviso de la esquina de su
// nodo, y cada una dice en qué pestaña de su modal se resuelve. Para añadir otra, otra entrada aquí.
const observacionesDe = (p) => {
  const lista = [];
  const actos = Number(p.actos_sin_documento) || 0;
  if (actos) {
    lista.push({
      clave: "actos_sin_documento",
      titulo: `${actos} ${actos === 1 ? "acto" : "actos"} sin documento`,
      detalle: actos === 1
        ? "Un acto que ordenó algo de este proceso está registrado, pero su documento todavía no. Si vino de fuera, adjúntale el PDF."
        : "Hay actos que ordenaron algo de este proceso cuyo documento todavía no está. A los que vinieron de fuera, adjúntales el PDF.",
      pestana: "actos",
      accion: "Ir a sus actos"
    });
  }
  return lista;
};
const observacionesAbiertas = ref(null);
const abrirObservaciones = (processId) => {
  const p = rawProcessById(processId);
  if (p) observacionesAbiertas.value = { id: p.id, name: p.name, lista: observacionesDe(p) };
};
const resolverObservacion = (observacion) => {
  const id = observacionesAbiertas.value?.id;
  observacionesAbiertas.value = null;
  if (id) openProcessDetail(id, observacion.pestana);
};

// --- El modal de la línea: quién debe y dónde, su versión vigente, la siguiente y las anteriores ---
// Aquí sólo vive qué línea está abierta y en qué pestaña; el modal se lee y se escribe solo.
const lineaAbierta = ref(null);
// Adónde volver al cerrar lo que se abrió DESDE la línea (un modal a la vez).
const lineaDeVuelta = ref(null);
const abrirLinea = (lineaId, pestana = "linea", { agregar = false } = {}) => {
  closeDetail();
  templateDetail.value = null;
  lineaAbierta.value = { id: Number(lineaId), pestana, agregar };
};
const cerrarLinea = () => { lineaAbierta.value = null; };
const salirDeLaLinea = (pestana) => {
  lineaDeVuelta.value = lineaAbierta.value ? { id: lineaAbierta.value.id, pestana } : null;
  lineaAbierta.value = null;
};
const volverALaLinea = () => {
  const vuelta = lineaDeVuelta.value;
  lineaDeVuelta.value = null;
  if (vuelta) lineaAbierta.value = vuelta;
};
const lineasDelProceso = computed(() => lineasPorProceso.value.get(String(detailProcess.value?.id)) || []);
const estadoDeVersion = (estado) => ({ active: "Vigente", draft: "Borrador", retired: "Retirada" }[String(estado)] || "");

// Lo que sale del modal de la línea hacia otra pantalla: se cierra y, al volver, se reabre donde estaba.
const abrirEntregableDeLaLinea = ({ vinculo, version, linea, pestana }) => {
  salirDeLaLinea(pestana);
  abrirElEntregable({
    template_code: vinculo.template_code,
    display_name: vinculo.display_name,
    edicion_id: vinculo.edicion_id,
    definition_id: version.id,
    configName: `${linea.nombre} · v${version.definition_version}`,
    configStatus: version.status
  });
};
const lanzarDesdeLaLinea = ({ linea, version }) => {
  salirDeLaLinea("vigente");
  emit("launch-config", {
    lineaId: linea.id,
    definition: { definition_id: version.id, definition_name: `${linea.nombre} · ${version.definition_version}` }
  });
};
const crearPlantillaDesdeLaLinea = ({ definitionId }) => {
  salirDeLaLinea("siguiente");
  emit("create-template", { definitionId, lineaId: lineaDeVuelta.value?.id });
};

// --- Una línea nueva, desde el «+» del proceso o desde su pestaña «Líneas» ---
// Es el mismo plano y la misma creación que usa el asistente de procesos; aquí sólo se le dice de
// qué proceso nace y qué hacer después: abrirla en «Versión siguiente», que es lo que le falta.
const lineaNueva = useProcessWizard();
const procesoDeLaLineaNueva = ref("");
const nuevaLinea = async (processId) => {
  if (!props.editable) return;
  closeDetail();
  procesoDeLaLineaNueva.value = processId ? String(processId) : "";
  await lineaNueva.loadProcessOptions();
  lineaNueva.abrirLineaModal();
};
const crearLineaNueva = async (form) => {
  const id = await lineaNueva.crearLinea(form);
  if (!id) return;
  setFeedback("success", "Línea creada.");
  await loadGraph();
  abrirLinea(id, "siguiente");
};

// Clic en un entregable → abre su MODAL, con las ediciones de esa plantilla en una pestaña. Desde ahí
// se ve el linaje (borrador/publicada/retirada), se abre cada edición (editar/ver) y se versiona.
const openTemplateFromNode = (tpl) => {
  if (!tpl?.template_code) return;
  const linea = (rawGraph.value.lineas || []).find((l) => Number(l.id) === Number(tpl.linea_id)) || null;
  const esLaVigente = Number(linea?.vigente?.id) === Number(tpl.definition_id);
  const version = esLaVigente ? linea?.vigente : linea?.borrador;
  abrirElEntregable({
    ...tpl,
    configName: linea ? `${linea.nombre} · v${version?.definition_version || ""}` : "",
    configStatus: esLaVigente ? "active" : "draft"
  });
};
const abrirElEntregable = (tpl) => {
  closeDetail();
  lineaAbierta.value = null;
  templateTab.value = "datos";
  templateDetail.value = {
    open: true,
    loading: true,
    templateCode: tpl.template_code,
    displayName: tpl.display_name,
    definitionId: tpl.definition_id,
    pinnedArtifactId: tpl.edicion_id,
    configName: tpl.configName || "",
    configStatus: tpl.configStatus || "",
    versions: []
  };
  loadTemplateVersions();
};

// --- El modal del entregable: sus datos y sus ediciones ---
const templateDetail = ref(null);
const templateTab = ref("datos");
const PESTANAS_DEL_ENTREGABLE = [
  { id: "datos", rotulo: "Datos", icono: IconId },
  { id: "ediciones", rotulo: "Ediciones", icono: IconVersions }
];
// La versión que la configuración tiene vinculada, de entre las del linaje.
const versionVinculada = computed(() => {
  const td = templateDetail.value;
  return td?.versions?.find((v) => String(v.id) === String(td.pinnedArtifactId)) || null;
});
const loadTemplateVersions = async () => {
  const code = templateDetail.value?.templateCode;
  if (!code) return;
  templateDetail.value.loading = true;
  try {
    const { data } = await adminSqlService.getTemplateVersions(code);
    if (templateDetail.value) templateDetail.value.versions = Array.isArray(data) ? data : (data?.rows || data?.data || []);
  } catch {
    if (templateDetail.value) templateDetail.value.versions = [];
  } finally {
    if (templateDetail.value) templateDetail.value.loading = false;
  }
};
// Cerrar el entregable devuelve a la línea desde la que se abrió, si se abrió desde una.
const closeTemplateVersions = () => {
  templateDetail.value = null;
  volverALaLinea();
};
// Lo que sale del entregable hacia otra pantalla ya no vuelve a la línea: la abre el padre al acabar.
const salirDelEntregable = () => {
  templateDetail.value = null;
  lineaDeVuelta.value = null;
};
// Abrir una versión concreta en el editor (borrador = editable, publicada/retirada = solo lectura).
const openVersionFromDrawer = (v) => {
  if (!v?.id) return;
  const definitionId = templateDetail.value?.definitionId;
  salirDelEntregable();
  emit("open-template-editor", { templateArtifactId: v.id, definitionId });
};
const versionFromDrawer = () => {
  const td = templateDetail.value;
  if (!td) return;
  salirDelEntregable();
  emit("version-template", { templateArtifactId: td.pinnedArtifactId, displayName: td.displayName, templateCode: td.templateCode });
};
// ⚠️ EL ÚNICO PUNTO DE ENTRADA a «actualizar la plantilla y la línea» (la actualización guiada:
// edición nueva + versión nueva de la línea, publicadas y activadas juntas). Estaba también en el
// nodo del entregable; hoy sólo lo dispara el botón del pie de este modal.
const actualizarPlantillaYLinea = () => {
  const td = templateDetail.value;
  if (!td) return;
  salirDelEntregable();
  emit("guided-update-template", { definitionId: td.definitionId, templateArtifactId: td.pinnedArtifactId, displayName: td.displayName, templateCode: td.templateCode });
};
// ⚠️ EL ÚNICO PUNTO DE ENTRADA a «usar esta edición» en la línea: lo dispara el botón de cada fila
// de la pestaña «Ediciones». Sobre un borrador lo re-apunta; sobre la versión vigente no la toca:
// prepara la versión siguiente de la línea con esa edición, que rige cuando se active.
const useVersionInConfig = async (v) => {
  const td = templateDetail.value;
  if (!td?.definitionId || !v?.id) return;
  try {
    const { data } = await adminSqlService.useTemplateVersionInConfig(td.definitionId, v.id);
    emit("notify", { kind: "success", title: "Edición aplicada", message: avisoDeEdicionAplicada(data, v) });
    await loadGraph();
    await loadTemplateVersions();
    if (data?.mode === "draft" && templateDetail.value) {
      templateDetail.value.pinnedArtifactId = v.id;
    }
  } catch (err) {
    emit("notify", { kind: "error", title: "No se pudo aplicar la edición", message: err?.response?.data?.message || "No se pudo usar la edición en la línea." });
  }
};
// El aviso lo redacta la pantalla: el del servidor habla de «la configuración».
const avisoDeEdicionAplicada = (data, v) => (data?.mode === "draft"
  ? `El borrador de la línea ya usa la edición v${v.storage_version}.`
  : `La versión siguiente de la línea quedó preparada con la edición v${v.storage_version}. Actívala desde la línea para que rija.`);
const versionStateLabel = (s) => ({ draft: "Borrador", published: "Publicada", retired: "Retirada" }[String(s)] || String(s || ""));
// Señal de salud: la versión de la línea usa una edición NO publicada de este entregable. No alarma el caso normal
// "config borrador + versión borrador" (se publica al activar). Sí avisa retiradas y activas no publicadas.
const drawerHealthWarning = computed(() => {
  const td = templateDetail.value;
  if (!td || !Array.isArray(td.versions)) return null;
  const pinned = td.versions.find((v) => String(v.id) === String(td.pinnedArtifactId));
  if (!pinned || pinned.lifecycle_state === "published") return null;
  if (td.configStatus === "draft" && pinned.lifecycle_state === "draft") return null;
  const publishedVersion = td.versions.find((v) => v.lifecycle_state === "published") || null;
  return { pinnedLabel: versionStateLabel(pinned.lifecycle_state).toLowerCase(), publishedVersion };
});
const formatVersionDate = (value) => formatearFecha(value, "estiloMedio", { vacio: "" });

// --- Acciones desde el nodo del entregable (un modal a la vez) ---
// Entregable: crear uno nuevo a partir del actual (clona nombre/generador/campos/flujos en modo creación).
const cloneTemplate = (tpl) => {
  if (!tpl?.edicion_id) return;
  closeDetail();
  emit("clone-template", { templateArtifactId: tpl.edicion_id, definitionId: tpl.definition_id });
};
// Opciones de proceso padre (todos menos el que se está editando; el backend bloquea ciclos).
const parentOptions = computed(() =>
  (rawGraph.value.nodes || [])
    .filter((p) => String(p.id) !== String(detailProcess.value?.id))
    .map((p) => ({ id: p.id, name: p.name, estado: p.estado }))
);

// Entre quiénes se elige el sucesor de un proceso que termina: los que tienen alguna vida —uno en
// borrador no puede suceder a nadie—.
const candidatosASuceder = computed(() =>
  (rawGraph.value.nodes || [])
    .filter((p) => p.estado && p.estado !== "borrador")
    .map((p) => ({ id: p.id, etiqueta: p.name }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"))
);

const saveProcessEdit = async () => {
  const ep = detailProcess.value;
  if (!props.editable || !ep?.id || !editForm.value.name.trim()) return;
  savingEdit.value = true;
  modalError.value = "";
  try {
    await adminSqlService.update(
      "processes",
      { id: ep.id },
      {
        name: editForm.value.name.trim(),
        slug: editForm.value.slug.trim()
      }
    );
    const current = rawProcessById(ep.id);
    const nextParent = editForm.value.parent_id ? Number(editForm.value.parent_id) : null;
    if (Number(current?.parent_id || 0) !== Number(nextParent || 0)) {
      // Si se cancela el «desde cuándo», los datos ya se guardaron pero el modal no se cierra.
      if (!(await cambiarPadre(ep.id, nextParent))) {
        await loadGraph();
        return;
      }
    }
    // Al guardar bien se cierra: el aviso de éxito va en la página, que vuelve a estar a la vista.
    setFeedback("success", "Proceso actualizado.");
    detailProcess.value = null;
    await loadGraph();
  } catch (e) {
    modalError.value = e?.response?.data?.message || "No se pudo actualizar el proceso.";
  } finally {
    savingEdit.value = false;
  }
};

const openProcessDetail = async (processId, tab = "datos") => {
  const p = rawProcessById(processId);
  detailProcess.value = p
    ? { id: p.id, name: p.name, slug: p.slug, parent_id: p.parent_id, estado: p.estado }
    : { id: processId, name: "" };
  editForm.value = {
    name: p?.name || "",
    slug: p?.slug || "",
    parent_id: p?.parent_id ? String(p.parent_id) : ""
  };
  // La pestaña «Vigencia» se prepara ya con lo que trae el grafo, y se afina cuando llega el detalle.
  vigencia.prepararVida(p, []);
  modalError.value = "";
  if (props.editable) vigencia.cargarActos();
  detailTab.value = tab;
  detailLoading.value = true;
  try {
    const { data } = await adminSqlService.getProcessDetail(processId);
    detailProcess.value = data.process || detailProcess.value;
    vigencia.prepararVida(detailProcess.value, data.vigencias || [], data.antecesores || []);
    detailChildren.value = data.children || [];
    detailActos.value = data.actos || [];
    detailRuns.value = data.runs || [];
  } catch (e) {
    setFeedback("error", e?.response?.data?.message || "No se pudo cargar el detalle del proceso.");
    detailProcess.value = null;
  } finally {
    detailLoading.value = false;
  }
};
const closeDetail = () => { detailProcess.value = null; };

// Guarda la vida que enseña la pestaña «Vigencia»: abre una nueva (poner en vigor o reactivar) o
// modifica la que está en curso (moverle las fechas, ponerle fin). Las reglas las impone la base,
// y lo que rechace se dice dentro del modal.
const saveVida = async () => {
  const proceso = detailProcess.value;
  if (!props.editable || !proceso?.id || !vigencia.sePuedeGuardar.value) return;
  savingEdit.value = true;
  modalError.value = "";
  try {
    await vigencia.guardarVida(proceso.id);
    setFeedback("success", "Vigencia actualizada.");
    detailProcess.value = null;
    await loadGraph();
  } catch (e) {
    modalError.value = e?.response?.data?.message || "No se pudo guardar la vigencia.";
  } finally {
    savingEdit.value = false;
  }
};

// Descarta la vida programada del proceso: aún no ha empezado, así que se borra entera.
const descartarVida = async () => {
  if (!props.editable || !vigencia.sePuedeDescartar.value) return;
  savingEdit.value = true;
  modalError.value = "";
  try {
    await vigencia.descartarVida();
    setFeedback("success", "Vida programada descartada.");
    detailProcess.value = null;
    await loadGraph();
  } catch (e) {
    modalError.value = e?.response?.data?.message || "No se pudo descartar la vida.";
  } finally {
    savingEdit.value = false;
  }
};

const addChildFromModal = () => {
  if (!detailProcess.value?.id) return;
  openCreateProcess("child", detailProcess.value.id, detailProcess.value.name);
};
const detachChild = async (childId) => {
  try {
    if (!(await cambiarPadre(childId, null))) return;
    setFeedback("success", "Sub-proceso desvinculado.");
    await loadGraph();
    if (detailProcess.value?.id) await openProcessDetail(detailProcess.value.id, "subprocesos");
  } catch (e) {
    setFeedback("error", e?.response?.data?.message || "No se pudo desvincular el sub-proceso.");
  }
};


const openCreateProcess = (mode, parentProcessId, anchorName) => {
  if (!props.editable) return;
  createForm.value = { name: "", slug: "" };
  createContext.value = { mode, parentProcessId: parentProcessId || null, anchorName: anchorName || "" };
};
const onAddChild = (processId) => {
  openCreateProcess("child", processId, nodeNameById.value.get(String(processId)));
};
const createDialogTitle = computed(() => (createContext.value?.mode === "child" ? "Agregar sub-proceso" : "Agregar proceso"));
const createDialogHint = computed(() => {
  const ctx = createContext.value;
  if (!ctx) return "";
  if (ctx.mode === "child") return `Se creará como sub-proceso de "${ctx.anchorName}".`;
  return "Se creará como proceso raíz (sin padre).";
});

const confirmCreateProcess = async () => {
  const ctx = createContext.value;
  const form = createForm.value;
  if (!ctx || !form.name.trim()) return;
  try {
    await adminSqlService.createProcessWithParent({
      name: form.name.trim(),
      slug: form.slug.trim() || undefined,
      parent_id: ctx.parentProcessId || null
    });
    createContext.value = null;
    setFeedback("success", "Proceso creado.");
    await loadGraph();
    if (detailProcess.value?.id) await openProcessDetail(detailProcess.value.id, "subprocesos");
  } catch (e) {
    setFeedback("error", e?.response?.data?.message || "No se pudo crear el proceso.");
  }
};

// CAMBIAR DE PADRE, por cualquiera de los cinco caminos (frente 27, D-04). Si la relación que el
// proceso tiene ya rige, pregunta desde cuándo; si es un borrador, la cambia sin más. Devuelve
// `false` si se canceló.
const moverProceso = useMoverNodo({
  mover: (hijoId, padreId, extras) => adminSqlService.setProcessParent(Number(hijoId), padreId ? Number(padreId) : null, extras),
  // Corregir arregla la relación de hoy en su sitio, con motivo: le cambia el padre, o —si lo que
  // se pidió fue quitarla— la cierra ese día con origen «corrección». No la borra.
  corregir: ({ aristaId, padreId, hasta, motivo }) =>
    adminSqlService.corregirEstructura({
      tabla: "process_relations",
      id: aristaId,
      cambios: padreId ? { parent_process_id: Number(padreId) } : { vigente_hasta: hasta, fin_origen: "correccion" },
      motivo
    }),
  puedeCorregir: vigencia.puedeCorregir
});
// El cambio de padre que ya tiene fecha, dicho en el modal del proceso: lo que se ve es el padre de hoy.
const cambioProgramado = computed(() => {
  const p = rawProcessById(detailProcess.value?.id);
  if (!p) return "";
  return fraseDelCambioProgramado({
    estado: p.relacion_estado,
    hasta: p.relacion_hasta,
    proximoPadre: p.proximo_padre_id ? nodeNameById.value.get(String(p.proximo_padre_id)) || "" : "",
    proximoDesde: p.proximo_padre_desde
  });
});
const cambiarPadre = (hijoId, padreId) => {
  const hijo = rawProcessById(hijoId);
  if (!vigencia.actoOptions.value.length) vigencia.cargarActos();
  return moverProceso.pedir({
    hijoId: Number(hijoId),
    padreId: padreId ? Number(padreId) : null,
    hijoNombre: hijo?.name || "",
    padreNombre: padreId ? nodeNameById.value.get(String(padreId)) || "" : "",
    estadoDeLaArista: hijo?.relacion_estado,
    estadoDelNodo: hijo?.estado,
    aristaId: hijo?.relacion_id
  });
};

// Conectar source→target = anidar target bajo source (su padre pasa a ser source).
const onConnect = async ({ source, target }) => {
  if (!props.editable || !source || !target || source === target) return;
  // Solo se anidan procesos entre sí (ignora arrastres hacia/desde nodos de configuración).
  if (!isProcessId(source) || !isProcessId(target)) return;
  try {
    if (!(await cambiarPadre(target, source))) return;
    setFeedback("success", "Proceso anidado.");
    await loadGraph();
  } catch (e) {
    setFeedback("error", e?.response?.data?.message || "No se pudo anidar el proceso.");
    await loadGraph();
  }
};

const findEdgeById = (edgeId) => edges.value.find((e) => e.id === edgeId) || null;
const openDeleteEdge = (edgeId) => {
  if (!props.editable) return;
  selectedEdge.value = findEdgeById(edgeId);
};
const confirmDeleteEdge = async () => {
  const edge = selectedEdge.value;
  selectedEdge.value = null;
  const childId = edge?.data?.childProcessId;
  if (!childId) return;
  try {
    if (!(await cambiarPadre(childId, null))) return;
    setFeedback("success", "Proceso desvinculado.");
    await loadGraph();
  } catch (e) {
    setFeedback("error", e?.response?.data?.message || "No se pudo desvincular el proceso.");
  }
};

// Reparentar arrastrando el extremo de la arista a otro nodo padre.
const onEdgeUpdate = async ({ edge, connection }) => {
  if (!props.editable) return;
  const childId = edge?.data?.childProcessId;
  const source = connection?.source;
  const target = connection?.target;
  if (!childId || !source || !target || source === target) return;
  if (!isProcessId(source) || !isProcessId(target)) return;
  try {
    if (!(await cambiarPadre(target, source))) {
      await loadGraph();
      return;
    }
    setFeedback("success", "Relación reasignada.");
    await loadGraph();
  } catch (e) {
    setFeedback("error", e?.response?.data?.message || "No se pudo reasignar la relación.");
    await loadGraph();
  }
};

// Las dos capas de la lista «Mostrar»: despliegan o recogen todos a la vez.
const toggleLineasView = () => {
  showLineas.value = !showLineas.value;
  expandAllLineas(showLineas.value);
};
const toggleTemplatesView = () => {
  showTemplates.value = !showTemplates.value;
  expandAllTemplates(showTemplates.value);
};

const graphCanvas = ref(null);
const { conGrilla, alternarGrilla } = useGrillaDelMapa();
const { alto: altoDelLienzo } = useAltoDelLienzo(graphCanvas);

const exportPng = async () => {
  // Acotado a la raiz propia (no document.*), y esto es CARGA ESTRUCTURAL, no estilo: ProcessGraph y
  // UnitGraph comparten la clase `.graph-canvas`, asi que un querySelector global exportaria el grafo
  // equivocado en cuanto los dos esten montados. El ref es lo que los distingue; no lo cambies por
  // una busqueda por clase.
  const root = graphCanvas.value;
  const target = root?.querySelector(".vue-flow") || root?.querySelector(".vue-flow__viewport");
  if (!target) {
    setFeedback("error", "No se encontró el lienzo para exportar.");
    return;
  }
  exporting.value = true;
  try {
    // toBlob es más robusto que un data-URL grande. Reintento sin incrustar fuentes: la incrustación de
    // webfonts (fetch) es la causa más común de fallo de html-to-image (CORS/caché), normalmente en la 1ª vez.
          /* ⚠️ ESTE BLANCO NO PUEDE SER UN TOKEN, Y NO ES UN OLVIDO DE F8 (2026-08-20).
         `html-to-image` pinta el PNG sobre un lienzo y necesita un COLOR RESUELTO: un
         `var(--color-white)` aqui llegaria como cadena sin resolver y el fondo saldria
         transparente. Es el mismo motivo por el que un color de canvas nunca es CSS.
         Los otros once colores de este grafo si salieron a `tokens.css`. */
      const opts = { backgroundColor: "#ffffff", pixelRatio: 2, cacheBust: true };
    let blob = null;
    try {
      blob = await toBlob(target, opts);
    } catch {
      blob = await toBlob(target, { ...opts, skipFonts: true });
    }
    if (!blob) {
      throw new Error("el lienzo no devolvió imagen");
    }
    guardarBlob(blob, "mapa-procesos.png");
    setFeedback("success", "Mapa de procesos exportado.");
  } catch (e) {
    setFeedback("error", `No se pudo exportar la imagen: ${e?.message || e}`);
  } finally {
    exporting.value = false;
  }
};

watch(estadosVisibles, buildGraph);
onMounted(loadGraph);

defineExpose({
  reloadGraph: loadGraph,
  openDetail: openProcessDetail,
  // Tras cerrar un modal del padre (lanzar, el editor de una plantilla): se vuelve a leer el mapa y
  // se reabre la línea desde la que se salió, en su pestaña.
  reopenLinea: async () => {
    await loadGraph();
    volverALaLinea();
  }
});
</script>
