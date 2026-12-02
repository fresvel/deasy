<template>
  <div class="w-full">
    <ProfileSectionShell
      :title="sectionTitle"
      :add-disabled="!canCreateDossier"
      add-disabled-title="No tienes permiso para agregar registros del dossier."
      @add="openModal"
      @refresh="loadDossier"
    >
      <template v-if="subsectionTabs.length" #tabs>
        <ProfileSubsectionTabs
          v-model="activeTab"
          :aria-label="tabsLabel"
          :tabs="subsectionTabs"
        />
      </template>

      <AppDataTable
        :fields="fields"
        :rows="tableRows"
        :row-key="(row) => row._id"
        empty-text="No hay registros."
        actions-label="ACCIÓN"
      >
        <template #cell="{ row, field }">
          <BtnSera v-if="field.name === 'sera'" :type="getSeraType(row.sera)" />
          <!-- Cada seccion pinta sus columnas especiales aqui; las que no cubra caen al genérico. -->
          <slot v-else name="cell" :row="row" :field="field">
            <span>{{ row[field.name] ?? '—' }}</span>
          </slot>
        </template>
        <template #actions="{ row }">
          <DossierDocumentActions
            :has-document="Boolean(row.url_documento)"
            :can-edit="canUpdateDossier"
            :can-upload="canUpdateDossier"
            :can-delete-document="canDeleteDossier"
            :can-delete="canDeleteDossier"
            @edit="editRecord(row)"
            @preview="previewDocument(row)"
            @download="downloadDocument(row)"
            @upload="triggerFileUpload(row._id)"
            @delete-document="deletePdfOnly(row)"
            @delete="openDelete(row)"
          />
        </template>
      </AppDataTable>
    </ProfileSectionShell>

    <!-- Modal Agregar/Editar. El formulario concreto lo inyecta la seccion por el slot #form. -->
    <AppModalShell
      ref="modal"
      :labelled-by="`${docType}-modal-title`"
      size="lg"
      :show-header="false"
      body-class="p-0"
    >
      <slot name="form" :editing-item="pendingEdit" :on-updated="onUpdated" :reload="loadDossier" :close="hideModal" :active-tab="activeTab" />
    </AppModalShell>

    <!-- Modal Eliminar -->
    <AppModalShell
      controlled
      :open="showDeleteModal"
      title="Confirmar eliminación" :imagen="ilustracionDe('advertencia')"
      :labelled-by="`${docType}-delete-modal-title`"
      size="md"
      @close="showDeleteModal = false"
    >
      <p class="text-sm text-body">
        <slot name="delete-question" :item="pendingDelete">
          ¿Deseas eliminar el registro seleccionado?
        </slot>
      </p>
      <template #footer>
        <AppButton variant="danger-outline" @click="showDeleteModal = false">Cancelar</AppButton>
        <AppButton variant="danger-outline" @click="confirmDelete">Eliminar</AppButton>
      </template>
    </AppModalShell>

    <!-- Oculto y disparado desde JS (triggerFileUpload): no tiene rotulo visible, asi que su nombre accesible va en aria-label. -->
    <input type="file" ref="fileInput" accept="application/pdf" aria-label="Seleccionar archivo PDF" class="hidden" @change="handleFileSelect" />
    <DossierPdfPreviewModal ref="pdfPreviewModal" />
  </div>
</template>

