import os, time, base64, json
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image, ImageChops

origin = os.environ.get('ATLAS_NATIVE_ORIGIN', 'http://127.0.0.1:39193')
parsed = urlsplit(origin)
assert parsed.scheme == 'http' and parsed.hostname == '127.0.0.1' and parsed.port and not any((parsed.username, parsed.path, parsed.query, parsed.fragment)), 'Loopback-only QA origin required'
out = Path(os.environ['ATLAS_NATIVE_OUT'])
out.mkdir(exist_ok=True)
slug = 'selected-published-connectomes-neuron-counts'
path = '/neuro-atlas/field-velocity/' + slug
canonical = 'https://www.plneuro.xyz' + path
chart = '[data-graph-chart] .draft-plot-svg'
copy = '[data-copy-chart]'
download = '[data-download-chart]'
records = []

def until(body, message, n=150):
    for _ in range(n):
        value = q(body)
        if value: return value
        time.sleep(.075)
    raise AssertionError(message)

def q(body):
    return js('(() => {'+body+'})()')

def click(selector):
    sel = json.dumps(selector)
    q(f'document.querySelector({sel}).scrollIntoView({{block:"center",behavior:"instant"}});')
    target = until(f'const p=document.querySelector({sel}); const r=p.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2; return !p.disabled && p.contains(document.elementFromPoint(x,y)) && [x,y];', selector)
    click_at_xy(*target)

geom = r'''
const bbox = n => {const {x,y,width,height} = n.getBBox();return {x,y,r:x+width,b:y+height};};
const plot = root.querySelector('[data-study-label]').ownerSVGElement;
const v = plot.viewBox.baseVal;
const labels = [...root.querySelectorAll('[data-study-label]')].map(n=>({id:n.dataset.studyLabel,value:n.textContent,box:bbox(n)}));
const marks = [...root.querySelectorAll('[data-source-observation]')].map(n=>({id:n.dataset.sourceObservation,x:+n.getAttribute('cx'),y:+n.getAttribute('cy'),r:+n.getAttribute('r')}));
const refLabels = [...plot.querySelectorAll('[data-anatomical-reference-label],.draft-plot-tick')].map(n=>({id:n.textContent,box:bbox(n)}));
const leaders = [...root.querySelectorAll('[data-annotation-leader]')].map(n=>({id:n.dataset.annotationLeader,x1:+n.getAttribute('x1'),x2:+n.getAttribute('x2'),y1:+n.getAttribute('y1'),y2:+n.getAttribute('y2')}));
const collisions=[];
const intersects=(a,b)=>Math.min(a.r,b.r)-Math.max(a.x,b.x)>1 && Math.min(a.b,b.b)-Math.max(a.y,b.y)>1;
const closeTo = (p,a,b) => { const dx=b.x-a.x,dy=b.y-a.y; const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
for (const [i,l] of labels.entries()) {
    if(l.box.x<v.x-1 || l.box.r>v.x+v.width+1 || l.box.y<v.y-1 || l.box.b>v.y+v.height+1) collisions.push([l.id,'frame',l.box]);
    for(const m of [...labels.slice(i+1), ...refLabels]) if(intersects(l.box,m.box)) collisions.push([l.id,m.id]);
    for(const p of marks) { const dx=Math.max(l.box.x-p.x,0,p.x-l.box.r),dy=Math.max(l.box.y-p.y,0,p.y-l.box.b);if(Math.hypot(dx,dy)<p.r) collisions.push([l.id,'mark',p.id]); }
}
for(const a of leaders) for(const m of marks) if(a.id!==m.id && closeTo(m,{x:a.x1,y:a.y1},{x:a.x2,y:a.y2})<m.r) collisions.push([a.id,'crosses mark',m.id]);
return {labels,marks,leaders,collisions,width:v.width,height:v.height,scope:root.querySelector('[data-study-scope]').textContent,refs:root.querySelectorAll('[data-anatomical-reference]').length};
'''

capture = r'''
window.__chartPng = null; window.__mainSvg = null;
const original = URL.createObjectURL;
URL.createObjectURL = function(blob) {
  if(blob.type.startsWith('image/svg+xml')) blob.text().then(s => window.__mainSvg=s);
  return original.call(this,blob);
};
document.addEventListener('click',async e=>{
  const a=e.target.closest('a[download]');if(!a||!a.download.startsWith('neuro-atlas-'))return;
  e.preventDefault();
  const blob=await(await fetch(a.href)).blob();const r=new FileReader();r.onload=()=>window.__chartPng=r.result;r.readAsDataURL(blob);
},true);
'''

