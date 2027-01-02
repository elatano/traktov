// Salidas que hay que activar antes (palanca, botón…) y dónde se activan. tarkov.dev no relaciona bien
// cada salida con su palanca (le pone las mismas a todas las del mapa): el cruce se hizo a mano con los
// nombres y posiciones de sus interruptores y las tablas de extracción de la wiki (06-12-2026).
// steps: en orden, p = posición del juego, img = número de foto de js/salidas.js donde se ve.
// end: lo que falta hacer en la salida misma.
window.TT = window.TT || {};

TT.palancas = {
  exits: {
    'the-lab': {
      lab_Elevator_Med: { steps: [{ p: [-124.76, -2.32, -313.81], es: TX('Sube la palanca de energía'), img: 1 }], end: TX('Llama el ascensor, entra y aprieta el botón de adentro') },
      lab_Elevator_Main: { steps: [{ p: [-271.44, -2.38, -366.1], es: TX('Sube la palanca de energía'), img: 1 }], end: TX('Llama el ascensor, entra y aprieta el botón de adentro') },
      lab_Elevator_Cargo: { steps: [{ p: [-121.01, -2.84, -353.55], es: TX('Sube la palanca de energía'), img: 1 }], end: TX('Llama el ascensor, entra y aprieta el botón de adentro (un solo uso)') },
      lab_Parking_Gate: { steps: [{ p: [-243.44, 5.08, -382.51], es: TX('Abre el portón desde la consola'), img: 1 }], end: TX('Sal por el portón') },
      lab_Hangar_Gate: { steps: [{ p: [-170.18, 5.19, -281.51], es: TX('Abre el portón desde la consola'), img: 1 }], end: TX('Sal por el portón') },
      lab_Under_Storage_Collector: { steps: [{ p: [-136.76, -2.83, -254.51], es: TX('Aprieta el botón de la bomba'), img: 1 }], end: TX('Espera unos 80 segundos a que baje el agua') },
    },
    customs: {
      ex_customs_pmc_zb1013: { steps: [{ p: [352.23, 2.61, -40.81], es: TX('Sube la palanca (Almacén Nº4)'), img: 1 }], end: TX('Entra por el sótano') },
    },
    reserve: {
      EXFIL_Bunker: { steps: [{ p: [-60.76, -5.55, 78.23], es: TX('Sube la palanca (suena una sirena)'), img: 1 }], end: TX('Queda abierta 4 minutos') },
      EXFIL_Bunker_D2: { steps: [{ p: [-117.18, -12.95, 22.67], es: TX('Sube la palanca de energía'), img: 1 }], end: TX('Aprieta el botón junto a la puerta corredera') },
    },
    interchange: {
      ex_interchange_pmc_saferoom: { steps: [
        { p: [-201.11, 23.19, -357.83], es: TX('Da la energía en la estación eléctrica') },
        { p: [-51.55, 36.86, -125.44], es: TX('Tira la cadena del urinario (Burger Spot)') },
      ], end: TX('Pasa la tarjeta Object #11SR y cierra la puerta con el botón de adentro') },
    },
    // El interruptor está en la escena del juego (INTERACTIVE_EOL_water); qué hace, en la wiki.
    'end-of-the-line': {
      eol_water_exit: { steps: [{ p: [61.51, -10.88, -13.19], es: TX('Baja el agua con el interruptor de la sala de control de la estación') }], end: TX('Baja por la escalera del túnel de carga, sin mochila') },
    },
  },
  // Qué pide cada salida, por su nombre en inglés (tablas de extracción de la wiki, 02-01-2027). En la temporada mandan sus propias notas.
  pide: (() => {
    const coop = TX('Un PMC y un Scav tienen que salir juntos'), luz = TX('Dispara una bengala verde al cielo dentro de la zona de la salida'), auto = TX('Auto pagado: se paga por persona, hasta 4 jugadores'),
      verde = TX('No siempre está abierta: bengalas verdes encendidas = abierta'), roca = TX('Pide piolet Red Rebel y paracord, sin chaleco antibalas'), sin = TX('Sin mochila'), llave = (k) => TX`Pide la ${k}`, nota = (k) => TX`Pide la nota con la palabra clave ${k}`, minas = TX('Pide el mapa del campo de minas');
    return {
      customs: { 'Boiler Room Basement (Co-op)': coop, 'Dorms V-Ex': auto, 'Old Gas Station': verde, 'Railroad Passage (Flare)': luz, "Smugglers' Boat": nota('Voron'), "Smugglers' Bunker (ZB-1012)": nota('Voron'), 'ZB-1013': llave('ZB-1013 key') },
      woods: { 'Bridge V-Ex': auto, 'Friendship Bridge (Co-Op)': coop, 'Power Line Passage (Flare)': luz, 'Railway Bridge to Tarkov': minas, 'RUAF Gate': verde, 'ZB-014': verde, 'ZB-016': verde },
      factory: { Cellars: llave('Factory emergency exit key'), 'Med Tent Gate': llave('Factory emergency exit key'), "Smugglers' Passage": nota('Ark') },
      interchange: { 'Path to River (Flare)': luz, 'Power Station V-Ex': auto, 'Scav Camp (Co-Op)': coop },
      shoreline: { "Climber's Trail": roca, 'Mountain Bunker': nota('Heartbeat'), 'Pier Boat': verde, 'Road to North V-Ex': auto, "Smugglers' Path (Co-op)": coop },
      reserve: { 'Armored Train': TX('El tren llega cuando quedan entre 16 y 12 minutos y se va a los 7'), 'Cliff Descent': roca, 'Exit to Woods': minas, 'Scav Lands (Co-Op)': coop, 'Sewer Manhole': sin },
      lighthouse: { 'Armored Train': TX('El tren llega cuando quedan entre 20 y 15 minutos y se va a los 7'), 'Mountain Pass': roca, 'Passage by the Lake': minas, 'Road to Reserve V-Ex': auto, 'Side Tunnel (Co-Op)': coop },
      'streets-of-tarkov': { Courtyard: verde, 'Klimov Street (Flare)': luz, 'Pinewood Basement (Co-Op)': coop, 'Primorsky Ave Taxi V-Ex': auto, "Smugglers' Basement": nota('Onyx') },
      'ground-zero': { 'Mira Ave (Flare)': luz, 'Police Cordon V-Ex': auto, 'Scav Checkpoint (Co-op)': coop, 'Tartowers Sales Office': nota('Adaptation') },
      'the-lab': { 'Ventilation Shaft': sin },
      'the-labyrinth': { "Ariadne's Path": llave('Ariadne symbol key'), 'The Way Up': TX('Se abre a los 15 minutos de empezar') },
      icebreaker: { Helicopter: TX('Dispara una bengala verde al cielo dentro de la zona de la salida y espera el helicóptero') },
      'end-of-the-line': { "Povodyr's Path": TX('Pide el mapa de Povodyr') },
    };
  })(),
  // Nombres de los interruptores (tarkov.dev solo los tiene en inglés).
  es: {
    'Med Elevator Power Button': 'Energía del Ascensor del Bloque Médico',
    'Med Elevator Call Button': 'Llamar el Ascensor del Bloque Médico',
    'Med Elevator Extract Button': 'Botón de salida del Ascensor del Bloque Médico',
    'Main Elevator Power Button': 'Energía del Ascensor Principal',
    'Main Elevator Call Button': 'Llamar el Ascensor Principal',
    'Main Elevator Extract Button': 'Botón de salida del Ascensor Principal',
    'Cargo Elevator Power Button': 'Energía del Ascensor de Mercancías',
    'Cargo Elevator Call Button': 'Llamar el Ascensor de Mercancías',
    'Cargo Elevator Extract Button': 'Botón de salida del Ascensor de Mercancías',
    'Hangar Gate Switch': 'Consola del Portón del Hangar',
    'Parking Gate Switch': 'Consola del Portón del Garaje',
    'Sewage Conduit Pump Button': 'Bomba del Conducto de Aguas Residuales',
    'Water Level Switch': 'Nivel del agua (Conducto de Aguas Residuales)',
    'Containment Block Power Switch': 'Energía del bloque de contención',
    'Alarm Switch': 'Interruptor de alarma',
    'ZB-013 Power Switch': 'Palanca de la salida ZB-1013',
    'Lightkeeper Switch': 'Interruptor del Farero',
    'Bunker Hermetic Door Power Switch': 'Palanca de la Puerta hermética del búnker',
    'D-2 Power Switch': 'Energía de la salida D-2',
    'D-2 Door Switch': 'Botón de la puerta D-2',
    'Mall Main Power Switch': 'Energía del centro comercial',
    'Non-Kiba Alarms Switch': 'Alarmas (menos Kiba)',
    'Alarms Switch': 'Alarma de Kiba',
    'Saferoom Exfil Switch': 'Botón de la Habitación Segura',
    'Saferoom Exfil Unlock Switch': 'Urinario que abre la Habitación Segura',
    'Object 14 Container Switch': 'Palanca del contenedor Object 14',
    'Sealed Door': 'Puerta sellada',
    'Fire Trap Switch': 'Trampa de fuego',
    'Toxic Pool Trap Switch': 'Trampa de la piscina tóxica',
    'Shotgun Trap Switch': 'Trampa de escopeta',
    'Toxic Puddle Trap Switch': 'Trampa del charco tóxico',
    'Steam Trap Switch': 'Trampa de vapor',
  },
};
