import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from uuid import uuid4

import pika
from asn1crypto import core as asn1_core
from asn1crypto import x509 as asn1_x509
from cryptography import x509 as crypto_x509
from cryptography.hazmat.primitives.serialization import pkcs12
from minio import Minio
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.pdf_utils.images import PdfImage
from pyhanko.pdf_utils.layout import AxisAlignment, InnerScaling, Margins, SimpleBoxLayoutRule
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign.general import load_cert_from_pemder
from pyhanko.sign import fields, signers
from pyhanko.sign.fields import SigSeedSubFilter
from pyhanko.sign.signers import PdfSignatureMetadata, PdfSigner
from pyhanko.sign.timestamps import HTTPTimeStamper
from pyhanko.sign.validation import validate_pdf_signature
from pyhanko.stamp import TextStampStyle
from pyhanko_certvalidator import ValidationContext
from pyhanko_certvalidator.errors import PathError, ValidationError as ErrorDeValidacionDeCadena

from find_marker import find_all_marker_coordinates, find_marker_coordinates


PORT = int(os.getenv("SIGNER_PORT", "4000"))
RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://rabbitmq:5672")


def redact_amqp_url(url: str) -> str:
    """Oculta la contrasena de una URL amqp:// para que no acabe en los logs.

    La URL lleva credenciales desde que el broker dejo de aceptar `guest`, y el log de conexion
    la escribia entera: la contrasena del broker quedaba en texto plano en `docker logs`, que es
    justo lo que se acaba de cerrar en el transporte.
    """
    # `.*` GOLOSO a proposito: corta hasta el ULTIMO `@`. Con `[^@]*` una contrasena que
    # contuviera `@` se redactaba solo hasta el primero y el resto se colaba al log.
    return re.sub(r"://([^:/@]+):.*@", r"://\1:***@", url or "")
SIGN_REQUEST_QUEUE = os.getenv("SIGN_REQUEST_QUEUE", "deasy.sign.request")
VALIDATE_REQUEST_QUEUE = os.getenv("SIGN_VALIDATE_REQUEST_QUEUE", "deasy.sign.validate.request")
# Hasta el 2026-11-25 estas variables se llamaban MINIO_*. Una que se quede sin renombrar no la
# lee nadie y el firmador caeria a los valores por defecto SIN AVISAR: se corta el arranque.
_RETIRADAS = sorted(nombre for nombre in os.environ if nombre.startswith("MINIO_"))
if _RETIRADAS:
    raise SystemExit(
        "El entorno trae variables con el prefijo retirado MINIO_ (ahora ALMACEN_): "
        + ", ".join(_RETIRADAS)
    )
ALMACEN_ENDPOINT = os.getenv("ALMACEN_ENDPOINT", "http://almacen:9000")
ALMACEN_ACCESS_KEY = os.getenv("ALMACEN_ACCESS_KEY", "deasy_almacen")
ALMACEN_SECRET_KEY = os.getenv("ALMACEN_SECRET_KEY", "deasy_almacen_secret")
ALMACEN_SPOOL_BUCKET = os.getenv("ALMACEN_SPOOL_BUCKET", "deasy-spool")
# Directorio de trabajo del firmante: aqui aterrizan el PDF de entrada, el limpio, el firmado y el
# PKCS#12 desempaquetado. NO puede vivir bajo `/tmp`: es un directorio de escritura publica y la raiz
# del workspace se creaba con el umask por defecto, asi que en un host compartido era una carrera de
# symlinks. Se usa una ruta propia del servicio, creada en la imagen con dueno `appuser` y modo 0700
# (ver `docker/signer/Dockerfile`) y fijada explicitamente en `docker/compose.base.yml`.
SIGNER_WORKSPACE_DIR = os.getenv("SIGNER_WORKSPACE_DIR", "/var/lib/deasy-signer/workspace")
PYHANKO_TSA_URL = os.getenv("PYHANKO_TSA_URL", "").strip()
PYHANKO_DEFAULT_TSA_URL = os.getenv("PYHANKO_DEFAULT_TSA_URL", "https://freetsa.org/tsr").strip()
SIGNER_EMBED_VALIDATION_INFO = os.getenv("SIGNER_EMBED_VALIDATION_INFO", "1").strip() == "1"
SIGNER_USE_PADES_LTA = os.getenv("SIGNER_USE_PADES_LTA", "0").strip() == "1"
SIGNER_USE_GHOSTSCRIPT = os.getenv("SIGNER_USE_GHOSTSCRIPT", "1").strip() == "1"
SIGNER_REASON = os.getenv("SIGNER_REASON", "Firma electrónica DEASY")
SIGNER_LOCATION = os.getenv("SIGNER_LOCATION", "Ecuador")
SIGMAKER_DIR = Path(os.getenv("SIGMAKER_DIR", "/opt/sigmaker"))
SIGNER_TRUST_DIR = Path(os.getenv("SIGNER_TRUST_DIR", "/app/trust"))


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("signer")
CedulaPattern = re.compile(r"\b\d{10,13}\b")
OID_COMMON_NAME = "2.5.4.3"
OID_SUBJECT_ALT_NAME = "2.5.29.17"
SECURITY_DATA_EXTENSION_OIDS = {
    "1.3.6.1.4.1.37746.3.1": "cedula",
    "1.3.6.1.4.1.37746.3.2": "first_names",
    "1.3.6.1.4.1.37746.3.3": "last_name",
    "1.3.6.1.4.1.37746.3.4": "second_last_name",
    "1.3.6.1.4.1.37746.3.7": "address",
    "1.3.6.1.4.1.37746.3.8": "phone",
    "1.3.6.1.4.1.37746.3.9": "city",
    "1.3.6.1.4.1.37746.3.10": "country_name",
    "1.3.6.1.4.1.37746.3.12": "nationality",
    "1.3.6.1.4.1.37746.3.20": "document_number",
    "1.3.6.1.4.1.37746.3.21": "document_type",
    "1.3.6.1.4.1.37746.3.22": "civil_status",
    "1.3.6.1.4.1.37746.3.23": "gender",
}
ICERT_EXTENSION_OIDS = {
    "1.3.6.1.4.1.43745.1.3.1": "cedula",
    "1.3.6.1.4.1.43745.1.3.2": "first_names",
    "1.3.6.1.4.1.43745.1.3.3": "last_name",
    "1.3.6.1.4.1.43745.1.3.4": "second_last_name",
    "1.3.6.1.4.1.43745.1.3.7": "address",
    "1.3.6.1.4.1.43745.1.3.8": "phone",
    "1.3.6.1.4.1.43745.1.3.9": "city",
    "1.3.6.1.4.1.43745.1.3.11": "document_number",
    "1.3.6.1.4.1.43745.1.3.12": "nationality",
    "1.3.6.1.4.1.43745.1.3.32": "person_type",
    "1.3.6.1.4.1.43745.1.3.33": "container_type",
    "1.3.6.1.4.1.43745.1.3.34": "document_number",
    "1.3.6.1.4.1.43745.1.3.35": "profession",
}
FIRMASEGURA_EXTENSION_OIDS = {
    "1.3.6.1.4.1.61305.3.1": "cedula",
    "1.3.6.1.4.1.61305.3.2": "first_names",
    "1.3.6.1.4.1.61305.3.3": "last_name",
    "1.3.6.1.4.1.61305.3.4": "second_last_name",
    "1.3.6.1.4.1.61305.3.7": "address",
    "1.3.6.1.4.1.61305.3.8": "phone",
    "1.3.6.1.4.1.61305.3.9": "city",
    "1.3.6.1.4.1.61305.3.11": "document_number",
    "1.3.6.1.4.1.61305.3.12": "nationality",
}
PERSON_ATTRIBUTE_OID_MAPS = (
    SECURITY_DATA_EXTENSION_OIDS,
    ICERT_EXTENSION_OIDS,
    FIRMASEGURA_EXTENSION_OIDS,
)


