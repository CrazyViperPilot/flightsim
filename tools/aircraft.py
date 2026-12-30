"""Generate the VIPER F-16C Block 50, CCIP-style single-seat jet. Blender axes are intentionally glTF axes.
All distances in metres from the aircraft datum. +X right, +Y up, -Z forward.
The pilot eye is (0, 0.94, -3.65). Texture coordinates match livery.mjs.
"""
import bpy
import math
import os
from math import sin, cos, pi, tau
from mathutils import Vector

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
collection = bpy.context.collection


def material(name, color, metallic=0.1, roughness=0.47):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = roughness
    return m


skin = material('Airframe', (1, 1, 1), .19, .49)
tex = skin.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = bpy.data.images.load(os.path.abspath('.cache/livery.png'))
skin.node_tree.links.new(tex.outputs['Color'], skin.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
# Blender's glTF exporter recognises separate RGB and normal nodes, and uses
# the glTF Material Output group for occlusion. Pack both maps in the master.
tree=skin.node_tree
bsdf=tree.nodes.get('Principled BSDF')
def data_image(file, y):
    img=tree.nodes.new('ShaderNodeTexImage')
    img.image=bpy.data.images.load(os.path.abspath('.cache/'+file+'.png'))
    img.image.colorspace_settings.name='Non-Color'
    img.image.pack()
    img.location=(-945,y)
    return img
tex.location=(-945,620)
normals=data_image('panels-normal',-140)
orm=data_image('panels-orm',245)
mapping=tree.nodes.new('ShaderNodeNormalMap')
mapping.inputs['Strength'].default_value=.49
mapping.location=(-455,-230)
tree.links.new(normals.outputs['Color'],mapping.inputs['Color'])
tree.links.new(mapping.outputs['Normal'],bsdf.inputs['Normal'])
split=tree.nodes.new('ShaderNodeSeparateColor')
split.location=(-604,245)
tree.links.new(orm.outputs['Color'],split.inputs['Color'])
tree.links.new(split.outputs[1],bsdf.inputs['Roughness'])
tree.links.new(split.outputs[2],bsdf.inputs['Metallic'])
ao=bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
ao.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
group=tree.nodes.new('ShaderNodeGroup')
group.location=(-386,457)
group.node_tree=ao
tree.links.new(split.outputs[0],group.inputs['Occlusion'])

light = material('Air superiority grey', (.335, .395, .435))
nose = material('Radome', (.155, .183, .203), .12, .57)
trim = material('Dark trim', (.044, .058, .073), .32, .42)
seal = material('Gaskets', (.011, .017, .024), 0, .74)
shadow = material('Cavity', (.002, .003, .005), 0, 1)
glass = material('Canopy glass', (.128, .18, .19), .36, .12)
glass.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = .54
glass.surface_render_method = 'BLENDED'
steel = material('Actuators', (.57, .61, .65), .58, .24)
titanium = material('Hot titanium', (.24, .219, .2), .64, .37)
petal = material('Petal edges', (.097, .099, .111), .52, .33)
white = material('Pale ceramic', (.66, .7, .69), .12, .48)
amber = material('Orange trim', (.86, .136, .02))
green = material('Starboard beacon', (.01, .86, .23))
red = material('Port beacon', (.98, .02, .014))
rubber = material('Tyres', (.012, .015, .018), 0, .86)


def uv(point, mapping):
    x, y, z = point
    if mapping == 'fin':
        a = (z - 2) * 145
        u, v = (890 + a if x < 0 else 2026 - a), 506 - y * 145
    elif mapping == 'body':
        u = 956 + abs(math.atan2(x, y)) * 300
        v = 540 + (z + 9.1) * 97.5
    else:
        u, v = 12 + abs(x) * 160, 680 + z * 160
    return u / 2048, 1 - max(1, v) / 2048


def mesh(name, verts, faces, mat, smooth=False, mapping='wing'):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    if mat == skin:
        layer = data.uv_layers.new(name='Atlas')
        for loop in data.loops:
            layer.data[loop.index].uv = uv(verts[loop.vertex_index], mapping)
        if mapping=='fin':
            for face in list(data.polygons)[2:]:
                for i in face.loop_indices:
                    layer.data[i].uv = (1215/2048,1-109/2048)
    for p in data.polygons:
        p.use_smooth = smooth and len(p.vertices) <= 4
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    return obj


def node(name, pivot):
    obj = bpy.data.objects.new(name, None)
    collection.objects.link(obj)
    obj.location = pivot
    return obj


def attach(parent, child):
    # All parts are authored in datum coordinates before moving to a hinge.
    child.parent = parent
    child.location -= parent.location
    return child


def rings(name, rows, mat, caps=True, inward=False, mapping='body'):
    n = len(rows[0])
    faces = []
    for j in range(len(rows)-1):
        for i in range(n):
            a, b = j*n+i, j*n+(i+1)%n
            faces.append((a, b, b+n, a+n))
    if caps:
        faces.extend([tuple(reversed(range(n))), tuple(range((len(rows)-1)*n, len(rows)*n))])
    if inward:
        faces = [f[::-1] for f in faces]
    return mesh(name, sum(rows, []), faces, mat, True, mapping)


def loft(name, sections, mat, n=32, offset=0, caps=True, inward=False, mapping='body'):
    rows = []
    for z, rx, ry, cy in sections:
        rows.append([(offset+rx*cos(i*tau/n), cy+ry*sin(i*tau/n), z) for i in range(n)])
    return rings(name, rows, mat, caps, inward, mapping)


def rod(name, a, b, r, mat, count=10, r2=None):
    v, w = Vector(a), Vector(b)
    d = (w-v).normalized()
    u = d.orthogonal().normalized()
    q = d.cross(u)
    rows = [[tuple(c + radius*(cos(i*tau/count)*u + sin(i*tau/count)*q)) for i in range(count)]
            for c, radius in [(v, r), (w, r if r2 is None else r2)]]
    return rings(name, rows, mat)


def egg(name, loc, scale, mat, n=24):
    x, y, z = loc
    a, b, c = scale
    return loft(name, [(z+c*sin(t*pi/16), a*cos(t*pi/16), b*cos(t*pi/16), y)
                        for t in [-7.98, *range(-7, 8), 7.98]], mat, n, x)


def slab(name, pts, delta, mat=skin, mapping='wing'):
    # pts define an outside polygon. Build the rear and the connecting edges.
    d = Vector(delta)
    n = len(pts)
    if (Vector(pts[1])-Vector(pts[0])).cross(Vector(pts[2])-Vector(pts[0])).dot(d) > 0:
        pts = pts[::-1]
    verts = pts + [tuple(Vector(p)+d) for p in pts]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
    for i in range(n):
        j = (i+1)%n
        faces.append((i, i+n, j+n, j))
    return mesh(name, verts, faces, mat, False, mapping)


def block(name, x, y, z, w, h, depth, mat):
    return slab(name, [(x+i*w/2, y+h/2, z+j*depth/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]], (0,-h,0), mat)


# Continuous main pressure shell with a drooped nose cone, faired upper spine
# and a circular aft engine bay. The intake duct and wing gloves overlap below.
loft('Fuselage', [
    (-6.22,.479,.457,-.086),(-5.86,.519,.487,-.062),(-5.41,.577,.517,-.022),
    (-4.65,.636,.568,.018),(-3.9,.68,.576,.043),(-3.22,.735,.598,.045),
    (-2.5,.776,.632,.058),(-1.85,.814,.71,.043),(-1.1,.867,.778,.014),
    (-.15,.881,.798,0),(.72,.862,.796,0),(1.6,.824,.793,0),
    (2.34,.788,.746,0),(3.36,.706,.694,-.012),(3.99,.659,.653,-.018),
    (4.72,.617,.619,-.028),(4.92,.596,.597,-.032)],skin,48)
loft('Radome',[(-8.58,.039,.037,-.226),(-8.33,.115,.112,-.21),(-7.91,.222,.218,-.19),
               (-7.27,.351,.344,-.152),(-6.75,.428,.415,-.12),(-6.21,.48,.458,-.086)],nose)
loft('Radome gasket',[(-6.246,.48,.46,-.086),(-6.2,.485,.463,-.084)],trim)
rod('Radome probe',(0,-.226,-9.04),(0,-.226,-8.535),.009,steel,10,.037)
for s in [-1,1]:
    rod('Fuselage pitot',(s*.525,-.09,-5.80),(s*.602,-.07,-6.14),.033,steel,8,.01)
    rod('Fuselage strip',(s*.568,.13,-5.16),(s*.676,.163,-3.66),.016,light)
loft('Fuselage spine',[(-2.78,.41,.26,.56),(-2.12,.496,.248,.592),(-1.31,.418,.189,.662),
                       (-.2,.357,.14,.705),(1.02,.29,.118,.709),(2.65,.235,.09,.665)],skin,24,mapping='wing')
# CCIP identification antenna array on the sloping deck just forward
# of the windshield. Each blade has a tapered leading edge and its own foot.
iff=node('Fuselage IFF array',(0,0,0))
for i in [-3,-1,1,3]:
    x=.071*i
    y=.425-.95*x*x
    z=-5.784+.02*abs(i)
    attach(iff,slab('IFF foot',[(x+dx,y+dy,z+dz) for dx,dy,dz in [
        (-.027,-.03,-.20),(.027,-.03,-.20),(.027,.051,.23),(-.027,.051,.23)]],
        (0,-.045,0),light))
    attach(iff,slab('IFF blade',[(x-.009,y+dy,z+dz) for dy,dz in [
        (-.024,-.168),(.134,-.036),(.154,.122),(.033,.162)]],(.018,0,0),nose))
# The low GPS dome sits on the dorsal spine behind the canopy.
egg('Fuselage GPS gasket',(0,.854,-.77),(.136,.028,.156),trim,16)
egg('Fuselage GPS antenna',(0,.867,-.77),(.121,.042,.14),light,16)
for s in [-1,1]:
    loft('Fuselage eyebrow',[(-5.84,.016,.018,-.012),(-5.76,.073,.068,-.014),
         (-5.61,.062,.054,-.02),(-5.42,.022,.02,-.025)],nose,12,s*.539)
# Single bubble with a cut lower rim, recessed tub, a seat, helmet and visor.
canopy_sections = [(-5.31,.06,.03,.478),(-5.07,.277,.167,.49),(-4.65,.425,.443,.51),
                   (-4.19,.505,.654,.51),(-3.74,.531,.768,.504),(-3.28,.523,.79,.505),
                   (-2.9,.499,.754,.525),(-2.46,.47,.647,.551),(-2.08,.424,.477,.591),
                   (-1.71,.346,.30,.638),(-1.4,.225,.124,.691),(-1.19,.062,.025,.75)]
rows=[]
for z,rx,h,y in canopy_sections:
    rows.append([(rx*cos(i*pi/24),y+h*sin(i*pi/24),z) for i in range(25)])
bubble=mesh('Canopy',sum(rows,[]),[(25*j+i,25*j+i+1,25*(j+1)+i+1,25*(j+1)+i)
              for j in range(len(rows)-1) for i in range(24)],glass,True)
for j in range(len(rows)-1):
    for i in [0,-1]:
        rod('Canopy sill',rows[j][i],rows[j+1][i],.048,trim)
for j in [7,10]:
    for i in range(24):
        rod('Canopy frame',rows[j][i],rows[j][i+1],.031 if j==7 else .015,trim,6)
# The exterior pilot, restraint and cowl live in the fuselage visibility group.
# Vertical profiles are (height, half width, half depth, longitudinal centre).
def upright(name, profile, mat, sides=18):
    return rings('Canopy '+name,
                 [[(rx*cos(i*tau/sides),y,z-rz*sin(i*tau/sides)) for i in range(sides)]
                  for y,rx,rz,z in profile],mat)

olive=material('Flight suit',(.079,.103,.057),0,.87)
web=material('Harness',(.205,.194,.126),.13,.77)
visor=material('Visor',(.008,.025,.038),.47,.15)
egg('Canopy tub',(0,.571,-3.39),(.49,.12,1.65),seal)
# Inclined shell, headbox, and guide rails, with clearance to the bubble.
slab('Canopy seat', [(-.22,.62,-3.57),(.22,.62,-3.57),(.22,1.096,-3.297),(-.22,1.096,-3.297)],
     (0,-.038,.115),trim)
upright('headrest',[(.844,.195,.112,-3.434),(.958,.206,.113,-3.387),
        (1.13,.201,.102,-3.311),(1.166,.164,.087,-3.288)],seal,12)
block('Canopy parachute pack',0,.812,-3.15,.348,.245,.35,seal)
for s in [-1,1]:
    rod('Canopy rail',(s*.223,.631,-3.53),(s*.223,1.073,-3.275),.025,nose,8)
    block('Canopy guide',s*.204,1.012,-3.353,.046,.128,.121,trim)
    rod('Canopy probe',(s*.182,1.07,-3.306),(s*.182,1.16,-3.333),.012,light,8)
    rod('Canopy port',(s*.182,1.16,-3.33),(s*.182,1.16,-3.381),.013,steel,8)
    for y in [.98,1.047]:
        rod('Canopy pin',(s*.218,y,-3.35),(s*.231,y,-3.35),.009,steel,8)
# Upper torso and collar emerging from the rim. Webbing follows the shoulders.
upright('suit',[(.575,.21,.17,-3.72),(.731,.235,.166,-3.667),
        (.799,.214,.124,-3.643),(.846,.159,.107,-3.625)],olive)
upright('collar',[(.798,.159,.122,-3.642),(.847,.131,.119,-3.627),
        (.871,.108,.103,-3.631)],seal)
for s in [-1,1]:
    rod('Canopy sleeve',(s*.196,.757,-3.636),(s*.278,.589,-3.753),.085,olive,14,.067)
    egg('Canopy shoulder',(s*.191,.76,-3.639),(.087,.073,.085),olive,12)
    rod('Canopy vest',(s*.114,.807,-3.688),(s*.075,.621,-3.842),.063,olive,12)
    strap=[(.134,.821,-3.469),(.158,.847,-3.644),(.144,.799,-3.766),(.085,.634,-3.867)]
    for a,b in zip(strap,strap[1:]):
        slab('Canopy webbing',[(s*x+side*.029,y,z) for (x,y,z),side in [(a,-1),(a,1),(b,1),(b,-1)]],
             (0,.007,-.005),web)
    block('Canopy buckle',s*.123,.752,-3.805,.071,.047,.021,titanium)
    block('Canopy buckle slot',s*.123,.752,-3.819,.047,.022,.008,seal)
    block('Canopy shoulder insignia',s*.273,.746,-3.647,.008,.032,.048,light)
    block('Canopy insignia bar',s*.278,.744,-3.647,.004,.009,.048,amber)
# Helmet shell wraps over the ear cups. Visor is a convex, tapered shield
# rather than a second full sphere. Eye height is close to the camera datum.
upright('helmet',[(.858,.105,.094,-3.623),(.886,.129,.125,-3.627),
        (.978,.142,.159,-3.646),(1.037,.134,.15,-3.642),(1.091,.108,.129,-3.63),
        (1.124,.068,.084,-3.621),(1.137,.025,.042,-3.617)],light,24)
upright('visor rim',[(.907,.082,.043,-3.741),(.93,.126,.071,-3.74),
        (.989,.146,.094,-3.707),(1.032,.137,.074,-3.722),(1.057,.112,.065,-3.72)],seal,20)
upright('visor',[(.909,.075,.045,-3.748),(.937,.123,.068,-3.748),
        (.986,.142,.099,-3.722),(1.026,.129,.08,-3.733),
        (1.044,.106,.056,-3.741)],visor,24)
upright('respirator',[(.836,.046,.044,-3.749),(.856,.076,.064,-3.753),
        (.907,.083,.061,-3.776),(.943,.047,.048,-3.768),
        (.958,.021,.025,-3.769)],trim,14)
for s in [-1,1]:
    rod('Canopy headset',(s*.103,.934,-3.618),(s*.143,.934,-3.618),.063,seal,16,.059)
    rod('Canopy ear cup',(s*.139,.939,-3.621),(s*.15,.939,-3.621),.052,nose,16,.04)
    rod('Canopy pivot',(s*.133,.993,-3.676),(s*.15,.993,-3.676),.021,titanium,10)
    rod('Canopy strap',(s*.071,.892,-3.787),(s*.139,.949,-3.652),.011,web,8)
    rod('Canopy clasp',(s*.063,.901,-3.791),(s*.085,.901,-3.791),.019,seal,10)
    rod('Canopy filter',(s*.083,.901,-3.791),(s*.09,.901,-3.791),.013,steel,10)
rod('Canopy bayonet',(0,.876,-3.802),(0,.852,-3.856),.034,seal,14,.026)
# Corrugated oxygen line curves across the vest.
def hose(t):
    return (.219*t*t,.855-.224*t,-3.846-.071*sin(t*pi)+.027*t)
for i in range(24):
    rod('Canopy hose',hose(i/24),hose((i+1)/24),.023 if i%2 else .025,seal if i%2 else trim,8)
# Low instrument shroud with an inset projector and the HUD supports.
loft('Canopy glare shield',[(-4.922,.212,.064,.638),(-4.565,.38,.131,.654),
     (-4.362,.416,.125,.655),(-4.298,.403,.083,.653)],seal,16)
rod('Canopy projector',(0,.764,-4.454),(0,.797,-4.454),.086,trim,16)
rod('Canopy lens',(0,.796,-4.454),(0,.801,-4.454),.071,visor,16)
combiner=material('Combiner',(.067,.37,.31),.31,.17)
combiner.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.28
combiner.surface_render_method='BLENDED'
corners=[(-.138,.781),(.138,.781),(.137,.99),(.112,1.013),(-.112,1.013),(-.137,.99)]
slab('Canopy combiner',[(x,y,-4.506+(y-.73)*.23) for x,y in corners],(0,0,.005),combiner)
rod('Canopy glass edge',(-.112,1.013,-4.441),(.112,1.013,-4.441),.0025,nose,6)
for s in [-1,1]:
    rod('Canopy HUD arm',(s*.142,.73,-4.506),(s*.137,.99,-4.447),.014,trim,8)
    rod('Canopy combiner rim',(s*.137,.99,-4.447),(s*.112,1.013,-4.441),.01,nose,8)
    block('Canopy status housing',s*.236,.766,-4.439,.146,.075,.119,trim)
    block('Canopy annunciator',s*.236,.77,-4.378,.12,.048,.009,seal)
for j in range(6):
    block('Canopy avionics rack',0,.745,-2.962+j*.11,.436,.136,.076,trim if j%2 else seal)

# Wide MCID intake. The forward lip sits below the fuselage with a
# narrow boundary layer gap, then blends into the nose wheel well.
def mouth(z,w,h,y):
    return [(w*cos(i*tau/40), y + h*sin(i*tau/40)*(1 if i>=20 else .41),z) for i in range(40)]
rings('Intake body',[mouth(*dims) for dims in [
    (-3.27,.735,.458,-.679),(-3.20,.758,.479,-.67),(-2.92,.767,.556,-.58),
    (-2.16,.762,.634,-.439),(-1.24,.76,.586,-.405),(.1,.781,.532,-.36),
    (1.13,.711,.458,-.323),(2.0,.62,.361,-.287)]],light,True)
intake=node('Fuselage MCID inlet',(0,0,0))
attach(intake,rings('Intake lip',[mouth(*dims) for dims in [(-3.27,.735,.458,-.679),
    (-3.304,.722,.448,-.679),(-3.32,.703,.422,-.679),(-3.296,.687,.406,-.679),
    (-3.18,.679,.397,-.679)]],nose,False))
attach(intake,rings('Intake tunnel',[mouth(*dims) for dims in [(-3.18,.679,.397,-.679),
    (-2.95,.661,.37,-.66),(-2.81,.632,.355,-.648)]],trim,False,True))
attach(intake,rings('Intake darkness',[mouth(-2.823,.642,.363,-.648),mouth(-2.816,.642,.363,-.648)],shadow))
rod('Intake splitter',(0,-.50,-3.231),(0,-1.082,-3.217),.015,light,8)
for side in [-1,1]:
    rod('Intake vane',(side*.423,-.367,-3.05),(side*.471,-.59,-3.074),.022,trim,8)
    block('Intake navigation fairing',side*.757,-.638,-2.945,.042,.071,.32,nose)
    rod('Intake lens',(side*.78,-.639,-3.096),(side*.78,-.639,-2.856),.017,green if side>0 else red)
    for i in range(8):
        rod('Intake bleed slot',(side*(.756-i*.003),-.49,-2.49+.046*i),
            (side*(.752-i*.003),-.415,-2.456+.046*i),.007,trim,5)

# Airfoil strips run chordwise through each span station. The rounded leading
# edge, camber and taper are geometric, so they also read at low viewing angles.
def foil(name, stations, side, mat=skin):
    profile=[(0,0),(.018,.28),(.075,.43),(.235,.52),(.47,.44),(.78,.28),(1,.12),
             (1,-.12),(.78,-.20),(.47,-.35),(.235,-.48),(.075,-.415),(.018,-.255)]
    rows = [[(side*x,cy+y*t,a+u*(b-a)) for u,y in profile] for x,a,b,cy,t in stations]
    return rings(name, rows, mat, True, side<0, 'wing')


for side,tag in [(-1,'L'),(1,'R')]:
    s=side
    # Long chines under the canopy blend into the wing root and aft shoulders.
    foil('Extension',[(.47,-4.62,3.54,.128,.44),(.76,-3.47,3.95,.144,.33),
        (1.016,-2.45,4.27,.122,.27),(1.24,-1.80,4.18,.093,.214),
        (1.48,-1.345,2.52,.083,.162),(1.96,-.836,2.5,.075,.119)],s)
    loft('Fairing',[(-2.51,.03,.021,.081),(-1.28,.302,.328,.017),(.79,.354,.416,-.056),
        (2.43,.322,.357,-.064),(3.43,.267,.265,-.023),(4.42,.209,.179,.01),
        (4.72,.197,.128,.021)],skin,20,s*.916,mapping='wing')
    foil('Wing',[(.742,-1.948,2.519,.088,.297),(1.33,-1.511,2.519,.073,.214),
        (2.55,-.481,2.519,.033,.146),(3.75,.532,2.519,.008,.102),
        (4.922,1.52,2.519,-.012,.067)],s)
    # A thin, separate leading edge and the wingtip guide rails.
    rod('Slat lip',(s*1.35,.072,-1.494),(s*4.92,-.012,1.52),.029,light,8,.014)
    rod('Rail',(s*4.943,-.013,1.05),(s*4.943,-.013,3.073),.047,trim,10,.038)
    block('Rail pad',s*4.929,-.014,2.09,.102,.104,1.56,light)
    rod('Lamp',(s*4.981,.008,1.29),(s*4.981,.008,1.57),.037,green if s>0 else red)
    rod('Rail nose',(s*4.943,-.013,.928),(s*4.943,-.013,1.051),.015,nose,8,.047)
    flap=foil('Flaperon blade',[(1.266,2.53,3.302,.069,.112),(3.7,2.53,2.977,.008,.085),
                                (4.91,2.53,2.814,-.013,.052)],s)
    attach(node('Flaperon_'+tag,(s*1.266,.069,2.53)),flap)
    for x in [1.73,3.16,4.35]:
        rod('Actuator',(s*x,.013-.021*x,2.285),(s*x,.013-.021*x,2.77),.041,trim,10,.012)
    tail=foil('Stabilizer blade',[(1.117,3.123,5.448,.014,.158),(1.469,3.42,5.589,-.028,.137),
        (2.784,4.491,5.998,-.21,.074),(2.912,4.601,5.121,-.226,.054)],s)
    attach(node('Stabilizer_'+tag,(s*1.138,0,4.349)),tail)
    # Split speed brakes open like clamshells on each side of the nozzle.
    for sign,part in [(1,'Speedbrake_'),(-1,'LowerBrake_')]:
        hinge=node(part+tag,(s*.903,.018,4.683))
        attach(hinge,slab('Brake leaf',[(s*.69,.019+.113*sign,4.665),(s*1.12,.019+.107*sign,4.665),
            (s*1.049,.019+.042*sign,5.731),(s*.738,.019+.055*sign,5.634)],(0,-sign*.04,0)))
    # Ventrals outboard of the engine and small static discharge wicks.
    slab('Ventral',[(s*.741,-.284,2.305),(s*.87,-.261,3.385),(s*1.096,-1.061,4.062),
                     (s*1.021,-1.094,3.68)],(s*.044,0,0),nose)
    for x in [3.74,4.31,4.69]:
        z=3.302-(x-1.266)*.134
        rod('Static wick',(s*x,0,z-.023),(s*x,0,z+.171),.007,seal,5,.004)

# Dorsal fairing, single swept fin and inset rudder.
# Broad C-model fin root with a squared aft equipment housing.
loft('Fin fillet',[(.88,.038,.03,.795),(1.36,.174,.138,.814),(2.2,.301,.252,.829),
                   (3.15,.297,.274,.809),(4.59,.252,.291,.673),(5.27,.206,.224,.613)],
                   skin,24,mapping='wing')
housing=node('Block 50 tail base',(0,0,0))
attach(housing,loft('Tail fairing',[(4.72,.218,.204,.65),(5.26,.205,.211,.615),
    (5.53,.174,.163,.591),(5.57,.156,.148,.591)],light,12))
attach(housing,loft('Tail receiver',[(5.566,.151,.142,.591),(5.61,.137,.129,.591)],nose,12))
for side in [-1,1]:
    attach(housing,rod('Tail light strip',(side*.286,.91,2.411),(side*.284,.894,3.396),.022,white))
    for j in range(7):
        attach(housing,rod('Tail vent',(side*.291,.768,3.21+.047*j),
            (side*.288,.868,3.17+.047*j),.009,trim,6))
def upright(name, half):
    # One closed tapered solid. Each side samples its own readable tail code.
    vertices=[(s*x,y,z) for s in (-1,1) for x,y,z in half]
    faces=[(0,1,2,3),(7,6,5,4)] + [(i,i+4,(i+1)%4+4,(i+1)%4) for i in range(4)]
    return mesh(name,vertices,[f[::-1] for f in faces],skin,False,'fin')

upright('Fin',[(.112,.69,2.073),(.042,3.15,4.033),(.042,3.15,4.981),(.112,.69,4.981)])
rudder=node('Rudder',(0,.82,4.996))
attach(rudder,upright('Rudder skin',[(.082,.752,4.998),(.036,3.09,4.998),
    (.017,3.09,5.293),(.023,.752,5.553)]))
rod('Fin cap',(0,3.15,3.957),(0,3.15,5.315),.052,trim,14,.044)
rod('Tail marker',(0,3.15,5.314),(0,3.15,5.396),.041,white)
for s in [-1,1]:
    rod('Fin sensor',(s*.115,.963,2.468),(s*.19,.963,3.523),.048,light,10,.056)
    for z in [2.67,3.38,4.08,4.82]:
        rod('Fin fastener',(s*.211,.827,z),(s*.223,.827,z),.023,trim)
# Concentric nozzle, overlapping individual petals and a recessed turbine face.
loft('Exhaust collar',[(4.80,.626,.626,-.032),(4.925,.621,.621,-.032),
    (5.127,.635,.635,-.032),(5.296,.602,.602,-.032)],titanium,48,caps=False)
for z,r in [(4.827,.628),(4.911,.63),(5.16,.644)]:
    loft('Nozzle band',[(z,r,r,-.032),(z+.047,r,r,-.032)],petal,48,caps=False)
loft('Exhaust recess',[(4.99,.53,.53,-.032),(5.46,.501,.501,-.032),(5.921,.443,.443,-.032)],
     seal,48,caps=False,inward=True)
loft('Nozzle core',[(4.98,.54,.54,-.032),(5.04,.54,.54,-.032)],shadow,40)
# GE-style exhaust with twelve broad outer flaps and darker interleaved
# seals. The inner edges and hinge straps use the same morph as each flap.
def polar(theta,r,z):
    return (r*cos(theta),r*sin(theta)-.032,z)
q=tau/12
for i in range(12):
    a=q*i
    for j in range(4):
        t=a+(j-2)*q*.195
        pts=[polar(t,.646,5.17),polar(t+.195*q,.646,5.17),
             polar(t+.195*q,.487,5.899),polar(t,.487,5.899)]
        slab('Ceramic petals',pts,(-.025*cos(t),-.025*sin(t),0),titanium)
    slab('Ceramic petals',[polar(a+f*q,r,z) for f,r,z in [
        (.365,.635,5.17),(.635,.635,5.17),(.615,.469,5.89),(.385,.469,5.89)]],
        (-.019*cos(a+.5*q),-.019*sin(a+.5*q),0),petal)
    for f in [-.322,.322]:
        t=a+q*f
        rod('Nozzle link',polar(t,.651,5.18),polar(t,.498,5.85),.009,petal,6,.006)
        rod('Nozzle link',polar(t,.656,5.19),polar(t,.591,5.476),.015,steel,6,.008)
    for f in [0,.5]:
        t=a+f*q
        rod('Burner vane',polar(t,.111,5.059),polar(t+.17,.481,5.05),.012,petal,5)
for z in [5.188,5.32,5.481,5.645,5.785]:
    r=.536-(z-5)*.117
    loft('Ceramic rib',[(z,r,r,-.032),(z+.029,r,r,-.032)],petal,40,caps=False,inward=True)

# Keep the hinge ring fixed while the exit diameter changes. A shared
# shape key preserves the seams between overlapping leaves and the liner.
nozzle=node('Nozzle',(0,0,0))
for ob in list(collection.objects):
    if not ob.name.startswith(('Ceramic petals','Ceramic rib','Nozzle link','Exhaust recess')):
        continue
    attach(nozzle,ob)
    ob.shape_key_add(name='Basis')
    key=ob.shape_key_add(name='Aperture')
    for point in key.data:
        x,y,z=point.co
        blend=max(0,min(1,(z-5.17)/.729))
        factor=1+.206*blend
        point.co=(x*factor,(y+.032)*factor-.032,z-.011*blend)

# Cut actual recesses into the duct and airframe. The temporary caps at the
# mouth keep the cutter watertight and are removed after the Boolean pass.
import bmesh
def recess(target, cutter):
    bpy.context.view_layer.objects.active=target
    mod=target.modifiers.new('Wheel well','BOOLEAN')
    mod.operation='DIFFERENCE'
    mod.object=cutter
    mod.solver='EXACT'
    bpy.ops.object.modifier_apply(modifier=mod.name)

duct=bpy.data.objects['Intake body']
for side in [-1,0,1]:
    box=block('Temporary volume',side*.586,-1.06 if side else -1.26,
              -.018 if side else -2.146, .79 if side else .423,
              1.75 if side else 1.45, 1.86 if side else 1.335,seal)
    recess(duct,box)
    if side:
        recess(bpy.data.objects['Fuselage'],box)
        for obj in list(collection.objects):
            if obj.name.startswith('Fairing'):
                recess(obj,box)
    bpy.data.objects.remove(box,do_unlink=True)
bm=bmesh.new()
bm.from_mesh(duct.data)
bmesh.ops.delete(bm,geom=[f for f in bm.faces if all(abs(v.co.z+3.27)<.0001 for v in f.verts)],context='FACES')
bm.to_mesh(duct.data)
bm.free()

# Each door has its own bearing. The panel exterior follows the local curvature
# of the belly. Hinges are stored deployed to make the static GLB inspectable.
def panel_patch(parent, name, rows, material, thickness):
    count=len(rows[0])
    faces=[]
    for j in range(len(rows)-1):
        for i in range(count-1):
            a=j*count+i
            faces.append((a,a+count,a+count+1,a+1))
    ob=mesh(name,sum(rows,[]),faces,material,True)
    bpy.context.view_layer.objects.active=ob
    mod=ob.modifiers.new('Panel gauge','SOLIDIFY')
    mod.thickness=thickness
    mod.offset=0
    bpy.ops.object.modifier_apply(modifier=mod.name)
    attach(parent,ob)

def inner(point, depth=.026):
    x,y,z=point
    return (x,y+depth,z)

def link(parent, a, b, radius, finish, count=10):
    return attach(parent,rod('Gear hardware',a,b,radius,finish,count))

for name,s,z in [('NoseGear',0,-2.61),('LeftMainGear',-1,.802),('RightMainGear',1,.802)]:
    x=s*1.219
    axle=-1.356 if s else -1.454
    pivot=(s*.629,-.315 if s else -.677,z)
    gear=node(name,pivot)
    ident='L' if s<0 else 'R' if s else 'N'
    a='_'+ident
    # Telescoping oleo, steering yoke and spinning hub are independent.
    piston=node('Piston'+a,(x,axle,z))
    wheel=node('Wheel'+a,(x,axle,z))
    r=.337 if s else .251
    width=.121 if s else .082
    legTop= (x,axle+.517 if s else axle+.435,z)
    link(gear,pivot,legTop,.080,white,14)
    link(gear,legTop,(x,axle+.321,z),.075,light,14)
    link(gear,(x,axle+.356,z),(x,axle+.323,z),.081,trim,14)
    link(piston,(x,axle+.160,z),(x,axle+.41,z),.045,steel,14)
    for k in [-1,1]:
        # Parallel cheeks run either side of the tyre instead of through it.
        dx=x+k*(width+.035)
        link(piston,(x,axle+.385,z),(dx,axle+.305,z-.022),.032,white)
        link(piston,(dx,axle+.305,z-.022),(dx,axle,z),.032,white)
        link(piston,(dx,axle,z),(x,axle,z),.048,steel)
    if s:
        link(gear,(s*.481,-.31,z-.56),(s*.973,-.648,z-.138),.046,white)
        link(gear,(s*.973,-.648,z-.138),legTop,.034,steel)
        link(gear,(s*.89,-.30,z-.086),legTop,.027,trim)
        for joint in [legTop,(s*.973,-.648,z-.138)]:
            jx,jy,jz=joint
            link(gear,(jx-.058,jy,jz),(jx+.058,jy,jz),.06,steel)
        # Hydraulic return line and the wheel brake disc.
        link(gear,(s*.752,-.463,z+.064),(x,axle+.345,z+.085),.014,seal,8)
        link(piston,(x-s*.112,axle,z),(x-s*.131,axle,z),.171,titanium,24)
        attach(piston,block('Caliper',x-s*.138,axle+.085,z+.097,.043,.115,.063,trim))
    else:
        link(gear,(0,-.619,z+.48),(0,-.878,z+.184),.043,white)
        link(gear,(0,-.878,z+.184),(0,-1.047,z),.026,steel)
    # Torus section with circumferential tread channels and bead shoulders.
    rows=[]
    for fraction,rad in [(-1,.50),(-1,.75),(-.88,.925),(-.68,.993),(-.36,1),(-.32,.972),
                         (-.26,1),(-.038,1),(0,.973),(.038,1),(.26,1),(.32,.972),
                         (.36,1),(.68,.993),(.88,.925),(1,.75),(1,.50)]:
        rows.append([(x+fraction*width,axle+r*rad*cos(tau*i/32),z+r*rad*sin(tau*i/32)) for i in range(32)])
    attach(wheel,rings('Wheel tyre',rows,rubber))
    for radius,depth,finish in [(.57,1.012,white),(.471,1.03,trim),(.265,1.044,steel),(.108,1.06,white)]:
        link(wheel,(x-width*depth,axle,z),(x+width*depth,axle,z),radius*r,finish,24)
    for i in range(8):
        dy,dz=cos(tau*i/8),sin(tau*i/8)
        for k in [-1,1]:
            dx=x+k*width*1.034
            link(wheel,(dx,axle+.229*r*dy,z+.229*r*dz),(dx,axle+.484*r*dy,z+.484*r*dz),.017,white,6)
            link(wheel,(dx,axle+.19*r*dy,z+.19*r*dz),(dx+.01*k,axle+.19*r*dy,z+.19*r*dz),.009,trim,6)
    for k in [-1,1]:
        attach(wheel,block('Balance mark',x+width*k,axle+.702*r,z,.006,.062,.025,amber))
    attach(piston,wheel)
    attach(gear,piston)
    # Recessed bay liners, conduit runs, hydraulic lines and structural ribs.
    bx=s*.586
    bz=-.018 if s else -2.146
    h=-.247 if s else -.60
    w=.789 if s else .421
    length=1.862 if s else 1.337
    block('Well liner',bx,h,bz,w,.037,length,seal)
    for k in [-1,1]:
        block('Bay sill',bx+k*(w/2-.022),h-.058,bz,.038,.136,length,light)
        rod('Conduit',(bx+k*.245*w,h-.049,bz-length*.45),(bx+k*.245*w,h-.049,bz+length*.45),.02,steel)
        # Inset side walls hide the overlapping cut surfaces of the duct,
        # wing fairings and fuselage. Leave clearance for the folded tyres.
        wall_height=.395 if not s else .495 if k==-s else .146
        block('Bay wall',bx+k*(w/2-.006),h-wall_height/2,bz,.01,wall_height,length-.01,trim)
    for i in range(6):
        block('Well rib',bx,h-.048,bz+length*(i/6-.427),w-.05,.084,.026,light)
    for i in [-1,0,1]:
        rod('Service line',(bx+i*.042,h-.106,bz-length*.47),(bx+i*.042,h-.106,bz+length*.47),.011,amber if i==0 else trim,8)
    if s:
        # Inboard hinges, with narrow hinged edge strips on the outer fairing.
        door=node('Door'+a,(s*.186,-.882,bz))
        def outer(u,t):
            return (s*(.184+.809*u),-.995+.19*t+(.12*u+.454*u*u)*(1-.31*t)
                    -.093*sin(pi*u)**2*sin(pi*t)**2,bz+length*(t-.5))
        # End bulkheads close the wedge between the curved door and the
        # straight Boolean cut. Keep them just inside the bay to avoid flicker.
        for end in [0,1]:
            pts=[]
            for j in range(13):
                ex,ey,ez=outer(.02+.96*j/12,end)
                ez+=.009 if end==0 else -.009
                pts.extend([(ex,h,ez),(ex,ey+.016,ez)])
            mesh('Well bulkhead',pts,[(j,j+1,j+3,j+2) for j in range(0,24,2)],trim)
        def curve(u,t):
            return outer(u*.645,t)
        cover=node('OuterDoor'+a,outer(1,.5))
        panel_patch(cover,'Outer panel',[[outer(.65+i*.35/5,j/5) for i in range(6)] for j in range(6)],light,.025)
        for t in [.06,.4,.94]:
            link(cover,inner(outer(.66,t),.038),inner(outer(.99,t),.038),.015,white,8)
        cover.rotation_euler.z=s*.74
        panel_patch(door,'Main door',[[curve(i/8,j/5) for i in range(9)] for j in range(6)],light,.025)
        for j in [.05,.31,.68,.95]:
            for i in range(5):
                link(door,inner(curve(i/5,j),.036),inner(curve((i+1)/5,j),.036),.018,white,8)
        for i in [.06,.46,.96]:
            link(door,inner(curve(i,.035),.036),inner(curve(i,.965),.036),.019,trim,8)
        for j in [.15,.78]:
            link(door,inner(curve(.03,j)),inner(curve(.03,j+.1)),.029,steel)
        door.rotation_euler.z=-s*1.993
    else:
        door=node('Door_N',(-.215,-1.036,bz))
        def chin(u,t):
            return (-.221+.442*u,-1.091+.092*t+.035*(2*u-1)**2,bz+length*(t-.5))
        panel_patch(door,'Nose door',[[chin(i/6,j/4) for i in range(7)] for j in range(5)],light,.023)
        for j in [.06,.35,.63,.94]:
            link(door,inner(chin(.04,j)),inner(chin(.96,j)),.014,white,8)
        for i in [.07,.93]:
            link(door,inner(chin(i,.01)),inner(chin(i,.99)),.018,trim,8)
        # Block 50 landing and taxi lamps travel with the nose door.
        for u in [.31,.66]:
            x,y,z0=inner(chin(u,.106),.049)
            link(door,(x,y,z0+.105),(x,y,z0),.059,trim,14)
            link(door,(x,y,z0),(x,y,z0-.015),.051,steel,16)
            link(door,(x,y,z0-.015),(x,y,z0-.022),.044,white,16)
        door.rotation_euler.z=-1.79

# Save a native, editable Z-up master before batching for the browser.
# Keep the hinge-local child transforms untouched when changing conventions.
tex.image.pack()
bpy.context.scene.unit_settings.system='METRIC'
airframe=node('VIPER F-16C Block 50 | 016',(0,0,0))
for obj in list(collection.objects):
    if not obj.parent and obj!=airframe:
        obj.parent=airframe
airframe.rotation_euler.x=pi/2
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=airframe
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='TEXTURE'
            space.region_3d.view_distance=21
            space.region_3d.view_location=(0,1.3,0)
            space.region_3d.view_rotation=Vector((-1,1,.54)).to_track_quat('Z','Y')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('.cache/Viper-F16C-Block50.blend'),compress=True,copy=True)
