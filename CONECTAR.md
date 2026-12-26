# Conectar Traktov con tu juego

**[English version](CONNECT.md)** · [Volver a la página de Traktov](README.md)

No hay ninguna cuenta que vincular ni contraseña que escribir. Traktov conoce tu avance y tu posición porque lee dos carpetas que el juego deja en tu disco:

| Carpeta | Para qué sirve |
|---|---|
| **Logs** | Marca solas las misiones que aceptas, completas o fallas, y abre el mapa de tu partida |
| **Screenshots** | Muestra dónde estás cada vez que sacas una captura en la partida |

Casi siempre las encuentra solo, aunque estén en otro disco. Si no aparecen, elígelas a mano:

![Recorrido: abrir Sincronizar, elegir la carpeta Logs, elegir la carpeta Screenshots y ver la posición en el mapa](imagenes/conectar-carpetas.webp)

## 1. Revisa si ya está conectado

Abre la pestaña **Sincronizar** y busca **Carpetas del juego**.

![Carpetas del juego: 1, el estado; 2, la carpeta Logs; 3, la carpeta de capturas](imagenes/carpetas-del-juego.jpg)

En el estado (1) tienen que aparecer estas dos líneas:

- **Logs: Leyendo…**, con más de 0 sesiones.
- **Capturas: Vigilando…**, con una ruta que termina en `Screenshots`.

Si están las dos, pasa al [paso 4](#4-haz-la-prueba).

## 2. Elige la carpeta Logs

Aprieta **Examinar…** en *Carpeta Logs de Tarkov* (2) y elige la carpeta que se llama **`Logs`**. Está dentro de la carpeta donde instalaste el juego:

| Cómo instalaste el juego | Dónde está |
|---|---|
| Launcher de Battlestate | `<carpeta del juego>\Logs`, al lado de `EscapeFromTarkov.exe` |
| Steam | `<biblioteca de Steam>\steamapps\common\Escape from Tarkov\build\Logs` |

**¿No recuerdas dónde lo instalaste?**
- En Steam: clic derecho en el juego → **Administrar** → **Ver archivos locales**. Entra a `build` y ahí está `Logs`.
- Con el launcher: busca `EscapeFromTarkov.exe` en el Explorador de archivos, clic derecho → **Abrir la ubicación del archivo**. `Logs` está en esa misma carpeta.

Elige `Logs`, no la carpeta del juego ni una de las que hay adentro con nombre `log_…`.

## 3. Elige la carpeta de capturas

Aprieta **Examinar…** en *Carpeta de capturas* (3) y elige la carpeta **`Screenshots`**. El juego la guarda en tus Documentos:

`Documentos\Escape From Tarkov\Screenshots`

**¿Moviste tus Documentos a otro disco o a OneDrive?** Aprieta <kbd>Windows</kbd> + <kbd>R</kbd>, escribe `shell:Personal` y acepta. Se abre tu carpeta Documentos, esté donde esté. Adentro busca `Escape From Tarkov` y luego `Screenshots`.

**¿No existe la carpeta?** Saca una captura dentro del juego y se crea.

## 4. Haz la prueba

1. Entra a una partida.
2. Saca una captura con la tecla del juego. Es <kbd>Impr Pant</kbd>, salvo que la hayas cambiado: la ves en los ajustes del juego, en **Controles**, como **Captura de pantalla**.
3. Mira la pestaña **Mapa** de Traktov: tiene que aparecer tu posición.

Solo sirven las capturas que hace el propio juego, porque escribe tu posición en el nombre del archivo. Las de Windows (<kbd>Windows</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd>), Steam o la tarjeta gráfica no la traen.

## 5. Marca las misiones que ya tenías

Traktov marca lo que encuentra en los registros guardados en tu PC. Si reinstalaste el juego o borraste registros, faltarán misiones antiguas. Para ponerte al día:

1. En Traktov abre **Mi PMC** y busca **Detectar tus misiones activas desde una captura**.
2. En el juego abre **Personaje → Tareas** y saca una captura de la lista. Aquí sí sirve <kbd>Windows</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd>.
3. Pégala en Traktov con <kbd>Ctrl</kbd> + <kbd>V</kbd>, revisa lo detectado y aprieta **Aplicar**. Las misiones anteriores a las que tienes activas quedan completadas.

![Detectar tus misiones activas desde una captura](imagenes/detectar-misiones.jpg)

## Si algo no funciona

| Lo que ves | Qué hacer |
|---|---|
| **No encontré la carpeta Logs de Tarkov** | Elígela a mano: [paso 2](#2-elige-la-carpeta-logs) |
| **Leyendo… · 0 sesiones, 0 archivos** | Es la carpeta equivocada. Tiene que ser `Logs`, no la del juego ni una `log_…` |
| **No existe la carpeta… Screenshots** | Saca una captura en el juego. Si sigue igual, elígela a mano: [paso 3](#3-elige-la-carpeta-de-capturas) |
| **Vigilando…**, pero no aparece tu posición | Revisa que la ruta termine en `Screenshots`, que la captura sea nueva y que la hayas sacado en la partida con la tecla del juego |
| Escribiste la ruta y no la encuentra | Escríbela sin comillas y aprieta **Guardar** |
| Moviste el juego y sigue leyendo la carpeta vieja | Elige la `Logs` nueva con **Examinar…** |
| Quieres volver a la detección automática | Borra el texto del cuadro y aprieta **Guardar** |
| Las misiones son de otro modo | Arriba a la derecha elige **PvP**, **PvP Temporada** o **PvE**: cada uno lleva su propio avance |

¿Sigue sin conectar? Escríbenos con el botón **Sugerencias** de la app y copia las líneas del estado (1). El mensaje es público: si la ruta muestra tu nombre de usuario de Windows, bórralo antes.
