// WildPath mines layer: shows MINES (mines.js) on the Mapbox map.
// Black = big mine, location confirmed. Half black / half orange = big mine, location NOT confirmed.
// Orange = strong USGS record backed by an old topo map. Star = Red Point townsite.
const MINE_KIND={
  b:{label:'Confirmed big mines',desc:'200+ ft deep or 1,000+ ft of workings. Location confirmed.'},
  u:{label:'Big mines, not confirmed',desc:'Big mine on record. Exact spot not confirmed.'},
  o:{label:'Likely mines (old map)',desc:'USGS record and an old map both show it.'},
  a:{label:'Mapped entrances (OpenStreetMap)',desc:'Adits and shafts that map volunteers marked. Not on the USGS list.'},
  c:{label:'Caves and lava tubes',desc:'Public caves from park, forest and map sources. Check closures first.'}
};
let _mineVis={b:true,u:true,o:true,a:true,c:true};
try{const v=JSON.parse(localStorage.getItem('wp_mine_vis')||'null');if(v)_mineVis={..._mineVis,...v};}catch(e){}
let _mineMarks={};
try{_mineMarks=JSON.parse(localStorage.getItem('wp_mine_marks')||'{}')||{};}catch(e){}
const _mineFeatures=MINES.map((m,i)=>({i,m}));

