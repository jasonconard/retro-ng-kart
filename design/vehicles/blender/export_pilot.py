"""
Exports one pilot of pilots.blend as design/vehicles/models/<id>.glb.

Run inside Blender (Text editor, or through the Blender MCP) with PILOT set:
the mesh object is named like the pilot ("Loki"), its armature "<Name>_rig".
The toon materials (Diffuse → Shader to RGB → constant ramp → Emission) do not
survive glTF: for the export each one gets a Principled BSDF holding its lit
colour (the ramp's top step), then the toon nodes are put back. In the game,
glb-pilots.js turns them into MeshToonMaterial.
"""
import bpy
import os

PILOT = globals().get("PILOT", "Loki")
FILE = globals().get("FILE", PILOT.lower())  # the pilot's id in the game, e.g. "turbo-tina"
OUT = os.path.join(os.path.dirname(bpy.data.filepath), "..", "models", FILE + ".glb")


def export(name=PILOT, path=OUT):
    ob = bpy.data.objects[name]
    rig = bpy.data.objects[name + "_rig"]
    ob.data.validate(verbose=False)
    mats = [m for m in ob.data.materials if m and m.use_nodes]
    saved = {}
    for m in mats:
        nt = m.node_tree
        ramp = next(n for n in nt.nodes if n.type == "VALTORGB")
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        saved[m.name] = out.inputs[0].links[0].from_socket
        pr = nt.nodes.new("ShaderNodeBsdfPrincipled")
        pr.name = "gltf_export"
        pr.inputs["Base Color"].default_value = list(ramp.color_ramp.elements[1].color)
        pr.inputs["Roughness"].default_value = 1
        if "alpha" in m:  # see-through glass
            pr.inputs["Alpha"].default_value = m["alpha"]
            try:
                m.surface_render_method = "BLENDED"
            except Exception:
                pass
        nt.links.new(pr.outputs[0], out.inputs[0])
    try:
        for o in bpy.context.view_layer.objects:  # hidden ones too (select_all skips them)
            o.select_set(False)
        rig.select_set(True)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.export_scene.gltf(
            filepath=os.path.normpath(path), export_format="GLB", use_selection=True,
            export_skins=True, export_animations=False, export_apply=False, export_texcoords=False,
        )
    finally:
        for m in mats:
            nt = m.node_tree
            out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
            nt.links.new(saved[m.name], out.inputs[0])
            nt.nodes.remove(nt.nodes["gltf_export"])
    return os.path.normpath(path)


if __name__ == "__main__" or "PILOT" in globals():
    print("exported", export())
