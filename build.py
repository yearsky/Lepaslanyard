import argparse
import math
import sys

import bpy
from mathutils import Matrix, Vector
from math import sin, cos, pi, sqrt, exp
from pathlib import Path

parser = argparse.ArgumentParser(description='Generate three reusable seated character rigs.')
parser.add_argument('output', nargs='?', default=str(Path(__file__).parent / 'models'))
parser.add_argument('--blend', action='store_true', help='Write an editable Blender project.')
parser.add_argument('--render', action='store_true', help='Render a seated character lineup.')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
OUT = Path(args.output).resolve()
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene

def color(hex):
    h=hex.lstrip('#')
    s=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in s)+(1,)

def material(name,h,rough=.55,sss=0,metal=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=color(h)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=m.diffuse_color
    p.inputs['Roughness'].default_value=rough
    p.inputs['Subsurface Weight'].default_value=sss
    p.inputs['Metallic'].default_value=metal
    return m

def group(name,parent=None,loc=(0,0,0)):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    obj.location=loc
    obj.empty_display_size=.11
    return obj

def mesh(name,geometry,mat,parent,targets=None):
    verts,faces=geometry
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    me.update()
    ob=bpy.data.objects.new(name,me)
    bpy.context.collection.objects.link(ob)
    ob.parent=parent
    if mat: me.materials.append(mat)
    for poly in me.polygons: poly.use_smooth=True
    if targets:
        ob.shape_key_add(name='Basis')
        for key,positions in targets.items():
            block=ob.shape_key_add(name=key)
            block.data.foreach_set('co',[v for p in positions for v in p])
    return ob

def grid(n,m,fn,wrap=False):
    verts=[fn(i/n if wrap else i/(n-1),j/(m-1)) for j in range(m) for i in range(n)]
    faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i)
           for j in range(m-1) for i in range(n if wrap else n-1)]
    return verts,faces

def flip(geo):
    verts,faces=geo
    return verts,[tuple(reversed(face)) for face in faces]

def orb(name,loc,scale,mat,parent,rot=0,segments=36):
    def surface(u,v):
        t,p=u*2*pi,v*pi
        x,y,z=scale[0]*sin(p)*cos(t),scale[1]*sin(p)*sin(t),-scale[2]*cos(p)
        return (loc[0]+x*cos(rot)+z*sin(rot),loc[1]+y,loc[2]+z*cos(rot)-x*sin(rot))
    return mesh(name,grid(segments,25,surface,True),mat,parent)

def cat(seq,t):
    t=max(0,min(1,t))*(len(seq)-1)
    i=min(len(seq)-2,int(t))
    p0,p1,p2,p3=[seq[max(0,min(len(seq)-1,j))] for j in (i-1,i,i+1,i+2)]
    d=t-i
    return .5*((2*p1)+(-p0+p2)*d+(2*p0-5*p1+4*p2-p3)*d*d+(-p0+3*p1-3*p2+p3)*d*d*d)

def tube(points,rx,ry=None,axis=(0,-1,0),sides=12,steps=25):
    points=list(map(Vector,points))
    ry=rx if ry is None else ry
    def section(t):
        p=cat(points,t)
        tangent=(cat(points,t+.001)-cat(points,t-.001)).normalized()
        normal=Vector(axis).cross(tangent).normalized()
        if normal.length<.01: normal=Vector((1,0,0))
        binormal=tangent.cross(normal).normalized()
        return p,normal,binormal,max(.00025,cat(rx,t)),max(.00025,cat(ry,t))
    rows=[section(j/(steps-1)) for j in range(steps)]
    def fn(u,v):
        p,n,b,r1,r2=rows[round(v*(steps-1))]
        return p+n*(r1*cos(u*2*pi))+b*(r2*sin(u*2*pi))
    verts,faces=grid(sides,steps,fn,True)
    faces.extend([tuple(reversed(range(sides))),tuple(range((steps-1)*sides,steps*sides))])
    return verts,faces

def strand(name,p,r,m,root,depth=None,steps=27):
    return mesh(name,tube(p,r,depth,steps=steps),m,root)

def loft(name,rings,m,root):
    # Each ring defines height, transverse radius, depth radius and depth center.
    def fn(u,t):
        z,x,y,c=[cat([r[i] for r in rings],t) for i in range(4)]
        return (max(.001,x)*cos(u*2*pi),c+max(.001,y)*sin(u*2*pi),z)
    return mesh(name,grid(64,52,fn,True),m,root)

def plate(name,coords,thickness,mat,root):
    n=len(coords)
    faces=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]
    faces.extend((i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n))
    o=mesh(name,(coords+[(x,y+thickness,z) for x,y,z in coords],faces),mat,root)
    for p in o.data.polygons:p.use_smooth=False
    mod=o.modifiers.new('Soft edges','BEVEL')
    mod.width=.008
    mod.segments=3
    o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return o

KEYS=['smile','frown','browUp','browDown','blink_L','blink_R','squint','wideEyes','jawOpen','mouth_A','mouth_I','mouth_U','mouth_E','mouth_O','mouth_MBP','lookLeft','lookRight','lookUp','lookDown']
PRESETS={
    'Netral':{},
    'Antusias':{'smile':.7,'browUp':.67,'wideEyes':.65,'mouth_E':.48},
    'Lelah':{'squint':.64,'frown':.37,'browUp':.19},
    'Skeptis':{'browDown':.55,'squint':.64,'frown':.22,'lookLeft':.38},
    'Kaget':{'browUp':.9,'wideEyes':.88,'mouth_O':.85},
}

def morph_mesh(name,builder,keys,mat,root):
    basis=builder('')
    return mesh(name,basis,mat,root,{k:builder(k)[0] for k in keys})

white=material('Ivory sclera','fff0df',.38)
pupil=material('Pupil','130c0b',.25)
glint=material('Catchlight','fff6df',.24)
mouth_dark=material('Mouth interior','351820',.65)
tooth=material('Teeth','fff2df',.34)
tongue=material('Tongue','b96766',.55)
frame=material('Glasses acetate','342c26',.28)
rubber=material('Shoe sole','a2978a',.68)
shoe=material('Sneaker leather','342d32',.49)
stitch=material('Sneaker laces','c2b4a3',.64)
hardware=material('Hardware','a98255',.33,metal=.5)