function _mineIcon(kind){
  const S=56,c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');
  const cx=S/2,cy=S/2,r=19;
  if(kind==='t'){
    g.fillStyle='#F5C842';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();
    for(let k=0;k<10;k++){const a=-Math.PI/2+k*Math.PI/5,rr=k%2?9:r+3;g.lineTo(cx+rr*Math.cos(a),cy+rr*Math.sin(a));}
    g.closePath();g.fill();g.stroke();return g.getImageData(0,0,S,S);
  }
  g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.fillStyle=kind==='o'?'#ff8c00':kind==='a'?'#17b8a6':kind==='c'?'#9b6bff':'#000';g.fill();
  if(kind==='u'){g.save();g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.clip();g.fillStyle='#ff8c00';g.fillRect(cx,0,S,S);g.restore();}
  g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.lineWidth=3;g.strokeStyle='#fff';g.stroke();
  return g.getImageData(0,0,S,S);
}
function _mineFilter(){
  const kinds=Object.keys(_mineVis).filter(k=>_mineVis[k]).concat(['t']);
  const gone=Object.keys(_mineMarks).filter(k=>_mineMarks[k]==='none').map(Number);
  return ['all',['in',['get','c'],['literal',kinds]],['!',['in',['get','i'],['literal',gone.length?gone:[-1]]]]];
}
function _mineGeoJSON(){
  return{type:'FeatureCollection',features:_mineFeatures.map(({i,m})=>({type:'Feature',geometry:{type:'Point',coordinates:[m.x,m.y]},properties:{i,c:m.c,mk:_mineMarks[i]||'',st:_mineStatusOf(i)}}))};
}
function _initMineLayers(){
  if(!map||typeof MINES==='undefined')return;
  ['b','u','o','a','c','t'].forEach(k=>{if(!map.hasImage('mine-'+k))map.addImage('mine-'+k,_mineIcon(k),{pixelRatio:2});});
  if(map.getSource('mines')){map.getSource('mines').setData(_mineGeoJSON());return;}
  map.addSource('mines',{type:'geojson',data:_mineGeoJSON()});
  const before=map.getLayer('spot-clusters')?'spot-clusters':undefined;
  map.addLayer({id:'mines-been',type:'circle',source:'mines',filter:['all',['==',['get','mk'],'been'],_mineFilter()],
    paint:{'circle-radius':['interpolate',['linear'],['zoom'],8,9,14,17],'circle-color':'rgba(0,0,0,0)','circle-stroke-color':'#4cd964','circle-stroke-width':3}},before);
  map.addLayer({id:'mines-status',type:'circle',source:'mines',filter:['all',['!=',['get','st'],''],_mineFilter()],
    paint:{'circle-radius':['interpolate',['linear'],['zoom'],8,12,14,22],'circle-color':'rgba(0,0,0,0)','circle-stroke-width':3.5,
      'circle-stroke-color':['match',['get','st'],'open','#4cd964','gated','#F5C842','caved','#ff5a4d','flooded','#4aa3ff','filled','#c77dff','private','#ff8c42','not_found','#9aa0a6','rgba(0,0,0,0)']}},before);
  map.addLayer({id:'mines-icons',type:'symbol',source:'mines',filter:_mineFilter(),
    layout:{'icon-image':['concat','mine-',['get','c']],'icon-size':['interpolate',['linear'],['zoom'],8,0.5,14,0.85],'icon-allow-overlap':true,'icon-ignore-placement':true},
    paint:{}},before);
  map.on('click','mines-icons',e=>{const f=e.features&&e.features[0];if(f){e.originalEvent._mineHit=true;_openMinePopup(f.properties.i);}});
  map.on('mouseenter','mines-icons',()=>{map.getCanvas().style.cursor='pointer';});
  map.on('mouseleave','mines-icons',()=>{map.getCanvas().style.cursor='';});
  setTimeout(_loadMineStatuses,1500);
}
function _refreshMines(){
  if(!map||!map.getSource('mines'))return;
  map.getSource('mines').setData(_mineGeoJSON());
  const f=_mineFilter();map.setFilter('mines-icons',f);
  if(map.getLayer('mines-been'))map.setFilter('mines-been',['all',['==',['get','mk'],'been'],f]);
  if(map.getLayer('mines-status'))map.setFilter('mines-status',['all',['!=',['get','st'],''],f]);
}
// ── Community reports (Supabase table mine_reports) ──
const MINE_STATUS={
  open:{label:'Open',color:'#4cd964',desc:'I could see an open entrance'},
  gated:{label:'Gated or fenced',color:'#F5C842',desc:'Closed off with a gate, bars or fence'},
  caved:{label:'Caved in',color:'#ff5a4d',desc:'Entrance collapsed'},
  flooded:{label:'Flooded',color:'#4aa3ff',desc:'Full of water'},
  filled:{label:'Filled in',color:'#c77dff',desc:'Filled or sealed by the state or owner'},
  private:{label:'Posted private',color:'#ff8c42',desc:'No trespassing or private property'},
  not_found:{label:'No mine here',color:'#9aa0a6',desc:'I went to the dot and found nothing'}
};
let _mineStatus={};   // mine_key -> latest status from anyone
let _mineStatusLoaded=false;
function _mineKey(i){const m=MINES[i];return m.n+'|'+m.y.toFixed(4)+','+m.x.toFixed(4);}
const _mineKeyToIdx=(()=>{const o={};MINES.forEach((m,i)=>{o[m.n+'|'+m.y.toFixed(4)+','+m.x.toFixed(4)]=i;});return o;})();
async function _loadMineStatuses(){
  if(typeof db==='undefined'||!_currentUser)return;
  try{
    const {data,error}=await db.from('mine_reports').select('mine_key,status,created_at').order('created_at',{ascending:false}).limit(5000);
    if(error)throw error;
    const seen={};(data||[]).forEach(r=>{if(!(r.mine_key in seen))seen[r.mine_key]=r.status;});
    _mineStatus=seen;_mineStatusLoaded=true;_refreshMines();
  }catch(e){}
}
function _mineStatusOf(i){return _mineStatus[_mineKey(i)]||'';}

