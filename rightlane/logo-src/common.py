import math
def squircle(cx=512,cy=512,r=412,n=5.0,steps=240):
    pts=[]
    for i in range(steps):
        t=2*math.pi*i/steps
        c,s=math.cos(t),math.sin(t)
        x=cx+r*abs(c)**(2/n)*(1 if c>=0 else -1)
        y=cy+r*abs(s)**(2/n)*(1 if s>=0 else -1)
        pts.append(f"{x:.1f},{y:.1f}")
    return "M"+" L".join(pts)+"Z"
SQ=squircle()
def wrap(defs, body, over=""):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>
<clipPath id="tile"><path d="{SQ}"/></clipPath>
<filter id="tileShadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="14"/><feOffset dy="12"/><feComponentTransfer><feFuncA type="linear" slope="0.30"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
{defs}
</defs>
<g filter="url(#tileShadow)"><path d="{SQ}" fill="#000"/><g clip-path="url(#tile)">
{body}
</g></g>
{over}
</svg>'''
