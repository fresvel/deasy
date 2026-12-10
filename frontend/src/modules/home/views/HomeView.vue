<template>
  <AppWorkspaceShell
    :photo="userPhoto"
    :username="userFullName"
  >
    <template #header>
      <AppContextHeader :title="homeContextTitle" :subtitle="homeContextSubtitle" />
    </template>

        <!-- «MIS PROCESOS» (2026-12-04): un solo tablero con todo lo de la persona. Antes eran
             pestañas de unidad, dentro pestañas de cargo y dentro un selector de procesos; con
             cargos simbólicos que se combinan (coordinador de dos carreras y docente en las dos)
             había que abrir seis pestañas para saber qué tocaba. Ahora la relación con el
             entregable va en tres pestañas, unidad y cargo son filtros independientes y el
             tablero reparte por lo que toca hacer. La lógica está en tableroMisProcesos.js. -->
        <template v-if="showProcessesPanel">
          <!-- SIN CABECERA DE PORTADA (dueño, 2026-12-04): el tablero es una pantalla de trabajo y el
               título ya lo dice la barra superior. Sus dos botones van junto a los filtros. -->
          <!-- SIN PESTAÑAS DE RELACIÓN NI «NUEVA TAREA» (D-55, F36.P3.T3): el tablero es de lo
               periódico. Los encargos y lo de un proceso permanente están en «Bandejas», y ahí se crean. -->
          <div class="deasy-filter-shell deasy-filter-shell--fija">
            <div class="deasy-filter-grid">
              <FiltroMultiple
                v-model="filtroUnidades"
                etiqueta="Unidad"
                todas="Todas las unidades"
                :opciones="tablero.opcionesUnidad"
              />
              <FiltroMultiple
                v-model="filtroCargos"
                etiqueta="Cargo"
                todas="Todos los cargos"
                :opciones="tablero.opcionesCargo"
              />
              <label class="deasy-filter-field">
                <span class="sr-only">Carriles</span>
                <select v-model="carrilesDelTablero" class="deasy-control" aria-label="Carriles">
                  <option v-for="opcion in CARRILES" :key="opcion.clave" :value="opcion.clave">{{ opcion.titulo }}</option>
                </select>
              </label>
              <label class="deasy-filter-field">
                <span class="sr-only">Año</span>
                <select v-model="taskListFilters.year" class="deasy-control">
                  <option value="all">Año</option>
                  <option v-for="option in taskFilterYears" :key="option" :value="option">{{ option }}</option>
                </select>
              </label>
              <!-- Limpiar, junto a los filtros que limpia, y volver. El recuento
                   «Entregables visibles» salió (dueño, 2026-12-04): ya lo dicen las pestañas y las
                   columnas. -->
              <div class="deasy-filter-actions xl:col-span-2">
                <AppButton variant="neutral-outline" icon-only @click="limpiarFiltrosDelTablero" title="Limpiar filtros" aria-label="Limpiar filtros"><font-awesome-icon icon="times" /></AppButton>
                <AppBackButton @click="cerrarMisProcesos" />
              </div>
            </div>
          </div>

          <section v-if="processPanelLoading" class="bg-blue-light-50 border border-blue-light-100 text-info rounded-2xl p-5 font-semibold text-sm animate-pulse">
            Cargando tus entregables...
          </section>
          <AppAlert v-else-if="processPanelError">
            {{ processPanelError }}
          </AppAlert>
          <template v-else>
            <AppAlert v-if="processActionMessage" :variant="processActionMessage.type === 'error' ? 'danger' : 'success'">
              {{ processActionMessage.text }}
            </AppAlert>
            <!-- LAS OBLIGACIONES DE VARIAS ENTREGAS (D-48, F36.P2.T3): las que la persona puede emitir,
                 tengan cero o n entregas, con «Nueva entrega». Con cero es lo único que las enseña. -->
            <ObligacionesMultiples :filas="obligacionesMultiples" @nueva="nuevaEntregaDeLaObligacion" />
            <AppEmpty v-if="!tablero.total && !obligacionesMultiples.length" class="deasy-empty--lg" :title="mensajeDeTableroVacio" />
            <TableroDeEntregables
              v-else-if="tablero.total"
              :columnas="COLUMNAS"
              :carriles="tablero.carriles"
              :por-columna="tablero.porColumna"
              v-bind="deliverableGridProps"
              v-on="deliverableGridListeners"
            />
          </template>
        </template>

        <!-- «BANDEJAS» (/home/bandejas, D-55): lo que la persona inicia cuando quiere. Las tarjetas de
             menú y, al abrir una, su bandeja. La pinta esta vista por lo mismo que el tablero: los
             modales de crear y del entregable viven aquí. -->
        <template v-else-if="showBandejas">
          <BandejasPanel
            :tarjetas="tarjetasDeLasBandejas"
            :bandeja="bandejaAbierta"
            :acciones="accionesDeLaBandeja"
            :cargando="menuLoading"
            :desconocida="bandejaDesconocida"
            :mensaje="processActionMessage"
            :lados="pestanasDeLaBandeja"
            :lado="ladoElegido"
            @abrir="abrirBandeja"
            @crear="crearEnLaBandeja"
            @lado="elegirLado"
            @volver="volverDeLaBandeja"
          >
            <!-- LA BANDEJA: los entregables del lado elegido, cada uno en la columna de su estado.
                 Es el tablero de «Mis procesos» con otra lista: mismas tarjetas, mismo detalle. -->
            <section v-if="processPanelLoading" class="bg-blue-light-50 border border-blue-light-100 text-info rounded-2xl p-5 font-semibold text-sm animate-pulse">
              Cargando la bandeja...
            </section>
            <AppAlert v-else-if="processPanelError">
              {{ processPanelError }}
            </AppAlert>
            <AppEmpty v-else-if="!bandejaArmada.total" class="deasy-empty--lg" :title="mensajeDeBandejaVacia" />
            <TableroDeEntregables
              v-else
              :columnas="COLUMNAS"
              :carriles="bandejaArmada.carriles"
              :por-columna="bandejaArmada.porColumna"
              v-bind="deliverableGridProps"
              v-on="deliverableGridListeners"
            />
          </BandejasPanel>
        </template>

        <template v-else>

          <!-- Dashboard normal -->
          <div class="flex flex-col gap-6">

            <!-- Error banner -->
            <AppAlert class="flex items-center gap-3" v-if="homeErrorMessage">
              <IconAlertTriangle class="h-5 w-5 shrink-0" />
              <span>{{ homeErrorMessage }}</span>
            </AppAlert>

            <!-- Tabs -->
            <div class="deasy-inline-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                class="deasy-inline-tab"
                :class="homeDashTab === 'inicio' ? 'deasy-inline-tab--active' : ''"
                :aria-selected="homeDashTab === 'inicio'"
                @click="homeDashTab = 'inicio'"
              >
                <IconHome2 class="deasy-inline-tab__icon" />
                Inicio
              </button>
              <button
                type="button"
                role="tab"
                class="deasy-inline-tab"
                :class="homeDashTab === 'resumen' ? 'deasy-inline-tab--active' : ''"
                :aria-selected="homeDashTab === 'resumen'"
                @click="homeDashTab = 'resumen'"
              >
                <IconChartBar class="deasy-inline-tab__icon" />
                Resumen
              </button>
            </div>

            <!-- Tab: Inicio — launcher cards -->
            <!-- LAS MISMAS TARJETAS QUE EL RESTO DE MENÚS (dueño, 2026-11-30): imagen y nombre. El
                 dato que cada una enseñaba —cuántos procesos, cuántos documentos— pasa al texto de
                 ayuda, y el detalle sigue en la pestaña «Resumen». Sólo las firmas pendientes
                 conservan su cuenta a la vista, en la esquina. -->
            <!-- SÓLO LO PENDIENTE (F32.P4.T8, dueño 2026-12-02): el panel «Accesos» que iba a la
                 derecha se retiró porque sus cuatro tarjetas (Mis procesos, Centro de firmas, Centro
                 documental, Mi dossier) repetían entradas del aside. Cada pendiente lleva a su
                 trabajo: «Entregas pendientes» abre «Mis procesos» (D-57, F36.P9.T4); el Centro
                 documental es el archivo de lo cerrado. -->
            <AppPanelesConPestana v-if="homeDashTab === 'inicio'" :secciones="seccionesDeInicio">
              <template #default="{ item }">
                <AppNavCard
                  simple
                  :title="item.title"
                  :description="item.description"
                  :icon="ilustracionDe(item.ilustracion)"
                  :badge="item.badge || ''"
                  @click="runHomeAction(item)"
                />
              </template>
            </AppPanelesConPestana>

            <!-- Tab: Resumen — LAS MISMAS TARJETAS QUE /admin (dueño, 2026-12-01). Las estadísticas
                 enseñan su número en la tarjeta y llevan a su pantalla. Las acciones pendientes que
                 iban aquí pasaron a «Inicio» (F32.P4.T6). El botón «Actualizar» se retiró: los
                 datos se cargan al entrar. -->
            <AppPanelesConPestana v-else-if="homeDashTab === 'resumen'" :secciones="seccionesDeResumen">
              <template #default="{ item }">
                <AppNavCard
                  simple
                  :title="item.label"
                  :dato="String(item.value)"
                  :description="item.detail"
                  :icon="ilustracionDe(item.ilustracion)"
                  @click="item.abrir()"
                />
              </template>
            </AppPanelesConPestana>

          </div>
        </template>
  </AppWorkspaceShell>

    <AppModalShell
      ref="documentSignModal"
      labelled-by="document-sign-modal-title"
      title="Firmar documento"
      size="xl"
      content-class="shadow border-0"
      body-class="pt-4"
    >
      <FirmarPdf ref="embeddedSignerRef" embedded @workflow-signed="handleEmbeddedWorkflowSigned" />
      <template #footer>
        <AppCloseButton label="Cerrar" data-modal-dismiss />
      </template>
    </AppModalShell>


    <AppModalShell
      ref="deliverableWorkspaceModal"
      labelled-by="deliverable-workspace-modal-title"
      :title="deliverableWorkspaceTitle"
      :imagen="columnaDelDetalle ? ilustracionDe(columnaDelDetalle.ilustracion) : null"
      :rotulo="columnaDelDetalle?.titulo || ''"
      size="xl"
      content-class="shadow border-0"
      body-class="pt-4"
    >
      <div class="flex flex-col gap-6">
        <!-- Proceso, unidad y plazo en una línea (F36.P5.T2): eran cuatro datos con borde y tres
             pastillas («Acceso», «Entregable», «Documento») que repetían lo que dice la imagen. -->
        <p v-if="deliverableWorkspaceSubject" class="m-0 text-sm text-muted">{{ lineaDelDetalle }}</p>
        <div
          v-if="deliverableWorkspaceSubject"
          class="deasy-inline-tabs"
          role="tablist"
          aria-label="Secciones del entregable"
        >
          <button
            v-if="deliverableWorkspaceSubject"
            type="button"
            role="tab"
            :aria-selected="deliverableWorkspaceState.tab === 'summary'"
            :tabindex="deliverableWorkspaceState.tab === 'summary' ? 0 : -1"
            class="deasy-inline-tab"
            :class="{ 'deasy-inline-tab--active': deliverableWorkspaceState.tab === 'summary' }"
            @click="deliverableWorkspaceState.tab = 'summary'"
          >
            <IconInfoCircle class="deasy-inline-tab__icon" />
            General
          </button>
          <!-- «Recorrido» junta lo que eran «Entrega» y «Firmas» (F36.P5.T6). -->
          <button
            v-if="tieneRecorrido"
            type="button"
            role="tab"
            :aria-selected="deliverableWorkspaceState.tab === 'recorrido'"
            :tabindex="deliverableWorkspaceState.tab === 'recorrido' ? 0 : -1"
            class="deasy-inline-tab"
            :class="{ 'deasy-inline-tab--active': deliverableWorkspaceState.tab === 'recorrido' }"
            @click="deliverableWorkspaceState.tab = 'recorrido'"
          >
            <IconRoute class="deasy-inline-tab__icon" />
            Recorrido
          </button>
          <button
            v-if="deliverableWorkspaceSubject"
            type="button"
            role="tab"
            :aria-selected="deliverableWorkspaceState.tab === 'attachments'"
            :tabindex="deliverableWorkspaceState.tab === 'attachments' ? 0 : -1"
            class="deasy-inline-tab"
            :class="{ 'deasy-inline-tab--active': deliverableWorkspaceState.tab === 'attachments' }"
            @click="deliverableWorkspaceState.tab = 'attachments'"
          >
            <IconPaperclip class="deasy-inline-tab__icon" />
            Anexos
            <span v-if="attachmentsState.items.length" class="ml-1.5 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand-100 px-1 text-theme-xs font-bold text-primary">{{ attachmentsState.items.length }}</span>
          </button>
          <button
            v-if="deliverableWorkspaceSubject"
            type="button"
            role="tab"
            :aria-selected="deliverableWorkspaceState.tab === 'history'"
            :tabindex="deliverableWorkspaceState.tab === 'history' ? 0 : -1"
            class="deasy-inline-tab"
            :class="{ 'deasy-inline-tab--active': deliverableWorkspaceState.tab === 'history' }"
            @click="deliverableWorkspaceState.tab = 'history'"
          >
            <IconHistory class="deasy-inline-tab__icon" />
            Historial
          </button>
        </div>

        <template v-if="deliverableWorkspaceState.tab === 'summary'">
          <div v-if="deliverableWorkspaceSubject" class="flex flex-col gap-6">
            <!-- «QUÉ TE TOCA» (F36.P5.T2): una frase y UNA acción principal. El resto de acciones va
                 debajo, en el pie de «Otras acciones», como botones-imagen (F36.P5.T3). -->
            <section class="deasy-card p-4" aria-labelledby="deliverable-te-toca-title">
              <h3 id="deliverable-te-toca-title" class="deasy-title deasy-title--section">Qué te toca</h3>
              <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <p class="m-0 text-sm text-body">{{ fraseQueTeToca }}</p>
                <AppButton v-if="accionPrincipal === 'iniciar'" variant="primary-outline" :disabled="processingFillItemId === deliverableWorkspaceSubject.itemId || !canStartDeliverableAction(deliverableWorkspaceSubject)" @click="startDeliverableFlow(deliverableWorkspaceSubject)">
                  <span class="inline-flex items-center gap-2"><IconPlayerPlayFilled class="h-4 w-4" /> {{ processingFillItemId === deliverableWorkspaceSubject.itemId ? 'Iniciando...' : 'Iniciar' }}</span>
                </AppButton>
                <AppButton v-else-if="accionPrincipal === 'firmar'" variant="primary-outline" :disabled="!deliverableWorkspaceSubject.actions?.implemented?.sign" @click="openDocumentSignFlow(deliverableWorkspaceSubject)">
                  <span class="inline-flex items-center gap-2"><IconSignature class="h-4 w-4" /> Firmar</span>
                </AppButton>
                <AppButton v-else-if="accionPrincipal === 'aprobar'" variant="primary-outline" :disabled="fillWorkflowSubmitting" @click="submitFillWorkflowAction('approve')">
                  <span class="inline-flex items-center gap-2"><IconCircleCheck class="h-4 w-4" /> {{ fillApproveActionLabel }}</span>
                </AppButton>
                <AppButton v-else-if="accionPrincipal === 'subir'" variant="primary-outline" :disabled="!deliverableWorkspaceSubject.actions?.can_upload_deliverable || isUploadingDeliverable" @click="openDeliverableUploadModal(deliverableWorkspaceSubject)">
                  <span class="inline-flex items-center gap-2"><IconUpload class="h-4 w-4" /> {{ getUploadActionLabel(deliverableWorkspaceSubject) }}</span>
                </AppButton>
                <AppButton v-else-if="accionPrincipal === 'recorrido'" variant="primary-outline" @click="deliverableWorkspaceState.tab = 'recorrido'">
                  <span class="inline-flex items-center gap-2"><IconRoute class="h-4 w-4" /> Ver el recorrido</span>
                </AppButton>
              </div>
            </section>

            <!-- LO QUE HACE DISTINTO SU NATURALEZA (F36.P5.T8): la serie, el origen del encargo o el
                 envío y el recorrido de lo permanente. Una emisión única no lleva bloque. -->
            <DeliverableNaturaleza v-if="naturalezaDelDetalle" :naturaleza="naturalezaDelDetalle" @abrir="abrirOtroDetalle" />

            <section v-if="getDeliverableSubject(deliverableWorkspaceSubject).instructions" class="deasy-card p-4">
              <h3 class="deasy-title deasy-title--section">Instrucciones</h3>
              <p class="m-0 mt-3 whitespace-pre-line border-t border-line pt-3 text-sm text-body">{{ getDeliverableSubject(deliverableWorkspaceSubject).instructions }}</p>
            </section>

            <!-- EL PIE DE ACCIONES (F36.P5.T3): lo que no es la principal, como botones-imagen en tres
                 grupos —utilidades; revisión, sólo para quien revisa (D-56); y Reiniciar aparte, con
                 el tono de peligro—. Iniciar sólo es la principal: a quien no tiene el turno no se le
                 ofrece (F36.P6.T12), aquí tampoco. -->
            <section class="deasy-card p-4" aria-labelledby="deliverable-otras-acciones-title">
              <h3 id="deliverable-otras-acciones-title" class="deasy-title deasy-title--section">Otras acciones</h3>
              <div class="deasy-pie-acciones mt-3 border-t border-line pt-3">
                <div class="deasy-pie-acciones__grupo" role="group" aria-label="Utilidades">
                  <!-- Cambiar el archivo, cuando la principal es enviarlo: sólo quien entrega. -->
                  <AppBotonImagen v-if="accionPrincipal !== 'subir' && shouldShowUploadDeliverable(deliverableWorkspaceSubject)" :imagen="ilustracionDe('soltar-archivo')" :label="getUploadActionLabel(deliverableWorkspaceSubject)" :disabled="!deliverableWorkspaceSubject.actions?.can_upload_deliverable || isUploadingDeliverable" @click="openDeliverableUploadModal(deliverableWorkspaceSubject)" />
                  <AppBotonImagen :imagen="ilustracionDe('chat')" label="Abrir chat" :disabled="!deliverableWorkspaceSubject.actions?.can_open_process_chat" @click="handleDeliverableFutureAction('process_chat', deliverableWorkspaceSubject)" />
                  <AppBotonImagen v-if="getDeliverableSubject(deliverableWorkspaceSubject).preloadFilePath" :imagen="ilustracionDe('archivo-pdf')" label="Ver PDF" @click="previewDeliverableFile(deliverableWorkspaceSubject)" />
                  <AppBotonImagen v-if="getDeliverableSubject(deliverableWorkspaceSubject).preloadFilePath" :imagen="ilustracionDe('descargar')" label="Descargar" @click="downloadDeliverableFile(deliverableWorkspaceSubject)" />
                  <AppBotonImagen v-if="shouldShowTemplateDownload(deliverableWorkspaceSubject)" :imagen="ilustracionDe('plantillas')" label="Descargar plantilla" :disabled="!deliverableWorkspaceSubject.actions?.can_download_template" @click="handleDeliverableFutureAction('download_template', deliverableWorkspaceSubject)" />
                  <!-- «Encargar» desde una tarjeta del tablero (D-50, D-55): el mismo formulario que en
                       «Bandejas», colgado de la tarea de esta tarjeta y enlazado a su entregable. -->
                  <AppBotonImagen v-if="puedeEncargarDesdeLaTarjeta" :imagen="ilustracionDe('encargo')" label="Encargar" @click="encargarDesdeLaTarjeta" />
                </div>

                <div v-if="canReturnFillRequest || canRejectFillRequest" class="deasy-pie-acciones__grupo" role="group" aria-label="Revisión">
                  <AppBotonImagen v-if="canReturnFillRequest" :imagen="ilustracionDe('devolver')" label="Devolver" :disabled="fillWorkflowSubmitting" @click="submitFillWorkflowAction('return')" />
                  <AppBotonImagen v-if="canRejectFillRequest" :imagen="ilustracionDe('rechazar')" label="Rechazar" :disabled="fillWorkflowSubmitting" @click="submitFillWorkflowAction('reject')" />
                </div>

                <div v-if="shouldShowResetWorkflow(deliverableWorkspaceSubject)" class="deasy-pie-acciones__grupo deasy-pie-acciones__grupo--aparte" role="group" aria-label="Reiniciar">
                  <AppBotonImagen :imagen="ilustracionDe('reiniciar')" label="Reiniciar" tono="peligro" :disabled="deliverableResetState.submitting" @click="openDeliverableResetModal(deliverableWorkspaceSubject)" />
                </div>
              </div>
            </section>
          </div>
        </template>

        <template v-else-if="deliverableWorkspaceState.tab === 'recorrido'">
          <DeliverableRecorridoTab
            :fill-workflow-state="fillWorkflowState"
            :signature-flow-state="signatureFlowState"
            :mostrar-firmas="shouldShowSignatureFlow(deliverableWorkspaceSubject)"
            :fill-observations="fillObservations"
            :signature-observations="signatureObservations"
            :observations-loading="observationsLoading"
            :observations-can-add="observationsCanAdd"
            :submitting-observation="submittingObservation"
            :resolving-observation-id="resolvingObservationId"
            :get-current-signature-step-order="getCurrentSignatureStepOrder"
            :get-signature-step-assigned-summary="getSignatureStepAssignedSummary"
            @add-observation="submitDeliverableObservation"
            @resolve-observation="resolveDeliverableObservation"
          />
        </template>
        <template v-else-if="deliverableWorkspaceState.tab === 'attachments'">
          <DeliverableAttachmentsTab
            v-model:attachment-upload-kind="attachmentUploadKind"
            :attachments-state="attachmentsState"
            :attachment-kind-labels="ATTACHMENT_KIND_LABELS"
            :handle-attachment-upload="handleAttachmentUpload"
            :handle-attachment-download="handleAttachmentDownload"
            :handle-attachment-delete="handleAttachmentDelete"
 />
        </template>
        <template v-else-if="deliverableWorkspaceState.tab === 'history'">
          <!-- Autocontenida: pide sus propios datos. No añade estado a este componente a propósito
               (ver la cabecera de DeliverableHistoryTab.vue y el frente 3 del plan maestro). -->
          <DeliverableHistoryTab
            :user-id="deliverableHistoryContext.userId"
            :definition-id="deliverableHistoryContext.definitionId"
            :task-item-id="deliverableHistoryContext.taskItemId"
 />
        </template>
        <AppEmpty v-else>
          No hay una sección disponible para este entregable.
        </AppEmpty>
      </div>
    </AppModalShell>

    <GeneralTaskModal
      ref="generalTaskModal"
      :general-task-modal-title="generalTaskModalTitle"
      v-model:general-task-form="generalTaskForm"
      :general-task-error="generalTaskError"
      :general-task-submitting="generalTaskSubmitting"
      :mis-plantillas="misPlantillas"
      :flow-entrega="flowEntrega"
      :flow-firma="flowFirma"
      :flow-picker-target="flowPickerTarget"
      :flow-catalog="flowCatalog"
      v-model:flow-cargo-form="flowCargoForm"
      :recipient-results="recipientResults"
      :recipient-searching="recipientSearching"
      :puestos-de-origen="puestosDeOrigen"
      :show-origen-select="showOrigenSelect"
      :origen-label="origenLabel"
      :is-send-flow-modal="isSendFlowModal"
      :open-flow-picker="openFlowPicker"
      :add-flow-person="addFlowPerson"
      :add-flow-cargo="addFlowCargo"
      :remove-from-entrega="removeFromEntrega"
      :remove-firma-step="removeFirmaStep"
      :remove-signer-from-step="removeSignerFromStep"
      :search-recipients="searchRecipients"
      v-model:recipient-query="recipientQuery"
      v-model:flow-picker-mode="flowPickerMode"
      @submit="submitGeneralTask"
 />

    <AppModalShell
      ref="deliverableUploadModal"
      labelled-by="deliverable-upload-modal-title"
      :title="deliverableUploadModalTitle"
      size="md"
      content-class="shadow border-0"
      body-class="pt-4"
    >
      <div class="flex flex-col gap-4">
        <div class="deasy-card px-4 py-3 text-sm text-icon">
          {{ deliverableUploadModalHelp }}
        </div>

        <PdfDropField
          title="Archivo de trabajo"
          action-text="Arrastra o elige un archivo"
          help-text="PDF, Word o Excel"
          accept="application/pdf,.pdf,.doc,.docx,.xls,.xlsx,application/msword,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          :disabled="isUploadingDeliverable"
          :selected-file="selectedDeliverableUploadFile"
          input-id="home-deliverable-upload"
          @files-selected="handleDeliverableFilesSelected"
          @clear="clearDeliverableUploadSelection"
 />
      </div>
      <template #footer>
        <AppButton variant="danger-outline" :disabled="isUploadingDeliverable" @click="closeDeliverableUploadModal">
          Cancelar
        </AppButton>
        <AppButton variant="primary-outline" :disabled="!selectedDeliverableUploadFile || isUploadingDeliverable" @click="submitDeliverableUpload">
          {{ isUploadingDeliverable ? 'Subiendo archivo...' : 'Subir archivo' }}
        </AppButton>
      </template>
    </AppModalShell>

    <AppModalShell
      ref="deliverableOperationModal"
      labelled-by="deliverable-operation-modal-title"
      :title="deliverableOperationState.title"
      size="md"
      content-class="shadow border-0"
      body-class="pt-4"
    >
      <div class="flex flex-col gap-4">
        <AppAlert
          :variant="{ error: 'danger', success: 'success', warning: 'warning' }[deliverableOperationState.type] || 'info'"
          class="text-sm font-semibold"
        >
          {{ deliverableOperationState.message }}
        </AppAlert>
        <p v-if="deliverableOperationState.detail" class="text-sm text-icon m-0">
          {{ deliverableOperationState.detail }}
        </p>
      </div>
      <template #footer>
        <AppCloseButton label="Cerrar" data-modal-dismiss />
      </template>
    </AppModalShell>

    <AppModalShell
      ref="deliverableSignResultModal"
      labelled-by="deliverable-sign-result-modal-title"
      :title="deliverableSignResultState.success ? 'Documento firmado' : 'Error al firmar'"
      size="md"
      content-class="shadow border-0"
      body-class="pt-4"
    >
      <div v-if="deliverableSignResultState.success" class="flex flex-col gap-4">
        <p class="mb-0 text-sm text-success font-medium">
          {{ deliverableSignResultState.message || 'La firma del entregable se registró correctamente.' }}
        </p>
        <div v-if="deliverableSignResultState.signedPath" class="flex flex-wrap gap-3">
          <AppButton variant="primary-outline" @click="viewSignedDeliverableResult">
            Visualizar documento
          </AppButton>
          <AppButton variant="primary-outline" @click="downloadSignedDeliverableResult">
            Descargar documento
          </AppButton>
        </div>
      </div>
      <p v-else class="mb-0 text-sm text-danger font-medium">
        {{ deliverableSignResultState.message || 'No se pudo completar la firma.' }}
      </p>
      <template #footer>
        <AppCloseButton label="Cerrar" data-modal-dismiss />
      </template>
    </AppModalShell>

    <AppModalShell
      ref="deliverableResetModal"
      labelled-by="deliverable-reset-modal-title"
      title="Rehacer el recorrido del entregable" :imagen="ilustracionDe('advertencia')"
      size="md"
      content-class="shadow border-0"
      body-class="pt-4"
      @close="closeDeliverableResetModal"
    >
      <div class="flex flex-col gap-4">
        <AppAlert variant="warning">
          Rehacer cancelará el intento actual y creará una nueva versión documental para volver al inicio del recorrido.
        </AppAlert>
        <div class="deasy-card px-4 py-3 text-sm text-icon">
          <p class="m-0 font-semibold text-body">
            {{ deliverableResetState.target?.title || 'Entregable seleccionado' }}
          </p>
          <p class="mt-2 mb-0">
            La versión actual quedará como histórico cancelado. La nueva versión empezará desde cero y el documento no conservará el archivo de trabajo previo.
          </p>
        </div>
        <AppAlert class="m-0" v-if="deliverableResetState.error">
          {{ deliverableResetState.error }}
        </AppAlert>
      </div>
      <template #footer>
        <AppButton variant="danger-outline" :disabled="deliverableResetState.submitting" @click="closeDeliverableResetModal">
          Cancelar
        </AppButton>
        <AppButton variant="warning-outline" :disabled="deliverableResetState.submitting" @click="submitDeliverableReset">
          {{ deliverableResetState.submitting ? 'Rehaciendo...' : 'Rehacer el recorrido' }}
        </AppButton>
      </template>
    </AppModalShell>

    <DeliverablePreviewModal
      ref="deliverablePreviewModal"
      :name="deliverablePreviewName"
      :url="deliverablePreviewUrl"
      :is-pdf="deliverablePreviewIsPdf"
      @download="downloadPreviewedFile"
    >
      <!-- El panel de acciones del entregable solo lo tiene esta pantalla: el centro documental
           monta el mismo modal sin este slot y obtiene la vista previa a secas. -->
      <template #actions>
          <div
            v-if="hasDeliverablePreviewActions"
            class="deasy-card p-4"
          >
            <h3 class="deasy-title deasy-title--section mb-3">
              Acciones disponibles
            </h3>
            <div class="flex flex-wrap gap-2">
              <button
                v-if="canReplacePreviewFillFile"
                type="button"
                class="deasy-picker group"
                :disabled="isUploadingDeliverable"
                @click="openPreviewDeliverableUploadModal"
              >
                <div class="deasy-icon-box deasy-icon-box--md deasy-icon-box--info deasy-icon-box--outlined">
                  <IconUpload class="h-4.5 w-4.5" />
                </div>
                <div class="flex min-w-0 flex-col">
                  <span class="text-sm font-semibold text-strong">
                    {{ isUploadingDeliverable ? 'Subiendo...' : getUploadActionLabel(deliverablePreviewSource) }}
                  </span>
                </div>
              </button>
              <button
                v-if="canApprovePreviewFillRequest"
                type="button"
                class="deasy-picker deasy-picker--flat deasy-alert deasy-alert--success"
                :disabled="fillWorkflowSubmitting"
                @click="submitDeliverableCardFillAction(deliverablePreviewSource, 'approve')"
              >
                <div class="deasy-icon-box deasy-icon-box--md deasy-icon-box--success">
                  <IconCircleCheck class="h-4.5 w-4.5" />
                </div>
                <div class="flex min-w-0 flex-col">
                  <span class="text-sm font-semibold text-strong">
                    {{ getFillApproveActionLabelForPayload(deliverablePreviewSource) }}
                  </span>
                </div>
              </button>
              <button
                v-if="canReturnPreviewFillRequest"
                type="button"
                class="deasy-picker deasy-picker--flat deasy-alert deasy-alert--warning"
                :disabled="fillWorkflowSubmitting"
                @click="submitDeliverableCardFillAction(deliverablePreviewSource, 'return')"
              >
                <div class="deasy-icon-box deasy-icon-box--md deasy-icon-box--warning">
                  <IconMinus class="h-4.5 w-4.5" />
                </div>
                <div class="flex min-w-0 flex-col">
                  <span class="text-sm font-semibold text-strong">Devolver</span>
                </div>
              </button>
              <button
                v-if="canRejectPreviewFillRequest"
                type="button"
                class="deasy-picker deasy-picker--flat deasy-alert deasy-alert--danger"
                :disabled="fillWorkflowSubmitting"
                @click="submitDeliverableCardFillAction(deliverablePreviewSource, 'reject')"
              >
                <div class="deasy-icon-box deasy-icon-box--md deasy-icon-box--danger">
                  <IconX class="h-4.5 w-4.5" />
                </div>
                <div class="flex min-w-0 flex-col">
                  <span class="text-sm font-semibold text-strong">Rechazar</span>
                </div>
              </button>
            </div>
          </div>
      </template>
    </DeliverablePreviewModal>
