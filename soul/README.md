<p align="center">
  <img src="soul/assets/logo.png" width="72" alt="" />
</p>

<h1 align="center">Soul Agent OS</h1>

<p align="center">
  <b>El agente de tu negocio.</b><br />
  Cobra facturas, responde reseñas y prepara tus reportes. Corre en tu equipo, con el modelo que elijas, y te pide permiso antes de actuar.
</p>

<p align="center">
  <a href="#instalar">Instalar</a> ·
  <a href="#qué-hace">Qué hace</a> ·
  <a href="#cómo-está-armado">Cómo está armado</a> ·
  <a href="#mantenerlo-al-día">Mantenerlo al día</a>
</p>

---

## Qué hace

Soul es un agente con su propio computador. Hace el trabajo repetitivo de tu negocio y te trae lo delicado listo para aprobar.

|                                  |                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Pide permiso antes de actuar** | Revisa cada acción contra lo que le pediste y tus reglas. Si no está cubierta, te pregunta.                |
| **Tiene su propio computador**   | Usa un navegador en un computador privado, aparte del tuyo. Puedes mirar lo que hace y tomar el control.   |
| **Tus claves, en la bóveda**     | Guarda contraseñas, códigos y tarjetas cifrados. El agente las usa para iniciar sesión, pero nunca las ve. |
| **Recuerda lo que le dices**     | Ves, editas u olvidas cada nota, junto al mensaje de donde salió.                                          |
| **Vigila por ti**                | Tareas programadas que solo te avisan cuando algo cambia.                                                  |
| **Una sola conversación**        | La app, el navegador, WhatsApp y Telegram muestran la misma conversación.                                  |

Algunos trabajos para delegar: cobrar facturas atrasadas, responder reseñas, armar el reporte semanal, ordenar el papeleo de fin de mes, cotizar con proveedores y pasar a tareas lo que llega por correo y Slack.

## Instalar

### En tu Mac

