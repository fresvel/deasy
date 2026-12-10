<template>
  <component
    :is="shellComponent"
    ref="modalRef"
    labelled-by="draftArtifactModalLabel"
    :title="draftArtifactEditId ? 'Editar plantilla de documento' : 'Crear plantilla de documento'"
    size="xl"
    dialog-class="max-w-7xl"
    content-class="border-0 shadow"
    close-action
    @close="$emit('close')"
  >
    <template #title>
      <span class="inline-flex items-center gap-2">
        {{ draftArtifactEditId ? 'Editar plantilla de documento' : 'Crear plantilla de documento' }}
        <AppInfoTip placement="bottom">
          Este flujo {{ draftArtifactEditId ? "actualiza" : "crea" }} la plantilla de documento y la sube directamente al almacén. Solo cuando la carga termine correctamente se guarda el registro en el sistema.
        </AppInfoTip>
      </span>
    </template>
    <AppAlert v-if="draftArtifactError">{{ draftArtifactError }}</AppAlert>
    <AppAlert variant="warning" v-if="draftArtifactLoading">
      Subiendo archivos al <strong>almacén</strong>. Espera a que termine la carga para continuar.
    </AppAlert>

    <!-- Gobierno del ciclo de vida: estado (draft/published/retired) + publicar/retirar/versionar (solo al editar) -->
    <div v-if="draftArtifactEditId" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3" :class="guidedConfigId ? 'border-brand-300 bg-brand-50' : 'border-brand-200 bg-brand-50'">
      <div class="flex items-center gap-3">
        <span class="deasy-overline">Estado</span>
        <span class="inline-flex items-center rounded-full bg-white px-3 py-1 text-sm font-bold" :class="lifecycleBadgeClass">{{ lifecycleLabel }}</span>
        <span v-if="draftArtifactForm.version" class="text-xs font-medium text-muted">· {{ draftArtifactForm.version }}</span>
        <span v-if="guidedConfigId" class="text-xs font-medium text-primary">· Actualización guiada: al publicar se activa la nueva configuración</span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <AdminButton v-if="lifecycleState === 'draft' && guidedConfigId" variant="primary-outline" @click="$emit('finish-guided')">Publicar y activar config</AdminButton>
        <AdminButton v-else-if="lifecycleState === 'draft'" variant="primary-outline" @click="$emit('publish')">Publicar</AdminButton>
        <AdminButton v-if="lifecycleState === 'published'" variant="danger-outline" @click="$emit('retire')">Retirar</AdminButton>
        <AdminButton v-if="!guidedConfigId" variant="primary-outline" @click="openVersionDialog">Nueva versión</AdminButton>
      </div>
    </div>

    <!-- Diálogo de nueva versión: elige el nivel de cambio semver. Anidado sobre el modal de la plantilla. -->
    <AppModalShell
      v-if="showVersionDialog"
      controlled
      :open="showVersionDialog"
      title="Crear nueva versión"
      content-class="max-w-md"
      @close="showVersionDialog = false"
    >
      <p class="mb-3 mt-0 text-sm text-icon">
        Elige el tipo de cambio. La nueva versión nace <strong>inactiva</strong>, clonada de la versión actual<span v-if="draftArtifactForm.version"> ({{ draftArtifactForm.version }})</span>.
      </p>
      <div class="flex flex-col gap-2">
        <label
          v-for="opt in versionBumpOptions"
          :key="opt.value"
          class="flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors deasy-elegible"
          :class="[versionBumpLevel === opt.value ? 'deasy-elegible--activa' : '']"
        >
          <input v-model="versionBumpLevel" type="radio" name="bump-level" :value="opt.value" class="mt-1" />
          <span class="min-w-0">
            <span class="block text-sm font-semibold text-strong">{{ opt.label }} <span class="font-mono text-xs font-normal text-muted">{{ opt.example }}</span></span>
            <span class="block text-xs text-muted">{{ opt.hint }}</span>
          </span>
        </label>
      </div>
      <template #footer>
        <AdminButton variant="danger-outline" @click="showVersionDialog = false">Cancelar</AdminButton>
        <AdminButton variant="primary-outline" @click="confirmNewVersion">Crear versión</AdminButton>
      </template>
    </AppModalShell>

    <!-- Aviso de solo lectura: versión publicada/retirada (inmutable). -->
    <AppAlert variant="warning" class="mt-3" v-if="isReadOnly">
      Esta versión está <strong>{{ lifecycleLabel.toLowerCase() }}</strong> y es de <strong>solo lectura</strong>.
      Usa <strong>“Nueva versión”</strong> (arriba) para crear una versión editable.
    </AppAlert>

    <!-- Pestañas con indicadores de avance -->
    <div class="mt-3">
      <ProfileSubsectionTabs v-model="activeTab" :tabs="tabDescriptors" aria-label="Secciones de la plantilla" />
    </div>

    <!-- Paneles: en solo lectura, fieldset disabled inhabilita todos los controles (se ve pero no se edita). -->
    <fieldset class="m-0 min-w-0 border-0 p-0" :disabled="isReadOnly">

    <!-- Pestaña: General -->
    <div v-show="activeTab === 'general'" class="mt-4 grid gap-3 md:grid-cols-12">
      <AdminFieldGroup label="Nombre de la plantilla" :label-for="fieldId('display-name')" group-class="md:col-span-6">
        <AdminInputField
          :id="fieldId('display-name')"
          :model-value="draftArtifactForm.display_name"
          placeholder="Nombre de la plantilla"
          @update:model-value="updateField('display_name', $event)"
 />
      </AdminFieldGroup>
      <AdminFieldGroup label="Descripción" :label-for="fieldId('description')" group-class="md:col-span-6">
        <AdminInputField
          :id="fieldId('description')"
          :model-value="draftArtifactForm.description"
          placeholder="Descripción breve"
          @update:model-value="updateField('description', $event)"
 />
      </AdminFieldGroup>
      <!-- Badge de solo lectura: redundante al crear (desde admin siempre es institucional). Solo en edición/consulta. -->
      <AdminFieldGroup v-if="draftArtifactEditId" label="Tipo de plantilla" group-class="md:col-span-12">
        <template #labelSuffix>
          <AppInfoTip>{{ isPersonal ? "Extensión puntual de usuario: permite persona concreta; sin tipo de unidad." : "Desde admin solo se crean institucionales: permiten tipo de unidad; sin persona concreta." }}</AppInfoTip>
        </template>
        <AppTag :variant="tonoAmbito(isPersonal ? 'personal' : 'institucional')" dot>
          {{ isPersonal ? "Personal (de usuario)" : "Institucional (de proceso)" }}
        </AppTag>
      </AdminFieldGroup>
      <!-- El vínculo a proceso se gestiona DESDE el proceso: no se muestra si viene por contexto ni al editar
           (el link se conserva). Solo aparecería en un alta standalone (hoy deshabilitada). -->
      <AdminFieldGroup v-if="!hasPreselectedProcess && !draftArtifactEditId" label="Configuración destino" :label-for="fieldId('edicion-de-proceso-id')" group-class="md:col-span-12">
        <template #labelSuffix>
          <AppInfoTip>La plantilla quedará vinculada a esta configuración de proceso (o 'default' para tareas libres). ¿No existe? Créala con el wizard guiado.</AppInfoTip>
        </template>
        <div class="flex gap-2">
          <AdminSelectField
            :id="fieldId('edicion-de-proceso-id')"
            class="flex-1"
            :model-value="draftArtifactForm.edicion_de_proceso_id"
            @update:model-value="updateField('edicion_de_proceso_id', $event)"
          >
            <option value="">{{ requireProcessLink ? 'Selecciona una configuración (obligatorio)' : 'Sin vincular (opcional)' }}</option>
            <option
              v-for="proc in processDefinitionOptions"
              :key="proc.id"
              :value="String(proc.id)"
            >
              {{ proc.label }}
            </option>
          </AdminSelectField>
          <AdminButton variant="danger-outline" @click="$emit('create-process')">+ Nueva configuración</AdminButton>
        </div>
      </AdminFieldGroup>
      <!-- Los dos ejes del vínculo a proceso (D-54). Solo al crear; en edición se ajustan desde el proceso. -->
      <AdminFieldGroup v-if="!draftArtifactEditId" label="Emisión" :label-for="fieldId('emision')" group-class="md:col-span-6">
        <AdminSelectField
          :id="fieldId('emision')"
          :model-value="emisionDelFormulario"
          @update:model-value="updateField('emision', $event)"
        >
          <option v-for="opcion in emisiones" :key="opcion.value" :value="opcion.value" :disabled="opcion.disabled">{{ opcion.label }}</option>
        </AdminSelectField>
        <p v-if="procesoPermanente" class="mt-1 m-0 text-xs text-muted">{{ MOTIVO_SIN_EMISION_UNICA }}</p>
      </AdminFieldGroup>
      <AdminFieldGroup v-if="!draftArtifactEditId" label="Recorrido" :label-for="fieldId('recorrido')" group-class="md:col-span-6">
        <AdminSelectField
          :id="fieldId('recorrido')"
          :model-value="recorridoDe(draftArtifactForm)"
          @update:model-value="updateField('recorrido', $event)"
        >
          <option v-for="opcion in recorridos" :key="opcion.value" :value="opcion.value" :disabled="opcion.disabled">{{ opcion.label }}</option>
        </AdminSelectField>
        <p class="mt-1 m-0 text-xs text-muted">{{ ayudaDeRecorrido(draftArtifactForm) }}</p>
        <p v-if="!procesoPermanente" class="mt-1 m-0 text-xs text-muted">{{ MOTIVO_SIN_RECORRIDO_LIBRE }}</p>
      </AdminFieldGroup>
      <!-- Con recorrido libre las pestañas Entrega y Firmas no se enseñan: si la plantilla traía pasos,
           se dice aquí que guardar los retira (F36.P8.T11). Una publicada no se guarda: no se avisa. -->
      <p v-if="avisoDePasos" class="m-0 text-xs text-muted md:col-span-12">{{ avisoDePasos }}</p>
    </div>

    <!-- Pestaña: Formatos -->
    <div v-show="activeTab === 'formatos'" class="mt-4 grid gap-3 md:grid-cols-12">
      <AppAlert variant="warning" class="md:col-span-12" v-if="!isFormatosComplete">
        Adjunta al menos un documento de referencia (PDF, Word, Excel o PowerPoint) para poder crear la plantilla.
      </AppAlert>
      <div class="md:col-span-3">
        <label :for="fieldId('upload-pdf')" class="deasy-form-label deasy-form-label--inline">PDF</label>
        <PdfDropField action-text="Arrastra o elige" :file-name="isDraftFileSelected('pdf') ? getDraftArtifactFileLabel('pdf') : ''" accept=".pdf" :input-id="fieldId('upload-pdf')" @files-selected="emitDraftFiles('pdf', $event)" />
      </div>
      <div class="md:col-span-3">
        <label :for="fieldId('upload-docx')" class="deasy-form-label deasy-form-label--inline">Word</label>
        <PdfDropField action-text="Arrastra o elige" :file-name="isDraftFileSelected('docx') ? getDraftArtifactFileLabel('docx') : ''" accept=".doc,.docx" :input-id="fieldId('upload-docx')" @files-selected="emitDraftFiles('docx', $event)" />
      </div>
      <div class="md:col-span-3">
        <label :for="fieldId('upload-xlsx')" class="deasy-form-label deasy-form-label--inline">Excel</label>
        <PdfDropField action-text="Arrastra o elige" :file-name="isDraftFileSelected('xlsx') ? getDraftArtifactFileLabel('xlsx') : ''" accept=".xls,.xlsx" :input-id="fieldId('upload-xlsx')" @files-selected="emitDraftFiles('xlsx', $event)" />
      </div>
      <div class="md:col-span-3">
        <label :for="fieldId('upload-pptx')" class="deasy-form-label deasy-form-label--inline">PowerPoint</label>
        <PdfDropField action-text="Arrastra o elige" :file-name="isDraftFileSelected('pptx') ? getDraftArtifactFileLabel('pptx') : ''" accept=".ppt,.pptx" :input-id="fieldId('upload-pptx')" @files-selected="emitDraftFiles('pptx', $event)" />
      </div>
    </div>

    <!-- Pestaña: Flujo de ENTREGA -->
    <div v-show="activeTab === 'entrega'" class="mt-4">
      <div class="flex items-center justify-between gap-3">
        <div class="inline-flex items-center gap-2">
          <h4 class="deasy-title deasy-title--section">Recorrido de entrega</h4>
          <AppInfoTip>Dentro de este documento, quién hace cada paso. (A quién le toca el proceso lo deciden las reglas objetivo, no aquí.)</AppInfoTip>
        </div>
        <AdminButton variant="primary-outline" @click="addFillStep">+ Añadir paso</AdminButton>
      </div>
      <AppAlert variant="warning" class="mt-3" v-if="draftArtifactForm.edicion_de_proceso_id && !processHasRules && !processScopeLoading">
        El proceso vinculado aún no tiene <strong>reglas objetivo</strong>. Los ámbitos “Unidad del proceso” quedan deshabilitados (resolverían a nadie); define primero las reglas o usa una unidad específica.
      </AppAlert>
      <AppEmpty v-if="!fillSteps.length" :icon="false" class="mt-3">
        Sin pasos de entrega.
      </AppEmpty>
      <div v-else class="mt-3 flex flex-col gap-2">
        <div
          v-for="(step, index) in fillSteps"
          :key="index"
          class="overflow-hidden rounded-xl border-l-4 border bg-white"
          :class="stepToneClass(index)"
          draggable="true"
          @dragstart="onStepDragStart('fill', index)"
          @dragover.prevent
          @drop="onStepDrop('fill', index)"
          @dragend="onStepDragEnd"
        >
          <!-- Cabecera (resumen): arrastra para reordenar; Editar expande; cada paso con su tono. -->
          <div class="flex items-center gap-2 px-3 py-2">
            <span class="cursor-grab select-none px-1 text-gray-300" title="Arrastra para reordenar" aria-hidden="true">⠿</span>
            <span class="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-xs font-bold" :class="stepBadgeClass(index)">{{ index + 1 }}</span>
            <div class="min-w-0 flex-1">
              <p class="m-0 truncate text-sm font-semibold text-strong">{{ step.name || "Paso sin nombre" }}</p>
              <p class="m-0 truncate text-xs text-muted">{{ fillWhoSummary(step) }}</p>
            </div>
            <AdminButton
              variant="success-soft"
              icon-only
              :title="expandedFillStep === index ? 'Listo' : 'Editar paso'"
              :aria-label="expandedFillStep === index ? 'Listo' : 'Editar paso'"
              @click="toggleFillStep(index)"
            >
              <font-awesome-icon :icon="expandedFillStep === index ? 'check' : 'edit'" />
            </AdminButton>
            <AdminButton
              variant="danger-soft"
              icon-only
              title="Eliminar paso"
              aria-label="Eliminar paso"
              @click="removeFillStep(index)"
            >
              <font-awesome-icon icon="trash" />
            </AdminButton>
          </div>
          <!-- Editor (expandido). El orden lo define el arrastre; aquí no se edita el número. -->
          <div v-show="expandedFillStep === index" class="border-t border-line px-3 py-2.5">
            <div class="grid grid-cols-12 items-end gap-2">
              <div class="col-span-6">
                <label :for="fieldId(`fill-name-${index}`)" class="deasy-form-label">Nombre</label>
                <input :id="fieldId(`fill-name-${index}`)" :value="step.name" placeholder="ej. Entrega del docente" class="deasy-control" @input="updateFillStep(index, 'name', $event.target.value)" />
              </div>
              <!-- Aquí había un tercer control, «Modo» (`selection_mode`), que sólo salía para «Por cargo» y
                   ofrecía «Uno cualquiera» / «Todas». Se retiró con la columna el 2026-10-09 (§10 del plan):
                   «uno cualquiera» era `ORDER BY person_id` + quedarse el primero, o sea EL ID MÁS BAJO, que
                   no es una regla de negocio. Hoy un paso por cargo convoca a TODOS los que encuentre. -->
              <div class="col-span-6">
                <label :for="fieldId(`fill-who-mode-${index}`)" class="deasy-form-label">Quién hace el paso</label>
                <select :id="fieldId(`fill-who-mode-${index}`)" :value="stepWhoMode(step)" class="deasy-control deasy-control--select" @change="updateFillStepWho(index, $event.target.value)">
                  <option value="task_assignee">Responsable del entregable</option>
                  <option value="scope">Por cargo</option>
                  <option v-if="!isPersonal" value="ancestor">La jefatura de una unidad superior</option>
                  <option v-if="isPersonal" value="person">Persona concreta</option>
                </select>
              </div>
            </div>
            <!-- "Por cargo": primero la UBICACIÓN; el cargo se ofrece solo entre los que tienen titular vigente ahí. -->
            <div v-if="stepWhoMode(step) === 'scope'" class="mt-2 grid grid-cols-12 gap-2">
              <div class="col-span-4">
                <label :for="fieldId(`fill-unit-scope-type-${index}`)" class="deasy-form-label">Ubicación</label>
                <select :id="fieldId(`fill-unit-scope-type-${index}`)" :value="step.unit_scope_type" class="deasy-control deasy-control--select" @change="updateFillStepUbicacion(index, $event.target.value)">
                  <option value="context_exact" :disabled="!mismaUnidadDisponible">En la misma unidad del entregable{{ mismaUnidadDisponible ? "" : " — requiere reglas" }}</option>
                  <option value="unit_exact">En una unidad específica…</option>
                  <option v-if="!isPersonal" value="unit_type">En un tipo de unidad…</option>
                </select>
              </div>
              <template v-if="fillStepNeedsUnit(step)">
                <div class="col-span-4">
                  <label :for="fieldId(`fill-filter-unit-type-id-${index}`)" class="deasy-form-label">Tipo (filtro)</label>
                  <select :id="fieldId(`fill-filter-unit-type-id-${index}`)" :value="step.filter_unit_type_id || ''" class="deasy-control deasy-control--select" @change="onUnitTypeFilterChange(index, Number($event.target.value) || null)">
                    <option value="">Todos los tipos</option>
                    <option v-for="t in unitTypeOptions" :key="t.id" :value="t.id">{{ t.name }}</option>
                  </select>
                </div>
                <div class="col-span-4">
                  <label :for="fieldId(`fill-unit-id-${index}`)" class="deasy-form-label">Unidad</label>
                  <select :id="fieldId(`fill-unit-id-${index}`)" :value="step.unit_id || ''" class="deasy-control deasy-control--select" @change="onUnitExactUnitChange(index, Number($event.target.value) || null)">
                    <option value="">— Selecciona unidad —</option>
                    <option v-for="u in fillStepUnitOptions(step)" :key="u.id" :value="u.id">{{ u.name }}</option>
                  </select>
                </div>
              </template>
              <div v-else-if="fillStepNeedsUnitType(step)" class="col-span-4">
                <label :for="fieldId(`fill-unit-type-id-${index}`)" class="deasy-form-label">Tipo de unidad</label>
                <select :id="fieldId(`fill-unit-type-id-${index}`)" :value="step.unit_type_id || ''" class="deasy-control deasy-control--select" @change="onUnitTypeScopeChange(index, Number($event.target.value) || null)">
                  <option value="">— Selecciona tipo —</option>
                  <option v-for="t in unitTypeOptions" :key="t.id" :value="t.id">{{ t.name }}</option>
                </select>
              </div>
              <div class="col-span-4">
                <label :for="fieldId(`fill-cargo-id-${index}`)" class="deasy-form-label">Cargo</label>
                <select :id="fieldId(`fill-cargo-id-${index}`)" :value="step.cargo_id || ''" :disabled="!fillStepCargoReady(step)" class="deasy-control deasy-control--select" @change="updateFillStep(index, 'cargo_id', Number($event.target.value) || null)">
                  <option value="">{{ fillStepCargoPlaceholder(step) }}</option>
                  <option v-for="c in fillStepCargoOptions(step)" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </div>
            </div>
            <!-- "La jefatura de una unidad superior" (D-19): sin cargo ni ubicación. Sube desde la unidad del
                 entregable por una relación del organigrama, exactamente ese número de niveles. -->
            <div v-else-if="stepWhoMode(step) === 'ancestor'" class="mt-2 grid grid-cols-12 gap-2">
              <div class="col-span-6">
                <label :for="fieldId(`fill-relation-type-id-${index}`)" class="deasy-form-label">Se sube por la relación</label>
                <select :id="fieldId(`fill-relation-type-id-${index}`)" :value="step.relation_type_id || ''" class="deasy-control deasy-control--select" @change="updateFillStep(index, 'relation_type_id', Number($event.target.value) || null)">
                  <option value="">— Selecciona relación —</option>
                  <option v-for="r in relationTypeOptionsFor(step)" :key="r.id" :value="r.id">{{ r.name }}</option>
                </select>
              </div>
              <div class="col-span-6">
                <label :for="fieldId(`fill-niveles-${index}`)" class="deasy-form-label">Niveles hacia arriba</label>
                <select :id="fieldId(`fill-niveles-${index}`)" :value="step.niveles || ''" class="deasy-control deasy-control--select" @change="updateFillStep(index, 'niveles', Number($event.target.value) || null)">
                  <option value="">— Selecciona niveles —</option>
                  <option v-for="n in NIVELES_DE_SUBIDA" :key="n" :value="n">{{ rotuloDeNiveles(n) }}</option>
                </select>
              </div>
            </div>
            <div v-else-if="stepWhoMode(step) === 'person'" class="mt-2 grid grid-cols-12 gap-2">
              <div class="col-span-6">
                <label :for="fieldId(`fill-person-id-${index}`)" class="deasy-form-label">Persona</label>
                <AppBuscadorDePersona :id="fieldId(`fill-person-id-${index}`)" :model-value="step.person_id || null" :nombre="personName(step.person_id)" @update:model-value="updateFillStep(index, 'person_id', $event)" @elegida="recordarPersona" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Pestaña: Flujo de FIRMAS — mismo modelo que entrega. Pasos SECUENCIALES; dentro de un paso varios
         firmantes en paralelo según "Aprobación". El token de cada firmante se prepara para el render (futuro);
         hoy se firma por coordenadas vía el firmador. Sin anclas manuales: el slot de token se deriva del paso. -->
    <div v-show="activeTab === 'firmas'" class="mt-4">
      <div class="flex items-center justify-between gap-3">
        <div class="inline-flex items-center gap-2">
          <h4 class="deasy-title deasy-title--section">Recorrido de firma</h4>
          <AppInfoTip>Quién firma cada paso (mismo modelo que entrega). Los pasos van en orden; dentro de un paso, la “Aprobación” define si firman todas, cualquiera o un mínimo.</AppInfoTip>
        </div>
        <AdminButton variant="primary-outline" @click="addSignatureStep">+ Añadir paso</AdminButton>
      </div>

      <AppEmpty v-if="!signatureSteps.length" :icon="false" class="mt-3">
        Sin pasos de firma.
      </AppEmpty>
      <div v-else class="mt-3 flex flex-col gap-2">
        <div
          v-for="(step, index) in signatureSteps"
          :key="`sig-${index}`"
          class="overflow-hidden rounded-xl border-l-4 border bg-white"
          :class="stepToneClass(index)"
          draggable="true"
          @dragstart="onStepDragStart('signature', index)"
          @dragover.prevent
          @drop="onStepDrop('signature', index)"
          @dragend="onStepDragEnd"
        >
          <!-- Cabecera (resumen): arrastra para reordenar; Editar expande; cada paso con su tono. -->
          <div class="flex items-center gap-2 px-3 py-2">
            <span class="cursor-grab select-none px-1 text-gray-300" title="Arrastra para reordenar" aria-hidden="true">⠿</span>
            <span class="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-xs font-bold" :class="stepBadgeClass(index)">{{ index + 1 }}</span>
            <div class="min-w-0 flex-1">
              <p class="m-0 truncate text-sm font-semibold text-strong">{{ step.name || "Paso sin nombre" }}</p>
              <p class="m-0 truncate text-xs text-muted">{{ signatureSummary(step) }}</p>
            </div>
            <AdminButton
              variant="success-soft"
              icon-only
              :title="expandedSignatureStep === index ? 'Listo' : 'Editar paso'"
              :aria-label="expandedSignatureStep === index ? 'Listo' : 'Editar paso'"
              @click="toggleSignatureStep(index)"
            >
              <font-awesome-icon :icon="expandedSignatureStep === index ? 'check' : 'edit'" />
            </AdminButton>
            <AdminButton
              variant="danger-soft"
              icon-only
              title="Eliminar paso"
              aria-label="Eliminar paso"
              @click="removeSignatureStep(index)"
            >
              <font-awesome-icon icon="trash" />
            </AdminButton>
          </div>
          <!-- Editor (expandido). El orden lo define el arrastre; aquí no se edita el número. -->
          <div v-show="expandedSignatureStep === index" class="border-t border-line px-3 py-2.5">
          <div class="grid grid-cols-12 items-end gap-2">
            <!-- Aquí había un segundo control, «Aprobación» (`approval_mode`: Todas / Cualquiera / Al
                 menos N) y, bajo él, «Mínimo de firmas». El cupo se retiró entero el 2026-10-09 (§10 del
                 plan): «Cualquiera» cerraba el paso con una firma y dejaba los turnos hermanos ABIERTOS —se
                 listaban en el espacio de trabajo de quienes no firmaron y al pincharlos respondían «no
                 pertenece al paso actual»—, y «Al menos N» tenía el mismo defecto con un umbral. Un paso
                 está aprobado cuando firman todos los suyos. -->
            <div class="col-span-12">
              <label :for="fieldId(`sig-name-${index}`)" class="deasy-form-label">Nombre</label>
              <input :id="fieldId(`sig-name-${index}`)" :value="step.name" placeholder="ej. Firma de dirección" class="deasy-control" @input="updateSignatureStep(index, 'name', $event.target.value)" />
            </div>
          </div>
          <!-- Firmantes del paso: cada uno con su propio resolutor, y todos tienen que firmar. -->
          <div class="mt-3 border-t border-line pt-2">
            <div class="flex items-center justify-between">
              <span class="deasy-overline inline-flex items-center gap-2">Firmantes <AppInfoTip>Varias personas pueden firmar en este paso. Configura cada firmante; el orden entre pasos es secuencial, los firmantes de un mismo paso van en paralelo.</AppInfoTip></span>
              <AppButton variant="primary-outline" @click="addSignatureSigner(index)">+ Añadir firmante</AppButton>
            </div>
            <div v-for="(signer, si) in stepSigners(step)" :key="`sig-${index}-${si}`" class="deasy-card mt-2 px-2.5 py-2">
              <div class="grid grid-cols-12 items-end gap-2">
                <div :class="stepSigners(step).length > 1 ? 'col-span-11' : 'col-span-12'">
                  <label :for="fieldId(`signer-who-mode-${index}-${si}`)" class="deasy-form-label">Quién firma</label>
                  <select :id="fieldId(`signer-who-mode-${index}-${si}`)" :value="stepWhoMode(signer)" class="deasy-control deasy-control--select" @change="updateSignatureWho(index, si, $event.target.value)">
                    <option value="task_assignee">Responsable del entregable</option>
                    <option value="scope">Por cargo</option>
                    <option v-if="!isPersonal" value="ancestor">La jefatura de una unidad superior</option>
                    <option v-if="isPersonal" value="person">Persona concreta</option>
                  </select>
                </div>
                <div v-if="stepSigners(step).length > 1" class="col-span-1 flex items-center justify-end pb-1">
                  <AppDeleteButton label="Eliminar firmante" @click="removeSignatureSigner(index, si)" />
                </div>
              </div>
              <div v-if="stepWhoMode(signer) === 'scope'" class="mt-2 grid grid-cols-12 gap-2">
                <div class="col-span-4">
                  <label :for="fieldId(`signer-unit-scope-type-${index}-${si}`)" class="deasy-form-label">Ubicación</label>
                  <select :id="fieldId(`signer-unit-scope-type-${index}-${si}`)" :value="signer.unit_scope_type" class="deasy-control deasy-control--select" @change="updateSignatureUbicacion(index, si, $event.target.value)">
                    <option value="context_exact" :disabled="!mismaUnidadDisponible">En la misma unidad del entregable{{ mismaUnidadDisponible ? "" : " — requiere reglas" }}</option>
                    <option value="unit_exact">En una unidad específica…</option>
                    <option v-if="!isPersonal" value="unit_type">En un tipo de unidad…</option>
                  </select>
                </div>
                <template v-if="fillStepNeedsUnit(signer)">
                  <div class="col-span-4">
                    <label :for="fieldId(`signer-filter-unit-type-id-${index}-${si}`)" class="deasy-form-label">Tipo (filtro)</label>
                    <select :id="fieldId(`signer-filter-unit-type-id-${index}-${si}`)" :value="signer.filter_unit_type_id || ''" class="deasy-control deasy-control--select" @change="onSignatureUnitTypeFilterChange(index, si, Number($event.target.value) || null)">
                      <option value="">Todos los tipos</option>
                      <option v-for="t in unitTypeOptions" :key="t.id" :value="t.id">{{ t.name }}</option>
                    </select>
                  </div>
                  <div class="col-span-4">
                    <label :for="fieldId(`signer-unit-id-${index}-${si}`)" class="deasy-form-label">Unidad</label>
                    <select :id="fieldId(`signer-unit-id-${index}-${si}`)" :value="signer.unit_id || ''" class="deasy-control deasy-control--select" @change="onSignatureUnitExactChange(index, si, Number($event.target.value) || null)">
                      <option value="">— Selecciona unidad —</option>
                      <option v-for="u in fillStepUnitOptions(signer)" :key="u.id" :value="u.id">{{ u.name }}</option>
                    </select>
                  </div>
                </template>
                <div v-else-if="fillStepNeedsUnitType(signer)" class="col-span-4">
                  <label :for="fieldId(`signer-unit-type-id-${index}-${si}`)" class="deasy-form-label">Tipo de unidad</label>
                  <select :id="fieldId(`signer-unit-type-id-${index}-${si}`)" :value="signer.unit_type_id || ''" class="deasy-control deasy-control--select" @change="onSignatureUnitTypeScopeChange(index, si, Number($event.target.value) || null)">
                    <option value="">— Selecciona tipo —</option>
                    <option v-for="t in unitTypeOptions" :key="t.id" :value="t.id">{{ t.name }}</option>
                  </select>
                </div>
                <div class="col-span-4">
                  <label :for="fieldId(`signer-cargo-id-${index}-${si}`)" class="deasy-form-label">Cargo</label>
                  <select :id="fieldId(`signer-cargo-id-${index}-${si}`)" :value="signer.cargo_id || ''" :disabled="!fillStepCargoReady(signer)" class="deasy-control deasy-control--select" @change="updateSignatureSigner(index, si, 'cargo_id', Number($event.target.value) || null)">
                    <option value="">{{ fillStepCargoPlaceholder(signer) }}</option>
                    <option v-for="c in fillStepCargoOptions(signer)" :key="c.id" :value="c.id">{{ c.name }}</option>
                  </select>
                </div>
              </div>
              <div v-else-if="stepWhoMode(signer) === 'ancestor'" class="mt-2 grid grid-cols-12 gap-2">
                <div class="col-span-6">
                  <label :for="fieldId(`signer-relation-type-id-${index}-${si}`)" class="deasy-form-label">Se sube por la relación</label>
                  <select :id="fieldId(`signer-relation-type-id-${index}-${si}`)" :value="signer.relation_type_id || ''" class="deasy-control deasy-control--select" @change="updateSignatureSigner(index, si, 'relation_type_id', Number($event.target.value) || null)">
                    <option value="">— Selecciona relación —</option>
                    <option v-for="r in relationTypeOptionsFor(signer)" :key="r.id" :value="r.id">{{ r.name }}</option>
                  </select>
                </div>
                <div class="col-span-6">
                  <label :for="fieldId(`signer-niveles-${index}-${si}`)" class="deasy-form-label">Niveles hacia arriba</label>
                  <select :id="fieldId(`signer-niveles-${index}-${si}`)" :value="signer.niveles || ''" class="deasy-control deasy-control--select" @change="updateSignatureSigner(index, si, 'niveles', Number($event.target.value) || null)">
                    <option value="">— Selecciona niveles —</option>
                    <option v-for="n in NIVELES_DE_SUBIDA" :key="n" :value="n">{{ rotuloDeNiveles(n) }}</option>
                  </select>
                </div>
              </div>
              <div v-else-if="stepWhoMode(signer) === 'person'" class="mt-2 grid grid-cols-12 gap-2">
                <div class="col-span-6">
                  <label :for="fieldId(`signer-person-id-${index}-${si}`)" class="deasy-form-label">Persona</label>
                  <AppBuscadorDePersona :id="fieldId(`signer-person-id-${index}-${si}`)" :model-value="signer.person_id || null" :nombre="personName(signer.person_id)" @update:model-value="updateSignatureSigner(index, si, 'person_id', $event)" @elegida="recordarPersona" />
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
    </fieldset>

    <template #footer>
      <AdminButton variant="danger-outline" @click="$emit('close')">{{ isReadOnly ? "Cerrar" : "Cancelar" }}</AdminButton>
      <AdminButton v-if="!isFirstTab" variant="neutral-outline" icon-only title="Atrás" aria-label="Atrás" @click="goPrevTab"><IconArrowLeft class="h-5 w-5" /></AdminButton>
      <AdminButton v-if="!isLastTab" variant="primary-outline" @click="goNextTab">Siguiente →</AdminButton>
      <AdminButton
        v-if="!isReadOnly"
        variant="primary-outline"
        :disabled="draftArtifactLoading || !canSubmit"
        :title="submitBlockReason"
        @click="$emit('submit')"
      >
        {{ draftArtifactLoading ? "Subiendo al almacén..." : (draftArtifactEditId ? "Guardar cambios" : "Crear plantilla") }}
      </AdminButton>
    </template>
  </component>