</template>

<script setup>
import { resolveApiErrorMessage } from "@/shared/utils/apiError.js";
import AppCloseButton from "@/shared/components/buttons/AppCloseButton.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import { computed, onMounted, onBeforeUnmount, ref, nextTick, watch } from 'vue';
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import { useRouter, useRoute } from 'vue-router';
import AppWorkspaceShell from '@/layouts/workspace/AppWorkspaceShell.vue';
import FirmarPdf from '@/modules/firmas/components/FirmarPdf.vue';
import UserMenuService from '@/core/services/UserMenuService.js';
import { useCurrentUser } from '@/shared/composables/useCurrentUser.js';
import ProcessDefinitionPanelService from '@/core/services/ProcessDefinitionPanelService.js';
import SignatureFlowService from '@/modules/firmas/services/SignatureFlowService.js';
import DossierService from '@/modules/dossier/services/DossierService.js';
import { Modal } from '@/shared/utils/modalController';
import { abrirBlobEnPestana, guardarBlob } from '@/shared/utils/descarga.js';
import { pedirFirmado } from '@/shared/utils/firmado.js';
import AppModalShell from '@/shared/components/modals/AppModalShell.vue';
import AppButton from '@/shared/components/buttons/AppButton.vue';
import AppBackButton from '@/shared/components/buttons/AppBackButton.vue';
import AppNavCard from '@/shared/components/layout/AppNavCard.vue';
import AppPanelesConPestana from '@/shared/components/layout/AppPanelesConPestana.vue';
import { ilustracionDe } from '@/shared/components/ilustraciones/index.js';
import AppBotonImagen from '@/shared/components/buttons/AppBotonImagen.vue';
import PdfDropField from '@/shared/components/forms/PdfDropField.vue';
import TableroDeEntregables from '@/modules/home/components/TableroDeEntregables.vue';
import FiltroMultiple from '@/modules/home/components/FiltroMultiple.vue';
import BandejasPanel from '@/modules/home/components/BandejasPanel.vue';
import ObligacionesMultiples from '@/modules/home/components/ObligacionesMultiples.vue';
import DeliverableNaturaleza from '@/modules/home/components/DeliverableNaturaleza.vue';
import { naturalezaDelEntregable } from '@/modules/home/composables/naturalezaDelEntregable.js';
import { procesoQueSeLee } from '@/modules/home/composables/encargoLibre.js';
import { filasDeObligaciones, obligacionesSinEntregas } from '@/modules/home/composables/obligacionesMultiples.js';
import {
  accionesDeCrear, armarBandeja, bandejaDeClave, entregablesDeLaBandeja, LADOS, ladoInicial,
  procesosDeLaBandeja, recibidosQueEsperan, tarjetasDeBandejas, tituloDeLaBandeja,
} from '@/modules/home/composables/bandejas.js';
import { armarTablero, CARRILES, COLUMNAS, entregablesDelTableroPeriodico, procesosDelTablero, tareasDeLosPaneles } from '@/modules/home/composables/tableroMisProcesos.js';
import { useRecipientSearch } from '@/modules/home/composables/useRecipientSearch.js';
import { useProcessPanels } from '@/modules/home/composables/useProcessPanels.js';
import { useFlowBuilder } from '@/modules/home/composables/useFlowBuilder.js';
import { useDeliverableCollapse } from '@/modules/home/composables/useDeliverableCollapse.js';
import DeliverablePreviewModal from '@/modules/home/components/DeliverablePreviewModal.vue';
import { useGeneralTask } from '@/modules/home/composables/useGeneralTask.js';
import GeneralTaskModal from '@/modules/home/components/GeneralTaskModal.vue';
import DeliverableAttachmentsTab from '@/modules/home/components/DeliverableAttachmentsTab.vue';
import DeliverableHistoryTab from '@/modules/home/components/DeliverableHistoryTab.vue';
import DeliverableRecorridoTab from '@/modules/home/components/DeliverableRecorridoTab.vue';
import { useDeliverableView } from '@/modules/home/composables/useDeliverableView.js';
import { useDeliverableFilePreview } from '@/modules/home/composables/useDeliverableFilePreview.js';
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import {
  getFillRequestStatusCode,
} from '@/modules/home/views/homeView.helpers.js';

