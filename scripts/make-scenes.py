"""Generates public/scenes/day.svg and night.svg (forest scenes behind the app).

Run: python3 scripts/make-scenes.py   (deterministic, seeded)
Ported from docs/design/glass/scene.py. Layout rules (see docs/superpowers/specs):
- upper 55% of the 390x844 canvas is open sky: no tree reaches above y=464
- sun/moon/clouds sit top-right; nothing in the hero band y 90-330 left of x=300
"""
import math
import os
import random
import re
W,H=390,844
def pine(x,base,h,col,shade,rnd):
    w=h*0.42; tiers=max(4,int(h/14)); out=[]
    out.append(f'<rect x="{x-h*0.025:.1f}" y="{base-h*0.12:.1f}" width="{h*0.05:.1f}" height="{h*0.14:.1f}" fill="{shade}"/>')
    for t in range(tiers):
        f=t/tiers; ty=base-h*0.1-f*h*0.9; tw=w*(1-f*0.85); th=h*0.22
        pts=[(x,ty-th)]
        n=6
        for i in range(n+1):
            px=x+tw*(i/n-0.5)*1.0; py=ty+(rnd.uniform(-2,3) if 0<i<n else 0)
            pts.append((px,py)); 
            if i<n: pts.append((px+tw/n*0.5,py-rnd.uniform(3,7)))
        d='M'+' L'.join(f'{a:.1f},{b:.1f}' for a,b in pts)+'Z'
        out.append(f'<path d="{d}" fill="{col}"/>')
        # shaded right half
        d2=f'M{x:.1f},{ty-th:.1f} L{x+tw/2:.1f},{ty:.1f} L{x+tw*0.1:.1f},{ty-2:.1f}Z'
        out.append(f'<path d="{d2}" fill="{shade}" opacity=".45"/>')
    return ''.join(out)
def broad(x,base,h,col,light,shade,trunk,rnd):
    out=[f'<path d="M{x-3:.1f},{base} Q{x-2:.1f},{base-h*0.35:.1f} {x-6:.1f},{base-h*0.55:.1f} M{x+3:.1f},{base} Q{x+2:.1f},{base-h*0.4:.1f} {x+7:.1f},{base-h*0.6:.1f}" stroke="{trunk}" stroke-width="{h*0.05:.1f}" fill="none" stroke-linecap="round"/>']
    cy=base-h*0.62; r=h*0.3
    for i in range(14):
        a=rnd.uniform(0,2*math.pi); d=rnd.uniform(0,r*0.8)
        cx_=x+math.cos(a)*d*1.2; cy_=cy+math.sin(a)*d*0.8; rr=r*rnd.uniform(0.35,0.6)
        out.append(f'<circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="{rr:.1f}" fill="{col}"/>')
    for i in range(8):
        a=rnd.uniform(math.pi*1.1,math.pi*1.7); d=rnd.uniform(r*0.2,r*0.7)
        out.append(f'<circle cx="{x+math.cos(a)*d:.1f}" cy="{cy+math.sin(a)*d:.1f}" r="{r*rnd.uniform(.18,.3):.1f}" fill="{light}" opacity=".7"/>')
    for i in range(6):
        a=rnd.uniform(-0.3,0.9); d=rnd.uniform(r*0.3,r*0.8)
        out.append(f'<circle cx="{x+math.cos(a)*d:.1f}" cy="{cy+math.sin(a)*d*0.7:.1f}" r="{r*rnd.uniform(.2,.32):.1f}" fill="{shade}" opacity=".55"/>')
    return ''.join(out)
def hill(y,amp,col,rnd,seg=8):
    pts=[(0,y)]
    for i in range(1,seg+1):
        pts.append((W*i/seg,y+rnd.uniform(-amp,amp)))
    d=f'M0,{H} L0,{y} '+' '.join(f'Q{(pts[i-1][0]+pts[i][0])/2:.1f},{pts[i-1][1]-amp*0.6:.1f} {pts[i][0]:.1f},{pts[i][1]:.1f}' for i in range(1,len(pts)))+f' L{W},{H}Z'
    return f'<path d="{d}" fill="{col}"/>'

SKY_OPEN = 0.55 * H  # trees must stay below this line


def tidy(svg):
    """Round every number to 1 decimal and drop trailing zeros."""
    def r(m):
        s = f"{float(m.group()):.1f}"
        return s[:-2] if s.endswith(".0") else s
    return re.sub(r"-?\d+\.\d{2,}", r, svg)