def create_almacen_client() -> Minio:
    endpoint = ALMACEN_ENDPOINT.replace("http://", "").replace("https://", "")
    return Minio(
        endpoint,
        access_key=ALMACEN_ACCESS_KEY,
        secret_key=ALMACEN_SECRET_KEY,
        secure=ALMACEN_ENDPOINT.startswith("https://"),
    )


ALMACEN_CLIENT = create_almacen_client()


@dataclass
class JobPaths:
    source_pdf: Path
    cleaned_pdf: Path
    signed_pdf: Path
    cert_file: Path


def validate_payload(data: dict[str, Any]) -> str | None:
    required = ["signType", "almacenPdfPath", "stampText", "finalPath", "almacenCertPath", "certPassword"]
    for field_name in required:
        value = data.get(field_name)
        if value is None or value == "":
            return f"Missing required field: {field_name}"

    sign_type = data.get("signType")
    if sign_type not in {"coordinates", "token"}:
        return "Invalid signType: must be 'coordinates' or 'token'"

    if sign_type == "coordinates":
        coordinates = data.get("coordinates") or {}
        if not all(isinstance(coordinates.get(key), (int, float)) for key in ("page", "x", "y")):
            return "signType 'coordinates' requires coordinates: { page, x, y }"

    if sign_type == "token" and not isinstance(data.get("token"), str):
        return "signType 'token' requires a token string"

    return None


def validate_validation_payload(data: dict[str, Any]) -> str | None:
    almacen_pdf_path = str(data.get("almacenPdfPath") or "").strip()
    if not almacen_pdf_path:
        return "Missing required field: almacenPdfPath"
    if not almacen_pdf_path.lower().endswith(".pdf"):
        return "almacenPdfPath must reference a PDF file"
    return None


def as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        return value.strip().lower() in {"1", "true", "yes", "on"}
    return False


def resolve_tsa_url(data: dict[str, Any]) -> str:
    explicit_tsa_url = str(data.get("tsaUrl") or "").strip()
    if explicit_tsa_url:
        return explicit_tsa_url

    if PYHANKO_TSA_URL:
        return PYHANKO_TSA_URL

    if as_bool(data.get("use_timestamp")) or as_bool(data.get("useDefaultTsa")):
        return PYHANKO_DEFAULT_TSA_URL

    return ""


def is_validation_warning_allowed(data: dict[str, Any]) -> bool:
    return as_bool(data.get("allow_untrusted_signer")) or as_bool(data.get("allowValidationWarning"))


def ensure_parent(path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)


def download_from_almacen(bucket: str | None, object_name: str, target_path: Path):
    resolved_bucket = bucket or ALMACEN_SPOOL_BUCKET
    ensure_parent(target_path)
    ALMACEN_CLIENT.fget_object(resolved_bucket, object_name, str(target_path))


def upload_to_almacen(bucket: str | None, object_name: str, source_path: Path):
    resolved_bucket = bucket or ALMACEN_SPOOL_BUCKET
    ALMACEN_CLIENT.fput_object(resolved_bucket, object_name, str(source_path), content_type="application/pdf")


def pdf_has_embedded_signatures(source_pdf: Path) -> bool:
    try:
        with source_pdf.open("rb") as input_stream:
            reader = PdfFileReader(input_stream, strict=False)
            return bool(reader.embedded_signatures)
    except Exception as exc:
        logger.warning("No se pudo inspeccionar el PDF para firmas embebidas, se asumirá sin firmas: %s", exc)
        return False


