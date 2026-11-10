"""Editable Phase 1 carriage. Run in Blender 4.5+ with --background --python-exit-code 1 --python.

All dimensions are meters. X=length, Y=width, Z=up. No external dependencies.
The side/top renders are temporary architectural cutaways; the saved scene is complete.
"""
import bpy
import math
import json
import struct
from pathlib import Path
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[1]
P = dict(length=11.2, width=2.8, height=2.7, zone=9.6, vestibule=.8,
         module=1.6, modules=6, aisle=1.0, furniture_depth=.9,
         wall=.10, window_width=1.32, window_height=1.12,
         window_center_z=1.52, window_radius=.14,
         table_x=.50, table_y=.70, table_top=.75,
         seat_depth=.40, seat_width=.82, seat_top=.45,
         ceiling_thickness=.075)
HALF_LENGTH=P['length']/2
HALF_WIDTH=P['width']/2
ZONE_HALF=P['zone']/2
assert abs(P['zone']+2*P['vestibule']-P['length'])<1e-8
assert abs(P['module']*P['modules']-P['zone'])<1e-8
assert abs(2*P['furniture_depth']+P['aisle']-P['width'])<1e-8
BLEND = ROOT / 'models' / 'carriage_phase1.blend'
GLB = ROOT / 'exports' / 'carriage_phase1.glb'
REPORT = ROOT / 'exports' / 'carriage_phase1_validation.json'
for folder in ('scripts', 'models', 'exports', 'renders', 'references'):
    (ROOT / folder).mkdir(exist_ok=True)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for col in list(bpy.data.collections):
    bpy.data.collections.remove(col)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
scene.unit_settings.length_unit = 'METERS'
COL = {}
for name in ('Architecture', 'Windows', 'Furniture', 'Fixtures', 'Materials', 'Presentation'):
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    COL[name] = col

def move(obj, collection):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    COL[collection].objects.link(obj)
    return obj

