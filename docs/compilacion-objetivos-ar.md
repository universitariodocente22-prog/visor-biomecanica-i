# Compilación de marcadores de cámara para cinco páginas

El visor en `main` y el borrador #41 conservan el mismo archivo MindAR de 23 entradas para 22 páginas. La página 33 tiene dos entradas. Las cinco páginas sin objetivo en el visor principal son 38, 54, 66, 83 y 85. La escena y la ilustración en `assets/figuras` ya existen para todas.

## Compilación comprobada

Con los pasos de preparación de archivos del flujo de Pages, servir la carpeta `site/visor-ra-completo` desde localhost. Se cargaron de esa raíz las cinco ilustraciones JPG existentes y se usó en Chromium el compilador de la versión de MindAR incluida en el visor. El orden y las relaciones alto/ancho resultantes fueron los siguientes.

| Página | Archivo | Relación |
| --- | --- | ---: |
| 38 | p38.jpg | 1.2460732984293195 |
| 54 | p54.jpg | 1.2471264367816093 |
| 66 | p66.jpg | 1.244131455399061 |
| 83 | p83.jpg | 1.2515527950310559 |
| 85 | p85.jpg | 1.2488584474885844 |

Este código se ejecuta en el navegador sobre el sitio local. La compilación con las cinco imágenes terminó y exportó 1.369.655 bytes en formato MindAR v2.

```js
const {Compiler} = await import('./vendor/mindar-image.prod.js');
const pages = [38, 54, 66, 83, 85];
const images = await Promise.all(pages.map(async page => {
  const image = new Image();
  image.src = './assets/figuras/p' + page + '.jpg';
  await image.decode();
  return image;
}));
const compiler = new Compiler();
await compiler.compileImageTargets(images, progress => console.log(progress));
const bytes = compiler.exportData();
const records = pages.map((page, index) => ({
  page, ratio: images[index].height / images[index].width,
}));
console.log(bytes.byteLength, records);
```

## Integración pendiente

Conservar el orden de los 23 registros existentes y añadir los cinco nuevos en el mismo orden al índice binario y al catálogo JSON. Verificar que ambos contienen 28 entradas para 27 páginas y que las cinco ilustraciones activan su propia escena, sin coincidencias cruzadas. Probar también un marcador anterior y el cierre y reapertura de la cámara. La compilación por sí sola no prueba reconocimiento, anclaje ni exactitud anatómica. El entorno de ejecución se desconectó antes de confirmar la integración o guardar el archivo binario en una rama.

Fuente de trazabilidad: `Texto_Guia_Biomecanica_I_con_QR.pdf`, pp. 38, 54, 66, 83 y 85, y [código de MindAR](https://github.com/hiukim/mind-ar-js) incluido en el visor.