</template>

<script setup>
import { IconArrowLeft } from "@tabler/icons-vue";
import {
  MOTIVO_SIN_EMISION_UNICA,
  MOTIVO_SIN_RECORRIDO_LIBRE,
  recorridosPara,
  ayudaDeRecorrido,
  emisionDeUnoNuevo,
  emisionesPara,
  esProcesoPermanente,
  recorridoDe,
  esRecorridoLibre,
  avisoDePasosQueSeRetiran
} from "@/modules/admin/services/ejesDelVinculo";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppDeleteButton from "@/shared/components/buttons/AppDeleteButton.vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import { tonoAmbito } from "@/shared/utils/estadoTono.js";
import { ref, computed, watch, onMounted, useId } from "vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";
import AdminButton from "@/shared/components/buttons/AppButton.vue";
import AdminFieldGroup from "@/modules/admin/components/forms/AdminFieldGroup.vue";
import AdminInputField from "@/modules/admin/components/forms/AdminInputField.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppInlineShell from "@/shared/components/modals/AppInlineShell.vue";
import AdminSelectField from "@/modules/admin/components/forms/AdminSelectField.vue";
import PdfDropField from "@/shared/components/forms/PdfDropField.vue";
import AppBuscadorDePersona from "@/shared/components/forms/AppBuscadorDePersona.vue";
import ProfileSubsectionTabs from "@/modules/perfil/components/ProfileSubsectionTabs.vue";
import AppInfoTip from "@/shared/components/widgets/AppInfoTip.vue";
import {
  NIVELES_DE_SUBIDA,
  SIN_CARGO,
  SIN_SUBIDA,
  SIN_UBICACION,
  resumenDeSubida,
  rotuloDeNiveles,
  stepWhoMode,
  subidaInicial
} from "./quienHaceElPaso.js";


