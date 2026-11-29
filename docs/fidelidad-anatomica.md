# Fidelidad anatómica del visor de Biomecánica I

| Escena del texto guía | Referencias visuales y datos | Comprobaciones |
| --- | --- | --- |
| Páginas 94 y 100. Tórax y respiración | [OpenStax, caja torácica](https://openstax.org/books/anatomy-and-physiology-2e/pages/7-4-the-thoracic-cage), [pulmones](https://openstax.org/books/anatomy-and-physiology-2e/pages/22-2-the-lungs), [ventilación](https://openstax.org/books/anatomy-and-physiology-2e/pages/22-3-the-process-of-breathing) y [modelo de atlas BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html). [Tomografía dinámica del estudio de Luu et al.](https://pubmed.ncbi.nlm.nih.gov/34013751/), [animación suplementaria en respiración tranquila](https://ndownloader.figshare.com/files/25800317) y [comparación de estudios](https://ndownloader.figshare.com/files/27918183). [Radiografía biplanar en bipedestación](https://doi.org/10.1016/j.compbiomed.2022.105343). | Verificar 12 pares de costillas, T1–T12, tres regiones del esternón, arco costal, extremos de las flotantes, cifosis torácica y descenso del diafragma. Contrastar frente, perfil y detrás. En cada ciclo, medir cambios en diámetros y continuidad de las uniones. Separar respiración tranquila de inspiración profunda y registrar posición corporal y escala del movimiento. |
| Página 60. Columna | [OpenStax, figuras 7.20 y 7.26–7.27](https://openstax.org/books/anatomy-and-physiology-2e/pages/7-3-the-vertebral-column) y [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html). | Verificar niveles vertebrales, curvaturas fisiológicas en el plano sagital, facetas costales y roces o separaciones visibles al mover. |
| Páginas 19, 33 y 38. Miembros y goniometría | [OpenStax, miembro superior](https://openstax.org/books/anatomy-and-physiology-2e/pages/8-2-bones-of-the-upper-limb), [miembro inferior](https://openstax.org/books/anatomy-and-physiology-2e/pages/8-4-bones-of-the-lower-limb), [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) y [segmentaciones por TC de TotalSegmentator](https://zenodo.org/records/10047292). | Verificar segmentos proximales y distales completos, lateralidad, ejes y congruencia articular. Registrar cada capa y medir si el eje del instrumento coincide con el del modelo durante el movimiento. |
| Páginas 104 y 108. Marcha y carrera | [OpenSim Gait2392 y registros de marcha](https://opensimconfluence.atlassian.net/wiki/spaces/OpenSim/pages/53086215/Gait%2B2392%2Band%2B2354%2BModels) y [Hamner et al., carrera con marcadores y fuerzas](https://pmc.ncbi.nlm.nih.gov/articles/PMC2973845/). | Conservar un ciclo experimental trazable para cada movimiento, comparar ángulos por fase y comprobar contacto, vuelo, continuidad de pies y penetración del suelo. Los datos de carrera del artículo corresponden a un participante en cinta. |

## Límites del modelo actual

- El pivote de cada costilla se selecciona por proximidad a una esquina de su caja envolvente. Para calibrar la próxima versión, identificar la cabeza y el tubérculo en la pieza del atlas y contrastarlos con las facetas vertebrales. Las costillas 11 y 12 requieren un tratamiento distinto en el extremo posterior.
- El código emplea amplitudes y proporciones didácticas y escala la misma curva al aumentar el esfuerzo. Los datos de tomografía distinguen el comportamiento durante respiración tranquila y cambios grandes de volumen. Los ángulos medidos en decúbito no se trasladan directamente a la escena en bipedestación.
- La reconstrucción desde una sola vista puede perder información del perfil y la cara posterior. Para conservar los movimientos y los rótulos, mantener la independencia de las piezas. Si se prueba una textura nueva, revisar la capa artística sobre geometría verificada y medir peso de descarga y rendimiento en móvil.
- Z-Anatomy incorpora derivados de BodyParts3D. Para un contraste morfológico independiente, usar imágenes de tomografía o atlas de otra procedencia. Verificar las licencias de cada activo al redistribuirlo.

## Diseño de la caja torácica

El piloto registra estructuras mediante identificadores FMA y elementos originales del atlas. Se separan las 24 costillas, 12 vértebras, 3 porciones esternales y los cartílagos costales 1–7 de cada lado. La tabla IS-A consultada no ofrece piezas individuales etiquetadas para los cartílagos 8–10. Su ausencia en el piloto es una brecha del activo. Completar el arco costal requerirá segmentaciones con continuidad verificable, para las que TotalSegmentator aporta un punto de comparación.

Mantener el piloto separado de la animación publicada hasta comprobar la unión posterior de cada costilla, la continuidad del arco costal, la excursión del diafragma y el rendimiento en el visor. Documentar las referencias, las diferencias entre límites didácticos y mediciones experimentales y cualquier estructura pendiente antes de replicar el método en las otras escenas.


## Resultado de compilación del piloto

Blender exportó 53 piezas anatómicas identificadas. La malla de referencia contiene 222.200 triángulos y la versión simplificada contiene 46.218, con un peso de 976.752 bytes. La mayor distancia muestreada fue de 0,682 mm, calculada entre los vértices de cada versión y la superficie de la otra. Esta medición compara la simplificación con su propia fuente y no mide exactitud clínica.

Para reproducir el piloto, guarda los dos archivos originales de [BodyParts3D IS-A 4.0](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html) en un directorio local llamado `referencias`. Usa `atlas-isa.zip` para el archivo `isa_BP3D_4.0_obj_99.zip` e `isa-elementos.tsv` para `isa_element_parts.txt`. No hace falta extraer manualmente el ZIP.

```sh
blender -b --python-exit-code 1 --python tools/construir_torax.py -- referencias Torax_Atlas_Referencia.glb
blender -b --python-exit-code 1 --python tools/optimizar_torax.py -- Torax_Atlas_Referencia.glb Torax_Atlas_Piloto.glb
```

El segundo comando escribe un informe JSON por estructura. Queda pendiente la inspección visual de la exportación en las tres vistas y la calibración de los movimientos del piloto. No usar las amplitudes de la escena publicada como mediciones fisiológicas.
