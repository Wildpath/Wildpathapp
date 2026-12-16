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
const _AGENCY_NAME={BLM:'Bureau of Land Management',USFS:'US Forest Service',ST:'State land',LG:'Local government',PVT:'Private or unknown',DOD:'Dept. of Defense',USBR:'Bureau of Reclamation',BIA:'Bureau of Indian Affairs',USAF:'US Air Force',USACE:'Army Corps of Engineers',NPS:'National Park Service',USFW:'US Fish and Wildlife',UND:'Undetermined'};
let _landOn={};try{_landOn=JSON.parse(localStorage.getItem('wp_land_on')||'{}')||{};}catch(e){}
function _landSave(){try{localStorage.setItem('wp_land_on',JSON.stringify(_landOn));}catch(e){}}
function _landBefore(){return ['mines-been','spot-clusters'].find(i=>map.getLayer(i));}
function _landAdd(k){
  if(!map||!_landOn[k])return;
  const id='landr-'+k,K=LAND_KINDS[k];
  if(!map.getSource(id)){
    map.addSource(id,{type:'raster',tiles:[_SMA+'/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:'+K.layers+'&f=image'],tileSize:256,bounds:LAND_BOUNDS,minzoom:6,maxzoom:17});
  }
  if(!map.getLayer(id))map.addLayer({id,type:'raster',source:id,paint:{'raster-opacity':K.opacity,'raster-fade-duration':150}},_landBefore());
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
  Object.keys(LAND_KINDS).forEach(_landAdd);
  _countiesAdd();
  if(!window._landClickBound){
    window._landClickBound=true;
    map.on('click',_landIdentify);
  }
}
function toggleLandPN(k){
  _landOn[k]=!_landOn[k];_landSave();
  if(k==='counties'){_landOn[k]?_countiesAdd():_countiesRemove();}
  else{_landOn[k]?_landAdd(k):_landRemove(k);}
  _renderLandPanel();
  if(_landOn[k]&&k!=='counties'&&map){
    const c=map.getCenter(),b=LAND_BOUNDS;
    if(c.lng<b[0]||c.lng>b[2]||c.lat<b[1]||c.lat>b[3])showToast('Land layers cover Placer and Nevada County only');
  }
}
// Tap the map with a land layer on: say who owns the ground there.
let _landPopup=null;
async function _landIdentify(e){
  if(!map||!Object.keys(LAND_KINDS).some(k=>_landOn[k]))return;
  const hit=map.queryRenderedFeatures(e.point,{layers:['mines-icons','spot-circles','spot-clusters'].filter(i=>map.getLayer(i))});
  if(hit.length||(e.originalEvent&&e.originalEvent._mineHit))return;
  const b=LAND_BOUNDS,{lng,lat}=e.lngLat;
  if(lng<b[0]||lng>b[2]||lat<b[1]||lat>b[3])return;
  try{
    const u=_SMA+'/1/query?where=1%3D1&geometry='+lng+','+lat+'&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=ADMIN_AGENCY_CODE,ADMIN_UNIT_NAME&returnGeometry=false&f=json';
    const j=await (await fetch(u)).json();const a=j.features&&j.features[0]&&j.features[0].attributes;
    if(!a)return;
    const who=_AGENCY_NAME[a.ADMIN_AGENCY_CODE]||a.ADMIN_AGENCY_CODE||'Unknown';
    const pvt=a.ADMIN_AGENCY_CODE==='PVT';
    if(_landPopup)_landPopup.remove();
    _landPopup=new mapboxgl.Popup({offset:8,maxWidth:'240px'}).setLngLat(e.lngLat).setHTML(`<div style="font:13px/1.4 -apple-system,system-ui,sans-serif;color:#111"><b>${sanitize(who)}</b>${a.ADMIN_UNIT_NAME&&!pvt?'<br>'+sanitize(a.ADMIN_UNIT_NAME):''}<div style="font-size:11px;color:#555;margin-top:4px">${pvt?'Private or not tracked in federal and state maps. Check county parcel records before you go.':'From the BLM national land ownership map. Boundaries can be off by a few hundred feet.'}</div></div>`).addTo(map);
  }catch(err){}
}
function _renderLandPanel(){
  const el=document.getElementById('sidePanelLandLayers');if(!el)return;
  const row=(k,label,sw,extra)=>`<div onclick="toggleLandPN('${k}')" class="side-layer-row" style="display:flex;align-items:center;gap:12px;padding:11px 14px;background:var(--bg2);border:1px solid var(--border2);cursor:pointer">
    <div style="width:16px;height:16px;border-radius:4px;background:${sw};border:1px solid rgba(255,255,255,.35);flex-shrink:0"></div>
    <span style="font-size:13px;font-weight:600;color:var(--txt0);flex:1">${label}</span>
    <div class="side-layer-toggle ${_landOn[k]?'on':'off'}"><div class="side-layer-knob"></div></div></div>`;
  el.innerHTML=Object.entries(LAND_KINDS).map(([k,K])=>row(k,K.label,K.swatch)).join('')+row('counties','County Lines','transparent');
}
