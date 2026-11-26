(() => {
  const scenes = {
    esqueleto: 'Esqueleto en posición de referencia',
    persona: 'Figura humana con textura',
    instrumentos: 'Instrumentos de valoración · Demostraciones 3D',
    mmss: 'Miembro superior derecho · Del hombro a los dedos',
    mmii: 'Miembro inferior derecho · De la pelvis a los dedos',
    'hueso-largo': 'Fémur derecho',
    columna: 'Columna vertebral',
    lumbar: 'Columna lumbar y discos',
    torax: 'Caja torácica',
    respiracion: 'Tórax, pulmones y diafragma',
    palancas: 'Esqueleto y segmentos de las palancas',
    planos: 'Esqueleto y planos anatómicos',
  };
  const pages = {
    esqueleto: [50,51],
    instrumentos: [39],
    persona: [9,43,47,54,62,66,104,108],
    mmss: [33,38],
    mmii: [19,72,116],
    'hueso-largo': [22],
    columna: [60,83,85,88],
    lumbar: [90],
    torax: [100],
    respiracion: [94,99],
    palancas: [77],
    planos: [15],
  };
  for (const figure of window.biomecanicaCatalog.figures) {
    const key = Object.keys(pages).find(name => pages[name].includes(figure.page));
    if (!key) continue;
    const file = key === 'planos' || key === 'palancas' ? 'esqueleto' : key;
    figure.anatomy = {file, title: scenes[key], planes: key === 'planos'};
  }
})();
