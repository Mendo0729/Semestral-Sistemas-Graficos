# Proyecto Final – Selva Encantada: La Antorcha de la Cascada
Sistemas Gráficos · UTP · Diego Bonilla y Abdiel Mendoza

## Correr, comprobar y entregar (3 pasos)
1. **Blender (3.6+)**: abre Blender → *File > Save As* → guarda `proyecto_final.blend` DENTRO de esta carpeta →
   pestaña **Scripting** → *Open* `blender_generar_escena.py` → **Run Script** (Alt+P).
   Genera la escena y escribe `threejs-app/assets/jungle.glb`.
2. **Three.js**: doble clic a `iniciar_servidor.bat` (Windows) o ejecuta `./iniciar_servidor.sh` (Mac/Linux)
   y abre http://localhost:8000/threejs-app/
   (también sirve VS Code > Live Server sobre `threejs-app/index.html`).
3. **Comprobar**: la consola del navegador debe decir "Escena cargada desde Blender (GLB)".
   Prueba: clic en antorcha y cascada, teclas T, W, 1–4, sliders.

Si no existe el GLB, la app muestra una escena procedural equivalente (sirve de prototipo Fase 2).

## Contenido
- `blender_generar_escena.py` – genera modelos, texturas PBR, luces 2500K/8000K y exporta GLB
- `threejs-app/` – aplicación web
- `Cronograma_Proyecto_Final.xlsx` – plan por fases, Gantt, horas
- `Guia_Proyecto_Final.md` – pasos, plantillas de informes, video y checklist de rúbrica
- `docs/` – coloquen aquí Blueprint, informes, documento final y video

## Entrega
Carpeta `blend/` con el .blend final, `threejs-app/`, `docs/` y este README.


## Rama de prueba: explorador animado

Al ejecutar la aplicación web, un explorador low-poly recorre automáticamente un circuito en tierra firme delante de la cascada. El modelo y su marcha se generan en Three.js mediante jerarquía de articulaciones (cadera, rodilla, tobillo, hombro y codo). No necesita un modelo externo.

- **P**: pausar o continuar la marcha.
- **C**: activar o desactivar la cámara de seguimiento.
- **H**: ocultar o recuperar la interfaz para grabar.
- **1–4**: regresar a las vistas de cámara originales.

Para grabar, abre la app desde el servidor local, espera a que cargue, pulsa C y luego H. Graba una vuelta del personaje y alterna con las vistas originales si quieres mostrar el pilar y la cascada. El personaje existe en la aplicación Three.js, no en el archivo Blender original.