def scene(night):
    rnd = random.Random(7)
    if night:
        sky = ('#070b22', '#0f1d3a', '#173246')
        layers = [('#1b3340', '#152a35', '#13252e'), ('#132a2a', '#0f2222', '#0c1c1c'), ('#0b1a17', '#08130f', '#071210'), ('#050d0b', '#040a08', '#030807')]
        haze = '#20405a'; trunk = '#050a08'
    else:
        sky = ('#a9d6f0', '#d4ecf3', '#eef5ea')
        layers = [('#a8c9b8', '#9cbfae', '#b7d4c5'), ('#7fae8e', '#6f9f80', '#93bf9f'), ('#4f8a62', '#41774f', '#6ba37a'), ('#2f6845', '#245536', '#4d8a5e')]
        haze = '#e8f2ec'; trunk = '#5a4536'
    glow = '#f6efd6' if night else '#fffbe8'
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{sky[0]}"/><stop offset=".55" stop-color="{sky[1]}"/><stop offset="1" stop-color="{sky[2]}"/></linearGradient>'
         f'<linearGradient id="hz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{haze}" stop-opacity="0"/><stop offset="1" stop-color="{haze}" stop-opacity=".55"/></linearGradient>'
         f'<radialGradient id="glow"><stop offset="0" stop-color="{glow}"/><stop offset="1" stop-color="{glow}" stop-opacity="0"/></radialGradient></defs>'
         f'<rect width="{W}" height="{H}" fill="url(#sk)"/>']
    if night:
        stars = []
        while len(stars) < 150:
            x, y = rnd.uniform(0, W), rnd.uniform(0, SKY_OPEN)
            if x < 300 and 90 <= y <= 330:
                continue  # calm sky behind the hero amount
            r = rnd.choice([.5, .6, .8, 1, 1.3])
            stars.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="#fff" opacity="{rnd.uniform(.35, .95):.2f}"/>')
        s.append('<g data-layer="stars">' + ''.join(stars) + '</g>')
        s.append('<g id="moon" data-layer="sky-body"><circle cx="340" cy="56" r="60" fill="url(#glow)" opacity=".35"/><circle cx="340" cy="56" r="20" fill="#f3ecd2"/><circle cx="333" cy="51" r="4" fill="#e2d9b8"/><circle cx="346" cy="62" r="3" fill="#e2d9b8"/></g>')
    else:
        s.append('<g id="sun" data-layer="sky-body"><circle cx="340" cy="60" r="70" fill="url(#glow)" opacity=".9"/><circle cx="340" cy="60" r="26" fill="#fff8dc"/></g>')
        cl = []
        for cx, cy, sc in [(236, 34, .6), (352, 132, .7)]:  # absolute coordinates, top-right only
            cl.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{40*sc:.1f}" ry="{12*sc:.1f}"/><ellipse cx="{cx-14*sc:.1f}" cy="{cy-8*sc:.1f}" rx="{18*sc:.1f}" ry="{12*sc:.1f}"/><ellipse cx="{cx+12*sc:.1f}" cy="{cy-10*sc:.1f}" rx="{22*sc:.1f}" ry="{15*sc:.1f}"/>')
        s.append('<g data-layer="clouds" fill="#fff" opacity=".8">' + ''.join(cl) + '</g>')
    bases = [560, 600, 650, 705]; heights = [(40, 60), (60, 90), (85, 120), (110, 160)]
    for li, (col, shade, light) in enumerate(layers):
        s.append(hill(bases[li] + 20, 10 + li * 4, col, rnd))
        xs = sorted(rnd.uniform(-20, W + 20) for _ in range([18, 12, 8, 6][li]))
        trees = []
        for x in xs:
            h = rnd.uniform(*heights[li]); b = bases[li] + rnd.uniform(15, 35)
            if rnd.random() < (0.25 if li < 2 else 0.45):
                trees.append(broad(x, b, h, col, light, shade, trunk, rnd))
            else:
                trees.append(pine(x, b, h, col, shade, rnd))
        s.append('<g data-layer="trees">' + ''.join(trees) + '</g>')
        if li < 3:
            s.append(f'<rect y="{bases[li]-60}" width="{W}" height="{H-bases[li]+60}" fill="url(#hz)" opacity="{.5-li*.12:.2f}"/>')
    if night:
        ff = ''.join(f'<circle cx="{rnd.uniform(0, W):.0f}" cy="{rnd.uniform(620, 820):.0f}" r="{rnd.uniform(1, 1.8):.1f}" fill="#ffe9a0" opacity="{rnd.uniform(.5, .95):.2f}"/>' for _ in range(14))
        s.append('<g data-layer="fireflies">' + ff + '</g>')
    s.append('</svg>')
    return tidy(''.join(s))


out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'scenes')
os.makedirs(out, exist_ok=True)
for name, night in (('day', False), ('night', True)):
    with open(os.path.join(out, f'{name}.svg'), 'w') as f:
        f.write(scene(night))
