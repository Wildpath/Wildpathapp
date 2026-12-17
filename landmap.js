// WildPath land layers, Placer + Nevada County area only.
// Ownership comes straight from the BLM national Surface Management Agency map
// (gis.blm.gov), drawn as map images limited to the two counties. County lines come from Census TIGERweb.
const LAND_BOUNDS=[-121.49,38.70,-119.99,39.53]; // west, south, east, north around Placer + Nevada
const _SMA='https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer';
const LAND_KINDS={
  blm:{label:'BLM Land',layers:'22',opacity:0.65,swatch:'#FEE679'},
  usfs:{label:'National Forest',layers:'24',opacity:0.6,swatch:'#CCEBC5'},
  state:{label:'State Land / Parks',layers:'29',opacity:0.7,swatch:'#B3E3EE'},
  other:{label:'Other Public (military, local, reclamation)',layers:'21,23,25,26,27,28,30',opacity:0.6,swatch:'#C8C8C8'},
  priv:{label:'Private or Unknown',layers:'31',opacity:0.4,swatch:'#FFFFFF'}
};
// Research layers: active BLM mining claims, USGS lidar terrain shading, old USGS topo maps.
const _CLAIMS='https://nlsdbpubgis.blm.gov/arcgis/rest/services/Mining_Claims/MiningClaims/MapServer';
const _LIDAR='https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage';
const _OLDTOPO='https://historical1.arcgis.com/arcgis/rest/services/USA_Historical_Topo_Maps/ImageServer/exportImage';
const _yr=y=>Date.UTC(y,0,1);
const EXTRA_KINDS={
  claims:{label:'Active Mining Claims (BLM)',note:'Zoom in. Tap a claim for details.',swatch:'#E040FB',opacity:0.55,minzoom:11,
    tiles:_CLAIMS+'/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:1&f=image'},
  lidar:{label:'Lidar Terrain Shading',note:'Shows pits, tailings, ditches and road cuts. Slow to load.',swatch:'#8a8a8a',opacity:0.7,minzoom:10,
    tiles:_LIDAR+'?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=jpgpng&renderingRule='+encodeURIComponent('{"rasterFunction":"Hillshade Multidirectional"}')+'&f=image'},
  old1:{label:'Old Map 1880s to 1910s',note:'USGS maps from the gold rush era. Mines are labeled.',swatch:'#D9B77A',opacity:0.92,minzoom:9,
    tiles:_OLDTOPO+'?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=jpgpng&f=image&time='+_yr(1880)+','+_yr(1915)},
  old2:{label:'Old Map 1930s to 1960s',note:'Mid-century USGS maps.',swatch:'#C9B38C',opacity:0.92,minzoom:9,
    tiles:_OLDTOPO+'?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=jpgpng&f=image&time='+_yr(1930)+','+_yr(1965)}
};
const _AGENCY_NAME={BLM:'Bureau of Land Management',USFS:'US Forest Service',ST:'State land',LG:'Local government',PVT:'Private or unknown',DOD:'Dept. of Defense',USBR:'Bureau of Reclamation',BIA:'Bureau of Indian Affairs',USAF:'US Air Force',USACE:'Army Corps of Engineers',NPS:'National Park Service',USFW:'US Fish and Wildlife',UND:'Undetermined'};
let _landOn={};try{_landOn=JSON.parse(localStorage.getItem('wp_land_on')||'{}')||{};}catch(e){}
function _landSave(){try{localStorage.setItem('wp_land_on',JSON.stringify(_landOn));}catch(e){}}
function _landBefore(){return ['mines-been','spot-clusters'].find(i=>map.getLayer(i));}
function _landBeforeBase(){return ['landr-blm','landr-usfs','landr-state','landr-other','landr-priv','landr-claims','pn-counties-line','mines-been','spot-clusters'].find(i=>map.getLayer(i));}
function _landAdd(k){
  if(!map||!_landOn[k])return;
  const id='landr-'+k,K=LAND_KINDS[k]||EXTRA_KINDS[k];if(!K)return;
  const ex=!!EXTRA_KINDS[k];
  if(!map.getSource(id)){
    const tiles=ex?K.tiles:_SMA+'/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:'+K.layers+'&f=image';
    map.addSource(id,{type:'raster',tiles:[tiles],tileSize:256,bounds:LAND_BOUNDS,minzoom:ex?(K.minzoom||6):6,maxzoom:ex?16:17});
  }
  if(!map.getLayer(id))map.addLayer({id,type:'raster',source:id,minzoom:ex?(K.minzoom||0):0,paint:{'raster-opacity':K.opacity,'raster-fade-duration':150}},ex&&k!=='claims'?_landBeforeBase():_landBefore());
}
function _landRemove(k){const id='landr-'+k;if(map.getLayer(id))map.removeLayer(id);if(map.getSource(id))map.removeSource(id);}
function _countiesAdd(){
  if(!map||!_landOn.counties)return;
  const add=data=>{
    if(!map.getSource('pn-counties'))map.addSource('pn-counties',{type:'geojson',data});
    if(!map.getLayer('pn-counties-line'))map.addLayer({id:'pn-counties-line',type:'line',source:'pn-counties',paint:{'line-color':'#ffffff','line-width':2.2,'line-dasharray':[3,2],'line-opacity':0.9}},_landBefore());
  };
  if(window._pnCounties){add(window._pnCounties);return;}
  const q="https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/11/query?where="+encodeURIComponent("STATE='06' AND BASENAME IN ('Placer','Nevada')")+"&outFields=BASENAME&returnGeometry=true&maxAllowableOffset=0.0005&geometryPrecision=5&outSR=4326&f=geojson";
  fetch(q).then(r=>r.json()).then(j=>{if(!j.features||j.features.length!==2)throw 0;window._pnCounties=j;add(j);})
    .catch(()=>{_landOn.counties=false;_landSave();_renderLandPanel();showToast('County lines could not load');});
}
function _countiesRemove(){if(map.getLayer('pn-counties-line'))map.removeLayer('pn-counties-line');if(map.getSource('pn-counties'))map.removeSource('pn-counties');}
function _initLandPN(){
  if(!map)return;
  ['old1','old2','lidar'].forEach(_landAdd);
  Object.keys(LAND_KINDS).forEach(_landAdd);
  _landAdd('claims');
  _countiesAdd();
  if(!window._landClickBound){
    window._landClickBound=true;
    map.on('click',_landIdentify);
  }
}
function toggleLandPN(k){
  _landOn[k]=!_landOn[k];_landSave();
  if(k==='counties'){_landOn[k]?_countiesAdd():_countiesRemove();}
  else{
    if(_landOn[k]&&(k==='old1'||k==='old2')){const o=k==='old1'?'old2':'old1';if(_landOn[o]){_landOn[o]=false;_landRemove(o);_landSave();}}
    _landOn[k]?_landAdd(k):_landRemove(k);
  }
  _renderLandPanel();
  if(_landOn[k]&&k==='claims'&&map&&map.getZoom()<11)showToast('Zoom in to see mining claims');
  if(_landOn[k]&&k!=='counties'&&map){
    const c=map.getCenter(),b=LAND_BOUNDS;
    if(c.lng<b[0]||c.lng>b[2]||c.lat<b[1]||c.lat>b[3])showToast('Land layers cover Placer and Nevada County only');
  }
}
// Ownership + active claims at a point (used by map taps and the mine page).
async function _siteInfo(lat,lng,wantOwner,wantClaims){
  const out={owner:null,claims:null};
  const jobs=[];
  if(wantOwner)jobs.push(fetch(_SMA+'/1/query?where=1%3D1&geometry='+lng+','+lat+'&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=ADMIN_AGENCY_CODE,ADMIN_UNIT_NAME&returnGeometry=false&f=json').then(r=>r.json()).then(j=>{const a=j.features&&j.features[0]&&j.features[0].attributes;if(a)out.owner={code:a.ADMIN_AGENCY_CODE,who:_AGENCY_NAME[a.ADMIN_AGENCY_CODE]||a.ADMIN_AGENCY_CODE||'Unknown',unit:a.ADMIN_UNIT_NAME,pvt:a.ADMIN_AGENCY_CODE==='PVT'};}).catch(()=>{}));
  if(wantClaims)jobs.push(fetch(_CLAIMS+'/1/query?where=1%3D1&geometry='+lng+','+lat+'&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=CSE_NAME,CSE_DISP,LOC_DT,MC_PATENTED&returnGeometry=false&f=json').then(r=>r.json()).then(j=>{if(j.features)out.claims=j.features.map(f=>f.attributes);}).catch(()=>{}));
  await Promise.all(jobs);return out;
}
function _claimLine(c){
  const d=c.LOC_DT?new Date(c.LOC_DT).getFullYear():'';
  return sanitize(c.CSE_NAME||'Claim')+(c.CSE_DISP?' · '+sanitize(c.CSE_DISP):'')+(d?' · located '+d:'')+(String(c.MC_PATENTED||'').toUpperCase().startsWith('Y')?' · <b>patented (private)</b>':'');
}
// Tap the map with a land or claims layer on: say who owns the ground there.
let _landPopup=null;
async function _landIdentify(e){
  const wantOwner=Object.keys(LAND_KINDS).some(k=>_landOn[k]),wantClaims=!!_landOn.claims;
  if(!map||!(wantOwner||wantClaims))return;
  const hit=map.queryRenderedFeatures(e.point,{layers:['mines-icons','spot-circles','spot-clusters'].filter(i=>map.getLayer(i))});
  if(hit.length||(e.originalEvent&&e.originalEvent._mineHit))return;
  const b=LAND_BOUNDS,{lng,lat}=e.lngLat;
  if(lng<b[0]||lng>b[2]||lat<b[1]||lat>b[3])return;
  const info=await _siteInfo(lat,lng,wantOwner,wantClaims&&map.getZoom()>=11);
  if(!info.owner&&!(info.claims&&info.claims.length))return;
  let html='';
  if(info.owner){const o=info.owner;html+=`<b>${sanitize(o.who)}</b>${o.unit&&!o.pvt?'<br>'+sanitize(o.unit):''}<div style="font-size:11px;color:#555;margin-top:4px">${o.pvt?'Private or not tracked in federal and state maps. Check county parcel records before you go.':'From the BLM national land ownership map. Boundaries can be off by a few hundred feet.'}</div>`;}
  if(info.claims&&info.claims.length){html+=`<div style="margin-top:8px;padding-top:6px;border-top:1px solid #ddd"><b>Active mining claim${info.claims.length>1?'s':''} here</b>`+info.claims.slice(0,4).map(c=>'<br>'+_claimLine(c)).join('')+`<div style="font-size:11px;color:#555;margin-top:4px">A claim holder has rights to minerals there. BLM maps most claims only to the nearest quarter-section, so the outline is approximate.</div></div>`;}
  if(_landPopup)_landPopup.remove();
  _landPopup=new mapboxgl.Popup({offset:8,maxWidth:'260px'}).setLngLat(e.lngLat).setHTML(`<div style="font:13px/1.4 -apple-system,system-ui,sans-serif;color:#111">${html}</div>`).addTo(map);
}
function _renderLandPanel(){
  const el=document.getElementById('sidePanelLandLayers');if(!el)return;
  const row=(k,label,sw,extra)=>`<div onclick="toggleLandPN('${k}')" class="side-layer-row" style="display:flex;align-items:center;gap:12px;padding:11px 14px;background:var(--bg2);border:1px solid var(--border2);cursor:pointer">
    <div style="width:16px;height:16px;border-radius:4px;background:${sw};border:1px solid rgba(255,255,255,.35);flex-shrink:0"></div>
    <span style="font-size:13px;font-weight:600;color:var(--txt0);flex:1">${label}</span>
    <div class="side-layer-toggle ${_landOn[k]?'on':'off'}"><div class="side-layer-knob"></div></div></div>`;
  el.innerHTML=Object.entries(LAND_KINDS).map(([k,K])=>row(k,K.label,K.swatch)).join('')+row('counties','County Lines','transparent');
  const rs=document.getElementById('sidePanelResearch');
  if(rs)rs.innerHTML=Object.entries(EXTRA_KINDS).map(([k,K])=>`<div onclick="toggleLandPN('${k}')" class="side-layer-row" style="display:flex;align-items:center;gap:12px;padding:11px 14px;background:var(--bg2);border:1px solid var(--border2);cursor:pointer">
    <div style="width:16px;height:16px;border-radius:4px;background:${K.swatch};border:1px solid rgba(255,255,255,.35);flex-shrink:0"></div>
    <div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600;color:var(--txt0)">${K.label}</div><div style="font-size:11px;color:var(--txt3);margin-top:1px">${K.note}</div></div>
    <div class="side-layer-toggle ${_landOn[k]?'on':'off'}"><div class="side-layer-knob"></div></div></div>`).join('');
}