variants=[
 dict(id='01-arif',name='Arif',skin='b97955',blush='ac644a',lip='8d4d3e',hair='28201e',shine='3b2c26',iris='754424',shirt='d7c8b1',trim='eee0cd',pants='3b3d49',lanyard='26364d', width=.401, hz=.535, eye=.092, preset='Lelah'),
 dict(id='02-bima',name='Bima',skin='d89564',blush='c57955',lip='a65648',hair='221b1a',shine='362820',iris='633b25',shirt='81a5ca',trim='9cb9d5',pants='323948',lanyard='eab847',width=.409,hz=.541,eye=.111,preset='Antusias'),
 dict(id='03-damar',name='Damar',skin='c18663',blush='ae6d53',lip='905045',hair='252320',shine='3e342b',iris='63462e',shirt='555b42',trim='687053',pants='333431',lanyard='cb6b3b',width=.385,hz=.565,eye=.095,preset='Skeptis'),
]

def make_face(c,head,m):
    w,h=c['width'],c['hz']
    rad=.367
    def g(x,z,cx,cz,sx,sz):
        return exp(-((x-cx)/sx)**2-((z-cz)/sz)**2)
    def width(z):
        return w*sqrt(max(0,1-(z/h)**2))*(1+.09*z/h-.12*max(0,-z/h))
    def surface(x,z):
        f=sqrt(max(.001,1-(x/max(.0001,width(z)))**2))
        profile=rad*sqrt(max(0,1-(z/h)**2))+.012
        depth=profile*f**.72
        depth+=.04*g(x,z,0,-.23,.17,.12)+.027*g(abs(x),z,.205,-.118,.11,.114)
        depth-=.028*g(abs(x),z,.165,.05,.11,.085)
        depth+=.066*g(x,z,0,.005,.053,.158)+.133*g(x,z,0,-.102,.059,.059)
        depth+=.050*g(abs(x),z,.046,-.132,.037,.031)
        return -depth
    def base(u,v,k):
        p,t=v*pi,u*2*pi
        z=-h*cos(p)
        x=width(z)*sin(t)
        y=surface(x,z) if cos(t)>=0 else .34*sin(p)*(-cos(t))
        jaw={'jawOpen':.054,'mouth_A':.045,'mouth_O':.037,'mouth_U':.022,'mouth_E':.022,'mouth_I':.015}.get(k,0)
        z-=jaw*max(0,min(1,(-z-.16)/.20))*(.55+.45*max(0,cos(t)))
        return (x,y,z)
    morph_mesh('Face',lambda k:grid(128,101,lambda u,v:base(u,v,k),True),
               ['jawOpen','mouth_A','mouth_I','mouth_U','mouth_E','mouth_O'],m['skin'],head)

    for s,side in [(1,'L'),(-1,'R')]:
        orb('Ear_'+side,(s*(w-.012),-.005,-.084),(.083,.089,.146),m['skin'],head,s*.18)
        orb('Concha_'+side,(s*(w+.035),-.068,-.085),(.035,.022,.085),m['blush'],head,s*.23)
        orb('Tragus_'+side,(s*(w+.005),-.076,-.10),(.024,.019,.037),m['skin'],head)
        x=s*.039
        orb('Nostril_'+side,(x,surface(x,-.144)+.001,-.145),(.014,.005,.006),m['iris_rim'],head,s*-.22)

        blink='blink_'+side
        cx,cz=s*.167,.046
        rx=c['eye']+.015
        rz=c['eye']*.82
        eye_keys=[blink,'squint','wideEyes']
        gaze_keys=['lookLeft','lookRight','lookUp','lookDown']
        iris_r=.052 if c['name']=='Bima' else .047

        def lids(a,k):
            arc=sqrt(max(0,1-a*a))
            tilt=-.009*s*a
            upper,lower=rz*.91*arc,-rz*.74*arc
            if k==blink: upper,lower=.0013*arc-.016*arc,-.0013*arc-.016*arc
            if k=='squint': upper,lower=rz*.22*arc,-rz*.45*arc
            if k=='wideEyes': upper,lower=rz*1.12*arc,-rz*.94*arc
            return lower+tilt,upper+tilt

        def eye(x,z,lift=0):
            dx=(x-cx)/rx
            dz=(z-cz)/rz
            return (x,surface(x,z)-.015-.068*max(0,1-dx*dx-.51*dz*dz)**.78+lift*-1,z)
        def eyeball(k):
            def fn(u,v):
                a=2*u-1
                lo,hi=lids(a,k)
                return eye(cx+rx*a,cz+lo+(hi-lo)*v)
            return grid(49,19,fn)
        morph_mesh('Sclera_'+side,eyeball,eye_keys,white,head)

        def iris_geom(k,scale,lift,offset=(0,0)):
            dx={'lookLeft':.031,'lookRight':-.031}.get(k,0)+offset[0]
            dz={'lookUp':.025,'lookDown':-.022}.get(k,0)+offset[1]
            dx+=s*-.005
            def fn(u,v):
                a=2*pi*u
                x=cx+dx+iris_r*scale*v*cos(a)
                z=cz+dz+iris_r*scale*v*sin(a)
                lo,hi=lids((x-cx)/rx,k)
                z=cz+max(lo+.001,min(hi-.001,z-cz))
                if k==blink: z=cz+(lo+hi)*.5
                return eye(x,z,lift)
            return flip(grid(52,14,fn,True))
        for label,scale,lift,mat,offset in [
             ('Iris rim',1,.003,m['iris_rim'],(0,0)),('Iris',.88,.005,m['iris'],(0,0)),
             ('Pupil',.55,.007,pupil,(0,0)),('Eye highlight',.137,.009,glint,(-.015,.022))]:
            morph_mesh(label+'_'+side,lambda k:iris_geom(k,scale,lift,offset),
                       eye_keys+gaze_keys,mat,head)

        for upper in (True,False):
            def lid_geo(k):
                def fn(u,v):
                    a=2*u-1
                    lo,hi=lids(a,k)
                    edge=hi if upper else lo
                    x=cx+rx*a
                    z=cz+edge
                    direction=1 if upper else -1
                    thick=(.037 if upper else .026)*sqrt(max(0,1-a*a))
                    y1=eye(x,z,.006)[1]
                    z2=z+direction*thick*v
                    y2=surface(x,z2)-.002
                    return (x,y1+(y2-y1)*v,z2)
                geometry=grid(51,12,fn)
                return geometry if upper else flip(geometry)
            morph_mesh(('Upper lid_' if upper else 'Lower lid_')+side,lid_geo,eye_keys,m['skin'],head)

        def liner(k):
            pts=[]
            for i in range(23):
                a=-.996+1.992*i/22
                z=cz+lids(a,k)[1]
                pts.append(eye(cx+rx*a,z,.007))
            radii=[.001+.0045*sin(pi*i/22)**.65 for i in range(23)]
            return tube(pts,radii,sides=8,steps=39)
        morph_mesh('Upper lash line_'+side,liner,eye_keys,m['hair'],head)

        def brow(k):
            lift={'browUp':.058,'browDown':-.029,'frown':.013}.get(k,0)
            points=[]
            profile=[.145,.181,.192,.181,.146]
            if c['name']=='Arif': profile=[.176,.189,.184,.166,.142]
            for i,z in enumerate(profile):
                x=s*(.064+i*.051)
                z+=lift+(1-i*.25)*({'browUp':.01,'browDown':-.019,'frown':.024}.get(k,0))
                points.append((x,surface(x,z)-.012,z))
            return tube(points,[.006,.021,.023,.017,.002],[.008,.016,.018,.013,.002],sides=14)
        morph_mesh('Brow_'+side,brow,['browUp','browDown','frown'],m['hair'],head)

    mouth_keys=['smile','frown','jawOpen','mouth_A','mouth_I','mouth_U','mouth_E','mouth_O','mouth_MBP']
    def mouth(a,k):
        # Width, jaw drop, corner raise, half-opening, and forward projection.
        params={
            '':(.112,0,.003,.007,0),
            'smile':(.137,0,.046,.021,0),
            'frown':(.102,0,-.026,.008,0),
            'jawOpen':(.110,.022,.001,.054,0),
            'mouth_A':(.103,.019,.001,.046,0),
            'mouth_I':(.139,.002,.014,.017,0),
            'mouth_U':(.055,.008,0,.023,.021),
            'mouth_E':(.130,.009,.015,.029,0),
            'mouth_O':(.068,.015,0,.045,.018),
            'mouth_MBP':(.096,0,.004,.0014,.010),
        }[k]
        radius,drop,corner,opening,pout=params
        x=radius*a
        arc=sqrt(max(0,1-a*a))
        z=-.231-drop+corner*a*a
        top=z+arc*opening*.68+.002*arc
        low=z-arc*opening*1.14
        return x,low,top,pout*arc
    def mouth_surface(k,piece):
        def fn(u,v):
            a=2*u-1
            x,lo,hi,pout=mouth(a,k)
            arc=sqrt(max(0,1-a*a))
            if piece=='interior':
                z=lo+(hi-lo)*v
                y=surface(x,z)-.010-pout
            elif piece=='teeth':
                x,lo,hi,pout=mouth(a*.78,k)
                gap=hi-lo
                z=hi-gap*.12-min(.019,max(0,gap-.014)*.51)*v*arc
                y=surface(x,z)-.014-pout
            elif piece=='tongue':
                x,lo,hi,pout=mouth(a*.57,k)
                gap=hi-lo
                z=lo+min(.018,max(0,gap-.028)*.42)*v*arc
                y=surface(x,z)-.014-pout
            else:
                upper=piece=='upper'
                z=(hi if upper else lo)+(1 if upper else -1)*v*arc*(.015 if upper else .018)
                if upper: z+=.005*v*exp(-((abs(a)-.27)/.22)**2)
                y=surface(x,z)-pout-.014*(1-v)-sin(v*pi)*arc*.009-.001
            return (x,y,z)
        geometry=grid(65,14,fn)
        return flip(geometry) if piece in ('lower','teeth') else geometry
    for piece,mat in [('interior',mouth_dark),('teeth',tooth),('tongue',tongue),('upper',m['lip']),('lower',m['lowerlip'])]:
        morph_mesh('Mouth '+piece,lambda k:mouth_surface(k,piece),mouth_keys,mat,head)

    if c['name']=='Arif':
        # Sparse stubble on the jaw and around the upper lip.
        import random
        rng=random.Random(122)
        verts,faces=[],[]
        for _ in range(490):
            z=rng.uniform(-.469,-.173)
            x=rng.uniform(-.285,.285)
            if abs(x)>width(z)*.81 or abs(x)<.13 and -.275<z<-.209: continue
            if abs(x)<.094 and z>-.193: continue
            for xx,zz in [(x-.001,z),(x+.001,z),(x+.0006,z+.004)]:
                verts.append((xx,surface(xx,zz)-.0011,zz))
            faces.append(tuple(range(len(verts)-3,len(verts))))
        if faces:
            strength={'jawOpen':.054,'mouth_A':.045,'mouth_O':.037,'mouth_U':.022,'mouth_E':.022,'mouth_I':.015}
            shapes={key:[(x,y,z-delta*max(0,min(1,(-z-.16)/.20))) for x,y,z in verts]
                    for key,delta in strength.items()}
            mesh('Fine stubble',(verts,faces),m['stubble'],head,shapes)

