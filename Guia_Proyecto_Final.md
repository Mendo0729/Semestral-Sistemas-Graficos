# Guía completa – Proyecto Final Sistemas Graficos
**Selva Encantada: La Antorcha de la Cascada** · Diego Bonilla y Abdiel Mendoza

> Escena objetivo (tu imagen): selva nocturna, cascada al fondo, pilar de piedra con antorcha, **zona cálida 2500 K** (antorcha) y **zona fría 8000 K** (luna), follaje distribuido y partículas de agua.

## 0. Qué tienes en esta entrega
| Archivo | Para qué sirve |
|---|---|
| `threejs-app/` (index.html, style.css, main.js) | App Three.js completa: carga `assets/jungle.glb`; si no existe, muestra una escena procedural equivalente (sirve de prototipo Fase 2) |
| `Cronograma_Proyecto_Final.xlsx` | Plan por fases con fechas, responsables, Gantt y resumen de horas |
| Esta guía | Pasos en Blender, exportación, documentos y checklist de rúbrica |

**Cómo correr la app:** abre la carpeta `threejs-app` en VS Code → clic derecho en `index.html` → *Open with Live Server* (o `python -m http.server 8000` y abre `http://localhost:8000`). No funciona abriendo el archivo con doble clic (los módulos ES y el GLB requieren servidor).

---

## 1. Fase 0 – Blueprint (documento de concepto)
Usa tu imagen como núcleo. Estructura de 2–3 páginas:

1. **Título:** Selva Encantada – La Antorcha de la Cascada.
2. **Idea:** Una selva nocturna donde una antorcha encendida sobre un pilar antiguo ilumina un claro junto a una cascada. Propósito: experiencia atmosférica e interactiva; el usuario explora, enciende/apaga la antorcha y controla la cascada.
3. **Alcance (lista de elementos):**
   - Entorno: acantilado de roca (formas de bloque), cascada, poza, terreno, 6 troncos.
   - Props: pilar central de 5 bloques con runas, antorcha (mango + copa).
   - Vegetación: hojas/palmas con textura alfa, distribuidas con Geometry Nodes.
   - Texturas: PBR (albedo, normal, roughness) para roca, musgo, madera; hojas con alfa.
   - Efectos: llama, brasas, partículas de agua (cono), niebla baja, haz de luz fría.
   - Iluminación: zona cálida 2500 K / zona fría 8000 K.
   - Interacciones Three.js: OrbitControls, 4 vistas de cámara, clic en antorcha/cascada/pilar (raycasting), sliders de niebla y bloom, atajos T/W/1–4.
4. **Moodboard:** collage de 8–12 imágenes (selva nocturna, cascadas, antorchas, ruinas con musgo, paletas teal/naranja). Pega tu imagen de referencia.
5. **Diagrama de flujo (opcional):** Inicio → carga GLB → vista general → (clic antorcha: on/off) / (clic cascada: flujo on/off) / (botones de cámara) → información en pantalla.
6. **Bocetos:** 3 dibujos (vista general, pilar+antorcha, cascada). Tu *blueprint* de la imagen (formas, zonas de luz, efectos A y B) sirve de base.

---

## 2. Fase 1 – Modelado y texturizado básico (Blender ≥ 3.0)
**Unidades:** Scene → Units → Metric, escala 1. Nombra todo desde el inicio.

### 2.1 Blockout (≥70% de los modelos)
1. **Acantilado:** `Shift+A` → Cube; duplica 20–26 cubos (`Shift+D`), varía escala (S) y rotación (R) en Z ligera. Agrupa en colección `Cliff`. Deja un hueco de ~3.6 m en X para la cascada.
2. **Poza y terreno:** Plane 40×40 → *Subdivide* ×6 → `Proportional Editing` (O) y baja una zona oval ~1 m. Modificador **Displace** con textura Clouds (strength 0.2) para relieve.
3. **Pilar:** 5 cubos apilados (2.4, 1.9, 1.7, 1.5, 1.2 de ancho), rota cada uno ~7° en Z. Añade un Plane con runas en el frente.
4. **Antorcha:** Cylinder (8 vértices) alargado + copa (Cone invertido/cylinder hueco). Crea un **Empty** llamado `Torch_Anchor` en la punta (el código usa su posición para la luz y la llama).
5. **Cascada:** un Plane de 3.6 × 13 m, nombre **`Waterfall`** (el código le aplica el shader de agua).
6. **Troncos:** Cylinders de 26 m con Bevel y ligera inclinación.

