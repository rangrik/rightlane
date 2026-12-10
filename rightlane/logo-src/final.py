import sys,math,subprocess
sys.path.insert(0,'/tmp/logo-work-2')
from common import SQ
OUT='/tmp/logo-work-2/out/'
import os; os.makedirs(OUT,exist_ok=True)
def wrap(defs, body, rim_top="#fff", rim_op=0.35, shadow=0.28):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>
<clipPath id="tile"><path d="{SQ}"/></clipPath>
<filter id="tileShadow" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="16"/><feOffset dy="14"/><feComponentTransfer><feFuncA type="linear" slope="{shadow}"/></feComponentTransfer></filter>
<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{rim_top}" stop-opacity="{rim_op}"/><stop offset=".35" stop-color="{rim_top}" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
{defs}
</defs>
<path d="{SQ}" fill="#000" filter="url(#tileShadow)"/>
<g clip-path="url(#tile)">
{body}
<path d="{SQ}" fill="none" stroke="url(#rim)" stroke-width="10"/>
</g>
</svg>'''

# ---------- 1 SWIFT ----------
def swift():
    defs='''<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe6c8"/><stop offset=".55" stop-color="#f6bf9c"/><stop offset="1" stop-color="#e88f7e"/></linearGradient>
<radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffaf0"/><stop offset=".7" stop-color="#fff1dc"/><stop offset="1" stop-color="#ffe9cf"/></radialGradient>
<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset=".45" stop-color="#fff6e6" stop-opacity=".55"/><stop offset="1" stop-color="#fff6e6" stop-opacity="0"/></radialGradient>
<linearGradient id="ink" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a3560"/><stop offset="1" stop-color="#231a3a"/></linearGradient>
<linearGradient id="ink2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#352648"/><stop offset="1" stop-color="#1a1330"/></linearGradient>
<filter id="bs" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>'''
    bird='''<path d="M104 -22 C 70 -130, -10 -262, -196 -338 C -96 -262, -44 -160, -8 -26 Z" fill="url(#ink)"/>
<path d="M96 20 C 80 100, 28 180, -98 232 C -40 176, -18 110, -6 26 Z" fill="url(#ink2)"/>
<path d="M150 0 C 146 -22, 120 -36, 84 -36 C 20 -36, -60 -26, -120 -16 L -236 -50 L -176 2 L -236 50 L -120 18 C -60 28, 20 36, 84 36 C 120 36, 146 22, 150 0 Z" fill="url(#ink)"/>
<path d="M146 -8 L 178 2 L 146 10 Z" fill="url(#ink)"/>'''
    body=f'''<rect width="1024" height="1024" fill="url(#sky)"/>
<circle cx="600" cy="470" r="420" fill="url(#halo)"/>
<circle cx="600" cy="470" r="215" fill="url(#sun)"/>
<path d="M-50 860 C 200 760, 420 800, 620 850 S 960 840, 1080 780 V1100 H-50Z" fill="#d97a72" opacity=".45"/>
<path d="M-50 930 C 220 850, 480 900, 700 915 S 980 890, 1080 860 V1100 H-50Z" fill="#c46070" opacity=".5"/>
<g transform="translate(548 548) rotate(-27) scale(1.18)" opacity=".28" filter="url(#bs)"><g transform="translate(-10 34)" fill="#7a2f45">{bird.replace('url(#ink)','#7a2f45').replace('url(#ink2)','#7a2f45')}</g></g>
<g transform="translate(548 518) rotate(-27) scale(1.18)">{bird}</g>'''
    return wrap(defs,body,rim_op=.6,shadow=.25)

# ---------- 2 CURRENT ----------
def current():
    xb,yb=640,512
    def line(i,n=7):
        base=512+(i-3)*128
        pts=[]
        for k in range(-4,133):
            x=k*8
            wave=34*math.sin((x-120)/1024*2*math.pi*1.0)
            y=base+wave
            ybw=yb+0  # bead sits on middle line
            dx=x-xb
            g=math.exp(-(dx*dx)/(2*150**2))
            d=i-3
            if d!=0:
                y+= (1 if d>0 else -1)*78*g*math.exp(-(abs(d)-1)*0.75)
            pts.append((x,y))
        return "M"+" L".join(f"{x:.0f},{y:.1f}" for x,y in pts)
    defs='''<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c5a5c"/><stop offset=".5" stop-color="#124448"/><stop offset="1" stop-color="#0a2c33"/></linearGradient>