def hair(c,head,m):
    w,h=c['width'],c['hz']
    def cap(u,v):
        a=2*pi*u
        q=cos(a)
        end=1.81-.89*max(0,q)**1.55+.24*max(0,-q)
        end+=.055*sin(3*a+.6)+.025*sin(8*a)
        p=v*end
        factor=1+.015*sin(a*7)*sin(p)
        return ((w+.033)*sin(p)*sin(a)*factor,
                -.012-(.382 if q>0 else .361)*sin(p)*q*factor,
                .017+(h+.039)*cos(p))
    verts,faces=grid(96,38,cap,True)
    mesh('Hair cap',(verts,[tuple(reversed(f)) for f in faces]),m['hair'],head)
    # Hand-placed tapered locks follow a side part, with a distinct silhouette per model.
    common=[
        [(-.20,-.19,.47),(-.34,-.21,.38),(-.40,-.16,.22),(-.403,-.13,.07)],
        [( .17,-.19,.49),( .32,-.20,.38),( .40,-.15,.21),( .396,-.125,.067)],
        [(-.24,.09,.49),(-.35,.115,.37),(-.418,.045,.23),(-.409,-.039,.035)],
        [( .24,.09,.49),( .35,.115,.38),( .422,.045,.23),( .411,-.039,.042)],
        [(-.19,.16,.505),(-.26,.26,.423),(-.306,.296,.22),(-.23,.298,.03)],
        [( .19,.16,.505),( .26,.26,.423),( .306,.296,.22),( .23,.298,.03)],
        [(-.11,.06,.557),(-.12,.24,.501),(-.13,.368,.31),(-.11,.327,.055)],
        [( .10,.06,.557),( .11,.24,.501),( .12,.368,.31),( .10,.327,.055)],
    ]
    if c['name']=='Damar':
        top=[
            [(.24,-.257,.43),(.184,-.331,.548),(-.014,-.282,.554),(-.254,-.275,.414),(-.375,-.194,.28)],
            [(.245,-.157,.51),(.166,-.223,.604),(-.041,-.225,.591),(-.268,-.231,.475),(-.403,-.15,.39)],
            [(.223,-.070,.542),(.126,-.112,.614),(-.098,-.12,.590),(-.304,-.131,.485),(-.41,-.072,.401)],
            [(.25,-.181,.479),(.344,-.187,.50),(.388,-.21,.411),(.387,-.214,.286),(.367,-.207,.175)],
            [(.242,-.067,.507),(.346,-.072,.481),(.422,-.115,.378),(.387,-.149,.235)],
        ]
    elif c['name']=='Bima':
        top=[
            [(-.23,-.237,.477),(-.176,-.294,.405),(-.082,-.374,.297),(.079,-.373,.257),(.151,-.329,.27)],
            [(-.20,-.177,.51),(-.089,-.271,.463),(.042,-.353,.338),(.19,-.342,.288),(.285,-.273,.223)],
            [(-.15,-.11,.527),(.015,-.187,.505),(.173,-.278,.423),(.316,-.254,.389),(.394,-.194,.457)],
            [(-.16,-.01,.531),(-.01,-.081,.594),(.20,-.146,.522),(.349,-.147,.467),(.422,-.10,.51)],
            [(-.18,-.02,.55),(-.155,-.04,.61),(-.071,-.041,.641),(-.015,-.049,.661)],
            [(-.24,-.172,.50),(-.347,-.249,.42),(-.363,-.264,.282),(-.407,-.214,.182),(-.466,-.131,.192)],
            [(.204,-.106,.492),(.327,-.167,.429),(.399,-.143,.303),(.445,-.117,.28),(.47,-.078,.32)],
        ]
    else:
        top=[
            [(-.19,-.211,.493),(-.116,-.313,.447),(-.006,-.37,.36),(.07,-.388,.273),(.087,-.355,.206)],
            [(-.165,-.16,.527),(-.065,-.252,.509),(.08,-.333,.402),(.215,-.304,.322),(.257,-.273,.232)],
            [(-.143,-.086,.551),(-.013,-.173,.552),(.174,-.254,.477),(.331,-.216,.403),(.431,-.172,.447)],
            [(-.15,-.01,.549),(-.024,-.072,.586),(.16,-.145,.541),(.316,-.124,.478),(.424,-.092,.495)],
            [(-.123,.008,.551),(-.078,-.025,.601),(.051,-.045,.623),(.125,-.016,.663)],
            [(-.17,-.09,.515),(-.283,-.24,.502),(-.352,-.3,.381),(-.333,-.297,.251),(-.346,-.247,.13)],
            [(-.211,-.046,.506),(-.333,-.13,.47),(-.385,-.195,.345),(-.431,-.172,.284),(-.468,-.096,.297)],
            [(.226,-.067,.487),(.371,-.141,.403),(.397,-.177,.259),(.442,-.136,.199)],
        ]
    for i,p in enumerate(common+top):
        n=len(p)
        radii=[.057]+[.090]*(n-2)+[.002]
        volume=[.037]+[.055]*(n-2)+[.002]
        strand('Sculpted lock %02d'%i,p,radii,m['hair'] if i%3 else m['shine'],head,volume,steps=34)
        # Fine raised hairlines embedded along each lock.
        if i>=len(common):
            points=list(map(Vector,p))
            for q,offset in enumerate([-.47,-.21,.08,.37]):
                detail=[]
                for j in range(14):
                    t=.07+.83*j/13
                    pos=cat(points,t)
                    tangent=(cat(points,t+.001)-cat(points,t-.001)).normalized()
                    across=Vector((0,-1,0)).cross(tangent).normalized()
                    front=tangent.cross(across).normalized()
                    p2=pos+across*cat(radii,t)*offset+front*(cat(volume,t)*sqrt(1-offset**2)+.00052)
                    detail.append(p2)
                strand('Hair groove %02d.%d'%(i,q),detail,[.0003]+[.0011]*12+[.0003],m['shine'],head,steps=17)