def clean_pdf_if_needed(source_pdf: Path, cleaned_pdf: Path):
    if pdf_has_embedded_signatures(source_pdf):
        logger.info("El PDF ya contiene firmas embebidas; se omite Ghostscript para preservar firmas previas.")
        shutil.copyfile(source_pdf, cleaned_pdf)
        return

    if not SIGNER_USE_GHOSTSCRIPT:
        shutil.copyfile(source_pdf, cleaned_pdf)
        return

    try:
        subprocess.run(
            [
                "gs",
                "-sDEVICE=pdfwrite",
                "-dCompatibilityLevel=1.4",
                "-dPDFSETTINGS=/prepress",
                "-dNOPAUSE",
                "-dBATCH",
                "-o",
                str(cleaned_pdf),
                str(source_pdf),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
    except Exception as exc:
        logger.warning("Ghostscript falló, se usará el PDF original: %s", exc)
        shutil.copyfile(source_pdf, cleaned_pdf)


def resolve_coordinates(data: dict[str, Any], pdf_path: Path) -> dict[str, int]:
    if data["signType"] == "coordinates":
        coordinates = data["coordinates"]
        return {
            "page": int(coordinates["page"]),
            "x": int(coordinates["x"]),
            "y": int(coordinates["y"]),
        }

    result = find_marker_coordinates(str(pdf_path), data["token"])
    if result is None:
        raise ValueError(f"Token marker '{data['token']}' not found in PDF")
    return result


def resolve_coordinate_list(data: dict[str, Any], pdf_path: Path) -> list[dict[str, int]]:
    if data["signType"] == "coordinates":
        return [resolve_coordinates(data, pdf_path)]

    results = find_all_marker_coordinates(str(pdf_path), data["token"])
    if not results:
        raise ValueError(f"Token marker '{data['token']}' not found in PDF")
    return results


class CertificadoRechazado(ValueError):
    """El certificado de quien firma, o su contraseña, no sirven para firmar.

    No es un fallo del servicio: es de lo que trae la persona, y ella puede corregirlo. Por eso
    lleva un `code` estable, que viaja en la respuesta y que el backend traduce a un 4xx en vez del
    500 que daba a cualquier error del firmador. Es `ValueError` para no cambiar a quien ya lo
    capturaba como tal.

    Los codigos, y el backend los conoce por nombre en `services/infrastructure/rabbit_signer.js`:
      CERTIFICADO_CLAVE_INCORRECTA  la contraseña no abre el PKCS#12 (o no es un PKCS#12)
      CERTIFICADO_INVALIDO          el PKCS#12 no trae clave privada y certificado
      CERTIFICADO_NO_VIGENTE        expirado, o todavia no valido
      CERTIFICADO_NO_VALIDADO       su cadena no llega a ninguna raiz de `trust/`
    """

    def __init__(self, mensaje: str, code: str):
        super().__init__(mensaje)
        self.code = code


def codigo_de_rechazo(error: Exception) -> str | None:
    """El `code` de un error que es del certificado, o None si es un fallo del servicio.

    pyhanko valida la cadena ANTES de firmar y lanza sus propios errores (`InvalidCertificateError`
    para un autofirmado, `PathBuildingError` si no encuentra raiz, `ExpiredError`, `RevokedError`...),
    todos bajo `ValidationError` o `PathError`. Se reconocen por tipo, no por su texto en ingles.
    """
    if isinstance(error, CertificadoRechazado):
        return error.code
    if isinstance(error, (ErrorDeValidacionDeCadena, PathError)):
        return "CERTIFICADO_NO_VALIDADO"
    return None


def load_certificate_info(cert_path: Path, cert_password: str) -> dict[str, Any]:
    try:
        key, cert, additional = pkcs12.load_key_and_certificates(
            cert_path.read_bytes(),
            cert_password.encode("utf-8"),
        )
    except ValueError as error:
        # `cryptography` da el mismo error para las dos cosas ("Invalid password or PKCS12 data"):
        # no hay forma de saber cual fue, asi que el mensaje nombra las dos.
        raise CertificadoRechazado(
            "La contraseña del certificado no es correcta, o el archivo no es un certificado PKCS#12 válido.",
            "CERTIFICADO_CLAVE_INCORRECTA",
        ) from error
    if key is None or cert is None:
        raise CertificadoRechazado(
            "El archivo PKCS#12 no contiene clave privada y certificado válidos.", "CERTIFICADO_INVALIDO"
        )

    now = datetime.now(timezone.utc)
    if cert.not_valid_before_utc > now:
        raise CertificadoRechazado("El certificado todavía no es válido.", "CERTIFICADO_NO_VIGENTE")
    if cert.not_valid_after_utc < now:
        raise CertificadoRechazado("El certificado está expirado.", "CERTIFICADO_NO_VIGENTE")

    return {
        "subject": cert.subject.rfc4514_string(),
        "issuer": cert.issuer.rfc4514_string(),
        "serial_number": format(cert.serial_number, "x"),
        "not_valid_before": cert.not_valid_before_utc.isoformat(),
        "not_valid_after": cert.not_valid_after_utc.isoformat(),
        "common_name": next(
            (
                attr.value
                for attr in cert.subject
                if attr.oid.dotted_string == OID_COMMON_NAME
            ),
            cert.subject.rfc4514_string(),
        ),
        "chain_length": len(additional or []),
    }


# ---------------------------------------------------------------------------
# LECTURA DE IDENTIDAD DEL CERTIFICADO
#
# Todo lo que sigue responde a la misma pregunta con la misma forma: «este dato
# puede venir de varios sitios, ninguno esta garantizado y algunos revientan al
# leerlos; prueba en orden y quedate con el primero que salga». Por eso no hay
# cascadas de `if` defensivos sino TABLAS de filas `(reconoce, produce)` que
# recorre `_primer_resultado`.
#
# Una fila declina de dos maneras: su guarda no reconoce el valor, o su
# productor devuelve `_SIGUIENTE`. El `try` vive DENTRO del productor que puede
# fallar, no en el motor: asi se ve de un vistazo cuales pueden fallar, y un
# paso que hoy no tolera excepciones sigue sin tolerarlas.
# ---------------------------------------------------------------------------

_SIGUIENTE = object()
"""Lo devuelve el productor que no ha sabido: la tabla continua con la fila siguiente."""


def _siempre(_valor: Any) -> bool:
    """Guarda de las filas que no discriminan por forma (el comodin del final)."""
    return True


def _primer_resultado(tabla: Any, valor: Any, por_defecto: Any = None) -> Any:
    """Recorre la tabla y devuelve lo que produzca la primera fila que sepa."""
    for reconoce, produce in tabla:
        if reconoce(valor):
            resultado = produce(valor)
            if resultado is not _SIGUIENTE:
                return resultado
    return por_defecto


def _texto_de_bytes(value: bytes) -> str:
    try:
        return value.decode("utf-8")
    except Exception:
        return value.hex()


def _desde_native(value: Any) -> Any:
    try:
        return safe_serialize(value.native)
    except Exception:
        return _SIGUIENTE


def _desde_dump(value: Any) -> Any:
    try:
        dumped = value.dump()
        return dumped.hex() if isinstance(dumped, bytes) else safe_serialize(dumped)
    except Exception:
        return _SIGUIENTE


# El ORDEN es el contrato: `bytes` antes que las secuencias, y `.native` antes que
# `.dump()` porque asn1crypto expone los dos y solo el primero da valores legibles.
_SERIALIZADORES = (
    (lambda v: v is None or isinstance(v, (str, int, float, bool)), lambda v: v),
    (lambda v: isinstance(v, bytes), _texto_de_bytes),
    (lambda v: isinstance(v, datetime), lambda v: v.isoformat()),
    (lambda v: isinstance(v, (list, tuple, set)), lambda v: [safe_serialize(item) for item in v]),
    (lambda v: isinstance(v, dict), lambda v: {str(k): safe_serialize(item) for k, item in v.items()}),
    (lambda v: hasattr(v, "native"), _desde_native),
    (lambda v: hasattr(v, "dump"), _desde_dump),
)


def safe_serialize(value: Any) -> Any:
    """Cualquier cosa convertida a algo que `json.dumps` acepte.

    Comodin final `str(value)`, evaluado solo si ninguna fila sabe: hay objetos
    de pyHanko cuyo `__str__` revienta y que si saben dar su `.native`.
    """
    resultado = _primer_resultado(_SERIALIZADORES, value, _SIGUIENTE)
    return str(value) if resultado is _SIGUIENTE else resultado


def extract_common_name(name: Any) -> str | None:
    if name is None:
        return None
    try:
        for attr in name:
            if getattr(getattr(attr, "oid", None), "dotted_string", "") == OID_COMMON_NAME:
                return str(attr.value)
    except Exception:
        pass

    try:
        chosen = getattr(name, "human_friendly", None) or getattr(name, "native", None) or str(name)
        return str(chosen) if chosen else None
    except Exception:
        return None


# Como etiqueta cada libreria los atributos de un DN, y el nombre canonico que usa
# este modulo. Es una tabla de datos, no logica; antes se reconstruia en CADA llamada.
_DN_ALIASES = {
        "common name": "commonName",
        "cn": "commonName",
        "common_name": "commonName",
        "serial number": "serialNumber",
        "serialnumber": "serialNumber",
        "serial_number": "serialNumber",
        "2.5.4.5": "serialNumber",
        "surname": "surname",
        "sn": "surname",
        "surname_": "surname",
        "given name": "givenName",
        "givenname": "givenName",
        "gn": "givenName",
        "given_name": "givenName",
        "locality": "locality",
        "l": "locality",
        "locality_name": "locality",
        "country": "country",
        "c": "country",
        "country_name": "country",
        "organization": "organization",
        "o": "organization",
        "organization_name": "organization",
        "organizational unit": "organizationalUnit",
        "organizationalunit": "organizationalUnit",
        "ou": "organizationalUnit",
        "organizational_unit_name": "organizationalUnit",
}
_DN_SEPARADORES = (":", "=")


def _par_del_fragmento(fragmento: str) -> tuple[str, str] | None:
    """`CN=Ana` o `common name: Ana` -> `("CN", "Ana")`. `None` si no hay separador."""
    for separador in _DN_SEPARADORES:
        if separador in fragmento:
            clave, valor = fragmento.split(separador, 1)
            return clave, valor
    return None


def _pares_del_dn(texto: Any) -> Any:
    """Los pares clave/valor de un DN, venga como diccionario o como texto plano.

    Separar QUE pares hay de COMO se acumulan es lo que quita el bulto de esta
    funcion: los dos caminos tenian el mismo bucle de acumulacion copiado.
    """
    if isinstance(texto, dict):
        return texto.items()
    if texto in (None, ""):
        return ()
    fragmentos = (parte.strip() for parte in str(texto).split(","))
    return [par for par in map(_par_del_fragmento, fragmentos) if par]


def parse_distinguished_name_text(value: Any) -> dict[str, str]:
    """DN -> atributos canonicos. Gana la PRIMERA aparicion de cada clave."""
    attributes: dict[str, str] = {}
    for clave, bruto in _pares_del_dn(safe_serialize(value)):
        canonica = _DN_ALIASES.get(str(clave).strip().lower())
        limpio = "" if bruto in (None, "") else str(bruto).strip()
        if canonica and limpio and canonica not in attributes:
            attributes[canonica] = limpio
    return attributes


# Puente entre el nombre canonico que devuelve `parse_distinguished_name_text` y su
# OID, para cuando el DN no se deja iterar. Eran ocho `if` identicos seguidos.
_DN_OIDS_DE_RESPALDO = {
    "commonName": OID_COMMON_NAME,
    "serialNumber": "2.5.4.5",
    "locality": "2.5.4.7",
    "organization": "2.5.4.10",
    "organizationalUnit": "2.5.4.11",
    "country": "2.5.4.6",
    "surname": "2.5.4.4",
    "givenName": "2.5.4.42",
}


def extract_name_attributes(name: Any) -> dict[str, Any]:
    """Los atributos del DN indexados por OID.

    Si el nombre no se deja iterar (o no aporta nada), se reconstruyen releyendo
    su representacion textual.
    """
    attributes: dict[str, Any] = {}
    if name is None:
        return attributes

    try:
        for attr in name:
            oid = getattr(getattr(attr, "oid", None), "dotted_string", None)
            value = safe_serialize(getattr(attr, "value", None))
            if oid and value not in (None, ""):
                attributes[oid] = value
    except Exception:
        pass

    if attributes:
        return attributes

    respaldo = parse_distinguished_name_text(name)
    return {
        oid: respaldo[clave]
        for clave, oid in _DN_OIDS_DE_RESPALDO.items()
        if respaldo.get(clave)
    }


def _texto_rfc4514(name: Any) -> Any:
    try:
        return name.rfc4514_string()
    except Exception:
        return _SIGUIENTE


def _texto_serializado(name: Any) -> Any:
    serializado = safe_serialize(name)
    return str(serializado) if serializado is not None else _SIGUIENTE


_NOMBRES_A_TEXTO = (
    (lambda n: callable(getattr(n, "rfc4514_string", None)), _texto_rfc4514),
    (lambda n: bool(getattr(n, "human_friendly", None)), lambda n: str(n.human_friendly)),
    (lambda n: getattr(n, "native", None) is not None, lambda n: str(n.native)),
    (_siempre, _texto_serializado),
)


def stringify_name(name: Any) -> str | None:
    """El DN como texto. Se prefiere RFC 4514; si no, lo que sepa dar el objeto."""
    if name is None:
        return None
    return _primer_resultado(_NOMBRES_A_TEXTO, name)


def extract_cedula_from_values(*values: Any) -> str | None:
    for value in values:
        if value is None:
            continue
        serialized = safe_serialize(value)
        if isinstance(serialized, dict):
            serialized = " ".join(str(item) for item in serialized.values())
        elif isinstance(serialized, list):
            serialized = " ".join(str(item) for item in serialized)
        text = str(serialized)
        match = CedulaPattern.search(text)
        if match:
            return match.group(0)
    return None


def decode_extension_bytes(raw_value: bytes) -> Any:
    # R-3. El candidato DESENVUELTO va primero. Antes iba detras del valor crudo, y como el
    # crudo tambien carga como ASN.1, el bucle retornaba en la primera vuelta y la rama de
    # desenvolver no se alcanzaba nunca: la cedula salia con el envoltorio OCTET STRING y solo
    # la limpiaba una regex rio abajo.
    candidates: list[bytes] = []
    if raw_value and raw_value[0] == 0x04 and len(raw_value) > 2 and raw_value[1] < len(raw_value):
        candidates.append(raw_value[2:])
    candidates.append(raw_value)

    for candidate in candidates:
        try:
            return safe_serialize(asn1_core.Any.load(candidate).native)
        except Exception:
            continue

    try:
        return raw_value.decode("utf-8")
    except Exception:
        return raw_value.hex()


def _recargar_asn1(certificate: Any, volcado: str) -> Any:
    """Vuelca el certificado con `volcado()` y lo relee como ASN.1."""
    try:
        return asn1_x509.Certificate.load(getattr(certificate, volcado)())
    except Exception:
        return _SIGUIENTE


_CERTIFICADOS_ASN1 = (
    (lambda c: isinstance(c, asn1_x509.Certificate), lambda c: c),
    (lambda c: hasattr(c, "dump"), lambda c: _recargar_asn1(c, "dump")),
    (lambda c: hasattr(c, "public_bytes"), lambda c: _recargar_asn1(c, "public_bytes")),
)


def to_asn1_certificate(certificate: Any) -> asn1_x509.Certificate | None:
    """El certificado como objeto de asn1crypto, venga de donde venga."""
    if certificate is None:
        return None
    return _primer_resultado(_CERTIFICADOS_ASN1, certificate)


def _othernames_del_san(extension_value: Any) -> dict[str, Any]:
    """Los `OtherName` del subjectAltName, indexados por su OID.

    Se queda APARTE del camino generico a proposito: las ACs ecuatorianas meten
    los datos de la persona aqui dentro, no en extensiones propias, asi que esta
    unica extension aporta varios atributos de golpe. Si algo no se deja leer se
    descarta el lote entero y la extension se trata como cualquier otra.
    """
    try:
        return {
            other_name.type_id.dotted_string: decode_extension_bytes(other_name.value)
            for other_name in extension_value.get_values_for_type(crypto_x509.OtherName)
        }
    except Exception:
        return {}


def _valor_de_extension(extension_value: Any) -> Any:
    raw_value = getattr(extension_value, "value", None)
    if isinstance(raw_value, bytes):
        return decode_extension_bytes(raw_value)
    return safe_serialize(extension_value)


def _leer_con_cryptography(certificate: Any, extensions: dict[str, Any]) -> None:
    """Primera fuente: la API de `cryptography`.

    Escribe sobre el acumulador compartido; si el recorrido revienta a mitad se
    conserva lo ya leido, que es como venia funcionando.
    """
    crypto_extensions = getattr(certificate, "extensions", None)
    if crypto_extensions is None:
        return
    try:
        for extension in crypto_extensions:
            oid = getattr(getattr(extension, "oid", None), "dotted_string", None)
            if not oid:
                continue
            extension_value = getattr(extension, "value", None)
            othernames = (
                _othernames_del_san(extension_value) if oid == OID_SUBJECT_ALT_NAME else {}
            )
            if othernames:
                extensions.update(othernames)
                continue
            extensions[oid] = _valor_de_extension(extension_value)
    except Exception:
        pass


def _leer_con_asn1(certificate: Any, extensions: dict[str, Any]) -> None:
    """Segunda fuente: el TBS crudo por asn1crypto, para los OID que `cryptography`
    no supo mapear. No pisa nada de lo que aportara la primera."""
    asn1_certificate = to_asn1_certificate(certificate)
    if asn1_certificate is None:
        return
    try:
        for extension in asn1_certificate["tbs_certificate"]["extensions"]:
            oid = safe_serialize(extension["extn_id"].dotted)
            if not oid or oid in extensions:
                continue
            extn_value = extension["extn_value"]
            raw_value = extn_value.contents if hasattr(extn_value, "contents") else extn_value.dump()
            extensions[oid] = decode_extension_bytes(raw_value)
    except Exception:
        pass


# Las dos APIs que saben leer extensiones, en orden de preferencia. Estaban
# entrelazadas en una sola funcion de 51 lineas y anidamiento 6.
_FUENTES_DE_EXTENSIONES = (_leer_con_cryptography, _leer_con_asn1)


def extract_certificate_extensions(certificate: Any) -> dict[str, Any]:
    """Todas las extensiones del certificado indexadas por OID."""
    extensions: dict[str, Any] = {}
    if certificate is None:
        return extensions
    for leer in _FUENTES_DE_EXTENSIONES:
        leer(certificate, extensions)
    return extensions


def normalize_security_data_attributes(extensions: dict[str, Any]) -> dict[str, Any]:
    normalized = {}
    for oid_map in PERSON_ATTRIBUTE_OID_MAPS:
        for oid, key in oid_map.items():
            value = extensions.get(oid)
            if value not in (None, "") and key not in normalized:
                normalized[key] = value
    return normalized


def parse_pdf_datetime(raw_value: Any) -> str | None:
    if raw_value in (None, ""):
        return None
    raw_text = safe_serialize(raw_value)
    if raw_text is None:
        return None
    text = str(raw_text).strip()
    if not text:
        return None

    if text.startswith("D:"):
        text = text[2:]

    date_part = re.match(r"^(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?", text)
    if not date_part:
        return str(raw_text)

    year, month, day, hour, minute, second = date_part.groups()
    try:
        dt = datetime(
            int(year),
            int(month or "1"),
            int(day or "1"),
            int(hour or "0"),
            int(minute or "0"),
            int(second or "0"),
        )
    except ValueError:
        return str(raw_text)

    remainder = text[date_part.end():]
    tz_match = re.match(r"^([Zz]|[+\-]\d{2}'?\d{2}'?)", remainder)
    if tz_match:
        tz_token = tz_match.group(1).replace("'", "")
        if tz_token.upper() == "Z":
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            sign = 1 if tz_token[0] == "+" else -1
            hours = int(tz_token[1:3] or "0")
            minutes = int(tz_token[3:5] or "0")
            dt = dt.replace(tzinfo=timezone(sign * timedelta(hours=hours, minutes=minutes)))

    return dt.isoformat()


def serialize_pdf_entry(value: Any) -> Any:
    if value is None:
        return None
    if hasattr(value, "native"):
        try:
            return safe_serialize(value.native)
        except Exception:
            pass
    return safe_serialize(value)


def get_pdf_dictionary_value(pdf_dict: Any, key: str) -> Any:
    if pdf_dict is None:
        return None
    for candidate in (key, f"/{key}"):
        try:
            if hasattr(pdf_dict, "get"):
                value = pdf_dict.get(candidate)
                if value is not None:
                    return value
        except Exception:
            continue
    return None


def get_signature_dictionary(embedded_signature: Any) -> Any:
    for attr in ("sig_object", "sig_dict", "sig_field"):
        value = getattr(embedded_signature, attr, None)
        if value is not None:
            return value
    return None


def get_status_attr(status: Any, *names: str) -> Any:
    for name in names:
        if hasattr(status, name):
            try:
                return getattr(status, name)
            except Exception:
                continue
    return None


def get_signing_certificate(status: Any, embedded_signature: Any) -> Any:
    for candidate in (
        get_status_attr(status, "signing_cert", "signer_cert", "signer_certificate"),
        getattr(embedded_signature, "signer_cert", None),
        getattr(embedded_signature, "signing_cert", None),
    ):
        if candidate is not None:
            return candidate
    return None


def normalize_certificate_info(certificate: Any) -> dict[str, Any]:
    if certificate is None:
        return {
            "subject": None,
            "issuer": None,
            "serial_number": None,
            "common_name": None,
            "not_valid_before": None,
            "not_valid_after": None,
            "subject_attributes": {},
            "issuer_attributes": {},
        }

    subject = getattr(certificate, "subject", None)
    issuer = getattr(certificate, "issuer", None)
    subject_attributes = extract_name_attributes(subject)
    issuer_attributes = extract_name_attributes(issuer)
    serial_number = getattr(certificate, "serial_number", None)
    if isinstance(serial_number, int):
        serial_number = format(serial_number, "x")

    not_valid_before = (
        getattr(certificate, "not_valid_before_utc", None)
        or getattr(certificate, "not_valid_before", None)
    )
    not_valid_after = (
        getattr(certificate, "not_valid_after_utc", None)
        or getattr(certificate, "not_valid_after", None)
    )

    return {
        "subject": stringify_name(subject),
        "issuer": stringify_name(issuer),
        "serial_number": safe_serialize(serial_number),
        "common_name": extract_common_name(subject),
        "not_valid_before": safe_serialize(not_valid_before),
        "not_valid_after": safe_serialize(not_valid_after),
        "subject_attributes": subject_attributes,
        "issuer_attributes": issuer_attributes,
    }


def build_revocation_status(status: Any) -> tuple[str | None, bool | None]:
    revoked_value = get_status_attr(status, "revoked")
    if revoked_value is True:
        return "Revocado", True
    if revoked_value is False:
        return "No revocado", False
    revocation_ok = get_status_attr(status, "revocation_ok")
    if revocation_ok is True:
        return "No revocado", False
    if revocation_ok is False:
        return "Posible revocacion", None
    return None, None


def summarize_validation_error(error: Exception) -> str:
    return str(error).strip() or error.__class__.__name__


def build_validation_context() -> ValidationContext | None:
    trust_roots, extra_trust_roots = load_trust_material()
    if (
        not trust_roots
        and not extra_trust_roots
        and not SIGNER_EMBED_VALIDATION_INFO
        and not PYHANKO_TSA_URL
        and not PYHANKO_DEFAULT_TSA_URL
    ):
        return None
    return ValidationContext(
        allow_fetching=True,
        trust_roots=trust_roots or None,
        other_certs=(trust_roots + extra_trust_roots) or None,
        revocation_mode="soft-fail",
    )


def load_certificate_file(cert_path: Path):
    try:
        return load_cert_from_pemder(str(cert_path))
    except Exception:
        return asn1_x509.Certificate.load(cert_path.read_bytes())


def load_certificates_from_dir(directory: Path):
    if not directory.exists() or not directory.is_dir():
        return []

    certificates = []
    for cert_path in sorted(directory.iterdir()):
        if not cert_path.is_file():
            continue
        if cert_path.suffix.lower() not in {".pem", ".crt", ".cer", ".der"}:
            continue
        try:
            certificates.append(load_certificate_file(cert_path))
        except Exception as error:
            logger.warning("No se pudo cargar certificado de confianza %s: %s", cert_path, error)
    return certificates


def load_trust_material():
    root_dir = SIGNER_TRUST_DIR / "roots"
    extra_dir = SIGNER_TRUST_DIR / "extra"

    trust_roots = load_certificates_from_dir(root_dir)
    extra_trust_roots = load_certificates_from_dir(extra_dir)

    # Compatibilidad: si no existen subdirectorios, trata cualquier PEM/CRT/CER/DER
    # directo en trust/ como trust root.
    if not trust_roots and not extra_trust_roots and SIGNER_TRUST_DIR.exists():
        trust_roots = load_certificates_from_dir(SIGNER_TRUST_DIR)

    if trust_roots or extra_trust_roots:
        logger.info(
            "Material de confianza cargado: %s roots, %s extra",
            len(trust_roots),
            len(extra_trust_roots),
        )

    return trust_roots, extra_trust_roots


def generate_stamp_image(data: dict[str, Any], output_path: Path):
    command = [
        "node",
        str(SIGMAKER_DIR / "cli.mjs"),
        str(output_path),
        data["stampText"].strip(),
        data.get("finalPath") or data["almacenPdfPath"],
        str(SIGMAKER_DIR / "puce_logo.png"),
    ]
    subprocess.run(command, check=True, capture_output=True, text=True)


def build_stamp_style(stamp_image_path: Path) -> TextStampStyle:
    return TextStampStyle(
        background=PdfImage(str(stamp_image_path)),
        background_opacity=1,
        border_width=0,
        background_layout=SimpleBoxLayoutRule(
            x_align=AxisAlignment.ALIGN_MID,
            y_align=AxisAlignment.ALIGN_MID,
            margins=Margins(0, 0, 0, 0),
            inner_content_scaling=InnerScaling.STRETCH_FILL,
        ),
        stamp_text="",
    )


def sign_pdf_document(data: dict[str, Any], paths: JobPaths, certificate_info: dict[str, Any]) -> dict[str, Any]:
    coordinates_list = resolve_coordinate_list(data, paths.cleaned_pdf)
    width = int(data.get("boxWidth", 124))
    height = int(data.get("boxHeight", 48))
    signer = signers.SimpleSigner.load_pkcs12(
        str(paths.cert_file),
        passphrase=data["certPassword"].encode("utf-8"),
    )
    stamp_image_path = paths.signed_pdf.parent / "stamp.png"
    generate_stamp_image(data, stamp_image_path)

    tsa_url = resolve_tsa_url(data)
    allow_validation_warning = is_validation_warning_allowed(data)
    validation_context = None if allow_validation_warning else build_validation_context()
    timestamper = HTTPTimeStamper(tsa_url) if tsa_url else None
    working_input = paths.cleaned_pdf
    signed_coordinates = []
    signed_field_names = []

    for index, coordinates in enumerate(coordinates_list):
        field_name = f"sig_{uuid4().hex}"
        left = int(coordinates["x"])
        top = int(coordinates["y"])
        if data["signType"] == "token":
            top += int(height * 0.5)
        box = (left, top - height, left + width, top)
        meta = PdfSignatureMetadata(
            field_name=field_name,
            md_algorithm="sha256",
            reason=data.get("reason") or SIGNER_REASON,
            location=data.get("location") or SIGNER_LOCATION,
            name=certificate_info["common_name"],
            subfilter=SigSeedSubFilter.PADES,
            validation_context=validation_context,
            embed_validation_info=bool(validation_context and SIGNER_EMBED_VALIDATION_INFO and not allow_validation_warning),
            use_pades_lta=bool(validation_context and timestamper and SIGNER_USE_PADES_LTA and not allow_validation_warning),
        )
        field_spec = fields.SigFieldSpec(
            field_name,
            on_page=max(int(coordinates["page"]) - 1, 0),
            box=box,
        )

        pdf_signer = PdfSigner(
            meta,
            signer=signer,
            timestamper=timestamper,
            stamp_style=build_stamp_style(stamp_image_path),
            new_field_spec=field_spec,
        )

        target_output = paths.signed_pdf if index == len(coordinates_list) - 1 else paths.signed_pdf.parent / f"signed_{index}.pdf"
        with working_input.open("rb") as input_stream:
            # Algunos PDFs de proceso llegan con tablas xref híbridas.
            # pyHanko las rechaza en modo estricto, pero sí puede operarlas
            # cuando el reader previo se abre con strict=False.
            previous_reader = PdfFileReader(input_stream, strict=False)
            writer = IncrementalPdfFileWriter(input_stream, prev=previous_reader)
            with target_output.open("wb") as output_stream:
                pdf_signer.sign_pdf(
                    writer,
                    output=output_stream,
                    appearance_text_params={},
                )

        if working_input != paths.cleaned_pdf and working_input.exists():
            working_input.unlink(missing_ok=True)

        working_input = target_output
        signed_field_names.append(field_name)
        signed_coordinates.append(
            {
                "page": int(coordinates["page"]),
                "x": left,
                "y": top,
                "width": width,
                "height": height,
            }
        )

    return {
        "fieldName": signed_field_names[-1] if signed_field_names else None,
        "fieldNames": signed_field_names,
        "tsaUrl": tsa_url or None,
        "coordinates": signed_coordinates[-1] if signed_coordinates else None,
        "coordinateMatches": signed_coordinates,
        "matchCount": len(signed_coordinates),
    }


def validate_signed_pdf(signed_pdf: Path) -> dict[str, Any]:
    with signed_pdf.open("rb") as input_stream:
        reader = PdfFileReader(input_stream, strict=False)
        if not reader.embedded_signatures:
            return {"performed": False, "message": "El PDF firmado no contiene firmas embebidas."}
        embedded_signature = reader.embedded_signatures[-1]
        validation_context = build_validation_context()
        status = validate_pdf_signature(
            embedded_signature,
            signer_validation_context=validation_context,
        )
        return {
            "performed": True,
            "fieldName": embedded_signature.field_name,
            "bottomLine": bool(status.bottom_line),
            "details": status.pretty_print_details(),
        }


def validate_signed_pdf_with_policy(signed_pdf: Path, data: dict[str, Any]) -> dict[str, Any]:
    try:
        validation_info = validate_signed_pdf(signed_pdf)
    except Exception as error:
        if is_validation_warning_allowed(data):
            return {
                "performed": True,
                "bottomLine": False,
                "warning": str(error),
                "warningAccepted": True,
                "details": str(error),
            }
        raise

    # R-2. Un PDF sin firmas embebidas NO es una validacion con exito: es una firma que no
    # ocurrio. `validate_signed_pdf` devuelve ese caso SIN la clave `bottomLine`, y el defecto
    # `True` del `.get` de abajo lo daba por bueno, asi que el trabajo terminaba en verde. Este
    # caso se atiende primero y con mensaje propio: el generico ("no se pudo validar el
    # certificado") despista sobre lo que de verdad paso.
    if not validation_info.get("performed"):
        motivo = validation_info.get("message") or "El PDF firmado no contiene firmas embebidas."
        if is_validation_warning_allowed(data):
            return {
                **validation_info,
                "bottomLine": False,
                "warning": motivo,
                "warningAccepted": True,
                "details": motivo,
            }
        raise ValueError(motivo)

    # Defecto `False` a proposito: si algun dia falta la clave, se trata como NO validado.
    if validation_info.get("bottomLine", False):
        return validation_info

    if is_validation_warning_allowed(data):
        return {
            **validation_info,
            "warning": validation_info.get("details") or "La firma se generó, pero la cadena del certificado no pudo validarse.",
            "warningAccepted": True,
        }

    raise CertificadoRechazado(
        validation_info.get("details") or "No se pudo validar la cadena del certificado del firmante.",
        "CERTIFICADO_NO_VALIDADO",
    )


def normalize_signature_entry(index: int, embedded_signature: Any, validation_context: ValidationContext | None) -> dict[str, Any]:
    sig_dict = get_signature_dictionary(embedded_signature)
    field_name = getattr(embedded_signature, "field_name", None)
    signature_type = serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "Type"))
    sub_filter = serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "SubFilter"))
    is_document_timestamp = signature_type == "/DocTimeStamp" or sub_filter == "/ETSI.RFC3161"
    status = None
    validation_error = None

    if not is_document_timestamp:
        try:
            status = validate_pdf_signature(
                embedded_signature,
                signer_validation_context=validation_context,
            )
        except Exception as error:
            validation_error = error

    certificate = get_signing_certificate(status, embedded_signature)
    certificate_info = normalize_certificate_info(certificate)
    certificate_extensions = extract_certificate_extensions(certificate)
    security_data_attributes = normalize_security_data_attributes(certificate_extensions)
    subject_attributes = certificate_info.get("subject_attributes", {})
    issuer_attributes = certificate_info.get("issuer_attributes", {})
    issuer_name = getattr(certificate, "issuer", None) if certificate is not None else None
    generic_subject_name = (
        subject_attributes.get("2.5.4.3")
        or subject_attributes.get("commonName")
        or certificate_info.get("common_name")
    )
    resolved_full_name = " ".join(
        part
        for part in [
            security_data_attributes.get("first_names"),
            security_data_attributes.get("last_name"),
            security_data_attributes.get("second_last_name"),
        ]
        if part
    ).strip()
    signer_name = (
        resolved_full_name
        or generic_subject_name
        or serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "Name"))
    )
    signer_cedula = extract_cedula_from_values(
        security_data_attributes.get("cedula"),
        security_data_attributes.get("document_number"),
        subject_attributes.get("2.5.4.5"),
        subject_attributes.get("serialNumber"),
        subject_attributes.get("2.5.4.3"),
        signer_name,
        certificate_info.get("subject"),
    )
    reason = serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "Reason"))
    location = serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "Location"))
    signing_time = (
        parse_pdf_datetime(get_pdf_dictionary_value(sig_dict, "M"))
        or safe_serialize(get_status_attr(status, "signing_time", "claimed_signing_time"))
    )

    timestamp_validity = get_status_attr(status, "timestamp_validity")
    timestamp_time = (
        safe_serialize(get_status_attr(timestamp_validity, "timestamp", "gen_time"))
        or safe_serialize(get_status_attr(status, "timestamp", "timestamp_time"))
    )
    revocation_status, revoked = build_revocation_status(status)
    valid = bool(get_status_attr(status, "bottom_line")) if status is not None else False
    intact = get_status_attr(status, "intact")
    trusted = get_status_attr(status, "trusted")
    pretty_details = None
    if status is not None:
        try:
            pretty_details = status.pretty_print_details()
        except Exception:
            pretty_details = None

    extras = {
        "validationDetails": pretty_details,
        "validationError": summarize_validation_error(validation_error) if validation_error else None,
        "subFilter": sub_filter,
        "byteRange": serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "ByteRange")),
        "name": serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "Name")),
        "contactInfo": serialize_pdf_entry(get_pdf_dictionary_value(sig_dict, "ContactInfo")),
        "subject": certificate_info.get("subject"),
        "issuer": certificate_info.get("issuer"),
        "serialNumber": certificate_info.get("serial_number"),
        "subjectAttributes": subject_attributes,
        "issuerAttributes": issuer_attributes,
        "certificateExtensions": certificate_extensions,
        "securityDataAttributes": security_data_attributes,
        "timestamp": {
            "available": timestamp_validity is not None or timestamp_time is not None,
            "valid": get_status_attr(timestamp_validity, "bottom_line", "valid"),
            "trusted": get_status_attr(timestamp_validity, "trusted"),
            "intact": get_status_attr(timestamp_validity, "intact"),
            "details": safe_serialize(timestamp_validity),
        },
        "rawPdfDictionary": {},
    }

    if sig_dict is not None and hasattr(sig_dict, "keys"):
        for key in sig_dict.keys():
            key_label = str(key)
            value = get_pdf_dictionary_value(sig_dict, key_label.lstrip("/"))
            if key_label == "/Contents":
                serialized_value = serialize_pdf_entry(value)
                extras["rawPdfDictionary"][key_label] = {
                    "type": "cms_signature_container",
                    "length": len(serialized_value) if isinstance(serialized_value, str) else None,
                }
                continue
            extras["rawPdfDictionary"][key_label] = serialize_pdf_entry(value)

    return {
        "index": index,
        "fieldName": field_name,
        "entryType": "timestamp" if is_document_timestamp else "signature",
        "valid": valid,
        "intact": bool(intact) if intact is not None else None,
        "trusted": bool(trusted) if trusted is not None else None,
        "revoked": revoked,
        "firstNames": security_data_attributes.get("first_names"),
        "lastName": security_data_attributes.get("last_name"),
        "secondLastName": security_data_attributes.get("second_last_name"),
        "signerName": signer_name,
        "signerCedula": signer_cedula,
        "reason": reason,
        "location": location,
        "signingTime": signing_time,
        "timestampTime": timestamp_time,
        "certificateAuthority": extract_common_name(issuer_name) or certificate_info.get("issuer"),
        "certificateIssuedAt": certificate_info.get("not_valid_before"),
        "certificateExpiresAt": certificate_info.get("not_valid_after"),
        "revocationStatus": revocation_status,
        "extras": extras,
    }


