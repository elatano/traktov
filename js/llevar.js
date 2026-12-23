// "Qué llevar": ítems que piden los pasos de Historia. Las misiones normales salen de tarkov.dev, pero la
// Historia no está ahí: esta tabla se hizo a mano con las tablas "Related Quest Items" de la wiki (07-12-2026).
// step = objetivo en inglés (como en la wiki), map = mapa donde se usa, items = página de la wiki de cada
// ítem (varias = sirve cualquiera), key = es una llave o tarjeta.
window.TT = window.TT || {};

// Nombres de los capítulos como salen en el juego en español.
TT.capituloEs = TX.en ? {} : {
  'The Ticket': 'El Billete', 'They Are Already Here': 'Ellos Ya Están Aquí', 'Accidental Witness': 'Testigo Accidental',
  'Blue Fire': 'Fuego Azul', 'The Unheard': 'Los Inauditos',
};

TT.llevarHistoria = [
  { chapter: 'They Are Already Here', step: "Locate the cult victim's apartment", map: 'streets-of-tarkov', items: ["Cult victim's apartment key"], key: true },
  { chapter: 'They Are Already Here', step: 'Obtain more information about the Eye of the World', map: 'customs', items: ['Dorm room 314 marked key'], key: true },
  { chapter: 'They Are Already Here', step: 'Obtain more information about the Eye of the World', map: 'streets-of-tarkov', items: ['Abandoned factory marked key'], key: true },
  { chapter: 'They Are Already Here', step: 'Obtain more information about the Eye of the World', map: 'reserve', items: ['RB-BK marked key', 'RB-VO marked key', 'RB-PKPM marked key'], key: true },
  { chapter: 'They Are Already Here', step: 'Repair the Sordi tower', map: 'shoreline', items: ['Toolset'] },
  { chapter: 'They Are Already Here', step: "Gain access to NGO Cobalt's secret facility", map: 'interchange', items: ['Station 14-4 KORD Arshavin K. pass (Restored)'], key: true },
  { chapter: 'They Are Already Here', step: 'Install a flash drive to download the data', map: 'interchange', items: ['Secure Flash drive'] },
  { chapter: 'The Ticket', step: "Collect the RFID card encryption device to activate Kruglov's keycard", map: 'streets-of-tarkov', items: ["Elektronik's key"], key: true },
  { chapter: 'The Ticket', step: "Launch a yellow signal flare in front of ULTRA's main entrance on Interchange", map: 'interchange', items: ['RSP-30 reactive signal cartridge (Yellow)', '26x75mm flare cartridge (Yellow)'] },
  { chapter: 'The Ticket', step: 'Obtain the Laboratory master pass', map: 'the-lab', items: ['TerraGroup Labs keycard (Black)'], key: true },
  { chapter: 'Accidental Witness', step: 'Find out what Kozlov was involved in', map: 'customs', items: ['Dorm room 110 key'], key: true },
  { chapter: 'Accidental Witness', step: "Access Skier's accomplice's apartment", map: 'streets-of-tarkov', items: ['Zmeisky 3 apartment key'], key: true },
  { chapter: 'Accidental Witness', step: "Investigate Reshala's bunkhouse", map: 'customs', items: ["Reshala's bunkhouse key"], key: true },
  { chapter: 'Blue Fire', step: 'Plant the hacking device in the server room in the Lab', map: 'the-lab', items: ['Local network hacking device'] },
  { chapter: 'Boreas', step: 'Repair the equipment under the cellular tower on Woods', map: 'woods', items: ['Toolset'] },
  { chapter: 'Boreas', step: 'Launch a yellow signal flare at the Woods transit on Reserve', map: 'reserve', items: ['RSP-30 reactive signal cartridge (Yellow)', '26x75mm flare cartridge (Yellow)'] },
];
