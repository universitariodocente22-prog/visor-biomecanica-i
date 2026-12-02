(() => {
  const normal = ['normal', 'Respiración tranquila', 'El diafragma desciende y la caja torácica se expande en la inspiración. En la espiración tranquila vuelven hacia la posición de reposo.', 'oblicua'];
  const costalJoints = ['anclajes-costales', 'Articulaciones posteriores',
    'Puntos ocres: cabezas costales. Cuadros turquesa: tubérculos articulados con las apófisis transversas de T1 a T10. Las costillas 11 y 12 carecen de articulación costotransversa.',
    'posterior'];
  const walkingForces = ['marcha', 'Marcha', 'Ocre: peso. Verde: componente vertical de la reacción del suelo en cada apoyo. Azul: dirección de avance. Las flechas indican dirección, sin escala de magnitud.', 'lateral-derecha'];
  const flexion = ['flexion-codo', 'Flexión y extensión', 'Compara el brazo fijo alineado con el húmero y el brazo móvil que acompaña el antebrazo.', 'lateral-derecha'];
  const gaugeExplanation = 'Ubica en el modelo el acromion, el epicóndilo lateral y la estiloides radial. El brazo fijo sigue el húmero y el móvil acompaña el radio.';
  const guideElbow = {phase: .5, label: 'Ver la pose de referencia'};
  const appliedFlexion = ['flexion-codo', 'Flexión y extensión', gaugeExplanation, 'lateral-derecha', guideElbow];
  const squat = ['sentadilla', 'Descenso y ascenso', 'Observa la flexión de cadera, rodilla y tobillo y la dirección de la carga sobre la barra. El apoyo se mantiene durante todo el ciclo.', 'lateral-oblicua'];
  const curve = [
    ['flexion', 'Flexión', 'La línea dorada muestra la inclinación actual y la azul grisácea indica el reposo. Observa la flexión de perfil.', 'lateral'],
    ['extension', 'Extensión', 'Compara con la línea de reposo cómo se inclina el tronco hacia atrás en el plano sagital.', 'lateral'],
    ['lateral', 'Inclinación lateral', 'Compara la posición del tronco con el reposo desde el frente.', 'frontal'],
    ['rotacion', 'Rotación axial', 'Desde arriba, compara la orientación de los hombros con su posición en reposo.', 'superior'],
  ];
  const spinalRegions = [
    ['cervical','Cervical','Recorre las siete vértebras cervicales.','lateral'],
    ['toracica','Torácica','Sigue la región de doce vértebras que se articula con las costillas.','lateral'],
    ['lumbar','Lumbar','Recorre las cinco vértebras lumbares por encima del sacro.','lateral'],
    ['sacra','Sacro','Observa el sacro y su extremo inferior, junto a la unión sacrococcígea.','lateral'],
  ];
  const curves = [
    ['cervical','Lordosis cervical','Observa la convexidad hacia anterior desde la vista lateral.','lateral'],
    ['toracica','Cifosis torácica','Observa la convexidad hacia posterior desde la vista lateral.','lateral'],
    ['lumbar','Lordosis lumbar','Observa la convexidad hacia anterior de la región lumbar.','lateral'],
    ['sacra','Cifosis sacra','Sigue la curvatura del sacro desde la vista lateral.','lateral'],
  ];
  const girdles = 'Ocre: eje entre hombros. Turquesa: eje entre caderas. Desde arriba, compara qué lado se adelanta en cada instante. La separación es el ángulo entre ambos ejes en ese instante.';
  const byPage = {
    9: [walkingForces],
    15: [['sagital','Plano sagital','El eje mediolateral atraviesa de lado a lado y es perpendicular al plano sagital. Observa la flexión de hombro.','oblicua'],
      ['frontal','Plano frontal','El eje anteroposterior atraviesa de delante hacia atrás y es perpendicular al plano frontal. Observa la abducción.','oblicua'],
      ['transversal','Plano transversal','El eje longitudinal es vertical y perpendicular al plano transversal. Observa la rotación de tronco.','oblicua']],
    19: [
      ['hueso','Hueso','Identifica las piezas que sostienen el miembro inferior.','oblicua'],
      ['musculo','Músculo','Compara los grupos superficiales con las estructuras óseas.','oblicua'],
      ['cartilago','Cartílago tibiofemoral','Distingue el recubrimiento esquemático de cóndilos y mesetas tibiales en los compartimentos medial y lateral.','rodilla'],
      ['femoropatelar','Cartílago femoropatelar','La patela se separa y se gira para mostrar su cara posterior. Compara esa superficie con la tróclea situada en el extremo distal del fémur.','femoropatelar'],
      ['meniscos','Meniscos','Observa la meseta tibial desde arriba. El menisco medial tiene forma de C y el lateral es más circular. El fémur se oculta para ver los dos.','meniscos'],
      ['ligamento','Ligamento','Localiza la unión entre fémur y tibia en la cara medial de la rodilla.','rodilla'],
      ['tendon','Tendón','Sigue el tendón calcáneo desde la pierna hasta su inserción.','tobillo'],
    ],
    22: [
      ['traccion','Tracción','Las fuerzas se alejan entre sí a lo largo del eje del fémur.','frontal'],
      ['compresion','Compresión','Las fuerzas se dirigen hacia el centro a lo largo del eje del fémur.','frontal'],
      ['cizalla','Cizallamiento','Las fuerzas opuestas se aplican de forma transversal.','frontal'],
      ['flexion','Flexión','La carga central curva el hueso entre dos apoyos. Azul: cara cóncava, sometida a compresión. Coral: cara convexa, sometida a tracción. Las flechas verdes señalan las reacciones.','frontal'],
      ['torsion','Torsión','El momento aplicado hace girar el extremo proximal alrededor del eje longitudinal. La mordaza fija el extremo distal.','torsion']],
    29: [['rodamiento','Rodamiento','Las superficies cambian los puntos de contacto. Se aísla el componente de giro para estudiarlo.','lateral'],
      ['deslizamiento','Deslizamiento','La superficie se traslada respecto a la otra. Se amplía el desplazamiento para hacerlo visible.','lateral'],
      ['giro','Giro','La superficie gira alrededor de un eje sobre la zona de contacto.','oblicua']],
    33: [appliedFlexion], 38: [appliedFlexion],
    39: [
      ['goniometro','Goniómetro · Escala','Sigue el brazo móvil y la lectura angular mientras cambia la posición.','frontal'],
      ['goniometro-aplicado','Goniómetro · Sobre el codo',gaugeExplanation,'lateral-derecha',guideElbow],
      ['dinamometro','Dinamómetro manual','Observa cómo cambia la indicación al aumentar la fuerza aplicada.','oblicua'],
      ['emg','Electromiografía','Observa los electrodos y el registro ilustrativo de la actividad eléctrica.','frontal'],
      ['plataforma','Plataforma de fuerza','Compara la reacción vertical al trasladarse la carga entre los dos apoyos.','lateral-oblicua'],
      ['opticos','Sistemas ópticos','Sigue los marcadores y su relación con las cámaras durante el movimiento.','frontal'],
    ],
    43: [['proyeccion','Centro de masa y apoyo','Sigue la proyección del centro de masa hasta la base de sustentación.','lateral-oblicua']],
    47: [['alineacion','Referencias de perfil','Compara cada referencia de perfil con la vertical dorada situada por delante del maléolo lateral.','lateral']],
    54: [['silueta','Lectura de la silueta','Sigue las referencias superficiales y su distancia anteroposterior a la vertical dorada.','lateral']],
    60: curves,
    62: [
      ['plomada','Plomada','El peso tensa el hilo y da una referencia vertical para observar el perfil.','lateral'],
      ['cuadricula','Cuadrícula postural','Las líneas ocres proyectan las alturas de cabeza, hombro, pelvis, rodilla y tobillo sobre la cuadrícula de fondo.','frontal'],
      ['foto','Fotogrametría','Observa el eje horizontal de la cámara y cómo su encuadre abarca los puntos de referencia de perfil.','lateral-oblicua'],
    ],
    83: spinalRegions,
    85: spinalRegions,
    50: [['base','Cambiar la base de sustentación','Observa cómo cambia el contorno de la base al separar los pies.','oblicua'],
      ['altura','Cambiar la altura del centro de masa','Compara la altura del punto dorado, que aproxima el centro de masa, mientras se flexionan cadera y rodillas.','lateral-oblicua']],
    51: [['tobillo','Estrategia de tobillo','El cuerpo se inclina como un bloque alrededor de los tobillos ante una perturbación pequeña.','lateral'],
      ['cadera','Estrategia de cadera','El tronco y las piernas se mueven en sentidos opuestos alrededor de la cadera.','lateral'],
      ['paso','Estrategia de paso','Un pie avanza para ampliar la base de apoyo en la dirección de la perturbación.','lateral']],
    66: [walkingForces],
    72: [['abierta','Cadena abierta','La rodilla se extiende con el muslo apoyado en el banco. El pie derecho se desplaza libremente.','lateral-derecha'],
      ['cerrada','Cadena cerrada','Los pies se mantienen apoyados. Los puntos dorados muestran la cadera, la rodilla y el tobillo mientras se flexionan.','lateral-derecha']],
    74: [['angulo','Tracción de 45° a 135°','La flecha de tracción y sus componentes longitudinal y perpendicular cambian con el ángulo.','lateral']],
    77: [['primero','Primer género · Cráneo','El apoyo está entre la fuerza y la resistencia. Las líneas marcan sus brazos de momento.','palanca-craneo'],
      ['segundo','Segundo género · Elevación del talón','La resistencia se sitúa entre el apoyo del antepié y la tracción del tendón de Aquiles.','palanca-pie'],
      ['tercero','Tercer género · Flexión de codo','La fuerza del bíceps se aplica entre el eje del codo y la carga distal. Compara ambos brazos de momento.','palanca-codo']],
    78: [flexion],
    88: curve,
    90: [['axial','Carga axial','Las flechas muestran la dirección de la carga sobre el segmento lumbar.','lateral'],
      ['flexion-libre','Flexión sin carga externa','Observa la inclinación del segmento lumbar con la referencia de reposo al inicio del ciclo.','lateral'],
      ['flexion','Flexión con carga','La carga conserva su peso. Al alejarla, aumenta la distancia horizontal entre la referencia lumbar y la línea de acción del peso.','lateral']],
    94: [normal, costalJoints], 97: [normal, ['esfuerzo','Inspiración con esfuerzo','La caja torácica y el diafragma recorren una amplitud mayor.','oblicua'], ['forzada','Espiración forzada','El tórax reduce su volumen por debajo de la referencia de reposo en este esquema.','oblicua']], 99: [['normal','Respiración tranquila','Sigue las flechas del aire y del diafragma. La presión alveolar cambia respecto a la atmosférica durante el flujo. El volumen es máximo al final de la inspiración.','oblicua'], costalJoints],
    100: [
      ['combinado','Movimientos combinados','La caja torácica aumenta sus diámetros anteroposterior y transversal durante la inspiración.','oblicua'],
      ['bomba','Asa de bomba','Las costillas superiores y el esternón ascienden y avanzan. Obsérvalo de perfil.','lateral'],
      ['balde','Asa de balde','Las porciones laterales de las costillas inferiores ascienden y se separan. Obsérvalo de frente.','frontal'], costalJoints],
    104: [
      ['marcha','Marcha','El talón delantero y el antepié posterior coinciden en el suelo durante el doble apoyo.','lateral-derecha',
        {phase: 0, label: 'Ver doble apoyo de la guía'}],
      ['trote','Trote','Compara el braceo contralateral y el breve intervalo de vuelo de este ejemplo.','lateral-derecha',
        {phase: .425, label: 'Ver el vuelo del trote'}],
      ['carrera','Carrera','Durante el vuelo se separan del suelo ambos pies. Observa la flexión de cadera y rodilla de la pierna que avanza.','lateral-derecha',
        {phase: .93, label: 'Ver fase de vuelo de la guía'}],
      ['marcha-cinturas','Marcha · Cinturas',girdles,'cinturas'],
      ['trote-cinturas','Trote · Cinturas',girdles,'cinturas'],
      ['carrera-cinturas','Carrera · Cinturas',girdles,'cinturas'],
    ],
    108: [['marcha','Marcha desde arriba','Junto al modelo, las huellas muestran un ejemplo sin escala. Ocre: longitud de paso. Violeta: longitud de zancada. Verde: ancho de paso. Toca cada línea para ver su definición.','superior']],
    116: [squat],
  };
  for (const figure of window.biomecanicaCatalog.figures) {
    if (!byPage[figure.page]) continue;
    figure.anatomy.motion = byPage[figure.page].map(([id,label,guide,view,guidePose]) => ({id,label,guide,view,guidePose}));
    figure.anatomy.page = figure.page;
    if ([9, 15, 43, 47, 50, 51, 54, 66, 72, 88, 104, 108, 116].includes(figure.page)) {
      figure.anatomy.fullBody = true;
      figure.anatomy.file = 'persona';
      figure.anatomy.title = figure.page === 116 ? 'Sentadilla con carga externa'
        : 'Modelo musculoesquelético del cuerpo completo';
    }
  }
})();