import { IconAlertTriangle, IconBriefcase, IconChartBar, IconChartPie, IconChecklist, IconCircleCheck, IconFileCheck, IconFiles, IconHistory, IconHome2, IconInfoCircle, IconListCheck, IconMinus, IconPaperclip, IconPlayerPlayFilled, IconRoute, IconSignature, IconTemplate, IconUpload, IconUserCheck, IconX } from "@tabler/icons-vue";

const router = useRouter();
const route = useRoute();
const menuService = new UserMenuService();
const processPanelService = new ProcessDefinitionPanelService();
const signatureFlowService = new SignatureFlowService();
const WORKSPACE_CHAT_CONTEXT_KEY = 'deasy_workspace_chat_context';

const { currentUser, currentUserId, userPhoto, userFullName } = useCurrentUser();

const isClient = typeof window !== 'undefined';
// La barra lateral, las notificaciones y el chat son del shell (F32.P5.T8).

const homeDashTab = ref('inicio');
const showProcessesPanel = ref(false);
// El tablero carga sus paneles SIN unidad (todas las de la persona): la unidad es un filtro, no el
// alcance de la carga. Queda en `null` y así lo leen useProcessPanels y useGeneralTask.
const activeConsolidatedUnitTab = ref(null);
const selectedConsolidatedProcessIds = ref([]);
// «Mis procesos»: los dos filtros y los carriles (tableroMisProcesos.js).
const filtroUnidades = ref([]);
const filtroCargos = ref([]);
const carrilesDelTablero = ref('unidad');
// Los procesos donde la persona ya tiene entregables, aunque el menú no los liste (con_entregables).
const procesosConEntregables = ref([]);
// Las obligaciones de emisión múltiple que la persona puede emitir en el tablero, con cero o n
// entregas (`emisiones_multiples` del menú, F36.P2.T3). Las filas las arma obligacionesMultiples.js.
const emisionesMultiples = ref([]);
const obligacionesMultiples = computed(() => filasDeObligaciones(emisionesMultiples.value));
// «BANDEJAS» (/home/bandejas, D-55): las que el menú dice que tiene la persona. La ruta decide si se
// ve la página de tarjetas o una bandeja; el cliente no deduce nada (bandejas.js).
const bandejasDelMenu = ref([]);
// «ENTREGAS PENDIENTES» (D-57, F36.P9.T4): lo del tablero de «Mis procesos» en que te toca entregar.
// La cifra la da el menú (`entregas_pendientes`); hasta D-57 salía del centro documental.
const entregasPendientes = ref(0);
// Desde qué puestos puede encargar la persona, el principal primero (D-59).
const puestosParaEncargar = ref([]);
const showBandejas = computed(() => route.name === 'home-bandejas');
const hayPanelesAbiertos = computed(() => showProcessesPanel.value || Boolean(bandejaAbierta.value));
const claveDeBandejaPedida = computed(() => (showBandejas.value ? String(route.params.bandeja || '') : ''));
const bandejaAbierta = computed(() => bandejaDeClave(bandejasDelMenu.value, claveDeBandejaPedida.value));
const bandejaDesconocida = computed(() => Boolean(claveDeBandejaPedida.value) && !menuLoading.value && !bandejaAbierta.value);
const tarjetasDeLasBandejas = computed(() => tarjetasDeBandejas(bandejasDelMenu.value));
const accionesDeLaBandeja = computed(() => accionesDeCrear(bandejaAbierta.value));
const abrirBandeja = (clave) => router.push({ name: 'home-bandejas', params: { bandeja: clave } });
const volverDeLaBandeja = () => router.push({ name: 'home-bandejas' });
// «Recibidos» o «Enviados»: el lado de la bandeja que se está viendo (F36.P3.T5).
const ladoElegido = ref('recibido');
const elegirLado = (clave) => { ladoElegido.value = clave; };

const menuLoading = ref(false);
const menuError = ref('');
const userUnits = ref([]);
const unitGroups = ref([]);
const consolidatedCargos = ref([]);
const menuCargos = ref([]);
const selectedGroupId = ref(null);

/* El artículo va con el nombre de la acción: «La envío del entregable…» salía de anteponer «La» a
   cualquier nombre (F25.P9.T3). Los tres masculinos son los que hay; el resto son femeninos. */
const ACCIONES_EN_MASCULINO = new Set(['inicio', 'envío', 'rechazo']);
const conArticulo = (nombre) => `${ACCIONES_EN_MASCULINO.has(nombre) ? 'El' : 'La'} ${nombre}`;
// selectedProcessPanels / processPanelLoading / processPanelError /
// processActionMessage los POSEE useProcessPanels (ver más abajo).
const documentSignModal = ref(null);
const deliverableUploadModal = ref(null);
const deliverableWorkspaceModal = ref(null);
// Búsqueda de destinatarios para entregables de recorrido libre.
// P1/P2 recorrido libre: flujo definido al ENVIAR. Pasos = persona concreta o "por cargo".
// entrega = quién elabora; firma = quién firma (en orden).
const deliverableOperationModal = ref(null);
const deliverableSignResultModal = ref(null);
const deliverableResetModal = ref(null);
const embeddedSignerRef = ref(null);
const pendingDeliverableUploadTarget = ref(null);
const selectedDeliverableUploadFile = ref(null);
const isUploadingDeliverable = ref(false);
const deliverableObservations = ref([]);
const observationsLoading = ref(false);
const observationsCanAdd = ref(false);
const submittingObservation = ref(false);
const resolvingObservationId = ref(null);
// Observaciones contextuales por flujo: entrega (revisión/devolución/rechazo) vs firma.
const fillObservations = computed(() => deliverableObservations.value.filter((o) => o.phase !== 'signature'));
const signatureObservations = computed(() => deliverableObservations.value.filter((o) => o.phase === 'signature'));
const processingFillItemId = ref(null);
const startedDeliverableIds = ref(new Set());
const fillWorkflowSubmitting = ref(false);
const deliverableOperationState = ref({
  title: 'Proceso del entregable',
  type: 'info',
  message: '',
  detail: ''
});
const deliverableSignResultState = ref({
  success: true,
  message: '',
  signedPath: '',
  fileName: 'documento_firmado.pdf',
});
const deliverableResetState = ref({
  target: null,
  submitting: false,
  error: '',
});
const documentCenterError = ref('');
const documentCenterItems = ref([]);
const homeDossierError = ref('');
const homeDossier = ref(null);
const homeSignatureError = ref('');
const homeSignatureItems = ref([]);
const fillWorkflowState = ref({
  subject: null,
  request: null,
  note: '',
  error: ''
});
const deliverableWorkspaceState = ref({
  tab: 'summary'
});
const attachmentsState = ref({
  loading: false,
  uploading: false,
  error: '',
  items: [],
});
const attachmentUploadKind = ref('annex');
const ATTACHMENT_KIND_LABELS = {
  annex: 'Anexo',
  evidence: 'Evidencia',
  source: 'Fuente',
  other: 'Otro',
};

const resolveAttachmentContext = (payload) => {
  const subject = getDeliverableSubject(payload);
  const userId = currentUserId.value;
  const definitionId = definicionDelEntregable(subject);
  return { userId, definitionId, taskItemId: subject.itemId, documentId: subject.documentId || null };
};

// El contexto que necesita la pestaña de historial. Reutiliza `resolveAttachmentContext`, que ya
// resuelve el mismo trío (usuario, configuración, entregable) para los anexos: son el mismo endpoint
// de usuario y el mismo guard, así que duplicar la resolución sería pedir que se desincronicen.
const deliverableHistoryContext = computed(() =>
  resolveAttachmentContext(deliverableWorkspaceSubject.value || null)
);

const loadDeliverableAttachments = async (payload) => {
  const { userId, definitionId, taskItemId, documentId } = resolveAttachmentContext(payload);
  if (!userId || !definitionId || !taskItemId) {
    attachmentsState.value = { loading: false, uploading: false, error: '', items: [] };
    return;
  }
  attachmentsState.value = { ...attachmentsState.value, loading: true, error: '' };
  try {
    const data = await processPanelService.listDeliverableAttachments(userId, definitionId, taskItemId, { documentId });
    attachmentsState.value = {
      loading: false,
      uploading: false,
      error: '',
      items: Array.isArray(data?.attachments) ? data.attachments : [],
    };
  } catch (error) {
    attachmentsState.value = {
      loading: false,
      uploading: false,
      error: resolveApiErrorMessage(error, 'No se pudieron cargar los anexos.'),
      items: [],
    };
  }
};

// Recibe el archivo ya elegido en la pestaña y dice si se subió: con `false` la pestaña lo conserva.
const handleAttachmentUpload = async (file) => {
  if (!file) return false;
  const payload = deliverableWorkspaceSubject.value;
  const { userId, definitionId, taskItemId, documentId } = resolveAttachmentContext(payload);
  if (!userId || !definitionId || !taskItemId) {
    setProcessActionInfo('No se pudo resolver el entregable para adjuntar el archivo.', 'error');
    return false;
  }
  attachmentsState.value = { ...attachmentsState.value, uploading: true, error: '' };
  try {
    await processPanelService.uploadDeliverableAttachment(userId, definitionId, taskItemId, file, {
      kind: attachmentUploadKind.value,
      documentId,
    });
    await loadDeliverableAttachments(payload);
    await refreshActiveProcessPanel();
    setProcessActionInfo('Anexo agregado correctamente.', 'success');
    return true;
  } catch (error) {
    attachmentsState.value = { ...attachmentsState.value, uploading: false };
    setProcessActionInfo(
      resolveApiErrorMessage(error, 'No se pudo subir el anexo.'),
      'error'
    );
    return false;
  }
};

const handleAttachmentDelete = async (attachment) => {
  const payload = deliverableWorkspaceSubject.value;
  const { userId, definitionId, taskItemId } = resolveAttachmentContext(payload);
  if (!userId || !definitionId || !taskItemId || !attachment?.id) return;
  try {
    await processPanelService.deleteDeliverableAttachment(userId, definitionId, taskItemId, attachment.id);
    await loadDeliverableAttachments(payload);
    await refreshActiveProcessPanel();
    setProcessActionInfo('Anexo eliminado.', 'success');
  } catch (error) {
    setProcessActionInfo(
      resolveApiErrorMessage(error, 'No se pudo eliminar el anexo.'),
      'error'
    );
  }
};

const handleAttachmentDownload = async (attachment) => {
  const payload = deliverableWorkspaceSubject.value;
  const { userId, definitionId, taskItemId } = resolveAttachmentContext(payload);
  if (!userId || !definitionId || !taskItemId || !attachment?.id) return;
  try {
    const { blob, fileName } = await processPanelService.downloadDeliverableAttachment(userId, definitionId, taskItemId, attachment.id);
    guardarBlob(blob, fileName || attachment.file_name || 'anexo.bin');
  } catch (error) {
    setProcessActionInfo(
      resolveApiErrorMessage(error, 'No se pudo descargar el anexo.'),
      'error'
    );
  }
};

