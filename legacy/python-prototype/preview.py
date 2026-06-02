"""
preview.py — STL → Plotter SVG  (Three.js preview + Python SVG export)
Run: python preview.py  →  opens http://localhost:5050
"""
import http.server, socketserver, json, os, sys, threading, webbrowser
from urllib.parse import parse_qs, urlparse

PORT = 5050
UPLOADED = {"data": None, "name": ""}

sys.path.insert(0, os.path.dirname(__file__))
import stl2plotter as eng

# ── HTTP handler ──────────────────────────────────────────────────────────────

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def _send(self, code, ct, body):
        self.send_response(code)
        self.send_header('Content-Type', ct)
        self.end_headers()
        self.wfile.write(body if isinstance(body, bytes) else body.encode())

    def do_GET(self):
        p = urlparse(self.path)
        if p.path == '/':
            self._send(200, 'text/html', HTML)
        elif p.path == '/export':
            if UPLOADED["data"] is None:
                self._send(400, 'text/plain', 'No file uploaded'); return
            qs = parse_qs(p.query)
            def g(k, d): return qs.get(k, [str(d)])[0]
            mode  = g('mode', 'wireframe')
            rx    = float(g('rx', -20));  ry = float(g('ry', 30)); rz = float(g('rz', 0))
            angle = float(g('angle', 30)); n_sl = int(g('slices', 20))
            ha    = float(g('ha', 45));   hs   = float(g('hs', 10))
            sw    = float(g('sw', 0.5));  color = g('color', 'black')
            xray  = g('xray', '0') == '1'
            target_faces = int(g('targetFaces', 999999999))
            try:
                import tempfile, trimesh
                with tempfile.NamedTemporaryFile(suffix='.stl', delete=False) as f:
                    f.write(UPLOADED["data"]); tmp = f.name
                # compute pyvista decimate ratio from target face count
                raw = trimesh.load(tmp, process=True, force='mesh')
                total = len(raw.faces)
                if target_faces < total:
                    dec = max(0.0, min(0.99, 1.0 - target_faces/total))
                else:
                    dec = 0.0
                verts, faces, pts2d = eng.load_and_prep(tmp, dec, rx, ry, rz)
                os.unlink(tmp)
                if   mode == 'wireframe': lines = eng.mode_wireframe(verts,faces,pts2d,xray)
                elif mode == 'blueprint': lines = eng.mode_blueprint(verts,faces,pts2d,angle,xray)
                elif mode == 'slices':    lines = eng.mode_slices(verts,faces,pts2d,n_sl)
                elif mode == 'hatch':     lines = eng.mode_hatch(verts,faces,pts2d,ha,hs,xray)
                else:                     lines = eng.mode_outline(verts,faces,pts2d)
                name = UPLOADED["name"].replace('.stl','') + f'_{mode}.svg'
                svg  = eng.build_svg(lines, color, sw, UPLOADED["name"])
                self.send_response(200)
                self.send_header('Content-Type', 'image/svg+xml')
                self.send_header('Content-Disposition', f'attachment; filename="{name}"')
                self.end_headers(); self.wfile.write(svg.encode())
            except Exception as e:
                import traceback; traceback.print_exc()
                self._send(500, 'text/plain', str(e))
        else:
            self._send(404, 'text/plain', 'not found')

    def do_POST(self):
        if self.path == '/upload':
            body = self.rfile.read(int(self.headers['Content-Length']))
            bnd  = self.headers['Content-Type'].split('boundary=')[1].encode()
            for part in body.split(b'--' + bnd):
                if b'filename=' in part:
                    hdr, _, content = part.partition(b'\r\n\r\n')
                    data = content.rstrip(b'\r\n')
                    fn_s = hdr.find(b'filename="') + 10
                    fn_e = hdr.find(b'"', fn_s)
                    UPLOADED["data"] = data
                    UPLOADED["name"] = hdr[fn_s:fn_e].decode()
                    try:
                        import tempfile
                        with tempfile.NamedTemporaryFile(suffix='.stl',delete=False) as f:
                            f.write(data); tmp=f.name
                        import trimesh
                        m = trimesh.load(tmp, process=True, force='mesh')
                        os.unlink(tmp)
                        res = {"faces": len(m.faces), "verts": len(m.vertices)}
                    except Exception as ex:
                        res = {"error": str(ex), "faces": 0, "verts": 0}
                    self._send(200, 'application/json', json.dumps(res))
                    return
            self._send(400, 'text/plain', 'no file')
        else:
            self._send(404, 'text/plain', 'not found')

