// Misiones que tarkov.dev todavía no trae: las de cada temporada (con su número: solo salen en la que está abierta), las nuevas del
// conductor del BTR en Lighthouse y las del rework de Lighthouse (To the Light, Make Amends, Skier). Datos de la wiki oficial (escapefromtarkov.fandom.com, CC BY-SA);
// los puntos se ubicaron a partir de los mapas de sus guías. Los nombres en español son traducción propia
// (salvo "Marcha Atrás" y "Reseña Honesta", tomados del juego).
// Cuando tarkov.dev agregue una de estas misiones (mismo nombre en inglés), se usa la suya y esta se omite.
window.TT = window.TT || {};

TT.extraquests = (() => {
  const WIKI = 'https://escapefromtarkov.fandom.com/wiki/';
  // t: tipo de objetivo (define el ícono) · at: [[mapa, [x, y, z]], …] (y null = planta principal)
  const Q = [
    // Misiones de diciembre de 2026 que tarkov.dev no trae, con el ID del juego.
    {
      en: 'No One Walks Away from This Business', es: 'Nadie Abandona Este Negocio', trader: 'ragman', allModes: true, juego: '6afff81825e7cd0e1237ed7f', ll: { ragman: 2 }, exp: 10000,
      obj: [
        { t: 'mark', es: 'Marca la salida Trailer Park con una baliza MS2000, en Customs', at: [['customs', [-316.05, -1.72, -233.13]]] },
        { t: 'mark', es: 'Marca la salida Road to Customs con una baliza MS2000, en Shoreline', at: [['shoreline', [-859.05, -42.07, 0.49]]] },
        { t: 'findQuestItem', es: 'Encuentra el maletín de Ragman en la cabaña este cerrada de Shoreline, en el suelo del salón (hace falta la llave Cottage back door key)', at: [['shoreline', [102.53, -47.26, 102.73]]] },
        { t: 'giveQuestItem', es: 'Entrega el maletín' },
        { t: 'shoot', es: 'Elimina a 10 Scavs en Shoreline', n: 10, maps: ['shoreline'] },
      ],
    },
    {
      en: 'Christmas Dinner', es: 'Cena de Navidad', pagina: 'Christmas Dinner (2026)', trader: 'prapor', allModes: true, juego: '6b23950e626dbe7e720e00a7', exp: 10000,
      obj: [
        { t: 'giveItem', es: "Entrega encontrado en incursión: Salchicha de res Salty Dog", item: '635a758bfefc88a93f021b8a', n: 5, fir: true },
        { t: 'giveItem', es: "Entrega encontrado en incursión: Lata de guisantes verdes", item: '57347d692459774491567cf1', n: 5, fir: true },
        { t: 'giveItem', es: "Entrega encontrado en incursión: Tarro de mayonesa DevilDog", item: '5bc9b156d4351e00367fbce9', n: 5, fir: true },
        { t: 'giveItem', es: "Entrega encontrado en incursión: Botella de vodka Tarkovskaya", item: '5d40407c86f774318526545a', n: 1, fir: true },
        { t: 'giveItem', es: "Entrega encontrado en incursión: Botella de whisky Dan Jackiel", item: '5d403f9186f7743cac3f229b', n: 1, fir: true },
        { t: 'giveItem', es: "Entrega encontrado en incursión: Frasco de pepinillos", item: '67586af7036d7f3da60c3612', n: 3, fir: true },
      ],
    },
    // Temporada 2: UNTAR Control. Nombres en español de traducción propia; los puntos salen de las escenas del juego.
    {
      en: 'Peace Begins with Me', es: 'La Paz Empieza Conmigo', trader: 'peacekeeper', temporada: 2, exp: 8000,
      obj: [
        { t: 'shoot', es: 'Elimina a 5 Scavs en Ground Zero, Interchange, Streets of Tarkov, Customs, Woods, Shoreline o Lighthouse', n: 5, maps: ['ground-zero', 'interchange', 'streets-of-tarkov', 'customs', 'woods', 'shoreline', 'lighthouse'] },
        { t: 'other', es: 'No ataques a los oficiales de la UNTAR' },
      ],
    },
    {
      en: 'Lay the Cable', es: 'Tender el Cable', trader: 'peacekeeper', temporada: 2, prev: ['Peace Begins with Me'], exp: 13000,
      obj: [
        { t: 'plantItem', es: 'Esconde un objeto de electrónica o de energía en las mesas junto al camión Ural del tránsito a Customs, en Interchange (sirve una bombilla, un manojo de cables o una pila AA, por ejemplo)', at: [['interchange', [289.8, 22.5, 413.6]]] },
        { t: 'plantItem', es: 'Esconde un objeto de electrónica o de energía en el almacén del campamento de la UNTAR al sur del centro comercial ULTRA, en Interchange (sirve una bombilla, un manojo de cables o una pila AA, por ejemplo)', at: [['interchange', [-139.98, 22.8, 244.9]]] },
        { t: 'plantItem', es: 'Esconde un objeto de electrónica o de energía en la salida del puesto de control de la ONU, en Customs (sirve una bombilla, un manojo de cables o una pila AA, por ejemplo)', at: [['customs', [-308.34, 0.71, -70.18]]] },
        { t: 'plantItem', es: 'Esconde un objeto de electrónica o de energía en la caseta del puesto de observación de la UNTAR, sobre la gasolinera nueva, en Customs (sirve una bombilla, un manojo de cables o una pila AA, por ejemplo)', at: [['customs', [502.04, 16.27, 92.14]]] },
        { t: 'other', es: 'No ataques a los oficiales de la UNTAR' },
      ],
    },
    {
      en: 'Rerouting...', es: 'Cambio de Ruta...', trader: 'peacekeeper', map: 'woods', temporada: 2, prev: ['Lay the Cable'], exp: 14000,
      obj: [
        { t: 'findQuestItem', any: true, es: 'Localiza y obtén los informes de inteligencia de la unidad móvil de la UNTAR en Woods (en las dos camionetas blancas de la ONU junto al Búnker Scav, al norte: mira el suelo alrededor, los asientos y los maleteros)', at: [['woods', [212.7, 25.6, -703.5]], ['woods', [211.6, 25.6, -711.7]]] },
        { t: 'giveQuestItem', es: 'Entrega los informes' },
        { t: 'shoot', es: 'Elimina a 10 objetivos cualquiera en Woods', n: 10, maps: ['woods'] },
        { t: 'other', es: 'No ataques a los oficiales de la UNTAR' },
      ],
    },
    {
      en: 'Decapitate the Hydra', es: 'Decapitar a la Hidra', trader: 'peacekeeper', temporada: 2, prev: ['Rerouting...'], exp: 35000,
      obj: [{ t: 'shoot', es: 'Localiza y neutraliza a 3 jefes cualquiera', n: 3 }],
    },
    {
      en: 'In and Out (UNTAR Control)', es: 'Entrar y Salir', trader: 'peacekeeper', map: 'reserve', temporada: 2, prev: ['Rerouting...'], exp: 35000,
      obj: [
        { t: 'plantItem', any: true, items: ['5d80cb3886f77440556dbf09', '5d95d6fa86f77424484aa5e9'], es: 'Esconde una llave RB-PSP1 o RB-PSP2 en los casilleros entre los almacenes PSP, en el búnker de Reserve', at: [['reserve', [86.3, -11.5, -118.5]], ['reserve', [89.1, -11.5, -106.9]]] },
        { t: 'plantItem', items: ['5d80cb5686f77440545d1286', '5d95d6be86f77424444eb3a7'], es: 'Esconde una llave RB-PSV1 o RB-PSV2 en el montacargas amarillo cerca del almacén PSV2, en el búnker de Reserve', at: [['reserve', [43.0, -11.5, -132.2]]] },
        { t: 'extract', es: 'Sobrevive y extrae de Reserve por la Salida a Woods (la del campo de minas, no el tránsito; pide encontrar en esa misma incursión el mapa del campo de minas)', at: [['reserve', [36.5, -6.0, -221.6]]] },
      ],
    },
    {
      en: 'Full Disclosure', es: 'Revelación Total', trader: 'peacekeeper', temporada: 2, prev: ['Decapitate the Hydra'], exp: 35000,
      obj: [
        { t: 'giveItem', es: 'Entrega 10 armas de Scav encontradas en incursión (que no sean de la UNTAR)', n: 10, fir: true },
        { t: 'giveItem', es: 'Entrega 10 chalecos antibalas de Scav encontrados en incursión (que no sean de la UNTAR)', n: 10, fir: true },
        { t: 'giveItem', es: 'Entrega 10 mochilas de Scav encontradas en incursión (que no sean de la UNTAR)', n: 10, fir: true },
        { t: 'giveItem', es: 'Entrega 10 chalecos tácticos o portaplacas de Scav encontrados en incursión (que no sean de la UNTAR)', n: 10, fir: true },
        { t: 'giveItem', es: 'Entrega 10 máscaras encontradas en incursión', n: 10, fir: true },
      ],
    },
    // Búnker End of the Line (parche 1.4.0.0), en todos los modos. Nombres en español de traducción propia.
    {
      en: 'The Guiding Hand - Failed Retreat', es: 'La Mano que Guía - Retirada Fallida', trader: 'jaeger', map: 'reserve', allModes: true, juego: '6afff81825e7cd0e1237ebb5', ll: { jaeger: 2 }, exp: 28000,
      obj: [
        { t: 'visit', es: 'Investiga la zona del tránsito a Woods en Reserve', at: [['reserve', [214.5, -5.6, -202.5]]] },
        { t: 'visit', es: 'Investiga el primer barracón de guardia en Reserve', at: [['reserve', [158.05, -5.46, -235.64]]] },
        { t: 'visit', es: 'Investiga el segundo barracón de guardia en Reserve', at: [['reserve', [192.86, -5.46, -217.3]]] },
      ],
    },
    {
      en: 'The Guiding Hand - Trails', es: 'La Mano que Guía - Rastros', trader: 'jaeger', allModes: true, juego: '6afff81825e7cd0e1237ebbb', prev: ['The Guiding Hand - Failed Retreat'], exp: 28000,
      obj: [
        { t: 'findQuestItem', es: 'Encuentra la nota en el tránsito a Shoreline, en Lighthouse (sobre un cuerpo)', at: [['lighthouse', [-338.35, 17.54, -165.53]]] },
        { t: 'findQuestItem', es: 'Encuentra la nota en el tránsito a Lighthouse, en Woods (sobre un cuerpo)', at: [['woods', [496.04, -16.73, 348.29]]] },
        { t: 'findQuestItem', es: 'Encuentra la nota en el tránsito a Reserve, en Customs (sobre un cuerpo)', at: [['customs', [650.64, 1.59, 124.94]]] },
      ],
    },
    {
      en: "The Guiding Hand - In Beast's Skin", es: 'La Mano que Guía - En la Piel de la Bestia', trader: 'jaeger', allModes: true, prev: ['The Guiding Hand - Trails'], exp: 0,
      incluye: ['The Guiding Hand - The Mark', 'The Guiding Hand - Blind Ones', 'The Guiding Hand - Master of The Dark'],
      obj: [{ t: 'other', es: 'Completa las tres pruebas: La Marca, Los Ciegos y Señor de la Oscuridad' }],
    },
    {
      en: 'The Guiding Hand - The Mark', es: 'La Mano que Guía - La Marca', trader: 'jaeger', allModes: true, prev: ['The Guiding Hand - Trails'], exp: 28000,
      obj: [
        { t: 'plantItem', es: "Esconde un cuchillo del asesino (Killer's knife) en los sacos de arena junto a la salida Mountain Pass en Lighthouse", at: [['lighthouse', [-169.47, 31.27, -68.94]]] },
        { t: 'plantItem', es: "Esconde un cuchillo del asesino (Killer's knife) en la caja roja de arena junto a la salida Cliff Descent en Reserve", at: [['reserve', [-2.3, 19.15, 199.6]]] },
        { t: 'plantItem', es: "Esconde un cuchillo del asesino (Killer's knife) en el abeto junto a la salida Climber's Trail en Shoreline", at: [['shoreline', [-177.1, -10.17, -367.06]]] },
      ],
    },
    {
      en: 'The Guiding Hand - Blind Ones', es: 'La Mano que Guía - Los Ciegos', trader: 'jaeger', allModes: true, prev: ['The Guiding Hand - Trails'], exp: 28000,
      obj: [{ t: 'shoot', es: 'Elimina a 2 operadores PMC sin morir en Woods, Lighthouse o Reserve', n: 2, maps: ['woods', 'lighthouse', 'reserve'] }],
    },
    {
      en: 'The Guiding Hand - Master of The Dark', es: 'La Mano que Guía - Señor de la Oscuridad', trader: 'jaeger', allModes: true, prev: ['The Guiding Hand - Trails'], exp: 28000,
      obj: [
        { t: 'shoot', es: 'Elimina a 3 objetivos cualquiera entre las 22:00 y las 06:00 en Woods', n: 3, maps: ['woods'] },
        { t: 'shoot', es: 'Elimina a 3 objetivos cualquiera entre las 22:00 y las 06:00 en Interchange', n: 3, maps: ['interchange'] },
        { t: 'shoot', es: 'Elimina a 3 objetivos cualquiera entre las 22:00 y las 06:00 en Lighthouse', n: 3, maps: ['lighthouse'] },
        { t: 'shoot', es: 'Elimina a 3 objetivos cualquiera entre las 22:00 y las 06:00 en Customs', n: 3, maps: ['customs'] },
      ],
    },
    {
      en: 'The Guiding Hand - Invitation', es: 'La Mano que Guía - Invitación', trader: 'jaeger', allModes: true, prev: ["The Guiding Hand - In Beast's Skin"], exp: 65000,
      obj: [
        { t: 'extract', es: 'Usa el tránsito de Woods a End of the Line', at: [['woods', [-268.23, 7.99, -411.44]], ['woods', [-156.91, 52.81, -271.65]]] },
        { t: 'visit', es: 'Sigue los símbolos en End of the Line hasta el cuarto pequeño bajo la sala de control de la estación', at: [['end-of-the-line', [88.5, -20.58, 6.35]]] },
        { t: 'findQuestItem', es: 'Encuentra el último mensaje en End of the Line: en ese mismo cuarto, sobre un palé', at: [['end-of-the-line', [89.27, -21.67, 8.43]]] },
        { t: 'visit', opt: true, es: 'Investiga el lugar de los prisioneros en End of the Line', at: [['end-of-the-line', [15.81, 11.02, 23.5]]] },
        { t: 'visit', opt: true, es: 'Investiga la sala de Povodyr en End of the Line', at: [['end-of-the-line', [21.4, 18.88, -10.15]]] },
        { t: 'findQuestItem', es: 'Localiza y obtén el informe de Rostekhnadzor en End of the Line: sala de control de la estación, bajo una mesa volcada', at: [['end-of-the-line', [58.26, -12.28, -2.55]]] },
        { t: 'findQuestItem', opt: true, es: 'Localiza y obtén el mapa del túnel que permite entrar directo al búnker', maps: ['end-of-the-line'] },
        { t: 'giveQuestItem', es: 'Entrega el informe' },
        { t: 'findQuestItem', es: 'Localiza y obtén los datos internos de TerraGroup en End of the Line: sala de control de la estación', at: [['end-of-the-line', [61.93, -11.02, -2.39]]] },
        { t: 'giveQuestItem', es: 'Entrega los datos' },
      ],
    },
    {
      en: 'Junction Station', es: 'Estación de Empalme', trader: 'ragman', map: 'end-of-the-line', allModes: true, prev: ['The Guiding Hand - Invitation'], exp: 28000,
      obj: [
        { t: 'findItem', es: 'Encuentra en incursión las facturas del centro logístico NODE-3, en End of the Line: abajo, sobre una locomotora junto a la escalera que sube al laboratorio', maps: ['end-of-the-line'] },
        { t: 'giveItem', es: 'Entrega las facturas encontradas' },
      ],
    },
    // Misiones que siguen a «Invitation» en End of the Line, y las dos últimas de la temporada 2 (wiki, 02-01-2027). Los puntos salen de las escenas del juego.
    {
      en: 'The Guiding Hand - Price of Scientific Discovery', es: 'La Mano que Guía - El Precio del Descubrimiento Científico', trader: 'prapor', map: 'end-of-the-line', allModes: true, prev: ['The Guiding Hand - Invitation'], exp: 65000,
      obj: [
        { t: 'shoot', n: 5, maps: ['end-of-the-line'], es: 'Elimina a 5 seguidores de Povodyr' },
        { t: 'visit', at: [['end-of-the-line', [12.5, 6.11, 32.1]]], es: 'Registra el vestíbulo del laboratorio en End of the Line (G1, en el centro)' },
        { t: 'visit', at: [['end-of-the-line', [16.98, 6.99, 10.73]]], es: 'Registra el puesto de control del laboratorio en End of the Line (T1)' },
        { t: 'visit', at: [['end-of-the-line', [-44.17, 7.13, 55.12]]], es: 'Registra el quirófano del laboratorio en End of the Line (R8)' },
        { t: 'findQuestItem', at: [['end-of-the-line', [-45.3, 5.33, 52.73]]], es: 'Localiza y obtén una pista sobre dónde pueden estar los documentos (quirófano R8, en la mano del científico muerto)' },
        { t: 'giveQuestItem', es: 'Entrega la pista encontrada' },
      ],
    },
    {
      en: 'Break the Leash', es: 'Romper la Correa', trader: 'jaeger', map: 'end-of-the-line', allModes: true, prev: ['The Guiding Hand - Price of Scientific Discovery'], exp: 65000,
      obj: [
        { t: 'shoot', n: 1, maps: ['end-of-the-line'], es: 'Localiza y neutraliza a Povodyr' },
      ],
    },
    {
      en: 'No Knock Entry', es: 'Entrada Sin Llamar', trader: 'jaeger', map: 'end-of-the-line', allModes: true, prev: ['Break the Leash'], exp: 65000,
      obj: [
        { t: 'extract', at: [['end-of-the-line', [7.13, 26.49, 18.31]]], es: 'Sobrevive y extrae de End of the Line por Povodyr\'s Path (hace falta el mapa de Povodyr, que solo lleva él)' },
      ],
    },
    {
      en: 'Clear Your Head', es: 'Despeja la Mente', trader: 'prapor', map: 'end-of-the-line', allModes: true, prev: ['The Guiding Hand - Price of Scientific Discovery'], exp: 28000,
      obj: [
        { t: 'shoot', n: 10, maps: ['end-of-the-line'], es: 'Elimina a 10 seguidores de Povodyr con ametralladoras ligeras en End of the Line' },
      ],
    },
    {
      en: 'Risk Management', es: 'Gestión de Riesgos', trader: 'peacekeeper', map: 'end-of-the-line', allModes: true, prev: ['The Guiding Hand - Invitation'], exp: 28000,
      obj: [
        { t: 'findItem', n: 2, fir: true, maps: ['end-of-the-line'], es: 'Encuentra en incursión: 2 servidores del centro NODE-3 (sala de servidores P1, taller P4, sala de reuniones P3, puesto T1, armería T2, o el armario entre B3 y R8)' },
        { t: 'giveItem', n: 2, fir: true, es: 'Entrega los objetos encontrados' },
      ],
    },
    {
      en: 'Suspicious Med History', es: 'Historial Médico Sospechoso', trader: 'therapist', map: 'end-of-the-line', allModes: true, prev: ['The Guiding Hand - Invitation'], exp: 28000,
      obj: [
        { t: 'giveItem', n: 6, fir: true, maps: ['end-of-the-line'], es: 'Entrega encontrado en incursión: 6 historiales médicos del NODE-3 (planta médica de End of the Line: Duty Room, Procedural, Ward y Operating Room)' },
      ],
    },
    {
      en: 'Strategic Reserve - Reconnaissance', es: 'Reserva Estratégica - Reconocimiento', trader: 'prapor', map: 'end-of-the-line', allModes: true, prev: ['The Guiding Hand - Invitation'], exp: 28000,
      obj: [
        { t: 'findItem', n: 3, fir: true, item: '6b0845d2e75ad38c4d093c41', maps: ['end-of-the-line'], es: 'Encuentra en incursión: 3 mapas del túnel (sala de control de la estación, y sobre palés, cajas, el remolque y la carretilla de la zona de trenes)' },
        { t: 'giveItem', n: 3, fir: true, item: '6b0845d2e75ad38c4d093c41', es: 'Entrega los objetos encontrados' },
      ],
    },
    {
      en: 'Strategic Reserve - Bunker', es: 'Reserva Estratégica - Búnker', trader: 'prapor', map: 'end-of-the-line', allModes: true, prev: ['Strategic Reserve - Reconnaissance'], exp: 28000,
      obj: [
        { t: 'visit', at: [['end-of-the-line', [-57.0, -24.3, 210.75]]], es: 'Inspecciona el puesto de control de la RUAF en End of the Line' },
        { t: 'findQuestItem', at: [['end-of-the-line', [-51.81, -16.68, 208.65]]], es: 'Localiza y obtén el informe de la guarnición que lleva al RSC-1 (torre de la guarnición, en la mesa)' },
        { t: 'giveQuestItem', es: 'Entrega el objeto encontrado' },
      ],
    },
    {
      en: 'Strategic Reserve - Securing the Perimeter', es: 'Reserva Estratégica - Asegurar el Perímetro', trader: 'prapor', map: 'end-of-the-line', allModes: true, prev: ['Strategic Reserve - Bunker'], exp: 65000,
      obj: [
        { t: 'shoot', n: 10, maps: ['end-of-the-line'], es: 'Elimina a 10 PMC en End of the Line' },
      ],
    },
    {
      en: 'Strategic Reserve - Comms Check', es: 'Reserva Estratégica - Prueba de Comunicaciones', trader: 'prapor', map: 'end-of-the-line', allModes: true, prev: ['Strategic Reserve - Securing the Perimeter'], exp: 28000,
      obj: [
        { t: 'plantItem', at: [['end-of-the-line', [55.6, -11.3, 3.05]]], es: 'Instala un repetidor de radio en la sala de control en End of the Line' },
        { t: 'plantItem', at: [['end-of-the-line', [25.4, 6.34, 15.0]]], es: 'Instala un repetidor de radio en el almacén junto al puesto de control del laboratorio en End of the Line' },
        { t: 'plantItem', at: [['end-of-the-line', [12.75, 18.47, 12.6]]], es: 'Instala un repetidor de radio en la Duty Room de la unidad médica en End of the Line' },
      ],
    },
    {
      en: 'Vanguard', es: 'Vanguardia', trader: 'peacekeeper', temporada: 2, prev: ['Full Disclosure'], exp: 35000,
      obj: [
        { t: 'shoot', n: 10, maps: ['interchange', 'streets-of-tarkov'], es: 'Elimina a 10 Scavs en Interchange o Streets of Tarkov' },
        { t: 'shoot', n: 7, maps: ['customs'], es: 'Elimina a 7 Scavs en Customs' },
        { t: 'shoot', n: 7, maps: ['shoreline'], es: 'Elimina a 7 Scavs en Shoreline' },
      ],
    },
    {
      en: 'Radio Silence', es: 'Silencio de Radio', trader: 'peacekeeper', temporada: 2, prev: ['Vanguard'], exp: 40000,
      obj: [
        { t: 'plantItem', maps: ['streets-of-tarkov'], es: 'Instala un inhibidor de señal en el punto marcado por GPS cerca del complejo Cardinal en Streets of Tarkov' },
        { t: 'plantItem', maps: ['streets-of-tarkov'], es: 'Instala un inhibidor de señal en el punto marcado por GPS en la calle Razvedchikov en Streets of Tarkov' },
        { t: 'plantItem', maps: ['interchange'], es: 'Instala un inhibidor de señal en el punto marcado por GPS dentro del centro comercial ULTRA en Interchange (unidad médica: hace falta la EMERCOM medical unit key)' },
        { t: 'plantItem', maps: ['customs'], es: 'Instala un inhibidor de señal en el punto marcado por GPS cerca de la carretera en Customs' },
        { t: 'plantItem', maps: ['customs'], es: 'Instala un inhibidor de señal en el punto marcado por GPS cerca del laboratorio médico en Customs' },
      ],
    },
    // Temporada 1: KORD BREACH (terminó el 07-12-2026): sin «temporada» ni «allModes». Ya no se muestran.
    {
      en: 'Uninvited Guests - Part 1', es: 'Invitados Indeseados - Parte 1', trader: 'prapor', map: 'shoreline', prev: ['Tour'], ll: { prapor: 2 }, exp: 6000,
      obj: [
        { t: 'findQuestItem', es: 'Localiza y obtén el estuche con equipo militar (aparece en uno de los 3 lugares)', at: [['shoreline', [-672, null, 88.5]], ['shoreline', [-478.4, null, 225.7]], ['shoreline', [-201.2, null, 175.1]]] },
        { t: 'visit', opt: true, es: 'Investiga la caseta junto a la torre Sordi en Shoreline', at: [['shoreline', [-672, null, 88.5]]] },
        { t: 'visit', opt: true, es: 'Investiga el segundo piso de la estación meteorológica en Shoreline', at: [['shoreline', [-478.4, null, 225.7]]] },
        { t: 'visit', opt: true, es: 'Investiga la central hidroeléctrica en Shoreline (junto a la puerta del almacén de la central)', at: [['shoreline', [-201.2, null, 175.1]]] },
        { t: 'giveQuestItem', es: 'Lleva el estuche con equipo militar al conductor del BTR' },
      ],
    },
    {
      en: 'Uninvited Guests - Part 2', es: 'Invitados Indeseados - Parte 2', trader: 'btr-driver', map: 'shoreline', prev: ['Uninvited Guests - Part 1'], exp: 5000,
      obj: [{ t: 'giveQuestItem', es: 'Consigue y entrega el estuche con equipo militar (hay que extraer con él)' }],
    },
    {
      en: 'Unanswered Calls', es: 'Llamadas Sin Respuesta', trader: 'therapist', map: 'ground-zero', prev: ['Uninvited Guests - Part 1'], exp: 11000,
      obj: [
        { t: 'plantQuestItem', es: 'Esconde la carta de Therapist en el mostrador de recepción del segundo piso de la oficina de TerraGroup en Ground Zero (en una sola incursión)', at: [['ground-zero', [-51, 29, -0.3]]] },
        { t: 'extract', es: 'Extrae por las Escaleras del Sótano Nakatani o por el Punto de Control EMERCOM (en una sola incursión)', at: [['ground-zero', [-16.12, 14.76, 335.06]], ['ground-zero', [151.63, 24.66, -97.46]]] },
      ],
    },
    {
      en: 'Cast the Net', es: 'Echar la Red', trader: 'prapor', prev: ['Uninvited Guests - Part 2'], exp: 11000,
      obj: [
        { t: 'plantItem', es: 'Instala una Cámara WI-FI en el camión Ural junto a la central hidroeléctrica en Shoreline', at: [['shoreline', [-152.5, null, 128.4]]] },
        { t: 'plantItem', es: 'Instala una Cámara WI-FI en la excavadora del arroyo cerca de la base de los contrabandistas en Shoreline', at: [['shoreline', [-556.2, null, -200.4]]] },
        { t: 'plantItem', es: 'Instala una Cámara WI-FI en el camión hormigonera junto a la grúa colapsada en Streets of Tarkov', at: [['streets-of-tarkov', [192.6, null, 263.7]]] },
        { t: 'plantItem', es: 'Instala una Cámara WI-FI en el baño químico frente al cine Rodina en Streets of Tarkov', at: [['streets-of-tarkov', [-53.2, null, 383.5]]] },
        { t: 'plantItem', es: 'Instala una Cámara WI-FI en la cabina del camión de carga junto a la Avenida Mira en Ground Zero (rampa hacia el tránsito a Streets)', at: [['ground-zero', [113.5, null, 87.3]]] },
        { t: 'plantItem', es: 'Instala una Cámara WI-FI dentro del bus amarillo del túnel subterráneo en Ground Zero', at: [['ground-zero', [78.4, 12, 122]]] },
      ],
    },
    {
      en: 'Know Your Enemy', es: 'Conoce a Tu Enemigo', trader: 'prapor', prev: ['Cast the Net'], exp: 11000,
      obj: [{ t: 'giveItem', es: 'Entrega 5 chalecos portaplacas de Black Division (cualquier modelo)' }],
    },
    {
      en: 'Reverse Gear', es: 'Marcha Atrás', trader: 'prapor', prev: ['Know Your Enemy'], exp: 11000,
      obj: [
        { t: 'findQuestItem', es: 'Localiza y obtén la Cámara WI-FI del camión Ural junto a la central hidroeléctrica en Shoreline (parachoques trasero, lado izquierdo)', at: [['shoreline', [-152.5, null, 128.4]]] },
        { t: 'findQuestItem', es: 'Localiza y obtén la Cámara WI-FI de la excavadora del arroyo cerca de la base de los contrabandistas en Shoreline (oruga izquierda)', at: [['shoreline', [-556.2, null, -200.4]]] },
        { t: 'findQuestItem', es: 'Localiza y obtén la Cámara WI-FI del camión hormigonera junto a la grúa colapsada en Streets of Tarkov (rueda trasera izquierda)', at: [['streets-of-tarkov', [192.6, null, 263.7]]] },
        { t: 'findQuestItem', es: 'Localiza y obtén la Cámara WI-FI del baño químico frente al cine Rodina en Streets of Tarkov', at: [['streets-of-tarkov', [-53.2, null, 383.5]]] },
        { t: 'findQuestItem', es: 'Localiza y obtén la Cámara WI-FI de la cabina del camión de carga junto a la Avenida Mira en Ground Zero (sobre el tanque de combustible)', at: [['ground-zero', [113.5, null, 87.3]]] },
        { t: 'findQuestItem', es: 'Localiza y obtén la Cámara WI-FI del bus amarillo del túnel subterráneo en Ground Zero (sobre un asiento trasero)', at: [['ground-zero', [78.4, 12, 122]]] },
        { t: 'giveQuestItem', es: 'Entrega las 6 cámaras' },
      ],
    },
    {
      en: 'Key to Understanding', es: 'La Clave para Entender', trader: 'fence', prev: ['Reverse Gear'], level: 20, exp: 30000,
      obj: [
        { t: 'findItem', es: 'Localiza y obtén las claves de cifrado de Black Division' },
        { t: 'giveItem', es: 'Entrega el objeto encontrado' },
      ],
    },
    {
      en: 'Riding the Wave', es: 'Aprovechando la Ola', trader: 'ragman', prev: ['Reverse Gear'], exp: 30000,
      obj: [{ t: 'giveItem', es: 'Entrega, encontrados en incursión: los 4 portaplacas de Black Division (Siege-R, LV-119 V1 y V2, FCPC V5), mochilas Tasmanian Tiger MP45 Plus (MultiCam Black) y Mystery Ranch 2 Day (Black), NICE Frame Load Sling, máscara Avon M53A1, respirador Ops-Core SOTR y gafas Gatorz Specter' }],
    },
    {
      en: "What's in the Bag?", es: '¿Qué Hay en el Maletín?', trader: 'fence', prev: ['Key to Understanding'], exp: 30000,
      obj: [
        { t: 'findItem', es: 'Localiza y obtén el Maletín con documentos (se desbloquea 1-2 horas después de la misión anterior)' },
        { t: 'giveItem', es: 'Entrega el objeto encontrado' },
      ],
    },
    {
      en: 'Forbidden Knowledge', es: 'Conocimiento Prohibido', trader: 'fence', prev: ["What's in the Bag?"], exp: 30000,
      obj: [
        { t: 'findItem', es: 'Localiza y obtén 3 SSD de la Estación 14-4 KORD' },
        { t: 'giveItem', es: 'Entrega la información encontrada' },
      ],
    },
    {
      en: "Sheep in Wolf's Clothing", es: 'Oveja con Piel de Lobo', trader: 'fence', prev: ['Forbidden Knowledge'], exp: 30000,
      obj: [
        { t: 'shoot', es: 'Elimina 4 operadores de Black Division llevando un portaplacas de Black Division en Shoreline', maps: ['shoreline'] },
        { t: 'shoot', es: 'Elimina 4 operadores de Black Division llevando un portaplacas de Black Division en Streets of Tarkov', maps: ['streets-of-tarkov'] },
        { t: 'shoot', es: 'Elimina 4 operadores de Black Division llevando un portaplacas de Black Division en Ground Zero', maps: ['ground-zero'] },
      ],
    },
    {
      en: 'Final Stretch', es: 'Recta Final', trader: 'fence', map: 'streets-of-tarkov', prev: ["Sheep in Wolf's Clothing"], exp: 35000,
      obj: [
        { t: 'findQuestItem', es: 'Localiza y obtén la laptop del escondite de Fence en Streets of Tarkov (entra al diner para llegar al callejón; está en el ducto de ventilación)', at: [['streets-of-tarkov', [-93, null, 242.2]]] },
        { t: 'giveQuestItem', es: 'Entrega el objeto encontrado' },
      ],
    },
    {
      en: 'Consequences of Our Decisions', es: 'Consecuencias de Nuestras Decisiones', trader: 'mechanic', map: 'streets-of-tarkov', prev: ['Final Stretch@active'], exp: 35000,
      obj: [
        // Es la alternativa a Recta Final: la misma laptop, pero entregada a Mechanic (los datos se fabrican en el
        // Centro de Inteligencia nivel 1 del Refugio). Basta con terminar una de las dos.
        { t: 'other', es: 'Descifra los datos de la laptop de la instalación secreta (se fabrica en el Centro de Inteligencia nivel 1)' },
        { t: 'other', es: 'Lee los datos recuperados de la laptop de Fence' },
        { t: 'giveQuestItem', es: 'Entrega la laptop' },
      ],
    },
    {
      en: 'Desperate Assault', es: 'Asalto Desesperado', trader: 'mechanic', map: 'the-lab', prevAny: ['Final Stretch', 'Consequences of Our Decisions'], exp: 30000,
      obj: [{ t: 'shoot', es: 'Elimina 8 operadores de Black Division en The Lab', count: 8, maps: ['the-lab'] }],
    },
    {
      en: 'Stay Clear of Blast Zone', es: 'Lejos de la Zona de Explosión', trader: 'jaeger', map: 'shoreline', prev: ['Desperate Assault@active'], exp: 30000,
      obj: [
        { t: 'plantItem', es: 'Coloca un bloque de TNT TP-200 en la brecha de la valla oeste del Balneario en Shoreline', at: [['shoreline', [-107.8, null, -103.1]]] },
        { t: 'plantItem', es: 'Coloca un bloque de TNT TP-200 en la brecha de la valla norte del Balneario en Shoreline', at: [['shoreline', [-99.8, null, -61.3]]] },
        { t: 'plantItem', es: 'Coloca un bloque de TNT TP-200 en la brecha de la valla este del Balneario en Shoreline', at: [['shoreline', [-353.9, null, -86.6]]] },
      ],
    },
    {
      en: 'Break the Chain', es: 'Romper la Cadena', trader: 'mechanic', prev: ['Desperate Assault'], exp: 30000,
      obj: [
        { t: 'shoot', es: 'Destruye el transmisor de la chimenea de la fábrica junto a la construcción sin terminar en Customs', at: [['customs', [125.8, null, -135]]] },
        { t: 'shoot', es: 'Destruye el transmisor de la torre del tendido eléctrico en Customs', at: [['customs', [400.8, null, 154]]] },
        { t: 'shoot', es: 'Destruye el transmisor de la cima de la montaña en Woods', at: [['woods', [-170, null, -271.4]]] },
        { t: 'shoot', es: 'Destruye el transmisor de la torre de telefonía junto a la salida Búnker Scav en Woods', at: [['woods', [229.9, null, -725.8]]] },
      ],
    },
    {
      en: 'Digital Puzzle', es: 'Rompecabezas Digital', trader: 'mechanic', prev: ['Break the Chain'], exp: 35000,
      obj: [{ t: 'giveItem', es: 'Entrega los datos de la laptop reforzada de Black Division (la sueltan los operadores de Black Division; se descifra en el Centro de Inteligencia nivel 1)' }],
    },
    {
      en: 'Price for Information', es: 'El Precio de la Información', trader: 'lightkeeper', prev: ['Digital Puzzle'], exp: 65000,
      obj: [
        { t: 'extract', es: 'Usa el tránsito de Shoreline a Lighthouse (en una sola incursión)', at: [['shoreline', [416.78, -56.06, -214.15]]] },
        { t: 'extract', es: 'Usa el tránsito de Lighthouse a Reserve (en una sola incursión)', at: [['lighthouse', [-293.34, 15.3, -780.71]]] },
        { t: 'extract', es: 'Usa el tránsito de Reserve a Woods (en una sola incursión)', at: [['reserve', [215.99, -6.34, -202.36]]] },
        { t: 'shoot', es: 'Elimina a 10 objetivos cualquiera (excepto Black Division) mientras completas los demás objetivos', maps: ['shoreline', 'lighthouse', 'reserve'] },
      ],
    },
    {
      en: 'In the Name of Humanity...', es: 'En Nombre de la Humanidad...', trader: 'lightkeeper', prev: ['Price for Information'], exp: 70000,
      obj: [
        { t: 'shoot', es: 'Elimina a 3 objetivos cualquiera entre las 20:00 y las 08:00 en Interchange (en una sola incursión)', maps: ['interchange'] },
        { t: 'visit', es: 'Localiza el panel oculto de tarjeta en el baño del Burger Spot en Interchange (en una sola incursión)', at: [['interchange', [-27, null, -103]]] },
        { t: 'visit', es: 'Localiza la sala segura oculta de TerraGroup en Interchange (en una sola incursión)', at: [['interchange', [-47.73, 22.97, 44.06]]] },
        { t: 'visit', es: 'Localiza y accede al Contenedor 14 en Interchange (en una sola incursión)', at: [['interchange', [-83, null, -273]]] },
        { t: 'findQuestItem', es: 'Obtén el estuche de fibra de carbono del Contenedor 14 en Interchange (en una sola incursión)', at: [['interchange', [-83, null, -273]]] },
        { t: 'extract', es: 'Usa el tránsito de Interchange a Streets of Tarkov (en una sola incursión)', at: [['interchange', [271.85, 24.1, -453.65]]] },
        { t: 'shoot', es: 'Elimina a 3 objetivos cualquiera entre las 20:00 y las 08:00 en Streets of Tarkov (en una sola incursión)', maps: ['streets-of-tarkov'] },
        { t: 'plantQuestItem', es: 'Esconde el estuche de fibra de carbono en el balcón del 3er piso del restaurante del Hotel Pinewood en Streets of Tarkov (en una sola incursión)', at: [['streets-of-tarkov', [-108.4, 17, 118.5]]] },
        { t: 'mark', es: 'Lanza una bengala amarilla junto al tranvía que se hundió en el alcantarillado en Streets of Tarkov (en una sola incursión)', at: [['streets-of-tarkov', [-243.1, null, 212.2]]] },
      ],
    },
    {
      en: '...for the Good of the Chosen', es: '...por el Bien de los Elegidos', trader: 'lightkeeper', map: 'lighthouse', prev: ['In the Name of Humanity...'], exp: 30000,
      obj: [{ t: 'other', es: 'Vuelve a hablar con Lightkeeper' }],
    },
    {
      en: 'Historical Prospects', es: 'Perspectivas Históricas', trader: 'lightkeeper', prev: ['...for the Good of the Chosen'], exp: 100000,
      obj: [
        { t: 'shoot', es: 'Elimina a 3 operadores PMC entre las 22:00 y las 08:00 en Customs', maps: ['customs'] },
        { t: 'plantItem', es: 'Esconde 3 placas de identificación PMC en la habitación marcada de Customs (dormitorio 314, 3er piso)', at: [['customs', [176.4, 6.8, 184.3]]] },
        { t: 'shoot', es: 'Elimina a 3 operadores PMC entre las 22:00 y las 08:00 en Woods', maps: ['woods'] },
        { t: 'plantItem', es: 'Esconde 3 placas de identificación PMC en el círculo marcado del pueblo abandonado en Woods', at: [['woods', [-120.5, null, -658.8]]] },
        { t: 'shoot', es: 'Elimina a 3 operadores PMC entre las 22:00 y las 08:00 en Streets of Tarkov', maps: ['streets-of-tarkov'] },
        { t: 'plantItem', es: 'Esconde 3 placas de identificación PMC en el círculo marcado del departamento del 2º piso de la calle Nikitskaya 8 en Streets of Tarkov', at: [['streets-of-tarkov', [-151.7, 12, 266.8]]] },
      ],
    },
    {
      en: 'Honest Review', es: 'Reseña Honesta', trader: 'btr-driver', map: 'lighthouse', allModes: true, exp: 15000,
      obj: [
        { t: 'visit', es: 'Explora el cruce del pueblo en Lighthouse (parada del BTR)', at: [['lighthouse', [-206.5, null, -248.8]]] },
        { t: 'visit', es: 'Explora el puesto de control de la ONU en la carretera principal de Lighthouse (parada del BTR)', at: [['lighthouse', [6.6, null, 125.1]]] },
        { t: 'visit', es: 'Explora el estacionamiento entre los dos edificios principales de la planta de tratamiento de agua en Lighthouse (parada del BTR)', at: [['lighthouse', [-173.2, null, -773]]] },
        { t: 'other', es: 'Dale tu opinión al conductor del BTR' },
      ],
    },
    {
      en: "I'm Something of a BTR Myself", es: 'Yo También Soy un Poco BTR', trader: 'btr-driver', map: 'lighthouse', allModes: true, prev: ['Honest Review'], exp: 30000,
      obj: [
        { t: 'shoot', es: 'Elimina a 15 Scavs con cualquier arma de calibre 7.62x54R en Lighthouse', maps: ['lighthouse'] },
        { t: 'other', es: 'Vuelve con el conductor del BTR' },
      ],
    },
    // ---- Rework de Lighthouse: línea "To the Light" (el nuevo acceso a Lightkeeper), "Make Amends"
    // (recuperar el transmisor decodificado) y la cadena de Skier en el norte del mapa. Todos los modos.
    {
      // Pide LL3 con Therapist, Skier, Peacekeeper, Mechanic, Ragman y Jaeger (y haber visto lo de Terminal en el capítulo "Tour").
      en: 'To the Light - Trust but Verify', es: 'Hacia la Luz - Confía, pero Verifica', trader: 'mechanic', map: 'the-lab', allModes: true, exp: 35000,
      ll: { therapist: 3, skier: 3, peacekeeper: 3, mechanic: 3, ragman: 3, jaeger: 3 },
      obj: [
        { t: 'plantQuestItem', es: 'Esconde el disco duro con datos falsos en los servidores del área de trabajo principal (primer nivel) de The Lab, junto a la zona de pruebas de armamento (en una sola incursión)', at: [['the-lab', [-172, 0.5, -335]]] },
        { t: 'extract', es: 'Extrae de The Lab por el Conducto de Ventilación (en una sola incursión)', at: [['the-lab', [-145.06, -2.46, -396.83]]] },
      ],
    },
    {
      en: 'To the Light - False Call', es: 'Hacia la Luz - Falsa Alarma', trader: 'mechanic', map: 'customs', allModes: true, prev: ['To the Light - Trust but Verify'], exp: 30000,
      obj: [
        { t: 'shoot', es: 'Elimina a 5 Scavs entre las 21:00 y las 06:00 en Customs (en una sola incursión)', maps: ['customs'] },
        { t: 'shoot', es: 'Elimina a 1 operador PMC entre las 21:00 y las 06:00 en Customs (en una sola incursión)', maps: ['customs'] },
        { t: 'plantItem', es: 'Esconde una Cámara WI-FI en el aire acondicionado del kiosco junto al puente principal en Customs (en una sola incursión)', at: [['customs', [15.17, null, 36.98]]] },
        { t: 'mark', es: 'Lanza una bengala amarilla en el tránsito a Shoreline de Customs, junto al bus (en una sola incursión)', at: [['customs', [20.94, -0.33, 139.61]]] },
      ],
    },
    {
      en: 'To the Light - Someone Called?', es: 'Hacia la Luz - ¿Alguien Llamó?', trader: 'mechanic', allModes: true, prev: ['To the Light - False Call'], exp: 10000,
      obj: [{ t: 'other', es: 'Vuelve al Refugio' }],
    },
    {
      en: 'To the Light - Clip Their Wings', es: 'Hacia la Luz - Cortarles las Alas', trader: 'mechanic', allModes: true, prev: ['To the Light - False Call'], exp: 45000,
      obj: [
        { t: 'plantItem', es: 'Coloca un Inhibidor de señales en la estación meteorológica de la montaña en Woods (en una sola incursión)', at: [['woods', [-171.4, null, -231.7]]] },
        { t: 'plantItem', es: 'Coloca un Inhibidor de señales en la caseta de guardia del aserradero en Woods (en una sola incursión)', at: [['woods', [-27.36, null, 45.18]]] },
        { t: 'extract', es: 'Usa el tránsito de Woods a Customs (en una sola incursión)', at: [['woods', [-150.37, 1.11, 403.41]]] },
        { t: 'plantItem', es: 'Coloca un Inhibidor de señales en el segundo piso de la construcción junto al camino (Skeleton) en Customs (en una sola incursión)', at: [['customs', [209.47, null, -14.17]]] },
        { t: 'extract', es: 'Usa el tránsito de Customs a Shoreline (en una sola incursión)', at: [['customs', [20.94, -0.33, 139.61]]] },
        { t: 'plantItem', es: 'Coloca un Inhibidor de señales en el archivo del segundo piso (lado oeste) del edificio de administración del Balneario en Shoreline (en una sola incursión)', at: [['shoreline', [-240, 0.2, -146]]] },
      ],
    },
    {
      en: 'To the Light - Fallen Bird', es: 'Hacia la Luz - Pájaro Caído', trader: 'mechanic', allModes: true, prev: ['To the Light - Clip Their Wings'], exp: 10000,
      obj: [{ t: 'other', es: 'Vuelve al Refugio' }],
    },
    {
      en: 'To the Light - Dangerous Ambitions', es: 'Hacia la Luz - Ambiciones Peligrosas', trader: 'mechanic', allModes: true, prev: ['To the Light - Fallen Bird'], exp: 10000,
      obj: [{ t: 'giveItem', es: 'Entrega a Peacekeeper el amuleto de Lightkeeper' }],
    },
    {
      en: 'To the Light - Bite the Dust', es: 'Hacia la Luz - Morder el Polvo', trader: 'peacekeeper', allModes: true, prev: ['To the Light - Fallen Bird'], exp: 10000,
      obj: [{ t: 'giveItem', es: 'Entrega las pruebas que señalan a quien está detrás de los sabotajes' }],
    },
    {
      en: 'To the Light - A Time to Throw Stones', es: 'Hacia la Luz - Tiempo de Lanzar Piedras', trader: 'mechanic', map: 'the-lab', allModes: true, prev: ['To the Light - Bite the Dust'], exp: 55000,
      obj: [{ t: 'shoot', es: 'Elimina a 2 operadores PMC en una sola incursión en The Lab', maps: ['the-lab'] }],
    },
    {
      en: 'To the Light - A Time to Gather Stones', es: 'Hacia la Luz - El Momento de Juntar Piedras', trader: 'mechanic', allModes: true, prev: ['To the Light - A Time to Throw Stones'], exp: 25000,
      obj: [{ t: 'giveItem', es: 'Entrega 2 placas de identificación PMC encontradas en incursión (nivel 30 o más)' }],
    },
    {
      en: 'To the Light - The Other Side', es: 'Hacia la Luz - El Otro Lado', trader: 'mechanic', allModes: true, prev: ['To the Light - A Time to Gather Stones'], exp: 65000,
      obj: [
        { t: 'plantQuestItem', es: 'Esconde los materiales «Carpetas Azules» de TerraGroup en cualquier cuarto marcado de Reserve (RB-BK, RB-PKPM o RB-VO)', at: [['reserve', [-157.88, -8.16, 72.87]], ['reserve', [-120.25, -13.48, 27.7]], ['reserve', [189.65, -5.8, -224.79]]] },
        { t: 'plantQuestItem', es: 'Esconde los materiales «Carpetas Azules» de TerraGroup en cualquier cuarto marcado de Streets of Tarkov (fábrica abandonada o habitación misteriosa)', at: [['streets-of-tarkov', [-133.47, 9.71, 272.93]], ['streets-of-tarkov', [186.18, 0.85, 227.44]]] },
        { t: 'plantQuestItem', es: 'Esconde los materiales «Carpetas Azules» de TerraGroup en el cuarto marcado de Customs (dormitorio 314)', at: [['customs', [180.67, 6.85, 183.72]]] },
      ],
    },
    {
      en: 'To the Light - Getting Acquainted', es: 'Hacia la Luz - Conociéndose', trader: 'mechanic', map: 'lighthouse', allModes: true, prev: ['To the Light - The Other Side'], exp: 32000,
      obj: [
        { t: 'findQuestItem', any: true, es: 'Obtén el pendrive V3 en Lighthouse (3 lugares en el chalet negro del sur —2 en el primer piso y 1 en el sótano— y 1 en la carpa de la cancha de tenis)', at: [['lighthouse', [-133, null, 100]], ['lighthouse', [-70, null, 129]]] },
        { t: 'other', es: 'Reprograma el transmisor de radio con el pendrive V3 (Centro de Inteligencia nivel 2 del Refugio, con electricidad todo el proceso)' },
        { t: 'giveQuestItem', es: 'Entrega el pendrive' },
        { t: 'visit', es: 'Visita el edificio del faro', at: [['lighthouse', [382, null, 496]]] },
      ],
    },
    {
      en: 'Make Amends - Buyout', es: 'Enmendarse - Compensación', trader: 'mechanic', allModes: true, exp: 0,
      obj: [{ t: 'giveItem', es: 'Entrega 1.000.000 de rublos a Mechanic (aparece si el transmisor DSP queda decodificado por primera vez)' }],
    },
    {
      en: 'Make Amends - Equipment', es: 'Enmendarse - Equipo', trader: 'mechanic', allModes: true, prev: ['Make Amends - Buyout'], exp: 0,
      obj: [{ t: 'giveItem', es: 'Entrega 4 fusiles SVDS encontrados en incursión' }],
    },
    {
      en: 'Make Amends - Security', es: 'Enmendarse - Seguridad', trader: 'mechanic', map: 'lighthouse', allModes: true, exp: 0,
      obj: [
        { t: 'plantItem', es: 'Coloca una Cámara WI-FI en el bus amarillo del puente sur que llega a la planta de tratamiento de agua en Lighthouse (aparece si el transmisor DSP queda decodificado por segunda vez)', at: [['lighthouse', [-6.25, null, -348.75]]] },
        { t: 'plantItem', es: 'Coloca una Cámara WI-FI en la topadora amarilla del sureste de la planta de tratamiento de agua en Lighthouse', at: [['lighthouse', [-161.45, null, -444.75]]] },
        { t: 'plantItem', es: 'Coloca una Cámara WI-FI en el camión de policía del oeste de la planta de tratamiento de agua en Lighthouse', at: [['lighthouse', [83.8, 6.61, -553.26]]] },
        { t: 'plantItem', es: 'Coloca una Cámara WI-FI en el camión militar junto a la zona industrial, al norte de la planta de tratamiento de agua en Lighthouse', at: [['lighthouse', [-59.05, null, -791.95]]] },
      ],
    },
    {
      en: 'Make Amends - Sweep Up', es: 'Enmendarse - Limpieza', trader: 'mechanic', map: 'reserve', allModes: true, prev: ['Make Amends - Security'], exp: 0,
      obj: [{ t: 'shoot', es: 'Elimina a 25 Raiders en Reserve', maps: ['reserve'] }],
    },
    {
      en: 'Make Amends - Software', es: 'Enmendarse - Software', trader: 'mechanic', allModes: true, exp: 0,
      obj: [{ t: 'giveItem', es: 'Entrega 15 pendrives seguros encontrados en incursión (aparece si el transmisor DSP queda decodificado por tercera vez)' }],
    },
    {
      en: 'Make Amends - Quarantine', es: 'Enmendarse - Cuarentena', trader: 'mechanic', map: 'the-lab', allModes: true, prev: ['Make Amends - Software'], exp: 0,
      obj: [{ t: 'plantItem', es: 'Coloca una Cámara WI-FI dentro de la zona de cuarentena de The Lab (aunque diga cuarentena, va en el área de experimentos con humanos: tarjeta negra)', at: [['the-lab', [-130, 0.5, -356]]] }],
    },
    {
      // Se desbloquea al terminar cualquiera de las tres ramas (Equipo, Limpieza o Cuarentena): sin requisito fijo.
      en: 'Make Amends', es: 'Enmendarse', trader: 'mechanic', map: 'lighthouse', allModes: true, exp: 0,
      obj: [
        { t: 'findQuestItem', any: true, es: 'Obtén el pendrive V3 en Lighthouse (se desbloquea al terminar Equipo, Limpieza o Cuarentena; 3 lugares en el chalet negro del sur y 1 en la carpa de la cancha de tenis)', at: [['lighthouse', [-133, null, 100]], ['lighthouse', [-70, null, 129]]] },
        { t: 'other', es: 'Reprograma el transmisor de radio' },
        { t: 'giveQuestItem', es: 'Entrega el pendrive a Mechanic' },
        { t: 'visit', es: 'Visita el edificio del faro', at: [['lighthouse', [382, null, 496]]] },
      ],
    },
    {
      en: 'A Familiar Face...', es: 'Una Cara Conocida...', trader: 'skier', map: 'lighthouse', allModes: true, exp: 15000,
      obj: [{ t: 'extract', es: 'Extrae de Lighthouse por el Tren Blindado llevando puesto un chaleco Kirasa-N o NFM THOR CRV', at: [['lighthouse', [6, 13, -869]]] }],
    },
    {
      en: 'Scope the Clearing', es: 'Vigilar el Claro', trader: 'skier', map: 'lighthouse', allModes: true, prev: ['A Familiar Face...'], exp: 15000,
      obj: [
        { t: 'plantItem', es: 'Coloca la primera Cámara WI-FI en el andén del tren de los contrabandistas en Lighthouse (junto a una pila de paquetes)', at: [['lighthouse', [7.3, null, -894.2]]] },
        { t: 'plantItem', es: 'Coloca la segunda Cámara WI-FI en el andén del tren de los contrabandistas en Lighthouse (junto a una pila de paquetes)', at: [['lighthouse', [6.2, null, -866.4]]] },
        { t: 'plantItem', es: 'Coloca la tercera Cámara WI-FI en el tránsito a Woods de Lighthouse (en el auto volcado)', at: [['lighthouse', [99.4, null, -943.6]]] },
      ],
    },
    {
      en: 'Ease the Move', es: 'Facilitar la Mudanza', trader: 'peacekeeper', map: 'lighthouse', allModes: true, prev: ['Scope the Clearing'], exp: 20000,
      obj: [
        { t: 'mark', any: true, es: 'Localiza y marca el primer escondite Rogue del pueblo abandonado de la isla con un marcador MS2000 en Lighthouse (está en uno de 3 lugares)', at: [['lighthouse', [-41.3, null, -365.9]], ['lighthouse', [-164.4, null, -365.1]], ['lighthouse', [-314.6, null, -200.3]]] },
        { t: 'mark', any: true, es: 'Localiza y marca el segundo escondite Rogue del pueblo abandonado de la isla con un marcador MS2000 en Lighthouse (está en uno de 2 lugares)', at: [['lighthouse', [-427.4, null, -263.2]], ['lighthouse', [-444, null, -316.1]]] },
        { t: 'mark', es: 'Localiza y marca el escondite Rogue de la gruta con un marcador MS2000 en Lighthouse', at: [['lighthouse', [181, null, -468.4]]] },
      ],
    },
    {
      en: 'Cut Down to the Root', es: 'Cortar de Raíz', trader: 'jaeger', map: 'lighthouse', allModes: true, prev: ['Scope the Clearing'], exp: 30000,
      obj: [{ t: 'shoot', es: 'Elimina a 15 Rogues en Lighthouse', maps: ['lighthouse'] }],
    },
    {
      // En el juego se activa al aceptar "Cut Down to the Root"; aquí se pide la misión anterior a esa.
      en: 'Preserve a Valuable Piece', es: 'Preservar una Pieza Valiosa', trader: 'lightkeeper', map: 'lighthouse', allModes: true, prev: ['Scope the Clearing'], exp: 40000,
      obj: [{ t: 'shoot', es: 'Elimina a 7 operadores PMC en Lighthouse (se activa al aceptar Cortar de Raíz)', maps: ['lighthouse'] }],
    },
    {
      en: 'Pay the Fare!', es: '¡A Pagar el Pasaje!', trader: 'ragman', allModes: true, historia: 'Boreas', exp: 30000,
      obj: [
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Llave para tubo (la misión aparece en el capítulo Boreas, al decirle a Mechanic que encontraste cómo llegar al rompehielos)', item: '619cbfccbedcde2f5b3f7bdd', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Llave inglesa Ratchet', item: '60391afc25aff57af81f7085', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Taladro eléctrico', item: '59e35de086f7741778269d84', n: 1, fir: true },
      ],
    },
    {
      en: 'New Beginning (Prestige 5)', es: 'Nuevo Comienzo (Prestigio 5)', trader: 'ragman', allModes: true, level: 47, prev: [], exp: 11000,
      obj: [
        { t: 'shoot', es: 'Elimina operadores PMC (×45)' },
        { t: 'shoot', es: 'Elimina Rogues (×100)', maps: ['lighthouse'] },
        { t: 'shoot', es: 'Elimina a cualquier jefe' },
        { t: 'extract', es: 'Extrae con vida de The Lab', maps: ['the-lab'] },
        { t: 'extract', es: 'Usa el tránsito de Streets of Tarkov a Interchange', maps: ['streets-of-tarkov'] },
        { t: 'extract', es: 'Usa el tránsito de Interchange a Customs', maps: ['interchange'] },
        { t: 'extract', es: 'Extrae con vida de Customs', maps: ['customs'] },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de operador BEAR', item: '655c652d60d0ac437100fed7', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura del político Mutkévich', item: '655c66e40b2de553b618d4b8', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Killa', item: '66572c82ad599021091c6118', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Reshala', item: '66572be36a723f7f005a066e', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Ryzhy', item: '655c67782a1356436041c9c5', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Scav', item: '655c673673a43e23e857aebd', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Tagilla', item: '66572cbdad599021091c611a', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de operador USEC', item: '655c663a6689c676ce57af85', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Sectario', item: '655c669103999d3c810c025b', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Den', item: '66572b8d80b1cd4b6a67847f', n: 1, fir: true },
      ],
    },
    {
      en: 'New Beginning (Prestige 6)', es: 'Nuevo Comienzo (Prestigio 6)', trader: 'ragman', allModes: true, level: 47, prev: ['New Beginning (Prestige 5)'], exp: 11000,
      obj: [
        { t: 'shoot', es: 'Elimina operadores PMC (×50)' },
        { t: 'shoot', es: 'Elimina Rogues (×100)', maps: ['lighthouse'] },
        { t: 'shoot', es: 'Localiza y elimina a cualquier jefe de un tiro en la cabeza' },
        { t: 'shoot', es: 'Elimina cultistas (×5)' },
        { t: 'extract', es: 'Extrae con vida de The Lab', maps: ['the-lab'] },
        { t: 'extract', es: 'Usa el tránsito de Streets of Tarkov a Interchange', maps: ['streets-of-tarkov'] },
        { t: 'extract', es: 'Usa el tránsito de Interchange a Customs', maps: ['interchange'] },
        { t: 'extract', es: 'Usa el tránsito de Customs a Reserve', maps: ['customs'] },
        { t: 'extract', es: 'Extrae con vida de Reserve', maps: ['reserve'] },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de operador BEAR', item: '655c652d60d0ac437100fed7', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura del político Mutkévich', item: '655c66e40b2de553b618d4b8', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Killa', item: '66572c82ad599021091c6118', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Reshala', item: '66572be36a723f7f005a066e', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Ryzhy', item: '655c67782a1356436041c9c5', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Scav', item: '655c673673a43e23e857aebd', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Tagilla', item: '66572cbdad599021091c611a', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de operador USEC', item: '655c663a6689c676ce57af85', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Sectario', item: '655c669103999d3c810c025b', n: 1, fir: true },
        { t: 'giveItem', es: 'Entrega el objeto encontrado en incursión: Figura de Den', item: '66572b8d80b1cd4b6a67847f', n: 1, fir: true },
      ],
    },
  ];

  // Texto en inglés de cada objetivo (de la wiki, en el mismo orden): sirve para elegir su foto de la guía.
  // Después de « || » va la pista del lugar: se muestra, pero no cuenta al comparar con el texto de tarkov.dev.
  const EN = {
    'No One Walks Away from This Business': ['Mark the Trailer Park extract with an MS2000 Marker on Customs', 'Mark the Road to Customs extract with an MS2000 Marker on Shoreline', "Locate and obtain Ragman's case in the locked eastern cottage on Shoreline, on the living room floor (needs the Cottage back door key)", 'Hand over the case', 'Eliminate 10 Scavs on Shoreline'],
    'Christmas Dinner': ['Hand over the found in raid item: Salty Dog beef sausage', 'Hand over the found in raid item: Can of green peas', 'Hand over the found in raid item: Jar of DevilDog mayo', 'Hand over the found in raid item: Bottle of Tarkovskaya vodka', 'Hand over the found in raid item: Bottle of Dan Jackiel whiskey', 'Hand over the found in raid item: Jar of pickles'],
    'The Guiding Hand - Failed Retreat': ['Investigate the Woods transit area on Reserve', 'Investigate the first guard barracks on Reserve', 'Investigate the second guard barracks on Reserve'],
    'The Guiding Hand - Trails': ['Find the note at the transit to Shoreline on Lighthouse (on a body)', 'Find the note at the transit to Lighthouse on Woods (on a body)', 'Find the note at the transit to Reserve on Customs (on a body)'],
    "The Guiding Hand - In Beast's Skin": ['Complete all three trials: The Mark, Blind Ones and Master of The Dark'],
    'The Guiding Hand - The Mark': ["Stash a Killer's knife at the sandbags near the Mountain Pass exit on Lighthouse", "Stash a Killer's knife at the red sand container near the Cliff Descent exit on Reserve", "Stash a Killer's knife at the spruce tree next to the Climber's Trail exit on Shoreline"],
    'The Guiding Hand - Blind Ones': ['Eliminate 2 PMC operatives without dying on Woods, Lighthouse, or Reserve'],
    'The Guiding Hand - Master of The Dark': ['Eliminate 3 any target during 22:00 to 06:00 on Woods', 'Eliminate 3 any target during 22:00 to 06:00 on Interchange', 'Eliminate 3 any target during 22:00 to 06:00 on Lighthouse', 'Eliminate 3 any target during 22:00 to 06:00 on Customs'],
    'The Guiding Hand - Invitation': ['Use the transit from Woods to End of the Line', 'Follow the symbols on End of the Line to the small room under the station control room', 'Find the last message on End of the Line: in that same room, on a pallet', 'Investigate the place where the prisoners were held on End of the Line', "Investigate Povodyr's room on End of the Line", 'Locate and obtain the Rostekhnadzor report on End of the Line: station control room, under a flipped table', 'Locate and obtain the tunnel map that gives direct access to the bunker', 'Hand over the report', 'Locate and obtain the internal TerraGroup data on End of the Line: station control room', 'Hand over the data'],
    'The Guiding Hand - Price of Scientific Discovery': ['Eliminate 5 Povodyr\'s followers', 'Search the laboratory lobby on End of the Line || (G1, in the middle)', 'Search the laboratory checkpoint on End of the Line || (T1)', 'Search the laboratory operating room on End of the Line || (R8)', 'Locate and obtain a clue about where the documents might be || (operating room R8, in the hand of the dead scientist)', 'Hand over the found clue'],
    'Break the Leash': ['Locate and neutralize Povodyr'],
    'No Knock Entry': ['Survive and extract from End of the Line through Povodyr\'s Path || (needs Povodyr\'s map, only found on him)'],
    'Clear Your Head': ['Eliminate 10 Povodyr\'s followers with light machine guns on End of the Line'],
    'Risk Management': ['Find the item in raid: 2 NODE-3 facility server || (server room P1, workshop P4, meeting room P3, checkpoint T1, armory T2, or the closet between B3 and R8)', 'Hand over the found items'],
    'Suspicious Med History': ['Hand over the found in raid item: 6 NODE-3 patient medical records || (medical floor of End of the Line: Duty Room, Procedural, Ward and Operating Room)'],
    'Strategic Reserve - Reconnaissance': ['Find the item in raid: 3 Tunnel map || (station control room, and on the pallets, boxes, trailer and forklift around the trains)', 'Hand over the found items'],
    'Strategic Reserve - Bunker': ['Inspect the RUAF checkpoint on End of the Line', 'Locate and obtain the report from the garrison that leads to RSC-1 || (garrison tower, on the table)', 'Hand over the found item'],
    'Strategic Reserve - Securing the Perimeter': ['Eliminate 10 PMC operatives on End of the Line'],
    'Strategic Reserve - Comms Check': ['Install a Radio repeater in the control room on End of the Line', 'Install a Radio repeater in the storage room near the laboratory checkpoint on End of the Line', 'Install a Radio repeater in the medical unit duty room on End of the Line'],
    'Vanguard': ['Eliminate 10 Scavs on Interchange or Streets of Tarkov', 'Eliminate 7 Scavs on Customs', 'Eliminate 7 Scavs on Shoreline'],
    'Radio Silence': ['Install a Signal jammer at the GPS-marked location near the Cardinal complex on Streets of Tarkov', 'Install a Signal jammer at the GPS-marked location on Razvedchikov St. on Streets of Tarkov', 'Install a Signal jammer at the GPS-marked location inside ULTRA mall on Interchange || (in the medical unit: needs the EMERCOM medical unit key)', 'Install a Signal jammer at the GPS-marked location near the road on Customs', 'Install a Signal jammer at the GPS-marked location near the med lab on Customs'],
    'Junction Station': ['Find in raid the NODE-3 logistics hub invoices on End of the Line: at the bottom, on a locomotive next to the stairs up to the laboratory', 'Hand over the invoices'],
    'Peace Begins with Me': ['Eliminate 5 Scavs on Ground Zero, Interchange, Streets of Tarkov, Customs, Woods, Shoreline or Lighthouse', 'Do not attack UNTAR officers'],
    'Lay the Cable': ['Stash any Electronics or Energy Elements item at the tables near the Ural truck at the Customs transit on Interchange || (a light bulb, a bundle of wires or an AA battery will do, for example)', 'Stash any Electronics or Energy Elements item in the storage area of the UNTAR camp south of ULTRA mall on Interchange || (a light bulb, a bundle of wires or an AA battery will do, for example)', 'Stash any Electronics or Energy Elements item at the UN Checkpoint extract on Customs || (a light bulb, a bundle of wires or an AA battery will do, for example)', 'Stash any Electronics or Energy Elements item in the shack at the UNTAR observation post above new gas station on Customs || (a light bulb, a bundle of wires or an AA battery will do, for example)', 'Do not attack UNTAR officers'],
    'Rerouting...': ["Locate and obtain the UNTAR mobile unit's intelligence reports on Woods || (at the two white UN SUVs next to the Scav Bunker, up north: check the ground around them, the seats and the trunks)", 'Hand over the item', 'Eliminate any 10 targets on Woods', 'Do not attack UNTAR officers'],
    'Decapitate the Hydra': ['Locate and neutralize any 3 bosses'],
    'In and Out (UNTAR Control)': ['Stash an RB-PSP1 key or RB-PSP2 key in the lockers between the PSP Warehouse on Reserve || (in the bunker)', 'Stash an RB-PSV1 key or RB-PSV2 key in the yellow forklift near the PSV2 Warehouse on Reserve || (in the bunker)', 'Survive and extract from Reserve through the Exit to Woods || (the one in the minefield, not the transit; you must find the Minefield map in that same raid)'],
    'Full Disclosure': ['Hand over 10 found in raid Scav weapons (not associated with UNTAR)', 'Hand over 10 found in raid Scav body armors (not associated with UNTAR)', 'Hand over 10 found in raid Scav backpacks (not associated with UNTAR)', 'Hand over 10 found in raid Scav chest rigs or plate carriers (not associated with UNTAR)', 'Hand over 10 found in raid face masks'],
    'Uninvited Guests - Part 1': ['Locate and obtain the case with military equipment', 'Investigate the shack next to the sordi tower on Shoreline', 'Investigate the second floor of the weather station building on Shoreline', 'Investigate the hydroelectric power station on Shoreline', 'Bring the case with military equipment to the BTR Driver'],
    'Uninvited Guests - Part 2': ['Obtain and hand over the case with military equipment'],
    'Unanswered Calls': ["Stash Therapist's letter at the reception desk on the second floor of the TerraGroup office on Ground Zero", 'Extract from the location through the Nakatani Basement Stairs or Emercom Checkpoint exfil'],
    'Cast the Net': ['Plant a WI-FI Camera in the Ural truck near the hydroelectric power station on Shoreline', "Plant a WI-FI Camera in the excavator at the stream near the smugglers' base on Shoreline", 'Plant a WI-FI Camera on the concrete mixer truck at the collapsed crane on Streets of Tarkov', 'Plant a WI-FI Camera on the bio toilet near the Rodina cinema on Streets of Tarkov', 'Plant a WI-FI Camera in the cargo truck cabin near Mira Ave on Ground Zero', 'Plant a WI-FI Camera inside the yellow bus in the underground tunnel on Ground Zero'],
    'Know Your Enemy': ['Hand over 5 any Black Division plate carriers'],
    'Reverse Gear': ['Locate and obtain the Wi-Fi Camera from the Ural truck near the hydroelectric power station on Shoreline', "Locate and obtain the Wi-Fi Camera from the excavator at the stream near the smugglers' base on Shoreline", 'Locate and obtain the Wi-Fi Camera from the concrete mixer truck at the collapsed crane on Streets of Tarkov', 'Locate and obtain the Wi-Fi Camera from the bio toilet near the Rodina cinema on Streets of Tarkov', 'Locate and obtain the Wi-Fi Camera from the cargo truck cabin near Mira Ave on Ground Zero', 'Locate and obtain the Wi-Fi Camera from yellow bus in the underground tunnel on Ground Zero', 'Hand over the cameras'],
    'Key to Understanding': ['Locate and obtain the Black Division encryption keys', 'Hand over the found item'],
    "What's in the Bag?": ['Locate and obtain the Briefcase with documents', 'Hand over the found item'],
    'Forbidden Knowledge': ['Locate and obtain 3 14-4 KORD SSDs', 'Hand over the found intel'],
    "Sheep in Wolf's Clothing": ['Eliminate 4 Black Division operatives while wearing a Black Division plate carrier on Shoreline', 'Eliminate 4 Black Division operatives while wearing a Black Division plate carrier on Streets of Tarkov', 'Eliminate 4 Black Division operatives while wearing a Black Division plate carrier on Ground Zero'],
    'Final Stretch': ["Locate and obtain the laptop from Fence's stash on Streets of Tarkov", 'Hand over the found item'],
    'Consequences of Our Decisions': ['Decrypt the data from the secret facility laptop', "Read the data recovered from Fence's laptop", 'Hand over the laptop'],
    'Desperate Assault': ['Eliminate 8 Black Division operatives in The Lab'],
    'Stay Clear of Blast Zone': ['Plant a TP-200 TNT brick at the Health Resort west side fence breach on Shoreline', 'Plant a TP-200 TNT brick at the Health Resort north side fence breach on Shoreline', 'Plant a TP-200 TNT brick at the Health Resort east side fence breach on Shoreline'],
    'Break the Chain': ['Destroy the transmitter on the factory chimney near the unfinished construction site on Customs', 'Destroy the transmitter on the power line tower on Customs', 'Destroy the transmitter on top of the mountain on Woods', 'Destroy the transmitter on the cell tower on Woods'],
    'Digital Puzzle': ['Hand over the data from the Black Division rugged laptop'],
    'Price for Information': ['Use the transit from Shoreline to Lighthouse', 'Use the transit from Lighthouse to Reserve', 'Use the transit from Reserve to Woods', 'Eliminate any 10 targets except Black Division while completing the other objectives'],
    'In the Name of Humanity...': ['Eliminate any 3 targets during 20:00-08:00 on Interchange', 'Locate the hidden keycard panel in the Burger Spot bathroom on Interchange', 'Locate the hidden TerraGroup saferoom on Interchange', 'Locate and access Container 14 on Interchange', 'Obtain the carbon fiber case from Container 14 on Interchange', 'Use the transit from Interchange to Streets of Tarkov', 'Eliminate any 3 targets during 20:00-08:00 on Streets of Tarkov', 'Stash the carbon fiber case on the 3rd floor balcony of the Pinewood Hotel restaurant on Streets of Tarkov', 'Launch a yellow signal flare at the tram that collapsed into the sewers on Streets of Tarkov'],
    '...for the Good of the Chosen': ['Report back to Lightkeeper'],
    'Historical Prospects': ['Eliminate 3 PMC operatives during 22:00-08:00 on Customs', 'Stash 3 PMC dogtags in the marked room on Customs', 'Eliminate 3 PMC operatives during 22:00-08:00 on Woods', 'Stash 3 PMC dogtags at the abandoned village marked circle on Woods', 'Eliminate 3 PMC operatives during 22:00-08:00 on Streets of Tarkov', 'Stash 3 PMC dogtags in the marked circle in Nikitskaya St. 8 second floor apartment on Streets of Tarkov'],
    'Honest Review': ['Scout the intersection at the village on Lighthouse', 'Scout the UN checkpoint at the main road on Lighthouse', 'Scout the parking between the two main buildings at the water treatment plant on Lighthouse', 'Share your feedback with the BTR Driver'],
    "I'm Something of a BTR Myself": ['Eliminate 15 Scavs with any 7.62x54R caliber weapon on Lighthouse', 'Report back to the BTR Driver'],
    'To the Light - Trust but Verify': ['Stash the Hard drive with false data in the server room near the weapon testing area in The Lab', 'Extract from The Lab through the Ventilation Shaft'],
    'To the Light - False Call': ['Eliminate 5 Scavs during 21:00-06:00 on Customs', 'Eliminate 1 PMC operative during 21:00-06:00 on Customs', 'Hide a Wi-Fi camera at the AC unit at the convenience store near the bridge on Customs', 'Launch a yellow signal flare at the Shoreline transit on Customs'],
    'To the Light - Someone Called?': ['Return to the Hideout'],
    'To the Light - Clip Their Wings': ['Plant a Signal jammer at the weather station on the mountain on Woods', 'Plant a Signal jammer at the sawmill guardhouse on Woods', 'Use the transit from Woods to Customs', 'Plant a Signal jammer on the second floor of the roadside construction site on Customs', 'Use the transit from Customs to Shoreline', 'Plant a Signal jammer at the second floor archives in the Health Resort admin building on Shoreline'],
    'To the Light - Fallen Bird': ['Return to the Hideout'],
    'To the Light - Dangerous Ambitions': ['Hand over the Amulet from Lightkeeper to Peacekeeper'],
    'To the Light - Bite the Dust': ['Hand over the evidence implicating the person behind the disruptions'],
    'To the Light - A Time to Throw Stones': ['Eliminate 2 PMC operatives within one raid in The Lab'],
    'To the Light - A Time to Gather Stones': ['Hand over 2 found in raid PMC dogtags (Level 30 or higher)'],
    'To the Light - The Other Side': ['Stash the TerraGroup "Blue Folders" materials in any marked room on Reserve', 'Stash the TerraGroup "Blue Folders" materials in any marked room on Streets of Tarkov', 'Stash the TerraGroup "Blue Folders" materials in any marked room on Customs'],
    'To the Light - Getting Acquainted': ['Obtain the V3 Flash drive on Lighthouse', 'Reflash the Radio transmitter using the V3 Flash drive', 'Hand over the flash drive', 'Visit the Lighthouse building'],
    'Make Amends - Buyout': ['Hand over 1,000,000 RUB to Mechanic'],
    'Make Amends - Equipment': ['Hand over the 4 found in raid SVDS sniper rifles'],
    'Make Amends - Security': ['Place a WI-FI Camera at the yellow bus on the southern bridge approaching the water treatment plant on Lighthouse', 'Place a WI-FI Camera at the yellow bulldozer in the south-eastern part of the water treatment plant on Lighthouse', 'Place a WI-FI Camera at the police truck in the western part of the water treatment plant on Lighthouse', 'Place a WI-FI Camera at the army truck near the industrial zone in the northern part of the water treatment plant on Lighthouse'],
    'Make Amends - Sweep Up': ['Eliminate 25 Raiders on Reserve'],
    'Make Amends - Software': ['Hand over 15 found in raid Secure Flash drives'],
    'Make Amends - Quarantine': ['Place a WI-FI Camera inside the quarantine zone in The Lab'],
    'Make Amends': ['Obtain the V3 Flash drive on Lighthouse', 'Reflash the Radio transmitter', 'Hand over the flash drive to Mechanic', 'Visit the Lighthouse building'],
    'A Familiar Face...': ['Extract from Lighthouse through the Armored Train while wearing a Kirasa-N or NFM THOR CRV body armor'],
    'Scope the Clearing': ['Plant the first Wi-Fi Camera at the smuggler train platform on Lighthouse', 'Plant the second Wi-Fi Camera at the smuggler train platform on Lighthouse', 'Plant the third Wi-Fi Camera at the Woods transit on Lighthouse'],
    'Ease the Move': ['Locate and mark the first Rogue stash at the abandoned island village with an MS2000 Marker on Lighthouse', 'Locate and mark the second Rogue stash at the abandoned island village with an MS2000 Marker on Lighthouse', 'Locate and mark the Rogue stash at the grotto with an MS2000 Marker on Lighthouse'],
    'Cut Down to the Root': ['Eliminate 15 Rogues on Lighthouse'],
    'Pay the Fare!': ['Hand over the Pipe grip wrench', 'Hand over the Ratchet wrench', 'Hand over the Electric drill'],
    'New Beginning (Prestige 5)': ['Eliminate 45 PMC operatives', 'Eliminate 100 Rogues', 'Eliminate any boss', 'Survive and extract from The Lab', 'Use the transit from Streets of Tarkov to Interchange', 'Use the transit from Interchange to Customs', 'Survive and extract from Customs', 'Hand over the found in raid item: BEAR operative figurine', 'Hand over the found in raid item: Politician Mutkevich figurine', 'Hand over the found in raid item: Killa figurine', 'Hand over the found in raid item: Reshala figurine', 'Hand over the found in raid item: Ryzhy figurine', 'Hand over the found in raid item: Scav figurine', 'Hand over the found in raid item: Tagilla figurine', 'Hand over the found in raid item: USEC operative figurine', 'Hand over the found in raid item: Cultist figurine', 'Hand over the found in raid item: Den figurine'],
    'New Beginning (Prestige 6)': ['Eliminate 50 PMC operatives', 'Eliminate 100 Rogues', 'Locate and neutralize any Boss with a headshot', 'Eliminate 5 hooded men', 'Survive and extract from The Lab', 'Use the transit from Streets of Tarkov to Interchange', 'Use the transit from Interchange to Customs', 'Use the transit from Customs to Reserve', 'Survive and extract from Reserve', 'Hand over the found in raid item: BEAR operative figurine', 'Hand over the found in raid item: Politician Mutkevich figurine', 'Hand over the found in raid item: Killa figurine', 'Hand over the found in raid item: Reshala figurine', 'Hand over the found in raid item: Ryzhy figurine', 'Hand over the found in raid item: Scav figurine', 'Hand over the found in raid item: Tagilla figurine', 'Hand over the found in raid item: USEC operative figurine', 'Hand over the found in raid item: Cultist figurine', 'Hand over the found in raid item: Den figurine'],
    'Preserve a Valuable Piece': ['Eliminate 7 PMC operatives on Lighthouse'],
  };

  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // Agrega las misiones a los datos cargados (TT.D). Se puede llamar varias veces sin duplicar.
  function apply(D, mode) {
    const mapIds = (key) => Object.values(D.maps).filter((m) => m.normalizedName === key || m.normalizedName === key + '-21').map((m) => m.id);
    const traderId = (key) => (Object.values(D.traders).find((t) => t.normalizedName === key) || {}).id;
    const byEn = {};
    for (const t of Object.values(D.tasks)) if (t.nameEn) byEn[t.nameEn.toLowerCase()] = t.id;
    const added = [];
    D.relevos = [];
    D.porJuego = {}; // ID del juego -> misión agregada aquí: así los registros del juego también la marcan
    const lugares = (o) => {
      // Como zonas (sin contorno) para que el ícono sea el del tipo de objetivo. Si el objetivo está en
      // uno de varios lugares posibles (any), como lugares de aparición: el mapa los agrupa en un ícono.
      if (!o.at) return {};
      if (!o.any) return { zones: o.at.flatMap(([key, p]) => mapIds(key).map((map) => ({ map, pos: p, outline: [] }))) };
      const byMap = {};
      for (const [key, p] of o.at) for (const map of mapIds(key)) (byMap[map] = byMap[map] || []).push(p);
      return { locs: Object.entries(byMap).map(([map, positions]) => ({ map, positions })) };
    };
    // Misión que tarkov.dev agregó hace poco: suele llegar sin ubicaciones y con los objetivos en inglés.
    const completar = (t, q, id) => {
      const objetivos = [];
      q.obj.forEach((o, i) => {
        const en = ((EN[q.en] || [])[i] || '').split(' || ')[0].toLowerCase();
        const obj = en && t.objectives.find((x) => (x.descEn || '').toLowerCase() === en);
        if (!obj) return;
        objetivos.push([`${id}-${i + 1}`, obj.id]);
        if (!TX.en && obj.desc === obj.descEn) obj.desc = o.es;
        if (!(obj.zones && obj.zones.length) && !(obj.locs && obj.locs.length)) Object.assign(obj, lugares(o));
      });
      D.relevos.push({ de: id, a: t.id, objetivos });
    };
    for (const q of Q) {
      if (!q.allModes && (mode !== 'pvp-season' || (q.temporada || 1) !== TT.temporada.n)) continue;
      const id = 'kb-' + slug(q.en);
      if (q.juego) D.porJuego[q.juego] = id;
      if (D.tasks[id]) { added.push(id); continue; }
      const suya = D.tasks[byEn[q.en.toLowerCase()]];
      if (suya) { if (q.juego) D.porJuego[q.juego] = suya.id; completar(suya, q, id); continue; } // tarkov.dev ya la tiene: solo se le agrega lo que le falte
      const trader = traderId(q.trader);
      if (!trader) continue;
      byEn[q.en.toLowerCase()] = id;
      D.tasks[id] = {
        id,
        name: (q.allModes ? '' : `[${TT.temporada.nombre}] `) + (TX.en ? q.en : q.es),
        nameEn: q.en,
        trader,
        map: q.map ? mapIds(q.map)[0] || null : null,
        minLevel: q.level || 0,
        kappa: false,
        lightkeeper: false,
        faction: 'Any',
        wiki: WIKI + encodeURIComponent((q.pagina || q.en).replace(/ /g, '_')),
        image: null,
        exp: q.exp || 0,
        prereqs: [],
        traderReqs: Object.entries(q.ll || {}).map(([tr, value]) => ({ trader: traderId(tr), type: 'level', value })),
        neededKeys: [],
        objectives: q.obj.map((o, i) => {
          const maps = [...new Set([...(o.maps || []), ...(o.at || []).map((a) => a[0])])];
          const obj = { id: `${id}-${i + 1}`, type: o.t, desc: (TX.en && ((EN[q.en] || [])[i] || '').replace(' || ', ' ')) || o.es, descEn: ((EN[q.en] || [])[i] || '').split(' || ')[0], optional: !!o.opt, count: o.n || 0, fir: !!o.fir, maps: maps.flatMap(mapIds) };
          if (o.items || o.item) obj.items = o.items || [o.item];        // items: sirve cualquiera de esos
          return Object.assign(obj, lugares(o));
        }),
        historia: q.historia || null, // capítulo que la abre
        extra: true,
      };
      D.tasks[id]._prev = q.prev || [];
      D.tasks[id]._prevAny = q.prevAny || null;
      if (q.incluye) D.tasks[id].incluye = q.incluye.map((en) => 'kb-' + slug(en)); // terminarla es haber terminado estas
      added.push(id);
    }
    // Requisitos por nombre en inglés, ya con todas las misiones cargadas.
    for (const id of added) {
      const t = D.tasks[id];
      if (!t._prev) continue;
      // "Nombre@active": basta con haberla aceptado.
      t.prereqs = t._prev.map((en) => {
        const [name, st] = en.split('@');
        const task = byEn[name.toLowerCase()];
        return task && { task, status: [st === 'active' ? 'active' : 'complete'] };
      }).filter(Boolean);
      // Una de varias (p. ej. Recta Final o Consecuencias): se cumple con cualquiera terminada.
      if (t._prevAny) {
        const anyOf = t._prevAny.map((en) => byEn[en.toLowerCase()]).filter(Boolean).map((task) => ({ task, status: ['complete'] }));
        if (anyOf.length) t.prereqs.push({ task: anyOf[0].task, status: ['any'], anyOf });
      }
      delete t._prev;
      delete t._prevAny;
    }
    return added.length;
  }

  return { apply };
})();