def build_validation_summary(all_entries: list[dict[str, Any]], requested_cedula: str | None) -> dict[str, Any]:
    signer_entries = [signature for signature in all_entries if signature.get("entryType") != "timestamp"]
    timestamp_entries = [signature for signature in all_entries if signature.get("entryType") == "timestamp"]
    valid_signature_count = sum(1 for signature in signer_entries if signature.get("valid") is True)
    matching_signatures = [signature for signature in signer_entries if signature.get("matchesCedula") is True]
    warnings = []
    if not all_entries:
        warnings.append("El documento no contiene firmas embebidas.")
    if requested_cedula and not matching_signatures:
        warnings.append("No se encontraron firmas que coincidan con la cédula consultada.")

    return {
        "hasSignatures": bool(signer_entries),
        "signatureCount": len(signer_entries),
        "totalEntries": len(all_entries),
        "timestampCount": len(timestamp_entries),
        "validSignatureCount": valid_signature_count,
        "matchingCedulaCount": len(matching_signatures),
        "warnings": warnings,
    }


def attach_timestamp_entries(signatures: list[dict[str, Any]], timestamps: list[dict[str, Any]]) -> None:
    signature_index = 0
    for timestamp in timestamps:
        while signature_index < len(signatures) and signatures[signature_index].get("timestampFieldName"):
            signature_index += 1
        if signature_index >= len(signatures):
            break
        signatures[signature_index]["timestampFieldName"] = timestamp.get("fieldName")
        signatures[signature_index]["timestampStatus"] = "Sí"
        signatures[signature_index]["timestampEntry"] = {
            "fieldName": timestamp.get("fieldName"),
            "entryType": timestamp.get("entryType"),
        }
        signature_index += 1

    for signature in signatures:
        if not signature.get("timestampStatus"):
            signature["timestampStatus"] = "No"