// Enlaza cada <label for> con su control. useId() da un prefijo distinto por
// instancia, para que dos montajes simultaneos no compartan el mismo id.
const uid = useId();
const fieldId = (name) => `${uid}-${name}`;
// Configuraciones de proceso destino (para vincular la plantilla).
const processDefinitionOptions = ref([]);
const loadProcessDefinitionOptions = async () => {
  try {
    const { data } = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("ediciones_de_proceso"), {
      params: { orderBy: "name", order: "asc", limit: 500 },
    });
    const rows = Array.isArray(data) ? data : (data?.rows || data?.data || []);
    const STATUS_LABEL = { draft: "borrador", active: "activa", retired: "retirada" };
    // Se incluyen borrador + activa: una configuración nueva nace en borrador y necesita plantillas
    // asignadas para poder activarse, así que debe poder elegirse aquí. Se excluyen las retiradas.
    processDefinitionOptions.value = rows
      .filter((r) => String(r.status || "").toLowerCase() !== "retired")
      .map((r) => {
        const status = String(r.status || "").toLowerCase();
        const statusText = STATUS_LABEL[status] || status || "—";
        const name = r.name || r.linea_nombre || `Def ${r.id}`;
        return {
          id: r.id,
          name,
          // SIN `v${version}` (frente 25, P23): el nombre derivado YA es «línea ·
          // versión», así que la etiqueta decía la versión dos veces.
          label: `${name} (${statusText})`,
          // Lo dice el servidor con la función del esquema; aquí sólo se lee (F36.P8.T7).
          permanente: esProcesoPermanente(r),
        };
      });
  } catch {
    processDefinitionOptions.value = [];
  }
};
// Toda plantilla debe pertenecer a un proceso: el vínculo es obligatorio para todos los roles.
const requireProcessLink = computed(() => true);
// Cuando el modal se abre DESDE un proceso, la configuración destino llega por contexto: el campo de
// selección se omite (redundante en la creación). El vínculo se resuelve por preselectEdicionDeProcesoId.
const hasPreselectedProcess = computed(() => Boolean(props.preselectEdicionDeProcesoId));
onMounted(loadProcessDefinitionOptions);

