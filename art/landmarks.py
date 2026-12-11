"""Harbor, saltworks, quarry and navigation landmarks for the playable archipelago."""
from meshkit import *

def masonry(p,x,y,z,r,h,rows=3,n=16):
    rng=random.Random(71)
    colors=["#B7A789","#CCB999","#CEC3A8","#ABA18B","#D7C5A4"]
    p.lathe((x,y),[(z,r*.976),(z+h,r*.976)],"#857F70",n*2)
    for l in range(rows):
        bottom=z+l*h/rows+.017; top=z+(l+1)*h/rows-.017
        for k in range(n):
            a=TAU*(k+(l%2)*.5)/n+.007; b=a+TAU/n-.014
            arc=[a,(a+b)*.5,b]
            verts=[(x+rr*cos(t),y+rr*sin(t),zz) for zz in (bottom,top) for rr in (r*.955,r) for t in arc]
            p.solid(verts,[(3,4,10,9),(4,5,11,10),(6,9,10,7),(7,10,11,8),(0,3,9,6),(2,8,11,5)],rng.choice(colors))

def window(p,x,y,z,w=1,h=1.24):
    p.box((x,y,z),(w+.20,.16,h+.18),DARKWOOD,.035)
    p.kind="Light"
    p.box((x,y-.085,z),(w-.10,.05,h-.10),"#F4C583",.018)
    p.kind="Painted"
    for s in (-1,1):
        p.box((x+s*(w*.55+.13),y-.04,z),(.24,.13,h+.13),TEAL,.025)
        for j in range(4): p.box((x+s*(w*.55+.13),y-.12,z+(j-1.5)*h*.20),(.2,.04,.035),"#82A69A",.009)
    p.box((x,y-.14,z),(.065,.07,h),DARKWOOD,.012)
    p.box((x,y-.14,z+.06),(w,.07,.065),DARKWOOD,.012)
    p.box((x,y-.11,z-h*.53),(w+.22,.35,.11),STONE,.025)

def bell_shape(p,x,y,z,size):
    profile=[(0,1),(.08,1.04),(.17,.99),(.25,.87),(.46,.70),(.85,.60),(1.13,.54),(1.23,.37),(1.28,.19)]
    p.kind="Metal"
    p.lathe((x,y),[(z+h*size,r*size) for h,r in profile],"#8B9572",32)
    for h,r in [(.11,1.02),(.31,.84),(.92,.60),(1.12,.55)]:
        p.hoop((x,y,z+h*size),r*size,.026*size,BRASS)
    p.egg((x,y,z+.04*size),(.15*size,.15*size,.23*size),DARKWOOD)
    p.hoop((x,y,z+1.4*size),.18*size,.043*size,COPPER,"Y")
    p.kind="Painted"