def process_validation_job(data: dict[str, Any]) -> dict[str, Any]:
    validation_error = validate_validation_payload(data)
    if validation_error:
        return {"status": "error", "message": validation_error}

    job_id = str(uuid4())
    requested_cedula = str(data.get("cedula") or "").strip() or None
    workspace_root = Path(SIGNER_WORKSPACE_DIR)
    # 0700: la raiz del workspace es solo del proceso firmante (los subdirectorios por job ya los crea
    # `TemporaryDirectory` en 0700). Si el directorio ya existe -lo crea la imagen- el modo se ignora.
    workspace_root.mkdir(parents=True, mode=0o700, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix=f"{job_id}-", dir=workspace_root) as temp_dir_name:
        temp_dir = Path(temp_dir_name)
        source_pdf = temp_dir / "input.pdf"

        try:
            logger.info("[%s] Descargando PDF para validacion %s", job_id, data["almacenPdfPath"])
            download_from_almacen(data.get("almacenBucket"), data["almacenPdfPath"], source_pdf)

            with source_pdf.open("rb") as input_stream:
                reader = PdfFileReader(input_stream, strict=False)
                validation_context = build_validation_context()
                all_entries = [
                    normalize_signature_entry(index + 1, embedded_signature, validation_context)
                    for index, embedded_signature in enumerate(reader.embedded_signatures or [])
                ]

            signatures = [entry for entry in all_entries if entry.get("entryType") != "timestamp"]
            timestamps = [entry for entry in all_entries if entry.get("entryType") == "timestamp"]
            attach_timestamp_entries(signatures, timestamps)

            for signature in signatures:
                signature["matchesCedula"] = bool(
                    requested_cedula and signature.get("signerCedula") == requested_cedula
                )

            summary = build_validation_summary(all_entries, requested_cedula)

            return {
                "status": "success",
                "message": "Documento validado correctamente.",
                "jobId": job_id,
                "document": {
                    "sourcePath": data["almacenPdfPath"],
                    "hasSignatures": summary["hasSignatures"],
                },
                "summary": summary,
                "signatures": signatures,
                "timestamps": timestamps,
                "matchByCedula": {
                    "requestedCedula": requested_cedula,
                    "found": bool(summary["matchingCedulaCount"]),
                    "matches": [
                        {
                            "index": signature.get("index"),
                            "fieldName": signature.get("fieldName"),
                            "signerName": signature.get("signerName"),
                            "signerCedula": signature.get("signerCedula"),
                        }
                        for signature in signatures
                        if signature.get("matchesCedula") is True
                    ],
                },
                "warnings": summary["warnings"],
            }
        except Exception as exc:
            logger.exception("[%s] Error validando documento", job_id)
            return {
                "status": "error",
                "message": str(exc),
                "jobId": job_id,
            }


