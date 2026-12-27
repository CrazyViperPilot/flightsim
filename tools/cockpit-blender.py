"""Convert the standalone inspection GLB to a packed Blender inspection copy."""
import os
import sys
import bpy
from mathutils import Vector

airport = '--airport' in sys.argv
bridge = '--bridge' in sys.argv
base = '.cache/Viper-Bridge' if bridge else '.cache/Viper-Airport' if airport else '.cache/Viper-Cockpit'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(base+'.glb'))
bpy.context.scene.unit_settings.system='METRIC'
bpy.ops.file.pack_all()
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='TEXTURE'
            if bridge:
                space.shading.color_type='VERTEX'
                space.clip_end=3500
                space.region_3d.view_distance=215
                space.region_3d.view_location=(0,0,12)
                space.region_3d.view_rotation=Vector((.45,-.85,.36)).to_track_quat('Z','Y')
                continue
            if airport:
                space.clip_end=12000
                space.region_3d.view_distance=350
                space.region_3d.view_location=(190,-765,23)
                space.region_3d.view_rotation=Vector((-.9,-.41,.4)).to_track_quat('Z','Y')
                continue
            space.region_3d.view_distance=1.42
            space.region_3d.view_location=(0,.26,-.32)
            space.region_3d.view_rotation=Vector((.12,-.43,.79)).to_track_quat('Z','Y')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(base+'.blend'),compress=True)