### 2.2 Modificadores y topología limpia
- **Bevel** (0.02–0.05, 2 segmentos) en rocas/pilar. **Array** para bloques repetidos. **Mirror** donde haya simetría.
- Evita n-gons, usa `Ctrl+A → Apply Scale`. Revisa con `Statistics` overlay.

### 2.3 UV y texturas preliminares (≥50% de modelos)
1. Edit Mode → `A` → `U` → *Smart UV Project* (ángulo 66°, margen 0.02). Pilar y rocas con *Unwrap*.
2. Texturas básicas: nodo **Noise/Voronoi + ColorRamp** procedurales, o imágenes de [ambientCG](https://ambientcg.com) / [Poly Haven](https://polyhaven.com) (licencia CC0).

### 2.4 Informe Fase 1 (1 página)
Estructura: *Trabajo realizado* (3–4 líneas) · *Desafíos y solución* (ej.: normales invertidas → Recalculate Normals; UV estiradas → Mark Seams) · *Capturas* (wireframe y sólido de acantilado, pilar, antorcha).

---

## 3. Fase 2 – Acabado, PBR, iluminación y exportación

### 3.1 Detallado
- Rocas: **Sculpt Mode** → Clay Strips + Multires nivel 2 (o Displace con Voronoi). Luego haz **Bake** de normal map a un modelo low-poly si necesitas bajar polígonos.
- Pilar: runas con un Normal/Bump map.

### 3.2 Materiales PBR (Principled BSDF)
| Material | Base Color | Roughness | Extra |
|---|---|---|---|
| Roca | gris-azulado oscuro + mezcla de musgo (Mix con máscara de *Noise*) | 0.9 | Normal map |
| Madera | marrón oscuro | 0.85 | Bump |
| Hojas | verde (textura con **Alpha**) | 0.8 | Blend Mode: *Alpha Clip* |
| Cascada | blanco-celeste | 0.1 | Alpha 0.6 (en Three.js se reemplaza por shader) |

### 3.3 Follaje distribuido (blueprint “A”)
1. Crea 2–3 hojas/palmas (Plane + textura alfa o geometría simple).
2. En el terreno: **Geometry Nodes** → `Distribute Points on Faces` (Poisson Disk, densidad ~2) → `Instance on Points` (Collection Info de las hojas, *Pick Instance*) → `Random Value` para rotación (0–360° en Z) y escala (0.6–1.6).
3. Cuando estés conforme, **Apply** el modificador (para exportar). Mantén < 150k tris en total.

### 3.4 Iluminación en Blender (blueprint “2”)
- **Zona cálida:** Point Light en `Torch_Anchor`, Color con nodo **Blackbody = 2500**, Power ~300 W, Radius 0.1.
- **Zona fría:** Sun/Area Light con **Blackbody = 8000**, Strength 2–3, ángulo suave; World color azul-teal oscuro.
- Render EEVEE: activa *Bloom/Glow*, *Ambient Occlusion*, *Volumetrics* (niebla en World → Volume Scatter 0.01).
- Toma capturas del render para el informe.

### 3.5 Optimización y exportación (GLB)
1. **Nombres exactos** (el código los reconoce): `Pillar*`, `Torch*`, `Torch_Anchor` (Empty), `Waterfall`.
2. Texturas: 1024 px para props, 2048 px para roca principal; formato JPG/PNG (o WebP).
3. `File → Export → glTF 2.0 (.glb)`:
   - Format: **glTF Binary**, Include: *Selected Objects* (si aplica) · **Apply Modifiers** ✔ · +Y Up ✔
   - Mesh: Compression **Draco** ✔ (el cargador ya lo soporta).
   - No exportes luces de Blender (en Three.js ya están definidas): desmarca *Lights*.
4. Guarda como `threejs-app/assets/jungle.glb`.

### 3.6 Prototipo Three.js (entregable Fase 2)
Ya está en `main.js`: carga GLB + OrbitControls. Para el entregable puedes mostrar el estado inicial (carga + OrbitControls) y las capturas.

### 3.7 Informe Fase 2 (1–2 págs.)
Texturizado/PBR · técnicas de iluminación (Blackbody 2500/8000 K) · optimización y exportación (por qué GLB: un solo archivo binario, texturas embebidas, soporte nativo de Three.js) · primeros pasos con Three.js · capturas Blender vs. navegador.

---

## 4. Fase 3 – Integración, interacción y pulido (cómo funciona el código)
| Bloque en `main.js` | Qué hace | Para el documento |
|---|---|---|
| 2. Escena base | Renderer ACES, niebla exponencial, **DirectionalLight 8000 K** (luna) + HemisphereLight | Tipos de luces |
| 3. Carga | `GLTFLoader` + `DRACOLoader`; fallback procedural | Carga de escena |
| 4.1 Cascada | `ShaderMaterial` con ruido en movimiento | Técnica especial |
| 4.2 Partículas | `Points` con gravedad, emisor en cono (blueprint “B”) | Efectos |
| 4.4 Follaje | `InstancedMesh` con 520 instancias (1 draw call) | Rendimiento |
| 4.5 Antorcha | `PointLight` 2500 K con parpadeo, sprites aditivos, brasas | Zona cálida |
| 5. Interacción | `Raycaster`, hover con tooltip, clic, vistas de cámara con tween, sliders | Interactividad |

**Interacciones implementadas:** OrbitControls con límites · clic en antorcha (enciende/apaga luz y llama) · clic en cascada (flujo normal/lento) · clic en pilar (info) · 4 vistas con transición suave · sliders de niebla y bloom · rotación automática · atajos de teclado (T, W, 1–4).

**Rendimiento (para el informe):** InstancedMesh para follaje, Draco, pixel ratio ≤ 2, sombras con mapas 1024/2048, partículas en un solo `Points`, bloom ajustable. Si baja de 45 fps: reduce `SPRAY_N`, `count` del follaje o desactiva sombras del PointLight.

**Personalizar:** colores/posiciones en `CONFIG` (arriba de `main.js`); textos en `INFO`.

---

## 5. Entrega final – checklist para 100 pts
Estructura de carpeta:
```
ProyectoFinal_Bonilla_Mendoza/
├── blend/            (todos los .blend finales)
├── assets/           (jungle.glb + texturas optimizadas)
├── threejs-app/      (index.html, style.css, main.js, assets/)
├── docs/             (Blueprint, informes F1 y F2, Documento final, video)
└── README.md         (cómo ejecutar: Live Server / python -m http.server)
```

**Rúbrica – qué mirar en cada criterio**
- **Fase 0:** concepto claro, alcance realista, moodboard (8+ imágenes), bocetos legibles.
- **Fase 1:** topología limpia (sin n-gons), uso de Bevel/Array/Mirror, UV mapeadas, informe con wireframe.
- **Fase 2:** PBR, iluminación atmosférica, GLB correcto, prototipo funcional.
- **Calidad de assets/escena:** composición igual a la imagen de referencia, estilo coherente.
- **Three.js (código/interactividad):** código modular y comentado (ya incluido), raycasting, sin errores en consola.
- **Documentación y video:** ver plantillas abajo.

### Documento final (máx. 5 págs.) – esqueleto
1. **Introducción** (¼ pág.): proyecto, objetivos, equipo.
2. **Blender** (1½ págs.): modelado, modificadores, UV, PBR, Geometry Nodes para follaje, iluminación Blackbody.
3. **Optimización y exportación** (½ pág.): conteo de polígonos, tamaño de texturas, GLB + Draco y por qué.
4. **Three.js** (1½ págs.): estructura del código (tabla de la sección 4), luces/cámara, raycasting, rendimiento.
5. **Conclusiones** (½ pág.): aprendizajes reales, dificultades, mejoras futuras.
6. **Bibliografía:** Three.js docs, Blender Manual, ambientCG/Poly Haven.

### Video (≤ 3 min) – guion
- 0:00–0:20 Presentación y concepto.
- 0:20–1:00 Blender: escena, wireframe, materiales, luces cálida/fría.
- 1:00–1:20 Exportación GLB (ajustes).
- 1:20–2:30 Navegador: orbitar, vistas 1–4, clic en antorcha y cascada, sliders.
- 2:30–3:00 Decisiones técnicas (InstancedMesh, shader, Draco) y cierre.

### Git (recomendado)
```bash
git init && git add . && git commit -m "Entrega final"
git branch -M main && git remote add origin <URL> && git push -u origin main
```

---

## 6. Qué te toca hacer a ti
La app, el cronograma y la estructura de documentos están listos, pero **el modelo `.blend` debe construirse en Blender** siguiendo la sección 2–3 (yo no puedo ejecutar Blender aquí). Sube a `assets/jungle.glb` tu export y la app lo usa automáticamente. Los informes, capturas y el video deben reflejar su trabajo real: úsenlos como esqueleto y escríbanlos con lo que ustedes hagan y aprendan.
