"""Draw the room at game resolution and bake the articulated StickS3 Moku slices.

Usage: python3 tools/make_moku_room.py <directory containing moku3d.json>
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / 'examples' / 'moku'
SIZE = (360, 228)
INK = '#463b43'
WOOD = '#a36c51'
LIGHT = '#ecc48b'
SHADE = '#795044'
CREAM = '#ffdfaa'


def paint_room():
    rng = random.Random(22)
    room = Image.new('RGB', SIZE, '#30323e')
    props = Image.new('RGBA', SIZE)
    d = ImageDraw.Draw(room)
    def box(x, y, w, h, color, edge=None):
        d.rectangle((x, y, x+w-1, y+h-1), fill=color, outline=edge)

    def line(points, color, width=1):
        d.line(points, fill=color, width=width)

    def poly(points, color, edge=None):
        d.polygon(points, fill=color, outline=edge)

    def pot(x, y, scale=1, bloom=False):
        def leaf(points, color):
            poly([(x+a*scale, y+b*scale) for a,b in points], color)
        for a,b in [(-5,-12),(4,-16),(-2,-20),(7,-10),(-7,-8)]:
            line([(x,y-3*scale),(x+a*scale,y+b*scale)], '#4d6454', scale)
            s = 1 if a>0 else -1
            leaf([(a,b+3),(a-2*s,b),(a+s,b-3),(a+3*s,b-3),(a+3*s,b),(a,b+3)], '#52836b')
            line([(x+a*scale,y+b*scale),(x+(a+2*s)*scale,y+(b-2)*scale)], '#9eb475', scale)
            if bloom and b < -10:
                box(x+a*scale-2,y+b*scale-3,4,3,'#f3b28a'); box(x+a*scale-1,y+b*scale-4,2,5,'#ed9985')
                box(x+a*scale,y+b*scale-2,1,1,CREAM)
        leaf([(-5,-5),(5,-5),(4,1),(-3,1)], '#b56e50')
        box(x-6*scale,y-6*scale,12*scale,2*scale,'#e6a36e'); box(x-3*scale,y-3*scale,2*scale,3*scale,'#d08a5d')

    # Raised wooden plinth, three cutaway walls and their papered interior.
    d.ellipse((8,193,351,227),fill='#272a34')
    poly([(10,211),(48,110),(312,110),(350,211),(350,216),(345,221),(15,221),(10,216)], SHADE, INK)
    box(16,216,329,3,WOOD); box(21,219,318,1,'#bc8764')
    poly([(48,10),(312,10),(312,119),(48,119)], '#b5bea0', INK)
    for x in range(51,311,9):
        box(x,14,1,94,'#afb99e')
        for y in range(19+(x%2)*5,107,12):
            line([(x+4,y),(x+5,y+1),(x+4,y+2)], '#c4c9a8')
    poly([(10,61),(48,10),(48,116),(10,212)], '#84998b', INK)
    poly([(312,10),(350,61),(350,212),(312,116)], '#9da891', INK)
    for x in range(17,47,7):
        line([(x,62-(x-10)*1.34),(x,209-(x-10)*2.50)], '#8ea18e')
        other=360-x
        line([(other,62-(x-10)*1.34),(other,209-(x-10)*2.50)], '#aab199')
    for a,b in [(10,48),(350,312)]:
        line([(a,62),(b,10)], INK,4); line([(a,60),(b,9)], LIGHT,2)
        line([(a,207),(b,111)], SHADE,5); line([(a,204),(b,109)], LIGHT,2)
        line([(a,61),(a,212)], WOOD,3)
    # Canvas satchel hanging from a peg on the left wall.
    line([(23,91),(28,76),(34,81)], '#61564d',2); box(27,75,3,2,LIGHT)
    poly([(21,91),(33,77),(35,79),(34,97),(22,111),(20,109)], '#b88761',SHADE)
    poly([(21,92),(34,78),(32,87),(23,99)],'#d4a272', SHADE)
    line([(27,92),(27,96)],'#e8c18c',2)
    # Small paper calendar pinned flush to the right wall.
    poly([(323,49),(337,67),(337,86),(323,68)],'#e8d5ae',SHADE)
    poly([(323,49),(337,67),(337,71),(323,53)],'#b36f61')
    for xx in (326,330,334):
        for yy in (0,4): box(xx,57+(xx-325)*1.28+yy,2,2,'#a49b83')
    box(48,8,265,5,SHADE); box(49,8,263,2,LIGHT)
    box(48,106,265,10,SHADE); box(49,106,263,2,LIGHT); box(49,110,263,3,WOOD)
    # Perspective floor planks, staggered joints and a few long grain marks.
    floor=[(48,115),(312,115),(349,212),(11,212)]
    poly(floor,'#c38e67')
    y=115
    for row,h in enumerate([6,7,9,10,12,14,17,23]):
        left=lambda yy: round(48-(yy-115)*.38)
        y2=min(213,y+h)
        poly([(left(y),y),(360-left(y),y),(360-left(y2),y2),(left(y2),y2)], ['#cca077','#d7a97b','#d2a078'][row%3])
        line([(left(y)+1,y),(359-left(y),y)], '#aa7c60')
        for x in range(42+(row%3)*22,340,67):
            if left(y)<x<360-left(y):
                line([(x,y+1),(x-1,y2-1)], '#b88a66')
        for _ in range(6):
            xx=rng.randrange(left(y)+2,330-left(y)//2); yy=rng.randrange(y+2,y2)
            box(xx,yy,rng.randrange(3,12),1,'#c6936c')
        y=y2
    # The four panes project a patch of late sunlight across the floorboards.
    glow_mask=Image.new('L',SIZE); mask_draw=ImageDraw.Draw(glow_mask)
    for dx in (0,24):
        for dy in (0,10):
            xx=133+dx-dy*.8; yy=123+dy
            mask_draw.polygon([(xx,yy),(xx+20,yy),(xx+13,yy+8),(xx-7,yy+8)],fill=68)
    room.paste(Image.new('RGB',SIZE,'#ffe5a5'),mask=glow_mask)
    # Window recess, peach evening sky, clouds, hills, cypress silhouettes.
    box(131,17,87,57,SHADE,INK); box(134,19,81,51,'#e9aa85')
    for y,color in [(26,'#f4bb8d'),(35,'#f8c997'),(45,'#ffdaa4')]: box(135,y,79,68-y,color)
    d.ellipse((188,25,202,39),fill='#ffe4ae')
    for x,y,w in [(141,29,18),(153,24,9),(179,37,12),(201,22,9)]:
        box(x,y,w,2,'#ffe2b3'); box(x+3,y-2,max(2,w-8),2,'#ffe2b3')
    poly([(135,55),(146,46),(153,49),(165,39),(181,51),(195,44),(213,51),(213,67),(135,67)],'#a6a79a')
    poly([(135,57),(151,55),(170,47),(185,56),(204,48),(213,49),(213,68),(135,68)],'#748e83')
    for x in range(135,213,4):
        top=rng.randrange(51,61); poly([(x,67),(x+2,top),(x+4,67)],'#587b70')
    box(172,20,3,48,SHADE); box(173,20,1,48,LIGHT); box(134,44,80,3,WOOD); box(135,44,79,1,LIGHT)
    for x,s in [(130,1),(218,-1)]:
        poly([(x,17),(x+14*s,17),(x+12*s,31),(x+6*s,48),(x+9*s,65),(x,67)], '#edcd9f',SHADE)
        for dx in (3,7,11): line([(x+dx*s,20),(x+(dx//2)*s,45)],'#c8997c')
        line([(x,47),(x+6*s,46)],'#b87256',2)
    box(127,15,95,3,SHADE); box(126,69,95,4,LIGHT, SHADE)
    # A mismatched row of picture postcards taped beside the curtains.
    for xx,yy,sky,land in [(113,39,'#c9c6ae','#8eab97'),(107,51,'#e1b295','#909b94')]:
        box(xx,yy,12,10,'#f4debb');box(xx+1,yy+1,10,6,sky)
        poly([(xx+1,yy+6),(xx+4,yy+3),(xx+7,yy+5),(xx+10,yy+3),(xx+10,yy+6)],land)
        box(xx+4,yy-1,4,2,'#d4be89')
    # Pinned train drawing and a small framed botanical print.
    box(74,25,30,23,'#889580'); box(73,24,30,22,'#d7ad79',SHADE); box(76,27,24,16,'#f6dfb6')
    line([(77,40),(99,40)],WOOD); box(79,34,8,4,'#bc755a'); box(81,31,4,4,'#b45d52'); box(90,35,6,3,'#628980')
    for x in (80,85,91,95): box(x,38,2,2,INK)
    box(243,31,17,24,WOOD,SHADE); box(245,33,13,20,'#f5dfb4'); line([(250,49),(253,37)],'#69785b'); poly([(251,44),(246,40),(250,40)],'#809368'); poly([(252,42),(256,38),(256,41)],'#809368')
    # Hung bunting droops across the reading corner.
    line([(50,16),(64,21),(80,22),(95,20),(115,14)],SHADE)
    for x,y,c in [(55,18,'#c7836d'),(65,21,'#cda763'),(77,22,'#789c94'),(89,21,'#cf8776'),(102,18,'#e2b66b')]: poly([(x,y),(x+6,y),(x+3,y+6)],c)
    # Oval woven rug with braided edging, border diamonds and fringe.
    for x in range(110,243,4):
        dx=(x-177)/68
        for s in (-1,1):
            yy=176+s*20*math.sqrt(max(0,1-dx*dx)); line([(x,yy),(x-1,yy+s*3)],'#e4bb8d')
    for rx,ry,c in [(70,21,'#967456'),(69,20,'#e5c195'),(66,18,'#a96256'),(64,17,'#ce8970'),(60,15,'#f0ce9b'),(58,14,'#b87561'),(54,12,'#c88971')]: d.ellipse((177-rx,176-ry,177+rx,176+ry),fill=c)
    for x in range(137,223,10):
        for yy in (169,183): poly([(x-2,yy),(x,yy-1),(x+2,yy),(x,yy+1)],'#e0ae85')
    room.save(OUT/'room.png')

    d=ImageDraw.Draw(props)
    # Low bookcase with differently bound books and a potted daisy.
    box(56,78,55,48,WOOD,INK); box(59,81,49,37,SHADE); box(58,122,5,5,SHADE); box(104,122,5,5,SHADE)
    colors=['#8eaaa0','#cf9276','#d7b571','#8692a1','#ba786d','#a5ad79']
    for y,n in [(97,9),(117,7)]:
        x=61
        for i in range(n):
            w=rng.randrange(3,6); h=rng.randrange(9,16); c=colors[(i+y)%len(colors)]
            box(x,y-h,w,h,c); box(x,y-h+2,w,1,'#eed3a4'); box(x+1,y-3,1,2,LIGHT); x+=w+1
        box(58,y,51,3,LIGHT); box(58,y+2,51,1,WOOD)
    box(54,75,59,5,LIGHT, SHADE); pot(68,73,1,True)
    box(87,71,16,3,'#66887c'); box(90,68,14,3,'#d49373')
    # Desk and chair. A monitor, pencil mug, drawer and knurled brass handle.
    for x in [141,205]: box(x,100,4,24,WOOD,SHADE)
    box(142,100,65,7,WOOD,SHADE); box(182,103,22,10,'#c38c61',SHADE); box(191,106,5,2,CREAM)
    poly([(139,94),(207,94),(212,99),(211,102),(136,102),(136,98)],LIGHT,SHADE)
    box(154,75,28,19,'#e4c39a',INK); box(157,77,22,13,'#39535b'); box(158,78,20,1,'#607c7b'); box(161,82,5,1,'#91c4b4'); box(161,85,10,1,'#72998e'); box(166,93,4,3,SHADE); box(161,95,14,2,WOOD)
    for x,y,c in [(198,85,'#b65d52'),(201,83,'#547d70'),(203,86,'#a87c55')]: line([(x,y),(200,94)],c,2)
    box(196,90,9,7,'#869b88',SHADE); box(144,94,8,2,'#c07c65')
    box(166,114,3,14,SHADE); box(180,114,3,14,SHADE); box(163,112,22,5,'#c99067',SHADE); box(165,108,17,5,'#869d86',SHADE)
    # Bed in perspective. Warm patchwork, turned feet and a tucked pillow.
    poly([(261,98),(301,98),(321,153),(254,153)],WOOD,INK)
    box(260,89,44,24,'#b57e58',SHADE); box(258,87,48,4,LIGHT,SHADE)
    for x in range(264,302,7): box(x,93,2,12,'#c58f64')
    poly([(261,102),(302,102),(318,147),(254,147)],'#e4c9a0',SHADE)
    poly([(264,103),(297,103),(300,111),(263,111)],'#fff0c6','#bb9c80'); line([(267,105),(294,105)],'#ecceab')
    poly([(261,113),(306,113),(319,146),(255,146)],'#b96f60',SHADE)
    for yy in range(115,145,7):
        lo=round(261-(yy-113)*.17); hi=round(305+(yy-113)*.34)
        line([(lo,yy),(hi,yy)],'#db9a7a'); line([(lo,yy+1),(hi,yy+1)],'#c6856b')
        for xx in range(lo+4+(yy%2)*3,hi-2,9): line([(xx-1,yy+4),(xx,yy+3),(xx+1,yy+4)],'#ecc29a')
    box(253,146,67,6,WOOD,SHADE); box(254,146,65,2,LIGHT); box(254,152,5,7,SHADE); box(315,152,5,7,SHADE)
    # Bedside lamp and a little toy chest with visible wooden building blocks.
    box(231,102,18,5,LIGHT,SHADE); box(232,107,3,10,SHADE); box(245,107,3,10,SHADE)
    box(239,91,2,10,WOOD); box(235,100,10,2,SHADE); poly([(235,83),(244,83),(249,93),(230,93)],'#f4c578',SHADE); box(232,92,15,2,'#ffe3a2')
    # Pack the plant away from the bed so both can occlude Moku independently.
    pot(24,184,2); box(9,187,31,2,SHADE); box(12,189,3,4,WOOD); box(35,189,3,4,WOOD)
    box(47,166,34,17,'#ac7e5c',SHADE); box(50,165,28,4,SHADE)
    box(51,161,8,7,'#c47d66',SHADE); poly([(60,165),(65,157),(70,165)],'#849d95',SHADE); d.ellipse((69,159,77,168),fill='#d6ac65',outline=SHADE)
    box(45,168,38,4,LIGHT,SHADE); box(48,173,32,8,'#c5976c'); box(60,173,7,3,'#e6c797'); box(46,182,36,2,SHADE)
    props.save(OUT/'furniture.png')


def bake_moku(src):
    """Shared-depth projection of every visible slice and the curved face decal."""
    rig=json.loads((src/'moku3d.json').read_text())
    cx,cy,_=rig['center']; parts={}
    for part in rig['parts']:
        w,l,h=(part[k] for k in ('w','l','h'))
        strip=np.asarray(Image.open(src/part['slices']).convert('RGBA'))
        if strip.shape[:2] != (l,w*h): raise ValueError(part['slices'])
        yy,xx=np.nonzero(strip[:,:,3]>127); ox,oy,oz=part['offset']
        xyz=np.array([xx%w+ox-cx, yy+oy-cy, xx//w+oz],dtype=float)
        normals=np.asarray(Image.open(src/part['normals']).convert('RGB'))[yy,xx]/127.5-1
        parts[part['name']]=(xyz,strip[yy,xx,:3],normals)
    faces={}
    for name in ('idle','working','happy','sleepy','blink'):
        im=np.asarray(Image.open(src/rig['faces'][name]['file']).convert('RGBA'))
        sampled=np.repeat(np.repeat(im,3,axis=0),3,axis=1)
        v,u=np.nonzero(sampled[:,:,3]>127); x=((u-1)/3-(im.shape[1]-1)/2)*.92; z=31-(v-1)/3*.95
        surfaces=[]
        for shape in rig['bodyShape'].values():
            a,b,c=shape['c']; rx,ry,rz=shape['r']; q=1-((cx+x-a)/rx)**2-((z-c)/rz)**2
            surfaces.append(np.where(q>=0,b+ry*np.sqrt(np.maximum(0,q))-cy,-100))
        y=np.maximum.reduce(surfaces); keep=y>-50
        faces[name]=(np.array([x[keep],y[keep]+1.7,z[keep]]), sampled[v,u,:3][keep])
    modes=['idle','step_l','step_r','working','typing','happy','sleepy','blink']
    atlas=Image.new('RGBA',(48*16,56*len(modes)))
    for row,mode in enumerate(modes):
        for turn in range(16):
            yaw=turn*math.tau/16; ct,st=math.cos(yaw),math.sin(yaw)
            points=[]; colors=[]
            for name,(xyz,rgb,normals) in parts.items():
                if name=='flame_angry' or (name=='holo_kbd' and mode not in ('working','typing')): continue
                x,y,z=xyz.copy(); side=-1 if name.endswith('_l') else 1
                if mode.startswith('step') and name.startswith(('foot','hand')):
                    phase=side if mode=='step_l' else -side
                    y+=phase*(2.8 if name.startswith('foot') else -1.8); z+=max(0,phase)*1.5
                if mode in ('working','typing') and name.startswith('hand'):
                    y+=5; z-=3+(mode=='typing' and side==1)*3
                if mode=='happy' and name.startswith('hand'): x+=side*2; z+=8
                points.append((x,y,z)); nx,ny,nz=normals.T
                light=.93+.19*((ct*nx-st*ny)*-.5+(st*nx+ct*ny)*.44+nz*.72)
                colors.append(np.clip(rgb*light[:,None],0,255))
            face={'step_l':'idle','step_r':'idle','typing':'working'}.get(mode,mode)
            if ct>0:
                xyz,rgb=faces[face]; points.append(xyz); colors.append(rgb)
            x,y,z=np.concatenate(points,axis=1); color=np.concatenate(colors)
            depth_y=x*st+y*ct; sx=np.rint(23.5+x*ct-y*st).astype(int); sy=np.rint(44+depth_y*.42-z*.91).astype(int)
            order=np.argsort(depth_y*.91+z*.42,kind='stable'); order=order[(sx[order]>=0)&(sx[order]<48)&(sy[order]>=0)&(sy[order]<56)]
            tile=np.zeros((56,48,4),dtype=np.uint8); tile[sy[order],sx[order],:3]=color[order]; tile[sy[order],sx[order],3]=255
            image=Image.fromarray(tile); outline=Image.new('RGBA',image.size,(47,46,56,0)); outline.putalpha(image.getchannel('A').filter(ImageFilter.MaxFilter(3))); outline.alpha_composite(image)
            atlas.paste(outline,(turn*48,row*56))
    atlas.save(OUT/'moku.png')


if __name__=='__main__':
    OUT.mkdir(exist_ok=True,parents=True)
    paint_room()
    bake_moku(Path(sys.argv[1]))
