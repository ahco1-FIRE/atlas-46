"""Draws the ATLAS 46 icons: contour lines around the number 46."""
import base64, math, os
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app')
font = base64.b64encode(open(f'{root}/fonts/barlow-condensed-latin-700-normal.woff2','rb').read()).decode()
def ring(r):
    p=[]
    for i in range(97):
        a=i/96*2*math.pi
        k=r*(1+.07*math.sin(3*a+.6)+.04*math.sin(5*a+r*.01)+.03*math.cos(2*a))
        p.append(f'{256+k*math.cos(a):.1f} {256+k*math.sin(a):.1f}')
    return 'M'+'L'.join(p)+'Z'
def html(size, scale):
    rings=''.join(f'<path d="{ring(r)}" stroke="{c}" stroke-width="{w}"/>' for r,c,w in
      [(172,'#f23b3b',13),(216,'#6b7a84',7),(258,'#4a5761',7),(300,'#36424b',7),(342,'#2a343c',7)])
    return f'''<style>@font-face{{font-family:B;src:url(data:font/woff2;base64,{font})}}body{{margin:0;background:#0b0f12}}</style>
<svg width="{size}" height="{size}" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0b0f12"/>
<g transform="translate(256 256) scale({scale}) translate(-256 -256)"><g fill="none">{rings}</g>
<text x="256" y="336" text-anchor="middle" font-family="B" font-size="232" fill="#f4f7f8">46</text></g></svg>'''
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,size,scale in [('icon-192',192,1.12),('icon-512',512,1.12),('icon-maskable-512',512,.98),('apple-touch-icon',180,1.12)]:
        pg=b.new_page(viewport={'width':size,'height':size}); pg.set_content(html(size,scale))
        pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(150)
        pg.screenshot(path=f'{root}/icons/{name}.png'); pg.close()
    b.close()