def glasses(head):
    for s in (-1,1):
        coords=[]
        for x,z in [(.061,.123),(.135,.136),(.237,.130),(.293,.108),(.302,.071),(.277,-.031),(.252,-.048),(.134,-.047),(.078,-.025),(.056,.071),(.061,.123)]:
            coords.append((s*x,-.457+.043*(x/.30)**3,z))
        strand('Glasses rim',coords,[.0105]*len(coords),frame,head,steps=73)
        strand('Temple',[(s*.291,-.42,.078),(s*.359,-.24,.077),(s*.417,-.035,.056),(s*.420,.042,-.010)],[.012,.013,.012,.006],frame,head)
        orb('Hinge',(s*.285,-.426,.087),(.013,.008,.009),hardware,head)
    strand('Glasses bridge',[(-.063,-.462,.078),(-.031,-.479,.104),(0,-.488,.111),(.031,-.479,.104),(.063,-.462,.078)],[.009]*5,frame,head)

def wardrobe(c, root, m):
    torso=group('Wardrobe',root)
    darktee=material(c['name']+' · Undershirt','34322e')
    orb('Neck',(0,.018,2.175),(.155,.148,.269),m['skin'],torso)
    rings=[(1.06,.30,.202,.018),(1.17,.324,.215,.024),(1.42,.335,.225,.024),(1.71,.361,.217,.028),
           (1.94,.412,.223,.04),(2.105,.409,.208,.038),(2.214,.292,.167,.025),(2.287,.176,.139,.012)]
    loft('Shirt',rings,m['shirt'],torso)
    def front(x,z):
        j=max(0,min(len(rings)-2,next((i for i in range(len(rings)-1) if z<rings[i+1][0]),len(rings)-2)))
        a,b=rings[j],rings[j+1]
        t=min(1,max(0,(z-a[0])/(b[0]-a[0])))
        _,rw,rd,cy=[a[i]+(b[i]-a[i])*t for i in range(4)]
        return cy-rd*sqrt(max(.05,1-(x/rw)**2))
    # Collar, center opening and topstitched chest pocket.
    if c['name']=='Damar':
        def undershirt(u,v):
            a=2*u-1
            z=1.09+v*(1.05+.115*a*a)
            x=a*(.067+.070*v**1.9)
            return x,front(x,z)-.022,z
        mesh('Undershirt',grid(29,42,undershirt),darktee,torso)
    else:
        plate('Open neckline',[(x,front(x,z)-.018,z) for x,z in [(-.126,2.269),(0,2.288),(.126,2.269),(.094,2.164),(0,2.008),(-.094,2.164)]],.026,m['skin'],torso)
        strand('Button placket',[(.005,front(0,z)-.007,z) for z in [1.09,1.42,1.74,2.028]],[.020,.021,.020,.015],m['trim'],torso,[.008]*4)
    for s in (-1,1):
        collar_points=[(s*.132,2.302),(s*.195,2.256),(s*.29,2.188),(s*.299,2.052),(s*.17,2.116),(s*.057,2.168)]
        plate('Point collar',[(x,front(x,z)-.034-(.015 if z<2.18 else 0),z) for x,z in collar_points],.024,m['trim'],torso)
    for z in [1.19,1.38,1.57,1.76,1.945]:
        x=-.105 if c['name']=='Damar' else .007
        orb('Button',(x,front(x,z)-.019,z),(.014,.009,.014),frame if c['name']=='Damar' else m['trim'],torso,segments=16)
        for zz in (-.003,.003):
            orb('Button thread',(x,front(x,z)-.028,z+zz),(.003,.002,.002),frame,torso,segments=12)
    pocket_2d=[(.138,1.83),(.288,1.849),(.296,1.656),(.254,1.604),(.148,1.628)]
    plate('Chest pocket',[(x,front(x,z)-.014,z) for x,z in pocket_2d],.018,m['shirt'],torso)
    pocket_line=pocket_2d+[pocket_2d[0]]
    strand('Pocket topstitch',[(x,front(x,z)-.021,z) for x,z in pocket_line],[.0034]*len(pocket_line),m['trim'],torso)
    lanyard=group('Lanyard and ID',torso)
    for s in (-1,1):
        pts=[(s*.118,.107,2.259),(s*.163,-.074,2.234),(s*.146,-.206,2.033),
             (s*.093,-.244,1.812),(s*.034,-.248,1.591),(0,-.249,1.491)]
        strand('Woven ribbon',pts,[.015]*6,m['lanyard'],lanyard,[.0045]*6,steps=39)
    orb('ID clasp',(0,-.251,1.461),(.011,.009,.039),hardware,lanyard)
    plate('Badge case',[(-.060,-.256,1.435),(.060,-.256,1.435),(.066,-.256,1.421),(.066,-.256,1.246),(-.066,-.256,1.246),(-.066,-.256,1.417)],.019,m['lanyard'],lanyard)
    plate('Badge card',[(-.053,-.264,1.411),(.053,-.264,1.411),(.053,-.264,1.258),(-.053,-.264,1.258)],.008,m['badge'],lanyard)
    orb('Badge photo icon',(0,-.270,1.366),(.023,.003,.024),m['lanyard'],lanyard,segments=24)
    for i in range(3):
        z=1.318-i*.014
        span=[.035,.028,.018][i]
        strand('Badge text mark',[(-span,-.271,z),(0,-.272,z),(span,-.271,z)],[.0024]*3,m['lanyard'],lanyard,steps=9)
    if c['name']=='Bima':
        pack=group('Backpack',torso)
        orb('Pack shell',(0,.245,1.73),(.336,.213,.498),frame,pack)
        orb('Pack smaller pocket',(0,.406,1.57),(.266,.102,.239),shoe,pack)
        for s in (-1,1):
            strand('Padded shoulder strap',[(s*.213,.259,2.077),(s*.277,.07,2.222),(s*.294,-.114,2.148),(s*.291,-.183,1.906),(s*.294,-.181,1.644),(s*.285,-.077,1.348),(s*.263,.178,1.302)],
                   [.031,.038,.040,.041,.037,.025,.022],frame,pack,[.016,.023,.022,.022,.019,.012,.010],steps=45)
            orb('Strap adjuster',(s*.293,-.192,1.607),(.044,.021,.050),shoe,pack)

    return torso