def beacon(a):
    p=a.part()
    masonry(p,0,0,-.65,2.78,1.34,3,18)
    p.lathe((0,0),[(.52,2.43),(.73,2.49),(.88,2.32),(1.08,1.73),(4.6,1.37),(6.05,1.23)],"#E4CEA7",32)
    for z,r in [(1.12,1.76),(3.45,1.57),(5.36,1.34)]:
        p.lathe((0,0),[(z,r),(z+.075,r+.04),(z+.14,r)],"#AB987B",32)
    p.lathe((0,0),[(3.52,1.56),(4.27,1.44)],TEAL,32)
    for z,r in [(3.55,1.58),(4.25,1.48)]: p.hoop((0,0,z),r,.034,"#88B1A3")
    for j in range(5):
        z=.22+j*.14; p.box((0,-2.83+j*.24,z),(1.86,.47,z*1.5+.1),STONE,.07)
    p.box((0,-1.73,1.67),(1.02,.28,1.75),DARKWOOD,.08)
    for k in range(5):p.box(((k-2)*.17,-1.90,1.58),(.14,.07,1.42),WOOD,.025)
    p.rod((-.6,-1.86,2.55),(.6,-1.86,2.55),.13,.13,STONE)
    window(p,0,-1.36,4.73,.48,.78)
    p.lathe((0,0),[(5.92,1.23),(6.16,1.61),(6.31,1.99),(6.47,1.99)],IRON,32)
    p.kind="Metal"
    for k in range(20):
        u=k*TAU/20; x,y=1.84*cos(u),1.84*sin(u)
        p.rod((x,y,6.46),(x,y,7.12),.035,.035,BRASS)
    for z in (6.72,7.12):p.hoop((0,0,z),1.84,.045,BRASS)
    p.lathe((0,0),[(6.45,1.12),(6.68,1.20),(6.80,1.03)],COPPER)
    for k in range(10):
        u=k*TAU/10;x,y=cos(u)*1.04,sin(u)*1.04
        p.rod((x,y,6.7),(x,y,8.24),.065,.065,INK)
    lens=a.part("Lens",(0,0,7.49));lens.kind="Light"
    lens.egg((0,0,0),(.54,.54,.69),EMBER,24,11)
    lens.kind="Metal"
    for z in (-.39,-.19,.02,.23,.42):lens.hoop((0,0,z),.58-.20*abs(z),.04,BRASS)
    for k in range(3):
        u=k*TAU/3
        lens.box((.78*cos(u),.78*sin(u),0),(.30,.14,1.19),COPPER,.055,u+pi/2)
    wheel(lens,"Lantern")
    p.lathe((0,0),[(8.17,1.08),(8.27,1.53),(8.39,1.49),(8.52,1.24),(8.9,.93),(9.2,.48),(9.28,.22)],"#4A928A",32)
    for k in range(10):
        u=k*TAU/10
        p.tube([(r*cos(u),r*sin(u),z) for r,z in [(1.46,8.36),(1.20,8.55),(.91,8.92),(.23,9.27)]],.023,BRASS)
    p.rod((0,0,9.2),(0,0,10.13),.067,.018,BRASS)
    p.solid([(0,0,9.81),(.76,0,9.61),(0,0,9.50)],[(0,1,2)],"#DB9167")