def material(name, color, roughness, metal=0, noise=False, scale=(3, 35, 35)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*color, 1)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bs = nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*color, 1)
    bs.inputs['Roughness'].default_value = roughness
    bs.inputs['Metallic'].default_value = metal
    if noise:
        tex = nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = 4
        tex.inputs['Detail'].default_value = 2
        coord = nodes.new('ShaderNodeTexCoord')
        mult = nodes.new('ShaderNodeVectorMath')
        mult.operation = 'MULTIPLY'
        mult.inputs[1].default_value = scale
        links.new(coord.outputs['Generated'], mult.inputs[0])
        links.new(mult.outputs[0], tex.inputs['Vector'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .16
        bump.inputs['Distance'].default_value = .007 if metal == 0 else .001
        links.new(tex.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], bs.inputs['Normal'])
        # Base color and roughness remain constant glTF-compatible PBR factors.
    return mat

walnut = material('Walnut_Dark', (.105, .038, .016), .39, noise=True)
panel = material('Walnut_Panel', (.18, .073, .027), .43, noise=True)
ceiling_mat = material('Walnut_Ceiling', (.255, .116, .044), .48, noise=True)
floor_mat = material('Walnut_Floor', (.075, .037, .019), .53, noise=True)
leather = material('Leather_Burgundy', (.19, .018, .028), .43, noise=True, scale=(17, 17, 17))
piping = material('Leather_Piping', (.10, .008, .013), .47)
brass = material('Brass_Aged', (.46, .285, .085), .34, .78)
dark_metal = material('Hardware_Dark', (.028, .023, .018), .46, .65)
table_mat = material('Walnut_Table', (.27, .115, .043), .34, noise=True)
ivory = material('Lamp_Opal', (.92, .65, .30), .36)
bs = ivory.node_tree.nodes.get('Principled BSDF')
bs.inputs['Emission Color'].default_value = (1, .52, .17, 1)
bs.inputs['Emission Strength'].default_value = 1.6
door_glass = material('Door_Inset_Dark', (.033, .045, .04), .3, .15)

def parent_keep_transform(obj, parent):
    bpy.context.view_layer.update()
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()

def finish(obj, name, mat, collection, parent=None):
    obj.name = name
    move(obj, collection)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        parent_keep_transform(obj, parent)
    return obj

def bevel(obj, amount, segments=3):
    if amount:
        mod = obj.modifiers.new('Rounded_Edges', 'BEVEL')
        mod.width = amount
        mod.segments = segments
    mod = obj.modifiers.new('Weighted_Normals', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True
    return obj

def box(name, loc, dims, mat=walnut, col='Architecture', radius=.015, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(obj, name, mat, col, parent)
    for poly in obj.data.polygons:
        poly.use_smooth = bool(radius)
    bevel(obj, radius)
    return obj

def empty(name, col, **props):
    obj = bpy.data.objects.new(name, None)
    COL[col].objects.link(obj)
    obj.empty_display_size = .12
    for key, value in props.items():
        obj[key] = value
    return obj

def mesh(name, verts, faces, mat, col, parent=None):
    data = bpy.data.meshes.new(name + '_Mesh')
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    COL[col].objects.link(obj)
    if mat:
        data.materials.append(mat)
    if parent:
        parent_keep_transform(obj, parent)
    return obj

def tube(name, points, radius=.012, mat=brass, col='Fixtures', parent=None):
    data = bpy.data.curves.new(name + '_Curve', 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 1
    data.bevel_depth = radius
    data.bevel_resolution = 2
    sp = data.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    obj = bpy.data.objects.new(name, data)
    COL[col].objects.link(obj)
    data.materials.append(mat)
    if parent:
        parent_keep_transform(obj, parent)
    return obj

def cylinder(name, loc, radius, depth, mat=brass, col='Fixtures', parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius, depth=depth, location=loc)
    obj = finish(bpy.context.object, name, mat, col, parent)
    bevel(obj, .008, 2)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

def uv_sphere(name, loc, scale, mat, col='Fixtures', parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=loc)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(obj, name, mat, col, parent)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

def rounded_points(w, h, r, steps=8):
    pts = []
    for cx, cz, start in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90),
                          (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for k in range(steps + 1):
            a = math.radians(start + k * 90 / steps)
            pts.append((cx + r*math.cos(a), cz + r*math.sin(a)))
    return pts

def wall_ring(name, cx, y0, y1, cz, outer, inner, mat, col, parent=None):
    # Outer and inner loops have matching vertex counts, extruded through wall thickness.
    n = len(inner)
    verts = [(cx+x, y, cz+z) for y in (y0, y1) for loop in (outer, inner) for x,z in loop]
    faces = []
    for i in range(n):
        j = (i+1) % n
        faces += [(i,j,n+j,n+i), (2*n+i,3*n+i,3*n+j,2*n+j),
                  (i,2*n+i,2*n+j,j), (n+i,n+j,3*n+j,3*n+i)]
    obj = mesh(name, verts, faces, mat, col, parent)
    # Correct normals for glTF backface culling.
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)
    return obj

def window_frame(name, cx, y, cz, w, h, r, width, mat, parent=None):
    inner = rounded_points(w,h,r)
    outer = rounded_points(w+2*width,h+2*width,r+width)
    obj = wall_ring(name,cx,y-.018,y+.018,cz,outer,inner,mat,'Windows',parent)
    bevel(obj,.005,2)
    return obj

def arch_z(y):
    return P['height'] - .50 * (1-math.cos(math.pi*y/P['width']))

def arch_shell(name, x0, x1, thickness, offset, mat):
    steps = 48
    ys = [-HALF_WIDTH+P['width']*i/steps for i in range(steps+1)]
    verts = [(x,y,arch_z(y)+off+offset) for off in (0,thickness) for x in (x0,x1) for y in ys]
    n = steps+1
    faces = []
    for k in range(steps):
        faces += [(k,k+1,n+k+1,n+k), (2*n+k,3*n+k,3*n+k+1,2*n+k+1),
                  (k,2*n+k,2*n+k+1,k+1), (n+k,n+k+1,3*n+k+1,3*n+k)]
    faces += [(0,n,3*n,2*n),(n-1,3*n-1,4*n-1,2*n-1)]
    obj = mesh(name,verts,faces,mat,'Architecture')
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj

# Architecture: the clear boundaries, rather than outer body, define all placements.
floor = box('Floor_Main',(0,0,-.065),(P['length'],P['width'],.13),floor_mat,radius=.008)
floor['clear_length_m'] = P['length']
floor['clear_width_m'] = P['width']
# Thin seams preserve an exactly flat Z=0 navigation surface.
for i in range(1,16):
    y = -HALF_WIDTH + i*P['width']/16
    box(f'Floor_Plank_Seam_{i:02}',(0,y,.0007),(P['length']-.02,.004,.0014),dark_metal,radius=0)
for row in range(16):
    y=-HALF_WIDTH+(row+.5)*P['width']/16
    for j in range(5):
        x=-4.8+j*2.15+(row%3)*.35
        if x<5.55:
            box(f'Floor_Joint_{row:02}_{j:02}',(x,y,.0007),(.003,2.8/16-.006,.0014),dark_metal,radius=0)
ceiling = arch_shell('Ceiling_Main',-HALF_LENGTH,HALF_LENGTH,P['ceiling_thickness'],0,ceiling_mat)
ceiling['interior_apex_m']=2.7
roof_parts = [ceiling]
for i,x in enumerate([-HALF_LENGTH]+[-ZONE_HALF+i*P['module'] for i in range(P['modules']+1)]+[HALF_LENGTH]):
    rib=arch_shell(f'Ceiling_Rib_{i+1:02}',max(-HALF_LENGTH,x-.035),min(HALF_LENGTH,x+.035),.045,-.045,walnut)
    roof_parts.append(rib)
    roof_parts.append(tube(f'Ceiling_Rib_Inlay_{i+1:02}',[(x,y,arch_z(y)-.047) for y in [-HALF_WIDTH+.02+j*(P['width']-.04)/40 for j in range(41)]],.006,brass,'Architecture'))
for y in (-.72,.72):
    roof_parts.append(box(f'Ceiling_Longitudinal_Trim_{y}',(0,y,arch_z(y)-.018),(P['length']-.02,.045,.035),walnut,radius=.012))

side_parts = {'Left': [], 'Right': []}
windows=[]
booths=[]
seats=[]
tables=[]
for side, sign in (('Left',1),('Right',-1)):
    y=sign*(HALF_WIDTH+P['wall']/2)
    side_parts[side].append(box(f'Wall_{side}_Lower',(0,y,.465),(P['length'],P['wall'],.93),walnut))
    side_parts[side].append(box(f'Wall_{side}_Header',(0,y,2.15),(P['length'],P['wall'],.10),walnut))
    for x in (-(ZONE_HALF+P['vestibule']/2),ZONE_HALF+P['vestibule']/2):
        side_parts[side].append(box(f'Vestibule_{side}_{x}',(x,y,1.10),(P['vestibule'],P['wall'],2.2),panel))
        for dx in (-.28,.28):
            side_parts[side].append(box(f'Vestibule_Pilaster_{side}_{x}_{dx}',(x+dx,sign*1.393,1.15),(.035,.025,1.9),walnut,radius=.008))
    for z, depth, height in ((.12,.035,.12),(.88,.065,.065),(2.13,.065,.055)):
        side_parts[side].append(box(f'Wall_{side}_Rail_{z}',(0,sign*(HALF_WIDTH-depth/2),z),(P['length'],depth,height),walnut,radius=.012))
        if z>.5:
            side_parts[side].append(box(f'Wall_{side}_Rail_Inlay_{z}',(0,sign*(HALF_WIDTH-depth-.003),z+.015),(P['length']-.02,.009,.009),brass,radius=.003))
    for idx in range(P['modules']):
        tag=f'{side}_{idx+1:02}'
        x=-ZONE_HALF+(idx+.5)*P['module']
        inner=rounded_points(P['window_width'],P['window_height'],P['window_radius'])
        # Ray projection onto the module rectangle yields a real wall with a rounded hole.
        outer=[]
        for a,b in inner:
            factor=min((P['module']/2)/abs(a) if abs(a)>1e-8 else 1e9,.60/abs(b) if abs(b)>1e-8 else 1e9)
            outer.append((a*factor,b*factor))
        wall=wall_ring(f'Wall_{tag}_Opening',x,sign*HALF_WIDTH,sign*(HALF_WIDTH+P['wall']),P['window_center_z'],outer,inner,panel,'Architecture')
        side_parts[side].append(wall)
        ww,wh,wr,wz=P['window_width'],P['window_height'],P['window_radius'],P['window_center_z']
        target=window_frame(f'Window_{tag}',x,sign*(HALF_WIDTH-.008),wz,ww,wh,wr,.047,walnut)
        target['interaction_type']='portal_window'
        target['portal_id']=f'window_{side.lower()}_{idx+1:02}'
        target['opening_width_m']=ww
        target['opening_height_m']=wh
        target['opening_center']=[x,sign*HALF_WIDTH,wz]
        windows.append(target)
        window_frame(f'Window_{tag}_Brass_Bead',x,sign*(HALF_WIDTH-.035),wz,ww+.015,wh+.015,wr+.008,.012,brass,target)
        window_frame(f'Window_{tag}_Inner_Reveal',x,sign*(HALF_WIDTH+.048),wz,ww,wh,wr,.014,brass,target)
        sill=box(f'Window_{tag}_Sill',(x,sign*1.34,.925),(1.44,.12,.045),table_mat,'Windows',.015,target)
        for dx in (-.77,.77):
            side_parts[side].append(box(f'Wall_{tag}_Stile_{dx}',(x+dx,sign*1.38,1.52),(.045,.04,1.20),walnut,radius=.008))
        # Recessed lower panels, readable between furniture parts.
        side_parts[side].append(box(f'Wall_{tag}_Lower_Panel',(x,sign*1.393,.48),(1.42,.018,.58),panel,radius=.018))

        booth=empty(f'Booth_{tag}','Furniture',module_index=idx+1,side=side)
        booths.append(booth)
        yc=sign*(P['aisle']/2+P['furniture_depth']/2)
        for label,direction in (('A',-1),('B',1)):
            name=f'Seat_{tag}_{label}'
            assembly=empty(name,'Furniture',seat_height_m=.45)
            assembly.parent=booth
            seats.append(assembly)
            sx=x+direction*(P['module']/2-.29)
            bx=x+direction*(P['module']/2-.084)
            box(name+'_Plinth',(sx,yc,.18),(.44,.82,.32),walnut,'Furniture',.025,assembly)
            box(name+'_Kickplate',(sx,yc,.065),(.45,.83,.045),brass,'Furniture',.009,assembly)
            box(name+'_Cushion',(sx,yc,P['seat_top']-.06),(P['seat_depth'],P['seat_width'],.12),leather,'Furniture',.055,assembly)
            # Rounded back silhouette and inset padded face, independently editable.
            box(name+'_Back_Rail',(bx,yc,.75),(.12,.85,.65),brass,'Furniture',.055,assembly)
            box(name+'_Back_Shell',(bx,yc,.75),(.125,.82,.62),walnut,'Furniture',.052,assembly)
            back=box(name+'_Back_Cushion',(bx-direction*.065,yc,.77),(.125,.76,.53),leather,'Furniture',.060,assembly)
            back.rotation_euler[1]=direction*math.radians(-4)
            for yy in (-.26,0,.26):
                tube(name+f'_Back_Seam_{yy}',[(bx-direction*.132,yc+yy,.55),(bx-direction*.142,yc+yy,.76),(bx-direction*.12,yc+yy,.97)],.0025,piping,'Furniture',assembly)
            # Brass shoulder rail and slender aisle arm, entirely outside |Y| < .5.
            tube(name+'_Shoulder_Rail',[(bx,yc-.37,1.035),(bx,yc+.37,1.035)],.014,brass,'Furniture',assembly)
            ay=sign*(P['aisle']/2+.045)
            tube(name+'_Aisle_Arm',[(bx,ay,.96),(bx-direction*.10,ay,.72),(sx-direction*.09,ay,.64),(sx-direction*.15,ay,.61)],.016,brass,'Furniture',assembly)
        table=box(f'Table_{tag}',(x,yc,P['table_top']-.025),(P['table_x'],P['table_y'],.05),table_mat,'Furniture',.045,booth)
        table['top_height_m']=.75
        tables.append(table)
        box(f'Table_{tag}_Brass_Edge',(x,yc,P['table_top']-.045),(P['table_x']+.006,P['table_y']+.006,.018),brass,'Furniture',.035,table)
        cylinder(f'Table_{tag}_Pedestal',(x,yc,.355),.037,.68,brass,'Furniture',table)
        cylinder(f'Table_{tag}_Foot',(x,yc,.035),.14,.045,brass,'Furniture',table)

        rack=empty(f'Luggage_Rack_{tag}','Fixtures')
        # Open slat lattice rather than a solid shelf.
        for yy in (1.06,1.18,1.30,1.37):
            tube(f'Rack_{tag}_Rail_{yy}',[(x-.74,sign*yy,2.17),(x+.74,sign*yy,2.17)],.010,brass,'Fixtures',rack)
        for k in range(15):
            xx=x-.72+k*1.44/14
            tube(f'Rack_{tag}_Crossbar_{k:02}',[(xx,sign*1.06,2.17),(xx,sign*1.37,2.17)],.005,brass,'Fixtures',rack)
        for dx in (-.71,.71):
            xx=x+dx
            tube(f'Rack_{tag}_Bracket_{dx}',[(xx,sign*1.38,1.99),(xx,sign*1.36,2.04),(xx,sign*1.26,2.10),(xx,sign*1.08,2.13),(xx,sign*1.045,2.17),(xx,sign*1.07,2.23),(xx,sign*1.35,2.25)],.013,brass,'Fixtures',rack)
            box(f'Rack_{tag}_Mount_{dx}',(xx,sign*1.386,2.075),(.045,.024,.19),brass,'Fixtures',.018,rack)

end_parts=[]
for label,sign in (('Front',1),('Rear',-1)):
    x=sign*(HALF_LENGTH+P['wall']/2)
    for yy in (-.98,.98):
        end_parts.append(box(f'End_Wall_{label}_{yy}',(x,yy,1.1),(.10,.84,2.2),panel))
        for yoff in (-.32,.32):
            end_parts.append(box(f'End_Pilaster_{label}_{yy}_{yoff}',(sign*(HALF_LENGTH-.015),yy+yoff,1.1),(.03,.038,1.96),walnut,radius=.008))
    end_parts.append(box(f'End_Header_{label}',(x,0,2.15),(.10,1.14,.10),walnut))
    # Arch-shaped end gable closes the ceiling without exceeding the clear boundary.
    ys=[-HALF_WIDTH+P['width']*i/48 for i in range(49)]
    outline=[(-HALF_WIDTH,arch_z(HALF_WIDTH)),(HALF_WIDTH,arch_z(HALF_WIDTH))]+[(y,arch_z(y)) for y in reversed(ys)]
    n=len(outline)
    verts=[(xx,y,z) for xx in (sign*HALF_LENGTH,sign*(HALF_LENGTH+P['wall'])) for y,z in outline]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    end_parts.append(mesh(f'End_Gable_{label}',verts,faces,panel,'Architecture'))
    door=box(f'Door_{label}',(sign*(HALF_LENGTH+.04),0,1.04),(.08,1.04,2.08),walnut,radius=.025)
    door['clear_passage_width_m']=1.0
    door['future_animation']='hinge_about_side_jamb'
    # Set the door origin to its hinge without moving geometry.
    hinge=Vector((sign*(HALF_LENGTH+.04),-.52,0))
    delta=door.location-hinge
    for vert in door.data.vertices:
        vert.co+=delta
    door.location=hinge
    end_parts.append(door)
    end_parts.append(box(f'Door_{label}_Inset',(sign*(HALF_LENGTH-.009),0,1.34),(.018,.65,.94),door_glass,radius=.06,parent=door))
    end_parts.append(box(f'Door_{label}_Lower_Panel',(sign*(HALF_LENGTH-.01),0,.40),(.018,.70,.50),panel,radius=.025,parent=door))
    for yy in (-.565,.565):
        end_parts.append(box(f'Door_{label}_Jamb_{yy}',(sign*(HALF_LENGTH-.025),yy,1.07),(.06,.055,2.14),walnut,radius=.01))
    handle=tube(f'Door_{label}_Handle',[(sign*(HALF_LENGTH-.045),.36,.90),(sign*(HALF_LENGTH-.10),.36,.90),(sign*(HALF_LENGTH-.10),.20,.90)],.014,brass,parent=door)
    for yy in (-.49,.49):
        end_parts.append(box(f'Door_{label}_Hinge_{yy}',(sign*(HALF_LENGTH-.03),yy,.55 if yy<0 else 1.60),(.04,.035,.11),brass,radius=.01,parent=door))

def light(name,loc,power,color,size=.4,kind='AREA',target=None):
    data=bpy.data.lights.new(name,kind)
    data.energy=power
    data.color=color
    if kind=='AREA':
        data.shape='DISK'
        data.size=size
    else:
        data.shadow_soft_size=size
    obj=bpy.data.objects.new(name,data)
    COL['Fixtures'].objects.link(obj)
    obj.location=loc
    if target is not None:
        obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj

ceiling_fixtures=[]
for i,x in enumerate((-4,-2.4,-.8,.8,2.4,4)):
    assembly=empty(f'Ceiling_Light_{i+1:02}','Fixtures')
    ceiling_fixtures.append(assembly)
    cylinder(f'Ceiling_Light_{i+1:02}_Canopy',(x,0,2.62),.145,.055,brass,parent=assembly)
    uv_sphere(f'Ceiling_Light_{i+1:02}_Globe',(x,0,2.535),(.13,.13,.09),ivory,parent=assembly)
    cylinder(f'Ceiling_Light_{i+1:02}_Rim',(x,0,2.555),.145,.025,brass,parent=assembly)
    lamp=light(f'Ceiling_Light_{i+1:02}_Source',(x,0,2.43),95,(1,.69,.39),.28,'POINT')
    lamp.parent=assembly
for side,sign in (('Left',1),('Right',-1)):
    for end,x in (('Front',5.15),('Rear',-5.15)):
        tag=f'{side}_{end}'
        tube(f'Wall_Lamp_{tag}_Arm',[(x,sign*1.38,1.61),(x,sign*1.20,1.61),(x,sign*1.18,1.78)],.014)
        box(f'Wall_Lamp_{tag}_Backplate',(x,sign*1.386,1.65),(.10,.028,.21),brass,'Fixtures',.04)
        bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=.10,radius2=.055,depth=.17,location=(x,sign*1.18,1.89))
        finish(bpy.context.object,f'Wall_Lamp_{tag}_Shade',ivory,'Fixtures')
        cylinder(f'Wall_Lamp_{tag}_Shade_Rim',(x,sign*1.18,1.805),.103,.014)
        light(f'Wall_Lamp_{tag}_Source',(x,sign*1.16,1.78),22,(1,.61,.27),.10,'POINT')

# Neutral environmental fill illuminates real openings without adding scenery or planes.
world=bpy.data.worlds.new('World_Neutral_Studio')
world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.32,.37,.43,1)
world.node_tree.nodes['Background'].inputs[1].default_value=.35
scene.world=world
presentation_lights=[]
for sign in (-1,1):
    for i,x in enumerate((-3.2,0,3.2)):
        obj=light(f'Preview_Window_Fill_{sign}_{i}',(x,sign*2.8,1.8),110,(.82,.88,1),2.0,target=(x,0,1.0))
        move(obj,'Presentation')
        presentation_lights.append(obj)

def camera(name,loc,target,lens=24,ortho=None):
    data=bpy.data.cameras.new(name)
    obj=bpy.data.objects.new(name,data)
    COL['Presentation'].objects.link(obj)
    obj.location=loc
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    data.lens=lens
    data.clip_start=.03
    data.clip_end=100
    if ortho:
        data.type='ORTHO'
        data.ortho_scale=ortho
    return obj

cam_p=camera('Camera_Perspective',(-5.18,0,1.57),(4.9,0,1.47),22)
cam_s=camera('Camera_Side',(0,-10,1.4),(0,0,1.4),ortho=12.2)
cam_t=camera('Camera_Top',(0,0,12),(0,0,0),ortho=12.2)
cam_t.rotation_euler=(0,0,0)
scene.camera=cam_p
scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
scene.render.resolution_x=1440
scene.render.resolution_y=960
scene.render.filepath=str(ROOT/'renders'/'carriage_perspective_preview.png')
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.render.film_transparent=False

def relocate_origin(obj, point):
    """Change editing pivot while preserving object geometry and child world poses."""
    bpy.context.view_layer.update()
    children={child:child.matrix_world.copy() for child in obj.children}
    world=obj.matrix_world.copy()
    point=Vector(point)
    if obj.type=='MESH':
        offset=world.inverted()@point
        obj.data.transform(Matrix.Translation(-offset))
    world.translation=point
    obj.matrix_world=world
    bpy.context.view_layer.update()
    for child,pose in children.items():
        child.matrix_world=pose
    bpy.context.view_layer.update()

for window in windows:
    relocate_origin(window,window['opening_center'])
for booth in booths:
    x=-ZONE_HALF+(booth['module_index']-.5)*P['module']
    sign=1 if booth['side']=='Left' else -1
    relocate_origin(booth,(x,sign*(P['aisle']/2+P['furniture_depth']/2),0))
for seat in seats:
    cushion=bpy.data.objects[seat.name+'_Cushion']
    pos=cushion.matrix_world.translation
    relocate_origin(seat,(pos.x,pos.y,0))

# Validation measures evaluated mesh bounds, not just the declared parameter values.
bpy.context.view_layer.update()
depsgraph=bpy.context.evaluated_depsgraph_get()
def bounds(obj):
    evaluated=obj.evaluated_get(depsgraph)
    # Curve bound_box may be stale/unavailable in background evaluation. Measure
    # the evaluated tessellation, including tube thickness and bevel modifiers.
    data=evaluated.to_mesh()
    pts=[evaluated.matrix_world@v.co for v in data.vertices]
    evaluated.to_mesh_clear()
    return pts
furniture_bounds=[(obj,bounds(obj)) for obj in COL['Furniture'].objects if obj.type in ('MESH','CURVE')]
violations=[]
for obj,pts in furniture_bounds:
    ymin,ymax=min(p.y for p in pts),max(p.y for p in pts)
    if ymin<P['aisle']/2-1e-5 and ymax>-P['aisle']/2+1e-5:
        violations.append(obj.name)
assert not violations, f'Aisle obstructions: {violations}'
all_aisle_violations=[]
for colname in ('Architecture','Windows','Furniture','Fixtures'):
    for obj in COL[colname].objects:
        if obj.type not in ('MESH','CURVE'):
            continue
        pts=bounds(obj)
        lo=[min(p[i] for p in pts) for i in range(3)]
        hi=[max(p[i] for p in pts) for i in range(3)]
        if (lo[0]<HALF_LENGTH-.2 and hi[0]>-HALF_LENGTH+.2 and
            lo[1]<P['aisle']/2-1e-5 and hi[1]>-P['aisle']/2+1e-5 and
            lo[2]<2.0 and hi[2]>.02):
            all_aisle_violations.append(obj.name)
assert not all_aisle_violations, f'Navigation volume obstructions: {all_aisle_violations}'
assert len(windows)==2*P['modules'] and len(booths)==2*P['modules']
assert len(seats)==4*P['modules'] and len(tables)==2*P['modules']
assert all(len([s for s in seats if s.parent==booth])==2 for booth in booths)
assert all(len([t for t in tables if t.parent==booth])==1 for booth in booths)
floor_pts=bounds(floor)
measured_length=max(p.x for p in floor_pts)-min(p.x for p in floor_pts)
measured_width=max(p.y for p in floor_pts)-min(p.y for p in floor_pts)
assert abs(measured_length-P['length'])<1e-4 and abs(measured_width-P['width'])<1e-4
inner_ceiling_vertices=list(ceiling.data.vertices)[:len(ceiling.data.vertices)//2]
measured_apex=max(v.co.z for v in inner_ceiling_vertices)
assert abs(measured_apex-P['height'])<1e-4
for side,sign in (('Left',1),('Right',-1)):
    for idx in range(P['modules']):
        obj=bpy.data.objects[f'Wall_{side}_{idx+1:02}_Opening']
        x=-ZONE_HALF+(idx+.5)*P['module']
        hit,*_=obj.ray_cast(Vector((x,0,P['window_center_z'])),Vector((0,sign,0)))
        assert not hit, f'Window opening blocked: {obj.name}'
scene['phase']='Phase 1 architectural review'
scene['parameters_json']=json.dumps(P)
scene['coordinate_system']='X length / Y width / Z up; floor Z=0; center X=Y=0'
scene['clear_interior_dimensions_m']=[P['length'],P['width'],P['height']]
scene['notes']='Rounded openings have no glazing/backdrops. Side/top previews are cutaways. Procedural bump is Blender-only; GLB uses base PBR factors.'

# Make the initial Blender viewport useful on reopening.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
bpy.ops.object.select_all(action='DESELECT')
windows[0].select_set(True)
bpy.context.view_layer.objects.active=windows[0]
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))