// ── Full-page mine view ──
let _minePageIdx=-1;
function _closeMinePage(){const el=document.getElementById('minePage');if(el)el.remove();_minePageIdx=-1;}
function _mineNote(t){t=t.replace(/^Location check:\s*/,'').replace(/^NOT CONFIRMED\.\s*/i,'').replace(/^CONFIRMED[^.:]*[.:]\s*/i,'');return t.charAt(0).toUpperCase()+t.slice(1);}
function _openMinePopup(i){_openMinePage(i);}
function _openMinePage(i){
  const m=MINES[i];if(!m||!map)return;
  _closeMinePage();_minePageIdx=i;window._mineRepPick=null;
  const host=document.getElementById('app')||document.body;
  const el=document.createElement('div');el.id='minePage';
  el.style.cssText='position:absolute;inset:0;z-index:9100;background:var(--bg0);display:flex;flex-direction:column;color:var(--txt0)';
  host.appendChild(el);
  _renderMinePage(i);
  _mineLoadSite(i);_mineLoadReports(i);
}
function _renderMinePage(i,keepScroll){
  const el=document.getElementById('minePage');const m=MINES[i];if(!el||!m)return;
  const sc=el.querySelector('#minePageScroll');const top=keepScroll&&sc?sc.scrollTop:0;
  const esc=sanitize,mk=_mineMarks[i]||'';
  const coord=m.y.toFixed(5)+', '+m.x.toFixed(5);
  const kind=m.c==='b'?{t:'Location confirmed',c:'#4cd964'}:m.c==='u'?{t:'Location not confirmed',c:'#ff5a4d'}:m.c==='o'?{t:'Likely mine, old map backs it up',c:'#ff8c00'}:m.c==='a'?{t:'Mapped entrance (OpenStreetMap)',c:'#17b8a6'}:m.c==='c'?{t:'Cave or lava tube',c:'#9b6bff'}:{t:'Historic townsite',c:'#F5C842'};
  const facts=[];
  if(m.s)facts.push([m.c==='c'?'Status':'USGS status',m.s]);if(m.dp)facts.push(['Depth',m.dp+' ft']);if(m.ln)facts.push(['Workings',m.ln+' ft']);if(m.note)facts.push(['Type',m.note]);
  const st=_mineStatusOf(i);
  const ls='style="color:var(--accent);font-weight:700"';
  const links=[`<a ${ls} href="https://www.google.com/maps?q=${m.y},${m.x}" target="_blank" rel="noopener">Google Maps</a>`];
  if(m.u)links.push(`<a ${ls} href="${esc(m.u)}" target="_blank" rel="noopener">${m.c==='c'?'More info':'USGS record'}</a>`);
  if(m.m)links.push(`<a ${ls} href="${esc(m.m)}" target="_blank" rel="noopener">Mindat</a>`);
  const card='background:var(--bg2);border:1px solid var(--border2);border-radius:14px;padding:14px;margin-bottom:12px';
  const h='font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--txt3);margin-bottom:8px';
  const btn=(on,label,onclick)=>`<button onclick="${onclick}" style="flex:1;padding:12px 8px;border-radius:12px;border:1px solid var(--border2);background:${on?'#4cd964':'var(--bg3)'};color:${on?'#000':'var(--txt0)'};font-weight:700;font-size:13px">${label}</button>`;
  el.innerHTML=`
  <div style="flex-shrink:0;padding:calc(env(safe-area-inset-top,0px) + 14px) 14px 12px;display:flex;align-items:center;gap:12px;border-bottom:1px solid rgba(255,255,255,.08);background:var(--bg0)">
    <div onclick="_closeMinePage()" style="width:40px;height:40px;border-radius:50%;background:var(--bg2);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></div>
    <div style="min-width:0"><div style="font-size:19px;font-weight:800;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.n)}</div>
    <div style="font-size:12px;color:var(--txt3)">${esc(m.co)}${m.c==='c'?'':' County'}</div></div>
  </div>
  <div id="minePageScroll" style="flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 14px calc(env(safe-area-inset-bottom,0px) + 40px)">
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
      <span style="padding:6px 12px;border-radius:20px;background:${kind.c}22;border:1px solid ${kind.c};color:${kind.c};font-size:12px;font-weight:800">${kind.t}</span>
      ${st&&MINE_STATUS[st]?`<span style="padding:6px 12px;border-radius:20px;background:${MINE_STATUS[st].color}22;border:1px solid ${MINE_STATUS[st].color};color:${MINE_STATUS[st].color};font-size:12px;font-weight:800">Latest report: ${MINE_STATUS[st].label}</span>`:''}
    </div>
    <div style="display:flex;gap:8px;margin-bottom:12px">
      ${btn(false,'Directions',`window.open('https://www.google.com/maps/dir/?api=1&destination=${m.y},${m.x}','_blank')`)}
      ${btn(false,'Show on map',`_mineShowOnMap(${i})`)}
      ${btn(false,'Old map here',`_mineOldMap(${i})`)}
    </div>
    ${m.warn?`<div style="background:#3a1512;border:1px solid #e0534a;border-radius:14px;padding:12px;margin-bottom:12px;font-size:13px;line-height:1.45"><b style="color:#ff8a80">Warning:</b> ${esc(m.warn)}</div>`:''}
    <div style="${card}"><div style="${h}">About this ${m.c==='c'?'cave':'mine'}</div>
      ${facts.length?facts.map(f=>`<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;font-size:14px"><span style="color:var(--txt3)">${f[0]}</span><b style="text-align:right">${esc(String(f[1]))}</b></div>`).join(''):'<div style="font-size:14px;color:var(--txt3)">No details on record.</div>'}
      ${m.qt?`<div style="font-size:13px;line-height:1.5;margin-top:8px;padding-top:8px;border-top:1px solid var(--border2)">${esc(_mineNote(m.qt))}</div>`:''}
      ${m.w&&m.c!=='o'?`<div style="font-size:12px;line-height:1.5;color:var(--txt3);margin-top:6px">${esc(m.w)}</div>`:''}
    </div>
    <div style="${card}"><div style="${h}">Who owns this spot</div><div id="mineSite" style="font-size:14px;line-height:1.5;color:var(--txt3)">Checking BLM records…</div></div>
    <div style="${card}"><div style="${h}">Location</div>
      <div style="font-size:15px;font-weight:700">${coord} <a href="#" onclick="navigator.clipboard&&navigator.clipboard.writeText('${coord}');showToast('Coordinates copied');return false" style="font-size:13px;color:var(--accent);margin-left:6px">Copy</a></div>
      <div style="font-size:13px;margin-top:8px">${links.join(' · ')}</div>
    </div>
    ${m.c==='t'?'':`
    <div style="${card}"><div style="${h}">Reports from the field</div>
      <div id="mineReports" style="font-size:14px;color:var(--txt3)">Loading…</div>
      <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border2)">
        <div style="font-size:15px;font-weight:800;margin-bottom:8px">Add your report</div>
        <div id="mineStatusChips" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">${Object.entries(MINE_STATUS).map(([k,v])=>`<div data-st="${k}" onclick="_pickMineStatus('${k}')" style="padding:9px 13px;border-radius:20px;border:1.5px solid ${v.color};color:${v.color};font-size:13px;font-weight:700;cursor:pointer">${v.label}</div>`).join('')}</div>
        <div id="mineStatusHint" style="font-size:12px;color:var(--txt3);margin-bottom:8px;min-height:16px">Pick what you found.</div>
        <div style="display:flex;gap:8px;margin-bottom:8px"><div style="font-size:13px;color:var(--txt3);align-self:center">Date</div><input id="mineRepDate" type="date" value="${new Date().toISOString().slice(0,10)}" style="flex:1;padding:10px;border-radius:10px;border:1px solid var(--border2);background:var(--bg3);color:var(--txt0);font-size:14px"></div>
        <textarea id="mineRepNote" rows="3" placeholder="What did you see? Is the road open, any gate, where to park…" style="width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid var(--border2);background:var(--bg3);color:var(--txt0);font-size:14px;resize:vertical"></textarea>
        <div style="display:flex;gap:10px;align-items:center;margin:8px 0">
          <label style="padding:10px 14px;border-radius:10px;border:1px dashed var(--border2);font-size:13px;font-weight:700;cursor:pointer">Add photo<input id="mineRepPhoto" type="file" accept="image/*" style="display:none" onchange="_mineRepPreview(this)"></label>
          <img id="mineRepPrev" style="display:none;width:54px;height:54px;object-fit:cover;border-radius:8px">
        </div>
        <button id="mineRepSubmit" onclick="_submitMineReport(${i})" style="width:100%;padding:14px;border-radius:12px;border:none;background:var(--accent);color:#0f1a0a;font-weight:800;font-size:15px">Post report</button>
        <div style="font-size:11px;color:var(--txt3);margin-top:6px">Everyone signed in to Spelunking can see reports.</div>
      </div>
    </div>
    <div style="${card}"><div style="${h}">Just for me</div>
      <div style="display:flex;gap:8px">${btn(mk==='been','I have been there',`_markMine(${i},'been')`)}${btn(false,'Hide from my map',`_markMine(${i},'none')`)}</div></div>`}
    <div style="font-size:12px;line-height:1.5;color:#e0786f;margin-top:6px"><b>Old mines can kill.</b> Bad air, hidden shafts and rotten timber. Look from outside and never go in. Check who owns the land before you go.</div>
  </div>`;
  const sc2=el.querySelector('#minePageScroll');if(sc2)sc2.scrollTop=top;
  if(window._mineRepPick)_pickMineStatus(window._mineRepPick);
}
function _mineShowOnMap(i){const m=MINES[i];_closeMinePage();map.flyTo({center:[m.x,m.y],zoom:Math.max(map.getZoom(),15),duration:900});}
function _mineOldMap(i){
  const m=MINES[i];_closeMinePage();
  if(!_landOn.old1&&!_landOn.old2){_landOn.old1=true;_landSave();_landAdd('old1');_renderLandPanel();}
  map.flyTo({center:[m.x,m.y],zoom:Math.max(map.getZoom(),14.5),duration:900});
  showToast('Old map on. Turn it off in the side menu.');
}
async function _mineLoadSite(i){
  const m=MINES[i];const el0=()=>document.getElementById('mineSite');
  try{
    const info=await _siteInfo(m.y,m.x,true,true);if(_minePageIdx!==i||!el0())return;
    let h='';
    if(info.owner){const o=info.owner;h+=`<div style="color:var(--txt0);font-weight:700;font-size:15px">${sanitize(o.who)}</div>${o.unit&&!o.pvt?`<div>${sanitize(o.unit)}</div>`:''}<div style="font-size:12px;margin-top:4px">${o.pvt?'Private or not tracked in federal and state maps. Ask the county for parcel records and get permission.':'Public land. Boundaries can be off by a few hundred feet.'}</div>`;}
    else h+='<div>Ownership could not be checked right now.</div>';
    if(m.c==='c'){el0().innerHTML=h;return;}
    h+=`<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border2)"><div style="color:var(--txt0);font-weight:700">Active mining claims at this spot</div>`;
    if(info.claims===null)h+='<div>Could not check claims right now.</div>';
    else if(!info.claims.length)h+='<div style="font-size:13px">None found. BLM maps most claims only to the nearest quarter-section, so a claim could still be close by.</div>';
    else h+=info.claims.slice(0,6).map(c=>`<div style="font-size:13px;margin-top:4px">${_claimLine(c)}</div>`).join('')+'<div style="font-size:12px;margin-top:6px">Someone holds mining rights here. Do not dig, and respect any posted signs.</div>';
    h+='</div>';
    el0().innerHTML=h;
  }catch(e){const e0=el0();if(e0)e0.textContent='Ownership could not be checked right now.';}
}
function _ago(d){const s=(Date.now()-new Date(d).getTime())/1000;if(s<3600)return Math.max(1,Math.round(s/60))+' min ago';if(s<86400)return Math.round(s/3600)+' h ago';if(s<86400*60)return Math.round(s/86400)+' days ago';return new Date(d).toLocaleDateString();}
async function _mineLoadReports(i){
  const el=()=>document.getElementById('mineReports');if(!el())return;
  try{
    const {data,error}=await db.from('mine_reports').select('*').eq('mine_key',_mineKey(i)).order('created_at',{ascending:false}).limit(30);
    if(error)throw error;if(_minePageIdx!==i||!el())return;
    const me=String(_myUid());
    el().innerHTML=!data.length?'<div>No reports yet. Be the first.</div>':data.map(r=>{
      const S=MINE_STATUS[r.status]||{label:r.status,color:'#888'};
      return `<div style="padding:10px 0;border-bottom:1px solid var(--border2)">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="padding:3px 10px;border-radius:14px;background:${S.color}22;border:1px solid ${S.color};color:${S.color};font-size:12px;font-weight:800">${S.label}</span>
        <span style="font-size:12px;color:var(--txt3)">${sanitize(r.username||'Someone')} · visited ${r.visited_on?new Date(r.visited_on+'T12:00:00').toLocaleDateString():''} · posted ${_ago(r.created_at)}</span>
        ${String(r.user_id)===me?`<span onclick="_deleteMineReport('${r.id}',${i})" style="margin-left:auto;font-size:12px;color:#ff8a80;cursor:pointer">Delete</span>`:''}</div>
        ${r.note?`<div style="font-size:14px;color:var(--txt0);margin-top:6px;line-height:1.45;white-space:pre-wrap">${sanitize(r.note)}</div>`:''}
        ${r.photo_url?`<a href="${sanitize(r.photo_url)}" target="_blank" rel="noopener"><img src="${sanitize(r.photo_url)}" loading="lazy" style="margin-top:8px;max-width:100%;max-height:220px;border-radius:10px;display:block"></a>`:''}
      </div>`;}).join('');
  }catch(e){const x=el();if(x)x.innerHTML='<div>Reports are not available right now.</div>';}
}
function _pickMineStatus(k){
  window._mineRepPick=k;
  document.querySelectorAll('#mineStatusChips [data-st]').forEach(c=>{const on=c.dataset.st===k;const col=MINE_STATUS[c.dataset.st].color;c.style.background=on?col:'transparent';c.style.color=on?'#000':col;});
  const h=document.getElementById('mineStatusHint');if(h)h.textContent=MINE_STATUS[k].desc;
}
function _mineRepPreview(inp){
  const f=inp.files&&inp.files[0];const im=document.getElementById('mineRepPrev');if(!f||!im)return;
  im.src=URL.createObjectURL(f);im.style.display='block';
}
// Shrink a photo to about 1280px so uploads stay small on phone data.
function _shrinkPhoto(file){
  return new Promise((res,rej)=>{
    const im=new Image();im.onload=()=>{
      const k=Math.min(1,1280/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',0.82));
    };im.onerror=rej;im.src=URL.createObjectURL(file);
  });
}
async function _submitMineReport(i){
  const st=window._mineRepPick;if(!st){showToast('Pick what you found first');return;}
  const b=document.getElementById('mineRepSubmit');b.disabled=true;b.textContent='Posting…';
  try{
    let photo_url=null;const f=document.getElementById('mineRepPhoto').files[0];
    if(f){photo_url=await _sbUploadDataUrl('Spot Photos',await _shrinkPhoto(f),'jpg');}
    const row={mine_key:_mineKey(i),user_id:_myUid(),username:(_currentUser&&_currentUser.username)||null,status:st,note:(document.getElementById('mineRepNote').value||'').trim().slice(0,1000)||null,photo_url,visited_on:document.getElementById('mineRepDate').value||null};
    const {error}=await db.from('mine_reports').insert(row);if(error)throw error;
    window._mineRepPick=null;_mineStatus[row.mine_key]=st;_refreshMines();
    showToast('Report posted');_renderMinePage(i,true);_mineLoadSite(i);_mineLoadReports(i);
  }catch(e){b.disabled=false;b.textContent='Post report';showToast('Could not post the report. Try again.');}
}
async function _deleteMineReport(id,i){
  if(!confirm('Delete your report?'))return;
  try{const {error}=await db.from('mine_reports').delete().eq('id',id);if(error)throw error;showToast('Report deleted');_mineLoadReports(i);_loadMineStatuses();}catch(e){showToast('Could not delete');}
}
function _markMine(i,v){
  if(v==='none'&&!confirm('Hide this mine from your map? (You can bring all hidden mines back in the side menu.)'))return;
  if(v==='been'&&_mineMarks[i]==='been')delete _mineMarks[i];else _mineMarks[i]=v;
  try{localStorage.setItem('wp_mine_marks',JSON.stringify(_mineMarks));}catch(e){}
  _refreshMines();
  if(v==='none'){_closeMinePage();showToast('Mine hidden');}
  else{if(_mineMarks[i]==='been')showToast('Marked as visited');_renderMinePage(i,true);_mineLoadSite(i);_mineLoadReports(i);}
  _renderMinePanel();
}
function _resetHiddenMines(){
  Object.keys(_mineMarks).forEach(k=>{if(_mineMarks[k]==='none')delete _mineMarks[k];});
  try{localStorage.setItem('wp_mine_marks',JSON.stringify(_mineMarks));}catch(e){}
  _refreshMines();_renderMinePanel();showToast('Hidden mines are back');
}
function _toggleMineKind(k){
  _mineVis[k]=!_mineVis[k];
  try{localStorage.setItem('wp_mine_vis',JSON.stringify(_mineVis));}catch(e){}
  _refreshMines();_renderMinePanel();
}
function _renderMinePanel(){
  const el=document.getElementById('sidePanelMines');if(!el)return;
  const n={b:0,u:0,o:0,a:0,c:0};MINES.forEach((m,i)=>{if(n[m.c]!==undefined&&_mineMarks[i]!=='none')n[m.c]++;});
  const dot={b:'#000',u:'linear-gradient(90deg,#000 50%,#ff8c00 50%)',o:'#ff8c00',a:'#17b8a6',c:'#9b6bff'};
  const hidden=Object.values(_mineMarks).filter(v=>v==='none').length;
  el.innerHTML=['b','u','o','a','c'].map(k=>`
    <div onclick="_toggleMineKind('${k}')" class="side-layer-row" style="display:flex;align-items:center;gap:12px;padding:11px 14px;background:var(--bg2);border:1px solid var(--border2);cursor:pointer">
      <div style="width:16px;height:16px;border-radius:50%;background:${dot[k]};border:2px solid #fff;flex-shrink:0"></div>
      <div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600;color:var(--txt0)">${MINE_KIND[k].label} (${n[k]})</div>
      <div style="font-size:11px;color:var(--txt3);margin-top:1px">${MINE_KIND[k].desc}</div></div>
      <div class="side-layer-toggle ${_mineVis[k]?'on':'off'}"><div class="side-layer-knob"></div></div>
    </div>`).join('')+
    (hidden?`<div onclick="_resetHiddenMines()" style="padding:10px 14px;font-size:12px;color:var(--accent);cursor:pointer">Show ${hidden} hidden mine${hidden>1?'s':''} again</div>`:'');
}

// ── My Spots list (side menu) ──
function _mySpotsList(){
  const myUid=String(_myUid());
  const ids=new Set(getSavedSpotIds().map(String));
  const pend=getPendingSpots().filter(s=>String(s._submitterUid)===myUid);
  const all=[...userSpots,...pend,...personalSpots];
  const seen=new Set(),out=[];
  [...all,...spots].forEach(s=>{
    const mine=String(s.submittedBy||s._submitterUid||'')===myUid||personalSpots.includes(s);
    if(!s||seen.has(String(s.id))||!(mine||ids.has(String(s.id))))return;
    seen.add(String(s.id));out.push(s);
  });
  return out;
}
let _mySpotCache=[];
function _renderMySpotsPanel(){
  const el=document.getElementById('sidePanelMySpots');if(!el)return;
  _mySpotCache=_mySpotsList();
  el.innerHTML=_mySpotCache.length?_mySpotCache.map((s,k)=>`
    <div onclick="_openMySpot(${k})" style="display:flex;align-items:center;gap:12px;padding:11px 14px;background:var(--bg2);border:1px solid var(--border2);cursor:pointer">
      <div style="width:10px;height:10px;border-radius:50%;background:${personalSpots.includes(s)?'#D4A843':'#E05252'};flex-shrink:0"></div>
      <div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600;color:var(--txt0);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${sanitize(s.name||'Spot')}</div>
      <div style="font-size:11px;color:var(--txt3)">${sanitize(s.typeLabel||s.type||'')}${s.status==='pending'||s._submitterUid?' · pending':''}</div></div>
    </div>`).join(''):'<div style="padding:12px 14px;font-size:12px;color:var(--txt3);background:var(--bg2);border:1px solid var(--border2);border-radius:12px">No spots yet. Tap + on the map to add one, or save a spot.</div>';
}
function _openMySpot(k){
  const s=_mySpotCache[k];if(!s)return;
  toggleSidePanel();
  if(map&&s.lat&&s.lng)map.flyTo({center:[s.lng,s.lat],zoom:Math.max(map.getZoom(),13)});
  setTimeout(()=>openDetail(s.id),350);
}
function _renderAccountRow(){
  const el=document.getElementById('sidePanelAccount');if(!el)return;
  const u=_currentUser||{};
  el.innerHTML=`<div style="min-width:0"><div style="font-size:14px;font-weight:700;color:var(--txt0);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${sanitize(u.username||'')}</div>
    <div style="font-size:11px;color:var(--txt3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${sanitize(u.email||'')}</div></div>
    <div onclick="toggleSidePanel();signOut()" style="margin-left:auto;padding:8px 14px;border-radius:10px;border:1px solid var(--border2);font-size:13px;font-weight:700;color:var(--txt0);cursor:pointer;flex-shrink:0">Sign out</div>`;
}
function _refreshSidePanelExtras(){_renderAccountRow();_renderMinePanel();_renderMySpotsPanel();}
