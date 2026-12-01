import { computed, ref } from "vue";
import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";
import { DEFAULT_USER_PHOTO, invalidateUserPhoto, resolveUserPhotoUrl } from "@/core/services/userPhotoService.js";
import { getStoredUser, storeUser } from "@/core/utils/accessControl.js";

/** «Nombre Apellido» del usuario, o `fallback` si no hay usuario o los dos vienen vacios. */
export const fullNameOf = (user, fallback = "Usuario") => {
  const firstName = user?.first_name ?? "";
  const lastName = user?.last_name ?? "";
  return `${firstName} ${lastName}`.trim() || fallback;
};

/**
 * El marcador de firma del usuario (`!-TOKEN-!`): el que trae el backend, o el que se arma con su
 * token. Vacio si no hay ninguno. Lo usan el sidebar del perfil y el firmador; antes cada uno lo
 * construia por su cuenta.
 */
export const signatureMarkerOf = (user) => {
  if (user?.signatureMarker) return user.signatureMarker;
  const rawToken = user?.signatureToken || user?.token || "";
  return rawToken ? `!-${rawToken}-!` : "";
};

/**
 * El usuario de la sesion tal como lo pinta el armazon de cada vista: el objeto guardado, su foto ya
 * resuelta (object URL del endpoint autenticado, o el avatar por defecto), su nombre y su marcador.
 *
 * Antes cada una de las cinco vistas con `AppWorkspaceShell` lo armaba a mano, y con tres resultados
 * distintos: home y perfil resolvian la foto, documentos y firmas pintaban `user.photo` en crudo (una
 * referencia del almacen, no una URL) y admin/procesos dejaban fijo `/images/avatar.png`.
 *
 * Es una factory, no un singleton: cada vista recibe su estado. La foto nueva de /perfil llega a las
 * demas porque se guarda con `storeUser` y la cache de `userPhotoService` se invalida al subirla.
 *
 * @param {object} [options]
 * @param {string} [options.fallbackName="Usuario"] nombre si el usuario no tiene ninguno.
 */
export function useCurrentUser({ fallbackName = "Usuario" } = {}) {
  const currentUser = ref(getStoredUser());
  const currentUserId = computed(() => currentUser.value?.id ?? currentUser.value?._id ?? null);
  const userPhoto = ref(DEFAULT_USER_PHOTO);
  const userFullName = computed(() => fullNameOf(currentUser.value, fallbackName));
  const signatureMarker = computed(() => signatureMarkerOf(currentUser.value));

  const resolvePhoto = async () => {
    userPhoto.value = currentUser.value ? await resolveUserPhotoUrl(currentUser.value) : DEFAULT_USER_PHOTO;
    return userPhoto.value;
  };

  /** Sustituye al usuario en memoria y en `localStorage`, y vuelve a resolver la foto. */
  const setUser = async (user) => {
    currentUser.value = user;
    storeUser(user);
    return resolvePhoto();
  };

  /** Pide `/users/me`, lo mezcla con lo guardado y lo guarda. Un fallo se registra y no rompe la vista. */
  const refresh = async () => {
    try {
      const { data } = await axios.get(API_ROUTES.USERS_ME);
      if (data?.user) {
        await setUser({ ...(currentUser.value ?? {}), ...data.user });
      }
    } catch (error) {
      console.error("Error al refrescar perfil del usuario:", error);
    }
    return currentUser.value;
  };

  /** Tras subir una foto: apunta la nueva referencia, tira la cacheada y la resuelve otra vez. */
  const replacePhoto = async (photoUrl) => {
    if (!currentUser.value) return userPhoto.value;
    invalidateUserPhoto(currentUserId.value);
    return setUser({ ...currentUser.value, photoUrl });
  };

  resolvePhoto();

  return {
    currentUser,
    currentUserId,
    userPhoto,
    userFullName,
    signatureMarker,
    resolvePhoto,
    setUser,
    refresh,
    replacePhoto
  };
}
