"""
Selva Encantada – La Antorcha de la Cascada
Genera TODA la escena en Blender (3.6 LTS o superior, también 4.x) y exporta assets/jungle.glb.

CÓMO USARLO
1. Abre Blender -> pestaña "Scripting" -> New -> pega este archivo (o File > Open) -> Run Script (Alt+P).
2. Guarda antes tu .blend (File > Save As) para que los archivos salgan junto a él;
   si no, saldrán en tu carpeta de usuario.
3. Salidas: proyecto_final.blend y jungle.glb. Si guardaste el .blend en la carpeta del paquete,
   el GLB se escribe directo en threejs-app/assets/ y la app lo usa sola.

Convención de ejes: Blender es Z-arriba. La cámara de la app mira desde -Y hacia +Y,
la cascada y el acantilado están en +Y, el pilar en el frente (-Y).
Nombres que lee la app Three.js: Pillar, Torch_*, Torch_Anchor (Empty), Waterfall.
"""
# GUIA: BPY automatiza Blender; BMesh manipula mallas; NumPy calcula los patrones de textura.
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector

random.seed(7)
rand = random.uniform

OUT_DIR = bpy.path.abspath("//") or os.path.expanduser("~")
APP_ASSETS = os.path.join(OUT_DIR, "threejs-app", "assets")
os.makedirs(APP_ASSETS, exist_ok=True)
GLB_PATH = os.path.join(APP_ASSETS, "jungle.glb")
BLEND_PATH = os.path.join(OUT_DIR, "proyecto_final.blend")

# ───────────────────────── Utilidades ─────────────────────────
# GUIA: ATENCIÓN: elimina los objetos de la escena actual para construir el entorno desde cero.
def clean_scene():
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for b in list(block):
            block.remove(b)

def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c

def move_to(obj, coll):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    coll.objects.link(obj)

def select_only(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

def apply_transforms(obj):
    select_only([obj])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

def join(objs, name):
    select_only(objs)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name; o.data.name = name
    return o

def add_modifier_and_apply(obj, mtype, **props):
    select_only([obj])
    m = obj.modifiers.new(mtype.title(), mtype)
    for k, v in props.items():
        setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)

# GUIA: COORDENADAS UV: distribuye una imagen 2D sobre la superficie de una malla 3D.
def smart_uv(obj, margin=0.02):
    select_only([obj])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')

def shade_smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True

# GUIA: PRIMITIVAS: cubos para las rocas y bloques del pilar; sus transformaciones definen tamaño, posición y orientación.
def cube(name, size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size; o.name = name
    apply_transforms(o)
    return o

# GUIA: PRIMITIVAS: cilindros de pocos segmentos para troncos y piezas de la antorcha.
def cylinder(name, r1, r2, depth, loc, rot=(0, 0, 0), verts=10):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return o

# ───────────────────── Texturas procedurales (imágenes) ─────────────────────
# El exportador glTF solo exporta imágenes (no nodos procedurales), por eso se "hornean" con numpy.
# GUIA: RUIDO FRACTAL (fBm): combina capas de ruido aleatorio interpolado, cada vez más detalladas y de menor intensidad.
def fbm(size, octaves=5, seed=0):
    # GUIA: La semilla permite reproducir los mismos patrones en cada ejecución.
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size)); amp, tot = 1.0, 0.0
    for o in range(octaves):
        # GUIA: Cada octava duplica la resolución de la cuadrícula aleatoria.
        n = 2 ** (o + 2)
        base = rng.random((n, n))
        xs = np.linspace(0, n - 1, size); x0 = np.floor(xs).astype(int); x1 = np.minimum(x0 + 1, n - 1); t = xs - x0
        # GUIA: Interpolación lineal en ambos ejes para ampliar el patrón a la resolución final.
        rows = base[x0] * (1 - t)[:, None] + base[x1] * t[:, None]
        cols = rows[:, x0] * (1 - t)[None, :] + rows[:, x1] * t[None, :]
        # GUIA: Suma ponderada de capas; la amplitud se reduce a la mitad en cada octava.
        out += cols * amp; tot += amp; amp *= 0.5
    return out / tot

# GUIA: NORMAL MAP: calcula diferencias de altura entre píxeles vecinos para simular relieve sin agregar polígonos.
def normal_from_height(h, strength=4.0):
    dx = np.roll(h, -1, 1) - np.roll(h, 1, 1); dy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    nx, ny, nz = -dx * strength, -dy * strength, np.ones_like(h)
    l = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    return np.stack([nx / l * .5 + .5, ny / l * .5 + .5, nz / l * .5 + .5, np.ones_like(h)], -1)