# Export only the actual asset; exclude cameras and preview fill rigs.
bpy.ops.object.select_all(action='DESELECT')
for colname in ('Architecture','Windows','Furniture','Fixtures'):
    for obj in COL[colname].objects:
        obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(GLB),export_format='GLB',use_selection=True,
    export_apply=True,export_extras=True,export_lights=True,export_cameras=False,
    export_yup=True,export_materials='EXPORT')

report=dict(parameters=P,measured_clear_length_m=measured_length,measured_clear_width_m=measured_width,
    inner_ceiling_apex_m=measured_apex,window_count=len(windows),booth_count=len(booths),seat_count=len(seats),table_count=len(tables),
    aisle_obstructions=violations,navigation_volume_obstructions=all_aisle_violations,
    navigation_checked_height_m=[.02,2.0],window_opening_ray_checks_ok=True,
    window_names=[w.name for w in windows],
    source_object_count=sum(len(COL[n].objects) for n in ('Architecture','Windows','Furniture','Fixtures')),
    source_mesh_count=sum(o.type=='MESH' for n in ('Architecture','Windows','Furniture','Fixtures') for o in COL[n].objects),
    compromises=['Compact booth pitch; 0.70m table dimension runs across Y, 0.50m along X.',
                 'No glass or opaque portal fills. Raycast window frames or use opening_center metadata for future portal planes.',
                 'Procedural bump is not baked; GLB retains constant PBR base colors, roughness and metallic.',
                 'Ceiling ribs project 0.045m below nominal shell; overhead lamps are above 2.43m.',
                 'Side and top preview use temporary visibility cutaways only.'],
    files=dict(blend=str(BLEND),glb=str(GLB),script=str(Path(__file__).resolve())))