def run():
    with socketserver.TCPServer(("", PORT), Handler) as s:
        print(f"\n  STL → Plotter SVG  |  http://localhost:{PORT}\n  Ctrl+C to quit\n")
        threading.Timer(0.8, lambda: webbrowser.open(f"http://localhost:{PORT}")).start()
        s.serve_forever()

# ── HTML ──────────────────────────────────────────────────────────────────────

HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><title>STL → Plotter</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#0c0c0c;--panel:#141414;--b:#232323;--t:#d0d0d0;--dim:#555;--a:#4e9fff;--a2:#ff8c4e;--ok:#4eff9f}
body{font-family:'SF Mono',ui-monospace,monospace;background:var(--bg);color:var(--t);height:100vh;display:flex;flex-direction:column;overflow:hidden;font-size:12px}
header{padding:9px 16px;border-bottom:1px solid var(--b);display:flex;align-items:center;gap:14px;flex-shrink:0}
h1{font-size:11px;font-weight:600;letter-spacing:.1em;color:var(--a)}
.sub{font-size:10px;color:var(--dim)}
#main{display:flex;flex:1;overflow:hidden}
#bar{width:252px;min-width:252px;border-right:1px solid var(--b);overflow-y:auto;display:flex;flex-direction:column}
#bar::-webkit-scrollbar{width:3px}
#bar::-webkit-scrollbar-thumb{background:var(--b)}
#vp{flex:1;position:relative;overflow:hidden}
canvas{display:block;width:100%;height:100%}
.sec{padding:11px 13px;border-bottom:1px solid var(--b)}
.st{font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim);margin-bottom:8px}
.upl{border:1px dashed var(--b);border-radius:4px;padding:10px;text-align:center;cursor:pointer;color:var(--dim);transition:all .15s;display:block}
.upl:hover,.upl.drag{border-color:var(--a);color:var(--a)}
.upl input{display:none}
#fn{font-size:10px;color:var(--a2);margin-top:4px;word-break:break-all}
#fs{font-size:10px;color:var(--dim);margin-top:2px}
.mg{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.mb{padding:7px 3px;border:1px solid var(--b);background:transparent;color:var(--dim);font-family:inherit;font-size:10px;cursor:pointer;border-radius:3px;transition:all .15s;display:flex;flex-direction:column;align-items:center;gap:3px;line-height:1.2}
.mb:hover{border-color:var(--a);color:var(--t)}
.mb.on{border-color:var(--a);background:rgba(78,159,255,.09);color:var(--a)}
.p{margin-bottom:8px}
.ph{display:flex;justify-content:space-between;margin-bottom:3px}
.ph span{font-size:10px;color:var(--dim)}
.ph .v{color:var(--t);font-weight:600}
input[type=range]{width:100%;accent-color:var(--a);height:14px;cursor:pointer}
.row{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.row label{font-size:10px;color:var(--dim)}
input[type=checkbox]{accent-color:var(--a);width:13px;height:13px;cursor:pointer}
.pg{display:none}
.pg.on{display:block}
.cs{display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-top:4px}
.cd{width:16px;height:16px;border-radius:50%;cursor:pointer;border:2px solid transparent;transition:border-color .1s}
.cd.on{border-color:var(--a)}
input[type=color]{width:22px;height:18px;border:1px solid var(--b);background:none;cursor:pointer;border-radius:3px;padding:1px}
.dl{margin:10px 13px;padding:9px;border:1px solid var(--a);background:transparent;color:var(--a);font-family:inherit;font-size:11px;cursor:pointer;border-radius:3px;width:calc(100% - 26px);letter-spacing:.04em;transition:all .15s;font-weight:500}
.dl:hover:not(:disabled){background:rgba(78,159,255,.1)}
.dl:disabled{opacity:.2;cursor:not-allowed;border-color:var(--b);color:var(--dim)}
#ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;pointer-events:none;background:#111}
#ov p{font-size:11px;color:rgba(255,255,255,.2)}
#sb{position:absolute;top:10px;left:12px;font-size:9px;color:rgba(255,255,255,.3);display:none;gap:8px;flex-wrap:wrap}
#sb span{background:rgba(0,0,0,.6);padding:2px 8px;border-radius:20px}
#hi{position:absolute;bottom:10px;right:12px;font-size:9px;color:rgba(255,255,255,.18);gap:10px;display:flex}
.note{font-size:9px;color:var(--a2);margin-top:5px;padding:4px 6px;border:1px solid rgba(255,140,78,.2);border-radius:3px;display:none}
.note.on{display:block}
</style>
</head>
<body>
<header>
  <h1>STL → PLOTTER SVG</h1>
  <span class="sub">three.js preview · python export</span>
</header>
<div id="main">
<div id="bar">

  <div class="sec">
    <div class="st">Input</div>
    <label class="upl" id="dropzone">
      <div>↑ load stl file</div>
      <input type="file" id="fi" accept=".stl">
    </label>
    <div id="fn"></div><div id="fs"></div>
  </div>

  <div class="sec">
    <div class="st">Simplify mesh</div>
    <div class="p">
      <div class="ph"><span>Target faces</span><span class="v" id="vdec">500</span></div>
      <input type="range" id="dec" min="10" max="5000" step="10" value="500">
    </div>
    <div class="note on" id="ndec">drag left for fewer lines — even 10 faces works</div>
    <div class="row" style="margin-top:6px">
      <label>Apply simplification to export</label>
      <input type="checkbox" id="decexp" checked>
    </div>
  </div>

  <div class="sec">
    <div class="st">Mode</div>
    <div class="mg">
      <button class="mb on" data-mode="wireframe">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 20 20"><polygon points="10,2 18,16 2,16"/><line x1="6" y1="9" x2="14" y2="9"/><line x1="10" y1="2" x2="6" y2="16"/><line x1="10" y1="2" x2="14" y2="16"/></svg>
        wireframe
      </button>
      <button class="mb" data-mode="blueprint">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" rx="1"/><line x1="3" y1="10" x2="17" y2="10"/><line x1="10" y1="3" x2="10" y2="17"/></svg>
        blueprint
      </button>
      <button class="mb" data-mode="slices">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 20 20"><ellipse cx="10" cy="5" rx="7" ry="2"/><ellipse cx="10" cy="10" rx="7" ry="2"/><ellipse cx="10" cy="15" rx="7" ry="2"/></svg>
        slices
      </button>
      <button class="mb" data-mode="hatch">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 20 20"><line x1="3" y1="5" x2="17" y2="5"/><line x1="3" y1="9" x2="17" y2="9"/><line x1="3" y1="13" x2="17" y2="13"/><line x1="3" y1="17" x2="17" y2="17"/></svg>
        hatch
      </button>
      <button class="mb" data-mode="outline">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/></svg>
        outline
      </button>
    </div>
  </div>

  <div class="sec">
    <div class="st">Rotation</div>
    <div class="p"><div class="ph"><span>X tilt</span><span class="v" id="vrx">-20°</span></div><input type="range" id="rx" min="-180" max="180" value="-20"></div>
    <div class="p"><div class="ph"><span>Y spin</span><span class="v" id="vry">30°</span></div><input type="range" id="ry" min="-180" max="180" value="30"></div>
    <div class="p"><div class="ph"><span>Z roll</span><span class="v" id="vrz">0°</span></div><input type="range" id="rz" min="-180" max="180" value="0"></div>
  </div>

  <div class="sec">
    <div class="st">Parameters</div>

    <div class="pg on" id="pg-wireframe">
      <div class="row"><label>X-ray (show back faces)</label><input type="checkbox" id="xr-w"></div>
      <div class="p"><div class="ph"><span>Stroke width</span><span class="v" id="vsw-w">0.5</span></div><input type="range" id="sw-w" min="1" max="40" step="1" value="5"></div>
    </div>

    <div class="pg" id="pg-blueprint">
      <div class="p"><div class="ph"><span>Edge angle — lower = fewer lines</span><span class="v" id="vangle">30°</span></div><input type="range" id="angle" min="1" max="89" value="30"></div>
      <div class="row"><label>X-ray</label><input type="checkbox" id="xr-b"></div>
      <div class="p"><div class="ph"><span>Stroke width</span><span class="v" id="vsw-b">0.5</span></div><input type="range" id="sw-b" min="1" max="40" step="1" value="5"></div>
    </div>

    <div class="pg" id="pg-slices">
      <div class="p"><div class="ph"><span>Slice count</span><span class="v" id="vslices">20</span></div><input type="range" id="slices" min="2" max="60" value="20"></div>
      <div class="p"><div class="ph"><span>Stroke width</span><span class="v" id="vsw-s">0.5</span></div><input type="range" id="sw-s" min="1" max="40" step="1" value="5"></div>
    </div>

    <div class="pg" id="pg-hatch">
      <div class="p"><div class="ph"><span>Hatch angle</span><span class="v" id="vha">45°</span></div><input type="range" id="ha" min="0" max="179" value="45"></div>
      <div class="p"><div class="ph"><span>Spacing — larger = fewer lines</span><span class="v" id="vhs">10px</span></div><input type="range" id="hs" min="2" max="50" value="10"></div>
      <div class="row"><label>X-ray</label><input type="checkbox" id="xr-h"></div>
      <div class="p"><div class="ph"><span>Stroke width</span><span class="v" id="vsw-h">0.5</span></div><input type="range" id="sw-h" min="1" max="40" step="1" value="5"></div>
    </div>

    <div class="pg" id="pg-outline">
      <div class="p"><div class="ph"><span>Stroke width</span><span class="v" id="vsw-o">0.5</span></div><input type="range" id="sw-o" min="1" max="40" step="1" value="5"></div>
    </div>
  </div>

  <div class="sec">
    <div class="st">Stroke color</div>
    <div class="cs">
      <div class="cd on" style="background:#000;border-color:var(--a)" data-c="black"></div>
      <div class="cd" style="background:#1a3a6b" data-c="#1a3a6b"></div>
      <div class="cd" style="background:#6b1a1a" data-c="#6b1a1a"></div>
      <div class="cd" style="background:#1a5c2a" data-c="#1a5c2a"></div>
      <div class="cd" style="background:#555" data-c="#555555"></div>
      <input type="color" id="cc" value="#000000">
    </div>
    <div class="st" style="margin-top:10px">Preview background</div>
    <div class="cs">
      <div class="cd" style="background:#111" data-bg="#111" id="bg0"></div>
      <div class="cd" style="background:#05101e" data-bg="#05101e" id="bg1"></div>
      <div class="cd on" style="background:#f0f0f0;border-color:var(--a)" data-bg="#f0f0f0" id="bg2"></div>
    </div>
  </div>

  <button class="dl" id="dl" disabled>↓ download plotter svg</button>

</div><!-- end bar -->

<div id="vp">
  <canvas id="c"></canvas>
  <div id="ov">
    <svg width="44" height="44" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1" viewBox="0 0 48 48"><rect x="8" y="8" width="32" height="32"/><line x1="8" y1="8" x2="40" y2="40"/><line x1="40" y1="8" x2="8" y2="40"/><line x1="8" y1="24" x2="40" y2="24"/><line x1="24" y1="8" x2="24" y2="40"/></svg>
    <p>load an stl file to begin</p>
  </div>
  <div id="sb"><span id="sv"></span><span id="sf"></span><span id="sm"></span></div>
  <div id="hi"><span>drag orbit</span><span>right-drag pan</span><span>scroll zoom</span></div>
</div>
</div><!-- end main -->

<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
// ── State ──────────────────────────────────────────────────────────────────
const S = {
  mode:'wireframe', rx:-20, ry:30, rz:0,
  targetFaces:500, decExp:true,
  angle:30, slices:20, ha:45, hs:10,
  sw:0.5, xray:false, color:'black', bg:'#f0f0f0',
  loaded:false
};

// ── Three.js ───────────────────────────────────────────────────────────────
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(devicePixelRatio);
const scene = new THREE.Scene();
scene.background = new THREE.Color(S.bg);

const cam = new THREE.PerspectiveCamera(42, 1, 0.001, 500);
let sph = {theta:0.52, phi:1.1, r:3.5};
const tgt = new THREE.Vector3();

const grp = new THREE.Group();
scene.add(grp);
scene.add(new THREE.AmbientLight(0xffffff, 0.5));
const dl = new THREE.DirectionalLight(0xffffff, 0.8);
dl.position.set(1.5, 2, 1); scene.add(dl);

function resize(){
  const vp=document.getElementById('vp');
  renderer.setSize(vp.clientWidth, vp.clientHeight);
  cam.aspect = vp.clientWidth/vp.clientHeight;
  cam.updateProjectionMatrix();
}
resize();
new ResizeObserver(resize).observe(document.getElementById('vp'));

function moveCam(){
  const {theta,phi,r}=sph;
  cam.position.set(
    tgt.x+r*Math.sin(phi)*Math.sin(theta),
    tgt.y+r*Math.cos(phi),
    tgt.z+r*Math.sin(phi)*Math.cos(theta)
  ); cam.lookAt(tgt);
}
moveCam();

let drag=null;
canvas.addEventListener('mousedown',e=>{drag={x:e.clientX,y:e.clientY,btn:e.button};e.preventDefault();});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('mousemove',e=>{
  if(!drag) return;
  const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
  drag.x=e.clientX; drag.y=e.clientY;
  if(drag.btn===0){
    sph.theta-=dx*0.008;
    sph.phi=Math.max(0.04,Math.min(Math.PI-0.04,sph.phi+dy*0.008));
  } else {
    const r=new THREE.Vector3();
    r.crossVectors(cam.getWorldDirection(new THREE.Vector3()),new THREE.Vector3(0,1,0)).normalize();
    const s=sph.r*0.001;
    tgt.addScaledVector(r,-dx*s);
    tgt.y+=dy*s;
  }
  moveCam();
});
window.addEventListener('mouseup',()=>drag=null);
canvas.addEventListener('wheel',e=>{
  sph.r=Math.max(0.1,Math.min(40,sph.r+e.deltaY*0.004));
  moveCam(); e.preventDefault();
},{passive:false});
(function loop(){ requestAnimationFrame(loop); renderer.render(scene,cam); })();

// ── STL parser ─────────────────────────────────────────────────────────────
let rawPos=null; // Float32Array of all vertex positions (9 floats per face)

function parseSTL(buf){
  const view=new DataView(buf);
  const n=view.getUint32(80,true);
  if(buf.byteLength===84+n*50){
    // binary
    const pos=new Float32Array(n*9);
    for(let i=0;i<n;i++){
      const off=84+i*50+12;
      for(let v=0;v<3;v++){
        pos[i*9+v*3]  =view.getFloat32(off+v*12,  true);
        pos[i*9+v*3+1]=view.getFloat32(off+v*12+4,true);
        pos[i*9+v*3+2]=view.getFloat32(off+v*12+8,true);
      }
    }
    return pos;
  }
  // ascii
  const txt=new TextDecoder().decode(buf);
  const m=[...txt.matchAll(/vertex\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)\s+([\d.eE+\-]+)/g)];
  const pos=new Float32Array(m.length*3);
  m.forEach((r,i)=>{pos[i*3]=+r[1];pos[i*3+1]=+r[2];pos[i*3+2]=+r[3];});
  return pos;
}

// ── JS Decimate: vertex clustering ─────────────────────────────────────────
function decimateJS(pos, targetFaces){
  const totalFaces=pos.length/9;
  if(totalFaces<=targetFaces) return pos;
  const ratio=Math.pow(targetFaces/totalFaces, 1/3);
  const G=Math.max(2, Math.floor(1/ratio));

  let mnx=Infinity,mny=Infinity,mnz=Infinity,mxx=-Infinity,mxy=-Infinity,mxz=-Infinity;
  for(let i=0;i<pos.length;i+=3){
    mnx=Math.min(mnx,pos[i]); mxx=Math.max(mxx,pos[i]);
    mny=Math.min(mny,pos[i+1]); mxy=Math.max(mxy,pos[i+1]);
    mnz=Math.min(mnz,pos[i+2]); mxz=Math.max(mxz,pos[i+2]);
  }
  const sx=mxx-mnx||1, sy=mxy-mny||1, sz=mxz-mnz||1;

  const cellMap=new Map();
  const vCells=new Int32Array(pos.length/3);
  const cellAcc=new Map();

  for(let i=0;i<pos.length;i+=3){
    const vi=i/3;
    const cx=Math.min(G-1,Math.floor((pos[i]-mnx)/sx*(G-1)));
    const cy=Math.min(G-1,Math.floor((pos[i+1]-mny)/sy*(G-1)));
    const cz=Math.min(G-1,Math.floor((pos[i+2]-mnz)/sz*(G-1)));
    const id=cx*G*G+cy*G+cz;
    vCells[vi]=id;
    if(!cellAcc.has(id)) cellAcc.set(id,[0,0,0,0]);
    const c=cellAcc.get(id);
    c[0]+=pos[i];c[1]+=pos[i+1];c[2]+=pos[i+2];c[3]++;
  }

  let ni=0;
  const cidx=new Map();
  const npos=[];
  for(const [id,c] of cellAcc){
    cidx.set(id,ni++);
    npos.push(c[0]/c[3],c[1]/c[3],c[2]/c[3]);
  }

  const out=[];
  for(let fi=0;fi<pos.length;fi+=9){
    const a=cidx.get(vCells[fi/3]);
    const b=cidx.get(vCells[fi/3+1]);
    const c=cidx.get(vCells[fi/3+2]);
    if(a===b||b===c||a===c) continue;
    out.push(npos[a*3],npos[a*3+1],npos[a*3+2]);
    out.push(npos[b*3],npos[b*3+1],npos[b*3+2]);
    out.push(npos[c*3],npos[c*3+1],npos[c*3+2]);
  }
  return new Float32Array(out);
}

// ── Build Three.js geometry ────────────────────────────────────────────────
function buildGeo(pos){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos.slice(),3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  const bb=g.boundingBox,sz=new THREE.Vector3(),cn=new THREE.Vector3();
  bb.getSize(sz); bb.getCenter(cn);
  const sc=2/Math.max(sz.x,sz.y,sz.z);
  g.translate(-cn.x,-cn.y,-cn.z);
  g.scale(sc,sc,sc);
  return g;
}

// ── Face normals (JS) ──────────────────────────────────────────────────────
function computeFaceNormalsFromPos(pos){
  const nFaces=pos.length/9;
  const normals=new Float32Array(nFaces*3);
  for(let fi=0;fi<nFaces;fi++){
    const off=fi*9;
    const ax=pos[off+3]-pos[off],  ay=pos[off+4]-pos[off+1], az=pos[off+5]-pos[off+2];
    const bx=pos[off+6]-pos[off],  by=pos[off+7]-pos[off+1], bz=pos[off+8]-pos[off+2];
    const nx=ay*bz-az*by, ny=az*bx-ax*bz, nz=ax*by-ay*bx;
    const mag=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
    normals[fi*3]=nx/mag; normals[fi*3+1]=ny/mag; normals[fi*3+2]=nz/mag;
  }
  return normals;
}

// ── JS SVG path generator (for live preview overlay) ──────────────────────
// Projects rotated 3D points to 2D for the canvas-overlay SVG
function project(x,y,z,W,H){
  // rotate by S.rx,S.ry,S.rz then orthographic project
  const rxr=S.rx*Math.PI/180, ryr=S.ry*Math.PI/180, rzr=S.rz*Math.PI/180;
  // Rz
  let tx=x*Math.cos(rzr)-y*Math.sin(rzr), ty=x*Math.sin(rzr)+y*Math.cos(rzr),tz=z;
  // Ry
  let tx2=tx*Math.cos(ryr)+tz*Math.sin(ryr), ty2=ty, tz2=-tx*Math.sin(ryr)+tz*Math.cos(ryr);
  // Rx
  let tx3=tx2, ty3=ty2*Math.cos(rxr)-tz2*Math.sin(rxr);
  return [tx3,ty3,tz2];
}

// ── Rebuild scene ──────────────────────────────────────────────────────────
function rebuild(){
  while(grp.children.length) grp.remove(grp.children[0]);
  if(!rawPos) return;

  const decPos=decimateJS(rawPos, S.targetFaces);
  const nFaces=decPos.length/9;
  document.getElementById('sf').textContent=nFaces.toLocaleString()+' faces shown';
  document.getElementById('sm').textContent=S.mode;

  const geo=buildGeo(decPos);
  grp.rotation.set(
    THREE.MathUtils.degToRad(S.rx),
    THREE.MathUtils.degToRad(S.ry),
    THREE.MathUtils.degToRad(S.rz)
  );

  const strokeCol = new THREE.Color(S.color==='black'?0x000000:S.color);
  const isDarkBg  = new THREE.Color(S.bg).getHSL({}).l < 0.5;
  const occluderColor = isDarkBg ? 0x0a0a0a : 0xf8f8f8;

  // Occluder: solid mesh same as background — hides back faces visually
  const occMat=new THREE.MeshPhongMaterial({color:occluderColor, side:THREE.FrontSide, depthWrite:true});

  if(S.mode==='wireframe'){
    if(!S.xray) grp.add(new THREE.Mesh(geo, occMat));
    const wg=new THREE.WireframeGeometry(geo);
    grp.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({color:strokeCol})));
  }
  else if(S.mode==='blueprint'){
    if(!S.xray) grp.add(new THREE.Mesh(geo, occMat));
    const eg=new THREE.EdgesGeometry(geo, S.angle);
    grp.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({color:strokeCol})));
  }
  else if(S.mode==='slices'){
    grp.add(new THREE.Mesh(geo, occMat));
    geo.computeBoundingBox();
    const bb=geo.boundingBox;
    const yMin=bb.min.y, yMax=bb.max.y;
    const posArr=geo.attributes.position.array;
    for(let i=0;i<S.slices;i++){
      const y=yMin+(yMax-yMin)*(i+0.5)/S.slices;
      const pts=[];
      for(let j=0;j<posArr.length;j+=9){
        for(const [ax,ay,az,bx,by,bz] of [
          [posArr[j],posArr[j+1],posArr[j+2],  posArr[j+3],posArr[j+4],posArr[j+5]],
          [posArr[j+3],posArr[j+4],posArr[j+5],posArr[j+6],posArr[j+7],posArr[j+8]],
          [posArr[j+6],posArr[j+7],posArr[j+8],posArr[j],  posArr[j+1],posArr[j+2]]
        ]){
          if((ay-y)*(by-y)<0){
            const t=(y-ay)/(by-ay);
            pts.push(ax+t*(bx-ax), y, az+t*(bz-az));
          }
        }
      }
      if(pts.length>=6){
        const sg=new THREE.BufferGeometry();
        sg.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
        const segs=[];
        for(let k=0;k<pts.length;k+=6){
          segs.push(pts[k],pts[k+1],pts[k+2],pts[k+3],pts[k+4],pts[k+5]);
        }
        const lg=new THREE.BufferGeometry();
        lg.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(segs),3));
        grp.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:strokeCol})));
      }
    }
  }
  else if(S.mode==='hatch'){
    // preview: show a shaded surface so you can see depth/orientation
    // then overlay edges at hatch angle
    const shadeMat=new THREE.MeshPhongMaterial({
      color: isDarkBg?0x333333:0xdddddd,
      side:THREE.FrontSide, shininess:20
    });
    grp.add(new THREE.Mesh(geo, shadeMat));
    // show silhouette
    const eg=new THREE.EdgesGeometry(geo, 60);
    grp.add(new THREE.LineSegments(eg,new THREE.LineBasicMaterial({color:strokeCol})));
    document.getElementById('sm').textContent='hatch (export for full preview)';
  }
  else if(S.mode==='outline'){
    grp.add(new THREE.Mesh(geo, occMat));
    // silhouette only — very high angle threshold
    const eg=new THREE.EdgesGeometry(geo, 89);
    grp.add(new THREE.LineSegments(eg,new THREE.LineBasicMaterial({color:strokeCol})));
  }
}