def descendants(obj):
    yield obj
    for child in obj.children:
        yield from descendants(child)

def move_to(obj,collection):
    for sub in descendants(obj):
        for previous in list(sub.users_collection):
            previous.objects.unlink(sub)
        collection.objects.link(sub)

# Geometry is authored in Blender Z-up coordinates, then exported Y-up at real-world scale.
SCALE = .52
DROP = .145
HEAD_Z = 2.735 - DROP
DIGITS = ('Index', 'Middle', 'Ring', 'Pinky')
ARM_POSES = {
    'Arif': {
        'L': ((.519, -.067, 1.526), (.264, -.480, 1.233)),
        'R': ((-.495, -.091, 1.524), (-.406, -.461, 1.397)),
    },
    'Damar': {
        'L': ((.484, -.127, 1.514), (.241, -.576, 1.595)),
        'R': ((-.504, -.048, 1.535), (-.291, -.479, 1.237)),
    },
    'Bima': {
        'L': ((.505, -.147, 1.494), (.416, -.573, 1.609)),
        'R': ((-.506, -.137, 1.504), (-.307, -.566, 1.601)),
    },
}


def seated(point):
    x,y,z = point
    return Vector((x,y,z-DROP))


def ease(edge0, edge1, value):
    x = max(0, min(1, (value-edge0)/(edge1-edge0)))
    return x*x*(3-2*x)


