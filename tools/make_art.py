"""Draw the original harbour landscape and horizontal sprite sheets at native resolution."""
from pathlib import Path
from PIL import Image, ImageDraw
import math, random, json, base64
root=Path(__file__).resolve().parents[1]
assets=root/'site/assets'
rng=random.Random(41)
def strip(name,w,h,n,paint):
    sheet=Image.new('RGBA',(w*n,h))
    for z in range(n):
        layer=Image.new('RGBA',(w,h));paint(ImageDraw.Draw(layer),z);sheet.paste(layer,(w*z,0))
    sheet.save(assets/(name+'.png'))
def boat(d,z):
    if z<6:
        inset=max(0,3-z)
        hull=[(3+inset,4),(18-inset,4),(20-inset,9),(20-inset,25),(15,35-inset),(11,39-inset),(6,34-inset),(1+inset,25),(1+inset,10)]
        d.polygon(hull,fill=['#183e49','#24474e','#b74837','#ef744b','#f69b60','#fce0a4'][z])
        if z==5:
            d.rectangle((4,7,17,24),fill='#9d654e');d.line((9,26,11,34),fill='#be8e64')
    if 6<=z<=12:
        d.rectangle((4,12,17,23),fill='#674c45' if z in (6,12) else '#ffd99c')
        if 8<=z<=11:
            d.rectangle((4,14,17,20),fill='#29596a');d.rectangle((6,12,15,23),fill='#3a7280')
            d.line((7,22,8,22),fill='#9bd9d2')
        if z==12:d.rectangle((3,11,18,24),fill='#ffb369')
    if 13<=z<=15:d.rectangle((6,13,15,21),fill='#ce6345' if z<15 else '#ed8d51')
    if 16<=z<=20:d.rectangle((8,14,10,16),fill='#344954')
    if z==21:d.rectangle((8,14,10,16),fill='#d6dad0')
def phone(d,z):
    if z<5:
        d.rounded_rectangle((1,1,27,49),4,fill=['#465563','#667a87','#89989f','#b6c6c7','#192d3c'][z])
    if z==4:
        d.rounded_rectangle((3,3,25,46),3,fill='#4794a7')
        for i in range(4):d.polygon([(3,23+i*4),(25,9+i*3),(25,21+i*3),(3,35+i*4)],fill=['#56b9ac','#86c49e','#efbe82','#e49478'][i])
        d.rounded_rectangle((10,4,18,6),1,fill='#273a49');d.line((10,44,18,44),fill='#ffecd9')