const signatureFlowState = ref({
  loading: false,
  error: '',
  subject: null,
  documentVersionId: null,
  snapshot: null
});
let documentSignModalInstance = null;
let deliverableUploadModalInstance = null;
let deliverableWorkspaceModalInstance = null;
let deliverableOperationModalInstance = null;
let deliverableSignResultModalInstance = null;
let deliverableResetModalInstance = null;
// El único filtro de la lista que queda es el año del tablero (el modal «Filtrar tareas» era de la
// vista de un solo proceso, retirada en F25.P10.T17).
const taskListFilters = ref({ year: 'all' });

const deliverableWorkspaceSubject = computed(() => fillWorkflowState.value.subject || signatureFlowState.value.subject || null);
// Título del modal = el nombre del entregable, sin «· v1.0» (F36.P5.T2): la versión del documento
// no es algo que quien abre el detalle necesite para saber qué le toca.
const deliverableWorkspaceTitle = computed(() => deliverableWorkspaceSubject.value?.title || 'Gestión del entregable');

const homeContextTitle = computed(() => {
  // El tablero carga los paneles de varios procesos: el título no es el del primero que llegó.
  if (showProcessesPanel.value) return 'Mis procesos';
  if (showBandejas.value) return bandejaAbierta.value ? tituloDeLaBandeja(bandejaAbierta.value) : 'Bandejas';
  return userFullName.value;
});

const homeContextSubtitle = computed(() => {
  if (showProcessesPanel.value) return '';
  if (showBandejas.value) return bandejaAbierta.value ? 'Bandejas' : '';
  const label = selectedGroupLabel.value;
  return label && label !== userFullName.value ? label : '';
});

const selectedGroupLabel = computed(() => {
  if (!selectedGroupId.value) return 'Todas las unidades';
  const unit = userUnits.value.find((u) => String(u.id) === String(selectedGroupId.value));
  if (unit) return unit.label || unit.name;
  const group = unitGroups.value.find((g) => String(g.id) === String(selectedGroupId.value));
  return group?.label || group?.name || 'Área seleccionada';
});

const deliverableUploadSubject = computed(() => getDeliverableSubject(pendingDeliverableUploadTarget.value));
const deliverableUploadModalTitle = computed(() => {
  const subject = deliverableUploadSubject.value;
  return subject?.title ? `Cargar archivo · ${subject.title}` : 'Cargar archivo del entregable';
});
const deliverableUploadModalHelp = computed(() => {
  const subject = deliverableUploadSubject.value;
  if (!subject) {
    return 'Selecciona el archivo de trabajo que quieres cargar para el entregable.';
  }
  return `Carga el archivo de trabajo para ${subject.title || subject.template_artifact_name || `#${subject.itemId || subject.id}`}.`;
});

const homePlural = (count, singular, plural = `${singular}s`) => `${count} ${count === 1 ? singular : plural}`;
const asHomeArray = (value) => (Array.isArray(value) ? value : []);
const countHomeArray = (value) => asHomeArray(value).length;

const homeCargoSource = computed(() => (
  consolidatedCargos.value.length ? consolidatedCargos.value : menuCargos.value
));

const homeCargos = computed(() => {
  const cargoMap = new Map();
  homeCargoSource.value.forEach((cargo) => {
    const key = String(cargo?.id || cargo?.name || cargoMap.size);
    if (!cargoMap.has(key)) {
      cargoMap.set(key, {
        ...cargo,
        id: cargo?.id ?? key,
        name: cargo?.name || 'Cargo sin nombre',
        processes: []
      });
    }
    const target = cargoMap.get(key);
    asHomeArray(cargo?.processes).forEach((process) => {
      const processKey = String(process?.edicion_de_proceso_id || process?.id || process?.name || target.processes.length);
      if (!target.processes.some((item) => String(item?.edicion_de_proceso_id || item?.id || item?.name) === processKey)) {
        target.processes.push(process);
      }
    });
  });
  return Array.from(cargoMap.values()).sort((a, b) => a.name.localeCompare(b.name));
});

const homeCargoCount = computed(() => homeCargos.value.length);

const unitsPanelData = computed(() => {
  const unitMap = new Map();
  unitGroups.value.forEach((group) => {
    (group.units || []).forEach((unit) => {
      if (!unitMap.has(unit.id)) {
        unitMap.set(unit.id, { id: unit.id, name: unit.label || unit.name, groupName: group.label || group.name, cargos: [], processes: [] });
      }
      const target = unitMap.get(unit.id);
      (unit.cargos || []).forEach((cargo) => {
        let targetCargo = target.cargos.find((c) => c.id === cargo.id);
        if (!targetCargo) {
          targetCargo = { id: cargo.id, name: cargo.name, processes: [] };
          target.cargos.push(targetCargo);
        }
        (cargo.processes || []).forEach((process) => {
          const key = String(process.edicion_de_proceso_id || process.id);
          const enriched = { ...process, cargoId: cargo.id, cargoName: cargo.name };
          if (!target.processes.some((p) => String(p.edicion_de_proceso_id || p.id) === key)) {
            target.processes.push(enriched);
          }
          if (!targetCargo.processes.some((p) => String(p.edicion_de_proceso_id || p.id) === key)) {
            targetCargo.processes.push(enriched);
          }
        });
      });
    });
  });
  if (!unitMap.size) {
    userUnits.value.forEach((unit) => {
      const processes = [];
      const cargos = consolidatedCargos.value.map((c) => ({ id: c.id, name: c.name, processes: [] }));
      consolidatedCargos.value.forEach((cargo, cargoIndex) => {
        (cargo.processes || []).forEach((process) => {
          const key = String(process.edicion_de_proceso_id || process.id);
          const enriched = { ...process, cargoId: cargo.id, cargoName: cargo.name };
          if (!processes.some((p) => String(p.edicion_de_proceso_id || p.id) === key)) {
            processes.push(enriched);
          }
          cargos[cargoIndex].processes.push(enriched);
        });
      });
      if (processes.length) {
        unitMap.set(unit.id, { id: unit.id, name: unit.label || unit.name, groupName: '', cargos, processes });
      }
    });
  }
  return Array.from(unitMap.values()).sort((a, b) => a.name.localeCompare(b.name));
});

// LOS PROCESOS QUE CARGA EL TABLERO: los de todos los cargos y unidades de la persona, más los que
// ya tienen entregables suyos aunque el menú no los liste (`con_entregables`), sin los permanentes
// (procesosDelTablero). Se cargan todos de una vez; el filtro de unidad y el de cargo actúan después,
// sobre los entregables. El nombre se conserva porque useProcessPanels lo lee para cargar y refrescar.
// En «Bandejas» lo que se carga son las configuraciones de la bandeja abierta, que dice el servidor.
const consolidatedCargoProcesses = computed(() => (showBandejas.value
  ? procesosDeLaBandeja(bandejaAbierta.value)
  : procesosDelTablero(
    unitsPanelData.value.flatMap((unit) => unit.processes),
    procesosConEntregables.value,
  )));

const homeUnitCount = computed(() => {
  const unitMap = new Map();
  const addUnit = (unit = {}) => {
    const key = String(unit?.id || unit?.label || unit?.name || '');
    if (key) unitMap.set(key, unit);
  };
  userUnits.value.forEach(addUnit);
  unitGroups.value.forEach((group) => asHomeArray(group?.units).forEach(addUnit));
  return unitMap.size;
});

// «Procesos» de la portada cuenta lo que abre el tablero: sólo lo periódico (D-55, F36.P3.T3). Lo
// permanente lo marca el menú y está en «Bandejas».
const homeProcesses = computed(() => {
  const processMap = new Map();
  homeCargos.value.forEach((cargo) => {
    asHomeArray(cargo?.processes).filter((process) => !process?.permanente).forEach((process) => {
      const key = String(process?.edicion_de_proceso_id || process?.id || process?.name || processMap.size);
      if (!processMap.has(key)) {
        processMap.set(key, {
          ...process,
          cargoName: cargo.name
        });
      }
    });
  });
  return Array.from(processMap.values()).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
});

const homePrimaryProcess = computed(() => (
  homeProcesses.value.find((process) => process?.access_source === 'process')
  || homeProcesses.value[0]
  || null
));

const homeDossierCounts = computed(() => {
  const dossier = homeDossier.value || {};
  const investigacion = dossier.investigacion || {};
  return {
    titulos: countHomeArray(dossier.titulos),
    experiencia: countHomeArray(dossier.experiencia),
    referencias: countHomeArray(dossier.referencias),
    formacion: countHomeArray(dossier.formacion),
    certificaciones: countHomeArray(dossier.certificaciones),
    investigacion: countHomeArray(investigacion.articulos)
      + countHomeArray(investigacion.libros)
      + countHomeArray(investigacion.ponencias)
      + countHomeArray(investigacion.tesis)
      + countHomeArray(investigacion.proyectos)
  };
});

const homeDossierRows = computed(() => [
  { key: 'titulos', label: 'Titulos', count: homeDossierCounts.value.titulos, icon: IconFileCheck },
  { key: 'experiencia', label: 'Experiencia', count: homeDossierCounts.value.experiencia, icon: IconBriefcase },
  { key: 'formacion', label: 'Formacion', count: homeDossierCounts.value.formacion, icon: IconChecklist },
  { key: 'certificaciones', label: 'Certificaciones', count: homeDossierCounts.value.certificaciones, icon: IconCircleCheck },
  { key: 'investigacion', label: 'Investigacion', count: homeDossierCounts.value.investigacion, icon: IconFiles },
  { key: 'referencias', label: 'Referencias', count: homeDossierCounts.value.referencias, icon: IconUserCheck }
]);

const homeDossierTotal = computed(() =>
  homeDossierRows.value.reduce((total, row) => total + Number(row.count || 0), 0)
);

const homeDossierCompletion = computed(() => {
  const totalSections = homeDossierRows.value.length;
  if (!totalSections) return 0;
  const completedSections = homeDossierRows.value.filter((row) => Number(row.count || 0) > 0).length;
  return Math.round((completedSections / totalSections) * 100);
});

// El centro documental es el archivo de lo cerrado (D-57): su tarjeta cuenta lo terminado y lo
// rechazado. Lo pendiente de entregar ya no sale de aquí: lo da el menú (`entregasPendientes`).
const homeDocumentCount = computed(() => documentCenterItems.value.length);
const homeClosedCount = (cierre) => documentCenterItems.value.filter((item) => item?.cierre === cierre).length;
const homePendingFillCount = computed(() => entregasPendientes.value);
const homeSignatureCount = computed(() => homeSignatureItems.value.length);

const homeErrorMessage = computed(() =>
  homeDossierError.value
  || homeSignatureError.value
  || documentCenterError.value
  || menuError.value
);

const homeStats = computed(() => [
  {
    label: 'Unidades',
    value: homeUnitCount.value,
    detail: homePlural(homeCargoCount.value, 'cargo', 'cargos'),
    ilustracion: 'mis-unidades',
    // Las unidades se recorren en «Mis procesos», cuyo primer nivel son ellas (F32.P4.T5).
    abrir: () => abrirMisProcesos()
  },
  {
    label: 'Procesos',
    value: homeProcesses.value.length,
    detail: homePrimaryProcess.value?.name || 'Sin procesos activos',
    ilustracion: 'mis-procesos',
    abrir: () => abrirMisProcesos()
  },
  {
    label: 'Documentos',
    value: homeDocumentCount.value,
    detail: `${homePlural(homeClosedCount('terminado'), 'terminado')} · ${homePlural(homeClosedCount('rechazado'), 'rechazado')}`,
    ilustracion: 'centro-documental',
    abrir: () => navigateToDocumentCenterPage()
  },
  {
    label: 'Firmas',
    value: homeSignatureCount.value,
    detail: homeSignatureCount.value ? 'Accion requerida' : 'Sin pendientes',
    ilustracion: 'centro-de-firmas',
    abrir: () => navigateToGlobalSignaturePage()
  },
  {
    label: 'Dossier',
    value: `${homeDossierCompletion.value}%`,
    detail: homePlural(homeDossierTotal.value, 'registro', 'registros'),
    ilustracion: 'mi-dossier',
    abrir: () => navigateTo('perfil')
  }
]);

// LO PENDIENTE DE LA CUENTA (F32.P4.T2, F32.P4.T6): lo que tiene que hacer —firmar, entregar,
// completar el dossier—, cada cosa con su acción directa. «Continuar proceso» abría la vista de un
// solo proceso y se retiró con ella (F25.P10.T17, D-51). «Centro documental»
// estaba aquí sin ser un pendiente: repetía la entrada del aside y se retiró.
const recibidosEnBandejas = computed(() => recibidosQueEsperan(bandejasDelMenu.value));
const obligacionesPorEmpezar = computed(() => obligacionesSinEntregas(emisionesMultiples.value));
const homeActions = computed(() => {
  const actions = [];
  if (homeSignatureCount.value) {
    actions.push({
      key: 'signatures',
      action: 'signatures',
      title: 'Firmas pendientes',
      description: `${homeSignatureCount.value} documento(s) esperan tu firma.`,
      ilustracion: 'centro-de-firmas',
      badge: String(homeSignatureCount.value)
    });
  }
  if (homePendingFillCount.value) {
    actions.push({
      key: 'documents-fill',
      // Abre «Mis procesos», donde se entrega (D-57, F36.P9.T4). Abría el centro documental filtrado.
      action: 'procesos',
      title: 'Entregas pendientes',
      description: `${homePendingFillCount.value} entregable(s) requieren completar información.`,
      ilustracion: 'tareas',
      badge: String(homePendingFillCount.value)
    });
  }
  // LO RECIBIDO EN LAS BANDEJAS que espera por la persona (F36.P3.T7): un encargo, o lo de un
  // proceso permanente. La cifra la da el servidor, la misma de las tarjetas de «Bandejas».
  if (recibidosEnBandejas.value) {
    actions.push({
      key: 'bandejas',
      action: 'bandejas',
      title: 'Recibidos en bandejas',
      description: `${recibidosEnBandejas.value} recibido(s) en tus bandejas esperan por ti.`,
      ilustracion: 'bandejas',
      badge: String(recibidosEnBandejas.value)
    });
  }
  // LAS OBLIGACIONES DE VARIAS ENTREGAS QUE AÚN NO TIENEN NINGUNA (F36.P2.T3): recién lanzadas no
  // crean entregable, así que «Entregas pendientes» no las cuenta. La cifra sale del menú.
  if (obligacionesPorEmpezar.value) {
    actions.push({
      key: 'obligaciones-sin-entregas',
      action: 'procesos',
      title: 'Obligaciones sin entregas',
      description: `${obligacionesPorEmpezar.value} obligación(es) de varias entregas esperan la primera.`,
      ilustracion: 'una-de-varias',
      badge: String(obligacionesPorEmpezar.value)
    });
  }
  if (homeDossierCompletion.value < 100) {
    actions.push({
      key: 'profile',
      action: 'profile',
      title: 'Completar dossier',
      description: `Tu perfil profesional registra ${homeDossierCompletion.value}% de secciones con datos.`,
      ilustracion: 'mi-dossier'
    });
  }
  if (!actions.length) {
    actions.push({
      key: 'profile-default',
      action: 'profile',
      title: 'Cuenta al dia',
      description: 'No hay pendientes operativos detectados para esta cuenta.',
      ilustracion: 'al-dia'
    });
  }
  return actions.slice(0, 4);
});