def transition(a, b, weight):
    return ((a, 1-weight), (b, weight))


def limb_chain(name):
    chains = {}
    for s, side in [(1,'L'),(-1,'R')]:
        shoulder = seated((s*.400, .018, 2.037))
        elbow, wrist = map(seated, ARM_POSES[name][side])
        palm_direction = Vector((-.08*s, -1, -.035 if name == 'Bima' or name == 'Damar' and s > 0 else -.18)).normalized()
        palm_side = palm_direction.cross(Vector((0,0,1))).normalized()*-s
        palm_up = palm_direction.cross(palm_side).normalized()*s
        hand = wrist + palm_direction*.130
        hip = seated((s*.154, .023, 1.107))
        knee = seated((s*.203, -.538 if name != 'Damar' else -.493, 1.022 if name != 'Arif' else 1.041))
        ankle = Vector((s*.227, knee.y+.086, .176))
        chains[side] = dict(shoulder=shoulder, elbow=elbow, wrist=wrist, hand=hand, palm_direction=palm_direction,
                            palm_side=palm_side, palm_up=palm_up, hip=hip, knee=knee, ankle=ankle)
    return chains


def hand_local(limb, across, length, height):
    return (limb['wrist'] + limb['palm_side']*across +
            limb['palm_direction']*length + limb['palm_up']*height)


def digits(limb):
    for i, name in enumerate(DIGITS):
        across = -.042 + i*.029
        length = [.103, .123, .112, .082][i]
        coords = [hand_local(limb, across, .107, .002),
                  hand_local(limb, across+.004, .145, .001),
                  hand_local(limb, across+.005, .116+length*.73, -.009),
                  hand_local(limb, across+.002, .116+length, -.021)]
        radii = [.020, .017, .015, .008] if i < 3 else [.017, .015, .013, .007]
        yield name, coords, radii
    yield 'Thumb', [hand_local(limb, across, length, height) for across,length,height in [
        (-.035, .045, -.004), (-.074, .079, -.009), (-.087, .110, -.016), (-.086, .137, -.022)
    ]], [.027, .023, .018, .010]


def armature(root, chains):
    data = bpy.data.armatures.new(root.name+' seated skeleton')
    rig = bpy.data.objects.new('BodyRig', data)
    bpy.context.collection.objects.link(rig)
    rig.parent = root
    rig.show_in_front = True
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, head, tail, parent=None):
        b = data.edit_bones.new(name)
        b.head, b.tail = head,tail
        if parent:
            b.parent = data.edit_bones[parent]
        return b

    bone('Hips', seated((0,.026,1.085)), seated((0,.025,1.33)))
    bone('Spine', seated((0,.025,1.33)), seated((0,.024,1.68)), 'Hips')
    bone('Chest', seated((0,.024,1.68)), seated((0,.023,2.063)), 'Spine')
    bone('Neck', seated((0,.023,2.063)), (0,0,HEAD_Z-.43), 'Chest')
    bone('Head', (0,0,HEAD_Z-.43), (0,0,HEAD_Z+.48), 'Neck')
    for side, limb in chains.items():
        def add(name, start, end, parent):
            bone(name+'_'+side,start,end,parent)
        add('Shoulder', seated((0,.031,1.998)), limb['shoulder'], 'Chest')
        add('UpperArm', limb['shoulder'], limb['elbow'], 'Shoulder_'+side)
        add('Forearm', limb['elbow'], limb['wrist'], 'UpperArm_'+side)
        add('Hand', limb['wrist'], limb['hand'], 'Forearm_'+side)
        for name, points, _ in digits(limb):
            add(name, points[0], points[-1], 'Hand_'+side)
        add('Thigh', limb['hip'], limb['knee'], 'Hips')
        add('Shin', limb['knee'], limb['ankle'], 'Thigh_'+side)
        add('Foot', limb['ankle'], limb['ankle']+Vector((0,-.235,-.095)), 'Shin_'+side)
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def bake_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)


def deform(obj, rig, weights):
    """Bind a mesh to the shared armature using normalized, analytic weights."""
    obj.parent = rig
    groups = {}
    for v in obj.data.vertices:
        for name, value in weights(v.co):
            if value < 1e-6:
                continue
            if name not in groups:
                groups[name] = obj.vertex_groups.new(name=name)
            groups[name].add([v.index], value, 'REPLACE')
    mod = obj.modifiers.new('Seated deformation','ARMATURE')
    mod.object = rig
    mod.use_deform_preserve_volume = True


def solid(name):
    return lambda _point: ((name, 1),)


def shirt_weights(position):
    z = position.z + DROP
    if z < 1.55:
        return transition('Hips','Spine', ease(1.12,1.55,z))
    return transition('Spine','Chest', ease(1.55,1.99,z))


def skin_wardrobe(root, rig, palette, config):
    torso = wardrobe(config,root,palette)
    meshes = [obj for obj in descendants(torso) if obj.type == 'MESH']
    for obj in meshes:
        bake_modifiers(obj)
        obj.data.transform(Matrix.Translation((0,0,-DROP)))
        if obj.name.startswith('Neck'):
            weights = lambda p: transition('Chest','Neck', ease(2.081,2.271,p.z+DROP))
        elif obj.name.startswith(('Pack shell','Pack smaller pocket','Badge','ID clasp')):
            weights = solid('Chest')
        else:
            weights = shirt_weights
        deform(obj, rig, weights)
    return meshes


def segment_projection(position, begin, end):
    vector = end-begin
    return (position-begin).dot(vector)/vector.length_squared