<script setup>
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
/**
 * CRUD de una seccion del dossier. Absorbe lo que los cinco *Section.vue clasicos repetian: el shell, las
 * subpestanas, la tabla, los dos modales, el input de fichero y el visor de PDF.
 *
 * Cada seccion queda como un wrapper que le pasa su `descriptor` (datos: clave del dossier, docType,
 * borrado/subida, subpestanas) y rellena tres slots con lo que de verdad es suyo:
 *   #form            -> su formulario Agregar*, con editing-item/on-updated/close ya cableados
 *   #cell            -> sus columnas especiales (fechas, listas...); el resto cae al generico
 *   #delete-question -> el texto del modal de borrado
 *
 * Investigacion NO usa esto: su modelo es de cinco sub-listas con columnas por pestana, otra bestia.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";
import { PROFILE_SECTIONS } from "@/modules/perfil/profileSections.js";
import ProfileSectionShell from "@/modules/perfil/components/ProfileSectionShell.vue";
import ProfileSubsectionTabs from "@/modules/perfil/components/ProfileSubsectionTabs.vue";
import DossierDocumentActions from "@/modules/perfil/components/DossierDocumentActions.vue";
import DossierPdfPreviewModal from "@/modules/perfil/components/DossierPdfPreviewModal.vue";
import BtnSera from "@/shared/components/buttons/BtnSera.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppDataTable from "@/shared/components/data/AppDataTable.vue";
import { mapDossierStatusToSeraType } from "@/modules/perfil/utils/dossierStatus";
import { useDossierSection } from "@/modules/perfil/composables/useDossierSection.js";

const props = defineProps({
  descriptor: { type: Object, required: true },
  /**
   * Columnas. Array, o funcion (activeTab) => array cuando alguna etiqueta depende de la subpestana
   * (Experiencia: "FUNCIONES" vs "CÁTEDRAS"). Siempre incluye la columna 'sera'.
   */
  fields: { type: [Array, Function], required: true },
  tabsLabel: { type: String, default: "Subsecciones" }
});

/* EL NOMBRE DE LA SECCION PARA LA FILA SUPERIOR DE LA BARRA.
 *
 * ⚠️ NO se pasa como texto ni se usa `tabsLabel`, que es OTRA cosa: la etiqueta accesible de la
 * lista de pestañas («Tipos de capacitación», «Subsecciones»). Ponerla de titulo daba nombres que
 * no son el de la seccion. El nombre bueno ya existe en `PROFILE_SECTIONS`, que es la fuente unica
 * del dossier —de ahi salen el menu lateral, las tarjetas y la ruta—, y el acuerdo con la ruta es
 * su `name`, que vue-router valida: equivocarse deja de ser silencioso. */
/* ⚠️ `ruta?.name` Y NO `ruta.name`: fuera de un router `useRoute()` devuelve `undefined`, y los
   tests unitarios de este componente lo montan sin router a proposito —lo que prueban es el
   filtrado por subpestaña, no la navegacion—. Sin la guarda, seis casos caian con
   "Cannot read properties of undefined". El titulo simplemente no se pinta, que es lo correcto:
   sin ruta no se sabe en que seccion estas. */
const ruta = useRoute();
const sectionTitle = computed(
  () => PROFILE_SECTIONS.find((x) => x.name === ruta?.name)?.label || ""
);

const s = useDossierSection(props.descriptor);
const {
  canCreateDossier, canUpdateDossier, canDeleteDossier,
  modal, pdfPreviewModal, fileInput,
  pendingEdit, pendingDelete, showDeleteModal, activeTab,
  subsectionTabs, tableRows,
  loadDossier, hideModal, openModal, editRecord, onUpdated,
  openDelete, confirmDelete, deletePdfOnly, previewDocument, downloadDocument,
  triggerFileUpload, handleFileSelect
} = s;

const docType = props.descriptor.docType;
const getSeraType = (sera) => mapDossierStatusToSeraType(sera);
/* LA COLUMNA `sera` ES EL ESTADO DE VERIFICACIÓN DEL REGISTRO (Enviado, Revisado, Certificado,
   Denegado: `BtnSera`). Va sin rótulo visible —el botón ya lo dice— pero su cabecera se anuncia;
   se pone aquí, una vez, y no en cada una de las seis secciones. */
const conRotuloDeEstado = (lista) => lista.map((f) => (f.name === "sera" ? { srLabel: "Verificación", ...f } : f));
const fields = computed(() => conRotuloDeEstado(typeof props.fields === "function" ? props.fields(activeTab.value) : props.fields));
</script>