# GUIA: IMAGEN EN BLENDER: transforma una matriz RGBA de NumPy en una textura; sRGB para color y Non-Color para normales.
def make_image(name, rgba, srgb=True):
    size = rgba.shape[0]
    img = bpy.data.images.new(name, size, size, alpha=True)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    # GUIA: Empaqueta los píxeles dentro del archivo .blend para evitar dependencias externas.
    img.pack()
    return img

def rgba(rgb):
    return np.concatenate([rgb, np.ones(rgb.shape[:2] + (1,))], -1)

# GUIA: ROCAS Y MUSGO: ruido fractal, máscara verde y mapa normal; resolución de 1024 x 1024.
def tex_rock(size=1024):
    f1, f2, f3 = fbm(size, 6, 1), fbm(size, 4, 2), fbm(size, 7, 5)
    rock = np.stack([.17 + .22 * f1, .21 + .22 * f1, .22 + .22 * f1], -1)
    m = np.clip((f2 - .52) * 6, 0, 1)[..., None]                       # máscara de musgo
    moss = np.stack([.11 + .10 * f1, .30 + .20 * f1, .09 + .05 * f1], -1)
    albedo = make_image("rock_albedo", rgba(rock * (1 - m) + moss * m))
    normal = make_image("rock_normal", normal_from_height(f3 * .7 + f1 * .3, 6), srgb=False)
    return albedo, normal

# GUIA: TERRENO: mezcla dos patrones de ruido para los colores del suelo y genera su mapa normal (512 x 512).
def tex_ground(size=512):
    f1, f2 = fbm(size, 6, 11), fbm(size, 3, 12)
    col = np.stack([.08 + .12 * f1 + .05 * f2, .18 + .22 * f1, .07 + .06 * f1], -1)
    return make_image("ground_albedo", rgba(col)), make_image("ground_normal", normal_from_height(f1, 3), srgb=False)

# GUIA: CORTEZA: mezcla ruido con franjas alargadas para representar fibras de madera (512 x 512).
def tex_bark(size=512):
    f = fbm(size, 5, 21); streak = np.tile(fbm(size, 5, 22)[0:1, :], (size, 1))
    h = .5 * f + .5 * streak
    col = np.stack([.16 + .20 * h, .10 + .12 * h, .06 + .07 * h], -1)
    return make_image("bark_albedo", rgba(col)), make_image("bark_normal", normal_from_height(h, 5), srgb=False)

# GUIA: HOJAS: seno y coordenadas 2D definen la silueta; el canal alfa oculta las zonas externas (512 x 512).
def tex_leaf(size=512):
    v, u = np.mgrid[0:size, 0:size] / (size - 1)
    du = np.abs(u - .5)
    width = .46 * np.sin(np.pi * np.clip(v, 0, 1) ** .7)
    leaflets = np.sin(2 * np.pi * (v * 16 - du * 5)) > -.35
    alpha = (((du < width) & leaflets) | (du < .012)) & (v > .01)
    sh = .5 + .5 * fbm(size, 4, 3)
    rgb = np.stack([.08 + .12 * sh, .28 + .26 * sh, .07 + .05 * sh], -1)
    rib = (du < .012)[..., None]
    rgb = np.where(rib, np.array([.35, .5, .2]), rgb)
    return make_image("leaf_albedo", np.concatenate([rgb, alpha[..., None].astype(float)], -1))

# ───────────────────────── Materiales ─────────────────────────
def set_in(node, names, value):
    for n in names:
        if n in node.inputs:
            node.inputs[n].default_value = value
            return

