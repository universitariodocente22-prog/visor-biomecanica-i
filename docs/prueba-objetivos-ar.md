# Prueba de reconocimiento de los marcadores nuevos

El binario complementario compilado para las páginas 38, 54, 66, 83 y 85 tiene identificador de objeto Git `9bf107c63541e0396b343cf81c0dc6f4b64d171a` y mide 1.369.655 bytes. GitHub todavía no devuelve ese objeto. El borrador local conserva el índice original y concatena las entradas del binario complementario en el orden del catálogo. El visor comprueba la igualdad entre el número de entradas binarias y el número de registros antes de abrir la cámara. El borrador aún requiere resultados de ejecución antes de publicarse.

## Prueba reproducible

1. Preparar y servir el visor con los pasos de Pages.
2. Pasar cada JPG de las páginas 38, 54, 66, 83, 85 y 90 a un vídeo de cámara simulada. Centrar la imagen en un cuadro blanco de 1280 × 720, con un máximo de 900 × 600 para la ilustración y sin alterar su proporción.
3. Abrir el visor en Chromium a 390 × 844, con permiso de cámara y una imagen distinta por sesión. Comprobar el texto «Modelo anclado» y el número de página del localizador. La página 90 sirve como control de un marcador existente.
4. Recorrer los modos de la escena, colocar el deslizador en 55 %, cambiar a vista posterior y cerrar la cámara. En la página 38, repetir tras reabrir la cámara. Confirmar que el deslizador se oculta al cerrar y que no se emiten errores de JavaScript.

El entorno dejó de responder al recoger la salida de Chromium. La prueba aún no aporta un resultado verificable de reconocimiento o anclaje. Incluso cuando pase, seguirá pendiente probar las ilustraciones impresas con un dispositivo y validar la anatomía de cada escena.