<linearGradient id="rip" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4fa39b" stop-opacity=".25"/><stop offset=".55" stop-color="#6cc0b3" stop-opacity=".95"/><stop offset="1" stop-color="#4fa39b" stop-opacity=".45"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f2a65a" stop-opacity=".0"/><stop offset=".25" stop-color="#f6b662"/><stop offset=".62" stop-color="#ffe2a0"/><stop offset="1" stop-color="#f6b662"/></linearGradient>
<radialGradient id="bead" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#fff0c4"/><stop offset="1" stop-color="#f3a851"/></radialGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd58a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></radialGradient>
<filter id="soft" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="soft2" x="-10%" y="-80%" width="120%" height="260%"><feGaussianBlur stdDeviation="22"/></filter>'''
    body='<rect width="1024" height="1024" fill="url(#bg)"/>'
    body+='<ellipse cx="380" cy="260" rx="520" ry="380" fill="#3f8f8a" opacity=".22" filter="url(#soft2)"/>'
    for i in range(7):
        if i==3: continue
        p=line(i)
        body+=f'<path d="{p}" transform="translate(0 16)" stroke="#041c22" stroke-opacity=".45" stroke-width="46" fill="none" stroke-linecap="round" filter="url(#soft)"/>'
        body+=f'<path d="{p}" stroke="url(#rip)" stroke-width="46" fill="none" stroke-linecap="round" gradientUnits="userSpaceOnUse"/>'
    p=line(3)
    body+=f'<path d="{p}" stroke="#ffbf66" stroke-opacity=".55" stroke-width="70" fill="none" filter="url(#soft2)"/>'
    body+=f'<path d="{p}" stroke="url(#gold)" stroke-width="54" fill="none" stroke-linecap="round"/>'
    ybead=512+34*math.sin((xb-120)/1024*2*math.pi)
    body+=f'<circle cx="{xb}" cy="{ybead:.0f}" r="190" fill="url(#glow)"/>'
    body+=f'<ellipse cx="{xb+6}" cy="{ybead+22:.0f}" rx="86" ry="80" fill="#04222a" opacity=".5" filter="url(#soft)"/>'
    body+=f'<circle cx="{xb}" cy="{ybead:.0f}" r="88" fill="url(#bead)"/>'
    return wrap(defs,body,rim_top="#bff5ea",rim_op=.4)

# ---------- 3 COMET ----------
def bez(p0,p1,p2,p3,t):
    u=1-t
    x=u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0]
    y=u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1]
    dx=3*u*u*(p1[0]-p0[0])+6*u*t*(p2[0]-p1[0])+3*t*t*(p3[0]-p2[0])
    dy=3*u*u*(p1[1]-p0[1])+6*u*t*(p2[1]-p1[1])+3*t*t*(p3[1]-p2[1])
    return x,y,dx,dy
def taper(P,wmax,off=0,t0=0.0,pw=1.0,n=70):
    L=[];R=[]
    for k in range(n+1):
        t=t0+(1-t0)*k/n
        x,y,dx,dy=bez(*P,t)
        l=math.hypot(dx,dy); nx,ny=-dy/l,dx/l
        s=k/n
        w=wmax*s**pw*(1-0.55*s**5 if off else 1)
        o=off*(4*s*(1-s))**0.6*(0.9)
        L.append((x+nx*(o+w/2),y+ny*(o+w/2))); R.append((x+nx*(o-w/2),y+ny*(o-w/2)))
    pts=L+R[::-1]
    return "M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)+"Z"
def comet():
    P=((236,900),(236,560),(430,372),(742,372))
    hx,hy=742,372
    defs=f'''<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17152f"/><stop offset=".5" stop-color="#2d1f4a"/><stop offset="1" stop-color="#5b2a57"/></linearGradient>