/* «MIS PLANTILLAS» EN LA PORTADA (dueño, 2026-12-04, F25.P3.T17). El panel «Accesos» se había
   retirado porque sus cuatro tarjetas repetían el aside; vuelve con una sola, la que el dueño pidió
   aquí: las plantillas propias no son un pendiente y no tenían otra puerta que el encargo. */
const homeAccesos = [
  {
    key: 'templates',
    action: 'templates',
    title: 'Mis plantillas',
    description: 'Las plantillas que creaste al encargar: descárgalas, cámbiales el nombre o retíralas.',
    ilustracion: 'mis-plantillas'
  }
];

/* La pestaña Inicio, que es la portada: lo pendiente (F32.P4.T8) y, al lado, los accesos. */
const seccionesDeInicio = computed(() => [
  { key: "acciones", titulo: "Acciones pendientes", icono: IconListCheck, items: homeActions.value },
  { key: "accesos", titulo: "Accesos", icono: IconTemplate, items: homeAccesos }
]);

/* La pestaña Resumen: las estadísticas de la cuenta. */
const seccionesDeResumen = computed(() => [
  { key: "estadisticas", titulo: "Estadísticas de cuenta", icono: IconChartPie, items: homeStats.value }
]);

const applyMenuCargos = (cargos) => {
  menuCargos.value = (cargos ?? []).map((cargo, index) => ({
    ...cargo,
    open: index === 0
  }));
};

const selectConsolidated = () => {
  selectedGroupId.value = null;
  applyMenuCargos(consolidatedCargos.value);
};

const selectUnitOption = (unit) => {
  if (!unit) {
    selectedGroupId.value = null;
    applyMenuCargos(consolidatedCargos.value);
  } else {
    selectedGroupId.value = unit.id;
    const cargos = (unit.cargos || []).map((c) => ({
      ...c,
      processes: (c.processes || []).slice().sort((a, b) => a.name.localeCompare(b.name))
    }));
    cargos.sort((a, b) => a.name.localeCompare(b.name));
    applyMenuCargos(cargos);
  }
};

const resetTaskListFilters = () => {
  taskListFilters.value = { year: 'all' };
};

// «MIS PROCESOS» TIENE RUTA PROPIA, /home/procesos (2026-12-04): la pinta esta misma vista, porque las
// acciones de cada tarjeta (subir, firmar, el detalle) viven aquí. Si se pide desde otra ruta, se
// navega y la vista que se monta la abre sola (`abrirSeccionPedida`).
const abrirMisProcesos = async () => {
  if (route.name !== 'home-processes') {
    await router.push({ name: 'home-processes' });
    return;
  }
  resetProcessPanelState();
  resetTaskListFilters();
  showProcessesPanel.value = true;
  selectedConsolidatedProcessIds.value = consolidatedCargoProcesses.value
    .map((p) => String(p.edicion_de_proceso_id || p.id));
  await loadSelectedProcessPanels();
};

const cerrarMisProcesos = () => router.push({ name: 'home' });

// Las secciones que se piden por `?section=<clave>`: los mismos destinos que las tarjetas del
// dashboard. El aside ya no es de esta vista (F33.P3.T4): lo monta el shell.
const openWorkspaceSection = (key) => {
  const destinos = {
    processes: abrirMisProcesos,
    signatures: navigateToGlobalSignaturePage,
    documents: navigateToDocumentCenterPage,
    dossier: () => navigateTo('perfil'),
  };
  destinos[key]?.();
};

// «Mis procesos» tiene ruta propia (`/home/procesos`, 2026-12-04) y se abre al montar, tras cargar
// el menú, porque el tablero carga los procesos que el menú nombra. La query vieja
// `?section=processes` (F32.P3.T6) pasa por `openWorkspaceSection` y empuja a esa ruta. Las demás
// secciones siguen en la query, y NO se limpia: `App.vue` pinta el <router-view> con
// `:key="route.fullPath"`, así que un `router.replace` a /home remonta la vista y cierra lo que se
// acaba de abrir (medido: la portada volvía a salir sola).
const abrirSeccionPedida = () => {
  if (route.name === 'home-processes') {
    abrirMisProcesos();
    return;
  }
  if (showBandejas.value) {
    cargarBandeja();
    return;
  }
  const seccion = route.query.section;
  if (typeof seccion === 'string' && seccion) openWorkspaceSection(seccion);
};

const navigateToDocumentCenterPage = async () => {
  await router.push({ name: 'home-documents' });
};

const navigateToGlobalSignaturePage = async () => {
  await router.push({ name: 'home-signatures' });
};

const {
  processActionMessage,
  processPanelError,
  processPanelLoading,
  selectedProcessPanels,
  loadProcessPanelsForProcesses,
  loadSelectedProcessPanels,
  refreshActiveProcessPanel,
  resetProcessPanelState,
  setProcessActionInfo,
} = useProcessPanels({
  activeConsolidatedUnitTab,
  consolidatedCargoProcesses,
  currentUserId,
  processPanelService,
  resetTaskListFilters,
  selectedConsolidatedProcessIds,
  // Hay paneles abiertos en el tablero y en una bandeja: los dos se refrescan tras una acción.
  showProcessesPanel: hayPanelesAbiertos,
});

// ABRIR UNA BANDEJA: carga los paneles de sus configuraciones, como el tablero carga los suyos, y
// elige el lado. Se llama al montar (la bandeja va en la ruta) y después de crear algo en ella: lo
// recién creado puede ser de una configuración que la bandeja aún no cargaba.
const cargarBandeja = async ({ conservarLado = false } = {}) => {
  if (!bandejaAbierta.value) return;
  if (!conservarLado) resetProcessPanelState();
  selectedConsolidatedProcessIds.value = consolidatedCargoProcesses.value.map((p) => String(p.edicion_de_proceso_id));
  await loadProcessPanelsForProcesses(consolidatedCargoProcesses.value, { resetFilters: !conservarLado });
  if (!conservarLado) ladoElegido.value = ladoInicial(route.query.lado, bandejaArmada.value.totales);
};
// Lo que se refresca tras crear: en una bandeja, la bandeja entera, y se pasa a «Enviados», que es
// donde está lo recién creado; en el tablero, sus paneles.
const refrescarLoAbierto = async () => {
  if (!bandejaAbierta.value) {
    await refreshActiveProcessPanel();
    return;
  }
  await cargarBandeja({ conservarLado: true });
  ladoElegido.value = 'enviado';
};

const {
  canApproveFillRequestForPayload,
  canRejectFillRequestForPayload,
  canReturnFillRequestForPayload,
  canStartDeliverableAction,
  currentUserCanOperateFillStep,
  getCurrentFillWorkflowRequest,
  getCurrentSignatureRequestsFromSubject,
  getCurrentSignatureStepOrder,
  getDeliverableCardState,
  getDeliverableIdentidad,
  getDeliverableCurrentResponsibility,
  getDeliverableDueState,
  getDeliverablePeriodLabel,
  getDeliverableProcessLabel,
  getDeliverableProgress,
  debeTrazarRecorrido,
  getDeliverableSubject,
  getDeliverableUnitLabel,
  getDeliverableWorkspacePayload,
  getFileExtension,
  getFillApproveActionLabelForPayload,
  getFillRequestId,
  getSignatureStepAssignedSummary,
  getUploadActionLabel,
  hasDeliverableBeenStarted,
  hasFillWorkflowActivity,
  isFillRequestActionableByCurrentUser,
  isPdfWorkingFile,
  isReviewFillRequestForPayload,
  shouldShowManageFill,
  shouldShowResetWorkflow,
  shouldShowSign,
  shouldShowSignatureFlow,
  shouldShowStartDeliverable,
  shouldShowUploadDeliverable,
  subjectHasWorkingArtifact,
} = useDeliverableView({
  currentUser,
  currentUserId,
  deliverableWorkspaceState,
  startedDeliverableIds,
  unitGroups,
  userFullName,
  userUnits,
});

const {
  recipientQuery,
  recipientResults,
  recipientSearching,
  searchRecipients,
  clearRecipientSearch,
} = useRecipientSearch({ currentUserId, processPanelService });

const {
  flowEntrega,
  flowFirma,
  flowPickerTarget,
  flowPickerMode,
  flowCatalog,
  flowCargoForm,
  openFlowPicker,
  addFlowPerson,
  addFlowCargo,
  removeFromEntrega,
  removeFirmaStep,
  removeSignerFromStep,
  primaryRecipientFromFlow,
  resetFlowBuilder,
} = useFlowBuilder({ clearRecipientSearch, currentUserId, processPanelService });
// Firmas y centro documental ya tienen ruta y vista propias, asi que HomeView solo sirve /home: se acabo
// el conmutador de modo. Con el se van las guardas de workspaceRouteMode que ensuciaban media pantalla.


// El año de una tarea sale de sus fechas (D-52: las fechas son de la tarea, no del nombre del
// periodo). Las fechas centinela de lo permanente (1900, 9999) no dan año.
const anioDeLaTarea = (task) => String(task.start_date || task.end_date || '').match(/^(20\d{2})/)?.[1] || '';

const taskFilterYears = computed(() => {
  const years = new Set();
  aggregatedProcessTasks.value.forEach((task) => {
    const year = anioDeLaTarea(task);
    if (year) years.add(year);
  });
  return Array.from(years).sort((a, b) => Number(b) - Number(a));
});

// Las tareas de todos los paneles del tablero, cada una con su configuración y el nombre de su proceso.
const aggregatedProcessTasks = computed(() => tareasDeLosPaneles(selectedProcessPanels.value));

const filteredProcessTasks = computed(() => aggregatedProcessTasks.value.filter((task) => {
  if (taskListFilters.value.year === 'all') return true;
  return anioDeLaTarea(task) === taskListFilters.value.year;
}));

const { isDeliverableCollapsed, toggleDeliverableCard } = useDeliverableCollapse();

const entregablesDe = (tasks) => tasks.flatMap((task) =>
  (task.items || []).map((item) => ({
    key: `${task.id}-${item.id}`,
    task,
    item,
    edicionDeProcesoId: task.__edicionDeProcesoId || null,
    processName: task.__processName || '',
  }))
);

// EL TABLERO DE «MIS PROCESOS». Toma las tareas ya filtradas por año y no quita lo terminado: tiene
// su columna. Lo demás —relación, unidad, cargo, columnas y carriles— lo decide armarTablero.
const entregablesDelTablero = computed(() => entregablesDe(filteredProcessTasks.value));

// EL DETALLE SEGÚN SU NATURALEZA (F36.P5.T8). Las hermanas y la tarjeta de origen se buscan en
// TODO lo cargado, sin el filtro de año: el detalle no depende de lo que el tablero enseña.
const entregablesCargados = computed(() => entregablesDe(aggregatedProcessTasks.value));
const naturalezaDelDetalle = computed(() => {
  const itemId = deliverableWorkspaceSubject.value?.itemId;
  const propio = itemId ? entregablesCargados.value.find((entregable) => Number(entregable.item?.id) === Number(itemId)) : null;
  return propio
    ? naturalezaDelEntregable(propio.item, { yo: currentUserId.value, entregables: entregablesCargados.value, estadoDe: getDeliverableCardState })
    : null;
});
const abrirOtroDetalle = (entregable) => openDeliverableWorkspaceModal(getDeliverableWorkspacePayload(entregable));

// LA BANDEJA ABIERTA: de los entregables cargados, los que el servidor marcó para ella, repartidos
// por lado y por estado. La de «Encargo» lleva el origen a la vista, en carriles (bandejas.js).
const bandejaArmada = computed(() => armarBandeja(
  entregablesDeLaBandeja(entregablesDelTablero.value, bandejaAbierta.value?.clave || ''),
  { estadoDe: getDeliverableCardState, lado: ladoElegido.value, porOrigen: Boolean(bandejaAbierta.value?.encargo) },
));
const pestanasDeLaBandeja = computed(() => LADOS.map((lado) => ({ ...lado, cifra: bandejaArmada.value.cifras[lado.clave] || 0 })));
const mensajeDeBandejaVacia = computed(() => (ladoElegido.value === 'enviado'
  ? 'No has enviado nada por aquí todavía.'
  : 'No has recibido nada por aquí todavía.'));

// Al tablero sólo va lo periódico: lo que el servidor no mandó a ninguna bandeja (D-55).
const tablero = computed(() => armarTablero(entregablesDelTableroPeriodico(entregablesDelTablero.value), {
  estadoDe: getDeliverableCardState,
  unidades: filtroUnidades.value,
  cargos: filtroCargos.value,
  carriles: carrilesDelTablero.value,
}));

const limpiarFiltrosDelTablero = () => {
  filtroUnidades.value = [];
  filtroCargos.value = [];
  taskListFilters.value = { ...taskListFilters.value, year: 'all' };
};

const mensajeDeTableroVacio = computed(() => {
  if (filtroUnidades.value.length || filtroCargos.value.length || taskListFilters.value.year !== 'all') {
    return 'No hay entregables con estos filtros.';
  }
  return 'No tienes obligaciones por ahora.';
});

const loadDocumentCenterPage = async () => {
  const userId = currentUserId.value;
  if (!userId) return;
  documentCenterError.value = '';
  try {
    const response = await processPanelService.getDocumentCenter(userId);
    documentCenterItems.value = Array.isArray(response?.documents) ? response.documents : [];
  } catch (error) {
    console.error('Error al cargar el centro documental:', error);
    documentCenterItems.value = [];
    documentCenterError.value = error?.response?.data?.message || 'No se pudo cargar el centro documental.';
  } finally {
  }
};

const loadHomeDossier = async () => {
  homeDossierError.value = '';
  try {
    const response = await DossierService.getDossier();
    homeDossier.value = response?.data || null;
  } catch (error) {
    console.error('Error al cargar el dossier de Home:', error);
    homeDossier.value = null;
    homeDossierError.value = resolveApiErrorMessage(error, 'No se pudo cargar el dossier.');
  } finally {
  }
};

const loadHomeSignatureCenter = async () => {
  const userId = currentUserId.value;
  if (!userId) return;
  homeSignatureError.value = '';
  try {
    const response = await processPanelService.getSignatureCenter(userId);
    homeSignatureItems.value = Array.isArray(response?.signatures) ? response.signatures : [];
  } catch (error) {
    console.error('Error al cargar firmas pendientes de Home:', error);
    homeSignatureItems.value = [];
    homeSignatureError.value = resolveApiErrorMessage(error, 'No se pudo cargar la bandeja de firmas.');
  } finally {
  }
};

const loadHomeData = async () => {
  await Promise.all([
    loadDocumentCenterPage(),
    loadHomeSignatureCenter(),
    loadHomeDossier()
  ]);
};

const runHomeAction = async (target) => {
  const action = typeof target === 'string' ? target : target?.action;
  if (action === 'signatures') {
    await navigateToGlobalSignaturePage();
    return;
  }
  if (action === 'profile') {
    navigateTo('perfil');
    return;
  }
  if (action === 'procesos') {
    await abrirMisProcesos();
    return;
  }
  if (action === 'templates') {
    await router.push({ name: 'home-templates' });
    return;
  }
  if (action === 'bandejas') {
    // Con una sola bandeja con algo pendiente se abre ésa; con varias, la página de tarjetas.
    const conPendientes = bandejasDelMenu.value.filter((bandeja) => Number(bandeja.recibidos_pendientes || 0) > 0);
    await router.push({ name: 'home-bandejas', params: conPendientes.length === 1 ? { bandeja: conPendientes[0].clave } : {} });
  }
};

const handleHomeDossierUpdated = () => loadHomeDossier();

