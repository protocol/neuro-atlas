"""Replay on a loopback production build with an owned browser-harness tab."""
# browser-harness injects browser functions into this script's namespace.
# pyright: reportUndefinedVariable=false
import base64
import json
import os
import time
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image, ImageChops

origin = os.environ['ATLAS_NATIVE_ORIGIN']
parsed = urlsplit(origin)
assert parsed.scheme == 'http' and parsed.hostname == '127.0.0.1' and parsed.port and not any((parsed.username, parsed.path, parsed.query, parsed.fragment))
out = Path(os.environ['ATLAS_NATIVE_OUT'])
out.mkdir(exist_ok=True)
path = '/neuro-atlas/field-velocity/neural-recording-hours-selected-datasets'
canonical = 'https://www.plneuro.xyz' + path
chart = '[data-graph-chart] .draft-plot-svg'
tusz = 'tusz-scalp-eeg-2020-05-09'
expected = ['Neuralink >50,000 h', 'TUSZ releases', 'AJILE12', 'POYO-1 >100 h', 'JapanEEG', 'BrainGate T15 ≈3,800 h', 'CNeuroMod subset']

def q(body):
    return js('(() => {'+body+'})()')

def until(body, note):
    for _ in range(160):
        result = q(body)
        if result:
            return result
        time.sleep(.075)
    raise AssertionError(note)

def click(selector):
    sel = json.dumps(selector)
    q(f'document.querySelector({sel}).scrollIntoView({{block:"center",behavior:"instant"}});')
    xy = until(f'const p=document.querySelector({sel});const r=p.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return !p.disabled && p.contains(document.elementFromPoint(x,y)) && [x,y];', selector)
    click_at_xy(*xy)

geom = r'''
const box = n => {const {x,y,width,height} = n.getBBox();return {x,y,r:x+width,b:y+height};};
const plot = root.querySelector('[data-study-label]').ownerSVGElement;
const v = plot.viewBox.baseVal;
const labels = [...root.querySelectorAll('[data-study-label]')].map(n=>({id:n.dataset.studyLabel,value:n.textContent,box:box(n)}));
const marks = [...root.querySelectorAll('[data-source-observation]')].map(n=>({id:n.dataset.sourceObservation,x:+n.getAttribute('cx'),y:+n.getAttribute('cy'),r:+n.getAttribute('r')}));
const others = [...plot.querySelectorAll('.draft-plot-tick,.draft-plot-axis-title')].map(n=>({id:n.textContent,box:box(n)}));
const overlaps=[];
const hits=(a,b)=>Math.min(a.r,b.r)-Math.max(a.x,b.x)>1 && Math.min(a.b,b.b)-Math.max(a.y,b.y)>1;
for (const [i,l] of labels.entries()) {
  if(l.box.x<v.x-1 || l.box.r>v.x+v.width+1 || l.box.y<v.y-1 || l.box.b>v.y+v.height+1) overlaps.push([l.id,'frame',l.box]);
  for(const m of [...labels.slice(i+1), ...others]) if(hits(l.box,m.box)) overlaps.push([l.id,m.id]);
  for(const p of marks) {
    const dx=Math.max(l.box.x-p.x,0,p.x-l.box.r),dy=Math.max(l.box.y-p.y,0,p.y-l.box.b);
    if(Math.hypot(dx,dy)<p.r) overlaps.push([l.id,'mark',p.id]);
  }
}
for(const l of root.querySelectorAll('[data-annotation-leader]')) {
  const id=l.dataset.annotationLeader;
  const [x,y,ex,ey]=['x1','y1','x2','y2'].map(n=>+l.getAttribute(n));
  const source=marks.find(m=>m.id===id);
  if(!source || x!==source.x || y!==source.y) overlaps.push([id,'wrong leader origin']);
  for(const m of marks) {
    // Neighboring releases in the same TUSZ ring are intentionally coincident.
    if(m.id===id || (id.startsWith('tusz-') && m.id.startsWith('tusz-') && Math.hypot(x-m.x,y-m.y)<14)) continue;
    const dx=ex-x,dy=ey-y,t=Math.max(0,Math.min(1,((m.x-x)*dx+(m.y-y)*dy)/(dx*dx+dy*dy)));
    if(Math.hypot(m.x-x-t*dx,m.y-y-t*dy)<m.r) overlaps.push([id,'leader passes mark',m.id]);
  }
}
const paths=[...plot.querySelectorAll('polyline')];
if(paths.length!==1) throw Error('Expected exactly one connected TUSZ series');
return {labels,marks,overlaps,width:v.width,series:paths[0].getAttribute('points'),scope:root.querySelector('[data-study-scope]').textContent};
'''