// ── Catálogos para resolver el responsable/ámbito de cada paso (controlados contra la DB) ──
// Se cargan desde el endpoint genérico de tablas; así la UI solo permite referenciar entidades existentes.
const cargoOptions = ref([]);
const unitOptions = ref([]);
const unitTypeOptions = ref([]);
// Por qué relación del organigrama sube «La jefatura de una unidad superior» (D-19). Va en su propia
// petición: si fallara, no debe llevarse por delante los otros tres catálogos.
// SÓLO LAS DE HERENCIA (dueño, 2026-12-04): son las que hacen jerarquía. El servidor rechaza las demás.
const relationTypeOptions = ref([]);
const loadRelationTypes = async () => {
  try {
    const { data } = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("relation_unit_types"), { params: { filter_is_active: 1, orderBy: "name", order: "asc", limit: 100 } });
    relationTypeOptions.value = toRows(data)
      .map((r) => ({ id: r.id, name: r.name || r.code || `Relación ${r.id}`, hereda: Number(r.is_inheritance_allowed) === 1 }))
      .filter((r) => r.hereda);
  } catch {
    relationTypeOptions.value = [];
  }
};
// Las personas NO se cargan: se buscan (`AppBuscadorDePersona`, F33.P2.T5). Esto es sólo la memoria
// de los nombres ya elegidos, para los resúmenes de cada paso.
const personOptions = ref([]);
const workflowCatalogsLoaded = ref(false);
const toRows = (data) => (Array.isArray(data) ? data : (data?.rows || data?.data || []));
const loadWorkflowCatalogs = async () => {
  if (workflowCatalogsLoaded.value) {
    return;
  }
  loadRelationTypes();
  try {
    const [cargoRes, unitRes, unitTypeRes] = await Promise.all([
      axios.get(API_ROUTES.ADMIN_SQL_TABLE("cargos"), { params: { filter_is_active: 1, orderBy: "name", order: "asc", limit: 500 } }),
      // Sólo las unidades que RIGEN: su estado sale de sus vidas, ya no de una bandera (frente 27, D-03).
      axios.get(API_ROUTES.ADMIN_SQL_TABLE("units"), { params: { filter_estado: "vigente", orderBy: "name", order: "asc", limit: 1000 } }),
      axios.get(API_ROUTES.ADMIN_SQL_TABLE("unit_types"), { params: { orderBy: "name", order: "asc", limit: 500 } }),
    ]);
    cargoOptions.value = toRows(cargoRes.data).map((r) => ({ id: r.id, code: r.code || "", name: r.name || r.code || `Cargo ${r.id}` }));
    unitOptions.value = toRows(unitRes.data).map((r) => ({ id: r.id, name: r.label || r.name || `Unidad ${r.id}`, unit_type_id: r.unit_type_id ?? null }));
    unitTypeOptions.value = toRows(unitTypeRes.data).map((r) => ({ id: r.id, name: r.name || `Tipo ${r.id}` }));
    workflowCatalogsLoaded.value = true;
  } catch {
    cargoOptions.value = [];
    unitOptions.value = [];
    unitTypeOptions.value = [];
  }
};

