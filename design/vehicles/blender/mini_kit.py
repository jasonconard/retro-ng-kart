"""
The far model of a pilot (<id>-mini.glb): the economical one, its tiniest pieces left out, then
collapsed to MINI faces. Same skeleton, same materials: seen a few pixels high, or on the
weakest devices.
"""
MINI = 1200
#: A loose piece smaller than this (m, its box's diagonal) is not seen from afar
CRUMB = 0.045
#: The materials of the eyes, kept whatever their size
LOOK = ("iris", "eye", "white")


def mini(name):
    o = bpy.data.objects[name]
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    keep = {i for i, m in enumerate(me.materials) if m and m.name.split("_")[-1].split(".")[0] in LOOK}
    seen, gone = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        piece, todo = [], [v]
        seen.add(v)
        while todo:
            x = todo.pop()
            piece.append(x)
            for e in x.link_edges:
                w = e.other_vert(x)
                if w not in seen:
                    seen.add(w)
                    todo.append(w)
        size = Vector([max(p.co[k] for p in piece) - min(p.co[k] for p in piece) for k in range(3)]).length
        eyes = any(f.material_index in keep for p in piece for f in p.link_faces)
        if size < (0.02 if eyes else CRUMB):
            gone += piece
    bmesh.ops.delete(bm, geom=gone, context="VERTS")
    bm.to_mesh(me)
    bm.free()
    n = len(me.polygons)
    if n > MINI:
        # (the seams between two colours go last: the stripes, the cuffs stay in place)
        me = o.data
        inks = {}
        for p in me.polygons:
            for v in p.vertices:
                inks.setdefault(v, set()).add(p.material_index)
        seam = o.vertex_groups.new(name="x_seam")
        seam.add([v for v, m in inks.items() if len(m) == 1], 1.0, "REPLACE")
        seam.add([v for v, m in inks.items() if len(m) > 1], 0.35, "REPLACE")
        m = o.modifiers.new("mini", "DECIMATE")
        m.ratio = MINI / n
        m.use_collapse_triangulate = True
        m.vertex_group = "x_seam"
        m.vertex_group_factor = 1.6
        while o.modifiers[0] != m:
            select([o], o)
            bpy.ops.object.modifier_move_up(modifier="mini")
        select([o], o)
        bpy.ops.object.modifier_apply(modifier="mini")
        o.vertex_groups.remove(o.vertex_groups["x_seam"])
    print("  mini", name, n, "→", len(o.data.polygons))
