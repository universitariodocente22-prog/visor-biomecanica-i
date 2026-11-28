# visor-biomecanica-i
Visor de realidad aumentada para el texto guía de Biomecánica I.

GitHub Pages publica el contenido del ZIP base con los modelos y módulos de `refinamientos/`.

## Prueba de materiales con TRELLIS.2

En una instalación Linux con CUDA y [TRELLIS.2](https://github.com/microsoft/TRELLIS.2), ejecuta `python tools/trellis_texture.py pieza.glb referencia.png revision/pieza.glb`. Usa una sola estructura anatómica y una imagen de referencia sin rótulos. El comando devuelve una pieza con materiales para revisión, en las coordenadas del atlas.

Para la prueba de respiración, comienza con el esternón y comprueba su acabado junto a los cartílagos costales en las vistas anterior, lateral y posterior. Integra únicamente los materiales y UV que superen esa comparación. Conserva la geometría, la jerarquía, los rótulos y los movimientos del atlas. El candidato se genera fuera de la compilación del visor.