def cottage(a):
    p=a.part()
    p.box((0,0,.05),(4.7,3.65,.75),STONE,.16)
    p.box((0,0,1.48),(4.35,3.30,2.50),"#EDD5A6",.095)
    for x in (-2.06,-.63,2.06):
        p.box((x,-1.69,1.48),(.17,.15,2.52),WOOD,.025)
    for z in (.49,2.53):p.box((0,-1.69,z),(4.31,.16,.15),WOOD,.022)
    p.solid([(-2.15,-1.63,2.68),(2.15,-1.63,2.68),(0,-1.63,4.19),
             (-2.15,1.63,2.68),(2.15,1.63,2.68),(0,1.63,4.19)],[(0,1,2),(3,5,4),(0,2,5,3),(1,4,5,2)],"#E9CCA0")
    rng=random.Random(183)
    tiles=["#397B77","#4C8B81","#477D76","#528D83","#5B9383","#437E7C"]
    for s in (-1,1):
        p.solid([(s*.02,-1.99,4.34),(s*2.5,-1.99,2.62),(s*2.5,1.99,2.62),(s*.02,1.99,4.34)],[(0,1,2,3)],DARKWOOD)
        for row in range(6):
            u0=row*.405;u1=min(2.57,u0+.5); y0=-2.04
            for j in range(9):
                v0=max(-2.04,y0+(j-(row%2)*.45)*.51);v1=min(2.04,y0+(j+1-(row%2)*.45)*.51-.018)
                if v1<=v0:continue
                h0=4.42-u0*.688;h1=4.42-u1*.688+.067
                coords=[(s*u0,v0,h0),(s*u1,v0,h1),(s*(u1+.055),(v0+v1)/2,h1-.02),(s*u1,v1,h1),(s*u0,v1,h0)]
                p.solid(coords+[(x,y,z-.09) for x,y,z in coords],[(0,1,2,3,4),(1,6,7,2),(2,7,8,3),(0,5,6,1)],rng.choice(tiles))
    p.rod((0,-2.06,4.38),(0,2.05,4.38),.115,.115,BRASS,12)
    p.box((1.36,.68,3.78),(.64,.69,1.8),"#A67E65",.055)
    p.box((1.36,.68,4.68),(.77,.81,.16),STONE,.035)
    for j in range(4):p.box((1.36,.68,3.73+j*.22),(.66,.71,.036),STONE,.01)
    window(p,1,-1.72,1.52,.93,.95)
    p.box((-1.36,-1.74,1.30),(1.02,.17,1.83),TEAL,.055)
    for j in range(3):p.box((-1.36,-1.84,.72+j*.54),(.84,.05,.065),DARKWOOD,.015)
    p.box((-1.35,-1.98,.24),(1.66,.86,.25),STONE,.07)
    p.egg((-1.02,-1.89,1.34),(.06,.06,.06),BRASS)
    for x in (-1.98,-.73):p.rod((x,-1.69,2.64),(x,-2.36,2.39),.048,.045,WOOD)
    p.cloth(lambda u,v:(-2.05+1.43*u,-1.63-.85*v,2.67-.32*v+.055*cos(u*5*pi)),10,3,"#D99766")
    for side in (-1,1):
        wall=side*2.20
        for y in (-1.45,1.45):p.box((wall,y,1.50),(.11,.19,2.43),WOOD,.02)
        p.rod((wall,-1.36,.48),(wall,-.48,1.15),.063,.055,PLANK,6)
        p.box((wall,.23,1.53),(.13,1.04,1.17),DARKWOOD,.04)
        p.kind="Light";p.box((wall+side*.08,.23,1.53),(.055,.82,.95),"#EAC18C",.023);p.kind="Painted"
        for y in (-.36,.82):
            p.box((wall+side*.09,y,1.54),(.13,.20,1.21),TEAL,.03)
            for k in range(4):p.box((wall+side*.164,y,1.15+k*.24),(.025,.17,.03),"#82A69A",.006)
        p.box((wall+side*.14,.23,1.51),(.035,.86,.056),WOOD,.012)
        p.box((wall+side*.14,.23,1.51),(.035,.059,.99),WOOD,.012)
        p.box((wall+side*.10,.23,.94),(.33,1.23,.105),STONE,.028)
        p.box((side*2.47,0,2.62),(.14,4.09,.14),COPPER,.025)
        p.tube([(side*2.47,1.66,2.62),(side*2.31,1.66,2.31),(side*2.31,1.66,.54),(side*2.58,1.66,.35)],.054,COPPER,8)

def barrel(p,x,y,z,s=1):
    p.lathe((x,y),[(z,.39*s),(z+.12*s,.46*s),(z+.54*s,.51*s),(z+.96*s,.47*s),(z+1.05*s,.41*s)],PLANK,14,False)
    for h in (.13,.84):p.lathe((x,y),[(z+h*s,.48*s),(z+(h+.08)*s,.49*s)],IRON,14)
    for j in range(6):
        ang=j*TAU/6; p.rod((x+.47*s*cos(ang),y+.47*s*sin(ang),z+.2*s),(x+.49*s*cos(ang),y+.49*s*sin(ang),z+.82*s),.012*s,.012*s,DARKWOOD,4)

def market(a):
    p=a.part()
    for x in (-1.65,1.65):
        for y in (-.95,.95):p.rod((x,y,-.2),(x,y,2.66 if y>0 else 2.30),.088,.068,WOOD)
    for j in range(6):
        p.cloth(lambda u,v,j=j:(-1.93+(j+u)*.64,-1.19+2.39*v,2.39+.45*v+.1*sin(pi*v)-.11*sin(pi*(j+u)/6)),
                3,6,"#CC7957" if j%2 else CLOTH)
    p.box((0,-.42,.93),(3.5,1,.17),PLANK,.06)
    for x in (-1.49,1.49):p.box((x,-.38,.43),(.17,.68,.85),WOOD)
    for j in range(5):
        p.egg((-.99+j*.44,-.49,1.15),(.20,.33,.12),"#8AAB9D",10,5)
    barrel(p,-2.02,.83,0,.92);barrel(p,1.36,1.26,0,.77)
    for j in range(3):p.hoop((-.9,.85,.07+j*.08),.48-j*.025,.045,"#BAA16E",n=18)