def png(name, data):
    result = out / (name+'.png')
    result.write_bytes(base64.b64decode(data.split(',',1)[1]))
    with Image.open(result) as im:
        assert im.width == 2400 and im.getpixel((0,0))[:3]==(255,255,255), im.size
        return im.size

def article_figure():
    data = js('return (async()=>{'+f'const canonical={json.dumps(canonical)};'+r'''
      const svg=new DOMParser().parseFromString(window.__mainSvg,'image/svg+xml');
      const footer=svg.querySelector('[data-export-footer]');
      const link=[...footer.children].filter(node=>node.localName==='text' && !node.hasAttribute('data-export-info'));
      const local=new URL(link.map(e=>e.textContent).join(''));
      const chunks=canonical.match(/.{1,85}/g);
      if(local.origin!==location.origin || local.pathname!==location.pathname || local.search || local.hash || link.length!==chunks.length) throw Error('Unexpected article source footer');
      link.forEach((node,i)=>node.textContent=chunks[i]);
      const packed=new XMLSerializer().serializeToString(svg);
      const url=URL.createObjectURL(new Blob([packed],{type:'image/svg+xml'}));
      try {
        const img=new Image(); img.src=url; await img.decode();
        const canvas=document.createElement('canvas');canvas.width=2*img.naturalWidth;canvas.height=2*img.naturalHeight;
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
        return {png:canvas.toDataURL('image/png'),footerY:2*Number(footer.querySelector('line').getAttribute('y1')),url:link.map(e=>e.textContent).join('')};
      } finally {URL.revokeObjectURL(url);}
    })()''')
    assert data['url']==canonical
    png('year-in-review-connectomes',data['png'])
    with Image.open(out/'desktop-download.png') as a, Image.open(out/'year-in-review-connectomes.png') as b:
        assert a.size==b.size
        delta=ImageChops.difference(a.convert('RGB'),b.convert('RGB')).getbbox()
        assert delta and delta[1]>data['footerY'],delta

def inspect(name, refs):
    until(f'const p=document.querySelector({json.dumps(chart)});return p?.querySelectorAll("[data-study-label]").length===10 && p.viewBox.baseVal.width===Math.max(560,Math.round(p.closest("figure").getBoundingClientRect().width)) && p.querySelectorAll("[data-anatomical-reference]").length==={refs} && document.fonts.status==="loaded";', 'hydrated chart geometry and refs')
    live = q(f'const root=document.querySelector({json.dumps(chart)});'+geom)
    assert len(live['labels'])==len(live['marks'])==10, live
    assert live['refs']==refs and 'partial reconstructions' in live['scope'] and '2026 preprint v1' in live['scope']
    assert q('''const p=document.querySelector('[data-study-scope-mobile]'),g=document.querySelector('[data-study-scope]').parentElement;
      return p.textContent.includes('2026 preprint v1') && (innerWidth<768
        ? !p.closest('[data-inspector-plot-scroll]') && getComputedStyle(p).display!=='none' && getComputedStyle(g).display==='none'
        : getComputedStyle(p).display==='none' && getComputedStyle(g).display!=='none');'''), 'scope note must stay outside the phone scroller and appear only once'
    assert not live['collisions'], (name,'live',live['collisions'])
    visible_range = q('const f=document.querySelector(".graph-plot-scroll");return [f.scrollWidth,f.clientWidth,document.documentElement.scrollWidth,innerWidth];')
    assert visible_range[2] <= visible_range[3], visible_range
    if name=='desktop':
        q('window.scrollTo(0,0);');time.sleep(.3);capture_screenshot(path=str(out/'desktop.png'))
    if name=='mobile-390':
        assert visible_range[0]>visible_range[1]
        q('const f=document.querySelector(".graph-plot-scroll");f.scrollLeft=f.scrollWidth;window.scrollBy(0,380);');time.sleep(.3)
        assert q('const f=document.querySelector(".graph-plot-scroll");const b=f.getBoundingClientRect(),r=f.querySelector("[data-study-label=malecns-neurons-2025]").getBoundingClientRect();return r.right<=b.right && r.left>=b.left;')
        capture_screenshot(path=str(out/'mobile.png'))
    q('window.__chartPng=null;window.__mainSvg=null;');click(download)
    try:
        until('return !!window.__chartPng && !!window.__mainSvg;', 'native download blobs')
    except AssertionError as e:
        state = q('return {status:document.querySelector("[data-chart-share] [role=status]")?.textContent,svg:!!window.__mainSvg,png:!!window.__chartPng}')
        raise AssertionError((name, str(e), state)) from e
    size = png(name+'-download', q('return window.__chartPng;'))
    svg = q('return window.__mainSvg;')
    (out/(name+'-download.svg')).write_text(svg)
    export = q('''const actual=new DOMParser().parseFromString(window.__mainSvg,'image/svg+xml').documentElement;
      const wrapper=document.createElement('div');wrapper.style.cssText='position:fixed;left:-6000px;top:0;';
      const root=wrapper.appendChild(document.importNode(actual,true));document.body.append(wrapper);
      try {return (()=>{'''+geom+'''})();} finally {wrapper.remove();}''')
    assert live['marks']==export['marks'] and len(export['labels']) == 10, (live['marks'],export['marks'])
    assert export['scope']==live['scope'], 'Keep the entire note on the PNG even when it is outside the on-screen plot'
    assert not export['collisions'], (name,'export',export['collisions'])
    assert 'data-export-point-key' not in svg and 'data-export-footer' in svg
    record = {'case':name,'refs':refs,'png':size,'widths':visible_range,'labelCount':len(live['labels']),'sourceCount':len(live['marks'])}
    records.append(record); print(json.dumps(record),flush=True)

