"""Validate one GitHub submission as data. Never run an uploaded work here."""
import base64
import io
import json
import os
import re
import sys
import urllib.request
import zipfile
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image

SITE=Path(__file__).resolve().parents[1]/'site'
MIB=1024*1024
MAX_ARCHIVE=10*MIB
ATTACH=r'https://github\.com/user-attachments/files/[0-9]+/[\w.%-]+\.zip'
class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        dest=urlsplit(newurl)
        host=dest.hostname or ''
        if dest.scheme!='https' or dest.username or dest.port not in (None,443) or not (
            host=='github.com' or host.endswith('.githubusercontent.com') or
            re.fullmatch(r'github-production-[a-z0-9-]+\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com',host)):
            raise ValueError('附件跳转地址不受支持。')
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def attachment(body):
    inline=re.search(r'^```bitendo\s*\n([A-Za-z0-9+/=]{1,4096})\n```',body,re.M)
    if inline:return base64.b64decode(inline[1],validate=True)
    link=re.search(ATTACH,body,re.I)
    if not link:raise ValueError('缺少作品包，请把网站生成的 ZIP 拖入投稿正文。')
    with urllib.request.build_opener(SafeRedirect).open(link[0],timeout=25) as response:
        data=response.read(MAX_ARCHIVE+1)
    if len(data)>MAX_ARCHIVE:raise ValueError('作品包超过 10 MiB。')
    return data

def clean_png(data,count):
    with Image.open(io.BytesIO(data)) as img:
        if img.format!='PNG' or getattr(img,'n_frames',1)!=1 or img.width%count or img.width//count>2048 or img.height>2048 or img.width*img.height>16_777_216:
            raise ValueError('PNG 尺寸或切片数量无效。')
        plain=img.convert('RGBA');plain.info.clear()
        dest=io.BytesIO();plain.save(dest,'PNG');return dest.getvalue()

def unpack(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names=z.namelist()
        if len(names)>3 or len(set(names))!=len(names) or not set(names)<=set(['manifest.json','cover.png','slices.png','index.html']):
            raise ValueError('作品包包含未知文件。')
        for info in z.infolist():
            limit={'manifest.json':8192,'cover.png':MIB}.get(info.filename,8*MIB)
            if not 0<info.file_size<=limit or info.compress_type not in (0,8):raise ValueError('文件尺寸或压缩方式无效。')
        m=json.loads(z.read('manifest.json'))
        for key,limit in [('title',64),('description',300)]:
            if not isinstance(m.get(key),str) or not 0<len(m[key].strip())<=limit:raise ValueError('请检查作品名称和介绍。')
        cat=m.get('category')
        if cat not in ['games','models','other']:raise ValueError('未知分区。')
        name='slices.png' if cat=='models' else 'index.html'
        if set(names)-{'manifest.json','cover.png'}!={name}:raise ValueError('作品内容与分区不匹配。')
        raw=z.read(name);count=m.get('layers',1)
        if type(count) is not int or not 1<=count<=128:raise ValueError('切片数量无效。')
        if cat=='models':raw=clean_png(raw,count)
        elif not re.search(r'<(?:!doctype\s+html|html|body|canvas|script)\b',raw.decode('utf-8-sig'),re.I):
            raise ValueError('需要可独立打开的 UTF-8 HTML。')
        cover=clean_png(z.read('cover.png'),1) if 'cover.png' in names else None
        if len(raw)>8*MIB or cover and len(cover)>MIB:raise ValueError('解码后作品超过文件大小限制。')
        meta=dict(category=cat,title=m['title'].strip(),description=m['description'].strip(),layers=count)
        tags=m.get('tags',[])
        if not isinstance(tags,list) or not all(isinstance(t,str) and t.strip() for t in tags):
            raise ValueError('请检查作品标签。')
        if tags:meta['tags']=list(dict.fromkeys(t.strip() for t in tags))
        controls=m.get('controls',{})
        if not isinstance(controls,dict) or not all(k.strip() and isinstance(v,str) and v.strip() for k,v in controls.items()):
            raise ValueError('请检查网页操作说明。')
        if controls:meta['controls']=controls
        return meta,raw,cover

def ingest(event):
    issue=event['issue'];number=int(issue['number']);id=f'community-{number}'
    path=SITE/'catalog.json';catalog=json.loads(path.read_text())
    if any(item['id']==id for item in catalog):return
    meta,raw,cover=unpack(attachment(issue['body'] or ''))
    cover_path=f'works/{id}.png' if cover else ''
    if cover:(SITE/cover_path).write_bytes(cover)
    (SITE/'works'/f'{id}.json').write_text(json.dumps({'data':base64.b64encode(raw).decode()}))
    catalog.insert(0,dict(id=id,author=issue['user']['login'],cover=cover_path,**meta))
    path.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':
    try:ingest(json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text()))
    except Exception as error:
        # Messages from remote content and archives are never emitted as runner commands.
        print('投稿导入失败：请检查文件格式、附件和大小。',type(error).__name__,file=sys.stderr)
        sys.exit(1)