<radialGradient id="ember" cx=".15" cy="1.05" r=".8"><stop offset="0" stop-color="#e0705a" stop-opacity=".55"/><stop offset="1" stop-color="#e0705a" stop-opacity="0"/></radialGradient>
<linearGradient id="t1" gradientUnits="userSpaceOnUse" x1="236" y1="900" x2="742" y2="372"><stop offset="0" stop-color="#ff7d6b" stop-opacity="0"/><stop offset=".35" stop-color="#ff8f6e" stop-opacity=".75"/><stop offset=".75" stop-color="#ffc98a"/><stop offset="1" stop-color="#fff3d6"/></linearGradient>
<linearGradient id="t2" gradientUnits="userSpaceOnUse" x1="236" y1="900" x2="742" y2="372"><stop offset="0" stop-color="#b06cff" stop-opacity="0"/><stop offset=".4" stop-color="#c77be8" stop-opacity=".55"/><stop offset="1" stop-color="#ff9fb0" stop-opacity=".95"/></linearGradient>
<linearGradient id="t3" gradientUnits="userSpaceOnUse" x1="236" y1="900" x2="742" y2="372"><stop offset="0" stop-color="#6f7cff" stop-opacity="0"/><stop offset=".5" stop-color="#7f86f5" stop-opacity=".45"/><stop offset="1" stop-color="#c9a4ff" stop-opacity=".85"/></linearGradient>
<radialGradient id="head" cx=".4" cy=".36" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#fff2d2"/><stop offset="1" stop-color="#ffc884"/></radialGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".8"/><stop offset=".4" stop-color="#ff9f8a" stop-opacity=".28"/><stop offset="1" stop-color="#ff9f8a" stop-opacity="0"/></radialGradient>
<filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="26"/></filter>'''
    body='<rect width="1024" height="1024" fill="url(#bg)"/><rect width="1024" height="1024" fill="url(#ember)"/>'
    for x,y,r,o in [(250,250,7,.8),(380,170,4,.6),(610,205,5,.6),(860,560,6,.7),(770,700,4,.5),(560,640,5,.55),(880,250,4,.5),(450,800,4,.4),(190,430,4,.45),(690,860,6,.5)]:
        body+=f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity="{o}"/>'
    main=taper(P,176,0,pw=.85)
    body+=f'<path d="{main}" fill="#ff8f6e" opacity=".5" filter="url(#blur)"/>'
    body+=f'<path d="{taper(P,70,-100,t0=.05,pw=.8)}" fill="url(#t3)"/>'
    body+=f'<path d="{taper(P,60,96,t0=.12,pw=.8)}" fill="url(#t2)"/>'
    body+=f'<path d="{main}" fill="url(#t1)"/>'
    body+=f'<circle cx="{hx}" cy="{hy}" r="250" fill="url(#glow)"/>'
    body+=f'<circle cx="{hx}" cy="{hy}" r="104" fill="url(#head)"/>'
    return wrap(defs,body,rim_top="#d9c4ff",rim_op=.4)

for i,(name,fn) in enumerate([('swift',swift),('current',current),('comet',comet)],1):
    s=fn(); p=f'{OUT}concept-{i}'
    open(p+'.svg','w').write(s)
    subprocess.check_call(['rsvg-convert','-w','512',p+'.svg','-o',p+'.png'])

from PIL import Image,ImageDraw,ImageFont
names=['1  Swift','2  Current','3  Comet']
def font(s):
    try: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',s)
    except: return ImageFont.load_default()
W=1020;H=640
im=Image.new('RGB',(W,H),'#ececf0'); d=ImageDraw.Draw(im)
def r(i,sz):
    out=f'/tmp/logo-work-2/tmp_{i}_{sz}.png'
    subprocess.check_call(['rsvg-convert','-w',str(sz),f'{OUT}concept-{i}.svg','-o',out])
    return Image.open(out).convert('RGBA')
for i in (1,2,3):
    cx=170+(i-1)*340
    p=r(i,256); im.paste(p,(cx-128,40),p)
    d.text((cx,312),names[i-1],fill='#333',font=font(18),anchor='mt')
    d.rounded_rectangle((cx-140,360,cx+140,470),10,fill='#f7f7f9')
    d.rounded_rectangle((cx-140,490,cx+140,600),10,fill='#1e1f25')
    for by in (360,490):
        x=cx-100
        for sz in (64,32,16):
            p=r(i,sz); im.paste(p,(x,by+55-sz//2),p); x+=sz+36
im.save(OUT+'comparison.png')
# zoomed small sizes for inspection
z=Image.new('RGB',(3*340,2*200),'#ececf0')
for i in (1,2,3):
    for j,sz in enumerate((32,16)):
        p=r(i,sz).resize((sz*6 if sz==32 else sz*10,)*2,Image.NEAREST)
        z.paste(p,((i-1)*340+70,j*200+10),p)
z.save('/tmp/logo-work-2/zoom.png')