def hierarchy(obj):
    return [obj]+list(obj.children_recursive)
def render(cam,filename,width,height,hidden):
    old={obj:obj.hide_render for obj in hidden}
    for obj in hidden:
        obj.hide_render=True
    scene.camera=cam
    scene.render.resolution_x=width
    scene.render.resolution_y=height
    scene.render.filepath=str(ROOT/'renders'/filename)
    bpy.ops.render.render(write_still=True)
    for obj,value in old.items():
        obj.hide_render=value

render(cam_p,'carriage_perspective_preview.png',1440,960,[])
# Side elevation: remove near-side architecture, windows, furniture and racks.
side_hidden=list(side_parts['Right'])+roof_parts
for obj in list(COL['Windows'].objects):
    if '_Right_' in obj.name:
        side_hidden.append(obj)
for obj in booths:
    if '_Right_' in obj.name:
        side_hidden.extend(hierarchy(obj))
for obj in COL['Fixtures'].objects:
    if ('_Right_' in obj.name and ('Rack' in obj.name or 'Lamp' in obj.name)) or obj.name.startswith('Ceiling_Light'):
        side_hidden.append(obj)
render(cam_s,'carriage_side_preview.png',1800,600,set(side_hidden))
top_hidden=list(roof_parts)
for obj in COL['Fixtures'].objects:
    if obj.name.startswith('Ceiling_Light') or 'Rack' in obj.name:
        top_hidden.append(obj)