capture = r'''
window.__png = window.__svg = null;
const original=URL.createObjectURL;
URL.createObjectURL=function(blob){if(blob.type.startsWith('image/svg+xml')) blob.text().then(s=>window.__svg=s);return original.call(this,blob)};
document.addEventListener('click',async e=>{
  const link=e.target.closest('a[download]');if(!link?.download.startsWith('neuro-atlas-'))return;
  e.preventDefault();const blob=await(await fetch(link.href)).blob();const r=new FileReader();r.onload=()=>window.__png=r.result;r.readAsDataURL(blob);
},true);
'''

# Transform only the known footer text on the captured source SVG and then
# crop at the existing branding-safe boundary, just as the article did before.
def article_figure(native):
    value = js('return (async()=>{'+f'const canonical={json.dumps(canonical)},nativeWidth={native.width};'+r'''
      const xml=new DOMParser().parseFromString(window.__svg,'image/svg+xml');const root=xml.documentElement;
      const footer=root.querySelector('[data-export-footer]');
      const urlText=[...footer.children].filter(n=>n.localName==='text' && !n.hasAttribute('data-export-info'));
      const previous=new URL(urlText.map(n=>n.textContent).join(''));
      const chunks=canonical.match(/.{1,85}/g);
      if(previous.origin!==location.origin || previous.pathname!==location.pathname || previous.search || previous.hash || urlText.length!==chunks.length) throw Error('Unexpected footer');
      urlText.forEach((node,i)=>node.textContent=chunks[i]);
      const blob=new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'});
      const obj=URL.createObjectURL(blob);
      try {
        const image=new Image();image.src=obj;await image.decode();
        const height=Number(root.getAttribute('data-export-crop-bottom'));
        if(height<=0 || height>=image.naturalHeight) throw Error('Bad branding-safe crop');
        const scale=nativeWidth/image.naturalWidth;
        const canvas=document.createElement('canvas');canvas.width=nativeWidth;canvas.height=Math.round(scale*height);
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,Math.round(scale*image.naturalHeight));
        return {png:canvas.toDataURL('image/png'), footerY:scale*Number(footer.querySelector('line').getAttribute('y1'))};
      } finally {URL.revokeObjectURL(obj);}
    })()''')
    file = out/'year-in-review-recording-hours.png'
    file.write_bytes(base64.b64decode(value['png'].split(',',1)[1]))
    with Image.open(file) as candidate:
        delta=ImageChops.difference(native.convert('RGB').crop((0,0,candidate.width,candidate.height)),candidate.convert('RGB')).getbbox()
        assert candidate.width==native.width and candidate.height<native.height and delta and delta[1]>value['footerY'], delta