strip('launch',22,40,22,boat);strip('phone',29,51,5,phone)
def landscape():
    im=Image.new('RGB',(440,208),'#f5c896');d=ImageDraw.Draw(im)
    def poly(points,col):d.polygon(points,fill=col)
    def box(x,y,w,h,col):d.rectangle((x,y,x+w-1,y+h-1),fill=col)
    for y,c in [(0,'#9ab7ae'),(19,'#b4c5b3'),(42,'#d9cbb1'),(61,'#f1c59e'),(78,'#f3b889')]:box(0,y,440,210-y,c)
    d.ellipse((297,8,351,62),fill='#ffe3a0')
    for x,y,w in [(13,21,44),(31,25,63),(104,9,42),(239,29,26),(365,14,37),(318,38,75),(180,49,40)]:
        for i in range(4):box(x+5*i,y-i*2,w-i*6,2,'#efdbc0')
    for y,col,amp in [(77,'#b8aa9d',22),(84,'#9f9991',16),(91,'#778f8b',12)]:
        points=[(x,y-int((1+math.sin(x*.033+y))*.5*amp)-rng.randint(0,4)) for x in range(-4,447,5)]
        poly([(0,99),*points,(440,99)],col)
    box(0,91,440,117,'#4b9191');box(0,107,440,26,'#408b8c');box(0,132,440,77,'#357d81')
    for i in range(1200):
        y=rng.randrange(93,208);x=rng.randrange(440);w=rng.randrange(1,3+int((y-90)/10))
        color=rng.choice(['#689e95','#73aaa0','#39878a','#438489'])
        if abs(x-325)<(y-75)*.39 and rng.random()<.65:color=rng.choice(['#d9b286','#e7c796','#adad91'])
        box(x,y,w,1,color)
    def island(x,y,size):
        for j,(offset,c) in enumerate([(7,'#416e72'),(4,'#514e49'),(1,'#976b55'),(-2,'#ba8c62'),(-4,'#afad73')]):
            poly([(x-size,y+offset),(x-size*.68,y-6+offset),(x+size*.18,y-11+offset),(x+size*.82,y-5+offset),(x+size,y-1+offset),(x+size*.5,y+3+offset),(x-size*.56,y+4+offset)],c)
        for i in range(size//2):
            xx=x+rng.randrange(-size//2,size//2);yy=y+rng.randrange(-8,0);box(xx,yy,3,1,'#898f61')
    def pine(x,y,h):
        box(x-1,y-6,3,8,'#665b49')
        for off,c in [(0,'#365b58'),(-3,'#487369')]:
            poly([(x-h//3,y-3+off),(x-h//6,y-11+off),(x-h//4,y-10+off),(x,y-h+off),(x+h//4,y-9+off),(x+h//6,y-10+off),(x+h//3,y-3+off)],c)
    island(106,111,100);island(402,103,58)
    for x in [20,31,45,53,71,80,147,159,175,370,378,392,412,430]:
        pine(x,101+rng.randrange(0,5),rng.randint(13,28))
    # Octagonal lantern room, gallery rail and alternating red / ivory masonry.
    x=109
    for k in range(41):
        width=9-int(k/12);col='#f7e1af' if k//10%2==0 else '#ca694c'
        box(x-width,102-k,2*width+1,1,col);box(x+width-3,102-k,4,1,'#baa383' if k//10%2==0 else '#9d5146')
    box(x-9,59,19,4,'#40565a');box(x-6,51,13,8,'#f8ca79')
    for a in [-7,0,6]:box(x+a,50,2,10,'#465a5b')
    poly([(x-10,51),(x,44),(x+10,51)],'#975343');box(x,41,1,5,'#544d48')
    for yy in [69,82,94]:box(x-2,yy,3,4,'#48595a')
    # Keeper's cottage and a timber landing.
    box(127,88,20,14,'#e5be8e');poly([(123,89),(136,78),(151,89)],'#a25945')
    box(133,94,4,8,'#5b6258');box(141,92,4,4,'#547975')
    for x in range(147,206,9):box(x,109,2,10,'#675746')
    box(144,108,67,3,'#bd9468')
    for x,y in [(204,35),(211,31),(250,53),(278,22),(288,25)]:
        d.line([(x-3,y-1),(x,y+1),(x+3,y-1)],fill='#646f68')
    return im
landscape().save(assets/'harbor.png')
def stamp_stack(scene,sheet,count,x,y,scale,rotation,squash=.56,lift=.82,gap=0):
    w=sheet.width//count;h=sheet.height
    for i in range(count):
        frame=sheet.crop((i*w,0,(i+1)*w,h))
        if gap and i in (2,3):
            d=ImageDraw.Draw(frame);d.rectangle((4,8,23,42),fill='#254449')
            if i==2:
                for j in range(7):d.line((6,10+j*3,14+j,10+j*3),fill='#c99d66')
        frame=frame.rotate(rotation,expand=True,resample=Image.Resampling.NEAREST)
        frame=frame.resize((int(frame.width*scale),max(1,int(frame.height*scale*squash))),Image.Resampling.NEAREST)
        scene.paste(frame,(round(x-frame.width/2),round(y-frame.height/2-i*(lift*scale+gap))),frame)
boat_sheet=Image.open(assets/'launch.png');phone_sheet=Image.open(assets/'phone.png')
sea=Image.open(assets/'harbor.png');draw=ImageDraw.Draw(sea)
for i in range(35):
    x=230+i*2;y=150-i*.5
    draw.line((x,y+math.sin(i)*3,x+rng.randrange(2,9),y+math.sin(i)*3),fill=rng.choice(['#a4c5ae','#75a89d']))
stamp_stack(sea,boat_sheet,22,215,158,1.75,62)
sea.save(assets/'tide-cover.png')
def cover(name,sheet,n,colors,scale,angle,y,gap=0):
    im=Image.new('RGB',(330,176),colors[0]);d=ImageDraw.Draw(im)
    for x in range(-180,520,20):
        d.line((x,176,x+230,50),fill=colors[1]);d.line((x,176,x-230,50),fill=colors[1])
    d.ellipse((100,y-6,233,y+13),fill=colors[1])
    stamp_stack(im,sheet,n,165,y,scale,angle,gap=gap)
    im.save(assets/(name+'-cover.png'))
cover('launch',boat_sheet,22,['#98b5ad','#8aaaa4'],3.5,-46,121)
cover('pocket',phone_sheet,5,['#a8adb7','#999fab'],2.35,33,131,15)