// ── File upload ────────────────────────────────────────────────────────────
document.getElementById('fi').addEventListener('change',e=>{
  const file=e.target.files[0]; if(!file) return;
  loadFile(file);
});
// drag-drop on viewport
const dz=document.getElementById('dropzone');
document.getElementById('vp').addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('drag');});
document.getElementById('vp').addEventListener('dragleave',()=>dz.classList.remove('drag'));
document.getElementById('vp').addEventListener('drop',e=>{
  e.preventDefault(); dz.classList.remove('drag');
  const file=e.dataTransfer.files[0];
  if(file&&file.name.endsWith('.stl')) loadFile(file);
});

function loadFile(file){
  document.getElementById('fn').textContent=file.name;
  document.getElementById('fs').textContent='parsing…';
  file.arrayBuffer().then(buf=>{
    rawPos=parseSTL(buf);
    const total=rawPos.length/9;
    document.getElementById('fs').textContent=total.toLocaleString()+' faces total';
    document.getElementById('sv').textContent=(rawPos.length/3).toLocaleString()+' verts';
    document.getElementById('ov').style.display='none';
    document.getElementById('sb').style.display='flex';
    document.getElementById('dl').disabled=false;
    S.loaded=true;
    rebuild();
    // upload to server for python export
    const fd=new FormData(); fd.append('file',file);
    fetch('/upload',{method:'POST',body:fd});
  });
}