records=[]
new_tab('about:blank'); mine=ensure_real_tab()['targetId']; cdp('Page.bringToFront')
try:
    for width,height in [(1440,1000),(1024,900),(390,844),(320,760)]:
        cdp('Emulation.setDeviceMetricsOverride',width=width,height=height,deviceScaleFactor=1,mobile=False)
        goto_url('about:blank');wait_for_load();goto_url(origin+path);wait_for_load()
        until(f'const p=document.querySelector({json.dumps(chart)});return p?.querySelectorAll("[data-study-label]").length===7 && p.viewBox.baseVal.width===Math.max(560,Math.round(p.closest("figure").getBoundingClientRect().width)) && document.fonts.status==="loaded";', 'chart hydration')
        assert q('return document.querySelector("h1").textContent==="Neural recording hours — selected datasets";')
        live=q(f'const root=document.querySelector({json.dumps(chart)});'+geom)
        assert [x['value'] for x in live['labels']]==expected and len(live['marks'])==14 and len(live['series'].split())==8,live
        assert not live['overlaps'],(width,'live',live['overlaps'])
        assert q('''const p=document.querySelector('[data-study-scope-mobile]'),g=document.querySelector('[data-study-scope]').parentElement;
          return !p.closest('[data-inspector-plot-scroll]') && (getComputedStyle(p).display==='none') === (innerWidth>=768) && (getComputedStyle(g).display==='none') === (innerWidth<768);''')
        assert q('return document.documentElement.scrollWidth<=innerWidth;')
        if width==1440: capture_screenshot(path=str(out/'desktop.png'))
        if width==390:
            assert q('const e=document.querySelector(".graph-plot-scroll");e.scrollLeft=e.scrollWidth;return e.scrollLeft>0;')
            q('document.querySelector(".graph-plot-scroll").scrollIntoView({block:"center",behavior:"instant"});')
            capture_screenshot(path=str(out/'mobile-panned.png'))
        q(capture)
        click('[data-download-chart]')
        try:
            until('return !!window.__png && !!window.__svg;', 'native PNG and SVG')
        except AssertionError as e:
            state=q('return {status:document.querySelector("[data-chart-share] [role=status]")?.textContent,svg:!!window.__svg,png:!!window.__png};')
            raise AssertionError((width, str(e), state)) from e
        file=out/f'{width}-download.png'
        file.write_bytes(base64.b64decode(q('return window.__png;').split(',',1)[1]))
        exported=q('''const original=new DOMParser().parseFromString(window.__svg,'image/svg+xml').documentElement;
          const wrapper=document.createElement('div');wrapper.style.cssText='position:fixed;left:-6000px;top:0;';
          const root=wrapper.appendChild(document.importNode(original,true));document.body.append(wrapper);
          try {const measurements=(()=>{'''+geom+'''})();return {...measurements, coverage:root.querySelectorAll('[data-export-point-id]').length,badges:root.querySelectorAll('[data-export-point-key-badge], [data-annotation-key]').length};} finally {wrapper.remove();}''')
        assert live['marks']==exported['marks'] and live['scope']==exported['scope'] and live['series']==exported['series'] and not exported['overlaps'],(width,exported['overlaps'])
        assert exported['coverage']==14 and exported['badges']==0
        with Image.open(file) as im:
            assert im.width==2400 and im.convert('RGB').getpixel((0,0))==(255,255,255),im.size
            if width==1440: article_figure(im)
            info={'viewport':width,'labels':len(live['labels']),'marks':len(live['marks']),'coverageRows':exported['coverage'],'png':im.size}
        records.append(info);print(json.dumps(info),flush=True)
        if width==1440:
            click('[data-copy-chart]')
            assert until('const t=document.querySelector("[data-chart-share] [role=status]")?.textContent ?? "";return /copied|failed/i.test(t) && t;','copy PNG result')=='PNG copied.'
            previous=js("return navigator.permissions.query({name:'clipboard-read'}).then(p=>p.state)")
            cdp('Browser.setPermission',permission={'name':'clipboard-read'},setting='granted',origin=origin)
            try:
                clip=js('''return navigator.clipboard.read().then(async items=>{const item=items[0];const blob=await item.getType('image/png');return {types:item.types,data:await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob)})};})''')
            finally:
                cdp('Browser.setPermission',permission={'name':'clipboard-read'},setting=previous,origin=origin)
            assert clip['types']==['image/png'],clip['types']
            import io
            with Image.open(io.BytesIO(base64.b64decode(clip['data'].split(',',1)[1]))) as copied, Image.open(file) as saved:
                assert copied.size==saved.size and ImageChops.difference(copied.convert('RGB'),saved.convert('RGB')).getbbox() is None
            click(f'{chart} [data-study-label="{tusz}"]')
            until('const s=document.querySelector("[data-inspector-point][data-pinned]")?.textContent;return s?.includes("TUSZ v1.5.2") && s.includes("2,608 sessions");','direct TUSZ label resolves to latest release')
            press_key('Escape')
            until('return !document.querySelector("[data-inspector-point][data-pinned]");','dismiss point')
    (out/'native-qa.json').write_text(json.dumps(records,indent=2)+'\n')
finally:
    cdp('Emulation.clearDeviceMetricsOverride')
    close_tab(mine)
