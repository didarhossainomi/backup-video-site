export const config = { path: '/*' };
const E = (k) => process.env[k] || '';
const CHUNK = 40 * 1024 * 1024;const MAXVIDEO = 950 * 1024 * 1024;
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SB = () => E('SUPABASE_URL').replace(/\/$/, '');
const pub = (p) => SB() + '/storage/v1/object/public/videos/' + encodeURIComponent(p);
async function sb(path, opt = {}) {
  const key = E('SUPABASE_SERVICE_KEY');
  const headers = { apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + key }), ...(opt.headers || {}) };
  const r = await fetch(SB() + path, { ...opt, headers });
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(typeof j === 'string' ? j : (j.message || JSON.stringify(j)));
  return j;
}
async function list() {
  if (!SB() || !E('SUPABASE_SERVICE_KEY')) return [];
  return sb('/rest/v1/videos?select=*&order=size.desc.nullslast,created_at.desc');
}
async function bump(table, id, views) { await sb('/rest/v1/' + table + '?id=eq.' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ views: (views || 0) + 1 }) }).catch(() => {}); } async function plist() {
  if (!SB() || !E('SUPABASE_SERVICE_KEY')) return [];
  return sb('/rest/v1/photos?select=*&order=created_at.desc');
}
async function token() {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(E('ADMIN_PASSWORD')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('admin-session'));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function authed(req) {
  return E('ADMIN_PASSWORD') && (req.headers.get('cookie') || '').split(';').map((s) => s.trim()).includes('admin=' + await token());
}
function page(title, body) {
  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>${esc(title)}</title><style>body{margin:0;background:#111;color:#eee;font-family:system-ui,sans-serif}header{padding:14px 18px;background:#000;display:flex;justify-content:space-between}header a{color:#fff;text-decoration:none;font-weight:700}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;padding:14px}.card{background:#1d1d1d;border-radius:10px;overflow:hidden;color:#eee;text-decoration:none}.thumb{display:block;position:relative}.card video,.card img{width:100%;aspect-ratio:16/9;object-fit:cover;background:#000;pointer-events:none;display:block}.hiddenvid{display:none!important}.dur{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.85);color:#fff;padding:2px 6px;border-radius:4px;font-size:12px}.card div{padding:8px;font-size:14px}.wrap{max-width:900px;margin:auto;padding:14px}.player{position:relative;background:#000}.player video{width:100%;max-height:75vh;display:block}#ov{position:absolute;inset:0;background:rgba(0,0,0,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:5;text-align:center;padding:10px}.ad{display:flex;justify-content:center;margin:14px auto;max-width:100%;overflow:hidden}button,input{padding:10px;border-radius:8px;border:0}button{background:#333;color:#fff;font-weight:700;cursor:pointer}input{width:100%;box-sizing:border-box;margin:6px 0;background:#222;color:#fff}.muted{color:#aaa;font-size:13px}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #333;text-align:left}</style></head><body><header><a href=/>Backup Videos</a><span>18+ only</span></header>${body}<script>document.querySelectorAll('.card').forEach(function(c){var v=c.querySelector('video'),d=c.querySelector('.dur');if(!v||!d)return;function show(){if(isFinite(v.duration)&&v.duration>0){var s=Math.round(v.duration),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;d.textContent=(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')}}v.addEventListener('loadedmetadata',function(){if(v.duration===Infinity){v.currentTime=1e101;v.addEventListener('durationchange',function(){v.currentTime=0.5;show()},{once:true})}else show()})});<\/script>${E('AD_SOCIAL')}</body></html>`;
}
const cards = (vs) => vs.length ? `<div class=grid>${vs.map((v) => `<a class=card href='/watch/${v.id}'><span class=thumb>${v.thumb ? `<img loading=eager fetchpriority=high src='${pub(v.thumb)}' alt=''><video class=hiddenvid muted preload=metadata src='/stream/${v.id}'></video>` : `<video muted preload=auto src='/stream/${v.id}#t=0.5'></video>`}<span class=dur></span></span><div>${esc(v.title)}</div></a>`).join('')}</div>` : '<div class=wrap><p>No videos yet.</p></div>';
const pcards = (ps) => ps.length ? `<div class=grid>${ps.map((p) => `<a class=card href='/photo/${p.id}'><span class=thumb><img loading=eager src='${pub(p.path)}' alt=''></span><div>${esc(p.title)}</div></a>`).join('')}</div>` : '<div class=wrap><p>No photos yet.</p></div>';
const html = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'Content-Type': 'text/html; charset=utf-8', ...h } });
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
export default async (req) => {
  try {
    const u = new URL(req.url);
    if (u.pathname === '/healthz') return new Response('ok');
    if (u.pathname === '/') {
      const vs = await list().catch(() => []);
      const ps = await plist().catch(() => []);
      const tab = u.searchParams.get('tab') === 'photos' ? 'photos' : 'videos';       const tabs = `<div class=wrap style='display:flex;gap:10px'><a href='/?tab=videos' style='flex:1;text-align:center;padding:12px;border-radius:8px;text-decoration:none;font-weight:700;background:${tab === 'videos' ? '#e50914' : '#333'};color:#fff'>Videos</a><a href='/?tab=photos' style='flex:1;text-align:center;padding:12px;border-radius:8px;text-decoration:none;font-weight:700;background:${tab === 'photos' ? '#e50914' : '#333'};color:#fff'>Photos</a></div>`;       return html(page('Backup Videos', `<div class=ad>${E('AD_BANNER')}</div>${tabs}${tab === 'photos' ? pcards(ps) : cards(vs)}`));
   }
    if (u.pathname.startsWith('/stream/')) {       const id = u.pathname.split('/')[2];       const vs = await list();       const v = vs.find((x) => x.id === id);       if (!v || !v.size) return new Response('Not found', { status: 404 });       const total = Number(v.size);       const parts = Math.max(1, Number(v.parts) || 1);       let start = 0;       let end = total - 1;       const range = req.headers.get('range');       if (range) {         const m = range.match(/bytes=(\d*)-(\d*)/);         if (m) {           if (m[1] === '' && m[2] !== '') start = Math.max(0, total - Number(m[2]));           else { start = Number(m[1]) || 0; if (m[2] !== '') end = Math.min(total - 1, Number(m[2])); }         }       }       if (start > end || start >= total) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total } });       const firstPart = Math.floor(start / CHUNK);       const lastPart = Math.min(parts - 1, Math.floor(end / CHUNK));       const stream = new ReadableStream({         async pull(controller) {           if (this.i === undefined) this.i = firstPart;           if (this.i > lastPart) { controller.close(); return; }           const i = this.i++;           const partStart = i * CHUNK;           const a = Math.max(start, partStart) - partStart;           const b = Math.min(end, partStart + CHUNK - 1) - partStart;           const r = await fetch(pub(v.path + '.part' + i), { headers: { Range: 'bytes=' + a + '-' + b } });           if (!r.ok && r.status !== 206) { controller.error(new Error('Part fetch failed')); return; }           controller.enqueue(new Uint8Array(await r.arrayBuffer()));           if (this.i > lastPart) controller.close();         }       });       return new Response(stream, { status: range ? 206 : 200, headers: { 'Content-Type': v.mime || 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1), ...(range ? { 'Content-Range': 'bytes ' + start + '-' + end + '/' + total } : {}) } });     }     
      const id = u.pathname.split('/')[2];
      const ps = await plist();
       if (u.pathname.startsWith('/photo/')) { const p = ps.find((x) => x.id === id);
      if (!p) return html(page('Not found', '<div class=wrap>Photo not found.</div>'), 404);
      await bump('photos', p.id, p.views); return html(page(p.title, `<div class=wrap><h2>${esc(p.title)}</h2><img src='${pub(p.path)}' alt='' style='width:100%;height:auto;display:block' oncontextmenu='return false'><div class=ad>${E('AD_BANNER')}</div><h3>Other photos</h3></div>${pcards(ps.filter((x) => x.id !== id))}`));
    }
    if (u.pathname.startsWith('/watch/')) {
      const id = u.pathname.split('/')[2];
      const vs = await list();
      const v = vs.find((x) => x.id === id);
      if (!v) return html(page('Not found', '<div class=wrap>Video not found.</div>'), 404);
      await bump('videos', id, v.views);
      const others = vs.filter((x) => x.id !== id);
      return html(page(v.title, `<div class=wrap><h2>${esc(v.title)}</h2><div class=player><video id=v controls controlsList=nodownload disablepictureinpicture muted playsinline preload=metadata oncontextmenu='return false' src='/stream/${v.id}'></video><div id=ov><div>Ad &middot; video starts in <b id=cd>5</b>s</div><div class=ad>${E('AD_OVERLAY')}</div></div></div><div class=ad>${E('AD_BANNER')}</div><h3>Other videos</h3></div>${cards(others)}<script>var v=document.getElementById('v'),ov=document.getElementById('ov'),cd=document.getElementById('cd'),n=5;var t=setInterval(function(){n--;cd.textContent=n;if(n<=0){clearInterval(t);ov.style.display='none';v.muted=true;v.play().catch(function(){})}},1000);<\/script>`));
    }
    if (u.pathname === '/admin' && req.method === 'GET') {
      if (!E('ADMIN_PASSWORD')) return html(page('Admin setup', '<div class=wrap><h2>Admin setup needed</h2><p>Owner: in Netlify open this project &rarr; Project configuration &rarr; Environment variables &rarr; add <b>ADMIN_PASSWORD</b> with a password only you know &rarr; save and redeploy (Deploys &rarr; Trigger deploy). Then return here and log in. Never send the password in chat. Video max 950 MB (40 MB chunks), many photos at once.</p></div>'));
      if (!await authed(req)) return html(page('Admin', '<div class=wrap><h2>Owner login</h2><form method=post action=/admin/login><input type=password name=password placeholder=Password required><button>Log in</button></form></div>'));
      const vs = await list().catch(() => []);
      const ps = await plist().catch(() => []);
      const vrows = vs.map((v) => `<tr><td>${esc(v.title)}</td><td>${v.views || 0}</td><td><form method=post action='/admin/delete/${v.id}' onsubmit="return confirm('Delete this video?')"><button>Delete</button></form></td></tr>`).join('');
      const prows = ps.map((p) => `<tr><td>${esc(p.title)}</td><td>${p.views || 0}</td><td><form method=post action='/admin/delete-photo/${p.id}' onsubmit="return confirm('Delete this photo?')"><button>Delete</button></form></td></tr>`).join('');
      return html(page('Admin', `<div class=wrap><h2>Owner admin</h2><p class=muted>Free limits: max 950 MB per video (uploaded in 40 MB chunks), 20 MB per photo, 1 GB total storage (Supabase free). Videos sorted largest first. View counts below are owner-only.</p><div style='display:grid;grid-template-columns:1fr 1fr;gap:16px'><form id=up><label>Title<input id=title required maxlength=200></label><label>Video file (mp4/webm/mov, max 950 MB, chunked upload)<input id=file type=file accept='video/*' required></label><button>Upload video</button><p id=msg></p></form><form id=upphoto><label>Photo title (optional, for many photos)<input id=title2 maxlength=200></label><label>Photo files (many at once, jpg/png/webp/gif, max 20 MB each)<input id=file2 type=file accept='image/*' multiple required></label><button>Upload photos</button><p id=msg2></p></form></div><h3>Videos (${vs.length}) — ${vs.reduce((a, v) => a + (v.views || 0), 0)} views</h3><table><tr><th>Title</th><th>Views (owner only)</th><th></th></tr>${vrows}</table><h3>Photos (${ps.length}) — ${ps.reduce((a, p) => a + (p.views || 0), 0)} views</h3><table><tr><th>Title</th><th>Views (owner only)</th><th></th></tr>${prows}</table><form method=post action=/admin/logout><button>Log out</button></form></div><script>async function sign(f,path){var r=await fetch('/admin/sign',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({filename:f.name,type:f.type,size:f.size,path:path})});var d=await r.json();if(!r.ok)throw new Error(d.error||'Sign failed');return d}async function put(url,body,type){var up=await fetch(url,{method:'PUT',headers:{'Content-Type':type,'x-upsert':'false'},body:body});if(!up.ok)throw new Error('Upload failed: '+await up.text())}document.getElementById('up').onsubmit=async function(e){e.preventDefault();var m=document.getElementById('msg'),f=document.getElementById('file').files[0],title=document.getElementById('title').value.trim();try{if(f.size>950*1024*1024)throw new Error('File too large. Max 950 MB.');var CH=40*1024*1024,parts=Math.ceil(f.size/CH),ext=(f.name.split('.').pop()||'mp4').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp4',base=Date.now()+'-'+Math.random().toString(36).slice(2,10)+'.'+ext,d={path:base};for(var i=0;i<parts;i++){var chunk=f.slice(i*CH,Math.min(f.size,(i+1)*CH));m.textContent='Uploading part '+(i+1)+' of '+parts+' ('+Math.round(i/parts*100)+'%)... do not close this page.';var sd=await sign({name:f.name,type:f.type,size:chunk.size},base+'.part'+i);await put(sd.url,chunk,f.type)}m.textContent='Uploading 100%...';var thumbPath=null;try{m.textContent='Making thumbnail...';var blob=await new Promise(function(res){var vv=document.createElement('video');vv.muted=true;vv.playsInline=true;vv.src=URL.createObjectURL(f);vv.onloadedmetadata=function(){vv.currentTime=Math.min(0.5,(vv.duration||1)/2)};vv.onseeked=function(){var cv=document.createElement('canvas');cv.width=480;cv.height=Math.round(480*(vv.videoHeight||9)/(vv.videoWidth||16));cv.getContext('2d').drawImage(vv,0,0,cv.width,cv.height);cv.toBlob(res,'image/jpeg',0.82)};vv.onerror=function(){res(null)};setTimeout(function(){res(null)},8000)});if(blob){var sd=await sign({name:'thumb.jpg',type:'image/jpeg',size:blob.size});await put(sd.url,blob,'image/jpeg');thumbPath=sd.path}}catch(err){}var c=await fetch('/admin/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title,path:d.path,thumb:thumbPath,size:f.size,parts:parts,mime:f.type})});if(!c.ok)throw new Error('Save failed');m.textContent='Done.';location.reload()}catch(err){m.textContent=err.message}};document.getElementById('upphoto').onsubmit=async function(e){e.preventDefault();var m=document.getElementById('msg2'),files=[...document.getElementById('file2').files],base=document.getElementById('title2').value.trim();try{for(var i=0;i<files.length;i++){var f=files[i];if(f.size>20971520)throw new Error(f.name+' is over 20 MB.');m.textContent='Uploading photo '+(i+1)+' of '+files.length+' ('+Math.round(i/files.length*100)+'%): '+f.name;var d=await sign(f);await put(d.url,f,f.type);var title=base?(files.length>1?base+' '+(i+1):base):f.name.replace(/\.[^.]+$/,'');var c=await fetch('/admin/complete-photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title,path:d.path,size:f.size})});if(!c.ok)throw new Error('Save failed for '+f.name)}m.textContent='Done. Uploaded '+files.length+' photo(s) (100%).';location.reload()}catch(err){m.textContent=err.message}};<\/script>`));
    }
    if (u.pathname === '/admin/login' && req.method === 'POST') {
      const d = await req.formData();
      if (E('ADMIN_PASSWORD') && d.get('password') === E('ADMIN_PASSWORD')) {
        return new Response(null, { status: 302, headers: { Location: '/admin', 'Set-Cookie': 'admin=' + await token() + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=86400' } });
      }
      return html(page('Admin', '<div class=wrap>Wrong password. <a href=/admin>Try again</a></div>'), 401);
    }
    if (u.pathname === '/admin/logout') {
      return new Response(null, { status: 302, headers: { Location: '/', 'Set-Cookie': 'admin=; HttpOnly; Secure; Path=/; Max-Age=0' } });
    }
    if (u.pathname === '/admin/sign' && req.method === 'POST') {
      if (!await authed(req)) return json({ error: 'Login required' }, 401);
      const d = await req.json();
      if (!d.size || d.size > CHUNK) return json({ error: 'Chunk too large.' }, 400);
      const type = String(d.type || '');
      if (!(type.startsWith('video/') || type.startsWith('image/'))) return json({ error: 'Only video or photo files.' }, 400);
      if (type.startsWith('image/') && d.size > 20971520) return json({ error: 'Photo max 20 MB.' }, 400);
      const ext = (String(d.filename || 'video.mp4').split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
      const path = /^[A-Za-z0-9._-]+$/.test(d.path || '') ? d.path : Date.now() + '-' + crypto.randomUUID().slice(0, 8) + '.' + ext;
      const s = await sb('/storage/v1/object/upload/sign/videos/' + encodeURIComponent(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      return json({ path, url: SB() + '/storage/v1' + s.url });
    }
    if (u.pathname === '/admin/complete' && req.method === 'POST') {
      if (!await authed(req)) return json({ error: 'Login required' }, 401);
      const d = await req.json();
      if (!d.title || !/^[A-Za-z0-9._-]+$/.test(d.path || '')) return json({ error: 'Bad data' }, 400);
      await sb('/rest/v1/videos', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ title: String(d.title).slice(0, 200), path: d.path, thumb: /^[A-Za-z0-9._-]+$/.test(d.thumb || '') ? d.thumb : null, size: Number(d.size) || null, parts: Math.min(25, Math.max(1, Number(d.parts) || 1)), mime: String(d.mime || 'video/mp4').slice(0, 100) }) });
      return json({ ok: true });
    }
    if (u.pathname === '/admin/complete-photo' && req.method === 'POST') {
      if (!await authed(req)) return json({ error: 'Login required' }, 401);
      const d = await req.json();
      if (!d.title || !/^[A-Za-z0-9._-]+$/.test(d.path || '')) return json({ error: 'Bad data' }, 400);
      await sb('/rest/v1/photos', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ title: String(d.title).slice(0, 200), path: d.path, size: Number(d.size) || null }) });
      return json({ ok: true });
    }
    if (u.pathname.startsWith('/admin/delete-photo/') && req.method === 'POST') {
      if (!await authed(req)) return html(page('Admin', 'Login required'), 401);
      const id = u.pathname.split('/')[3];
      const ps = await plist();
       const p = ps.find((x) => x.id === id);
      if (p) {
        await sb('/storage/v1/object/videos/' + encodeURIComponent(p.path), { method: 'DELETE' }).catch(() => {});
        await sb('/rest/v1/photos?id=eq.' + id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      }
      return new Response(null, { status: 302, headers: { Location: '/admin' } });
    }
    if (u.pathname.startsWith('/admin/delete/') && req.method === 'POST') {
      if (!await authed(req)) return html(page('Admin', 'Login required'), 401);
      const id = u.pathname.split('/')[3];
      const vs = await list();
      const v = vs.find((x) => x.id === id);
      if (v) {
        for (let i = 0; i < Math.max(1, Number(v.parts) || 1); i++) await sb('/storage/v1/object/videos/' + encodeURIComponent(v.path + '.part' + i), { method: 'DELETE' }).catch(() => {});
        if (v.thumb) await sb('/storage/v1/object/videos/' + encodeURIComponent(v.thumb), { method: 'DELETE' }).catch(() => {});
        await sb('/rest/v1/videos?id=eq.' + id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      }
      return new Response(null, { status: 302, headers: { Location: '/admin' } });
    }
    return html(page('Not found', '<div class=wrap>Not found.</div>'), 404);
  } catch (e) {
    return html(page('Error', '<div class=wrap><h2>Error</h2><p>' + esc(e.message) + '</p><p><a href=/>Home</a></p></div>'), 500);
  }
};