1. Descarga [**soul-agent-os-arm64.dmg**](https://github.com/nachodev10/soul-agent/releases/latest/download/soul-agent-os-arm64.dmg) desde el [repositorio público](https://github.com/nachodev10/soul-agent).
2. Ábrelo y arrastra **Soul Agent OS** a Aplicaciones.
3. Abre la app. Si macOS muestra un aviso, ve a **Configuración del Sistema → Privacidad y seguridad** y elige **Abrir igualmente**. Solo se pide una vez.
4. Elige su modelo: tu plan de ChatGPT, la clave de tu proveedor de IA o un modelo local como Ollama.

Necesitas macOS 14 o posterior, en un Mac con chip de Apple, y unos 20 GB libres. El instalador pesa unos 500 MB; la primera vez que lo abres, descarga su computador privado, de unos 1,7 GB.

### En un servidor

Para que trabaje todo el día, aunque apagues tu computador. Necesitas Docker con Compose y unos 8 GB de memoria.

```bash
git clone https://github.com/nachodev10/soul-agent-os.git
cd soul-agent-os/deployment/self-host
sh setup.sh
docker compose up -d --build --wait
```

`setup.sh` crea las claves privadas del servidor en `.env` sin mostrarlas.

### Para desarrollar

Necesitas Node 24 o posterior, pnpm y Docker.

```bash
pnpm install
pnpm dev
```

Abre la dirección que muestra la terminal.

## Preguntas frecuentes

**¿Cuánto cuesta?** Soul es gratis. Pagas solo el modelo de IA que uses, directo a tu proveedor. Un modelo local no tiene costo por consulta.

**¿Dónde quedan mis datos?** En el computador o servidor donde corre Soul. Tu proveedor de IA recibe lo que hace falta para cada tarea. Cuando conectas apps como Gmail o Slack, esos datos pasan por el servicio que las conecta.

**¿Funciona con el computador cerrado?** En el Mac trabaja mientras la app está abierta o en la barra de menú. Para que trabaje siempre, instálalo en un servidor.

## Cómo está armado

Todo lo propio de Soul vive en la carpeta [`soul/`](soul). El resto del repositorio es el código base, que se actualiza solo.

| Archivo                                                                     | Qué es                                                                |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [`soul/brand.json`](soul/brand.json)                                        | Nombre, logo en texto, colores y repositorio                          |
| [`soul/theme.css`](soul/theme.css)                                          | El tema visual: cielo, tarjetas esmeriladas y tipografías             |
| [`soul/standalone.css`](soul/standalone.css)                                | El mismo estilo para las páginas sueltas (inicio de sesión, conexión) |
| [`soul/fonts/`](soul/fonts), [`soul/assets/`](soul/assets)                  | Tipografías e íconos                                                  |
| [`soul/apply.mjs`](soul/apply.mjs)                                          | Aplica la marca sobre el código base                                  |
| [`soul/sync.sh`](soul/sync.sh)                                              | Trae la última versión del código base y vuelve a aplicar la marca    |
| [`soul/patches/`](soul/patches), [`soul/make-patch.sh`](soul/make-patch.sh) | Cambios de lógica en el código base, guardados como parches           |
| [`soul/build-mac.sh`](soul/build-mac.sh)                                    | Arma la app de Mac y su instalador `.dmg`                             |
| [`soul/publish.sh`](soul/publish.sh)                                        | Publica la web y el instalador en el repositorio público              |
| [`soul/site/`](soul/site)                                                   | La página web de Soul                                                 |

**Regla de oro:** no dejes cambios sueltos fuera de `soul/`. Cada actualización reemplaza esos archivos. Todo cambio vive en `soul/` y se aplica con:

```bash
node soul/apply.mjs
```

Hay dos formas de cambiar el código base desde `soul/`:

- **Agregar** (archivos nuevos, una línea junto a un texto conocido): con anclas en `soul/apply.mjs` o en el `hooks.mjs` de cada función, como hace Negocio.
- **Cambiar lógica que ya existe** (una consulta, una condición): con un parche en `soul/patches/`.

### Parches

Para crear uno, cambia los archivos del código base a mano, pruébalos y guarda el cambio:

```bash
soul/make-patch.sh 010-nombre-corto src/server/archivo.ts
git checkout HEAD -- src/server/archivo.ts
node soul/apply.mjs
```

El número del nombre fija el orden. `apply.mjs` aplica los parches al final, después de la marca y las anclas, así que créalos sobre el código ya marcado. Un parche ya aplicado se salta, así que correrlo dos veces no cambia nada.

Si una actualización de Nod cambió otras partes del mismo archivo, el parche entra igual con una fusión de 3 vías. Si cambió las mismas líneas, `apply.mjs` termina con error y nombra el parche, y `soul/sync.sh` deja todo como estaba. Para arreglarlo, corre `node soul/apply.mjs` en tu computador, resuelve las marcas de conflicto en el archivo y vuelve a guardar el parche con `soul/make-patch.sh`.

## Negocio: perfil y panel

Negocio (Business en inglés) es la segunda página del menú izquierdo y tiene cuatro pestañas: Resumen, Perfil, Galería y Equipo (Overview, Profile, Gallery y Team).

**Resumen** es un panel con tarjetas. Hay ocho:

- `pending_approvals`: lo que espera tu aprobación.
- `profile_completeness`: cuántos de los 23 campos del perfil están llenos y cuántas fotos hay.
- `open_tasks`: tareas abiertas.
- `upcoming_schedules`: próximas programaciones.
- `month_spend`: gasto del mes.
- `recent_activity`: lo último que pasó (ancha por defecto).
- `business_card`: resumen del negocio. No viene en el panel por defecto; se agrega.
- `automations`: plantillas de automatización de un clic (ancha por defecto). Ver abajo.

Cada tarjeta se carga por separado. Si una fuente falla, esa tarjeta muestra el error concreto y las demás siguen. En una cuenta nueva, las tarjetas vacías (aprobaciones, tareas, programaciones y actividad) explican cómo empezar, y ninguna muestra errores ni números inválidos.

**Para personalizarlo**, pulsa Personalizar. Puedes subir o bajar una tarjeta, hacerla ancha o pequeña, ocultarla, agregar una del catálogo o volver al diseño por defecto con Restablecer. Listo guarda y Cancelar descarta. También puedes pedirlo con «Pedir a Soul que lo ordene» o escribiéndole en la conversación. Soul lee y cambia el panel con las acciones `business_dashboard_get` y `business_dashboard_update`, y solo usa ids del catálogo y tamaños.

**Si dos ventanas editan a la vez**, la segunda en guardar recibe un aviso («Someone changed this dashboard. Reload to see the latest version.») y no pisa nada. Recarga y vuelve a hacer el cambio.

**Automatizaciones de un clic.** La tarjeta Automatizaciones (Automations) ofrece tres plantillas: cobrar facturas atrasadas (lunes y jueves, 9:00), responder reseñas nuevas (cada día, 10:00) y el reporte semanal del negocio (lunes, 8:00). Soul lee el rubro del perfil (`identity.industry`, en español, inglés o portugués) y marca como recomendadas las que encajan con ese tipo de negocio. Si al perfil le faltan datos que la plantilla usa, como el tono o el enlace al mapa, la tarjeta lo dice. Activar (Turn on) crea una programación normal en la zona horaria del dueño, visible y editable en Programadas; la plantilla queda marcada Activa o En pausa mientras exista una programación con el mismo título. Cada ejecución lee el perfil en ese momento y nunca envía, publica ni paga sin tu aprobación. Las plantillas viven en `automations-shared.ts`.

**Perfil.** La pestaña Perfil guarda los datos de tu negocio: nombre y descripción, datos legales, ubicación, contacto, horarios y políticas. Tú los editas y guardas. Si alguien más cambió el perfil mientras editabas, Soul te avisa y te deja recargar. Si cambias de pestaña con cambios sin guardar, no se pierden.

**Galería.** Guarda hasta 30 fotos del negocio (JPEG, PNG o WebP, de hasta 10 MB cada una), ordenadas en álbumes: Local, Productos, Equipo, Eventos y Otras. Puedes subir varias a la vez (van al álbum que estás viendo), cambiar la descripción y el álbum de cada una, moverlas antes o después y quitarlas. Con «Pedir a Soul que busque fotos», el agente las busca en tu web, tu ficha en el mapa y tus redes, y cada foto que propone te pide aprobación. Para usarlas en otro trabajo, como una versión navideña para una campaña o un recorrido virtual, Soul copia las fotos que elige a su computador con la acción `business_profile_copy_photos`, que no pide aprobación porque solo lee. Trabaja sobre las copias; si quiere guardar una imagen editada, la agrega como foto nueva y te pide aprobación.

**Equipo.** Lista a las personas que trabajan en el negocio, usen Soul o no: nombre, cargo, WhatsApp, Telegram, teléfono, correo, etiquetas y notas. Cada una tiene un rol en Soul: Dueño (aprueba todo), Aprobador (aprueba las categorías que elijas: pagos, publicaciones, mensajes a clientes, compras a proveedores y agenda), Colaborador (pide trabajo, no aprueba) o Sin acceso. «Puede hablar con Soul en grupos» queda guardado y se activa con el modo equipo; mientras tanto, Soul solo responde al dueño. Soul lee el equipo con `business_profile_people_get` y propone altas, cambios o bajas con `business_profile_person_save` y `business_profile_person_remove`, siempre con tu aprobación. Las personas viven en la tabla `business_people`, que también servirá para Contactos (`kind` = `member` o `contact`).

**Gobernanza: quién puede hablar con Soul.** La lista de permitidos es el propio Equipo: los miembros con «Puede hablar con Soul» y un WhatsApp o Telegram. Las reglas viven en `governance.ts` y son estas:

| Quién escribe                                               | Qué hace Soul                                   |
| ----------------------------------------------------------- | ----------------------------------------------- |
| El dueño (el chat vinculado)                                | Igual que hoy                                   |
| Un miembro del Equipo, acción dentro de lo que aprueba      | Sigue tus reglas de aprobación de siempre       |
| Un miembro del Equipo, acción fuera de lo que aprueba       | Lo dice en una línea y te pide aprobación a ti  |
| Un número fuera del Equipo                                  | No responde y no te avisa (por defecto)         |
| Un número fuera del Equipo, con `restrictToAllowlist: true` | Responde un mensaje fijo, sin datos del negocio |
| Nadie tiene «Puede hablar con Soul»                         | Nada cambia: solo responde al dueño             |

Los números de WhatsApp se guardan con su código de país (`+56 9 1234 5678` o `0056 9 1234 5678`) y se comparan completos, dígito a dígito. Un número guardado sin código de país no coincide con nadie, porque podría ser el de otra persona en otro país; la página Equipo lo marca para que lo completes. En Telegram vale el id numérico o el usuario, con o sin `@`. Las acciones se clasifican en las mismas categorías que aprueba un Aprobador (pagos, publicaciones, mensajes a clientes, compras a proveedores y agenda). Leer información o preparar un borrador sigue tus reglas de siempre. Cualquier otra acción que pida un miembro, incluida una que no cae en ninguna categoría (por ejemplo, borrar un archivo), va a tu aprobación, salvo que sea un Aprobador de esa categoría o tenga el rol Dueño.

`restrictToAllowlist` es un ajuste del negocio, `false` por defecto, guardado en la tabla `business_team_settings`. Soul lo lee junto al equipo con `business_profile_people_get` y lo cambia con `business_profile_team_settings_save`, siempre con tu aprobación. Un ejemplo de lo que lee Soul:

```json
{
  "people": [
    {
      "kind": "member",
      "name": "Carmen Reyes",
      "jobTitle": "Jefa de housekeeping",
      "role": "collaborator",
      "approves": [],
      "whatsapp": "+56912345678",
      "chatAccess": true
    },
    {
      "kind": "member",
      "name": "Pedro Soto",
      "jobTitle": "Administración",
      "role": "approver",
      "approves": ["payments", "supplier_purchases"],
      "telegram": "@pedrosoto",
      "chatAccess": true
    }
  ],
  "settings": { "restrictToAllowlist": false }
}
```

Con esto, Carmen puede pedirle trabajo a Soul, pero un pago que ella pida va a tu aprobación; Pedro puede aprobar pagos y compras, y un correo a un cliente que él pida va a ti.

**En WhatsApp y Telegram.** Las reglas ya están conectadas a los dos canales, con cuatro parches en `soul/patches/` (`010-equipo-canales`, `011-equipo-confianza`, `012-equipo-whatsapp` y `013-equipo-telegram`):

- El miembro escribe al mismo número de WhatsApp del negocio (o al mismo bot de Telegram) que usa el dueño. El canal tiene que estar vinculado al dueño primero.
- Todos comparten una sola conversación. Cada mensaje de un miembro llega a Soul con una línea que dice quién es, su rol y qué puede aprobar. En la app ves esa línea arriba del mensaje.
- Las respuestas van solo a quien preguntó. Un miembro nunca recibe lo que Soul le responde al dueño ni los avisos programados.
- Un miembro no puede aprobar nada: un «sí» suyo, un botón o un código son un mensaje normal, nunca la respuesta a una aprobación. Tampoco puede usar comandos como `/memory`, `/stop` o `/clear`.
- Cuando una acción que pidió un miembro necesita tu aprobación, a él le llega una nota corta («Esto necesita la aprobación del dueño…») y tú la apruebas o rechazas en la app de Soul.
- La revisión de confianza lo hace cumplir: si el mensaje que originó la acción, o el que Soul cita como permiso, es de un miembro que no puede aprobar esa acción, Soul te pide aprobación aunque tus reglas la permitieran. Quien sale del Equipo después de escribir cuenta como desconocido.
- En WhatsApp vinculado con código QR, la respuesta fija a desconocidos sale como máximo una vez al día por número; en Telegram, una vez al día por chat. Con la API oficial de WhatsApp (Cloud API) no se envía la respuesta fija.

Todavía no funciona en grupos de WhatsApp o Telegram; eso viene en una fase siguiente.

Con «Pedir a Soul que lo complete», el agente revisa tu web, tu ficha pública en el mapa y tus redes, y propone cambios. Cada cambio del agente, en campos o fotos, te pide aprobación. La tarjeta resume el cambio propuesto y marca los campos que escribiste tú. Después de aprobar, ves los valores completos en la página del negocio. Los datos legales que propone deben citar la página de donde salen. Nada de una página web llega a la memoria del agente sin tu aprobación. Al guardar, Soul deja una nota corta en su memoria (`about/business`), sin el número de identificación fiscal ni el representante legal.

**Quién puede cambiarlos.** Los cambios al perfil y al panel cuentan como ajustes de Soul. Soul los hace solo cuando tú lo pides con tus palabras o una regla tuya lo cubre. Las instrucciones permanentes y las aprobaciones de una programación no bastan; en esos casos, Soul te pregunta.

El código vive en [`soul/features/business-profile/`](soul/features/business-profile): el perfil (`shared.ts`, `server.ts`, `agent.ts`, `page.tsx`, `page.css`), la galería (`gallery.tsx`, `gallery.css`), el equipo (`people-shared.ts`, `people-server.ts`, `governance.ts`, `team-server.ts`, `team.tsx`, `team.css`), el panel (`dashboard-shared.ts`, `automations-shared.ts`, `dashboard-server.ts`, `dashboard-agent.ts`, `hub.tsx`, `hub.css`), `SKILL.md`, `hooks.mjs` y sus pruebas. `soul/apply.mjs` copia esos archivos a `src/` y `tests/`, y `hooks.mjs` inserta líneas en cada archivo del código base que debe conocerlos: `src/server/composition.ts`, `src/runtime/tools.ts`, `src/server/action-presentation.ts`, `src/server/trust-basis.ts`, `src/server/trust-jev.ts`, `src/shared/app-pages.json` (la app de escritorio solo pasa la llave del dueño a las páginas de esa lista), `src/web/lib/navigation.ts`, `src/web/app.tsx` y `src/web/main.tsx`. Cada línea se ubica con un ancla, un texto del archivo original.

Si una actualización mueve un ancla, `node soul/apply.mjs` termina con error y nombra el archivo, `soul/sync.sh` deja todo como estaba y GitHub te avisa por correo. Abre ese archivo, busca dónde quedó el texto y corrige el ancla en `soul/features/business-profile/hooks.mjs`. Luego corre `node soul/apply.mjs`.

## Sistema de diseño

Los colores, las fuentes y las formas de Soul salen del sistema de diseño de Soul (cielo en degradado, superficies de vidrio, sin color de acento: lo seleccionado se rellena con la tinta). Viven en [`soul/theme.css`](soul/theme.css) como variables CSS y `soul/apply.mjs` las copia a `src/web/soul-theme.css`.

- Radios: `--r-xl` 32, `--r-act` 28, `--r-lg` 24, `--r-bubble` 21, `--r-sm` 16, `--r-md` 13 y `--r-pill`. Las variables de Nod (`--card-radius`, `--dialog-radius` y las demás) apuntan a estos.
- Desenfoque: `--blur-card` 26 para tarjetas, barra lateral y compositor, `--blur-card-2` 20 para mensajes y artefactos, `--blur-pop` 30 para menús y `--blur-sheet` 40 para diálogos.
- `--track` es el relleno de los controles al pasar el cursor y el fondo de las barras de progreso.

Las hojas de Negocio usan estas variables en lugar de números sueltos. Si cambias un radio o un desenfoque, cámbialo en `soul/theme.css`. No hay prueba automática de estilos: para revisar un cambio, abre la app en claro y en oscuro.

## Idiomas: inglés y español

La app está en inglés y en español. La primera vez se abre en el idioma del navegador (español si el navegador está en español, inglés en los demás casos). Para cambiarlo, usa el botón English / Español del menú izquierdo, junto a Ajustes. La elección queda guardada en ese navegador.

Por ahora están en los dos idiomas el menú, la página Negocio, las tarjetas de aprobación y la bienvenida (onboarding). Las demás pantallas siguen solo en inglés.

Cómo funciona:

- En el código, los textos se quedan en inglés y pasan por `t('Texto en inglés')`. En español, `t()` busca la traducción en [`soul/features/i18n/i18n-es.ts`](soul/features/i18n/i18n-es.ts). Si un texto no está, se muestra en inglés.
- `t()` acepta valores: `t('Step {step} of {total}', { step: 2, total: 5 })`. La traducción usa las mismas llaves.
- Lo que ve el agente (títulos de aprobación, nombres de páginas, respuestas del onboarding guardadas en su memoria) sigue en inglés. Solo cambia lo que se muestra.
- Negocio usa `t()` directamente en [`soul/features/business-profile/`](soul/features/business-profile). En el resto del código base, [`soul/features/i18n/edits.mjs`](soul/features/i18n/edits.mjs) pone `t()` sobre cada texto con pares `[buscar, reemplazo]`, y `soul/apply.mjs` los aplica al final.
- La prueba `tests/i18n.test.ts` falla si un texto con `t()` no tiene traducción o si una traducción pierde una llave.

Si una actualización cambia uno de esos textos, `node soul/apply.mjs` no se detiene: avisa con el archivo y el texto, y ese texto queda solo en inglés hasta que corrijas el par en `edits.mjs`.

Para traducir otra pantalla: agrega sus pares a `edits.mjs`, las traducciones a `i18n-es.ts` y corre `node soul/apply.mjs`. Para agregar otro idioma, crea su archivo junto a `i18n-es.ts` y agrégalo a `languages` en `i18n.ts`.

## Mantenerlo al día

**El código y la web:** el flujo [Soul sync](../../actions/workflows/soul-sync.yml) corre todos los días a las 06:00 UTC. Trae la última versión del código base, aplica la marca y publica el resultado en `main`. Para correrlo a mano:

```bash
soul/sync.sh
```

Si un día la actualización cambia algo justo donde va la marca, la sincronización se detiene, deja todo como estaba y GitHub te avisa por correo con el archivo que hay que revisar.

**La app de Mac:** el flujo [Soul release](../../actions/workflows/soul-release.yml) arma el instalador en un Mac de GitHub y lo publica como la última versión del repositorio público cada vez que cambia `main` (después de Soul sync o de un merge que toque `soul/`). Así el enlace `releases/latest/download/soul-agent-os-arm64.dmg` de la web y del README siempre baja la versión más nueva. Si `main` no cambió desde la última publicación, no hace nada. Necesita el secreto `SOUL_PUBLIC_TOKEN`: un token de GitHub con permiso de escritura en **Contents** sobre `nachodev10/soul-agent`.

La app instalada no se actualiza sola: quien ya la tiene debe bajar el instalador otra vez. Para publicar a mano desde tu Mac:

```bash
INSTALL=0 soul/build-mac.sh
RELEASE=1 soul/publish.sh
```

Sin `INSTALL=0`, `build-mac.sh` también instala la versión nueva en tu Mac.

## La web y el repositorio público

La web está en español, inglés y portugués. Vive en [`soul/site/`](soul/site) y se publica en el repositorio público [nachodev10/soul-agent](https://github.com/nachodev10/soul-agent), que la sirve en **https://nachodev10.github.io/soul-agent/**. Ese repositorio solo tiene la web, su README en los tres idiomas, la licencia y los instaladores. El código queda privado aquí.

| Archivo                                                                                                                      | Qué es                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [`soul/site/i18n/es.json`](soul/site/i18n/es.json), [`en.json`](soul/site/i18n/en.json), [`pt.json`](soul/site/i18n/pt.json) | Todos los textos, uno por idioma                           |
| [`soul/site/src/head.tpl`](soul/site/src/head.tpl), [`body.tpl`](soul/site/src/body.tpl)                                     | La plantilla de la página. Los textos van como `{{clave}}` |
| [`soul/site/src/styles.css`](soul/site/src/styles.css), [`main.js`](soul/site/src/main.js)                                   | El diseño y las animaciones                                |
| [`soul/site/build.mjs`](soul/site/build.mjs)                                                                                 | Genera una página por idioma en `soul/site/dist/`          |
| [`soul/site/build.test.mjs`](soul/site/build.test.mjs)                                                                       | Las pruebas de la web                                      |

**Cómo funciona el idioma:** cada idioma tiene su propia página: `/` en español, `/en/` y `/pt/`. La primera vez que alguien entra a la portada, se abre en el idioma de su navegador. Si elige otro con el selector, la web lo recuerda. Los buscadores ven las tres versiones y saben cuál es cuál.

**Para cambiar un texto:** edítalo en los tres archivos de `i18n/`. Si agregas una clave a un idioma y no a los otros, las pruebas fallan y te dicen cuál falta.

**Para agregar un idioma:** copia `es.json` con el código del idioma nuevo (por ejemplo `fr.json`), tradúcelo y agrega el código a `languages` en `build.mjs`.

**Para probar y ver la web en tu computador:**

```bash
node --test soul/site/build.test.mjs
node soul/site/build.mjs
python3 -m http.server 4320 -d soul/site/dist
```

Abre http://localhost:4320. Las pruebas revisan que los tres idiomas tengan los mismos textos, que ninguno quede sin traducir, que todos los enlaces e imágenes existan, que la redirección por idioma funcione y que la página esté bien armada. También corren en GitHub con cada cambio en `soul/site/`.

**Lovable:** la web también está publicada en Lovable, en **https://soul-agent-os.lovable.app**, proyecto [Soul Agent OS](https://lovable.dev/projects/e20c6783-1dd6-46e7-897f-1347adc1f3fc). Ese servidor no reconoce las direcciones cortas `/en/` y `/pt/`, así que esa versión usa `/en/index.html` y `/pt/index.html` como direcciones oficiales. Para generarla:

```bash
SOUL_SITE_URL=https://soul-agent-os.lovable.app/ SOUL_CLEAN_URLS=0 node soul/site/build.mjs
```

Después, sube a Lovable los archivos que cambiaron en `soul/site/dist/` y pídele a su agente que los reemplace tal cual. Si alguien abre `/en/` o `/pt/` y el servidor le entrega la portada, la portada lo envía sola a la página del idioma correcto.

**Para publicar:**

```bash
soul/publish.sh
```

`publish.sh` corre las pruebas antes de publicar. Si alguna falla, no publica nada.

## Licencia

Código abierto bajo la licencia Apache 2.0. Ver [LICENSE](LICENSE), [NOTICE](NOTICE) y [MODIFICATIONS.md](MODIFICATIONS.md).