def skiff(a):
    p=a.part(); n=13; rows=[]
    for j in range(n):
        t=j/(n-1); y=(t-.5)*6.4; w=.055+1.05*sin(pi*t)**.7; bow=abs(2*t-1)**2
        rows.append([(-w,y,.82+.36*bow),(-w*.75,y,.42+.22*bow),(-w*.23,y,.08+.21*bow),
                     (w*.23,y,.08+.21*bow),(w*.75,y,.42+.22*bow),(w,y,.82+.36*bow)])
    for k in range(5):
        pts=[row[k:k+2] for row in rows]
        p.solid([v for pair in pts for v in pair],[(j*2,j*2+2,j*2+3,j*2+1) for j in range(n-1)], [TEAL,WOOD,DARKWOOD,WOOD,TEAL][k])
    for edge in (0,5):p.tube([row[edge] for row in rows],.066,PLANK)
    for y in (-1.3,-.35,.8,1.6):p.box((0,y,.58),(1.42,.28,.09),PLANK,.027)
    p.rod((0,.21,.29),(0,.21,4.82),.085,.035,WOOD)
    p.rod((0,.17,4.58),(0,-2.02,3.3),.046,.032,WOOD)
    p.cloth(lambda u,v:(.13+.41*sin(pi*u)*sin(pi*v),.15-2.1*u*(1-.58*v),1.3+u*.10+v*(3.18-1.07*u)),9,8,CLOTH)
    for u in (.24,.50,.76):
        for j in range(8):
            def seam(v):return (.144+.41*sin(pi*u)*sin(pi*v),.15-2.1*u*(1-.58*v),1.30+u*.10+v*(3.18-1.07*u))
            p.rod(seam(j/8),seam((j+1)/8),.009,.009,"#BEAC8A",4)
    p.tube([(0,-2.96,1.03),(0,.21,4.77),(0,2.95,1.03)],.018,DARKWOOD)
    p.solid([(0,.21,4.8),(.68,.29,4.64),(0,.21,4.50)],[(0,1,2)],"#CE8160")

def mill(a):
    p=a.part();masonry(p,0,0,-.52,2.34,1.06,3)
    p.lathe((0,0),[(.48,2.03),(1.2,1.97),(4.6,1.52),(5.36,1.43)],"#E5D3A9",28)
    p.lathe((0,0),[(5.24,1.52),(5.39,1.83),(5.66,1.68),(6.27,1.05),(6.60,.25)],TEAL,24)
    for z,r in [(1.04,2.02),(4.31,1.59),(5.40,1.84)]:p.hoop((0,0,z),r,.043,COPPER,n=32)
    for k in range(10):
        u=k*TAU/10
        p.tube([(r*cos(u),r*sin(u),z) for z,r in [(5.42,1.83),(5.67,1.69),(6.28,1.06),(6.61,.25)]],.025,"#81A395",5)
    p.lathe((0,0),[(6.56,.30),(6.68,.22),(6.79,.06)],BRASS,12)
    p.box((0,-1.99,1.21),(.92,.19,1.73),WOOD,.07)
    for s in (-1,1):p.box((s*.54,-2.0,1.25),(.14,.24,1.88),STONE,.025)
    p.box((0,-2,2.21),(1.20,.26,.14),STONE,.025)
    for j in range(4):p.box(((j-1.5)*.20,-2.102,1.21),(.17,.045,1.58),PLANK,.018)
    p.box((0,-2.16,.33),(1.55,.79,.24),STONE,.055)
    window(p,.72,-1.54,3.52,.46,.68)
    sails=a.part("Sails",(0,-1.78,4.69));sails.kind="Metal"
    sails.rod((0,.22,0),(0,-.42,0),.32,.24,BRASS,16);sails.kind="Painted"
    for k in range(4):
        ang=.28+k*pi/2
        def pt(r,d,y=0):return (cos(ang)*r-sin(ang)*d,y,sin(ang)*r+cos(ang)*d)
        sails.rod(pt(.12,0),pt(3.95,0),.095,.048,WOOD)
        sails.cloth(lambda u,v:pt(.87+2.94*u,.04+(.31+.70*u)*v,-.028-.1*sin(pi*u)*sin(pi*v)),8,3,CLOTH)
        for j in range(7):
            u=j/6;sails.rod(pt(.87+u*2.94,0,-.151),pt(.87+u*2.94,.36+u*.7,-.151),.031,.028,PLANK,6)
        for v in (.52,1):
            sails.rod(pt(.87,.36*v,-.158),pt(3.81,1.06*v,-.158),.032,.027,WOOD,6)
        sails.rod(pt(1.11,.32,-.17),pt(3.57,.06,-.17),.015,.015,"#B69365",5)
    wheel(sails,"Windmill",1)