// ── Mode buttons ──────────────────────────────────────────────────────────
document.querySelectorAll('.mb').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.mb').forEach(x=>x.classList.remove('on'));
    b.classList.add('on'); S.mode=b.dataset.mode;
    document.querySelectorAll('.pg').forEach(x=>x.classList.remove('on'));
    document.getElementById('pg-'+S.mode).classList.add('on');
    if(S.loaded) rebuild();
  });
});

// ── Simplify slider ────────────────────────────────────────────────────────
document.getElementById('dec').addEventListener('input',e=>{
  S.targetFaces=parseInt(e.target.value);
  document.getElementById('vdec').textContent=S.targetFaces.toLocaleString();
  if(S.loaded){ clearTimeout(window._dt); window._dt=setTimeout(rebuild,200); }
});
document.getElementById('decexp').addEventListener('change',e=>S.decExp=e.target.checked);

// ── Rotation ───────────────────────────────────────────────────────────────
[['rx','vrx','°'],['ry','vry','°'],['rz','vrz','°']].forEach(([id,vid,u])=>{
  document.getElementById(id).addEventListener('input',e=>{
    S[id]=parseFloat(e.target.value);
    document.getElementById(vid).textContent=S[id]+'°';
    if(S.loaded) rebuild();
  });
});

// ── Mode params ────────────────────────────────────────────────────────────
document.getElementById('angle').addEventListener('input',e=>{
  S.angle=parseInt(e.target.value);
  document.getElementById('vangle').textContent=S.angle+'°';
  if(S.loaded&&S.mode==='blueprint') rebuild();
});
document.getElementById('slices').addEventListener('input',e=>{
  S.slices=parseInt(e.target.value);
  document.getElementById('vslices').textContent=S.slices;
  if(S.loaded&&S.mode==='slices') rebuild();
});
document.getElementById('ha').addEventListener('input',e=>{
  S.ha=parseInt(e.target.value);
  document.getElementById('vha').textContent=S.ha+'°';
});
document.getElementById('hs').addEventListener('input',e=>{
  S.hs=parseInt(e.target.value);
  document.getElementById('vhs').textContent=S.hs+'px';
});