def process_job(data: dict[str, Any]) -> dict[str, Any]:
    validation_error = validate_payload(data)
    if validation_error:
        return {"status": "error", "message": validation_error}

    job_id = str(uuid4())
    workspace_root = Path(SIGNER_WORKSPACE_DIR)
    # 0700: la raiz del workspace es solo del proceso firmante (los subdirectorios por job ya los crea
    # `TemporaryDirectory` en 0700). Si el directorio ya existe -lo crea la imagen- el modo se ignora.
    workspace_root.mkdir(parents=True, mode=0o700, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix=f"{job_id}-", dir=workspace_root) as temp_dir_name:
        temp_dir = Path(temp_dir_name)
        paths = JobPaths(
            source_pdf=temp_dir / "input.pdf",
            cleaned_pdf=temp_dir / "cleaned.pdf",
            signed_pdf=temp_dir / "signed.pdf",
            cert_file=temp_dir / "cert.p12",
        )

        try:
            logger.info("[%s] Descargando PDF %s", job_id, data["almacenPdfPath"])
            download_from_almacen(data.get("almacenBucket"), data["almacenPdfPath"], paths.source_pdf)

            logger.info("[%s] Descargando certificado %s", job_id, data["almacenCertPath"])
            download_from_almacen(data.get("almacenCertBucket"), data["almacenCertPath"], paths.cert_file)
            certificate_info = load_certificate_info(paths.cert_file, data["certPassword"])

            logger.info("[%s] Normalizando PDF", job_id)
            clean_pdf_if_needed(paths.source_pdf, paths.cleaned_pdf)

            signing_info = sign_pdf_document(data, paths, certificate_info)
            validation_info = validate_signed_pdf_with_policy(paths.signed_pdf, data)

            upload_to_almacen(data.get("almacenBucket"), data["almacenPdfPath"], paths.signed_pdf)
            final_path = data.get("finalPath") or data["almacenPdfPath"]
            if final_path != data["almacenPdfPath"]:
                upload_to_almacen(data.get("almacenBucket"), final_path, paths.signed_pdf)

            return {
                "status": "success",
                "message": "Documento firmado correctamente.",
                "jobId": job_id,
                "signedPath": final_path,
                "workingPath": data["almacenPdfPath"],
                "finalPath": final_path,
                "certificate": certificate_info,
                "signature": signing_info,
                "validation": validation_info,
                "timestamped": bool(signing_info.get("tsaUrl")),
                "tsaUrl": signing_info.get("tsaUrl"),
            }
        except Exception as exc:
            code = codigo_de_rechazo(exc)
            if code:
                # Lo trae la persona y lo puede corregir: no merece una traza.
                logger.warning("[%s] Certificado rechazado (%s): %s", job_id, code, exc)
            else:
                logger.exception("[%s] Error firmando", job_id)
            return {
                "status": "error",
                "message": str(exc),
                "jobId": job_id,
                **({"code": code} if code else {}),
            }