def belfry(a):
    p=a.part()
    for s in (-1,1):
        masonry(p,s*2.5,0,-.42,.92,.90,3,10)
        p.box((s*2.5,0,2.57),(.55,.78,4.6),WOOD,.08)
        for h in (.85,3.88):p.box((s*2.5,0,h),(.65,.85,.19),IRON,.03)
        p.rod((s*2.5,0,3.02),(s*1.12,0,4.73),.18,.17,DARKWOOD)
    p.box((0,0,4.82),(6.35,.81,.46),PLANK,.08)
    bell_shape(p,0,0,1.77,1.83)
    for j in range(4):p.rod((2.17,-.26,.18+j*1.05),(2.79,-.26,.18+j*1.05),.07,.07,BRASS)

def pump(a):
    p=a.part()
    for j in range(3):
        x=(j-1)*2
        p.box((x,0,-.06),(2.04,3.33,.36),STONE,.08)
        p.box((x,0,.14),(1.79,3.0,.09),["#D2968E","#E7BEB1","#CE8D8B"][j],.045)
        for y in (-1.38,1.38):p.box((x,y,.23),(1.85,.07,.12),PLANK)
    for s in (-1,1):p.rod((s*.68,-1.81,-.2),(s*.68,-1.81,1.76),.11,.09,WOOD)
    p.box((0,-1.81,1.72),(1.7,.24,.24),DARKWOOD)
    p.hoop((0,-1.96,1.39),.43,.055,BRASS,"Y")
    for k in range(4):
        a=k*pi/2;p.rod((0,-1.96,1.39),(.4*cos(a),-1.96,1.39+.4*sin(a)),.03,.03,IRON)

def kiln(a):
    p=a.part();masonry(p,0,0,-.5,2.1,1.08,3)
    p.lathe((0,0),[(.39,1.99),(1.56,1.92),(2.64,1.54),(3.3,1.1),(3.55,.68),(5.67,.58)],"#A96850",24)
    for z,r in [(.75,1.99),(1.85,1.86),(3.24,1.19),(4.62,.66),(5.58,.69)]:
        p.lathe((0,0),[(z,r),(z+.14,r)],IRON,24)
    p.box((0,-1.83,1.08),(1.98,.50,1.56),DARKWOOD,.14)
    p.kind="Light";p.box((0,-2.10,1.08),(1.64,.08,1.20),"#FF9252",.15);p.kind="Metal"
    for k in range(6):p.rod(((k-2.5)*.23,-2.17,.46),((k-2.5)*.23,-2.17,1.69),.048,.048,IRON)
    p.tube([(1.63,0,1.93),(2.76,0,1.93),(2.76,.93,1.93),(2.76,.93,3.51)],.25,COPPER,12)
    p.lathe((2.76,.93),[(3.4,.34),(3.62,.37)],BRASS)