// Stroke width sliders (only affects export)
['w','b','s','h','o'].forEach((k,i)=>{
  const el=document.getElementById('sw-'+k);
  const vid='vsw-'+k;
  if(!el) return;
  el.addEventListener('input',e=>{
    S.sw=parseFloat(e.target.value)/10;
    document.getElementById(vid).textContent=S.sw.toFixed(1);
  });
});

// X-ray
[['xr-w'],['xr-b'],['xr-h']].forEach(([id])=>{
  const el=document.getElementById(id);
  if(!el) return;
  el.addEventListener('change',e=>{ S.xray=e.target.checked; if(S.loaded) rebuild(); });
});

// ── Colors ─────────────────────────────────────────────────────────────────
document.querySelectorAll('.cd[data-c]').forEach(d=>{
  d.addEventListener('click',()=>{
    document.querySelectorAll('.cd[data-c]').forEach(x=>x.classList.remove('on'));
    d.classList.add('on'); S.color=d.dataset.c;
    document.getElementById('cc').value=d.dataset.c==='black'?'#000000':d.dataset.c;
    if(S.loaded) rebuild();
  });
});
document.getElementById('cc').addEventListener('input',e=>{
  S.color=e.target.value;
  document.querySelectorAll('.cd[data-c]').forEach(x=>x.classList.remove('on'));
  if(S.loaded) rebuild();
});
document.querySelectorAll('.cd[data-bg]').forEach(d=>{
  d.addEventListener('click',()=>{
    document.querySelectorAll('.cd[data-bg]').forEach(x=>x.classList.remove('on'));
    d.classList.add('on'); S.bg=d.dataset.bg;
    scene.background=new THREE.Color(S.bg);
    if(S.loaded) rebuild();
  });
});

// ── Download ───────────────────────────────────────────────────────────────
// Calculate pyvista decimate ratio from target face count
document.getElementById('dl').addEventListener('click',()=>{
  // We pass target face count and let Python figure out the ratio
  const p=new URLSearchParams({
    mode:S.mode, rx:S.rx, ry:S.ry, rz:S.rz,
    angle:S.angle, slices:S.slices, ha:S.ha, hs:S.hs,
    sw:S.sw, color:S.color, xray:S.xray?'1':'0',
    dec: S.decExp ? S.decRatio||0 : 0,
    targetFaces: S.decExp ? S.targetFaces : 999999999
  });
  window.location.href='/export?'+p;
});

// track total faces so we can compute ratio
let totalFaces=0;
const _origLoad=loadFile;
</script>
</body>
</html>
"""

if __name__ == "__main__":
    run()