def build_arm(rig, limb, side, m):
    shoulder, elbow, wrist = (limb[k] for k in ('shoulder','elbow','wrist'))
    front = (wrist-elbow).normalized()
    sleeve_stop = elbow+front*.108
    joint_axis = ((elbow-shoulder).normalized()+front).normalized()
    clavicle = shoulder + Vector((-.133 if side=='L' else .133, .010, .036))
    upper = 'UpperArm_'+side
    lower = 'Forearm_'+side
    hand = 'Hand_'+side

    def upper_weights(p):
        elbow_side = (p-elbow).dot(joint_axis)
        if elbow_side > -.075:
            return transition(upper, lower, ease(-.075,.085,elbow_side))
        shoulder_weight = ease(-.115,.13,(p-shoulder).dot((elbow-shoulder).normalized()))
        return transition('Chest', upper, shoulder_weight)

    def forearm_weights(p):
        return transition(lower, hand, ease(.79,1.125,segment_projection(p,elbow,wrist)))

    sleeve = strand('Rolled sleeve '+side,[clavicle,shoulder,shoulder.lerp(elbow,.46),
        elbow.lerp(shoulder,.19),elbow-front*.003,sleeve_stop],
        [.082,.149,.133,.105,.099,.096],m['shirt'],rig,[.125,.154,.124,.109,.102,.097],steps=53)
    cuff = strand('Cuff '+side,[elbow+front*.052,elbow+front*.093,elbow+front*.133],
                  [.097,.106,.101],m['trim'],rig,[.100,.110,.104],steps=16)
    forearm = strand('Forearm '+side,[elbow+front*.06, elbow.lerp(wrist,.37), elbow.lerp(wrist,.69),wrist],
                     [.088,.088,.066,.052],m['skin'],rig,[.091,.081,.062,.048],steps=28)
    for ob in (sleeve,cuff):
        deform(ob,rig,upper_weights)
    deform(forearm,rig,forearm_weights)

    def palm_shape(u,v):
        t,p = u*2*pi,v*pi
        return hand_local(limb, .068*sin(p)*cos(t), .075-.095*cos(p), -.043*sin(p)*sin(t))

    palm_geometry = grid(28,26,palm_shape,True)
    palm = mesh('Palm '+side,flip(palm_geometry) if side=='L' else palm_geometry,m['skin'],rig)
    deform(palm, rig, solid(hand))
    finger_meshes = []
    for name,coords,radii in digits(limb):
        finger_geometry = tube(coords,radii,axis=(0,0,1),steps=20)
        finger = mesh(name+' mesh '+side,finger_geometry,m['skin'],rig)
        flex = name+'_'+side

        def finger_weights(p, start=coords[0], end=coords[-1], flex=flex):
            return transition(hand,flex,ease(-.08,.64,segment_projection(p,start,end)))

        deform(finger, rig, finger_weights)
        finger_meshes.append(finger)
    return [sleeve,cuff,forearm,palm,*finger_meshes]


def build_legs(rig, chains, m):
    waistband = loft('Seated trousers waistband',
        [(.828,.218,.138,.028),(.903,.263,.205,.011),(.985,.281,.206,-.004),
         (1.064,.286,.191,.015),(1.154,.282,.172,.023)], m['pants'],rig)
    waistband.data.transform(Matrix.Translation((0,0,-DROP)))
    deform(waistband,rig,solid('Hips'))
    meshes = [waistband]
    for side, limb in chains.items():
        hip,knee,ankle = (limb[k] for k in ('hip','knee','ankle'))
        thigh,shin,foot = (name+'_'+side for name in ('Thigh','Shin','Foot'))
        forwards = (knee-hip).normalized()
        downward = (ankle-knee).normalized()
        hip_start = hip-forwards*.11
        x,y,_ = ankle
        leg = strand('Seated trouser leg '+side,
            [hip_start,hip.lerp(knee,.1),hip.lerp(knee,.53),knee-forwards*.07,knee+downward*.038,
             knee.lerp(ankle,.39),knee.lerp(ankle,.75),ankle],
            [.094,.143,.132,.116,.105,.095,.086,.074],m['pants'],rig,
            [.107,.151,.132,.116,.110,.091,.083,.078],steps=54)
        bisect = (forwards+downward).normalized()

        def leg_weights(p):
            bend = (p-knee).dot(bisect)
            if bend > -.108:
                return transition(thigh,shin,ease(-.108,.105,bend))
            return transition('Hips',thigh,ease(-.13,.13,(p-hip).dot(forwards)))

        deform(leg,rig,leg_weights)
        footwear = [
            orb('Sneaker outsole '+side,(x,y-.085,.064),(.107,.210,.064),rubber,rig),
            orb('Sneaker upper '+side,(x,y-.085,.116),(.101,.204,.09),shoe,rig),
            orb('Sneaker toe cap '+side,(x,y-.221,.114),(.091,.073,.052),shoe,rig),
        ]
        for i in range(3):
            lace_y=y-.123+i*.033
            z=.201+i*.002
            footwear.append(strand('Lace '+side,[(x-.038,lace_y,z-.004),(x,lace_y-.005,z),(x+.036,lace_y,z-.005)],
                                   [.004]*3,stitch,rig,steps=9))
        for ob in footwear:
            deform(ob,rig,solid(foot))
        meshes.extend([leg,*footwear])
    return meshes


def join_skinned(meshes, name):
    """Merge draw calls while keeping separate materials and editable vertex groups."""
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    active = bpy.context.view_layer.objects.active
    active.name = name
    active.data.name = name
    return active


def build_seated_body(c,root,m):
    chains = limb_chain(c['name'])
    rig = armature(root, chains)
    upper_body = skin_wardrobe(root,rig,m,c)
    for side, limb in chains.items():
        upper_body.extend(build_arm(rig,limb,side,m))
    lower_body = build_legs(rig, chains, m)
    join_skinned(upper_body, 'Seated torso and arms')
    join_skinned(lower_body, 'Seated legs and shoes')
    for obj in [o for o in descendants(root) if o.type=='EMPTY' and o!=root][::-1]:
        if not obj.children:
            bpy.data.objects.remove(obj,do_unlink=True)
    return rig