render(cam_t,'carriage_top_preview.png',1800,650,set(top_hidden))

# Independent round-trip checks. The saved source remains the complete original scene.
bpy.ops.wm.open_mainfile(filepath=str(BLEND))
assert all(bpy.data.objects.get(name) is not None for name in report['window_names'])
report['blend_reopen_ok']=True
with GLB.open('rb') as stream:
    magic,version,total=struct.unpack('<4sII',stream.read(12))
    size,kind=struct.unpack('<II',stream.read(8))
    document=json.loads(stream.read(size).decode('utf-8'))
assert magic==b'glTF' and version==2 and total==GLB.stat().st_size
node_names=[node.get('name') for node in document['nodes']]
assert all(name in node_names for name in report['window_names'])
report['glb_named_window_nodes_ok']=True
report['glb_node_count']=len(document['nodes'])
report['glb_mesh_count']=len(document.get('meshes',[]))
report['glb_triangle_count']=sum(document['accessors'][prim['indices']]['count']//3
    for mesh_ in document.get('meshes',[]) for prim in mesh_['primitives'] if prim.get('mode',4)==4)
report['glb_bytes']=GLB.stat().st_size
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(GLB))
assert all(bpy.data.objects.get(name) is not None for name in report['window_names'])
report['glb_import_ok']=True
report['imported_object_count']=len(bpy.context.scene.objects)
REPORT.write_text(json.dumps(report,indent=2),encoding='utf-8')
print('PHASE1_VALIDATION_OK '+str(REPORT),flush=True)
bpy.ops.wm.open_mainfile(filepath=str(BLEND))