class SignHttpHandler(BaseHTTPRequestHandler):
    def _send_json(self, status_code: int, payload: dict[str, Any]):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"status": "ok", "service": "signer"})
            return
        self._send_json(404, {"status": "error", "message": "Not found"})

    def do_POST(self):
        operations = {
            "/sign": process_job,
            "/validate": process_validation_job,
        }
        operation = operations.get(self.path)
        if operation is None:
            self._send_json(404, {"status": "error", "message": "Not found. Use POST /sign or POST /validate"})
            return

        length = int(self.headers.get("Content-Length", "0"))
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self._send_json(400, {"status": "error", "message": "Invalid JSON body"})
            return

        result = operation(payload)
        self._send_json(200 if result.get("status") == "success" else 500, result)

    def log_message(self, format: str, *args):
        logger.info("HTTP %s", format % args)


def publish_response(channel, response_queue: str, payload: dict[str, Any]):
    channel.queue_declare(queue=response_queue, durable=True)
    channel.basic_publish(
        exchange="",
        routing_key=response_queue,
        body=json.dumps(payload).encode("utf-8"),
        properties=pika.BasicProperties(
            content_type="application/json",
            delivery_mode=2,
        ),
    )


def on_message(ch, method, properties, body):
    try:
        payload = json.loads(body.decode("utf-8"))
    except Exception as exc:
        logger.error("Payload RabbitMQ inválido: %s", exc)
        ch.basic_ack(delivery_tag=method.delivery_tag)
        return

    response_queue = payload.get("responseQueue")
    if not response_queue:
        logger.error("Solicitud RabbitMQ sin responseQueue")
        ch.basic_ack(delivery_tag=method.delivery_tag)
        return

    if method.routing_key == VALIDATE_REQUEST_QUEUE:
        result = process_validation_job(payload)
    else:
        result = process_job(payload)
    result["correlationId"] = payload.get("correlationId")
    publish_response(ch, response_queue, result)
    ch.basic_ack(delivery_tag=method.delivery_tag)


