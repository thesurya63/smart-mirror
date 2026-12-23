"""Build public/models/person/ from Microsoft Rocketbox (MIT licence).
Usage: python tools/make-person.py <microsoft-rocketbox checkout>   (needs bpy, numpy, pillow)"""
import os, sys, shutil
import bpy
import numpy as np
from PIL import Image

SRC = os.path.join(sys.argv[1], 'Assets')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'models', 'person')
WHO = os.path.join(SRC, 'Avatars/Adults/Male_Adult_10')
KEEP = ['AK_09', 'AK_10', 'AK_25', 'AK_44', 'AK_45', 'AK_03', 'AK_01', 'AK_02',
        'AK_04', 'AK_05', 'AK_07', 'AK_08', 'AK_19', 'AK_20', 'AK_28', 'AK_29', 'AK_48', 'AK_49']   # blinks, jaw, smile, brows; then what a wide smile moves
CLIPS = {   # name: (file, last frame to keep)
    'idle': ('static/m_idle_neutral_01', None), 'breathe': ('static/m_idle_breathe_01', None),
    'talk': ('static/m_gestic_talk_neutral_01', None), 'talkRelaxed': ('static/m_gestic_talk_relaxed_01', None),
    'listen': ('static/m_gestic_listen_neutral_01', None),
    'walk': ('xy/m_walk_neutral', None), 'walkStart': ('xy/m_walk_start', None), 'walkStop': ('xy/m_walk_stop', None),
    'sitTable': ('static/m_sit_table_idle_neutral_01', None),
    'turnLeftWalk': ('xyz/m_turn_left_180_to_walk', None), 'turnRightWalk': ('xyz/m_turn_right_180_to_walk', None),
}
os.makedirs(OUT, exist_ok=True)

# ---- Textures
def tex(name): return Image.open(os.path.join(WHO, 'Textures', f'm024_{name}.tga'))
for part in ('head', 'body'):
    tex(f'{part}_color').convert('RGB').save(f'{OUT}/{part}_color.jpg', quality=92)
    tex(f'{part}_normal').convert('RGB').save(f'{OUT}/{part}_normal.jpg', quality=93)
    tex(f'{part}_specular').convert('L').point(lambda v: int(225 - 0.5 * v)).save(f'{OUT}/{part}_rough.jpg', quality=88)   # shinier = less rough
tex('opacity_color').convert('RGBA').save(f'{OUT}/hair.png', optimize=True)
shutil.copy(os.path.join(sys.argv[1], 'LICENSE.md'), f'{OUT}/LICENSE.md')

# ---- Body, skeleton and the face shapes the film uses
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.fbx(filepath=f'{WHO}/Export/Male_Adult_10_facial.fbx')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
for o in (rig, body, body.data.shape_keys): o.animation_data_clear()
for k in list(body.data.shape_keys.key_blocks)[1:]:
    if k.name.startswith('AA_VI_') or k.name[:5] in KEEP: k.value = 0
    else: body.shape_key_remove(k)
rig.name = 'Person'
rig.rotation_mode = 'QUATERNION'
bones = [b for b in rig.pose.bones]
rest = {b.name: (b.bone.parent.matrix_local.inverted() @ b.bone.matrix_local if b.parent else b.bone.matrix_local).to_quaternion() for b in bones}
FACE = set(rig.data.bones['Bip01 Head'].children_recursive)
moving = [b for b in bones if b.bone not in FACE]

# ---- Movements: copy the angle between each joint and its parent, since the rest poses differ
rig.animation_data_create()
actions = []
for name, (path, last) in CLIPS.items():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=f'{SRC}/Animations/all_animations_max_motextr_{path}.max.fbx')
    new = set(bpy.data.objects) - before
    src = next(o for o in new if o.type == 'ARMATURE')
    a, b = (int(v) for v in src.animation_data.action.frame_range)
    frames = range(a, min(b, last or b) + 1)
    quats = {p.name: [] for p in moving}; place, turn = [], []
    for f in frames:
        scene.frame_set(f)
        for p in moving:
            q = src.pose.bones[p.name]
            local = (q.parent.matrix.inverted() @ q.matrix if q.parent else q.matrix).to_quaternion()
            d = rest[p.name].inverted() @ local
            prev = quats[p.name]
            if prev and prev[-1].dot(d) < 0: d.negate()
            prev.append(d)
        l, r, _ = src.matrix_world.decompose()
        if turn and turn[-1].dot(r) < 0: r.negate()
        place.append(l); turn.append(r)
    for o in new: bpy.data.objects.remove(o)
    act = bpy.data.actions.new(name)
    slot = act.slots.new('OBJECT', 'Person')
    curves = act.layers.new('all').strips.new(type='KEYFRAME').channelbag(slot, ensure=True).fcurves
    def write(path, values):
        values = np.array(values, dtype=np.float32)
        for i in range(values.shape[1]):
            c = curves.new(path, index=i)
            c.keyframe_points.add(len(values))
            co = np.stack([np.arange(len(values), dtype=np.float32), values[:, i]], 1)
            c.keyframe_points.foreach_set('co', co.ravel())
            c.keyframe_points.foreach_set('interpolation', np.ones(len(values), dtype=np.int32))   # linear
            c.update()
    for p in moving: write(f'pose.bones["{p.name}"].rotation_quaternion', [tuple(q) for q in quats[p.name]])
    write('location', [tuple(v) for v in place]); write('rotation_quaternion', [tuple(q) for q in turn])
    actions.append((act, slot))
    print('CLIP', name, len(frames), 'frames, moved', [round(v, 2) for v in place[-1] - place[0]])
for p in bones: p.rotation_mode = 'QUATERNION'
for act, slot in actions:
    t = rig.animation_data.nla_tracks.new(); t.name = act.name
    s = t.strips.new(act.name, 0, act); s.action_slot = slot
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=f'{OUT}/person.glb', export_format='GLB', export_materials='PLACEHOLDER',
    export_animation_mode='NLA_TRACKS', export_morph_normal=False, export_force_sampling=True, export_optimize_animation_size=True)
print('DONE', os.path.getsize(f'{OUT}/person.glb') // 1024, 'KB')