const props = defineProps({
  draftArtifactEditId: { type: String, default: "" },
  draftArtifactError: { type: String, default: "" },
  draftArtifactLoading: { type: Boolean, default: false },
  draftArtifactForm: { type: Object, default: () => ({}) },
  getDraftArtifactFileLabel: { type: Function, required: true },
  // Cuando el wizard crea un proceso desde este modal, se pasa su id para seleccionarlo y refrescar opciones.
  newEdicionDeProcesoId: { type: [String, Number], default: "" },
  // Configuración de origen al crear una plantilla desde el flujo de edición de configuración:
  // se preselecciona en el select (y se refrescan las opciones para incluirla aunque sea borrador).
  preselectEdicionDeProcesoId: { type: [String, Number], default: "" },
  // Embebido: renderiza el wizard sin su propio overlay (para hospedarlo como pestaña dentro de otro modal).
  embedded: { type: Boolean, default: false },
  // Actualización guiada (F2): si está presente, esta plantilla borrador tiene una config borrador asociada;
  // "Publicar" pasa a "Publicar y activar config" (emite finish-guided) y se oculta "Nueva versión".
  guidedConfigId: { type: [String, Number], default: null }
});

const emit = defineEmits(["update:form", "file-change", "drop", "close", "submit", "new-version", "create-process", "publish", "retire", "finish-guided"]);

// Ciclo de vida de la versión: gobierna el strip (publicar/retirar) y el badge.
const lifecycleState = computed(() => String(props.draftArtifactForm.lifecycle_state || "published"));
const lifecycleLabel = computed(() => ({ draft: "Borrador", published: "Publicada", retired: "Retirada" }[lifecycleState.value] || lifecycleState.value));
const lifecycleBadgeClass = computed(() => {
  if (lifecycleState.value === "published") return "text-success";
  if (lifecycleState.value === "draft") return "text-warning";
  return "text-muted";
});
// Solo lectura: editando una versión publicada/retirada (inmutable). Se ve el contenido pero no se edita ni
// se guarda; el strip ofrece "Nueva versión" para crear una versión editable.
const isReadOnly = computed(() => !!props.draftArtifactEditId && lifecycleState.value !== "draft");
const modalRef = ref(null);
const shellComponent = computed(() => (props.embedded ? AppInlineShell : AppModalShell));

// Tipo de plantilla: 'institucional' (de proceso) | 'personal' (de usuario). Gatea las opciones de autoría de pasos.
const propiedad = computed(() => (String(props.draftArtifactForm.propiedad || "institucional") === "personal" ? "personal" : "institucional"));
const isPersonal = computed(() => propiedad.value === "personal");

// Cada vez que el modal se muestra, refresca las configuraciones (para incluir borradores recién creados)
// y, si se abrió desde el flujo de edición de una configuración, la preselecciona en el select.
const refreshDefinitionOptionsOnShow = async () => {
  await loadProcessDefinitionOptions();
  if (
    !props.draftArtifactEditId
    && props.preselectEdicionDeProcesoId
    && !props.draftArtifactForm.edicion_de_proceso_id
  ) {
    updateField("edicion_de_proceso_id", String(props.preselectEdicionDeProcesoId));
  }
};
onMounted(() => {
  modalRef.value?.el?.addEventListener("shown.bs.modal", refreshDefinitionOptionsOnShow);
  modalRef.value?.el?.addEventListener("shown.bs.modal", loadWorkflowCatalogs);
  // En modo embebido (pestaña Crear dentro del picker) no hay evento shown.bs.modal: los catálogos de
  // tipos/unidades/cargos se cargan al montar para que los selectores "Por cargo" funcionen.
  if (props.embedded) {
    refreshDefinitionOptionsOnShow();
    loadWorkflowCatalogs();
  }
});

// Al volver del wizard con un proceso nuevo: recarga opciones y selecciona el creado.
watch(() => props.newEdicionDeProcesoId, async (id) => {
  if (!id) {
    return;
  }
  await loadProcessDefinitionOptions();
  updateField("edicion_de_proceso_id", String(id));
  activeTab.value = "general";
});

// ── Pestañas ──
// Flujo guiado: datos generales → documento de referencia → entrega → firmas.
const TAB_KEYS = ["general", "formatos", "entrega", "firmas"];
// Un recorrido libre no se traza aquí (lo define quien envía) → se ocultan las pestañas de entrega y firmas.
// Al crear, el recorrido es el que se elige en General; al editar, el del vínculo desde el que se abrió
// (si se abrió desde uno: ver `openDraftArtifactModal`).
const recorridoLibre = computed(() => esRecorridoLibre(props.draftArtifactForm));
const avisoDePasos = computed(() => (isReadOnly.value ? "" : avisoDePasosQueSeRetiran(props.draftArtifactForm)));
const visibleTabKeys = computed(() =>
  (recorridoLibre.value ? TAB_KEYS.filter((key) => key !== "entrega" && key !== "firmas") : TAB_KEYS)
);
const activeTab = ref("general");
// Si el recorrido pasa a libre estando en una pestaña de flujo ya oculta, regresa a General.
watch(recorridoLibre, () => {
  if (!visibleTabKeys.value.includes(activeTab.value)) activeTab.value = "general";
});

const isGeneralComplete = computed(() => {
  const hasName = Boolean(String(props.draftArtifactForm.display_name || "").trim());
  // El destino sólo se exige donde se PIDE: al editar o con el proceso por contexto el campo no se
  // pinta, y exigirlo dejaba «General» sin ✓ para siempre (F25.P9.T27). Misma condición que el v-if.
  const seEligeDestino = !hasPreselectedProcess.value && !props.draftArtifactEditId;
  const hasProcess = !seEligeDestino || !requireProcessLink.value
    || Boolean(props.draftArtifactForm.edicion_de_proceso_id);
  return hasName && hasProcess;
});
// Al crear se exige al menos un documento de referencia (pdf/docx/xlsx/pptx): la plantilla nace sin generador (D-41).
// En edición se considera completo si ya hay formatos existentes en la plantilla.
const isFormatosComplete = computed(() => {
  const labels = ["pdf", "docx", "xlsx", "pptx"].map((k) => props.getDraftArtifactFileLabel(k));
  const hasUploadedDoc = labels.some((l) => l && l !== "Sin archivo");
  if (hasUploadedDoc) return true;
  return Boolean(props.draftArtifactEditId);
});
const isEntregaComplete = computed(() => fillSteps.value.length > 0);
const isFirmasComplete = computed(() => signatureSteps.value.length > 0);

// Requisitos para crear: proceso destino + documento de referencia + >=1 paso de entrega.
// (Las firmas son opcionales). En edición no se bloquea el guardado.
const canSubmit = computed(() => {
  if (props.draftArtifactEditId) return true;
  // Con recorrido libre no se exige ≥1 paso de entrega (se define al enviar).
  const flowOk = recorridoLibre.value || isEntregaComplete.value;
  return isGeneralComplete.value && isFormatosComplete.value && flowOk;
});