# GUIA: MATERIAL PBR: conecta textura de color, normal y coordenadas UV al Principled BSDF; define rugosidad y alfa.
def pbr_material(name, albedo, normal=None, roughness=.9, uv_scale=1.0, clip=False):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
    coord = nt.nodes.new("ShaderNodeTexCoord"); mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = albedo; t.extension = 'REPEAT'
    nt.links.new(mapping.outputs["Vector"], t.inputs["Vector"])
    # GUIA: ALBEDO: la imagen determina el color base de la superficie.
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    # GUIA: RELIEVE: el mapa normal cambia la respuesta a la luz, no la geometría.
    if normal:
        tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = normal; tn.extension = 'REPEAT'
        nt.links.new(mapping.outputs["Vector"], tn.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 1.0
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = roughness
    # GUIA: TRANSPARENCIA: permite recortar la silueta de las hojas usando el canal alfa.
    if clip:
        nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
        try: mat.blend_method = 'CLIP'
        except Exception: pass
        try: mat.shadow_method = 'CLIP'
        except Exception: pass
        mat.use_backface_culling = False
    return mat

def flat_material(name, color, roughness=.5, alpha=1.0, emission=None, emission_strength=0.0, metallic=0.0):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = roughness
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        try: mat.blend_method = 'BLEND'
        except Exception: pass
    if emission:
        set_in(b, ("Emission Color", "Emission"), (*emission, 1))
        set_in(b, ("Emission Strength",), emission_strength)
    return mat

# GUIA: ASIGNACIÓN: vincula el material al objeto 3D.
def assign(obj, mat):
    obj.data.materials.clear(); obj.data.materials.append(mat)

# ───────────────────────── Construcción de la escena ─────────────────────────
clean_scene()
C_ENV, C_PROPS, C_VEG, C_LIGHT = collection("Entorno"), collection("Props"), collection("Vegetacion"), collection("Luces")

print("Generando texturas…")
# GUIA: GENERACIÓN: crea las cuatro familias de texturas originales antes de construir los materiales.
rock_a, rock_n = tex_rock(); ground_a, ground_n = tex_ground(); bark_a, bark_n = tex_bark(); leaf_a = tex_leaf()
M_ROCK = pbr_material("M_Roca_Musgo", rock_a, rock_n, .92)
# GUIA: Repetición UV del terreno: escala 14 para reducir el estiramiento de la textura.
M_GROUND = pbr_material("M_Terreno", ground_a, ground_n, 1.0, uv_scale=14)
M_BARK = pbr_material("M_Madera", bark_a, bark_n, .88)
M_LEAF = pbr_material("M_Hoja", leaf_a, None, .8, clip=True)
M_WATER = flat_material("M_Agua", (.10, .38, .45), roughness=.08, alpha=.8)
M_FALL = flat_material("M_Cascada", (.8, .95, 1.0), roughness=.1, alpha=.55)
M_METAL = flat_material("M_Metal_Antorcha", (.12, .10, .09), roughness=.6, metallic=.6)
M_WOOD_T = flat_material("M_Mango", (.23, .16, .10), roughness=.9)
M_RUNE = flat_material("M_Runas", (.05, .05, .05), roughness=.8, emission=(1.0, .55, .2), emission_strength=.8)

# GUIA: MODELADO: terreno con depresión y poza de agua; el agua tiene material transparente.
# --- Terreno con poza ---
print("Terreno y poza…")
bpy.ops.mesh.primitive_grid_add(x_subdivisions=90, y_subdivisions=90, size=70)
ground = bpy.context.active_object; ground.name = "Ground"
for v in ground.data.vertices:
    x, y = v.co.x, v.co.y
    d = math.hypot(x / 5.2, (y - 2) / 6.5)
    v.co.z = (-.9 + d * .9 + math.sin(x * 1.3) * .05) if d < 1 else math.sin(x * .5) * math.cos(y * .4) * .18
shade_smooth(ground); assign(ground, M_GROUND); move_to(ground, C_ENV)

bpy.ops.mesh.primitive_circle_add(vertices=48, radius=1, fill_type='NGON', location=(0, 2, -.12))
water = bpy.context.active_object; water.name = "Water"; water.scale = (5.6, 7, 1)
apply_transforms(water)
smart_uv(water); assign(water, M_WATER); move_to(water, C_ENV)

# --- Acantilado (formas de roca) ---
print("Acantilado…")
blocks = []
for i in range(26):
    w, h, d = rand(2.5, 5), rand(5, 14), rand(2, 4)
    side = 1 if i % 2 else -1
    x = side * rand(3.2, 12) + (-1.2 if side < 0 else 0)
    if abs(x + 1.2) < 2.6: x += side * 3.2                       # deja libre el cauce
    blocks.append(cube(f"Cliff_{i}", (w, d, h), (x, rand(8.4, 11.5), h / 2 - .5), (rand(-.06, .06), rand(-.08, .08), rand(-.5, .5))))
blocks.append(cube("Cliff_back", (34, 2, 20), (0, 12.4, 9)))
blocks.append(cube("Cliff_lip", (8, 4, 1.2), (-1.2, 9.6, 12.6)))
cliff = join(blocks, "Cliff")
add_modifier_and_apply(cliff, 'BEVEL', width=.05, segments=2, limit_method='ANGLE')
smart_uv(cliff); assign(cliff, M_ROCK); move_to(cliff, C_ENV)

# rocas sueltas en la poza
rocks = []
for i in range(9):
    a = rand(0, 6.28)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rand(.4, 1),
                                          location=(math.cos(a) * rand(3, 5.5), 2 - math.sin(a) * rand(4.5, 7), -.05))
    r = bpy.context.active_object; r.scale.z = .6; r.rotation_euler = (rand(0, 3), rand(0, 3), rand(0, 3))
    apply_transforms(r); rocks.append(r)
