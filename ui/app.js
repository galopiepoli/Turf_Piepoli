'use strict';

const view = document.querySelector('#view');
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
};
let data = {Today:'', Races:[], Sources:[], Documents:[]};
let loaded = false, offline = false;
let index = new Map();
let filters = {track:'', surface:'', distance:'', date:'', state:'', q:''};
function storedList(key) {
  const value=store.get(key,[]);
  return Array.isArray(value)?value:[];
}
let favorite = new Set(storedList('tp-favorite').filter(id=>typeof id==='string'));
let kind = 'Horse', search = '';
const roles = {Horse:'Caballos', Jockey:'Jockeys', Trainer:'Entrenadores'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const missing = value => value && value !== '0' ? esc(value) : '—';
const route = (page,id) => '#' + page + (id ? '/' + encodeURIComponent(id) : '');
const link = (page,id,label) => '<a href="' + esc(route(page,id)) + '">' + esc(label) + '</a>';
const external = (url,label,className='') => url && /^https:\/\//.test(url) ?
  '<a class="'+esc(className)+'" href="'+esc(url)+'"'+(window.TurfAndroid?'':' target="_blank"')+' rel="noopener noreferrer">'+esc(label)+'</a>' : '';
const formatDay = d => d ? String(d).split('-').reverse().join('/') : '—';
const formatStamp = s => s ? new Date(s).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'}) : '—';
const fold = s => String(s ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const isResult = r => ['RESULTADO_OFICIAL','RESULTADO_PUBLICADO'].includes(r.Status);
const status = r => r.Status === 'RESULTADO_PUBLICADO' ? 'Resultado publicado · pendiente de actualización' : r.Status === 'RESULTADO_OFICIAL' ? 'Resultado' : r.Status === 'CALENDARIO' ? 'Calendario' : (r.Status || 'Programa').replaceAll('_',' ').toLowerCase();
const entriesFor = r => r.Entries || [];
const isClassified = x => x.r.Status === 'RESULTADO_OFICIAL' && x.h.Position > 0;
const metric = n => Number(n).toLocaleString('es-AR');
const opts = (items,value) => items.map(([id,name]) => '<option value="' + esc(id) + '"' + (String(id)===String(value)?' selected':'') + '>' + esc(name) + '</option>').join('');
const select = (id,label,items,value) => '<label>' + esc(label) + '<select id="' + id + '">' + opts(items,value) + '</select></label>';
const input = (id,label,value,type='search') => '<label>' + esc(label) + '<input type="' + type + '" id="' + id + '" value="' + esc(value) + '"></label>';
const empty = message => '<p class="empty">' + esc(message) + '</p>';
const stat = (num,label) => '<div class="card"><div class="stat">' + esc(num) + '</div>' + esc(label) + '</div>';
const table = (head, rows, message='Sin datos disponibles.') => rows.length
  ? '<div class="scroll"><table><thead><tr>' + head.map(x=>'<th scope="col">'+esc(x)+'</th>').join('') + '</tr></thead><tbody>' + rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('') + '</tbody></table></div>'
  : empty(message);

function entityKey(r,h,role) {
  return role === 'Horse' ? (h.HorseID?'Horse|' + h.HorseID:'') : h[role] ? [role,r.Track,h[role].toUpperCase()].join('|') : '';
}
function hydrate(value) {
  data = value;
  indexCampaigns(data.Races);
  index = new Map();
  for (const r of data.Races) for (const h of entriesFor(r)) {
    const e = {r,h};
    for (const role of Object.keys(roles)) {
      const id = entityKey(r,h,role);
      if (!id) continue;
      if (!index.has(id)) index.set(id,{id,role,name:h[role],track:r.Track,entries:[]});
      index.get(id).entries.push(e);
    }
  }
}
function summary(records) {
  const valid = records.filter(isClassified);
  const wins = valid.filter(x=>x.h.Position===1).length;
  const podiums = valid.filter(x=>x.h.Position<=3).length;
  return {n:valid.length,wins,podiums,pct:valid.length ? 100*wins/valid.length : null};
}
const percent = s => s.pct===null ? '—' : s.pct.toLocaleString('es-AR',{maximumFractionDigits:1}) + ' %';
const stats = s => [s.n,s.wins,s.podiums,percent(s)].map(esc);
function raceTitle(r) { return r.Number ? r.Number + 'ª · ' + r.Name : r.Name; }
function raceTable(races) {
  return table(['Fecha','Hipódromo','Carrera','Hora','Distancia','Pista','Estado'],races.map(r=>[
    formatDay(r.Date),esc(r.Track),link('carrera',r.ID,raceTitle(r)),missing(r.Hour),
    r.Distance ? r.Distance + ' m' : '—',missing(r.Surface),'<span class="pill">'+esc(status(r))+'</span>'
  ]),'Todavía no hay carreras para esta consulta.');
}
function home() {
  const recent = data.Races.filter(isResult);
  const next = data.Races.filter(r=>r.Date>=data.Today && !isResult(r)).sort((a,b)=>a.Date.localeCompare(b.Date)||a.Track.localeCompare(b.Track)||a.Number-b.Number);
  const rank = entities('Jockey','').map(x=>({x,s:summary(x.entries)})).filter(x=>x.s.wins).sort((a,b)=>b.s.wins-a.s.wins).slice(0,6);
  return '<div class="hero"><h1>Turf Piepoli</h1><p>Programas, resultados e historial del turf argentino.</p></div><div class="grid">' +
    stat(metric(recent.length),'Carreras con resultados') + stat(metric([...index.values()].filter(x=>x.role==='Horse').length),'Fichas de caballos por fuente') +
    stat(metric(data.Sources.filter(x=>x.Success).length),'Fuentes sincronizadas') + '</div><h2>Próximas carreras</h2>' + raceTable(next.slice(0,12)) +
    '<h2>Últimos resultados</h2>' + raceTable(recent.slice(0,12)) + '<h2>Jockeys con más victorias registradas</h2>' +
    table(['Jockey','Hipódromo','Clasificadas','Victorias','Podios','Efectividad'],rank.map(({x,s})=>[link('ficha',x.id,x.name),esc(x.track),...stats(s)]));
}
function races() {
  const tracks = [...new Set(data.Races.map(r=>r.Track))].sort();
  const surfaces = [...new Set(data.Races.map(r=>r.Surface).filter(Boolean))].sort();
  const distances = [...new Set(data.Races.map(r=>r.Distance).filter(Boolean))].sort((a,b)=>a-b);
  return '<h1>Carreras</h1><div class="toolbar">' +
    select('track','Hipódromo',[['','Todos'],...tracks.map(t=>[t,t])],filters.track) +
    select('surface','Pista',[['','Todas'],...surfaces.map(t=>[t,t])],filters.surface) +
    select('distance','Distancia',[['','Todas'],...distances.map(t=>[t,t+' m'])],filters.distance) +
    select('state','Estado',[['','Todos'],['resultado','Resultados'],['programa','Programas y calendario']],filters.state) +
    input('date','Fecha',filters.date,'date') + input('q','Buscar carrera o caballo',filters.q) +
    '</div><div id="race-list"></div>';
}
function filterRaces() {
  const found = data.Races.filter(r=>
    (!filters.track||r.Track===filters.track) && (!filters.surface||r.Surface===filters.surface) &&
    (!filters.distance||String(r.Distance)===filters.distance) && (!filters.date||r.Date===filters.date) &&
    (!filters.state||isResult(r)===(filters.state==='resultado')) &&
    (!filters.q||fold(r.Name).includes(fold(filters.q))||entriesFor(r).some(h=>fold(h.Horse).includes(fold(filters.q)))));
  document.querySelector('#race-list').innerHTML='<p class="muted">'+metric(found.length)+' registros'+(found.length>250?' · se muestran los primeros 250':'')+'</p>'+raceTable(found.slice(0,250));
}
function racePage(id) {
  const r = data.Races.find(i=>i.ID===id);
  if (!r) return empty('Carrera no disponible en la base local.');
  const rows = entriesFor(r).map(h=>[
    missing(h.Bib),link('ficha',entityKey(r,h,'Horse'),h.Horse),h.Position||missing(h.Status),
    h.Jockey?link('ficha',entityKey(r,h,'Jockey'),h.Jockey):'—',h.Trainer?link('ficha',entityKey(r,h,'Trainer'),h.Trainer):'—',
    missing(h.Weight),missing(h.BodyWeight),missing(h.Odds),missing(h.Margin),tabulatedForm(r,h)
  ]);
  const analysis = entriesFor(r).filter(isRunner).map(h=>{
    const records = (index.get(entityKey(r,h,'Horse'))?.entries||[]).filter(x=>(x.r.Date<r.Date || (x.r.Date===r.Date && x.r.Track===r.Track && x.r.Number<r.Number)) && isClassified(x)).sort(latestFirst);
    const comparable = records.filter(x=>r.Distance && x.r.Distance===r.Distance && (!r.Surface||r.Surface===x.r.Surface));
    return [link('ficha',entityKey(r,h,'Horse'),h.Horse),...stats(summary(records)),comparable.length,records.slice(0,5).map(x=>x.h.Position+'º').join(' · ')||'—',missing(h.Weight)];
  });
  return '<p>'+link('carreras','','← Carreras')+'</p><h1>'+esc(raceTitle(r))+'</h1><p>'+esc(r.Track)+' · '+formatDay(r.Date)+' · '+esc(status(r))+'</p>' +
    '<div class="grid">'+stat(r.Distance?r.Distance+' m':'—','Distancia')+stat(r.Surface||'—','Superficie')+stat(r.Time||'—','Tiempo oficial')+'</div>'+
    '<p>'+missing(r.Condition)+'</p>'+(r.Prize?'<p><strong>Premios</strong> '+esc(r.Prize)+'</p>':'')+(r.Record?'<p><strong>Récord informado</strong> '+esc(r.Record)+'</p>':'')+
    '<p>'+external(r.URL,r.Publisher||'Fuente oficial')+(r.SupplementURL?' · '+external(r.SupplementURL,'Stud Book Argentino'):'')+
    (r.ResultURL?' · '+external(r.ResultURL,'Resultados del Stud Book'):'')+
    (r.Document?' · '+external(r.Document,'Resultados oficiales en PDF'):'')+'</p>'+raceReplay(r)+
    ((data.Documents||[]).some(d=>d.Track===r.Track&&d.Date===r.Date)?'<h2>Documentos de la reunión</h2>'+
      regionalDocuments(data.Documents.filter(d=>d.Track===r.Track&&d.Date===r.Date)):'')+
    '<h2>Participantes</h2>'+table(['Nº','Caballo','Puesto o estado','Jockey','Entrenador','Kg asignados','Kg caballo','Pagaba','Margen','Forma y tabuladas'],rows)+
    '<div class="toolbar"><button id="print">Imprimir o guardar como PDF</button></div><h2>Analizador</h2><p class="muted">Usa clasificaciones registradas antes de esta carrera. Coincidencias por distancia y, cuando se informa, por superficie. La muestra depende de la cobertura de cada fuente.</p>'+
    table(['Caballo','Clasificadas','Victorias','Podios','Efectividad','Coincidencias','Últimas 5','Kg asignados'],analysis)+raceNote(r);
}
function entities(role,q) {
  return [...index.values()].filter(x=>x.role===role&&fold(x.name).includes(fold(q))).sort((a,b)=>a.name.localeCompare(b.name,'es'));
}
function fichas() {
  return '<h1>Fichas</h1><div class="toolbar">'+select('kind','Tipo',Object.entries(roles),kind)+input('search','Buscar por nombre',search)+
    '<button id="favorites" type="button" aria-pressed="'+onlyFavorites+'">Favoritos</button></div><div id="entities"></div>';
}
let onlyFavorites=false;
function showEntities() {
  const list=entities(kind,search).filter(x=>!onlyFavorites||favorite.has(x.id));
  document.querySelector('#entities').innerHTML='<p class="muted">'+metric(list.length)+' fichas'+(list.length>100?' · se muestran las primeras 100':'')+'</p>'+
    table(['Nombre','Fuente','Clasificadas','Victorias','Podios','Efectividad'],list.slice(0,100).map(x=>[link('ficha',x.id,x.name),esc(x.track),...stats(summary(x.entries))]));
}
function profile(id) {
  const x=index.get(id);
  if (!x) return empty('Ficha no disponible.');
  const s=summary(x.entries);
  const h=x.entries.map(e=>e.h).find(h=>h.Sire||h.Dam) || x.entries[0].h;
  const bySurface=new Map();
  for (const e of x.entries.filter(isClassified)) {
    const key=[e.r.Surface||'Sin informar',e.r.Distance ? e.r.Distance+' m':'—'].join(' · ');
    if (!bySurface.has(key)) bySurface.set(key,[]);
    bySurface.get(key).push(e);
  }
  return '<p>'+link('fichas','','← Fichas')+'</p><h1>'+esc(x.name)+'</h1><p>'+esc(roles[x.role])+' · '+esc(x.track)+'</p>'+
    '<div class="toolbar"><button id="favorite">'+(favorite.has(id)?'Quitar de favoritos':'Agregar a favoritos')+'</button>' +
    '<button id="compare-toggle">'+compareLabel(id)+'</button>'+link('comparar','','Abrir comparador')+
    (x.role==='Horse'?tabLink(h):'')+'</div>'+
    (compareNotice?'<p class="notice" role="status">'+esc(compareNotice)+'</p>':'')+
    '<div class="grid">'+stat(s.n,'Clasificadas')+stat(s.wins,'Victorias')+stat(s.podiums,'Podios')+stat(percent(s),'Efectividad')+'</div>'+
    (x.role==='Horse'?'<h2>Pedigree</h2><div class="grid">'+stat(h.Sire||'—','Padre')+stat(h.Dam||'—','Madre')+'</div>':'')+
    '<h2>Rendimiento por superficie y distancia</h2>'+table(['Pista y distancia','Clasificadas','Victorias','Podios','Efectividad'],[...bySurface].map(([k,v])=>[esc(k),...stats(summary(v))]))+
    '<h2>Historial disponible</h2>'+table(['Fecha','Carrera','Caballo','Puesto','Distancia','Pista','Tiempo oficial'],x.entries.map(({r,h})=>[
      formatDay(r.Date),link('carrera',r.ID,raceTitle(r)),esc(h.Horse),h.Position||missing(h.Status),r.Distance||'—',missing(r.Surface),missing(r.Time)
    ]));
}
function sources() {
  return '<h1>Fuentes</h1><p>Sincronización al abrir Turf Piepoli y 45 minutos después de cada ciclo. Fecha y hora de Argentina.</p>'+
    table(['Hipódromo','Último intento','Último ciclo completo','Estado'],data.Sources.map(s=>[esc(s.Track),formatStamp(s.Checked),formatStamp(s.Success),esc(s.Message)]))+
    '<h2>Cobertura</h2><div class="grid"><div class="card"><h3>San Isidro</h3><p>Programas, resultados y ascendencia inmediata cuando se publica.</p></div><div class="card"><h3>Palermo</h3><p>Calendario y detalle de las cuatro reuniones recientes con enlace.</p></div><div class="card"><h3>La Plata</h3><p>Programas y clasificaciones contrastadas con el PDF. Si el documento indica «Sin Actualizar», se muestran como pendientes y quedan fuera de la efectividad.</p></div></div>'+
    '<p class="muted">La efectividad usa únicamente posiciones numéricas de resultados oficiales. Las identidades se mantienen por fuente. Los nombres abreviados y completos pueden aparecer en fichas distintas.</p>'+
    '<h2>Cobertura regional y respaldo de La Plata</h2><p>El Stud Book Argentino aporta programas y clasificaciones regionales y complementa los datos de La Plata cuando coincide la carrera.</p>'+
    '<h2>Documentos de hipódromos regionales</h2>'+regionalDocuments(data.Documents||[])+
    '<h2>Exportación</h2><div class="toolbar">'+
    '<button id="export">Exportar JSON</button><button id="export-csv">Exportar CSV</button><button id="print">Imprimir o guardar como PDF</button></div>';
}
function toggle(set,key,storageKey) {
  if(set.has(key)) set.delete(key); else set.add(key);
  store.set(storageKey,[...set]); render();
}
function download(name,type,content) {
  if (window.TurfAndroid) {
    window.TurfAndroid.save(name,type,content);
    return;
  }
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function saveCsv(name,rows) {
  const csvCell=value=>{
    let text=String(value ?? '');
    if (/^\s*[=+@-]|^[\r\n\t]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  download(name,'text/csv;charset=utf-8','\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'));
}
function exportCsv() {
  const rows=[['Fecha','Hipódromo','Carrera','Distancia (m)','Superficie','Estado','Caballo','Puesto','Jockey','Entrenador','Fuente']];
  for(const r of data.Races) {
    const common=[r.Date,r.Track,r.Name,r.Distance||'',r.Surface,status(r)];
    for(const h of (entriesFor(r).length?entriesFor(r):[{}]))
      rows.push([...common,h.Horse,h.Position||'',h.Jockey,h.Trainer,r.URL]);
  }
  saveCsv('turf-piepoli.csv',rows);
}
function render() {
  const [page='',encoded='']=location.hash.slice(1).split('/');
  let id=''; try{id=decodeURIComponent(encoded)}catch{}
  for(const a of document.querySelectorAll('nav a,.settings-link')) {
    const section=page==='carrera'?'carreras':page==='ficha'?'fichas':toolList.some(t=>t[0]===page)?'herramientas':page||'inicio';
    if(a.hash==='#'+section) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  }
  const pages={carreras:races,carrera:()=>racePage(id),fichas,ficha:()=>profile(id),comparar:comparison,fuentes:sources,
    personalizacion:customization,herramientas:toolsHome,radar,tiempos:times,padres:sires,ranking,cuaderno:notebook,repeticiones:replayLibrary,tabuladas:()=>tabuladas(id),duplas:teams,intervalos:runIntervals};
  let statusText = offline ? (loaded?'No se pudo consultar la base local. Mostrando la última copia disponible.':'No se pudo consultar la base local y todavía no hay datos en caché.') :
    (data.Races.length?'':'Esperando la primera sincronización oficial…');
  view.innerHTML=(statusText?'<p class="muted" role="status">'+esc(statusText)+'</p>':'')+(pages[page]||home)();
  if(page==='carreras') {
    for(const key of Object.keys(filters)) document.getElementById(key).oninput=e=>{filters[key]=e.target.value;filterRaces();};
    filterRaces();
  }
  if(page==='fichas') {
    document.querySelector('#kind').onchange=e=>{kind=e.target.value;showEntities();};
    document.querySelector('#search').oninput=e=>{search=e.target.value;showEntities();};
    document.querySelector('#favorites').onclick=e=>{onlyFavorites=!onlyFavorites;e.target.setAttribute('aria-pressed',String(onlyFavorites));showEntities();};
    showEntities();
  }
  if(page==='comparar') bindComparison();
  if(page==='personalizacion') bindCustomization();
  if(page==='repeticiones') bindReplays();
  if(page==='carrera') bindRaceNote(id);
  bindTool(page);
  bindNewTools(page);
  if(page==='tabuladas') bindTabuladas(id);
  const fav=document.querySelector('#favorite'), cmp=document.querySelector('#compare-toggle'), exp=document.querySelector('#export');
  if(fav) fav.onclick=()=>toggle(favorite,id,'tp-favorite');
  if(cmp) cmp.onclick=()=>setComparisonFromProfile(id);
  if(exp) exp.onclick=()=>download('turf-piepoli.json','application/json',JSON.stringify(data,null,2));
  const csv=document.querySelector('#export-csv'), print=document.querySelector('#print');
  if(csv) csv.onclick=exportCsv;
  if(print) print.onclick=()=>window.TurfAndroid ? window.TurfAndroid.printPage() : window.print();
}
view.addEventListener('click',e=>{
  const cmp=e.target.closest('button[data-compare]');
  if(cmp) {
    changeComparison(cmp.dataset.compare);
    showCompareSearch();
    showCompareDetail();
    document.querySelector('#compare-search').focus({preventScroll:true});
  }
  const sire=e.target.closest('button[data-sire]');
  if(sire) {
    sireChosen=sire.dataset.sire;
    showSires();
    document.querySelector('#sire-detail').scrollIntoView({block:'nearest'});
  }
});
window.addEventListener('hashchange',()=>{
  noteFeedback='';
  compareNotice='';
  editingTheme=null;
  themeFeedback='';
  pendingRender=false;
  render();
  window.scrollTo(0,0);
});
let pendingRender=false;
let hasLoadedPage=false;
let polling=false;
function editingField() {
  const active=document.activeElement;
  return view.contains(active) && active.matches('input,textarea,select');
}
function renderWhenReady() {
  if (hasLoadedPage && editingField()) {
    pendingRender=true;
    return;
  }
  pendingRender=false;
  render();
}
view.addEventListener('focusout',()=>setTimeout(()=>{
  if(pendingRender&&!editingField()) renderWhenReady();
},0));
let snapshotText='';
function applySnapshot(value,nextText) {
  if(!Array.isArray(value.Races)||!Array.isArray(value.Sources)) throw new Error('Formato desconocido');
  const changed=nextText!==snapshotText||offline||!loaded;
  if(nextText!==snapshotText){hydrate(value);snapshotText=nextText;store.set('tp-cache',value);}
  offline=false;loaded=true;
  if(changed) renderWhenReady();
  hasLoadedPage=true;
}

function failedSnapshot() {
  if(!offline){offline=true;renderWhenReady();}
}

async function refresh() {
  if(polling) return;
  polling=true;
  try {
    const res=await fetch('api/data',{cache:'no-store'});
    if(!res.ok) throw new Error('HTTP '+res.status);
    const nextText=await res.text();
    applySnapshot(JSON.parse(nextText),nextText);
  } catch { failedSnapshot(); } finally { polling=false; }
}

function refreshFile() {
  const script=document.createElement('script');
  window.turfReadSnapshot=value=>{
    try { applySnapshot(value,JSON.stringify(value)); } catch { failedSnapshot(); }
  };
  script.src='turf-data.js?'+Date.now();
  script.onload=()=>script.remove();
  script.onerror=()=>{script.remove();failedSnapshot();};
  document.head.append(script);
}

initThemes();
initAnalysis();
const saved=store.get('tp-cache',null);
if(saved&&Array.isArray(saved.Races)&&Array.isArray(saved.Sources)){hydrate(saved);loaded=true;}
render();
const poll=location.protocol==='file:' ? refreshFile : refresh;
poll();
setInterval(poll,location.protocol==='file:' ? 8000 : 20000);
