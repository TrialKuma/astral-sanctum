"""Coastal vegetation and articulated hunters. All shapes are authored in metres."""
from meshkit import *

def pine(a, broad=False):
    p=a.part(); rng=random.Random(31 if broad else 67)
    trunk=[(0,0,-.35),(.08,-.09,.68),(-.22,.03,1.66),(.12,.07,2.57),(.48,.13,3.40),(.61,.13,4.14)]
    for j,(low,high) in enumerate(zip(trunk,trunk[1:])):
        p.rod(low,high,.34-j*.057,.27-j*.053,"#73614E",10)
    for k in range(5):
        u=k*TAU/5+.3
        p.rod((.05,0,.33),(.81*cos(u),.81*sin(u),-.03),.15,.034,"#887451")
    if broad:
        # Wind shears the crown into three broad, asymmetrical tiers. Leaf sprays
        # break the silhouette and pick up light on the upper edges of the canopy.
        for j,(cx,cy,z,r) in enumerate([(-1.16,.21,2.28,1.30),(.62,-1.02,2.69,1.27),(1.3,.70,3.05,1.36),
                                           (-.33,.86,3.34,1.08),(.37,-.05,3.97,1.18)]):
            p.rod((-.14,0,1.24+j*.31),(cx*.65,cy*.65,z-.52),.18-j*.014,.10,"#74614B")
            p.rod((cx*.65,cy*.65,z-.52),(cx,cy,z+.06),.10,.045,"#9E8253")
            sides=14
            for l in range(3):
                ang=j*1.48+l*2.05;ox=cx+cos(ang)*.46*r;oy=cy+sin(ang)*.41*r
                bumps=[rng.uniform(.80,1.14) for _ in range(sides)]
                rows=[]
                for h,rad in [(-.21,.39),(-.09,.9),(.16,1),(.39,.7),(.52,.25)]:
                    rows.append([(ox+r*rad*bumps[k]*cos(k*TAU/sides),oy+r*.8*rad*bumps[k]*sin(k*TAU/sides),
                                z+h+.10*sin(k*1.75+ang)) for k in range(sides)])
                p.rings(rows,["#628657","#73985D","#7CA367","#5B885F"][(j+l)%4],True,shade=True)
                for k in range(19):
                    u=rng.random()*TAU;d=r*rng.uniform(.31,.96)
                    x=ox+d*cos(u);y=oy+d*.82*sin(u);h=z+.45-.23*d/r+rng.uniform(-.04,.04)
                    for side in (-1,1):
                        v=u+side*.69;length=rng.uniform(.16,.27);w=length*.39
                        vtx=[(x,y,h),(x+length*.53*cos(v)-w*sin(v),y+length*.53*sin(v)+w*cos(v),h+.065),
                             (x+length*cos(v),y+length*sin(v),h+.048),(x+length*.53*cos(v)+w*sin(v),y+length*.53*sin(v)-w*cos(v),h+.013)]
                        p.solid(vtx,[(0,1,2,3)],rng.choice(["#A4B777","#91AC6D","#87A46A","#708F56"]))
        return
    def frond(x,y,z,ang,length,width,tint,drop):
        outline=[(0,0,0),(.30,.63,.11),(.19,.83,-.02),(.53,.66,.09),(.42,.86,-.03),
                 (.73,.43,.04),(.66,.56,-.025),(1,0,-.04),(.70,-.49,.0),(.74,-.39,.03),
                 (.45,-.82,-.02),(.55,-.65,.08),(.21,-.77,-.04),(.32,-.55,.10)]
        def vertex(t,s,h):
            return (x+cos(ang)*length*t-sin(ang)*width*s,y+sin(ang)*length*t+cos(ang)*width*s,
                    z+h+drop*t+.22*sin(pi*t))
        vs=[vertex(t,s,h) for t,s,h in outline]+[vertex(.43,0,.24)]
        p.solid(vs,[(14,(k+1)%14,k) for k in range(14)],tint,shades=[.88+.12*(k%4)/3 for k in range(14)])
    greens=["#386D60","#427F69","#508C70","#639977","#75A17B"]
    for tier,(count,reach,z) in enumerate([(7,1.94,1.89),(7,1.65,2.63),(6,1.38,3.34),(6,1.03,4.01),(5,.65,4.53)]):
        tx=.08+tier*.105
        for k in range(count):
            u=k*TAU/count+tier*.68+rng.uniform(-.13,.13);l=reach*rng.uniform(.84,1.1)
            ox=tx+cos(u)*.20;oy=.11+sin(u)*.20;h=z+rng.uniform(-.14,.13)
            tip=(ox+l*.9*cos(u),oy+l*.9*sin(u),h-.16)
            p.rod((tx,.11,h-.33),tip,.087-.009*tier,.019,"#927759",6)
            frond(ox,oy,h,u,l,.56*l,greens[(tier+k//4)%5],-.31)
            for side in (-1,1):
                frond(ox+l*.32*cos(u),oy+l*.32*sin(u),h-.03,u+side*.55,l*.73,l*.26,greens[min(4,tier//2+k%2+1)],-.24)
    for k in range(5):frond(.51,.1,4.85,k*TAU/5,.54,.25,greens[3],-.42)

def crag(a):
    p=a.part();rng=random.Random(72)
    for x,y,r,h in [(0,0,1.13,1.55),(.94,.19,.71,1.01),(-.67,-.49,.58,.75)]:
        n=9; distortion=[rng.uniform(.82,1.14) for _ in range(n)]
        rows=[]
        for z,s,ox in [(-.42,.77,-.12),(.12,.99,-.1),(.42,1,.04),(.72,.83,.2),(.99,.58,.24)]:
            rows.append([(x+ox*r+cos(k*TAU/n)*r*s*distortion[k],y+sin(k*TAU/n)*r*s*.81*distortion[k],h*z+.08*sin(k+1)) for k in range(n)])
        for j,col in enumerate(["#687A77","#889894","#A2A99A","#9EAA89"]):
            p.rings(rows[j:j+2],col,False,cap=(j==3))
        p.egg((x+.19*r,y,h+.01),(.53*r,.42*r,.075),"#82996C",10,4,False)

def plants(a,reed=False):
    p=a.part();rng=random.Random(66 if reed else 45)
    for k in range(22 if reed else 17):
        ang=rng.random()*TAU; r=rng.uniform(.06,.63); x=r*cos(ang);y=r*sin(ang)
        h=rng.uniform(.64,1.56) if reed else rng.uniform(.24,.64)
        dx=cos(ang)*.27;dy=sin(ang)*.27;w=rng.uniform(.045,.087)
        p.cloth(lambda u,v:(x+dx*v*v+(u-.5)*w*(1-v)*sin(ang),y+dy*v*v-(u-.5)*w*(1-v)*cos(ang),h*v),1,4,rng.choice(["#698D56","#8CA86A","#ADAF64"]))
        if (reed and k%3==0) or (not reed and k%4==0):
            p.rod((x,y,0),(x+dx*.75,y+dy*.75,h),.014,.009,"#899C60",5)
            if reed:p.egg((x+dx*.75,y+dy*.75,h),(.038,.04,.15),"#A88452",8,5)
            else:
                tip=(x+dx*.75,y+dy*.75,h)
                for j in range(5):
                    u=j*TAU/5;x,y=tip[:2];dx=cos(u);dy=sin(u)
                    p.solid([tip,(x+.060*dx-.035*dy,y+.060*dy+.035*dx,h+.034),
                             (x+.097*dx,y+.097*dy,h+.056),(x+.060*dx+.035*dy,y+.060*dy-.035*dx,h+.034)],
                            [(0,3,2,1)],"#F2C8AE")
                p.egg(tip,(.029,.029,.032),BRASS,5,3)

def crystal(a):
    p=a.part()
    for x,y,r,h in [(0,0,.41,1.6),(.46,.09,.24,.97),(-.33,.14,.23,.77),(.13,-.31,.20,.65)]:
        p.lathe((x,y),[(-.13,r*.72),(.13,r),(h*.76,r*.82),(h,.02)],"#CB9D92",6,False,.21)
        p.solid([(x+r*.75,y-r*.32,.18),(x+r*.74,y-r*.25,h*.7),(x+r*.26,y-r*.66,h*.82)],[(0,1,2)],"#FBE2C4")

def hunter(a):
    p=a.part()
    coat="#274E5E";dark="#25383F";leather="#85573D";trim="#E0B574"
    p.lathe((0,0),[(.62,.42),(.71,.48),(.91,.38),(1.14,.29),(1.36,.37),(1.49,.28)],coat,18,True,stretch=.74)
    p.lathe((0,0),[(.96,.34),(1.07,.33)],leather,18,stretch=.82)
    p.box((.06,-.27,1.02),(.20,.065,.14),BRASS,.023)
    p.rod((-.27,-.23,1.46),(.24,-.26,.99),.061,.06,leather)
    for x in (-.17,.15):
        for z in (1.18,1.33):p.egg((x,-.248,z),(.025,.023,.025),BRASS,7,4)
    p.egg((0,-.013,1.74),(.254,.223,.298),"#D7A27E",18,12)
    p.egg((0,-.222,1.71),(.069,.076,.063),"#C18A6B",10,6)
    for s in (-1,1):
        p.egg((s*.094,-.217,1.78),(.032,.016,.024),INK,8,5)
        p.rod((s*.045,-.22,1.82),(s*.15,-.198,1.83),.021,.014,DARKWOOD,6)
    p.lathe((0,.015),[(1.87,.39),(1.91,.48),(1.96,.47),(1.99,.29),(2.20,.22),(2.26,.12)],dark,24,True,stretch=.92)
    p.lathe((0,.015),[(1.99,.30),(2.055,.285)],leather,24)
    p.rod((-.20,.02,2.03),(-.40,.12,2.43),.015,.009,BRASS)
    p.egg((-.34,.09,2.29),(.063,.028,.19),"#CB6C55",10,6,tilt=-.35)
    p.lathe((0,0),[(1.43,.34),(1.48,.38),(1.53,.26)],"#C57352",18)
    cape=a.part("Mantle",(0,.19,1.45))
    cape.cloth(lambda u,v:((u-.5)*(.80+.25*v),.03+.38*v+.065*cos(u*5*pi),-.91*v+.10*v*cos(u*3*pi)),12,8,"#AD5C4C")
    animate(cape,"Stride",0,[0,.09,0,-.06,0])
    for s in (-1,1):
        leg=a.part("Boot"+str(s),(s*.155,0,.78))
        leg.rod((0,0,0),(s*.04,.02,-.39),.136,.103,dark)
        leg.rod((s*.04,.02,-.32),(s*.025,-.01,-.66),.129,.088,leather)
        leg.egg((s*.026,-.067,-.657),(.139,.218,.108),DARKWOOD)
        leg.box((s*.026,-.068,-.736),(.258,.37,.069),dark,.025)
        animate(leg,"Stride",0,[0,.53*s,0,-.53*s,0])
        arm=a.part("Glove"+str(s),(s*.32,0,1.40))
        arm.egg((s*.055,0,-.055),(.188,.191,.134),BRASS,14,7)
        arm.rod((s*.045,0,-.08),(s*.16,-.025,-.35),.133,.088,coat)
        arm.rod((s*.16,-.025,-.35),(s*.19,-.16,-.49),.099,.081,leather)
        arm.egg((s*.19,-.16,-.49),(.09,.09,.107),dark)
        if s==1:
            arm.rod((.207,-.16,-1.13),(.207,-.16,.55),.038,.038,DARKWOOD)
            arm.kind="Metal";arm.hoop((.207,-.16,.70),.178,.036,BRASS,"Y",22)
            arm.kind="Light";arm.egg((.207,-.16,.70),(.082,.083,.155),SEA,8,5,False)
        animate(arm,"Stride",0,[0,-.34*s,0,.34*s,0])

def crab(a,elite=False):
    p=a.part(); shell="#BC644F" if not elite else "#94815A"
    p.egg((0,0,.63),(.82,.64,.41),shell,20,11)
    p.egg((0,-.09,.42),(.63,.51,.21),"#D9A781",18,8)
    for k in range(7):
        ang=k*pi/6; x=cos(ang)*.78;y=sin(ang)*.51
        p.rod((x*.90,y,.67),(x*1.14,y+.12,.76),.089,.008,"#E3AC82")
    for s in (-1,1):
        p.rod((s*.26,-.32,.77),(s*.34,-.54,.98),.067,.048,shell)
        p.egg((s*.34,-.55,.99),(.083,.09,.092),INK)
        p.egg((s*.34,-.625,1.015),(.036,.025,.041),SEA,8,5)
        legs=a.part("Legs"+str(s),(s*.51,.04,.55))
        for j in range(4):
            y=(j-1.5)*.245;end=(s*(.81-.09*abs(j-1.5)),y+.12*j-.12,-.49)
            knee=(s*.59,y+.12*j-.1,.08)
            legs.rod((0,y,0),knee,.10,.071,shell)
            legs.rod(knee,end,.081,.027,"#AB6952")
            legs.egg(knee,(.095,.09,.094),"#D59370",9,6)
        animate(legs,"Scuttle",0,[0,s*.18,0,-s*.18,0])
        claw=a.part("Chela"+str(s),(s*.54,-.29,.60))
        claw.rod((0,0,0),(s*.37,-.34,.05),.125,.14,shell)
        claw.egg((s*.46,-.50,.13),(.24,.30,.19),shell,16,9)
        for side in (-1,1):
            base=(s*.46+side*.103,-.63,.14);mid=(s*.46+side*.177,-.83,.22);end=(s*.46+side*.076,-1.01,.25)
            claw.rod(base,mid,.11,.075,"#DA9170")
            claw.rod(mid,end,.078,.009,"#E6BD95")
        animate(claw,"Threat",0,[0,-.24,-.56,-.84,-1.08])
    if elite:
        p.kind="Metal"
        p.lathe((0,.09),[(.90,.63),(.97,.67),(1.05,.61),(1.22,.46),(1.37,.38),(1.43,.19)],"#A78649",24)
        for h,r in [(1.0,.64),(1.12,.54),(1.35,.38)]:p.hoop((0,.09,h),r,.033,BRASS)
        p.hoop((0,.09,1.54),.156,.052,COPPER,"Y")
    else:
        for x,y,r in [(.16,.09,.12),(.29,.17,.08),(-.37,.05,.094)]:
            p.lathe((x,y),[(.94,r),(.99,r*.75),(1.02,r*.40)],LIGHT,7)

def stag(a):
    p=a.part()
    p.egg((0,.09,.94),(.41,.72,.38),"#B58B60",20,11)
    p.egg((0,-.36,1.18),(.30,.36,.48),"#AC8058",16,9,tilt=-.52)
    p.egg((0,-.66,1.58),(.227,.29,.255),"#BA946B",16,9)
    p.egg((0,-.88,1.53),(.156,.19,.135),"#D5B48A")
    p.egg((0,-1.04,1.54),(.111,.064,.066),DARKWOOD)
    p.egg((0,.77,1.05),(.15,.20,.13),LIGHT)
    for s in (-1,1):
        p.egg((s*.235,-.63,1.79),(.103,.083,.20),"#AD865E",12,7)
        p.egg((s*.19,-.78,1.65),(.042,.038,.038),INK,8,5)
        ant=[(s*.13,-.55,1.77),(s*.27,-.49,2.06),(s*.48,-.37,2.28),(s*.53,-.20,2.57)]
        for j in range(3):p.rod(ant[j],ant[j+1],.067-j*.014,.048-j*.018,"#CFB48A")
        p.rod(ant[1],(s*.31,-.77,2.31),.046,.008,LIGHT)
        p.rod(ant[2],(s*.68,-.59,2.5),.042,.007,LIGHT)
        for k in range(4):
            p.egg((s*(.33+.018*sin(k)),k*.19-.18,1.12+.052*sin(k)),(.032,.058,.027),LIGHT,6,3)
        for j in (-1,1):
            limb=a.part("Leg"+str(s)+"_"+str(j),(s*.27,j*.39,.88))
            limb.rod((0,0,0),(s*.027,j*.063,-.43),.097,.058,"#A67C57")
            limb.rod((s*.027,j*.063,-.43),(s*.03,-.017,-.78),.062,.04,"#82604C")
            limb.egg((s*.03,-.039,-.805),(.069,.104,.074),DARKWOOD)
            animate(limb,"Stride",0,[0,.48*s*j,0,-.48*s*j,0])

def snail(a):
    p=a.part()
    p.egg((0,-.04,.28),(.52,.88,.26),"#6AB1A3",16,9)
    p.egg((0,-.60,.45),(.33,.32,.31),"#79BDA9",16,9)
    p.egg((0,.19,.93),(.49,.68,.69),"#769C9B",22,12)
    for s in (-1,1):
        spiral=[]
        for j in range(62):
            u=j/61;angle=TAU*1.65*u;r=.045+.53*u
            spiral.append((s*(.49-.17*u*u),.19+r*cos(angle),.95+r*sin(angle)))
        p.tube(spiral,.044,"#D5C39F",6)
        feeler=a.part("Feeler"+str(s),(s*.17,-.71,.59))
        feeler.rod((0,0,0),(s*.12,-.25,.41),.042,.032,"#80B9AB")
        feeler.egg((s*.12,-.25,.41),(.063,.065,.068),INK)
        animate(feeler,"Drift",1,[0,.11*s,0,-.11*s,0])

def ray(a,elite=False):
    p=a.part(); skin="#427E82" if not elite else "#A59778"
    p.egg((0,0,1.02),(.36,.83,.24),skin,18,9)
    p.tube([(0,.55,1.03),(.06,1.18,.98),(.16,1.65,1.08),(.25,2.05,1.37)],.048,TEAL)
    for s in (-1,1):
        p.egg((s*.20,-.51,1.15),(.066,.078,.047),BRASS)
        wing=a.part("Wing"+str(s),(s*.21,0,1.04))
        def membrane(u,v):
            return (s*(1.63*u+.12*sin(pi*v)),(-.69+1.63*v)*(1-u)+(.19+.25*sin(pi*v))*u,
                    .18*sin(pi*v)+.23*u*u-.08*v)
        wing.cloth(membrane,11,9,CLOTH if elite else "#76B6A4")
        for j in (0,.28,.58,.88):
            wing.tube([membrane(k/6,j) for k in range(7)],.024,BRASS if elite else "#C0D1A8")
        animate(wing,"Drift",1,[0,-.30*s,0,.34*s,0])
    if elite:
        p.kind="Metal";p.hoop((0,-.22,1.36),.33,.042,BRASS,"Y")
        p.solid([(-.22,.31,1.18),(0,.66,2.04),(.22,.31,1.18)],[(0,1,2)],CLOTH)

def golem(a,elite=False):
    p=a.part();shell="#637E76" if not elite else "#80775C"
    p.lathe((0,0),[(.65,.50),(.77,.72),(1.14,.69),(1.52,.78),(1.74,.48)],shell,12,False,stretch=.75)
    for z,r in [(.82,.74),(1.24,.73),(1.5,.78)]:p.lathe((0,0),[(z,r),(z+.085,r*.97)],COPPER,12,False,stretch=.77)
    p.egg((0,0,1.82),(.38,.34,.34),INK,14,7)
    p.kind="Light";p.box((0,-.334,1.84),(.38,.064,.079),EMBER,.018);p.kind="Metal"
    p.hoop((0,-.54,1.31),.25,.044,BRASS,"Y")
    if elite:
        p.hoop((0,.07,2.08),.46,.081,BRASS,"Y")
        p.lathe((0,0),[(1.99,.48),(2.08,.44),(2.25,.18)],COPPER,18)
    for s in (-1,1):
        arm=a.part("Arm"+str(s),(s*.59,0,1.51))
        arm.egg((s*.14,0,0),(.32,.31,.27),shell,12,6,False)
        arm.rod((s*.15,0,-.1),(s*.25,-.03,-.50),.22,.17,DARKWOOD)
        arm.box((s*.27,-.06,-.56),(.47,.52,.46),COPPER,.093)
        animate(arm,"Stride",0,[0,s*.24,0,-s*.24,0])
        leg=a.part("Tread"+str(s),(s*.33,0,.78))
        leg.rod((0,0,0),(0,0,-.52),.191,.147,shell)
        leg.box((0,-.11,-.61),(.36,.56,.25),IRON,.062)
        animate(leg,"Stride",0,[0,-s*.30,0,s*.30,0])

def warden(a):
    p=a.part();p.lathe((0,0),[(.15,.64),(.27,.75),(1.26,.45),(1.83,.54),(1.97,.37)],"#504E72",16,True,stretch=.8)
    for z,r in [(.28,.75),(1.23,.49),(1.82,.55)]:p.hoop((0,0,z),r,.043,BRASS)
    p.egg((0,-.01,2.18),(.31,.27,.34),"#617580",16,9)
    p.kind="Light";p.box((0,-.27,2.20),(.36,.06,.087),SEA,.03)
    halo=a.part("Crown",(0,.23,2.27));halo.kind="Metal"
    halo.hoop((0,0,0),.80,.071,BRASS,"Y",36)
    for k in range(12):
        u=TAU*k/12;halo.rod((.74*cos(u),0,.74*sin(u)),(.96*cos(u),0,.96*sin(u)),.050,.012,BRASS)
    wheel(halo,"Sidereal",1)
    for s in (-1,1):
        p.kind="Painted";p.egg((s*.53,0,1.78),(.32,.31,.19),"#927785")
        p.rod((s*.53,0,1.73),(s*.86,-.07,1.4),.17,.11,"#735E78")
        p.cloth(lambda u,v:(s*(.52+.57*u)*(1-.32*v),.1+.21*v+.052*cos(u*4*pi),1.72-.24*u-.93*v),8,6,"#947399")
    p.rod((.90,-.08,.11),(.90,-.08,2.74),.053,.056,BRASS)
    p.kind="Light";p.egg((.90,-.08,2.85),(.18,.17,.36),"#DAB4E0",8,5,False)