def make_character(c):
    name=c['name']
    palette={key:material(name+' · '+key,c[key],.49 if key=='skin' else .59,.085 if key=='skin' else 0)
             for key in ('skin','blush','lip','hair','shine','iris','shirt','trim','pants','lanyard')}
    palette['lowerlip']=material(name+' · Lower lip',{'Arif':'a3614f','Bima':'c27960','Damar':'a97058'}[name],.48)
    palette['iris_rim']=material(name+' · Limbal ring','302020',.42)
    palette['badge']=material(name+' · ID card','e8ddc7',.64)
    palette['stubble']=material(name+' · Stubble','845642',.84)
    root=group(name)
    root['Face rig']='Shared facial morph targets'
    root['Seat height (m)']=.43
    root.scale=(SCALE,)*3
    rig=build_seated_body(c,root,palette)
    pivot=group('HeadPivot',root,(0,0,HEAD_Z-.43))
    bpy.context.view_layer.update()
    world=pivot.matrix_world.copy()
    pivot.parent=rig
    pivot.parent_type='BONE'
    pivot.parent_bone='Head'
    pivot.matrix_world=world
    head=group('Facial surfaces',pivot,(0,0,.43))
    make_face(c,head,palette)
    hair(c,head,palette)
    if name=='Damar': glasses(head)
    coll=bpy.data.collections.new(name)
    scene.collection.children.link(coll)
    move_to(root,coll)
    return root,pivot

def export_character(root,path):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in descendants(root):
        if obj.type=='MESH' and not obj.data.shape_keys:
            for mod in [modifier for modifier in obj.modifiers if modifier.type != 'ARMATURE']:
                bpy.context.view_layer.objects.active=obj
                bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_format='GLB',
                             export_animations=False,export_morph=True,export_morph_normal=True,
                             export_extras=True,export_texcoords=False,export_skins=True,export_all_influences=False)

def drivers(root,preset):
    for k in KEYS:
        root[k]=PRESETS[preset].get(k,0.0)
        root.id_properties_ui(k).update(min=0,max=1,soft_min=0,soft_max=1)
    for obj in descendants(root):
        if obj.type!='MESH' or not obj.data.shape_keys: continue
        for block in list(obj.data.shape_keys.key_blocks)[1:]:
            drv=block.driver_add('value').driver
            drv.type='AVERAGE'
            var=drv.variables.new()
            var.name='weight'
            var.type='SINGLE_PROP'
            var.targets[0].id=root
            var.targets[0].data_path='["'+block.name+'"]'
    root.update_tag()

def track(obj,pos):
    obj.rotation_euler=(Vector(pos)-obj.location).to_track_quat('-Z','Y').to_euler()

def light(name,loc,target,power,tint,size):
    data=bpy.data.lights.new(name,'AREA')
    data.energy=power
    data.color=tint
    data.shape='DISK'
    data.size=size
    ob=bpy.data.objects.new(name,data)
    stage.objects.link(ob)
    ob.location=loc
    track(ob,target)

roots=[]
for c in variants:
    root,pivot=make_character(c)
    export_character(root,OUT/(c['id']+'.glb'))
    roots.append((root,pivot,c))

stage=bpy.data.collections.new('Studio')
scene.collection.children.link(stage)
floor=mesh('Studio cyclorama',([(-200,-200,0),(200,-200,0),(200,200,0),(-200,200,0)],[(0,1,2,3)]),material('Backdrop · Warm sand','756153',.83),None)
move_to(floor,stage)
floor.location.z=.003
scene.world=bpy.data.worlds.new('Studio world')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.30,.25,.23,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.32
light('Warm softbox',(-3,-4,5),(0,0,1.15),505,(1,.80,.64),4)
light('Cool bounce',(3,-2,3),(0,0,1.10),290,(.61,.77,1),3.7)
light('Rim',(1,2,4),(0,0,1.22),780,(1,.72,.44),3)
light('Eye fill',(0,-4,1.6),(0,0,1.40),38,(1,.92,.82),2.2)
camera=bpy.data.objects.new('Studio camera',bpy.data.cameras.new('Studio camera'))
stage.objects.link(camera)
scene.camera=camera
camera.data.type='ORTHO'
scene.render.engine='CYCLES'
scene.cycles.samples=28
scene.cycles.use_denoising=False
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'

def preview_stool(index):
    colors = ('235e80', '44766d', '843c31')
    mat = material('Preview stool '+str(index+1), colors[index], .58)
    stool = group('Preview stool '+str(index+1))
    move_to(stool,stage)
    for center, size in [((0,.02,.406),(.39,.34,.047)), *[
        ((x,y,.193),(.049,.051,.39)) for x in (-.146,.146) for y in (-.103,.143)
    ]]:
        bpy.ops.mesh.primitive_cube_add(size=1)
        cube=bpy.context.object
        cube.location=center
        cube.dimensions=size
        cube.parent=stool
        cube.data.materials.append(mat)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bevel=cube.modifiers.new('Molded edges','BEVEL')
        bevel.width=.019
        bevel.segments=3
        move_to(cube,stage)
    return stool


stools=[preview_stool(i) for i in range(len(roots))] if args.blend or args.render else []


def arrange(close):
    for i,(root,pivot,c) in enumerate(roots):
        root.location.x=(i-1)*(.62 if close else .82)
        root.rotation_euler.z=math.radians([15,0,-14][i])
        if stools:
            stools[i].location.x=root.location.x
            stools[i].rotation_euler.z=root.rotation_euler.z
        head = pivot.parent.pose.bones['Head']
        head.rotation_mode = 'XYZ'
        head.rotation_euler.x = math.radians([4,-2,1][i])
        head.rotation_euler.z = math.radians([-5,2,2][i])
    camera.location=(0,-7,1.77 if close else 2.0)
    track(camera,(0,0,1.36 if close else .92))
    camera.data.ortho_scale=1.89 if close else 2.62
    scene.render.resolution_x=1400
    scene.render.resolution_y=720 if close else 1160

for root,pivot,c in roots:
    drivers(root,c['preset'])

arrange(False)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
roots[1][0].select_set(True)
bpy.context.view_layer.objects.active=roots[1][0]
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.color_type='MATERIAL'
            area.spaces.active.overlay.show_overlays=False
        if area.type=='PROPERTIES':
            area.spaces.active.context='OBJECT'
bpy.context.preferences.filepaths.save_version=0
if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Karakter.blend'),compress=True)
if args.render:
    scene.render.filepath=str(OUT/'full-body.png')
    bpy.ops.render.render(write_still=True)
    arrange(True)
    scene.render.filepath=str(OUT/'ekspresi.png')
    bpy.ops.render.render(write_still=True)