def orrery(a):
    p=a.part();masonry(p,0,0,-.44,2.8,.99,3,18)
    for z,r in [(.43,2.34),(.64,1.86),(.87,1.1)]:
        p.lathe((0,0),[(z,r),(z+.17,r),(z+.24,r-.13)],"#9CABA0",24)
    p.lathe((0,0),[(1.04,.86),(1.20,.73),(2.20,.38),(2.4,.68)],STONE)
    p.kind="Metal"
    p.hoop((0,0,3.47),2.06,.112,BRASS,"Y",48)
    for k in range(24):
        u=k*TAU/24;p.rod((cos(u)*1.93,-.03,3.47+sin(u)*1.93),(cos(u)*2.1,-.03,3.47+sin(u)*2.1),.033,.023,COPPER,6)
    mech=a.part("Gimbal",(0,0,3.47));mech.kind="Metal"
    mech.hoop((0,0,0),1.60,.075,"#72A99A","X",36)
    mech.hoop((0,0,0),1.27,.058,COPPER,"Z",36)
    mech.kind="Light";mech.egg((0,0,0),(.53,.53,.74),SEA,10,6,False)
    mech.egg((1.26,0,0),(.17,.17,.17),EMBER)
    wheel(mech,"Sidereal")

def lantern(a):
    p=a.part()
    p.lathe((0,0),[(-.25,.37),(.12,.4),(.19,.31),(.6,.26)],STONE,10)
    p.rod((0,0,.53),(0,0,2.32),.107,.073,WOOD)
    p.kind="Metal";p.rod((-.12,0,2.24),(.72,0,2.57),.066,.046,BRASS)
    p.rod((.61,0,2.52),(.61,0,2.21),.021,.021,IRON)
    p.lathe((.61,0),[(2.14,.12),(2.06,.25),(2.0,.25)],TEAL,8)
    p.kind="Light";p.egg((.61,0,1.82),(.17,.17,.26),EMBER,8,6,False)
    p.kind="Metal";p.lathe((.61,0),[(1.51,.11),(1.59,.21)],BRASS,8)
    for k in range(4):
        u=k*pi/2;p.rod((.61+.16*cos(u),.16*sin(u),1.59),(.61+.20*cos(u),.20*sin(u),2.04),.02,.02,IRON,5)

def cargo(a):
    p=a.part();barrel(p,-.59,0,0,1.05);barrel(p,-.18,.72,0,.74)
    for x,y,z,s in [(.58,.05,.38,.83),(.81,.64,.31,.70),(.61,.12,1.03,.53)]:
        p.box((x,y,z),(s,s*.85,s*.86),WOOD,.04)
        for u in (-.35,.35):
            p.box((x+u*s,y,z),(s*.085,s*.90,s*.93),PLANK,.018)
        p.rod((x-s*.38,y-s*.44,z-s*.34),(x+s*.38,y-s*.44,z+s*.34),.043,.043,PLANK,5)
    for j in range(3):p.hoop((-.26,-.74,.04+j*.066),.36-j*.02,.041,"#CDB183",n=18)

def crane(a):
    p=a.part();masonry(p,0,0,-.4,1.05,.73,2,12)
    p.box((0,0,1.89),(.42,.53,3.3),WOOD,.08)
    p.rod((-.45,0,2.97),(2.79,0,4.25),.17,.12,PLANK)
    p.rod((0,0,1.74),(1.65,0,3.79),.12,.10,DARKWOOD)
    p.hoop((2.62,0,4.08),.26,.064,IRON,"Y")
    p.rod((2.77,0,4.1),(2.77,0,1.54),.035,.035,"#B59A70")
    p.box((2.77,0,.98),(.88,.73,.65),PLANK)
    for x in (2.43,3.11):p.rod((2.77,0,1.55),(x,0,1.27),.033,.033,DARKWOOD)
    p.hoop((0,-.37,1.57),.49,.077,BRASS,"Y")
    for k in range(6):
        u=k*pi/3;p.rod((0,-.37,1.57),(.47*cos(u),-.37,1.57+.47*sin(u)),.034,.034,IRON)