// Motivo dinámico de bloqueo (tooltip del botón "Crear"): lista SOLO lo que falta según el modo y el
// contexto (p. ej. un recorrido libre desde el proceso no pide "proceso destino" ni "flujo de entrega").
const submitBlockReason = computed(() => {
  if (canSubmit.value) return "";
  const missing = [];
  if (!String(props.draftArtifactForm.display_name || "").trim()) missing.push("nombre");
  if (requireProcessLink.value && !hasPreselectedProcess.value && !props.draftArtifactForm.edicion_de_proceso_id) missing.push("proceso destino");
  if (!isFormatosComplete.value) missing.push("documento de referencia");
  if (!recorridoLibre.value && !isEntregaComplete.value) missing.push("al menos un paso de entrega en el recorrido");
  return missing.length ? `Faltan: ${missing.join(", ")}.` : "";
});

const tabState = {
  general: isGeneralComplete,
  formatos: isFormatosComplete,
  entrega: isEntregaComplete,
  firmas: isFirmasComplete,
};
const TAB_LABELS = { general: "General", formatos: "Formatos", entrega: "Entrega", firmas: "Firmas" };
const tabDescriptors = computed(() => visibleTabKeys.value.map((key) => ({
  key,
  label: `${TAB_LABELS[key]}${tabState[key].value ? " ✓" : ""}`,
})));

const currentTabIndex = computed(() => visibleTabKeys.value.indexOf(activeTab.value));
const isFirstTab = computed(() => currentTabIndex.value <= 0);
const isLastTab = computed(() => currentTabIndex.value >= visibleTabKeys.value.length - 1);
const goNextTab = () => {
  const next = visibleTabKeys.value[currentTabIndex.value + 1];
  if (next) activeTab.value = next;
};
const goPrevTab = () => {
  const prev = visibleTabKeys.value[currentTabIndex.value - 1];
  if (prev) activeTab.value = prev;
};
// Reinicia a la primera pestaña al cambiar entre crear/editar.
watch(() => props.draftArtifactEditId, () => { activeTab.value = "general"; });

// Nueva versión (semver): el usuario elige el nivel en un diálogo y el back calcula la nueva versión.
const versionBumpLevel = ref("minor");
const showVersionDialog = ref(false);
const versionBumpOptions = [
  { value: "patch", label: "Parche", example: "X.Y.Z+1", hint: "Correcciones o ajustes menores." },
  { value: "minor", label: "Menor", example: "X.Y+1.0", hint: "Cambios compatibles (nuevos campos, mejoras)." },
  { value: "major", label: "Mayor", example: "X+1.0.0", hint: "Cambios importantes o incompatibles." }
];
const openVersionDialog = () => {
  versionBumpLevel.value = "minor";
  showVersionDialog.value = true;
};
const confirmNewVersion = () => {
  showVersionDialog.value = false;
  emit("new-version", versionBumpLevel.value);
};

const updateField = (fieldName, value) => {
  emit("update:form", { ...props.draftArtifactForm, [fieldName]: value });
};

// ── La emisión, según el proceso al que va la plantilla (F36.P8.T7) ──
// En un proceso permanente «Única» sale deshabilitada y la plantilla nace con «Múltiple». El valor
// se escribe en el formulario, que es lo que se envía: si sólo se cambiara lo que enseña el
// selector, guardar sin tocarlo seguiría mandando «única» y la base lo rechazaría con un 409.
const procesoPermanente = computed(() => {
  const elegido = String(props.draftArtifactForm.edicion_de_proceso_id || "");
  return Boolean(elegido) && processDefinitionOptions.value.some((proc) => String(proc.id) === elegido && proc.permanente);
});
const emisiones = computed(() => emisionesPara(procesoPermanente.value));
const recorridos = computed(() => recorridosPara(procesoPermanente.value));
const emisionDelFormulario = computed(() => emisionDeUnoNuevo(props.draftArtifactForm, procesoPermanente.value));
watch(
  () => [props.draftArtifactEditId, props.draftArtifactForm.emision, emisionDelFormulario.value],
  ([editando, escrita, laQueToca]) => {
    if (!editando && escrita !== laQueToca) updateField("emision", laQueToca);
  },
  { immediate: true }
);

// ── Flujo de entrega ──
const fillSteps = computed(() => props.draftArtifactForm.fill_workflow?.steps || []);
const commitFillSteps = (steps) => {
  emit("update:form", { ...props.draftArtifactForm, fill_workflow: { required: true, ...props.draftArtifactForm.fill_workflow, steps } });
};
const addFillStep = () => {
  // El nuevo paso se agrega al final, así que su índice es la longitud ACTUAL (antes del commit). Leer la
  // longitud después de commit daría el valor viejo (el prop no se actualiza de forma síncrona).
  const newIndex = fillSteps.value.length;
  commitFillSteps([...fillSteps.value, {
    order: newIndex + 1,
    name: "",
    resolver_type: "task_assignee",
    cargo_id: null,
    cargo_code: "",
    unit_scope_type: null,
    unit_id: null,
    unit_type_id: null,
    filter_unit_type_id: null,
    relation_type_id: null,
    niveles: null,
    person_id: null,
    position_id: null,
    // `field_refs` SE QUEDA, y es el unico de los cinco que no se va: no tiene columna --nunca la tuvo--
    // pero SI esta en el contrato HTTP del editor, fijado por el golden `schema_flow_reread`. Lo que lo
    // mataria es retirarlo tambien del aplanado del endpoint, en el mismo commit.
    field_refs: [],
    required: true
  }]);
  expandedFillStep.value = newIndex; // auto-expande el nuevo
};
const updateFillStep = (index, prop, value) => {
  commitFillSteps(fillSteps.value.map((s, i) => (i === index ? { ...s, [prop]: value } : s)));
};
const patchFillStep = (index, patch) => {
  commitFillSteps(fillSteps.value.map((s, i) => (i === index ? { ...s, ...patch } : s)));
};
const removeFillStep = (index) => {
  commitFillSteps(renumberSteps(fillSteps.value.filter((_, i) => i !== index)));
  if (expandedFillStep.value === index) expandedFillStep.value = null;
};

// ── Resúmenes colapsables + reordenar (drag) + tonos por paso (entrega y firmas) ──
const expandedFillStep = ref(null);
const expandedSignatureStep = ref(null);
const toggleFillStep = (index) => { expandedFillStep.value = expandedFillStep.value === index ? null : index; };
const toggleSignatureStep = (index) => { expandedSignatureStep.value = expandedSignatureStep.value === index ? null : index; };

/* Paleta de tonos para diferenciar pasos (se cicla por indice).
   ⚠️ NO ENTRA en `estadoTono.js`, y la razon es el criterio de F3.3: esto NO es estado. El color
   no significa nada —no dice si el paso esta bien o mal—, solo separa un paso del siguiente, igual
   que los `…AccentClass` de `homeView.helpers.js`. Un diccionario valor→tono no tiene aqui ningun
   valor que traducir.

   ✅ CERRADO EN F8 (2026-08-20). Este mapa tenia DOS columnas y solo una estaba bien: el `badge`
   pedia un NOMBRE de tono y el `card` devolvia un COLOR —`border-emerald-200`, `border-amber-200`,
   `border-rose-200`—, tres de ellos de familias que **ni siquiera son de la paleta adoptada**. Su
   propio comentario lo aparcaba en esta fase. Ahora la lista son SEIS NOMBRES DE TONO y las dos
   clases se derivan; el color de la tarjeta lo pone `deasy-flow-step-card--<tono>`. */
const TONOS_PASO = ["primary", "success", "warning", "info", "danger", "primary"];
const tonoPaso = (index) => TONOS_PASO[index % TONOS_PASO.length];
const stepToneClass = (index) => `deasy-flow-step-card--${tonoPaso(index)}`;
const stepBadgeClass = (index) => `deasy-icon-box--${tonoPaso(index)}`;

// Etiquetas legibles desde los catálogos cargados.
const cargoName = (id) => cargoOptions.value.find((c) => Number(c.id) === Number(id))?.name || "";
const personName = (id) => personOptions.value.find((p) => Number(p.id) === Number(id))?.name || "";
const unitName = (id) => unitOptions.value.find((u) => Number(u.id) === Number(id))?.name || "";
const unitTypeName = (id) => unitTypeOptions.value.find((t) => Number(t.id) === Number(id))?.name || "";
const scopeSummary = (obj) => {
  const scope = String(obj?.unit_scope_type || "");
  if (scope === "unit_exact") return unitName(obj?.unit_id) || "unidad específica";
  if (scope === "unit_type") return `tipo: ${unitTypeName(obj?.unit_type_id) || "—"}`;
  return "misma unidad del entregable";
};
// Resumen de "quién" para un objeto con resolutor (paso de entrega o firmante).
const whoSummary = (obj) => {
  const who = stepWhoMode(obj);
  if (who === "task_assignee") return "Responsable del entregable";
  if (who === "person") return personName(obj?.person_id) ? `Persona: ${personName(obj?.person_id)}` : "Persona concreta";
  if (who === "ancestor") return resumenDeSubida(obj);
  const cargo = cargoName(obj?.cargo_id);
  return `${cargo ? `Cargo: ${cargo}` : "Por cargo"} · ${scopeSummary(obj)}`;
};
const fillWhoSummary = (step) => whoSummary(step);
// El resumen del paso plegado decia «N firmantes · Todas», y el segundo termino era el cupo. Sin cupo,
// lo unico que hay que decir es cuantos firman: todos.
const signatureSummary = (step) => {
  const n = stepSigners(step).length;
  return `${n} firmante${n === 1 ? "" : "s"}`;
};