cases = [(1440,1000,'desktop'), (1024,870,'tablet'), (390,844,'mobile-390'), (320,760,'mobile-320')]
only = os.environ.get('ATLAS_NATIVE_CASES','').split(',')
if only[0]: cases = [x for x in cases if x[2] in only]
new_tab('about:blank'); mine=ensure_real_tab()['targetId']; cdp('Page.bringToFront')
try:
    for width,height,name in cases:
        cdp('Emulation.setDeviceMetricsOverride',width=width,height=height,deviceScaleFactor=1,mobile=False)
        goto_url('about:blank');wait_for_load();goto_url(origin+path+'?qa=labels193');wait_for_load()
        until(f'return !!document.querySelector({json.dumps(chart)}) && !!document.querySelector({json.dumps(download)});', 'dedicated chart and Download PNG')
        js('return document.fonts.ready.then(()=>true)')
        assert q(f'return location.pathname==={json.dumps(path)} && document.querySelector("h1").textContent.includes("Selected published connectomes");')
        q(capture)
        inspect(name,0)
        if name=='desktop':
            article_figure()
            cdp('Page.bringToFront'); click(copy)
            status=until('const t=document.querySelector("[data-chart-share] [role=status]")?.textContent ?? "";return /copied|failed/i.test(t) && t;', 'copy chart result')
            assert status=='PNG copied.',status
            previous=js("return navigator.permissions.query({name:'clipboard-read'}).then(p=>p.state)")
            cdp('Browser.setPermission',permission={'name':'clipboard-read'},setting='granted',origin=origin)
            try:
                clip=js('''return navigator.clipboard.read().then(async items=>{const item=items[0];const blob=await item.getType('image/png');return {types:item.types,data:await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob)})};})''')
            finally:
                cdp('Browser.setPermission',permission={'name':'clipboard-read'},setting=previous,origin=origin)
            assert clip['types']==['image/png'],clip['types']
            png('desktop-clipboard',clip['data'])
            with Image.open(out/'desktop-download.png') as a, Image.open(out/'desktop-clipboard.png') as b:
                assert a.size==b.size and ImageChops.difference(a.convert('RGB'),b.convert('RGB')).getbbox() is None
            label = f'{chart} [data-study-label="microns-neurons"]';click(label)
            until('return document.querySelector("[data-inspector-point] strong")?.textContent.includes("MICrONS");','MICrONS point source')
            assert q('return document.querySelector("[data-inspector-point][data-pinned]")?.textContent.includes("84,035");')
            press_key('Escape')
            click('[data-graph-chart] [data-neuron-reference-toggle]');inspect(name+'-refs-on',3)
            click('[data-graph-chart] [data-neuron-reference-toggle]')
            until('return !document.querySelector("[data-anatomical-reference]") && !new URL(location.href).searchParams.has("neuronRefs");','reference off restored')
        else:
            click('[data-graph-chart] [data-neuron-reference-toggle]');inspect(name+'-refs-on',3)
    (out/'native-qa.json').write_text(json.dumps(records,indent=2)+'\n')
finally:
    cdp('Emulation.clearDeviceMetricsOverride')
    close_tab(mine)