def nets(a):
    p=a.part()
    for x in (-2,2):
        p.rod((x,0,-.24),(x,.10,2.53),.13,.10,WOOD)
        p.rod((x,-.79,-.05),(x,0,1.48),.079,.065,PLANK)
    p.rod((-2.19,.1,2.4),(2.19,.1,2.4),.10,.087,WOOD)
    def pt(u,v):
        return (-1.89+3.78*u,.10-.30*sin(pi*u)*sin(pi*v),2.35-1.42*v-.27*sin(pi*u))
    for j in range(11):
        u=j/10
        p.tube([pt(u,k/4) for k in range(5)],.014,"#BAAA85",4)
    for j in range(6):
        p.tube([pt(k/10,j/5) for k in range(11)],.016,"#A59672",4)
    for k in range(7):
        x,y,z=pt((k+.5)/7,.77)
        p.egg((x,y-.04,z-.22),(.083,.06,.225),"#81A69C",9,5,tilt=.12)
        p.solid([(x,y-.06,z-.38),(x-.11,y-.06,z-.55),(x+.09,y-.06,z-.52)],[(0,1,2)],TEAL)
    for x in (-1.62,.90,1.44):
        p.egg((x,-.13,2.25),(.095,.092,.12),"#C69B64",9,5)
    barrel(p,2.29,.23,0,.77)

def minecart(a):
    p=a.part()
    for x in (-.85,.85):
        p.box((x,0,.1),(.10,3.85,.16),IRON,.02)
    for y in (-1.45,-.63,.18,1.02,1.69):p.box((0,y,.01),(2.08,.28,.15),WOOD,.03)
    for y in (-.72,.72):
        p.rod((-.92,y,.52),(.92,y,.52),.07,.07,IRON)
        for s in (-1,1):
            p.hoop((s*.84,y,.51),.29,.08,IRON,"X",16)
            for j in range(4):
                u=j*pi/2;p.rod((s*.84,y,.51),(s*.84,y+.26*cos(u),.51+.26*sin(u)),.027,.025,COPPER,5)
    for j in range(4):
        w=.76+.096*j;d=1.08+.086*j
        for s in (-1,1):
            p.box((s*w,0,.76+j*.20),(.13,2*d,.19),[WOOD,PLANK,DARKWOOD,WOOD][j],.023)
            p.box((0,s*d,.76+j*.20),(2*w,.12,.19),[WOOD,PLANK,DARKWOOD,WOOD][j],.023)
    rng=random.Random(72)
    for j in range(25):
        x=rng.uniform(-.83,.83);y=rng.uniform(-1.04,1.04)
        p.egg((x,y,1.31+.23*(1-abs(x))+.07*rng.random()),(.23,.27,.22),rng.choice(["#607177","#A58C72","#78827B"]),7,4,False)

def logpile(a):
    p=a.part()
    for j,(x,z) in enumerate([(-.76,.31),(-.14,.32),(.49,.31),(1.1,.3),(-.47,.80),(.18,.77),(.83,.79),(-.12,1.29),(.49,1.27)]):
        y=(j%3)*.13;l=1.55+((j*7)%5)*.095
        p.rod((x,-l+y,z),(x,l+y,z),.313,.283,["#735543","#86684B","#756845"][j%3],12)
        p.rod((x,-l+y,z),(x,-l+y-.026,z),.267,.258,"#C3A476",12)
        p.hoop((x,-l+y-.035,z),.17,.014,"#987953","Y",14,5)
    for y in (-.94,.97):p.tube([(-1.07,y,.25),(-.50,y,1.23),(.15,y,1.61),(.78,y,1.3),(1.38,y,.25)],.032,"#C0A575",5)
