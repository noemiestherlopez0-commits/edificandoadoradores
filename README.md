# Edificando Adoradores · Cancionero

Web para los músicos y cantantes: letras con los acordes arriba de cada frase, subir o bajar tono,
cifrado inglés (C D E) o latino (Do Re Mi), y filtros por ritmo (rápida/lenta), tono y BPM.

**Web:** https://cancionerojev.vercel.app (también sigue andando https://edificando-adoradores.vercel.app)

| Servicio | Proyecto |
|---|---|
| GitHub | `noemiestherlopez0-commits/edificandoadoradores` (rama `main`: cada cambio se publica solo) |
| Vercel | `edificando-adoradores` (variables `SUPABASE_URL` y `SUPABASE_KEY` para la tarea diaria) |
| Supabase | `edificando-adoradores` (San Pablo, plan gratis) |

## Cómo está armada

| Pieza | Qué hace |
|---|---|
| `index.html` + `js/lista.js` | Lista de canciones con buscador, filtros y orden |
| `cancion.html` + `js/cancion.js` | Una canción: transponer, Do-Re-Mi, tamaño de letra |
| `js/acordes.js` | Dibuja los acordes sobre la letra y hace la transposición |
| `js/canciones.js` | Trae las canciones de Supabase (o de la copia de respaldo) y filtra/ordena |
| `js/config.js` | Nombre del sitio y datos públicos de Supabase |
| `canciones/*.cho` | Cada canción en formato ChordPro (texto) |
| `respaldo/canciones.json` | Copia de todas las canciones: la web la usa si Supabase no responde |
| `supabase/migrations/` | Estructura de la base de datos (tabla, seguridad, historial) |
| `js/pedidos.js` + `css/pedidos.css` | Tarjeta flotante "Agregar canción": pedir canciones y ver las pedidas |
| `api/mantener-activo.js` | Visita diaria a Supabase para que no se pause (plan gratis) |
| `scripts/` | Herramientas para importar canciones y armar el respaldo |
| `docs/maquetas/` | Las maquetas aprobadas |

No usa frameworks ni pasos de compilación: son archivos HTML, CSS y JavaScript.

## Formato de una canción

```
{title: Santo es el que vive}
{artist: Montesanto}
{key: D#m}
{tempo: 72}
{ritmo: lenta}
{tono_mujer: Gm}
{tono_hombre: C#m}
{source: https://acordes.lacuerda.net/...}
{added: 2026-12-09}

{section: Intro}
[D#m] [C#] [B] [A#-G#m] [A#]

[D#m]Santo es el que vive, santo es el que reina
A Él no lo mat[C#]aron, se entregó primero
```

- El acorde va entre corchetes justo antes de la sílaba donde se toca. Para moverlo, se mueve el corchete.
- `{ritmo: rápida}` o `{ritmo: lenta}` lo elige el equipo a mano (no depende del BPM).
- `{tempo: ...}` es el BPM (opcional).
- `{tono_mujer: ...}` y `{tono_hombre: ...}` son los dos tonos principales del equipo (opcionales).
  En la canción aparecen como botones **Original · Mujer · Hombre**. Tienen que ser del mismo modo que
  el original (si la canción es menor, `Gm`; si es mayor, `G`). Los acordes de la letra se escriben
  siempre en el tono original (`{key}`); la web los transpone.

## Agregar una canción

1. Ver cómo queda (no guarda nada):
   `node scripts/importar.mjs "<link de lacuerda.net>" --ritmo lenta --bpm 72 --mujer Gm --hombre C#m`
2. Si está bien, guardarla: agregar `--guardar` → crea `canciones/<nombre>.cho`
3. Actualizar la copia de respaldo: `node scripts/respaldo.mjs`
4. Cargarla en Supabase: `node scripts/respaldo.mjs --sql <nombre>` genera el SQL a ejecutar.
5. Guardar en GitHub (commit + push). Vercel publica solo.

Si el link es la página con todas las versiones (sin `.shtml` al final), se usa la versión
mejor valorada, completa. Para elegir otra, pasar el link de esa versión (ej. `...-3.shtml`).
El tono se calcula con los acordes: revisarlo y corregirlo en `{key: ...}` si hace falta.