pool_rocks = join(rocks, "PoolRocks"); smart_uv(pool_rocks); assign(pool_rocks, M_ROCK); move_to(pool_rocks, C_ENV)

# GUIA: CASCADA: Blender crea el plano y su material base; Three.js añade el shader de movimiento después de importar.
# --- Cascada ---
print("Cascada…")
bpy.ops.mesh.primitive_plane_add(size=1, location=(-1.2, 7.2, 6.3), rotation=(math.pi / 2, 0, 0))
fall = bpy.context.active_object; fall.name = "Waterfall"; fall.scale = (3.6, 13, 1)
apply_transforms(fall); assign(fall, M_FALL); move_to(fall, C_ENV)

# --- Pilar central + antorcha ---
print("Pilar y antorcha…")
PX, PY = 3.2, -3.0
parts, z = [], 0.0
for i, (w, h, d) in enumerate([(2.4, .5, 2.4), (1.9, .9, 1.9), (1.7, .8, 1.7), (1.5, .6, 1.5), (1.2, .35, 1.2)]):
    parts.append(cube(f"Pillar_{i}", (w, d, h), (PX, PY, z + h / 2), (0, 0, i * .12))); z += h
TOP = z
bar = lambda n, s, l: parts.append(cube(n, s, l))
fy = PY - .97
bar("Rune_t", (.8, .04, .06), (PX, fy, 1.7)); bar("Rune_b", (.8, .04, .06), (PX, fy, .6))
bar("Rune_l", (.06, .04, 1.1), (PX - .4, fy, 1.15)); bar("Rune_r", (.06, .04, 1.1), (PX + .4, fy, 1.15))
bar("Rune_v", (.06, .04, .7), (PX, fy, 1.2)); bar("Rune_h", (.5, .04, .06), (PX, fy, 1.1))
pillar_blocks, rune_bars = parts[:5], parts[5:]
for r in rune_bars: assign(r, M_RUNE)
for p in pillar_blocks: assign(p, M_ROCK)
pillar = join(pillar_blocks + rune_bars, "Pillar")
smart_uv(pillar); move_to(pillar, C_PROPS)

stick = cylinder("Torch_Stick", .12, .09, 1.5, (PX, PY, TOP + .75)); assign(stick, M_WOOD_T); shade_smooth(stick); move_to(stick, C_PROPS)
cup = cylinder("Torch_Cup", .13, .24, .38, (PX, PY, TOP + 1.55), verts=14); assign(cup, M_METAL); shade_smooth(cup); move_to(cup, C_PROPS)
for o in (stick, cup): smart_uv(o)
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(PX, PY, TOP + 1.75))
anchor = bpy.context.active_object; anchor.name = "Torch_Anchor"; move_to(anchor, C_PROPS)

# --- Troncos ---
trunks = []
for (x, y, tilt) in [(-9, -1, .15), (-6.5, 4, -.06), (8.5, -2, -.12), (11, 3, .1), (6, 7, .05), (-12, -5, 0)]:
    t = cylinder("Trunk", .65, .45, 26, (x, y, 12), (0, tilt, 0)); trunks.append(t)
for t in trunks: apply_transforms(t)
trunks_obj = join(trunks, "Trunks"); shade_smooth(trunks_obj); smart_uv(trunks_obj); assign(trunks_obj, M_BARK); move_to(trunks_obj, C_VEG)

# GUIA: VEGETACIÓN: una malla de hoja con UV y textura alfa se reutiliza para construir el follaje.
# --- Follaje distribuido (hojas con alfa, instancias de una sola malla) ---
print("Follaje…")
me = bpy.data.meshes.new("LeafMesh")
bm = bmesh.new()
vs = [bm.verts.new(p) for p in [(-.5, 0, 0), (.5, 0, 0), (.5, 0, 1), (-.5, 0, 1)]]
face = bm.faces.new(vs)
uvl = bm.loops.layers.uv.new("UVMap")
# Usar la cara recién creada evita acceder a una tabla de índices BMesh desactualizada.
for loop, uv in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
    loop[uvl].uv = uv