// Reordenar pasos por drag (DnD nativo). Renumera `order` para mantener 1..N.
const renumberSteps = (arr) => arr.map((s, i) => ({ ...s, order: i + 1 }));
const moveInArray = (arr, from, to) => {
  const copy = [...arr];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
};
const stepDrag = ref({ kind: null, index: null });
const onStepDragStart = (kind, index) => { stepDrag.value = { kind, index }; };
const onStepDragEnd = () => { stepDrag.value = { kind: null, index: null }; };
const onStepDrop = (kind, index) => {
  const { kind: fromKind, index: from } = stepDrag.value;
  onStepDragEnd();
  if (fromKind !== kind || from === null || from === index) return;
  if (kind === "fill") {
    commitFillSteps(renumberSteps(moveInArray(fillSteps.value, from, index)));
    if (expandedFillStep.value === from) expandedFillStep.value = index;
  } else {
    commitSignature({ steps: renumberSteps(moveInArray(signatureSteps.value, from, index)) });
    if (expandedSignatureStep.value === from) expandedSignatureStep.value = index;
  }
};
// "Quién hace el paso": 'task_assignee' (responsable del entregable) | 'scope' (cargo por ubicación) |
// 'ancestor' (la jefatura de la unidad N niveles arriba, SOLO en plantillas institucionales) |
// 'person' (persona concreta, SOLO en plantillas de usuario/ad-hoc). El conjunto de opciones lo gatea el
// tipo de plantilla (propiedad), tanto en front como en back.
// Una relación ya guardada que dejó de estar activa o de ser de herencia se sigue viendo: si no, el
// campo saldría vacío en silencio. El guardado la valida en el servidor.
const relationTypeOptionsFor = (obj) => {
  const id = Number(obj?.relation_type_id) || null;
  if (!id || relationTypeOptions.value.some((r) => Number(r.id) === id)) return relationTypeOptions.value;
  return [...relationTypeOptions.value, { id, name: `Relación ${id} (no disponible)` }];
};

const updateFillStepWho = (index, value) => {
  if (value === "task_assignee") {
    patchFillStep(index, { resolver_type: "task_assignee", ...SIN_UBICACION, person_id: null, ...SIN_SUBIDA });
    return;
  }
  if (value === "person") {
    patchFillStep(index, { resolver_type: "specific_person", ...SIN_UBICACION, ...SIN_SUBIDA });
    return;
  }
  if (value === "ancestor") {
    patchFillStep(index, subidaInicial(relationTypeOptions.value));
    return;
  }
  const scopeType = mismaUnidadDisponible.value ? "context_exact" : "unit_exact";
  // Se primero la ubicación: al entrar a "por cargo" se limpia el cargo (se ofrecerá según la ubicación).
  patchFillStep(index, {
    resolver_type: "cargo_in_scope",
    unit_scope_type: scopeType,
    cargo_id: null,
    unit_id: null,
    unit_type_id: null,
    filter_unit_type_id: null,
    person_id: null,
    ...SIN_SUBIDA
  });
  if (scopeType === "context_exact") loadResolvableCargos({});
};
const updateFillStepUbicacion = (index, value) => {
  // Cambiar de ubicación invalida el cargo elegido (el conjunto resoluble cambia).
  patchFillStep(index, {
    unit_scope_type: value,
    cargo_id: null,
    unit_id: value === "unit_exact" ? (fillSteps.value[index]?.unit_id ?? null) : null,
    unit_type_id: null,
    filter_unit_type_id: null
  });
  if (value === "context_exact") loadResolvableCargos({});
};
// Elegir el tipo de unidad (ámbito) recarga los cargos resolubles en cualquier unidad de ese tipo.
const onUnitTypeScopeChange = (index, value) => {
  patchFillStep(index, { unit_type_id: value, cargo_id: null });
  if (value) loadResolvableCargos({ unitTypeId: value });
};
// El "Modo" (uno cualquiera / todas) solo aplica con cargo (puede resolver varias personas).
const fillStepNeedsUnit = (step) => String(step?.unit_scope_type || "") === "unit_exact";
const fillStepNeedsUnitType = (step) => String(step?.unit_scope_type || "") === "unit_type";

// Unidad fija = ruteo a una oficina concreta (puede estar fuera del alcance). El filtro por tipo es solo un
// atajo de navegación para acortar la lista; no se persiste (el paso guarda únicamente unit_id).
const fillStepUnitOptions = (step) => {
  if (step?.filter_unit_type_id) {
    return unitOptions.value.filter((u) => Number(u.unit_type_id) === Number(step.filter_unit_type_id));
  }
  return unitOptions.value;
};
const onUnitTypeFilterChange = (index, value) => {
  patchFillStep(index, { filter_unit_type_id: value, unit_id: null, cargo_id: null });
};
// Elegir la unidad fija recarga los cargos resolubles de ESA unidad e invalida el cargo previo.
const onUnitExactUnitChange = (index, value) => {
  patchFillStep(index, { unit_id: value, cargo_id: null });
  if (value) loadResolvableCargos({ unitId: value });
};

// Cargos resolubles por ubicación (con titular vigente): el back es la fuente, así no se ofrece un cargo que
// el paso no podría resolver. Cacheado por clave 'ctx' (alcance del proceso, para "misma unidad") o
// 'u:<id>' (unidad fija). 'ctx' sirve a TODOS los pasos context_exact; cada unidad fija tiene su entrada.
const resolvableCargos = ref({});
//
// EL PROCESO SÓLO HACE FALTA PARA 'ctx' (F25.P5.T14). Con la unidad o el tipo ya elegidos, los cargos
// son un dato del organigrama y se piden sin configuración. Antes la guarda de abajo cortaba los tres
// casos, y una plantilla que ya existe —que se abre sin configuración— no podía elegir cargo.
const loadResolvableCargos = async ({ unitId = null, unitTypeId = null } = {}) => {
  const defId = props.draftArtifactForm.edicion_de_proceso_id;
  // «En la misma unidad del entregable» en una plantilla que ya existe: no hay versión elegida, pero
  // la edición sabe en qué líneas está, y el servidor responde con los cargos que ellas alcanzan.
  const edicionId = !unitId && !unitTypeId && !defId ? props.draftArtifactEditId : null;
  const lugarDicho = Boolean(unitId || unitTypeId || edicionId);
  if (!lugarDicho && !defId) return;
  const key = unitTypeId ? `ut:${unitTypeId}` : (unitId ? `u:${unitId}` : "ctx");
  if (resolvableCargos.value[key]) return;
  resolvableCargos.value = { ...resolvableCargos.value, [key]: { loading: true, cargos: [] } };
  try {
    const params = {};
    if (unitTypeId) params.unit_type_id = unitTypeId;
    else if (unitId) params.unit_id = unitId;
    else if (edicionId) params.edicion_id = edicionId;
    const ruta = lugarDicho ? API_ROUTES.ADMIN_SQL_CARGOS_CON_PUESTO : API_ROUTES.ADMIN_SQL_PROCESS_RESOLVABLE_CARGOS(defId);
    const { data } = await axios.get(ruta, { params });
    resolvableCargos.value = { ...resolvableCargos.value, [key]: { loading: false, cargos: data?.cargos || [] } };
  } catch {
    resolvableCargos.value = { ...resolvableCargos.value, [key]: { loading: false, cargos: [] } };
  }
};
const fillStepCargoKey = (step) => {
  const scope = String(step?.unit_scope_type || "");
  if (scope === "unit_exact") return step?.unit_id ? `u:${step.unit_id}` : null;
  if (scope === "unit_type") return step?.unit_type_id ? `ut:${step.unit_type_id}` : null;
  return "ctx";
};
// El cargo solo es elegible cuando la ubicación está definida: con reglas (misma unidad), con unidad elegida
// (unidad específica) o con tipo de unidad elegido.
const fillStepCargoReady = (step) => {
  const scope = String(step?.unit_scope_type || "");
  if (scope === "unit_exact") return Boolean(step?.unit_id);
  if (scope === "unit_type") return Boolean(step?.unit_type_id);
  return mismaUnidadDisponible.value;
};
const fillStepCargoOptions = (step) => {
  const key = fillStepCargoKey(step);
  const list = (key && resolvableCargos.value[key]?.cargos) || [];
  // Si el cargo ya elegido no está en la lista (p. ej. perdió titular tras guardarse), se conserva visible
  // para no vaciar el select en silencio; el guardado lo validará en back.
  if (step?.cargo_id && !list.some((c) => Number(c.id) === Number(step.cargo_id))) {
    const known = cargoOptions.value.find((c) => Number(c.id) === Number(step.cargo_id));
    if (known) return [...list, { id: known.id, name: `${known.name} (sin puesto aquí)` }];
  }
  return list;
};
const fillStepCargoPlaceholder = (step) => {
  if (!fillStepCargoReady(step)) {
    const scope = String(step?.unit_scope_type || "");
    if (scope === "unit_exact") return "Elige primero la unidad";
    if (scope === "unit_type") return "Elige primero el tipo de unidad";
    return "— Selecciona cargo —";
  }
  const entry = resolvableCargos.value[fillStepCargoKey(step)];
  if (entry?.loading) return "Cargando cargos…";
  if (entry && !entry.cargos.length) return "Sin cargos con puesto aquí";
  return "— Selecciona cargo —";
};
// Precarga las listas de cargos necesarias al abrir/editar (pasos ya guardados) o al cargar el alcance.
const ensureResolvableCargosLoaded = () => {
  let needsCtx = false;
  // Mismos cargos resolubles sirven a entrega (un resolutor por paso) y firmas (varios firmantes por paso).
  const considerScopeObject = (obj) => {
    if (String(obj?.resolver_type || "") !== "cargo_in_scope") return;
    const scope = String(obj?.unit_scope_type || "");
    if (scope === "unit_exact") {
      if (obj?.unit_id) loadResolvableCargos({ unitId: obj.unit_id });
    } else if (scope === "unit_type") {
      if (obj?.unit_type_id) loadResolvableCargos({ unitTypeId: obj.unit_type_id });
    } else {
      needsCtx = true;
    }
  };
  for (const step of fillSteps.value) considerScopeObject(step);
  for (const step of (props.draftArtifactForm.signature_workflow?.steps || [])) {
    const signers = Array.isArray(step?.signers) && step.signers.length ? step.signers : [step];
    for (const signer of signers) considerScopeObject(signer);
  }
  if (needsCtx && mismaUnidadDisponible.value) loadResolvableCargos({});
};

