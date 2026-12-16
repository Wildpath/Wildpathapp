// WildPath mines layer: shows MINES (mines.js) on the Mapbox map.
// Black = big mine, location confirmed. Half black / half orange = big mine, location NOT confirmed.
// Orange = strong USGS record backed by an old topo map. Star = Red Point townsite.
const MINE_KIND={
  b:{label:'Confirmed big mines',desc:'200+ ft deep or 1,000+ ft of workings. Location confirmed.'},
  u:{label:'Big mines, not confirmed',desc:'Big mine on record. Exact spot not confirmed.'},
  o:{label:'Likely mines (old map)',desc:'USGS record and an old map both show it.'}
};
let _mineVis={b:true,u:true,o:true};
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
  g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.fillStyle=kind==='o'?'#ff8c00':'#000';g.fill();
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
  return{type:'FeatureCollection',features:_mineFeatures.map(({i,m})=>({type:'Feature',geometry:{type:'Point',coordinates:[m.x,m.y]},properties:{i,c:m.c,mk:_mineMarks[i]||''}}))};
}
function _initMineLayers(){
  if(!map||typeof MINES==='undefined')return;
  ['b','u','o','t'].forEach(k=>{if(!map.hasImage('mine-'+k))map.addImage('mine-'+k,_mineIcon(k),{pixelRatio:2});});
  if(map.getSource('mines')){map.getSource('mines').setData(_mineGeoJSON());return;}
  map.addSource('mines',{type:'geojson',data:_mineGeoJSON()});
  const before=map.getLayer('spot-clusters')?'spot-clusters':undefined;
  map.addLayer({id:'mines-been',type:'circle',source:'mines',filter:['all',['==',['get','mk'],'been'],_mineFilter()],
    paint:{'circle-radius':['interpolate',['linear'],['zoom'],8,9,14,17],'circle-color':'rgba(0,0,0,0)','circle-stroke-color':'#4cd964','circle-stroke-width':3}},before);
  map.addLayer({id:'mines-icons',type:'symbol',source:'mines',filter:_mineFilter(),
    layout:{'icon-image':['concat','mine-',['get','c']],'icon-size':['interpolate',['linear'],['zoom'],8,0.5,14,0.85],'icon-allow-overlap':true,'icon-ignore-placement':true},
    paint:{}},before);
  map.on('click','mines-icons',e=>{const f=e.features&&e.features[0];if(f){e.originalEvent._mineHit=true;_openMinePopup(f.properties.i);}});
  map.on('mouseenter','mines-icons',()=>{map.getCanvas().style.cursor='pointer';});
  map.on('mouseleave','mines-icons',()=>{map.getCanvas().style.cursor='';});
}
function _refreshMines(){
  if(!map||!map.getSource('mines'))return;
  map.getSource('mines').setData(_mineGeoJSON());
  const f=_mineFilter();map.setFilter('mines-icons',f);
  if(map.getLayer('mines-been'))map.setFilter('mines-been',['all',['==',['get','mk'],'been'],f]);
}
let _minePopup=null;
function _mineNote(t){t=t.replace(/^Location check:\s*/,'').replace(/^NOT CONFIRMED\.\s*/i,'').replace(/^CONFIRMED[^.:]*[.:]\s*/i,'');return t.charAt(0).toUpperCase()+t.slice(1);}
function _openMinePopup(i){
  const m=MINES[i];if(!m||!map)return;
  const esc=sanitize,mk=_mineMarks[i]||'';
  const coord=m.y.toFixed(5)+', '+m.x.toFixed(5);
  const loc=m.c==='u'?'<div style="color:#ff5a4d;font-weight:800;margin:6px 0 2px">Location not confirmed</div>'
           :m.c==='b'?'<div style="color:#4cd964;font-weight:800;margin:6px 0 2px">Location confirmed</div>':'';
  const bits=[];
  if(m.s)bits.push(esc(m.s));if(m.dp)bits.push('depth '+m.dp+' ft');if(m.ln)bits.push(m.ln+' ft of workings');
  const links=[`<a href="https://www.google.com/maps?q=${m.y},${m.x}" target="_blank" rel="noopener">Google Maps</a>`];
  if(m.u)links.push(`<a href="${esc(m.u)}" target="_blank" rel="noopener">USGS record</a>`);
  if(m.m)links.push(`<a href="${esc(m.m)}" target="_blank" rel="noopener">Mindat</a>`);
  const btn=(on,t,v)=>`<button onclick="_markMine(${i},'${v}')" style="flex:1;padding:8px 6px;border-radius:8px;border:1px solid #888;background:${on?'#4cd964':'#fff'};color:#000;font-weight:700;font-size:12px">${t}</button>`;
  const html=`<div style="font:13px/1.4 -apple-system,system-ui,sans-serif;color:#111;max-width:250px">
    <div style="font-size:15px;font-weight:800">${esc(m.n)}</div>
    <div style="color:#555">${esc(m.co)} County${bits.length?' · '+bits.join(' · '):''}</div>
    ${loc}${m.qt?`<div style="margin:2px 0 6px">${esc(_mineNote(m.qt))}</div>`:''}
    ${m.w&&m.c!=='o'?`<div style="color:#444;margin-bottom:6px">${esc(m.w)}</div>`:''}
    ${m.warn?`<div style="background:#fde8e6;border:1px solid #e0534a;border-radius:8px;padding:6px;margin-bottom:6px"><b>Warning:</b> ${esc(m.warn)}</div>`:''}
    <div style="margin:4px 0">Coordinates: <b>${coord}</b> <a href="#" onclick="navigator.clipboard&&navigator.clipboard.writeText('${coord}');showToast('Coordinates copied');return false">Copy</a></div>
    <div style="margin-bottom:8px">${links.join(' · ')}</div>
    ${m.c==='t'?'':`<div style="display:flex;gap:6px;margin-bottom:8px">${btn(mk==='been','I have been there','been')}${btn(false,'No mine here','none')}</div>`}
    <div style="font-size:11px;color:#8a2d25"><b>Old mines can kill.</b> Bad air, hidden shafts and rotten timber. Look from outside and never go in. Check land ownership before you go.</div></div>`;
  if(_minePopup)_minePopup.remove();
  _minePopup=new mapboxgl.Popup({maxWidth:'280px',offset:14}).setLngLat([m.x,m.y]).setHTML(html).addTo(map);
}
function _markMine(i,v){
  if(v==='none'&&!confirm('Hide this mine from your map? (You can bring all hidden mines back in the side menu.)'))return;
  if(v==='been'&&_mineMarks[i]==='been')delete _mineMarks[i];else _mineMarks[i]=v;
  try{localStorage.setItem('wp_mine_marks',JSON.stringify(_mineMarks));}catch(e){}
  _refreshMines();if(_minePopup){_minePopup.remove();_minePopup=null;}
  if(v==='none')showToast('Mine hidden');else if(_mineMarks[i]==='been')showToast('Marked as visited');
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
  const n={b:0,u:0,o:0};MINES.forEach((m,i)=>{if(n[m.c]!==undefined&&_mineMarks[i]!=='none')n[m.c]++;});
  const dot={b:'#000',u:'linear-gradient(90deg,#000 50%,#ff8c00 50%)',o:'#ff8c00'};
  const hidden=Object.values(_mineMarks).filter(v=>v==='none').length;
  el.innerHTML=['b','u','o'].map(k=>`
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