### Muchas canciones juntas

Con una planilla CSV con columnas `Nombre`, `Artista` y `Enlace`:

1. Ver cómo quedan: `node scripts/importar-lote.mjs canciones.csv --previas carpeta/`
   (avisa con "REVISAR" las que conviene mirar: pocos acordes, tono dudoso, etc.)
2. Guardarlas: agregar `--guardar` (las que ya existen no se tocan).
3. Seguir desde el paso 3 de arriba.

## Editar tonos, BPM y ritmo desde la web

En cada canción está el botón del lápiz ✏️. Con la **clave del equipo** se puede cambiar el tono
original, el tono de mujer y de hombre, el BPM (con el botón "Marcar" se calcula tocando al ritmo)
y si es rápida o lenta. El cambio lo ve todo el equipo al instante.

- La clave la revisa Supabase y se guarda cifrada (`privado.clave_edicion`); no está en el código.
- Después de 8 claves equivocadas desde un mismo lugar (o 30 en total) se frena 15 minutos.
- Cada cambio queda en `canciones_historial`, así se puede volver atrás.
- Para pasar esos cambios a los archivos y al respaldo:
  `node scripts/traer-de-supabase.mjs --guardar` y luego `node scripts/respaldo.mjs` (y commit + push).
- **Borrar una canción**: al final del editor está "Borrar canción" (pide confirmar). No se elimina:
  va a la **papelera** (columna `borrada` con la fecha) y deja de verse en la web. Justo después
  aparece "Deshacer". Para recuperarla más tarde (editor SQL de Supabase):
  `update public.canciones set borrada = null where slug = 'nombre-de-la-cancion';`
  Ver qué hay en la papelera: `select slug, titulo, borrada from public.canciones where borrada is not null;`
  `traer-de-supabase.mjs --guardar` mueve sus archivos a `canciones/papelera/` (no los borra).
- Cambiar la clave (desde el editor SQL de Supabase):
  `update privado.clave_edicion set hash = extensions.crypt('NUEVA-CLAVE', extensions.gen_salt('bf', 10)), actualizada = now() where id = 1;`

## Corregir la letra y los acordes desde la web

En la canción: lápiz ✏️ → **Editar letra y acordes**. Cada acorde va entre corchetes justo antes de la sílaba
donde cae (`Je[A]sús`); los botones de acordes lo ponen donde está el cursor y la vista previa se ve en vivo.
Pide la misma clave. Los datos de arriba (título, tono, BPM…) no se tocan. Cada versión anterior queda en
`canciones_historial`, así que siempre se puede volver atrás.

## Canciones pedidas

En la lista hay una tarjeta flotante **Agregar canción** (abajo a la derecha). Ahí cualquiera con el link:

- pide una canción (nombre, artista, link opcional, su nombre y un comentario);
- ve la lista de **canciones pedidas**, en orden de llegada.

Links directos para compartir: `…/#pedir` (abre el formulario) y `…/#pedidas` (abre la lista).

Los pedidos se guardan en la tabla `pedidos` de Supabase. Desde la web solo se puede pedir y mirar:
nadie puede editar ni borrar pedidos ni canciones. Hay un freno anti-spam (máx. 100 pendientes y 30 por hora).

**Cuando se agrega una canción pedida**, se marca así y desaparece de la lista (queda guardada en el registro):

```sql
update public.pedidos set estado = 'agregada', cancion_slug = '<nombre-de-la-cancion>', resuelto = now() where id = <id>;
-- si no se va a agregar: estado = 'descartada'
```

## Red de seguridad

- Todo el código y las canciones tienen historial en GitHub.
- En Supabase, cada edición o borrado guarda la versión anterior en `canciones_historial`.
- Desde la web solo se puede **leer**; nadie puede cambiar canciones desde el navegador.
- Si Supabase falla o se pausa, la web muestra `respaldo/canciones.json`.
- La web no aparece en Google (`noindex` + `robots.txt`).
