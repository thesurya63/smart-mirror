"""Works out bounced light with Blender's Cycles and stores one colour per vertex. Run through tools/bake.mjs."""
import json, sys, time
import bpy, numpy as np

samples = int(sys.argv[1])
info = json.load(open('out/bake/scene.json'))
raw = np.fromfile('out/bake/scene.bin', dtype=np.uint8)
take = lambda off, n, t: raw[off:off + n * 4].view(t).copy()

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
cy = sc.cycles
cy.samples = samples; cy.use_adaptive_sampling = False; cy.device = 'CPU'
cy.max_bounces = 8; cy.diffuse_bounces = 6; cy.sample_clamp_indirect = 12; cy.sample_clamp_direct = 0
cy.caustics_reflective = cy.caustics_refractive = False

mats = {}
def material(color, emit):
    key = (tuple(round(c, 3) for c in color), tuple(round(c, 3) for c in emit))
    if key not in mats:
        m = bpy.data.materials.new('m'); m.use_nodes = True
        nt = m.node_tree; nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*[min(c, .85) for c in color], 1)
        shader = d
        if max(emit) > 0:
            e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*[c / max(emit) for c in emit], 1); e.inputs[1].default_value = max(emit)
            shader = nt.nodes.new('ShaderNodeAddShader'); nt.links.new(d.outputs[0], shader.inputs[0]); nt.links.new(e.outputs[0], shader.inputs[1])
        nt.links.new(shader.outputs[0], out.inputs[0])
        mats[key] = m
    return mats[key]

def build(name, items):
    P, N, I, M, slots, base = [], [], [], [], [], 0
    for m in items:
        p = take(m['pos'], m['verts'] * 3, np.float32).reshape(-1, 3)
        n = take(m['nor'], m['verts'] * 3, np.float32).reshape(-1, 3)
        i = take(m['idx'], m['tris'] * 3, np.uint32).astype(np.int32)
        if m['shell']:  # nudge edges of the shell off the corners, so they sample the room and not the outside
            p[:, 0] = np.clip(p[:, 0], -3.588, 3.588); p[:, 1] = np.clip(p[:, 1], .0, 2.85); p[:, 2] = np.clip(p[:, 2], -3.088, 5.588)
            flat = np.abs(n[:, 1]) < .5
            p[flat, 1] = np.clip(p[flat, 1], .012, 2.838)
        mat = material(m['color'], m['emit'])
        if mat not in slots: slots.append(mat)
        P.append(p); N.append(n); I.append(i + base); M.append(np.full(m['tris'], slots.index(mat), np.int32)); base += len(p)
    P, N, I, M = map(np.concatenate, (P, N, I, M))
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(P)); me.vertices.foreach_set('co', P.ravel())
    me.loops.add(len(I)); me.loops.foreach_set('vertex_index', I)
    t = len(I) // 3
    me.polygons.add(t); me.polygons.foreach_set('loop_start', np.arange(t, dtype=np.int32) * 3)
    for s in slots: me.materials.append(s)
    me.polygons.foreach_set('material_index', M)
    me.polygons.foreach_set('use_smooth', np.ones(t, bool))
    me.update()
    me.normals_split_custom_set_from_vertices(N)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    return ob, P, N, I

targets = [m for m in info['meshes'] if m['target']]
ob, P, N, I = build('room', targets)
build('blockers', [m for m in info['meshes'] if not m['target']])
me = ob.data
assert len(me.vertices) == len(P)

sun = info['sun']
L = bpy.data.lights.new('sun', 'SUN'); L.angle = .012
from mathutils import Color, Vector
c = [((sun['color'] >> s) & 255) / 255 for s in (16, 8, 0)]
L.color = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
L.energy = sun['strength']
so = bpy.data.objects.new('sun', L); sc.collection.objects.link(so)
d = Vector(sun['target']) - Vector(sun['position'])
so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = d.to_track_quat('-Z', 'Y')

# Sky above the horizon, sunlit city haze below
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
nt = w.node_tree; nt.nodes.clear()
tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
bg = nt.nodes.new('ShaderNodeBackground'); out = nt.nodes.new('ShaderNodeOutputWorld'); mr = nt.nodes.new('ShaderNodeMapRange')
mr.inputs['From Min'].default_value = -1
nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Y'], mr.inputs[0]); nt.links.new(mr.outputs[0], ramp.inputs[0])
nt.links.new(ramp.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], out.inputs[0])
e = ramp.color_ramp.elements
e[0].position = .35; e[0].color = (.20, .19, .18, 1); e[1].position = 1; e[1].color = (.42, .58, .85, 1)
m = e.new(.53); m.color = (.80, .80, .78, 1)
bg.inputs[1].default_value = 4.6

bpy.context.view_layer.objects.active = ob; ob.select_set(True)
def bake(kind):
    a = me.color_attributes.new(kind, 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a
    t = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={kind}, target='VERTEX_COLORS')
    v = np.empty(len(P) * 4, np.float32); me.color_attributes[kind].data.foreach_get('color', v)
    print(f'{kind}: {time.time() - t:.0f}s', flush=True)
    return v.reshape(-1, 4)[:, :3]

light = bake('INDIRECT')      # everything after its first bounce, sunlight included
so.hide_render = True         # the film draws direct sunlight itself
light = light + bake('DIRECT')

light.astype(np.float32).tofile('out/bake/raw.bin')
# Calm remaining speckle: repeatedly average each point with neighbours that face the same way,
# trusting a neighbour less the more its brightness differs, so real shadow edges survive.
E = I.reshape(-1, 3); a = np.concatenate([E[:, 0], E[:, 1], E[:, 2]]); b = np.concatenate([E[:, 1], E[:, 2], E[:, 0]])
a, b = np.concatenate([a, b]), np.concatenate([b, a])
same = np.einsum('ij,ij->i', N[a], N[b]) > .9; a, b = a[same], b[same]
light = np.minimum(np.nan_to_num(light), 60)
for it in range(14):
    lum = light.mean(1) + .02
    ref = lum if it < 2 else ref * .5 + lum * .5
    wgt = np.exp(-((np.log(ref[a]) - np.log(ref[b])) / (.9 if it < 4 else .35)) ** 2)
    cnt = 1 + np.bincount(a, wgt, len(P))
    light = np.stack([(light[:, k] + np.bincount(a, light[b, k] * wgt, len(P))) / cnt for k in range(3)], 1).astype(np.float32)
light = np.clip(np.nan_to_num(light), 0, 60)
light.astype(np.float16).tofile('public/bake/light.bin')
print('points', len(P), 'mean', light.mean(0), 'max', light.max())
