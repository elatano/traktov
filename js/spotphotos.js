// Foto de la wiki para cada lugar posible de un objeto, cruzada a mano: la wiki numera los lugares
// ("First spawn…", "Spawn 3") con su foto pero no da coordenadas, y tarkov.dev da coordenadas sin
// número. Se cruzaron con el mapa numerado de la wiki, las descripciones (piso, esquina, puerta) y la
// altura de cada punto. sure: false = probable (el popup lo dice y deja corregirlo).
// Clave: id del objetivo -> posición del lugar tal como la da tarkov.dev ("x,y,z").
window.TT = window.TT || {};

TT.spotphotos = {
  // Paramédico: mapa de ambulancias numerado de la wiki.
  '64f3176921045e77405d63ba': {
    '83.31,0.36,-10.5': { n: 1, sure: true, photos: ['Ambulances Again 7.png', 'Ambulances Again 7 Location.png'] },
    '104.72,-1.58,54.65': { n: 2, sure: true, photos: ['Ambulances Again 4.png', 'Ambulances Again 4 Location.png'] },
    '-54.75,2.21,199.35': { n: 3, sure: true, photos: ['Ambulances Again 1.png', 'Ambulances Again 1.1.png'] },
    '131.6,3.78,239.37': { n: 4, sure: true, photos: ['Ambulances Again 3.png', 'Ambulances Again 3 Location.png'] },
    '-9.22,2.75,340.89': { n: 5, sure: true, photos: ['Ambulances Again 2.png', 'Ambulances Again 2.1.png'] },
    '157.92,3.66,455.96': { n: 8, sure: true, photos: ['Ambulances Again 6.png', 'Ambulances Again 6 Location.png'] },
    '311.46,3.4,413.37': { n: 7, sure: true, photos: ['Ambulances Again 8.png', 'Ambulances Again 8.1.png'] },
    '223.66,3.47,369.44': { n: 6, sure: true, photos: ['Ambulances Again 5.png', 'Ambulances Again 5.1.png'] },
  },
  // La Receta Secreta: puesto de seguridad (oeste) y oficina TerraGroup (este). Una foto del 2º lugar
  // trae en el nombre la posición del juego (44.3, -59.4).
  '64f6aafd67e11a7c6206e0d1': {
    '58.48,0.92,-72.76': { n: 1, sure: true, photos: ['Beyond the Red Meat Location 1.png', 'TerraGroup security armory Way 1.png', 'TerraGroup security armory Way 2.png'] },
    '41.59,1.58,-53.94': { n: 2, sure: true, photos: ['Beyond the Red Meat Location 2 2.png', '2023-09-07-14-30- 44.3, 1.7, -59.4 0.1, -0.2, 0.0, 1.0 6.51 (0).png', 'TerraGroup MeetingRoom LockedDoor.png'] },
    '-28.51,7.38,-117.11': { n: 3, sure: true, photos: ['Image (52).png', 'Image (51).png', 'Beyond the Red Meat 2 31.png'] },
    '-27.51,7.43,-109.47': { n: 4, sure: true, photos: ['Beyond the Red Meat 2 43.png', 'Beyond the Red Meat 2 42.png'] },
    '-41.17,7.61,-110.09': { n: 5, sure: true, photos: ['Beyond the Red Meat 2 33.png', 'Beyond the Red Meat 2 32.png'] },
  },
  // Más allá de la Carne Roja (Beluga): el único punto del piso de abajo es la barra ovalada; los del
  // piso de arriba (barra, cocina, oficina del director) no se distinguen bien en el plano.
  '64f6a9e6dd44b6417729b535': {
    '-41.38,5.91,-42.93': { n: 1, sure: true, photos: ['BeyondTheRedMeatSpawn0201.png', 'BeyondTheRedMeatSpawn0202.png'] },
    '-26.15,10.63,-56.08': { n: 2, sure: false, photos: ['Beyond the Red Meat Part 1 3rd spawn far.png', 'Beyond the Red Meat Part 1 3rd spawn.png'] },
    '-42.79,10.11,-66.41': { n: 3, sure: false, photos: ['BeyondTheRedMeatSpawn0101.png', 'BeyondTheRedMeatSpawn0102.png'] },
    '-29.3,10.1,-70.15': { n: 4, sure: false, photos: ['The Red Meat Part 1 4th spawn far.png', 'The Red Meat Part 1 4th spawn close.png'] },
  },
  // Propiedades en Todas Partes: los tres puntos están en el segundo piso (lugares 3 a 6 de la wiki);
  // dos en la misma oficina y uno en la otra, pero no está claro cuál es la de la derecha.
  '6581676e7a18ff402fd23e68': {
    '-66.81,7.97,459.45': { n: 3, sure: false, photos: ['Properties All Around Spawn 3.png'] },
    '-66.81,7.44,453.45': { n: 4, sure: false, photos: ['Properties All Around Spawn 4.png'] },
    '-41.54,8.56,455.15': { n: 5, sure: false, photos: ['Properties All Around Spawn 5.png'] },
  },
  // Secretos de la Polikhim (Customs): la wiki da las esquinas del área de experimentos; el punto más
  // alto de la esquina suroeste es el de la silla. Los dos del almacén no se distinguen.
  '66ab97a5c74ce045d6c32578': {
    '88.47,4.67,-142.77': { n: 3, sure: true, photos: ['MarathonSecretsOfPolikhimCustoms3.png'] },
    '88.06,5.21,-146.93': { n: 4, sure: true, photos: ['MarathonSecretsOfPolikhimCustoms4.png'] },
    '92.36,4.67,-161.48': { n: 5, sure: true, photos: ['MarathonSecretsOfPolikhimCustoms5.png'] },
    '87.87,4.69,-162.6': { n: 6, sure: true, photos: ['MarathonSecretsOfPolikhimCustoms6.png'] },
    '81.09,4.7,-152.63': { n: 1, sure: false, photos: ['MarathonSecretsOfPolikhimCustoms1.png'] },
    '76.28,4.64,-151.66': { n: 2, sure: false, photos: ['MarathonSecretsOfPolikhimCustoms2.png'] },
  },
  // Vigilándote (habitación 215): el punto junto a la pared exterior es el del alféizar.
  '639136fa9444fb141f4e6eef': {
    '-70.08,5.75,69.44': { n: 1, sure: true, photos: ['RecordingsFlashSpawn1.png'] },
    '-65.26,5.89,66.36': { n: 2, sure: true, photos: ['RecordingsFlashSpawn2.png'] },
  },
  // El Otro Lado: cuartos marcados. La posición es la de la cerradura de cada llave (tarkov.dev) y la wiki
  // separa sus fotos por cuarto. lugar: nombre que se muestra en el globo; llave: la que lo abre.
  'kb-to-the-light-the-other-side-1': {
    '-157.88,-8.16,72.87': { n: 1, sure: true, lugar: TX('Cuarto RB-BK, subterráneo de Black Pawn'), llave: '5d80c60f86f77440373c4ece', photos: ['2019-10-28marked.png', 'RB-BK1.png', 'RB-BK lock location.png'] },
    '-120.25,-13.48,27.7': { n: 2, sure: true, lugar: TX('Cuarto RB-PKPM, en los túneles, junto a la oficina de mando'), llave: '5ede7a8229445733cb4c18e2', photos: ['RBPKPM Entrance.png', 'PKPM-Room.png', 'RB-PKPM.png'] },
    '189.65,-5.8,-224.79': { n: 3, sure: true, lugar: TX('Cuarto RB-VO, edificio de seguridad'), llave: '5d80c62a86f7744036212b3f', photos: ['RB-VO.png', 'RB-VO lock location.png'] },
  },
  'kb-to-the-light-the-other-side-2': {
    '-133.47,9.71,272.93': { n: 1, sure: true, lugar: TX('Cuarto de la fábrica abandonada'), llave: '63a3a93f8a56922e82001f5d', photos: ['FactoryMarkedRoomDoor.png', 'FactoryMarkedRoomInside3.png', 'FactoryMarkedRoomOutside.png', 'MarkedRoomFromStairsView.png', 'AbandonedFactoryNorthernBuilding.png'] },
    '186.18,0.85,227.44': { n: 2, sure: true, lugar: TX('Cuarto de Chekannaya 13'), llave: '64ccc25f95763a1ae376e447', photos: ['Mysterious key room door.png', 'Mysterious key room.png', 'Mysterious key building entrance.png', 'Mysterious key path1.png', 'Mysterious key path2.png', 'Mysterious key path3.png', 'Mysterious marked key onmap.png'] },
  },
};