for obj in list(airframe.children):
    obj.parent=None
bpy.data.objects.remove(airframe,do_unlink=True)

# Bake static geometry into one mesh per finish and visibility group. Keep each
# pivot separate. Cockpit view hides the local body, pilot and glass only.
bpy.context.view_layer.update()
groups={}
for obj in list(bpy.context.scene.objects):
    if obj.type!='MESH': continue
    local = obj.name.startswith(('Fuselage','Intake','Radome','Canopy','Well ','Bay ','Service line','Conduit'))
    groups.setdefault((obj.parent,local,obj.data.materials[0].name),[]).append(obj)
for (parent,local,finish),objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects: ob.select_set(True)
    base=next((ob for ob in objects if ob.name=='Fuselage'),objects[0])
    bpy.context.view_layer.objects.active=base
    if len(objects)>1: bpy.ops.object.join()
    if local and base.name!='Fuselage': base.name='Fuselage '+finish
    if base.data.uv_layers:
        # Keep the editable master intact. Tangent export needs triangles or quads.
        bm=bmesh.new()
        bm.from_mesh(base.data)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
        bm.to_mesh(base.data)
        bm.free()

bpy.ops.object.select_all(action='SELECT')
bpy.context.scene.unit_settings.system='METRIC'
bpy.ops.export_scene.gltf(filepath=os.path.abspath('.cache/f16-raw.glb'),export_format='GLB',
    export_image_format='AUTO',export_tangents=True,use_selection=True,export_apply=True,export_yup=False)
