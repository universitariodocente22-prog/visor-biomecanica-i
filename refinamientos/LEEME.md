# Visor de Biomecánica I

Texto guía del Lic. Luis Fernando Castro Azúa, Universidad Nacional del Oriente. El catálogo incorpora las ilustraciones seleccionadas de las diez unidades del texto guía.

## Abrir el visor

1. Descomprime todo el ZIP.
2. Abre `index.html` en el navegador y pulsa **Modo sin cámara** para consultar las ilustraciones y fichas.
3. Para habilitar la cámara y la actividad 3D en una computadora con Python 3, ejecuta `python abrir_visor.py` dentro de la carpeta. En Windows también puedes usar `py abrir_visor.py`. El programa abre el navegador y muestra la dirección local.

## Usar la cámara con la guía

1. Pulsa **Abrir cámara** y concede permiso.
2. Encuadra una ilustración del texto guía y espera a que aparezca el modelo sobre la página.
3. Usa **Ver puntos** si quieres consultar las fichas.

Para usar la cámara desde un celular, sirve la carpeta completa desde un sitio con HTTPS y abre esa dirección en el navegador del equipo. El lanzador de Python está pensado para la computadora donde se ejecuta. El reconocimiento se realiza en el navegador.

En las ilustraciones anatómicas, **Ver modelo 3D** abre una geometría que puedes girar arrastrando, acercar con dos dedos e inspeccionar desde las vistas frontal, lateral, posterior y superior. Toca una estructura para identificarla. Al detectar esas ilustraciones con la cámara, se muestra el modelo anclado a la página. Puedes cambiar a las fichas con **Ver puntos**.

Los modelos muestran anatomía de referencia. En las láminas de movimiento, complementan la ilustración que muestra la postura o el gesto. Los gráficos y mapas conservan sus puntos interactivos. La página 78 también incluye el ejercicio numérico de momentos del piloto.

## Material y pruebas


El seguimiento en vivo con el teléfono y el libro impreso se comprueba en condiciones de aula.

El paquete incluye localmente MindAR 1.2.5 y Three.js r147 con sus licencias en `vendor/`.

## Atribución de los modelos 3D

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

[Fuente y licencia](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html) · [Datos originales](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html)

Adaptaciones realizadas para el visor. Se seleccionaron estructuras de los archivos IS-A y PART-OF v4.0, se convirtieron las unidades y los ejes, se simplificaron algunas mallas y se añadieron materiales y nombres en español.

## Movimientos biomecánicos

Abre un modelo y elige su movimiento. Puedes reproducirlo, pausarlo o recorrerlo con el control deslizante. En la página 100, **Asa de bomba** orienta el modelo de perfil y señala el movimiento anterior y superior del esternón. **Asa de balde** orienta el modelo de frente y señala la expansión lateral de las costillas. El modo combinado muestra ambos. Las animaciones son esquemas didácticos cualitativos y sus amplitudes no representan mediciones clínicas.

## Cámara AR automática

Pulsa **Abrir cámara** y encuadra una ilustración del texto guía. La cámara elige el contenido y lo ancla a la imagen que reconoce. En **Modo sin cámara** se puede buscar una ilustración por unidad. El catálogo excluye mapas de contenidos, tablas y gráficas independientes; las ilustraciones repetidas comparten objetivo.

El personaje con textura que se usa para estudiar la marcha, el trote y la carrera procede de [Locomotion collection · Sam](https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-sam-3d-person-animated-dc23800f), Innerscene, adaptado de MakeHuman, CC0. El archivo se adaptó para reducir el peso de las texturas y se añadieron indicadores didácticos de contacto. Los modelos de extremidades muestran los segmentos completos del lado derecho y grupos musculares seleccionados del atlas BodyParts3D.

## Refinamiento anatómico

Los modelos de tórax incorporan materiales diferenciados para hueso, cartílago, músculo y pulmón. En las escenas de ventilación, los extremos costales de los cartílagos acompañan a las costillas y sus extremos mediales al esternón. El diafragma desciende y su cúpula se aplana durante la inspiración. Las amplitudes respiratorias se ajustaron para la enseñanza y son cualitativas.

