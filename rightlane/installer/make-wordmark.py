# Turns text into an SVG outline path: python3 make-wordmark.py FONT.otf "RIGHT LANE" 0.32 > wordmark.svg
# (font file, text, letter spacing in ems). Needs fontTools.
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
font = TTFont(sys.argv[1]); text = sys.argv[2]; track = float(sys.argv[3])
gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font['head'].unitsPerEm
pen = SVGPathPen(gs); bp = BoundsPen(gs)
x = 0
for ch in text:
    g = cmap[ord(ch)]
    t = (1,0,0,-1,x,0)
    gs[g].draw(TransformPen(pen,t)); gs[g].draw(TransformPen(bp,t))
    x += gs[g].width + track*upm
x0,y0,x1,y1 = bp.bounds
print(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.0f} {y0:.0f} {x1-x0:.0f} {y1-y0:.0f}"><path d="{pen.getCommands()}"/></svg>')