bm.to_mesh(me); bm.free(); me.materials.append(M_LEAF)

placed = 0
while placed < 450:
    t = random.random()
    if t < .55:   x, y, z, sc = rand(-16, 16), rand(-14, 6), rand(-.1, .3), rand(1.3, 3)
    elif t < .8:  x, y, z, sc = (1 if random.random() < .5 else -1) * rand(6, 15), rand(-8, 9), rand(1, 7), rand(1.5, 3.2)
    else:         x, y, z, sc = rand(-14, 14), rand(-6, 10), rand(9, 15), rand(2.5, 4.5)
    if math.hypot(x - PX, y - PY) < 1.8 and z < 3: continue
    if z < 1 and math.hypot(x / 5.4, (y - 2) / 7) < 1: continue    # no dentro de la poza
    if z < 1 and abs(x) < 2.2 and -9 < y < -3: continue             # despeja la vista central
    o = bpy.data.objects.new(f"Leaf_{placed:03d}", me)
    o.location = (x, y, z); o.scale = (sc, sc, sc)
    o.rotation_euler = (rand(-.2, .9), rand(-.5, .5), rand(0, 6.28))
    C_VEG.objects.link(o); placed += 1

# ───────────────────────── Iluminación (Blackbody) ─────────────────────────
print("Luces…")
# GUIA: ILUMINACIÓN: configura temperatura de color mediante Blackbody o un color aproximado si no está disponible.
def blackbody_light(name, ltype, kelvin, energy, rgb_fallback, loc, **kw):
    ld = bpy.data.lights.new(name, ltype); ld.energy = energy; ld.color = rgb_fallback
    for k, v in kw.items(): setattr(ld, k, v)
    ld.use_nodes = True
    nt = ld.node_tree
    em = next((n for n in nt.nodes if n.type == 'EMISSION'), None)
    if em:
        bb = nt.nodes.new("ShaderNodeBlackbody"); bb.inputs["Temperature"].default_value = kelvin
        nt.links.new(bb.outputs["Color"], em.inputs["Color"])
    o = bpy.data.objects.new(name, ld); o.location = loc; C_LIGHT.objects.link(o)
    return o

torch_light = blackbody_light("Torch_Light", 'POINT', 2500, 300, (1, .65, .34), (PX, PY, TOP + 2.15), shadow_soft_size=.1)   # zona cálida
moon = blackbody_light("Moon_Light", 'SUN', 8000, 2.5, (.79, .86, 1), (-9, -7, 20), angle=math.radians(4))                      # zona fría
moon.rotation_euler = (math.radians(55), 0, math.radians(-35))

world = bpy.context.scene.world or bpy.data.worlds.new("World"); bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (.012, .05, .06, 1); bg.inputs["Strength"].default_value = 1.0

# ───────────────────────── Cámara y render ─────────────────────────
cam_data = bpy.data.cameras.new("Camera"); cam_data.lens = 28
cam = bpy.data.objects.new("Camera", cam_data); C_LIGHT.objects.link(cam)
cam.location = (0, -14, 3.4)
cam.rotation_euler = (Vector((0, 3, 4.5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc = bpy.context.scene; sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
    try: sc.render.engine = eng; break
    except TypeError: continue
for vt in ('AgX', 'Filmic'):
    try: sc.view_settings.view_transform = vt; break
    except TypeError: continue
try: sc.eevee.use_bloom = True; sc.eevee.use_gtao = True; sc.eevee.use_ssr = True
except Exception: pass

# ───────────────────────── Guardar y exportar ─────────────────────────
print("Guardando .blend…")
try: bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
except Exception as e: print("No se pudo guardar el .blend:", e)

print("Exportando GLB…")
# GUIA: EXPORTACIÓN: guarda geometrías y materiales compatibles en GLB; las cámaras y luces se recrean en Three.js. Intenta compresión Draco.
common = dict(filepath=GLB_PATH, export_format='GLB', export_apply=True, export_yup=True, export_lights=False, export_cameras=False)
try:
    bpy.ops.export_scene.gltf(**common, export_draco_mesh_compression_enable=True)
except Exception as e:
    print("Draco no disponible, exportando sin compresión:", e)
    bpy.ops.export_scene.gltf(**common)

print("\n✔ LISTO\n  .blend:", BLEND_PATH, "\n  GLB   :", GLB_PATH)