// «ENCARGAR» DESDE EL DETALLE DE UNA TARJETA (D-50, D-55, F36.P4.T1). Sólo desde una tarjeta del
// tablero —lo que el servidor no manda a ninguna bandeja—: lo que ya está en una bandeja es un
// encargo o lo de un proceso permanente, y de ahí no cuelga otro. Hasta F36.P5.T3 la pregunta no
// tenía respuesta: el sujeto no traía `bandeja` (`buildDeliverableSubject` no la copiaba) y
// «Encargar» salía en todas partes.
const puedeEncargarDesdeLaTarjeta = computed(() => Boolean(deliverableWorkspaceSubject.value) && !deliverableWorkspaceSubject.value.bandeja);
const encargarDesdeLaTarjeta = () => {
  const subject = deliverableWorkspaceSubject.value ? getDeliverableSubject(deliverableWorkspaceSubject.value) : null;
  if (!subject?.taskId) {
    setProcessActionInfo('No se pudo resolver la tarea de esta tarjeta para encargar.', 'error');
    return;
  }
  deliverableWorkspaceModalInstance?.hide();
  openGeneralTaskModal({
    sourceTaskId: subject.taskId,
    sourceTaskItemId: subject.itemId,
    unitId: subject.scopeUnitId || subject.originUnitId || null,
  });
};

const loadUserMenu = async () => {
  const userId = currentUser.value?.id ?? currentUser.value?._id;
  if (!userId) {
    return;
  }
  menuLoading.value = true;
  menuError.value = '';

  try {
    const data = await menuService.getUserMenu(userId);
    userUnits.value = Array.isArray(data?.units) ? data.units : [];
    unitGroups.value = Array.isArray(data?.unit_groups) ? data.unit_groups : [];
    consolidatedCargos.value = Array.isArray(data?.consolidated) ? data.consolidated : [];
    procesosConEntregables.value = Array.isArray(data?.con_entregables) ? data.con_entregables : [];
    bandejasDelMenu.value = Array.isArray(data?.bandejas) ? data.bandejas : [];
    emisionesMultiples.value = Array.isArray(data?.emisiones_multiples) ? data.emisiones_multiples : [];
    entregasPendientes.value = Number(data?.entregas_pendientes || 0);
    puestosParaEncargar.value = Array.isArray(data?.puestos) ? data.puestos : [];

    if (!unitGroups.value.length && userUnits.value.length) {
      unitGroups.value = [
        {
          id: 'units',
          name: 'Unidades',
          label: 'Unidades',
          units: userUnits.value
        }
      ];
    }

    if (userUnits.value.length) {
      // Default: seleccionar primera unidad (la carrera/área directa del usuario)
      selectUnitOption(userUnits.value[0]);
    } else if (consolidatedCargos.value.length) {
      selectConsolidated();
    } else {
      applyMenuCargos([]);
      selectedGroupId.value = null;
    }
  } catch (error) {
    console.error('Error al cargar el menú del usuario:', error);
    menuError.value = 'No se pudo cargar el menú del usuario.';
  } finally {
    menuLoading.value = false;
  }
};

onMounted(async () => {
  if (isClient) {
    window.addEventListener('dossier-updated', handleHomeDossierUpdated);
  }

  if (documentSignModal.value?.el) {
    documentSignModalInstance = Modal.getOrCreateInstance(documentSignModal.value.el);
    documentSignModal.value.el.addEventListener('hidden.bs.modal', () => {
      embeddedSignerRef.value?.resetToStart?.();
    });
  }
  if (deliverableWorkspaceModal.value?.el) {
    deliverableWorkspaceModalInstance = Modal.getOrCreateInstance(deliverableWorkspaceModal.value.el);
    deliverableWorkspaceModal.value.el.addEventListener('hidden.bs.modal', () => {
      fillWorkflowState.value = {
        subject: null,
        request: null,
        note: '',
        error: ''
      };
      signatureFlowState.value = {
        loading: false,
        error: '',
        subject: null,
        documentVersionId: null,
        snapshot: null
      };
      deliverableWorkspaceState.value = { tab: 'summary' };
    });
  }
  if (deliverableUploadModal.value?.el) {
    deliverableUploadModalInstance = Modal.getOrCreateInstance(deliverableUploadModal.value.el);
    deliverableUploadModal.value.el.addEventListener('hidden.bs.modal', () => {
      selectedDeliverableUploadFile.value = null;
      pendingDeliverableUploadTarget.value = null;
    });
  }
  if (deliverableSignResultModal.value?.el) {
    deliverableSignResultModalInstance = Modal.getOrCreateInstance(deliverableSignResultModal.value.el);
    deliverableSignResultModal.value.el.addEventListener('hidden.bs.modal', () => {
      deliverableSignResultState.value = {
        success: true,
        message: '',
        signedPath: '',
        fileName: 'documento_firmado.pdf',
      };
    });
  }
  
  await loadUserMenu();
  abrirSeccionPedida();
  await loadHomeData();
});
// Aqui vivia un watch(route.fullPath) que recargaba los datos al cambiar de ruta. Existia solo porque
// /home, /home/documentos y /home/firmas compartian este componente: vue-router reutilizaba la instancia,
// onMounted no se volvia a disparar, y habia que suplirlo a mano. Con cada pantalla en su vista, HomeView
// solo sirve /home; venir de otra ruta lo remonta y onMounted hace su trabajo. Deuda estructural, no
// diseno: se va con la causa.

onBeforeUnmount(() => {
  if (isClient) {
    window.removeEventListener('dossier-updated', handleHomeDossierUpdated);
  }
});

const navigateTo = (destination) => {
  switch (destination) {
    case 'perfil':
    default:
      router.push('/perfil');
      break;
  }
};

const {
  generalTaskModal,
  generalTaskForm,
  generalTaskSubmitting,
  generalTaskError,
  isSendFlowModal,
  puestosDeOrigen,
  showOrigenSelect,
  origenLabel,
  generalTaskModalTitle,
  misPlantillas,
  openGeneralTaskModal,
  submitGeneralTask,
} = useGeneralTask({
  currentUserId,
  processPanelService,
  puestosParaEncargar,
  loadUserMenu,
  setProcessActionInfo,
  refreshActiveProcessPanel: refrescarLoAbierto,
  clearRecipientSearch,
  resetFlowBuilder,
  flowEntrega,
  flowFirma,
  primaryRecipientFromFlow,
});

// Crear desde una bandeja abre el mismo formulario, con el contexto que dice la acción
// (bandejas.js): el encargo libre, o lo de un proceso permanente colgado de la tarea de la unidad.
const crearEnLaBandeja = (accion) => openGeneralTaskModal(accion.contexto);
// «Nueva entrega» de una obligación de varias entregas (D-48, F36.P2.T3): el mismo formulario con el
// vínculo de recorrido fijo, que sólo pide la etiqueta. Ni plantilla, ni destinatario, ni recorrido.
const nuevaEntregaDeLaObligacion = (fila) => openGeneralTaskModal(fila.contexto);

/* UN SOLO AVISO POR ACCIÓN (F25.P12.T8): iniciar, subir y enviar o aprobar daban este modal Y la
   línea de aviso del panel con el mismo texto. El de éxito es el modal; la línea queda para errores. */
const openDeliverableOperationModal = (payload = {}) => {
  deliverableOperationState.value = {
    title: payload.title || 'Proceso del entregable',
    type: payload.type || 'info',
    message: payload.message || '',
    detail: payload.detail || ''
  };
  deliverableOperationModalInstance = Modal.getOrCreateInstance(deliverableOperationModal.value?.el);
  deliverableOperationModalInstance?.show();
};

const sanitizeEmbeddedSignSuccessMessage = (message) => {
  const raw = String(message || '').trim();
  if (!raw) {
    return 'La firma del entregable se registró correctamente.';
  }
  const warningIndex = raw.indexOf(' Advertencia: ');
  if (warningIndex > -1) {
    return raw.slice(0, warningIndex).trim();
  }
  return raw;
};

const openDeliverableSignResultModal = (payload = {}) => {
  deliverableSignResultState.value = {
    success: payload.success !== false,
    message: payload.message || 'La firma del entregable se registró correctamente.',
    signedPath: payload.signedPath || '',
    fileName: payload.fileName || 'documento_firmado.pdf',
  };
  deliverableSignResultModalInstance = Modal.getOrCreateInstance(deliverableSignResultModal.value?.el);
  deliverableSignResultModalInstance?.show();
};

const openDeliverableResetModal = (payload) => {
  deliverableResetState.value = {
    target: getDeliverableSubject(payload),
    submitting: false,
    error: '',
  };
  deliverableResetModalInstance = Modal.getOrCreateInstance(deliverableResetModal.value?.el);
  deliverableResetModalInstance?.show();
};

const closeDeliverableResetModal = () => {
  deliverableResetState.value = {
    target: null,
    submitting: false,
    error: '',
  };
  deliverableResetModalInstance?.hide();
};

const openDeliverableUploadModal = (payload) => {
  pendingDeliverableUploadTarget.value = payload;
  selectedDeliverableUploadFile.value = null;
  deliverableUploadModalInstance = Modal.getOrCreateInstance(deliverableUploadModal.value?.el);
  deliverableUploadModalInstance?.show();
};

const closeDeliverableUploadModal = () => {
  deliverableUploadModalInstance?.hide();
};

const loadFillWorkflowState = (payload = {}) => {
  const subject = getDeliverableSubject(payload);
  const request = getCurrentFillWorkflowRequest(payload);
  fillWorkflowState.value = {
    subject,
    request,
    note: '',
    error: ''
  };
};

// EL ÚNICO PANEL EN PANTALLA, si es uno. Sólo entonces «el proceso de la pantalla» existe, y sólo lo
// usa el botón global del chat. Con varios es `null`: no hay un primero al que caer (F36.P6.T9).
const elUnicoPanel = computed(() => (
  selectedProcessPanels.value.length === 1 ? selectedProcessPanels.value[0]?.panel || null : null
));

// La unidad del hilo. La de un entregable es la SUYA (la de su tarea) y nada más: si no la trae, no
// se le presta la de un panel. Sin entregable —el botón global— es la del único panel, si es una.
const resolvePreferredChatScopeUnitId = (payload = null) => {
  if (payload) {
    return Number(getDeliverableSubject(payload)?.scopeUnitId || 0) || null;
  }
  const scopeIds = Array.isArray(elUnicoPanel.value?.definition?.chat_context?.accessible_scope_unit_ids)
    ? elUnicoPanel.value.definition.chat_context.accessible_scope_unit_ids
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value) && value > 0)
    : [];
  if (scopeIds.length === 1) {
    return scopeIds[0];
  }
  return null;
};

const persistWorkspaceChatContext = ({ processId, scopeUnitId = null, title = '', accessibleScopeUnitIds = [] } = {}) => {
  if (typeof window === 'undefined') return;
  const normalizedProcessId = Number(processId || 0) || null;
  if (!normalizedProcessId) {
    window.sessionStorage.removeItem(WORKSPACE_CHAT_CONTEXT_KEY);
    return;
  }

  const nextValue = {
    processId: normalizedProcessId,
    scopeUnitId: Number(scopeUnitId || 0) || null,
    title: String(title || ''),
    accessibleScopeUnitIds: Array.isArray(accessibleScopeUnitIds) ? accessibleScopeUnitIds : []
  };

  window.sessionStorage.setItem(WORKSPACE_CHAT_CONTEXT_KEY, JSON.stringify(nextValue));
  window.dispatchEvent(new CustomEvent('workspace-chat:context-updated', { detail: nextValue }));
};

// El hilo que se abre es el del ENTREGABLE: su proceso, la unidad de su tarea y el nombre de su
// proceso. Nada de esto sale del panel seleccionado, que en el tablero es sólo el primero cargado.
const openWorkspaceProcessChat = ({ processId, scopeUnitId = null, title = '', openConversation = false } = {}) => {
  const normalizedProcessId = Number(processId || 0) || null;
  if (!normalizedProcessId) {
    setProcessActionInfo('No se pudo resolver el proceso asociado al chat.', 'error');
    return;
  }

  const normalizedScopeUnitId = Number(scopeUnitId || 0) || null;
  const detail = {
    processId: normalizedProcessId,
    scopeUnitId: normalizedScopeUnitId,
    title: title || 'Proceso',
    accessibleScopeUnitIds: normalizedScopeUnitId ? [normalizedScopeUnitId] : [],
    openConversation
  };

  persistWorkspaceChatContext(detail);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('workspace-chat:open-process', { detail }));
  }
};

// El botón global del chat hereda un proceso sólo cuando en pantalla hay UNO. Con varios paneles
// cargados —el tablero— «el proceso» no existe: antes se guardaba el del primero, y el botón global
// daba el mismo 403 que la tarjeta a quien no tenía entregables en él (F36.P1.T2). Con varios, el
// contexto es el del último chat que la persona abrió desde una tarjeta, y no se pisa.
watch(
  () => [
    selectedProcessPanels.value.length,
    elUnicoPanel.value?.definition?.chat_context?.process_id,
    elUnicoPanel.value?.definition?.chat_context?.accessible_scope_unit_ids,
    elUnicoPanel.value?.definition?.name,
  ],
  () => {
    if (selectedProcessPanels.value.length > 1) return;
    persistWorkspaceChatContext({
      processId: elUnicoPanel.value?.definition?.chat_context?.process_id,
      scopeUnitId: resolvePreferredChatScopeUnitId(),
      title: elUnicoPanel.value?.definition?.name || 'Proceso',
      accessibleScopeUnitIds: elUnicoPanel.value?.definition?.chat_context?.accessible_scope_unit_ids || []
    });
  },
  { immediate: true, deep: true }
);

const shouldShowTemplateDownload = (payload) => {
  const subject = getDeliverableSubject(payload);
  return Boolean(subject.actions?.can_download_template && hasDeliverableBeenStarted(payload));
};

/* LA CABECERA Y «QUÉ TE TOCA» DEL DETALLE (F36.P5.T2).
   La imagen y el rótulo son los de la columna del tablero en la que está la tarjeta: la misma
   cascada (`getDeliverableCardState`) y la misma imagen, no una segunda decisión. */
const columnaDelDetalle = computed(() => {
  const subject = deliverableWorkspaceSubject.value;
  if (!subject) return null;
  const estado = getDeliverableCardState(subject);
  return COLUMNAS.find((columna) => columna.clave === estado) || null;
});
const lineaDelDetalle = computed(() => {
  const subject = deliverableWorkspaceSubject.value;
  if (!subject) return '';
  const vence = getDeliverableDueState(subject);
  const plazo = vence.value === 'Sin vencimiento' ? vence.value : `Hasta el ${vence.value}`;
  return [getDeliverableProcessLabel(null, subject), getDeliverableUnitLabel(subject), plazo]
    .filter(Boolean)
    .join(' · ');
});
// Una sola acción principal. Con el archivo ya subido, lo que toca es enviarlo (o aprobarlo, si es
// una revisión); cambiarlo pasa a «Otras acciones».
const accionPrincipal = computed(() => {
  const subject = deliverableWorkspaceSubject.value;
  if (!subject) return null;
  // «Iniciar» es la principal sólo si el turno es tuyo (la columna «Por iniciar»). Si no, no se
  // ofrece en ningún sitio (F36.P6.T12): la frase dice quién lo tiene.
  if (shouldShowStartDeliverable(subject)) return columnaDelDetalle.value?.clave === 'start' ? 'iniciar' : null;
  if (shouldShowSign(subject)) return 'firmar';
  if (canApproveFillRequest.value) return 'aprobar';
  if (shouldShowUploadDeliverable(subject)) return 'subir';
  if (shouldShowOpenWorkspacePrimary(subject)) return 'recorrido';
  return null;
});
const fraseQueTeToca = computed(() => {
  const subject = deliverableWorkspaceSubject.value;
  if (!subject) return '';
  const frases = {
    iniciar: 'Te toca iniciar este entregable.',
    firmar: 'Te toca firmar el documento.',
    aprobar: isReviewFillStep.value ? 'Te toca revisar la entrega.' : 'Te toca enviar la entrega.',
    subir: 'Te toca subir el archivo de trabajo.',
  };
  if (frases[accionPrincipal.value]) return frases[accionPrincipal.value];
  // Lo cerrado, terminado o rechazado, comparte columna; la frase dice cuál (F36.P6.T13).
  if (columnaDelDetalle.value?.clave === 'done') {
    return `Está ${subject.cierre === 'rechazado' ? 'rechazado' : 'terminado'}: no queda nada por hacer.`;
  }
  return `Ahora no te toca nada: lo tiene ${getDeliverableCurrentResponsibility(subject).name}.`;
});