def start_rabbit_worker():
    while True:
        connection = None
        try:
            parameters = pika.URLParameters(RABBITMQ_URL)
            parameters.heartbeat = 30
            parameters.blocked_connection_timeout = 300
            connection = pika.BlockingConnection(parameters)
            channel = connection.channel()
            channel.queue_declare(queue=SIGN_REQUEST_QUEUE, durable=True)
            channel.queue_declare(queue=VALIDATE_REQUEST_QUEUE, durable=True)
            channel.basic_qos(prefetch_count=1)
            logger.info("RabbitMQ conectado en %s", redact_amqp_url(RABBITMQ_URL))
            logger.info("Escuchando solicitudes en %s", SIGN_REQUEST_QUEUE)
            logger.info("Escuchando validaciones en %s", VALIDATE_REQUEST_QUEUE)

            channel.basic_consume(queue=SIGN_REQUEST_QUEUE, on_message_callback=on_message)
            channel.basic_consume(queue=VALIDATE_REQUEST_QUEUE, on_message_callback=on_message)
            channel.start_consuming()
        except Exception as exc:
            logger.exception("Worker RabbitMQ detenido. Reintentando conexión en 5 segundos: %s", exc)
            time.sleep(5)
        finally:
            try:
                if connection and connection.is_open:
                    connection.close()
            except Exception:
                pass


def start_http_server():
    server = ThreadingHTTPServer(("0.0.0.0", PORT), SignHttpHandler)
    logger.info("Signer service running on port %s", PORT)
    server.serve_forever()


if __name__ == "__main__":
    rabbit_thread = threading.Thread(target=start_rabbit_worker, daemon=True)
    rabbit_thread.start()
    start_http_server()
