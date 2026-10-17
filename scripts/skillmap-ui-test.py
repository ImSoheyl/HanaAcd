import json, sys, subprocess, threading, http.server, socketserver, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
node = r'''
const {NODES,evaluate}=require(process.env.ROOT+"/src/utils/skillMap");
const {AREAS,MAX_LEVEL}=require(process.env.ROOT+"/src/utils/skillMap");
const L={pl_pour:"ریختن و انتقال",pl_button:"دکمه/زیپ",pl_clean:"نظافت و مرتب‌سازی",pl_care:"مراقبت از گیاه",se_sort:"تفکیک رنگ/شکل",se_texture:"تشخیص بافت",se_sound:"تشخیص صداها",ma_count:"شمارش تا ۱۰",ma_number:"تشخیص اعداد",ma_compare:"مقایسه",la_listen:"گوش‌دادن فعال",la_vocab:"دایره واژگان",la_letters:"آشنایی با حروف",cu_nature:"کنجکاوی طبیعت",cu_social:"همکاری اجتماعی",cu_art:"بیان هنری"};
const old=new Date(Date.now()-30*864e5).toISOString(),now=new Date().toISOString();
const m={pl_pour:{status:"Mastered",updatedAt:now},pl_clean:{status:"Mastered",updatedAt:now},se_sort:{status:"Mastered",updatedAt:now},la_listen:{status:"Practicing",updatedAt:old},ma_count:{status:"Practicing",updatedAt:now}};
const ev=evaluate(m);
console.log(JSON.stringify({graph:{success:true,nodes:NODES.map(n=>({label:L[n.key],...n})),areas:AREAS,maxLevel:MAX_LEVEL},stu:{success:true,student:{id:"S1",name:"سارا احمدی"},nodes:ev.nodes,areas:ev.areas,next:ev.next,summary:ev.summary,canEdit:true}}));
'''
d = json.loads(subprocess.check_output(['node','-e',node], env=dict(os.environ, ROOT=ROOT)))
os.chdir(ROOT + '/public/js')
html = '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:Tahoma,sans-serif;margin:0;padding:12px"><div id="app"></div><script src="panel-skillmap.js"></script><script>SkillMap.mount(document.getElementById("app"),{mode:"student",studentId:"S1"})</script>'
open('t.html','w').write(html)
open('t2.html','w').write(html.replace('SkillMap.mount(document.getElementById("app"),{mode:"student",studentId:"S1"})','SkillMap.mountEditor(document.getElementById("app"))'))
SAVED=[]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_POST(self):
        n=int(self.headers.get('Content-Length',0) or 0); bd=json.loads(self.rfile.read(n) or b'{}')
        if 'savePrereqs' in self.path: SAVED.append(bd)
        out = dict(d['graph'],custom=False,updatedBy='') if 'getSkillGraph' in self.path and 'ed=1' in (self.headers.get('Referer') or '') else d['graph'] if 'getSkillGraph' in self.path else d['stu'] if 'getStudentSkillMap' in self.path else {'success':True}
        b = json.dumps(out).encode(); self.send_response(200); self.send_header('Content-Type','application/json'); self.end_headers(); self.wfile.write(b)
srv = (setattr(socketserver.TCPServer,'allow_reuse_address',True) or socketserver.TCPServer(('127.0.0.1',0),H)); threading.Thread(target=srv.serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    for w,h,scheme in [(360,780,'light'),(820,900,'light'),(1280,900,'dark')]:
        pg = b.new_page(viewport={'width':w,'height':h}, color_scheme=scheme)
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.add_init_script("document.addEventListener('DOMContentLoaded',()=>{if(%s){document.body.style.background='#12151c';document.body.style.color='#e8ebf2'}})" % ('true' if scheme=='dark' else 'false')); pg.goto('http://127.0.0.1:%d/t.html' % srv.server_address[1]); pg.wait_for_selector('.sm-n')
        ov = pg.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth')
        small = pg.evaluate('[...document.querySelectorAll(".sm-n,.sm-btn,.sm-chip")].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<40).length')
        pg.screenshot(path=f'/tmp/sm_{w}.png', full_page=False)
        pg.click('[data-k="se_sound"]'); pg.wait_for_selector('.sm-sheet')
        pg.wait_for_timeout(500)
        if w==360: pg.screenshot(path='/tmp/sm_sheet.png')
        pg.keyboard.press('Escape')
        print(w, scheme, 'overflow=',ov, 'small-targets=',small, 'sheet-closed=', pg.locator('.sm-sheet').count()==0, 'errors=',errs)
    for w in (360, 1280):
        pg = b.new_page(viewport={'width':w,'height':800}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
        pg.goto('http://127.0.0.1:%d/t2.html?ed=1' % srv.server_address[1]); pg.wait_for_selector('.sm-ed')
        pg.click('details[data-k="pl_pour"] summary')
        cyc = pg.get_attribute('details[data-k="pl_pour"] [data-e="req:pl_pour:pl_care"]','aria-disabled')   # pl_care به pl_pour وابسته است ← چرخه
        pg.click('details[data-k="pl_pour"] [data-e="req:pl_pour:se_sort"]')
        dirty = pg.is_enabled('[data-save]'); ov = pg.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth')
        if w==360: pg.screenshot(path='/tmp/sm_editor.png')
        pg.click('[data-save]'); pg.wait_for_timeout(300)
        ok = bool(SAVED) and {'key':'pl_pour','req':'se_sort','kind':'req'} in SAVED[-1]['edges']
        print('editor', w, 'cycle-blocked=', cyc, 'dirty-enabled=', dirty, 'saved-payload-ok=', ok, 'overflow=', ov, 'errors=', errs)
    b.close()
os.remove('t.html'); os.remove('t2.html')