const shouldShowOpenWorkspacePrimary = (payload) => Boolean(
  !shouldShowStartDeliverable(payload)
  && !shouldShowUploadDeliverable(payload)
  && !shouldShowSign(payload)
  && (shouldShowManageFill(payload) || shouldShowSignatureFlow(payload))
);

// Quién revisa, devuelve y rechaza lo manda el servidor (D-56): una sola lectura, la de la vista.
const isReviewFillStep = computed(() => isReviewFillRequestForPayload(fillWorkflowState.value.subject));
const fillApproveActionLabel = computed(() => (isReviewFillStep.value ? 'Aprobar' : 'Enviar'));

const canOperateCurrentFillRequest = computed(() =>
  currentUserCanOperateFillStep(fillWorkflowState.value.subject)
  || isFillRequestActionableByCurrentUser(fillWorkflowState.value.request)
);
const canApproveFillRequest = computed(() => {
  const code = getFillRequestStatusCode(fillWorkflowState.value.request);
  return canOperateCurrentFillRequest.value
    && ['pendiente', 'en_progreso'].includes(code)
    && subjectHasWorkingArtifact(fillWorkflowState.value.subject);
});
const canReturnFillRequest = computed(() => canReturnFillRequestForPayload(fillWorkflowState.value.subject));
const canRejectFillRequest = computed(() => canRejectFillRequestForPayload(fillWorkflowState.value.subject));
const canReplacePreviewFillFile = computed(() =>
  Boolean(deliverablePreviewSource.value)
  && shouldShowUploadDeliverable(deliverablePreviewSource.value)
);
const canApprovePreviewFillRequest = computed(() =>
  Boolean(deliverablePreviewSource.value)
  && canApproveFillRequestForPayload(deliverablePreviewSource.value)
);
const canReturnPreviewFillRequest = computed(() =>
  Boolean(deliverablePreviewSource.value)
  && canReturnFillRequestForPayload(deliverablePreviewSource.value)
);
const canRejectPreviewFillRequest = computed(() =>
  Boolean(deliverablePreviewSource.value)
  && canRejectFillRequestForPayload(deliverablePreviewSource.value)
);
const hasDeliverablePreviewActions = computed(() =>
  canReplacePreviewFillFile.value
  || canApprovePreviewFillRequest.value
  || canReturnPreviewFillRequest.value
  || canRejectPreviewFillRequest.value
);

const deliverableCardHelpers = {
  getDeliverableCardState,
  getDeliverableIdentidad,
  isDeliverableCollapsed,
  getDeliverableUnitLabel,
  getDeliverablePeriodLabel,
  getDeliverableProgress,
  getDeliverableDueState,
  getDeliverableCurrentResponsibility,
  shouldShowStartDeliverable,
  canStartDeliverableAction,
  shouldShowUploadDeliverable,
  getUploadActionLabel,
  shouldShowSign,
  canApproveFillRequestForPayload,
  getFillApproveActionLabelForPayload,
  getDeliverableSubject,
  shouldShowTemplateDownload,
};

// Las props y los eventos de las tarjetas del tablero, montados con `v-bind` y `v-on`. Los manejadores
// van en flecha porque algunos se declaran más abajo.
const deliverableGridProps = computed(() => ({
  helpers: deliverableCardHelpers,
  processingFillItemId: processingFillItemId.value,
  fillWorkflowSubmitting: fillWorkflowSubmitting.value,
  isUploadingDeliverable: isUploadingDeliverable.value,
}));

const deliverableGridListeners = {
  toggle: (deliverable) => toggleDeliverableCard(deliverable),
  open: (deliverable) => openDeliverableWorkspaceModal(getDeliverableWorkspacePayload(deliverable)),
  start: (item) => startDeliverableFlow(item),
  upload: ({ item, files }) => handleInlineDeliverableUpload(item, files),
  sign: (item) => openDocumentSignFlow(item),
  approve: (item) => submitDeliverableCardFillAction(item, 'approve'),
  download: (item) => downloadDeliverableFile(item),
  template: (item) => handleDeliverableFutureAction('download_template', item),
  preview: (item) => previewDeliverableFile(item),
  chat: (item) => handleDeliverableFutureAction('process_chat', item),
};

// LA CONFIGURACIÓN DE UN ENTREGABLE ES LA SUYA, no la del filtro. Con «Todos los procesos» la
// pantalla enseña tarjetas de varias configuraciones a la vez, y cinco acciones (descargar la
// plantilla, subir el archivo, firmar, observar, reiniciar) mandaban la del proceso seleccionado:
// el servidor respondía 404 «No se encontró el entregable solicitado». Medido el 2026-12-04 con dos
// procesos. El filtro quedó entonces «de respaldo», y era la configuración del PRIMER panel: se
// quitó con el resto de respaldos al panel seleccionado (F36.P6.T9). Todo entregable de esta
// pantalla lleva la suya escrita (`tareasDeLosPaneles`); sin ella no hay a quién preguntar.
//
// El entregable llega en varias formas (la tarjeta, su detalle, ya normalizado): se normaliza aquí.
// Sin eso la subida del archivo, que recibe la tarjeta cruda, seguía cayendo en el filtro.
const definicionDelEntregable = (entregable) =>
  Number(
    entregable?.edicionDeProcesoId
    || getDeliverableSubject(entregable || {})?.edicionDeProcesoId
    || 0
  ) || null;

const fetchDeliverableFileBlob = async (payload, kind = 'best') => {
  const subject = getDeliverableSubject(payload);
  const userId = currentUserId.value;
  const definitionId = definicionDelEntregable(subject);
  return processPanelService.downloadDeliverableFile(userId, definitionId, subject.itemId, kind, {
    documentId: subject.documentId || null,
  });
};

const fetchSignedDeliverableResultBlob = async () => {
  const signedPath = String(deliverableSignResultState.value.signedPath || '').trim();
  if (!signedPath) {
    throw new Error('No se encontró el documento firmado para descargar.');
  }
  return pedirFirmado(signedPath);
};

const viewSignedDeliverableResult = async () => {
  try {
    const blob = await fetchSignedDeliverableResultBlob();
    abrirBlobEnPestana(blob);
  } catch (error) {
    setProcessActionInfo(
      error?.message || 'No se pudo visualizar el documento firmado.',
      'error'
    );
  }
};

const downloadSignedDeliverableResult = async () => {
  try {
    const blob = await fetchSignedDeliverableResultBlob();
    guardarBlob(blob, deliverableSignResultState.value.fileName || 'documento_firmado.pdf');
  } catch (error) {
    setProcessActionInfo(
      error?.message || 'No se pudo descargar el documento firmado.',
      'error'
    );
  }
};

// La vista previa y la descarga del fichero de un entregable viven en useDeliverableFilePreview: el
// centro documental las necesita igual y no puede depender de esta pantalla. Se le inyectan las tres
// piezas que si son de aqui: getDeliverableSubject (que enriquece con el proceso seleccionado), la
// peticion del blob, y el canal de avisos.
const {
  previewModal: deliverablePreviewModal,
  previewUrl: deliverablePreviewUrl,
  previewName: deliverablePreviewName,
  previewSource: deliverablePreviewSource,
  previewIsPdf: deliverablePreviewIsPdf,
  previewFile: previewDeliverableFile,
  downloadFile: downloadDeliverableFile,
  downloadPreviewed: downloadPreviewedFile,
  hidePreview: hideDeliverablePreview,
} = useDeliverableFilePreview({
  getSubject: getDeliverableSubject,
  fetchBlob: fetchDeliverableFileBlob,
  onError: (message) => setProcessActionInfo(message, 'error'),
});

const openPreviewDeliverableUploadModal = () => {
  if (!deliverablePreviewSource.value || isUploadingDeliverable.value) return;
  hideDeliverablePreview();
  openDeliverableUploadModal(deliverablePreviewSource.value);
};

const handleDeliverableFutureAction = (action, payload) => {
  const subject = getDeliverableSubject(payload);
  if (action === 'download_template') {
    downloadDeliverableTemplate(payload);
    return;
  }
  if (action === 'process_chat') {
    openWorkspaceProcessChat({
      processId: Number(subject.processId || 0),
      scopeUnitId: resolvePreferredChatScopeUnitId(payload),
      // Un encargo libre dice «Encargo libre» (F36.P10.T6); el título que queda es el del hilo, que
      // el servidor escribe con la misma marca. Éste sólo se ve mientras el hilo carga.
      title: procesoQueSeLee(payload, payload?.process_name || payload?.processName),
      openConversation: true
    });
    return;
  }
};

const startDeliverableFlow = async (payload) => {
  const subject = getDeliverableSubject(payload);
  // Recorrido libre que nadie ha trazado (F36.P8.T12): «Iniciar» abre el paso «Recorrido» del mismo
  // formulario del encargo, con «Tú» como primer elaborador. El servidor lo traza e inicia el turno.
  if (debeTrazarRecorrido(payload)) {
    openGeneralTaskModal({
      trazarTaskItemId: subject.itemId,
      trazarDefinitionId: subject.edicionDeProcesoId,
      title: subject.title,
      recorrido: 'libre',
      templateName: subject.templateArtifactName,
    });
    return;
  }
  const request = getCurrentFillWorkflowRequest(payload);
  const requestId = getFillRequestId(request);
  if (!requestId) {
    setProcessActionInfo(`No se encontró un turno inicial de entrega para ${subject.title}.`, 'error');
    return;
  }
  try {
    processingFillItemId.value = Number(subject.itemId || 0);
    if (subject.itemId) {
      startedDeliverableIds.value = new Set([...startedDeliverableIds.value, Number(subject.itemId)]);
    }
    openDeliverableOperationModal({
      title: 'Iniciando entregable',
      type: 'info',
      message: `Se está iniciando el trabajo sobre ${subject.title}...`,
      detail: `Paso ${request.step_order || 1}`
    });
    await processPanelService.startFillRequest(requestId, {
      note: 'Inicio del recorrido desde el panel del entregable.'
    });
    await refreshActiveProcessPanel();
    openDeliverableOperationModal({
      title: 'Entregable iniciado',
      type: 'success',
      message: `El entregable ${subject.title} quedó iniciado.`,
      // Un documento libre no trae plantilla que bajar (D-42): no se promete esa descarga.
      detail: subject.actions?.can_download_template
        ? 'Ahora ya puedes descargar la plantilla y subir el archivo de trabajo.'
        : 'Ahora ya puedes subir el archivo de trabajo.'
    });
  } catch (error) {
    if (subject.itemId) {
      const nextSet = new Set(startedDeliverableIds.value);
      nextSet.delete(Number(subject.itemId));
      startedDeliverableIds.value = nextSet;
    }
    const message = resolveApiErrorMessage(error, 'No se pudo iniciar el entregable.');
    openDeliverableOperationModal({
      title: 'Error al iniciar entregable',
      type: 'error',
      message,
      detail: subject.title
    });
    setProcessActionInfo(message, 'error');
  } finally {
    processingFillItemId.value = null;
  }
};

const submitFillWorkflowAction = async (action) => {
  const subject = fillWorkflowState.value.subject;
  const request = fillWorkflowState.value.request;
  const requestId = getFillRequestId(request);
  if (!subject || !requestId) {
    fillWorkflowState.value.error = 'No se encontró un turno de entrega válido.';
    return;
  }
  if (action === 'approve' && !subject.preloadFilePath) {
    fillWorkflowState.value.error = 'Primero debes cargar un archivo de trabajo para aprobar la entrega.';
    return;
  }

  const actionLabels = {
    start: 'inicio',
    approve: 'aprobación',
    return: 'devolución',
    reject: 'rechazo',
    cancel: 'cancelación'
  };

  try {
    fillWorkflowSubmitting.value = true;
    fillWorkflowState.value.error = '';
    openDeliverableOperationModal({
      title: 'Actualizando el recorrido de entrega',
      type: 'info',
      message: `Procesando ${actionLabels[action] || 'acción'} para ${subject.title}...`,
      detail: `Paso ${request.step_order || 1}`
    });

    const payload = fillWorkflowState.value.note ? { note: fillWorkflowState.value.note } : {};
    if (action === 'start') {
      await processPanelService.startFillRequest(requestId, payload);
    } else if (action === 'approve') {
      await processPanelService.approveFillRequest(requestId, payload);
    } else if (action === 'return') {
      await processPanelService.returnFillRequest(requestId, payload);
    } else if (action === 'reject') {
      await processPanelService.rejectFillRequest(requestId, payload);
    } else if (action === 'cancel') {
      await processPanelService.cancelFillRequest(requestId, payload);
    } else {
      throw new Error('Acción de entrega no soportada.');
    }

    openDeliverableOperationModal({
      title: 'Recorrido de entrega actualizado',
      type: 'success',
      message: `${conArticulo(actionLabels[action] || 'acción')} del entregable ${subject.title} se completó correctamente.`,
      detail: 'El panel se actualizará con el nuevo estado.'
    });
    closeDeliverableWorkspaceModal();
    await refreshActiveProcessPanel();
  } catch (error) {
    const message = resolveApiErrorMessage(error, 'No se pudo actualizar el recorrido de entrega.');
    fillWorkflowState.value.error = message;
    openDeliverableOperationModal({
      title: 'Error en el recorrido de entrega',
      type: 'error',
      message,
      detail: subject.title
    });
    setProcessActionInfo(message, 'error');
  } finally {
    fillWorkflowSubmitting.value = false;
  }
};

const submitDeliverableCardFillAction = async (payload, action = 'approve') => {
  const subject = getDeliverableSubject(payload);
  const request = getCurrentFillWorkflowRequest(payload);
  const requestId = getFillRequestId(request);
  if (!subject || !requestId) {
    setProcessActionInfo('No se encontró un turno de entrega válido.', 'error');
    return;
  }
  if (action === 'approve' && !subject.preloadFilePath) {
    setProcessActionInfo('Primero debes cargar un archivo de trabajo para continuar.', 'error');
    return;
  }

  const actionLabels = {
    approve: isReviewFillRequestForPayload(payload) ? 'aprobación' : 'envío',
    return: 'devolución',
    reject: 'rechazo'
  };

  try {
    fillWorkflowSubmitting.value = true;
    openDeliverableOperationModal({
      title: 'Actualizando el recorrido de entrega',
      type: 'info',
      message: `Procesando ${actionLabels[action] || 'acción'} para ${subject.title}...`,
      detail: `Paso ${request.step_order || 1}`
    });

    const requestPayload = {};
    if (action === 'approve') {
      await processPanelService.approveFillRequest(requestId, requestPayload);
    } else if (action === 'return') {
      await processPanelService.returnFillRequest(requestId, requestPayload);
    } else if (action === 'reject') {
      await processPanelService.rejectFillRequest(requestId, requestPayload);
    } else {
      throw new Error('Acción de entrega no soportada.');
    }

    openDeliverableOperationModal({
      title: 'Recorrido de entrega actualizado',
      type: 'success',
      message: `${conArticulo(actionLabels[action] || 'acción')} del entregable ${subject.title} se completó correctamente.`,
      detail: 'El panel se actualizará con el nuevo estado.'
    });
    hideDeliverablePreview();
    await refreshActiveProcessPanel();
  } catch (error) {
    const message = resolveApiErrorMessage(error, 'No se pudo actualizar el recorrido de entrega.');
    openDeliverableOperationModal({
      title: 'Error en el recorrido de entrega',
      type: 'error',
      message,
      detail: subject.title
    });
    setProcessActionInfo(message, 'error');
  } finally {
    fillWorkflowSubmitting.value = false;
  }
};