// Ámbito resoluble del proceso vinculado (sus reglas objetivo): habilita los ámbitos de contexto y
// acota el select de unidades. Sin reglas, los ámbitos de contexto resolverían a nadie.
const processScope = ref(null);
const processScopeLoading = ref(false);
const loadProcessScope = async (definitionId) => {
  if (!definitionId) {
    processScope.value = null;
    return;
  }
  processScopeLoading.value = true;
  try {
    const { data } = await axios.get(API_ROUTES.ADMIN_SQL_PROCESS_TARGET_SCOPE(definitionId));
    processScope.value = data || null;
  } catch {
    processScope.value = null;
  } finally {
    processScopeLoading.value = false;
  }
};
watch(() => props.draftArtifactForm.edicion_de_proceso_id, (id) => { loadProcessScope(id); }, { immediate: true });
const processHasRules = computed(() => Boolean(processScope.value?.has_rules));
// «EN LA MISMA UNIDAD DEL ENTREGABLE» SE PUEDE ELEGIR con reglas en el proceso vinculado O, sin
// proceso, en una plantilla que ya existe (D-29): la edición sabe en qué líneas está y el servidor
// lista sus cargos por `edicion_id`. Hasta el 2026-12-04 las seis guardas de abajo miraban sólo
// `processHasRules`, así que la petición de F25.P5.T15 existía y ningún camino de la pantalla la
// disparaba: la opción salía deshabilitada («requiere reglas») y el desplegable de cargo, también.
const mismaUnidadDisponible = computed(() =>
  processHasRules.value
  || (!props.draftArtifactForm.edicion_de_proceso_id && Boolean(props.draftArtifactEditId))
);
// Precarga los cargos resolubles de los pasos por cargo (al abrir/editar o cuando llega el alcance). Va aquí
// para que processHasRules ya esté declarado al ejecutarse de inmediato.
watch([fillSteps, mismaUnidadDisponible], ensureResolvableCargosLoaded, { immediate: true });

// ── Flujo de firmas ── Mismo modelo que entrega (resolver "Quién firma"). Sin anclas: el hueco del token
// lo acuña el convertidor de la receta, uno por FIRMANTE.
const signatureSteps = computed(() => props.draftArtifactForm.signature_workflow?.steps || []);
watch(signatureSteps, ensureResolvableCargosLoaded);
/* `required` SE DERIVA DE LOS PASOS, no se conserva. Una plantilla sin pasos de firma llega del
   servidor con `required: false`; aquí se escribía `required: true` ANTES de esparcir lo que había,
   así que el `false` del servidor ganaba, el primer paso añadido viajaba con `required: false` y
   `buildWorkflowsDocument` descartaba el lado entero: no se guardaba y no avisaba (F25.P9.T10). */
const commitSignature = (patch) => {
  const siguiente = {
    steps: signatureSteps.value,
    ...props.draftArtifactForm.signature_workflow,
    ...patch,
  };
  emit("update:form", {
    ...props.draftArtifactForm,
    signature_workflow: { ...siguiente, required: (siguiente.steps || []).length > 0 },
  });
};
// Firmante por defecto (resolutor inicial = responsable del entregable).
const newSignatureSigner = () => ({
  resolver_type: "task_assignee",
  cargo_id: null,
  unit_scope_type: null,
  unit_id: null,
  unit_type_id: null,
  filter_unit_type_id: null,
  relation_type_id: null,
  niveles: null,
  person_id: null
});
// Firmantes del paso (lista). Back-compat: si un paso llega sin lista, se trata como vacío (se podrá añadir).
const stepSigners = (step) => (Array.isArray(step?.signers) ? step.signers : []);

// LOS NOMBRES DE LAS PERSONAS YA ELEGIDAS. Una plantilla que se abre para editar trae `person_id`
// sin nombre: se piden al buscador por id (sólo esos, con los mismos campos mínimos).
const recordarPersona = ({ id, name }) => {
  if (!personName(id)) personOptions.value = [...personOptions.value, { id, name }];
};
const idsDePersonasElegidas = computed(() => [...new Set(
  [...fillSteps.value, ...signatureSteps.value.flatMap(stepSigners)].map((o) => Number(o?.person_id)).filter((id) => id > 0)
)]);
watch(idsDePersonasElegidas, async (ids) => {
  const faltan = ids.filter((id) => !personName(id));
  if (!faltan.length) return;
  try {
    const { data } = await axios.get(API_ROUTES.SIGN_SIGNER_CANDIDATES, { params: { ids: faltan.join(",") } });
    (Array.isArray(data) ? data : []).forEach((p) => recordarPersona({ id: p.id, name: `${p.first_name || ""} ${p.last_name || ""}`.trim() || p.email || `Persona ${p.id}` }));
  } catch {
    // Sin nombre, el resumen dice «Persona concreta»: se ve el hueco, no un error.
  }
}, { immediate: true });

const addSignatureStep = () => {
  const newIndex = signatureSteps.value.length; // índice del nuevo paso (se agrega al final)
  commitSignature({ steps: [...signatureSteps.value, {
    order: newIndex + 1,
    name: "",
    required: true,
    signers: [newSignatureSigner()]
  }] });
  expandedSignatureStep.value = newIndex; // auto-expande el nuevo
};
const updateSignatureStep = (index, prop, value) => {
  commitSignature({ steps: signatureSteps.value.map((s, i) => (i === index ? { ...s, [prop]: value } : s)) });
};
const patchSignatureStep = (index, patch) => {
  commitSignature({ steps: signatureSteps.value.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
};
const removeSignatureStep = (index) => {
  commitSignature({ steps: signatureSteps.value.filter((_, i) => i !== index) });
};

// ── Firmantes de un paso ── Cada firmante tiene su propio resolutor; el cupo entre ellos lo da approval_mode.
const addSignatureSigner = (index) => {
  const step = signatureSteps.value[index];
  if (!step) return;
  patchSignatureStep(index, { signers: [...stepSigners(step), newSignatureSigner()] });
};
const removeSignatureSigner = (index, si) => {
  const step = signatureSteps.value[index];
  if (!step) return;
  const current = stepSigners(step);
  if (current.length <= 1) return;
  patchSignatureStep(index, { signers: current.filter((_, i) => i !== si) });
};
const patchSignatureSigner = (index, si, patch) => {
  const step = signatureSteps.value[index];
  if (!step) return;
  const signers = stepSigners(step).map((s, i) => (i === si ? { ...s, ...patch } : s));
  patchSignatureStep(index, { signers });
};
const updateSignatureSigner = (index, si, prop, value) => patchSignatureSigner(index, si, { [prop]: value });

// "Quién firma" por firmante; los handlers de escritura commitean al firmante correspondiente.
const updateSignatureWho = (index, si, value) => {
  if (value === "task_assignee") {
    patchSignatureSigner(index, si, { resolver_type: "task_assignee", ...SIN_UBICACION, person_id: null, ...SIN_SUBIDA });
    return;
  }
  if (value === "person") {
    patchSignatureSigner(index, si, { resolver_type: "specific_person", ...SIN_UBICACION, ...SIN_SUBIDA });
    return;
  }
  if (value === "ancestor") {
    patchSignatureSigner(index, si, subidaInicial(relationTypeOptions.value));
    return;
  }
  const scopeType = mismaUnidadDisponible.value ? "context_exact" : "unit_exact";
  patchSignatureSigner(index, si, { resolver_type: "cargo_in_scope", unit_scope_type: scopeType, ...SIN_CARGO, person_id: null, ...SIN_SUBIDA });
  if (scopeType === "context_exact") loadResolvableCargos({});
};
const updateSignatureUbicacion = (index, si, value) => {
  const current = stepSigners(signatureSteps.value[index])[si];
  patchSignatureSigner(index, si, {
    unit_scope_type: value,
    cargo_id: null,
    unit_id: value === "unit_exact" ? (current?.unit_id ?? null) : null,
    unit_type_id: null,
    filter_unit_type_id: null
  });
  if (value === "context_exact") loadResolvableCargos({});
};
const onSignatureUnitTypeFilterChange = (index, si, value) => {
  patchSignatureSigner(index, si, { filter_unit_type_id: value, unit_id: null, cargo_id: null });
};
const onSignatureUnitExactChange = (index, si, value) => {
  patchSignatureSigner(index, si, { unit_id: value, cargo_id: null });
  if (value) loadResolvableCargos({ unitId: value });
};
const onSignatureUnitTypeScopeChange = (index, si, value) => {
  patchSignatureSigner(index, si, { unit_type_id: value, cargo_id: null });
  if (value) loadResolvableCargos({ unitTypeId: value });
};

const emitDraftFiles = (type, files) => {
  emit("file-change", type, { target: { files } });
};

// El archivo se gestiona en el padre (solo llega su etiqueta), así que el resaltado "lleno" del dropzone
// se deriva de que la etiqueta no sea el placeholder vacío.
const isDraftFileSelected = (kind) => {
  const label = props.getDraftArtifactFileLabel(kind);
  return Boolean(label) && label !== "Sin archivo";
};

defineExpose({ el: modalRef });
</script>
