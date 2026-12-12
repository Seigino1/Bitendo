from pathlib import Path
import base64, json
root=Path(__file__).resolve().parents[1]
site=root/'site'
def add_example(id,title,category,desc,source,cover,layers=1):
    if source.endswith('.html'):
        data=(root/'examples'/source).read_text(encoding='utf-8')
        if source == 'moku/index.html':
            folder = root / 'examples' / 'moku'
            for image in ('room.png', 'furniture.png', 'moku.png'):
                encoded = base64.b64encode((folder / image).read_bytes()).decode()
                data = data.replace(f'src="{image}"', f'src="data:image/png;base64,{encoded}"')
            data = data.replace('<script src="room.js"></script>', '<script>' + (folder / 'room.js').read_text(encoding='utf-8') + '</script>')
        else:
            for name in ['harbor','launch','phone']:
                data=data.replace('@'+name,'data:image/png;base64,'+base64.b64encode((site/'assets'/(name+'.png')).read_bytes()).decode())
        content=data.encode()
    else:content=(site/'assets'/source).read_bytes()
    entry=dict(id=id,title=title,category=category,description=desc,author='Bitendo',cover=cover,layers=layers)
    (site/'works'/(id+'.json')).write_text(json.dumps({'data':base64.b64encode(content).decode()},separators=(',',':')),encoding='utf-8')
    return entry
entries=[
    add_example('bahoudu','八候渡 · 乾卦试玩','games','推窗入乾，走进雾谷与云桥。用脚步、索绳、风、灯和回望走过六爻。','bahoudu.html','assets/bahoudu-cover.png'),
    add_example('moku-room','Moku 的小屋','games','陪 Moku 在自己的像素小屋里散步、推火车、读绘本，累了就钻进被窝。','moku/index.html','assets/moku-room-cover.png'),
    add_example('tide','潮汐来信','games','驾驶一艘橘红色邮船，沿灯塔海岸寻找五座浮标，把来信送到海上。','tide.html','assets/tide-cover.png'),
    add_example('launch','灯塔邮船','models','22 张水平切片叠成一艘沿岸邮船，甲板、驾驶舱和烟囱均可旋转查看。','launch.png','assets/launch-cover.png',22),
    add_example('pocket','掌上剖面','other','转动这部像素手机，再拉开五层结构，查看中框、主板、电池与屏幕的位置。','pocket.html','assets/pocket-cover.png')]
catalog=site/'catalog.json'
community=[item for item in json.loads(catalog.read_text(encoding='utf-8')) if item['id'].startswith('community-')] if catalog.exists() else []
catalog.write_text(json.dumps(community+entries,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