const downloadDeliverableTemplate = async (payload) => {
  const subject = getDeliverableSubject(payload);
  try {
    const userId = currentUserId.value;
    const definitionId = definicionDelEntregable(subject);
    const download = await processPanelService.downloadDeliverableTemplate(userId, definitionId, subject.itemId);
    guardarBlob(download.blob, download.fileName || 'plantilla.zip');
    setProcessActionInfo(`La plantilla de ${subject.title} se descargó correctamente.`, 'success');
  } catch (error) {
    setProcessActionInfo(
      resolveApiErrorMessage(error, 'No se pudo descargar la plantilla del entregable.'),
      'error'
    );
  }
};

const clearDeliverableUploadSelection = () => {
  selectedDeliverableUploadFile.value = null;
};

const handleDeliverableFilesSelected = (files) => {
  selectedDeliverableUploadFile.value = files?.[0] || null;
};

const handleInlineDeliverableUpload = async (payload, files) => {
  if (!files?.length || isUploadingDeliverable.value) return;
  pendingDeliverableUploadTarget.value = payload;
  selectedDeliverableUploadFile.value = files[0] || null;
  await uploadSelectedDeliverableFile(files[0]);
};

const uploadSelectedDeliverableFile = async (file) => {
  const target = pendingDeliverableUploadTarget.value;
  if (!file || !target) {
    pendingDeliverableUploadTarget.value = null;
    selectedDeliverableUploadFile.value = null;
    return;
  }

  const lowerName = file.name.toLowerCase();
  const allowedExtensions = ['.pdf', '.doc', '.docx', '.xls', '.xlsx'];
  const isAllowed = allowedExtensions.some((extension) => lowerName.endsWith(extension));
  if (!isAllowed) {
    setProcessActionInfo('Solo puedes cargar archivos PDF, Word o Excel para el entregable.', 'error');
    pendingDeliverableUploadTarget.value = null;
    selectedDeliverableUploadFile.value = null;
    return;
  }

  try {
    isUploadingDeliverable.value = true;
    closeDeliverableUploadModal();
    openDeliverableOperationModal({
      title: 'Cargando archivo del entregable',
      type: 'info',
      message: `Subiendo ${file.name}...`,
      detail: `Entregable: ${target.title || target.template_artifact_name || `#${target.itemId || target.id}`}`
    });
    const userId = currentUserId.value;
    const definitionId = definicionDelEntregable(target);
    const taskItemId = Number(target.itemId || target.id || 0);
    const uploadResult = await processPanelService.uploadDeliverableFile(userId, definitionId, taskItemId, file, {
      documentId: Number(target.documentId || 0) || null,
    });
    // `aviso`: el archivo se aceptó, pero la firma de este entregable exigirá un PDF (F25.P9.T4).
    openDeliverableOperationModal({
      title: 'Archivo cargado',
      type: uploadResult?.aviso ? 'warning' : 'success',
      message: uploadResult?.aviso || 'El archivo del entregable se cargó correctamente.',
      // Sin la ruta interna del almacén (F25.P12.T5): basta el nombre del archivo.
      detail: file.name
    });
    await refreshActiveProcessPanel();
  } catch (error) {
    openDeliverableOperationModal({
      title: 'Error al cargar archivo',
      type: 'error',
      message: resolveApiErrorMessage(error, 'No se pudo cargar el archivo del entregable.'),
      detail: target.title || target.template_artifact_name || `Entregable #${target.itemId || target.id}`
    });
    setProcessActionInfo(
      resolveApiErrorMessage(error, 'No se pudo cargar el archivo del entregable.'),
      'error'
    );
  } finally {
    isUploadingDeliverable.value = false;
    pendingDeliverableUploadTarget.value = null;
    selectedDeliverableUploadFile.value = null;
  }
};

const submitDeliverableUpload = async () => {
  if (!selectedDeliverableUploadFile.value || isUploadingDeliverable.value) return;
  await uploadSelectedDeliverableFile(selectedDeliverableUploadFile.value);
};

const openDocumentSignFlow = (payload) => {
  const doc = getDeliverableSubject(payload);
  if (!doc?.actions?.can_sign) {
    if (doc.preloadFilePath && !isPdfWorkingFile(payload)) {
      setProcessActionInfo(
        `El entregable ${doc.title} tiene un archivo de trabajo ${getFileExtension(doc.preloadFilePath).toUpperCase()}. Primero debe existir un PDF de trabajo para firmar.`,
        'error'
      );
    }
    return;
  }
  if (doc.preloadFilePath && !isPdfWorkingFile(payload)) {
    setProcessActionInfo(
      `El entregable ${doc.title} todavía no tiene un PDF listo para firma. Debes generar o cargar un PDF de trabajo antes de firmar.`,
      'error'
    );
    return;
  }
  const pendingSignatureRequest = getCurrentSignatureRequestsFromSubject(doc).find((request) => {
    const code = String(request?.estado || request?.status || '').trim().toLowerCase();
    return ['pendiente', 'en_progreso'].includes(code)
      && !request?.responded_at
      && Number(request?.assigned_person_id || 0) === Number(currentUserId.value || 0);
  });
  if (!pendingSignatureRequest?.id || !doc.documentVersionId) {
    setProcessActionInfo(
      `No se encontró un turno de firma pendiente para ${doc.title}.`,
      'error'
    );
    return;
  }
  deliverableWorkspaceModalInstance?.hide();
  documentSignModalInstance = Modal.getOrCreateInstance(documentSignModal.value?.el);
  documentSignModalInstance?.show();
  nextTick(() => {
    embeddedSignerRef.value?.resetToStart?.();
    embeddedSignerRef.value?.initializeWorkflowSignatureSession?.({
      turnoId: pendingSignatureRequest.id,
      documentVersionId: doc.documentVersionId,
      taskItemId: doc.itemId,
      edicionDeProcesoId: definicionDelEntregable(doc),
      documentTitle: doc.title,
      documentVersionLabel: payload?.document_version ? `v${payload.document_version}` : `#${doc.documentVersionId}`,
      preloadPdfPath: doc.preloadPdfPath
    });
  });
};

const resetSignatureFlowState = () => {
  signatureFlowState.value = {
    loading: false,
    error: '',
    subject: null,
    documentVersionId: null,
    snapshot: null
  };
};

const closeSignatureFlowModal = () => {
  resetSignatureFlowState();
};

const loadSignatureFlowState = async (payload) => {
  const subject = getDeliverableSubject(payload);
  const documentVersionId = subject.documentVersionId;
  if (!documentVersionId) {
    setProcessActionInfo(`No se encontró la versión documental asociada a ${subject.title}.`, 'error');
    return false;
  }
  signatureFlowState.value = {
    loading: true,
    error: '',
    subject,
    documentVersionId,
    snapshot: null
  };
  try {
    const snapshot = await signatureFlowService.getSignatureFlow(documentVersionId);
    signatureFlowState.value.snapshot = snapshot;
    signatureFlowState.value.error = '';
    return true;
  } catch (error) {
    // Un 403 no es un fallo, y desde F36.P5.T12 no debería verse desde aquí: el servidor deja leer
    // el recorrido de firma a quien participa en el entregable, que es quien lo ve en el tablero.
    // Si aun así llega, la pestaña lo dice como «Sin acceso», con el motivo del servidor.
    const sinAcceso = error?.response?.status === 403;
    signatureFlowState.value.sinAcceso = sinAcceso;
    signatureFlowState.value.error = resolveApiErrorMessage(
      error,
      sinAcceso ? 'No participas en el recorrido de firmas de este entregable.' : 'No se pudo cargar el recorrido de firmas.'
    );
    return false;
  } finally {
    signatureFlowState.value.loading = false;
  }
};

const handleEmbeddedWorkflowSigned = async (payload = {}) => {
  const documentVersionId = Number(payload?.documentVersionId || 0);
  const currentSignatureFlowDocumentVersionId = Number(signatureFlowState.value?.documentVersionId || 0);
  const signedPath = String(payload?.signedPath || '').trim();
  const successMessage = sanitizeEmbeddedSignSuccessMessage(payload?.message);
  const resultFileName = `documento_firmado_${documentVersionId || 'recorrido'}.pdf`;

  documentSignModalInstance?.hide();

  await refreshActiveProcessPanel();

  if (documentVersionId && currentSignatureFlowDocumentVersionId && documentVersionId === currentSignatureFlowDocumentVersionId) {
    const refreshed = await loadSignatureFlowState(signatureFlowState.value.subject);
    if (!refreshed) {
      closeSignatureFlowModal();
    }
  }

  processActionMessage.value = null;
  openDeliverableSignResultModal({
    success: true,
    message: successMessage,
    signedPath,
    fileName: resultFileName,
  });
};

const observationContext = (payload) => {
  const subject = getDeliverableSubject(payload);
  const userId = currentUserId.value;
  const definitionId = definicionDelEntregable(subject);
  const taskItemId = Number(subject?.itemId || 0);
  return { userId, definitionId, taskItemId };
};

const loadDeliverableObservations = async (payload) => {
  const { userId, definitionId, taskItemId } = observationContext(payload);
  deliverableObservations.value = [];
  observationsCanAdd.value = false;
  if (!userId || !definitionId || !taskItemId) {
    return;
  }
  observationsLoading.value = true;
  try {
    const data = await processPanelService.listTaskItemObservations(userId, definitionId, taskItemId);
    deliverableObservations.value = Array.isArray(data?.observations) ? data.observations : [];
    observationsCanAdd.value = Boolean(data?.can_add);
  } catch (error) {
    // El panel degrada a "sin observaciones", que es indistinguible de un entregable que
    // realmente no tiene ninguna: sin esta traza un fallo del endpoint era invisible.
    console.error('Error al cargar las observaciones del entregable:', error);
    deliverableObservations.value = [];
    observationsCanAdd.value = false;
  } finally {
    observationsLoading.value = false;
  }
};

const submitDeliverableObservation = async ({ message, phase = 'review' } = {}) => {
  const text = String(message || '').trim();
  if (!text || submittingObservation.value) {
    return;
  }
  const { userId, definitionId, taskItemId } = observationContext(deliverableWorkspaceSubject.value);
  if (!userId || !definitionId || !taskItemId) {
    return;
  }
  submittingObservation.value = true;
  try {
    await processPanelService.addTaskItemObservation(userId, definitionId, taskItemId, { message: text, phase });
    await loadDeliverableObservations(deliverableWorkspaceSubject.value);
  } catch (error) {
    setProcessActionInfo(error?.response?.data?.message || 'No se pudo agregar la observación.', 'error');
  } finally {
    submittingObservation.value = false;
  }
};

const resolveDeliverableObservation = async (observation) => {
  if (!observation?.id || resolvingObservationId.value) {
    return;
  }
  const { userId, definitionId, taskItemId } = observationContext(deliverableWorkspaceSubject.value);
  if (!userId || !definitionId || !taskItemId) {
    return;
  }
  resolvingObservationId.value = observation.id;
  try {
    await processPanelService.resolveTaskItemObservation(userId, definitionId, taskItemId, observation.id);
    await loadDeliverableObservations(deliverableWorkspaceSubject.value);
  } catch (error) {
    setProcessActionInfo(error?.response?.data?.message || 'No se pudo resolver la observación.', 'error');
  } finally {
    resolvingObservationId.value = null;
  }
};

const openDeliverableWorkspaceModal = async (payload) => {
  loadFillWorkflowState(payload);
  // Las observaciones y el recorrido de firma se piden al abrir «Recorrido», no aquí (F36.P5.T6).
  recorridoCargado.value = false;
  deliverableObservations.value = [];
  observationsCanAdd.value = false;
  resetSignatureFlowState();
  // Abre siempre en General, donde está «Qué te toca» (F36.P5.T2).
  deliverableWorkspaceState.value = { tab: 'summary' };
  loadDeliverableAttachments(payload);

  deliverableWorkspaceModalInstance = Modal.getOrCreateInstance(deliverableWorkspaceModal.value?.el);
  deliverableWorkspaceModalInstance?.show();
};

/* «RECORRIDO» CARGA AL ABRIRSE (F36.P5.T6): las observaciones y, si el entregable tiene un tramo de
   firma que esta persona puede consultar, su recorrido de firma. Una vez por apertura del detalle. */
const recorridoCargado = ref(false);
const tieneRecorrido = computed(() => {
  const subject = deliverableWorkspaceSubject.value;
  return Boolean(subject) && (hasFillWorkflowActivity(subject) || shouldShowSignatureFlow(subject));
});
const cargarRecorrido = async () => {
  const subject = fillWorkflowState.value.subject;
  if (!subject || recorridoCargado.value) return;
  recorridoCargado.value = true;
  loadDeliverableObservations(subject);
  if (shouldShowSignatureFlow(subject)) {
    await loadSignatureFlowState(subject);
  }
};
watch(() => deliverableWorkspaceState.value.tab, (tab) => {
  if (tab === 'recorrido') cargarRecorrido();
});

const closeDeliverableWorkspaceModal = () => {
  deliverableWorkspaceModalInstance?.hide();
};

const submitDeliverableReset = async () => {
  const target = deliverableResetState.value.target;
  if (!target || deliverableResetState.value.submitting) return;

  try {
    deliverableResetState.value.submitting = true;
    deliverableResetState.value.error = '';
    const userId = currentUserId.value;
    const definitionId = definicionDelEntregable(target);
    const taskItemId = Number(target.itemId || 0);

    if (!userId || !definitionId || !taskItemId) {
      throw new Error('No se pudo resolver el contexto del reset del entregable.');
    }

    openDeliverableOperationModal({
      title: 'Rehaciendo el recorrido',
      type: 'info',
      message: `Se está creando una nueva versión para ${target.title}...`,
      detail: 'El intento actual quedará cancelado.'
    });

    const result = await processPanelService.resetDeliverableWorkflow(userId, definitionId, taskItemId, {
      documentId: Number(target.documentId || 0) || null,
    });

    closeDeliverableResetModal();
    deliverableWorkspaceModalInstance?.hide();
    documentSignModalInstance?.hide();
    resetSignatureFlowState();

    await refreshActiveProcessPanel();

    openDeliverableOperationModal({
      title: 'Recorrido rehecho',
      type: 'success',
      message: `Se creó la versión v${result?.new_document_version ?? 'nueva'} para ${target.title}.`,
      detail: 'La versión anterior quedó cancelada y el recorrido volvió al inicio.'
    });
    setProcessActionInfo(`El recorrido de ${target.title} se rehízo correctamente.`, 'success');
  } catch (error) {
    const message = resolveApiErrorMessage(error, 'No se pudo rehacer el recorrido del entregable.');
    deliverableResetState.value.error = message;
    openDeliverableOperationModal({
      title: 'Error al rehacer el recorrido',
      type: 'error',
      message,
      detail: target.title
    });
    setProcessActionInfo(message, 'error');
  } finally {
    deliverableResetState.value.submitting = false;
  }
};



</script>
