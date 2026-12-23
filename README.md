# Traktov

**Saca una captura en la partida y mira dónde estás, qué te falta y por dónde salir.**

Compañero en español para Escape from Tarkov, para Windows. Es gratis, con todas sus funciones.

**[⬇ Descargar la última versión](../../releases/latest)** · [¿Es seguro?](#es-seguro) · [Instalación](#instalación) · [Preguntas](#preguntas-frecuentes) · [English](#english)

![Arriba, una captura de la partida en Customs; abajo, el mapa con esa misma posición y la ruta por las misiones](imagenes/ubicacion-y-ruta.jpg)

## Qué hace

### Te ubica y te arma la ruta
Con cada captura que sacas en la partida, el mapa muestra en qué zona estás y qué objetivo te queda más cerca. Eliges tus misiones y una salida, y dibuja el camino que las une, con más cobertura o por lo más corto.

### Muestra los edificios por dentro
Los mapas 3D se abren piso por piso, con los sótanos y túneles incluidos.

![Los túneles de Reserve en 3D: a la izquierda, el sótano completo; a la derecha, la ruta que baja hasta la salida](imagenes/sotanos-3d.jpg)

### Junta todo en un solo mapa
Los 13 mapas están dibujados piso por piso, con muros, puertas y escaleras. Encima van objetivos, llaves y las puertas que abren, salidas, tránsitos y documentos. Al lado tienes la lista de **qué llevar** según tus misiones activas.

![Mapa de Customs con la leyenda, los pisos y la lista de qué llevar](imagenes/mapa.jpg)

### Te dice cuánto vale lo que encuentras
Activa el lector de precios, pasa el mouse sobre un ítem en la partida y verás cuánto pagan en el mercado, qué comerciante da más y cuánto rinde por casilla. También te avisa si lo necesitas para una misión o el refugio. Puedes verlo en una ventana chica encima del juego, en el segundo monitor o en el celular.

![Ficha de la Tarjeta gráfica: aviso de guardarla, precio de mercado, mejor comerciante y valor por casilla; al lado, la ventana chica con los mismos precios](imagenes/precios.jpg)

### Usa el celular como mapa
Aprieta **Celular** en la pestaña Mapa y escanea el código QR. El teléfono, conectado a la misma red Wi-Fi, muestra tu posición y se actualiza con cada captura, sin salir del juego. No se instala nada y solo entra quien tenga el código.

![Dos celulares: uno con el mapa y la posición del jugador, otro con el precio del último ítem](imagenes/celular.jpg)

### Lleva la cuenta de tus misiones
Lee los registros del juego y marca tu avance solo. Incluye los capítulos de Historia, con fotos de cada lugar.

![Lista de misiones por comerciante](imagenes/misiones.jpg)

### Planifica tu refugio
Muestra qué necesita cada módulo, qué ítems guardar y para qué sirve cada cosa.

![Mapa de módulos del refugio](imagenes/refugio.jpg)

## ¿Es seguro?

- **Lo que lee:** los registros de texto y las capturas de pantalla que el juego guarda en tu disco.
- **Lo que no hace:** no lee la memoria del juego, no intercepta su red, no modifica sus archivos y no simula teclas ni clics.
- **Lo que es opcional:** el lector de precios parte apagado. Si lo activas, mira una imagen de tu pantalla, y su ventana de precios puede quedar encima del juego.
- **Tus datos:** el progreso se guarda en tu PC, en `%LOCALAPPDATA%\Traktov`. No hay cuentas ni se envía a ningún servidor. La app se conecta a internet para bajar datos del juego de los sitios que aparecen en los créditos.

Battlestate Games no revisa ni aprueba este programa. Ningún programa externo puede garantizar que no habrá consecuencias en tu cuenta: úsalo bajo tu criterio.

## Instalación

Necesitas Windows 10 u 11 de 64 bits.

1. Baja `Traktov.zip` desde [Descargas](../../releases/latest) y descomprímelo donde quieras.
2. Abre `Traktov.exe`.
3. En **Sincronizar**, revisa que haya encontrado las carpetas del juego. Si no, elígelas con **Examinar**.

**Mapas 3D (opcional, cerca de 870 MB):** baja `mapas-3d.zip` y descomprímelo en la misma carpeta de `Traktov.exe`. Tiene que quedar `mapa3d\datos` al lado del programa. Cada mapa es una carpeta: puedes borrar los que no uses y todo lo demás sigue igual.

**Avisos que puede mostrar Windows**
- *«Windows protegió su PC»*: aparece porque el programa no tiene firma digital, que es de pago. Si lo bajaste de esta página, elige **Más información** y luego **Ejecutar de todas formas**. En cada versión publicamos la huella SHA-256 para que compruebes que el archivo es el original.
- *Permiso de red (Firewall)*: solo hace falta para ver el mapa en el celular. Si no lo vas a usar, puedes cancelarlo.

## Preguntas frecuentes

**¿Cuesta algo?** No. Todas las funciones son gratis.

**¿Cómo saco la captura?** Con la tecla de captura del propio juego. El archivo que guarda trae tu posición, y de ahí la lee el mapa.

**No aparece mi posición.** Revisa en **Sincronizar** que la carpeta de capturas sea la que usa el juego.

**¿Sirve para PvE?** Sí. Arriba a la derecha eliges el modo.

**¿Cómo actualizo?** Cierra Traktov y reemplaza `Traktov.exe` por el nuevo. Tu progreso no se pierde.

## Armarlo desde el código

En Windows, con Python 3.12: crea el entorno `.venv` como indica `build.bat` y ejecútalo. El resultado queda en `dist\Traktov.exe`.

## Créditos y aviso

Proyecto hecho por fans, sin relación con Battlestate Games ni respaldo de ellos. Escape from Tarkov y su contenido, incluidos los modelos de los mapas 3D, pertenecen a Battlestate Games Limited.

- Datos, íconos y nombres de lugares: [tarkov.dev](https://tarkov.dev). Sus [mapas](https://github.com/the-hideout/tarkov-dev-svg-maps), que la app usa solo si le falta el propio, tienen licencia CC BY-NC-SA 4.0.
- Historia y fotos de referencia: [wiki de Escape from Tarkov](https://escapefromtarkov.fandom.com), con licencia CC BY-NC-SA.
- Documentos de temporada: [tarkovdocsmap.com](https://tarkovdocsmap.com).
- Programas incluidos: Leaflet, three.js y QRCode.js.

## English

**Traktov** is a free, fan-made companion app for Escape from Tarkov on Windows. The interface is in Spanish only.

Take an in-game screenshot and the map shows where you are and draws a route through your quests to an extract. It also has 3D maps you can open floor by floor, automatic quest tracking from the game logs, and hideout and item needs.

**Item prices:** hover an item in game and see its market price, best trader and value per slot, plus a note if a quest or your hideout needs it. **Phone map:** scan a QR code and your phone shows the live map over your local Wi-Fi, with nothing to install.

It only reads the log files and screenshots the game saves on your disk. An optional price scanner, off by default, looks at an image of your screen. It never reads game memory, changes game files or simulates input. Not affiliated with or endorsed by Battlestate Games. Use it at your own discretion.