El selector **Estructuras visibles** permite aislar el esqueleto o los tejidos blandos, según la ilustración. Se incorporaron las cuatro piezas musculares del manguito rotador, el braquial y el braquiorradial en el miembro superior, y los isquiotibiales, el sóleo y el fibular largo en el inferior. Las inserciones próximas al codo, la rodilla y el tobillo siguen una deformación didáctica cuando gira el segmento correspondiente.

Los cinco lóbulos pulmonares proceden de [Z-Anatomy / Lluís Vinent Juanico y colaboradores](https://github.com/LluisV/Z-Anatomy/blob/PC-Version/Resources/Models/FBX/VisceralSystem100.fbx) mediante la [adaptación GLB de Allied Health Exam](https://alliedhealthexam.com/anatomy/viewer?model=lungs). Se simplificaron las superficies, se ajustaron al espacio de la caja torácica del atlas, se cambiaron materiales y se tradujeron los rótulos. El archivo `assets/modelos/lobulos-pulmonares.glb` y su adaptación visual se distribuyen bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Cinemática de marcha y carrera

La marcha usa un ciclo de la cinemática de referencia [Gait2392](https://github.com/opensim-org/opensim-models/tree/master/Pipelines/Gait2392_Simbody) de OpenSim, y la carrera usa un ciclo de [Hamner, Seth y Delp](https://github.com/opensim-org/opensim-models/tree/master/Pipelines/Hamner). Los intervalos de apoyo se obtuvieron de las señales de fuerza vertical de los ensayos (umbral de 20 N). Los ángulos se remuestrearon y adaptaron al personaje para mostrar los gestos en el sitio, en bucle y a velocidad de estudio. El braceo en marcha y el ciclo de trote son ilustrativos. Los marcadores señalan contacto cualitativo y no indican magnitud de carga.

La ilustración de apertura de la Unidad IX (página 104) compara el doble apoyo de la marcha con el vuelo de la carrera. Los botones de la escena pausan un instante representativo de cada ciclo y recuperan el perfil de la guía. La línea inferior muestra el nivel de referencia del suelo. Los marcadores indican el estado de contacto según los ciclos. En la capa anatómica, las superficies inferiores de las mallas de los pies sirven para ajustar el contacto de marcha y carrera al plano del suelo y dejar espacio libre bajo ambos pies en los intervalos de vuelo de la carrera. La adaptación conserva las longitudes del muslo y la pierna. El ajuste es geométrico y la holgura añadida es ilustrativa. En el trote el estado de apoyo se estima por la altura de los pies en el ciclo Jog de Innerscene. La capa anatómica sigue esa estimación para ajustar los apoyos y dejar espacio libre bajo ambos pies en el breve vuelo. Las poses y su duración son ilustrativas.

En la página 104, los modos «Cinturas» muestran desde arriba la orientación de los hombros y la pelvis durante cada ciclo. Los ángulos se obtienen de los centros articulares del personaje proyectados en el plano transversal. El avance relativo de cada lado y la separación angular instantánea entre ejes permiten comparar las poses. Esta separación geométrica se distingue de un desfase temporal del ciclo. En marcha, la coordinación axial cambia con la velocidad. [Coordinación pelvis–tórax durante la marcha](https://pubmed.ncbi.nlm.nih.gov/12297252/).

## Articulaciones posteriores de la caja torácica

En las páginas 94, 99 y 100, los puntos ocres señalan la referencia de la cabeza costal y los cuadros turquesa el tubérculo próximo a la apófisis transversa de la vértebra correspondiente. Las costillas 11 y 12 conservan el marcador de cabeza costal. Los marcadores indican zonas anatómicas aproximadas sobre BodyParts3D. El movimiento usa un pivote fijo en la cabeza y muestra el desplazamiento resultante del tubérculo. La orientación de las facetas y la cinemática de contacto requieren una segmentación más detallada. [Anatomía costovertebral y costotransversa](https://pmc.ncbi.nlm.nih.gov/articles/PMC9148345/).

## Escenas con detalle anatómico

El modo sin cámara usa iluminación de estudio y relieve de superficie para distinguir hueso, cartílago, músculos y lóbulos pulmonares. El relieve y los tonos son una interpretación visual aplicada a las mallas del atlas. La figura vestida incorpora el mapa de piel original de MakeHuman a 2048 × 2048, [publicado como CC0 en el paquete de activos del sistema](https://www.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html).

Los planos anatómicos, las estrategias posturales, las cadenas cinemáticas, los movimientos de la columna, la marcha, la carrera y la sentadilla se exploran con un modelo musculoesquelético de cuerpo completo. Su vista de tejidos blandos incluye piezas bilaterales del torso, los brazos y las piernas. Los componentes nuevos del torso proceden del atlas BodyParts3D y algunas piezas se reflejaron de un lado al otro para la presentación didáctica. En la sentadilla, la barra y los vectores muestran el agarre y la dirección de las fuerzas. El movimiento y las cargas de esta escena son ilustrativos.

Las escenas de goniometría incorporan un instrumento graduado y una lectura de flexión ilustrativa. En carga ósea, la deformación se amplificó para distinguir carga axial, cizallamiento, flexión y torsión. Las escenas respiratorias conservan las costillas, los cartílagos, los intercostales, los lóbulos pulmonares y el diafragma como estructuras que se pueden explorar por capas.

## Animaciones guiadas de las ilustraciones restantes

El catálogo activa una demostración en cada una de sus 27 ilustraciones. El miembro inferior distingue el tendón calcáneo de BodyParts3D (FJ1405) y las representaciones esquemáticas de cartílago y ligamento colateral medial. Los cinco instrumentos de valoración incluyen registros y vectores ilustrativos. Las escenas posturales muestran referencias de superficie o una proyección estimada del centro de masa, y las escenas de columna recorren la anatomía vértebra por vértebra.

## Referencias del goniómetro en el codo

Las páginas 33 y 38 y el modo aplicado de la página 39 señalan tres referencias aproximadas sobre BodyParts3D. El acromion orienta el brazo fijo, el epicóndilo lateral indica dónde se centra el instrumento y la estiloides radial acompaña al brazo móvil. La página 39 conserva una demostración de la escala con el instrumento aislado. El ángulo de la pose aplicada representa la flexión respecto del reposo de la malla. [Referencias de goniometría](https://bcak.bc.ca/documents/315/BCAK-FASE-Manual-Sept-2022.pdf#page=112).

## Cartílago de la rodilla

En la página 19, el cartílago tibiofemoral muestra los cóndilos femorales y las mesetas tibiales. El modo femoropatelar muestra el recubrimiento anterior de la tróclea femoral y la cara posterior de la patela. La patela se separa y gira de forma didáctica para que se vean ambas superficies. El modo Meniscos muestra la meseta tibial desde arriba y separa el menisco medial en C del lateral más circular. Las cuñas se ajustan a la superficie de la tibia y sus extremos quedan hacia el área intercondílea. La extensión de los recubrimientos y de los meniscos se aproxima sobre las mallas óseas del atlas. Las raíces y el movimiento meniscal requieren otra segmentación. [Anatomía de los meniscos](https://www.ncbi.nlm.nih.gov/books/NBK519494/). [Articulaciones de la rodilla](https://openstax.org/books/anatomy-and-physiology-2e/pages/9-6-anatomy-of-selected-synovial-joints).

## Dirección de fuerzas durante la marcha

Las ilustraciones de apertura de las páginas 9 y 66 muestran el peso, el apoyo y la dirección de avance. En el visor, la flecha verde de cada pie nace en el marcador de apoyo y señala la componente vertical de la reacción del suelo mientras dura el contacto. En doble apoyo aparecen dos flechas. Se superponen a la figura para que su dirección y origen sean visibles desde el perfil. La flecha azul señala hacia delante mientras el modelo reproduce la marcha en el sitio. Se usa la pelvis como referencia visual aproximada para colocar el indicador del peso. Las flechas son cualitativas y tienen longitud fija. El marcador plantar representa una referencia del apoyo, diferenciada del centro de presión medido en una plataforma. Para la distinción entre componentes de la reacción del suelo, véase [Muscle forces and the demands of turning while walking](https://pmc.ncbi.nlm.nih.gov/articles/PMC12182865/).

## Variables espaciales de la marcha

La página 108 compara tres huellas esquemáticas con la marcha animada. Las longitudes de paso y zancada se miden en la dirección de avance. El ancho de paso se mide perpendicular a esa dirección. Toca las líneas para identificar cada distancia. Las huellas son un ejemplo independiente del ciclo y se presentan sin escala. Los puntos claros representan referencias de talón. [Definiciones operativas de las variables espaciales](https://pmc.ncbi.nlm.nih.gov/articles/PMC5540886/).

## Planos y ejes anatómicos

La página 15 muestra cada plano junto con el eje de referencia perpendicular. Se puede identificar el eje al tocarlo. Los ejes están dibujados en el centro del esquema corporal, como en la figura 3 del texto guía. Para localizar el eje de una articulación concreta, toma como referencia sus superficies articulares y el movimiento representado. [Referencia visual de planos y ejes](https://www.govinfo.gov/content/pkg/GOVPUB-D101-PURL-LPS122841/pdf/GOVPUB-D101-PURL-LPS122841.pdf#page=31).

## Flexión y torsión del fémur

La página 22 representa la flexión mediante una carga central, dos apoyos y dos reacciones del mismo tamaño. Los apoyos coinciden con vértices de la malla. Las líneas azul y coral identifican la cara cóncava comprimida y la cara convexa traccionada en el esquema de flexión. La torsión aplica un momento con el extremo distal fijo. Se conserva la geometría de reposo del fémur. En ambos esquemas la deformación se amplifica para observarla. Las flechas representan direcciones y las deformaciones carecen de escala clínica. [Tipos de carga mecánica en el tejido óseo](https://trepo.tuni.fi/bitstream/10024/152784/2/978-952-03-3166-5.pdf#page=37) · [Flexión en tres puntos y caras de tensión y compresión](https://www.med.upenn.edu/pcmd/biomechanics-3pt-4pt-bending).

## Centro de masa y base de sustentación

Las páginas 43 y 50 trazan la envolvente de dos huellas aproximadas ligadas a los pies del modelo. El punto dorado sigue la pelvis con un desplazamiento fijo como referencia visual del centro de masa. La línea vertical permite comparar su altura y su proyección con la base de apoyo. La aproximación corresponde a la postura ilustrada y carece de mediciones de presión y masa por segmentos. [Proyección del centro de masa y estabilidad estática](https://pubmed.ncbi.nlm.nih.gov/15519333/) · [Envolvente de los contactos plantares](https://pmc.ncbi.nlm.nih.gov/articles/PMC7739623/).

## Referencias de perfil

La figura 2 de la página 47 y la ilustración de apertura de la página 54 emplean una vertical de referencia. En el visor se sitúa por delante del maléolo lateral y se dibuja encima de la silueta para que se lea a escala de teléfono. Los marcadores aproximan las referencias de oreja, acromion, trocánter mayor, rodilla y maléolo a partir de la figura digital. Las líneas muestran la separación anteroposterior en el plano del perfil. La vertical es orientativa y carece de valor diagnóstico. [Referencias superficiales en la evaluación postural](https://pmc.ncbi.nlm.nih.gov/articles/PMC9680464/).

## Brazo de momento lumbar

La figura 4 de la página 90 relaciona la postura con la carga lumbar. El modo Flexión con carga mantiene un peso ilustrativo constante y muestra cómo aumenta su brazo de momento respecto de una referencia lumbar inferior. La dirección del peso es vertical y el brazo indicado es horizontal. El esquema permite comparar momentos externos cualitativamente. La presión intradiscal requiere mediciones o un modelo que incorpore estructuras y fuerzas musculares. [Carga y presión intradiscal](https://pubmed.ncbi.nlm.nih.gov/11740371/) · [Influencia de las fuerzas musculares](https://pubmed.ncbi.nlm.nih.gov/8964785/).

## Volumen, flujo y presión en reposo

En la página 99 las flechas muestran la dirección del aire en la tráquea y el desplazamiento del diafragma. El texto de fase compara la presión alveolar con la atmosférica durante el flujo y señala el equilibrio al terminar cada fase. El movimiento, el volumen y la presión se muestran de forma cualitativa. [Mecánica de la ventilación pulmonar](https://openstax.org/books/anatomy-and-physiology-2e/pages/22-3-the-process-of-breathing).

## Estrategias de tobillo y cadera

La página 51 muestra los segmentos de perfil y marca la articulación de referencia. En ambas estrategias los pies conservan el apoyo. En Tobillo, tronco y piernas se inclinan conjuntamente. En Cadera, sus inclinaciones cambian en sentidos opuestos. Las amplitudes y las referencias de la figura se usan con fines didácticos. [Estrategias posturales ante perturbaciones](https://pubmed.ncbi.nlm.nih.gov/3734861/).

En Paso, la figura 4 de la página 51 muestra un nuevo apoyo por delante del pie de sostén. El visor separa la preparación, el avance y el intervalo de apoyo ampliado. El regreso pone la figura en posición para repetir el ejemplo. La trayectoria y los tiempos son didácticos. El ciclo no incluye mediciones de carga ni una simulación de la transferencia dinámica de peso. [Respuestas de cambio de apoyo](https://pubmed.ncbi.nlm.nih.gov/12733454/).

## Brazos de momento en las palancas anatómicas

La página 77 muestra cráneo, antepié y codo de perfil. Las líneas turquesa y ocre indican las distancias perpendiculares desde el apoyo hasta las líneas de acción de la fuerza muscular y de la resistencia. Los puntos de aplicación y trayectorias son esquemas bidimensionales sobre las mallas. La longitud de las flechas carece de escala de fuerza. [Palancas anatómicas, figura 5.19](https://cbspd.s3.ap-south-1.amazonaws.com/assets/documents/9789354667756S.pdf#page=50).

En la página 77 la mano se aproxima al radio distal con una separación geométrica de representación. La elevación del talón usa la superficie plantar de la malla para mantener el apoyo a nivel del suelo. El pie se representa como segmento rígido. La separación radiocarpiana y el apoyo anterior del modelo son aproximaciones didácticas. [Articulación radiocarpiana](https://www.ncbi.nlm.nih.gov/sites/books/NBK539744/).

## Curvaturas, vértebras y discos

La página 60 traza las curvaturas desde los centros de los discos, con una separación visual anterior y lateral. El tramo sacro usa los extremos del modelo. Las páginas 83 y 85 muestran el nivel vertebral seleccionado y, donde corresponde, el disco que queda por debajo. Se identifican los 23 discos del atlas desde C2–C3 hasta L5–S1. El modelo deja la región coccígea sin una malla diferenciada. El trazado y las amplitudes del atlas son ilustrativos y carecen de calibración clínica. [Regiones y discos de la columna vertebral](https://openstax.org/books/anatomy-and-physiology-2e/pages/7-3-the-vertebral-column).

## Movilidad de la columna por planos

En la figura 3 de la página 88, la línea azul grisácea señala la orientación en reposo y la dorada muestra el desplazamiento del modelo. La flexión y extensión se comparan en el plano sagital, la inclinación lateral en el frontal y la rotación de hombros en el transversal. El ángulo se obtiene de referencias del personaje y se usa para comparar poses. La cifra carece de calibración clínica y no mide la movilidad de una vértebra. [Cinemática de la columna por planos](https://escholarship.org/content/qt39w6n1p3/qt39w6n1p3.pdf#page=17).

## Cadenas cinemáticas abierta y cerrada

La figura 3 de la página 72 muestra la extensión de rodilla con el pie derecho libre y la semiflexión con apoyo bilateral. En el visor, la cadena abierta destaca la rodilla y el movimiento de la pierna. La cerrada muestra cadera, rodilla y tobillo con una referencia de suelo. El gesto ilustra la diferencia entre los apoyos. La animación carece de mediciones de fuerzas articulares. [Definición de cadena abierta y cerrada y ejercicios de ejemplo](https://pmc.ncbi.nlm.nih.gov/articles/PMC10801545/).

## Cargas en la sentadilla

En la ilustración de la página 116, la flecha ocre representa el peso de la barra y las flechas verdes indican las componentes verticales de reacción en las referencias plantares del modelo. La capa de extensores resalta el glúteo mayor y el cuádriceps. Las flechas tienen magnitud ilustrativa. La escena permite identificar líneas de acción y grupos musculares y carece de estimaciones de carga articular. [Cinemática de la sentadilla con barra](https://pmc.ncbi.nlm.nih.gov/articles/PMC11565377/).

## Instrumentos de evaluación postural

La figura 4 de la página 62 muestra la plomada con peso, las alturas proyectadas sobre una cuadrícula y el encuadre lateral de una cámara. Los indicadores siguen referencias del personaje. El visor ilustra el montaje y carece de calibración fotogramétrica, captura de imágenes y función diagnóstica. [Calibración y fiabilidad en evaluación postural](https://www.scielo.br/j/clin/a/pyLZn49HyjSXmJBtBrHqSYF/?lang=e).
