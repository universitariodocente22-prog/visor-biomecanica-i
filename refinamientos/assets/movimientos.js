(() => {
  const normal = ['normal', 'Respiración tranquila', 'El diafragma desciende y la caja torácica se expande en la inspiración. En la espiración tranquila vuelven hacia la posición de reposo.', 'oblicua'];
  const gait = ['marcha', 'Marcha', 'Distingue el contacto inicial, el apoyo y el balanceo. En la marcha hay dos periodos de doble apoyo por ciclo.', 'lateral'];
  const flexion = ['flexion-codo', 'Flexión y extensión', 'Compara el brazo fijo alineado con el húmero y el brazo móvil que acompaña el antebrazo.', 'lateral-derecha'];
  const squat = ['sentadilla', 'Descenso y ascenso', 'Observa la flexión de cadera, rodilla y tobillo y la dirección de la carga sobre la barra. El apoyo se mantiene durante todo el ciclo.', 'lateral-oblicua'];
  const curve = [
    ['flexion', 'Flexión', 'La columna se inclina hacia delante en el plano sagital.', 'lateral'],
    ['extension', 'Extensión', 'La columna se inclina hacia atrás en el plano sagital.', 'lateral'],
    ['lateral', 'Inclinación lateral', 'La columna se inclina hacia un lado en el plano frontal.', 'frontal'],
    ['rotacion', 'Rotación axial', 'Los segmentos superiores rotan alrededor del eje longitudinal.', 'superior'],
  ];
  const byPage = {
    9: [gait],
    15: [['sagital','Plano sagital','La flexión se observa de perfil y ocurre alrededor de un eje mediolateral.','lateral'],
      ['frontal','Plano frontal','La abducción aleja el miembro del plano medio.','frontal'],
      ['transversal','Plano transversal','La rotación se observa alrededor de un eje longitudinal.','superior']],
    22: [
      ['traccion','Tracción','Las fuerzas se alejan entre sí a lo largo del eje del fémur.','frontal'],
      ['compresion','Compresión','Las fuerzas se dirigen hacia el centro a lo largo del eje del fémur.','frontal'],
      ['cizalla','Cizallamiento','Las fuerzas opuestas se aplican de forma transversal.','frontal'],
      ['flexion','Flexión','Las cargas transversales tienden a curvar el hueso.','frontal'],
      ['torsion','Torsión','Los momentos opuestos actúan alrededor del eje longitudinal.','oblicua']],
    29: [['rodamiento','Rodamiento','Las superficies cambian los puntos de contacto. Se aísla el componente de giro para estudiarlo.','lateral'],
      ['deslizamiento','Deslizamiento','La superficie se traslada respecto a la otra. Se amplía el desplazamiento para hacerlo visible.','lateral'],
      ['giro','Giro','La superficie gira alrededor de un eje sobre la zona de contacto.','oblicua']],
    33: [flexion], 38: [flexion],
    50: [['base','Cambiar la base de sustentación','Se compara la separación de los apoyos.','frontal'],
      ['altura','Cambiar la altura del centro de masa','La flexión de cadera y rodillas reduce la altura del cuerpo.','lateral']],
    51: [['tobillo','Estrategia de tobillo','El cuerpo se inclina como un bloque alrededor de los tobillos ante una perturbación pequeña.','lateral'],
      ['cadera','Estrategia de cadera','El tronco y las piernas se mueven en sentidos opuestos alrededor de la cadera.','lateral'],
      ['paso','Estrategia de paso','Un pie avanza para ampliar la base de apoyo en la dirección de la perturbación.','lateral']],
    66: [gait],
    72: [['abierta','Cadena abierta','El pie queda libre y la pierna gira respecto al muslo.','lateral'],
      ['cerrada','Cadena cerrada','El pie permanece fijo mientras flexionan la cadera, la rodilla y el tobillo.','lateral']],
    74: [['angulo','Tracción de 45° a 135°','La flecha de tracción y sus componentes longitudinal y perpendicular cambian con el ángulo.','lateral']],
    77: [['primero','Primer género · Cráneo','El eje de apoyo está entre la fuerza y la resistencia.','lateral'],
      ['segundo','Segundo género · Elevación del talón','El peso se sitúa entre el apoyo anterior del pie y la tracción del tendón de Aquiles.','lateral'],
      ['tercero','Tercer género · Flexión de codo','La fuerza del bíceps queda entre el eje del codo y la carga distal.','lateral']],
    78: [flexion],
    88: curve,
    90: [['axial','Carga axial','Las flechas muestran la dirección de la carga sobre el segmento lumbar.','lateral'],
      ['flexion','Flexión con carga','La columna cambia de postura; el modelo muestra el movimiento de forma cualitativa.','lateral']],
    94: [normal], 97: [normal, ['esfuerzo','Inspiración con esfuerzo','La caja torácica y el diafragma recorren una amplitud mayor.','oblicua'], ['forzada','Espiración forzada','El tórax reduce su volumen por debajo de la referencia de reposo en este esquema.','oblicua']], 99: [normal],
    100: [
      ['combinado','Movimientos combinados','La caja torácica aumenta sus diámetros anteroposterior y transversal durante la inspiración.','oblicua'],
      ['bomba','Asa de bomba','Las costillas superiores y el esternón ascienden y avanzan. Obsérvalo de perfil.','lateral'],
      ['balde','Asa de balde','Las porciones laterales de las costillas inferiores ascienden y se separan. Obsérvalo de frente.','frontal']],
    104: [gait, ['trote','Trote','Observa la oscilación de los brazos y la transición entre apoyo y vuelo.','lateral'], ['carrera','Carrera','Se alternan el apoyo de una pierna y el vuelo, cuando los dos pies están en el aire.','lateral']],
    108: [['marcha','Marcha desde arriba','Compara las huellas de la lámina con los apoyos. Un paso va de un pie al otro; una zancada va de un apoyo al siguiente del mismo pie.','superior']],
    116: [squat],
  };
  for (const figure of window.biomecanicaCatalog.figures) {
    if (!byPage[figure.page]) continue;
    figure.anatomy.motion = byPage[figure.page].map(([id,label,guide,view]) => ({id,label,guide,view}));
    figure.anatomy.page = figure.page;
    if ([9, 15, 50, 51, 66, 72, 88, 104, 108, 116].includes(figure.page)) {
      figure.anatomy.fullBody = true;
      figure.anatomy.file = 'persona';
      figure.anatomy.title = figure.page === 116 ? 'Sentadilla con carga externa'
        : 'Modelo musculoesquelético del cuerpo completo';
    }
  }
})();
