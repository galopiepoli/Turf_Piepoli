'use strict';

const contextLabels = {track:'Hipódromo',surface:'Superficie',distance:'Distancia',from:'Desde',to:'Hasta'};
const newContext = () => ({track:'',surface:'',distance:'',from:'',to:''});
const chronological = (a,b) => a.Date.localeCompare(b.Date) || a.Number-b.Number;
const latestFirst = (a,b) => chronological(b.r,a.r);
const uniqueValues = (races,field) => [...new Set(races.map(r=>r[field]).filter(Boolean))];
function contextControls(prefix, filters, races=data.Races) {
  const selections = {
    track:uniqueValues(races,'Track').sort(),
    surface:uniqueValues(races,'Surface').sort(),
    distance:uniqueValues(races,'Distance').sort((a,b)=>a-b)
  };
  return Object.entries(selections).map(([key,values])=>{
    const all = [...new Set([...values.map(String),filters[key]])].filter(Boolean);
    return select(prefix+'-'+key,contextLabels[key],[['','Todas las opciones'],...all.map(v=>[v,key==='distance'?v+' m':v])],filters[key]);
  }).join('')+input(prefix+'-from','Desde',filters.from,'date')+input(prefix+'-to','Hasta',filters.to,'date');
}
function bindContext(prefix, filters, refresh) {
  for (const key of Object.keys(contextLabels)) {
    const field=document.getElementById(prefix+'-'+key);
    field.onchange=()=>{filters[key]=field.value;refresh();};
  }
}
const invalidDates = f => f.from && f.to && f.from>f.to;
function inContext(r,f) {
  return (!f.track||r.Track===f.track) && (!f.surface||r.Surface===f.surface) &&
    (!f.distance||String(r.Distance)===f.distance) && (!f.from||r.Date>=f.from) && (!f.to||r.Date<=f.to);
}
const isRunner = e => !/RETIR|NO CORR|FORFAIT/i.test(e.Status || '');

let compareRole='Horse', compareSearch='', compareFilters=newContext();
let comparisonSelection, compareNotice='';
function initAnalysis() {
  comparisonSelection = new Set(storedList('tp-compare').filter(id=>typeof id==='string'));
  const savedRole=store.get('tp-compare-role','Horse');
  if (Object.hasOwn(roles,savedRole)) compareRole=savedRole;
  notes = new Map(storedList('tp-race-notes').filter(pair=>Array.isArray(pair) && pair.length===2 &&
    typeof pair[0]==='string' && typeof pair[1]==='string' && pair[1]));
}
const roleOf = id => id.split('|',1)[0];
function changeComparison(id) {
  const entity=index.get(id);
  if (comparisonSelection.delete(id)) {
    compareNotice='';
  } else {
    if (!entity) return;
    if ([...comparisonSelection].filter(key=>roleOf(key)===entity.role).length>=6) {
      compareNotice='Podés agregar hasta seis fichas del mismo tipo. Quitá una para agregar otra.';
      return;
    }
    comparisonSelection.add(id);
    compareNotice='';
  }
  store.set('tp-compare',[...comparisonSelection]);
}
function setComparisonFromProfile(id) {
  const entity=index.get(id);
  if (!entity) return;
  compareRole=entity.role;
  store.set('tp-compare-role',compareRole);
  changeComparison(id);
  render();
}
function compareLabel(id) {
  return comparisonSelection.has(id)?'Quitar del comparador':'Agregar al comparador';
}
function comparison() {
  return '<h1>Comparador</h1><p>Aplicá los mismos filtros a todos los seleccionados y revisá el tamaño de cada muestra.</p>'+
    '<div class="toolbar">'+select('compare-role','Tipo de ficha',Object.entries(roles),compareRole)+
    input('compare-search','Buscar por nombre',compareSearch)+'<button id="compare-clear" type="button">Vaciar esta selección</button></div>'+
    '<div id="compare-results"></div><h2>Condiciones de comparación</h2><div class="toolbar">'+
    contextControls('cmp',compareFilters)+'</div><div id="compare-detail"></div>';
}
function showCompareSearch() {
  const term=compareSearch.trim();
  document.querySelector('#compare-results').innerHTML=term?table(['Nombre','Fuente',''],
    entities(compareRole,term).filter(x=>!comparisonSelection.has(x.id)).slice(0,12).map(x=>[
      esc(x.name),esc(x.track),'<button type="button" data-compare="'+esc(x.id)+'" aria-label="Agregar '+esc(x.name)+'">Agregar</button>'
    ]),'Sin coincidencias disponibles para agregar.'):'';
}
function getComparison() {
  return [...comparisonSelection].filter(id=>roleOf(id)===compareRole).map(id=>{
    const entity=index.get(id);
    const records=(entity?.entries||[]).filter(e=>isClassified(e)&&inContext(e.r,compareFilters)).sort(latestFirst);
    return {id,entity,records,summary:summary(records)};
  });
}
function pairsForComparison(groups) {
  const pairs=[];
  for (let i=0;i<groups.length;i++) for (let j=i+1;j<groups.length;j++) {
    const a=groups[i], b=groups[j];
    if (!a.entity || !b.entity) continue;
    const bByRace=new Map(b.records.map(x=>[x.r.ID,x.h.Position]));
    const common=[];
    let aheadA=0, aheadB=0, ties=0;
    for (const x of a.records) {
      const positionB=bByRace.get(x.r.ID);
      if (positionB===undefined) continue;
      common.push(x);
      if (x.h.Position<positionB) aheadA++;
      else if (x.h.Position>positionB) aheadB++;
      else ties++;
    }
    pairs.push([esc(a.entity.name),esc(b.entity.name),common.length,aheadA,aheadB,ties,
      common.length?link('carrera',common[0].r.ID,formatDay(common[0].r.Date)):'—']);
  }
  return pairs;
}
function averagePosition(records) {
  return records.length ? records.reduce((sum,e)=>sum+e.h.Position,0)/records.length : null;
}
function positionText(records) {
  const average=averagePosition(records);
  return average===null?'—':average.toLocaleString('es-AR',{maximumFractionDigits:1});
}
function latestPositions(records) {
  return records.slice(0,5).map(e=>link('carrera',e.r.ID,e.h.Position+'º')).join(' · ')||'—';
}
function showCompareDetail() {
  const out=document.querySelector('#compare-detail');
  const groups=getComparison();
  const message=compareNotice?'<p role="status" class="notice">'+esc(compareNotice)+'</p>':'';
  const warn=invalidDates(compareFilters)?'<p class="notice" role="status">La fecha «Desde» debe ser anterior o igual a «Hasta».</p>':'';
  out.innerHTML=message+warn+'<h2>Selección · '+groups.length+'</h2>'+
    table(['Nombre','Fuente','Clasificadas','Victorias','Podios','Efectividad','Puesto medio','Últimas 5',''],groups.map(({id,entity,records,summary:s})=>[
      entity?link('ficha',id,entity.name)+(entity.role==='Horse'?' · '+tabLink(entity.entries[0].h,'Tabuladas'):''):'Ficha pendiente en la base local',
      esc(entity?.track||'—'),...stats(s),positionText(records),latestPositions(records),
      '<button type="button" data-compare="'+esc(id)+'" aria-label="Quitar '+esc(entity?.name||id)+'">Quitar</button>'
    ]),'Buscá por nombre para agregar fichas.')+
    (groups.some(x=>x.summary.n)?'<div class="grid compare-bars">'+groups.filter(x=>x.summary.n).map(({entity,summary:s})=>
      '<div class="card"><h3>'+esc(entity.name)+'</h3><p>'+percent(s)+' de victorias · '+s.n+' clasificadas</p><div class="bar" role="meter" aria-label="Porcentaje de victorias" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(s.pct)+'"><span style="width:'+Math.round(s.pct)+'%"></span></div></div>').join('')+'</div>':'')+
    (compareRole==='Horse'&&groups.length>=2?'<h2>Cruces directos</h2><p>Cuenta las carreras en las que ambos caballos tienen puesto oficial.</p>'+
      table(['Caballo A','Caballo B','Cruces','A delante','B delante','Empates','Último cruce'],pairsForComparison(groups),'Todavía no hay dos fichas disponibles.'):'')+
    (groups.some(x=>x.entity)?'<div class="toolbar"><button id="compare-csv" type="button">Exportar comparación CSV</button></div>':'');
  const exportButton=document.querySelector('#compare-csv');
  if (exportButton) exportButton.onclick=()=>saveCsv('turf-comparacion.csv',[
    ['Nombre','Fuente','Hipódromo filtrado','Superficie filtrada','Distancia filtrada','Desde','Hasta','Clasificadas','Victorias','Podios','Efectividad (%)','Puesto medio'],
    ...groups.filter(x=>x.entity).map(({entity,records,summary:s})=>
      [entity.name,entity.track,compareFilters.track,compareFilters.surface,compareFilters.distance,compareFilters.from,compareFilters.to,s.n,s.wins,s.podiums,s.pct?.toFixed(2),averagePosition(records)?.toFixed(2)])
  ]);
}
function bindComparison() {
  document.querySelector('#compare-role').onchange=e=>{
    compareRole=e.target.value;
    store.set('tp-compare-role',compareRole);
    compareSearch='';
    compareNotice='';
    render();
    document.querySelector('#compare-search').focus();
  };
  document.querySelector('#compare-search').oninput=e=>{compareSearch=e.target.value;showCompareSearch();};
  document.querySelector('#compare-clear').onclick=()=>{
    comparisonSelection=new Set([...comparisonSelection].filter(id=>roleOf(id)!==compareRole));
    store.set('tp-compare',[...comparisonSelection]);
    compareNotice='Selección vaciada.';
    showCompareSearch();
    showCompareDetail();
  };
  bindContext('cmp',compareFilters,showCompareDetail);
  showCompareSearch();
  showCompareDetail();
}

const toolList=[
  ['radar','Radar de favoritos','Próximas participaciones y últimas actuaciones de tus fichas favoritas.'],
  ['tiempos','Tabla de tiempos','Compará marcas oficiales en el mismo hipódromo, superficie y distancia.'],
  ['padres','Estadísticas por padre','Encontrá descendientes y sus resultados en la base local.'],
  ['ranking','Clasificación por condiciones','Ordená caballos, jockeys o entrenadores según una muestra y un contexto comunes.'],
  ['cuaderno','Cuaderno de carreras','Guardá observaciones junto al programa y recuperalas por texto.'],
  ['duplas','Duplas de jockey y entrenador','Encontrá combinaciones y compará sus resultados por pista, distancia y período.'],
  ['intervalos','Rendimiento entre carreras','Consultá los resultados según los días desde la clasificación anterior registrada.']
];
function toolsHome() {
  return '<h1>Herramientas</h1><div class="feature-grid">'+toolList.map(([page,label,description])=>
    '<a class="card feature" href="'+route(page)+'"><h2>'+label+'</h2><p>'+description+'</p><span aria-hidden="true">→</span></a>').join('')+'</div>';
}
let radarMode='next', radarRole='';
function radar() {
  return toolHeading('radar')+'<div class="toolbar">'+select('radar-mode','Mostrar',[['next','Próximas participaciones'],['past','Resultados y clasificaciones']],radarMode)+
    select('radar-role','Tipo de ficha',[['','Todas'],...Object.entries(roles)],radarRole)+'</div><div id="radar-list"></div>';
}
function showRadar() {
  const rows=[];
  for (const key of favorite) {
    const item=index.get(key);
    if (!item || radarRole&&item.role!==radarRole) continue;
    for (const e of item.entries) {
      if (radarMode==='next' ? e.r.Date<data.Today || isResult(e.r) || !isRunner(e.h) : !isResult(e.r)) continue;
      rows.push({item,...e});
    }
  }
  rows.sort(radarMode==='next'?(a,b)=>chronological(a.r,b.r):latestFirst);
  document.querySelector('#radar-list').innerHTML=table(['Fecha','Favorito','Caballo','Hipódromo','Carrera','Puesto o estado'],
    rows.slice(0,150).map(({item,r,h})=>[formatDay(r.Date),link('ficha',item.id,item.name),esc(h.Horse),esc(r.Track),link('carrera',r.ID,raceTitle(r)),h.Position||esc(status(r))]),
    favorite.size?'Sin actuaciones para esta selección.':'Agregá favoritos desde cualquier ficha de caballo, jockey o entrenador.');
}
function toolHeading(name) {
  const [,title,description]=toolList.find(x=>x[0]===name);
  return '<p>'+link('herramientas','','← Herramientas')+'</p><h1>'+title+'</h1><p>'+description+'</p>';
}

let timeGroup='', timeFrom='', timeTo='';
function parseRaceTime(value) {
  const m=/^(\d{1,2}):([0-5]\d)[:.,](\d{2})$/.exec(String(value||'').trim());
  return m ? Number(m[1])*6000+Number(m[2])*100+Number(m[3]) : 0;
}
function timeRaces() {
  return data.Races.filter(r=>r.Status==='RESULTADO_OFICIAL'&&r.Distance&&r.Surface&&parseRaceTime(r.Time)>0);
}
const markKey = r => JSON.stringify([r.Track,r.Surface,r.Distance]);
function times() {
  const groups=new Map(timeRaces().map(r=>[markKey(r),r.Track+' · '+r.Surface+' · '+r.Distance+' m']));
  if (!groups.has(timeGroup)) timeGroup=[...groups.keys()][0]||'';
  return toolHeading('tiempos')+'<div class="toolbar">'+select('time-group','Grupo comparable',[...groups].sort((a,b)=>a[1].localeCompare(b[1],'es')),timeGroup)+
    input('time-from','Desde',timeFrom,'date')+input('time-to','Hasta',timeTo,'date')+'</div>'+
    '<p class="muted">Tiempo oficial de la carrera. El estado de pista y las condiciones pueden afectar la marca.</p><div id="time-list"></div>';
}
function showTimes() {
  const target=document.querySelector('#time-list');
  if (invalidDates({from:timeFrom,to:timeTo})) {target.innerHTML=empty('Revisá el orden de las fechas.');return;}
  const records=timeRaces().filter(r=>markKey(r)===timeGroup && (!timeFrom||r.Date>=timeFrom) && (!timeTo||r.Date<=timeTo));
  records.sort((a,b)=>parseRaceTime(a.Time)-parseRaceTime(b.Time)||chronological(b,a));
  target.innerHTML=table(['Tiempo','Fecha','Carrera','Ganador','Condición publicada'],records.slice(0,150).map(r=>[
    esc(r.Time),formatDay(r.Date),link('carrera',r.ID,raceTitle(r)),entriesFor(r).filter(e=>e.Position===1).map(e=>esc(e.Horse)).join(' / ')||'—',missing(r.Condition)
  ]),'Sin marcas oficiales comparables para este grupo.');
}

let sireQuery='', sireChosen='', sireTrack='';
function sireGroups() {
  const groups=new Map();
  for (const entity of index.values()) {
    if (entity.role!=='Horse'||sireTrack&&entity.track!==sireTrack) continue;
    const parent=entity.entries.find(e=>e.h.Sire?.trim())?.h.Sire.trim();
    if (!parent) continue;
    const key=fold(parent);
    if(!groups.has(key)) groups.set(key,{name:parent,horses:[]});
    groups.get(key).horses.push(entity);
  }
  return groups;
}
function sires() {
  const tracks=uniqueValues(data.Races,'Track').sort();
  return toolHeading('padres')+'<div class="toolbar">'+input('sire-query','Buscar un padre',sireQuery)+
    select('sire-track','Hipódromo',[['','Todos'],...tracks.map(t=>[t,t])],sireTrack)+'</div><div id="sire-list"></div><div id="sire-detail"></div>';
}
function showSires() {
  const groups=sireGroups();
  const found=[...groups].filter(([key])=>key.includes(fold(sireQuery))).sort((a,b)=>b[1].horses.length-a[1].horses.length||a[1].name.localeCompare(b[1].name,'es')).slice(0,30);
  document.querySelector('#sire-list').innerHTML=table(['Padre','Fichas descendientes','Clasificadas','Victorias','Podios','Efectividad'],found.map(([id,g])=>[
    '<button type="button" data-sire="'+esc(id)+'">'+esc(g.name)+'</button>',g.horses.length,...stats(summary(g.horses.flatMap(x=>x.entries)))
  ]),'Sin datos de ascendencia para esta búsqueda.');
  const detail=groups.get(sireChosen);
  document.querySelector('#sire-detail').innerHTML=detail?'<h2>Descendientes de '+esc(detail.name)+'</h2>'+
    table(['Caballo','Fuente','Clasificadas','Victorias','Podios','Efectividad'],detail.horses.map(x=>[
      link('ficha',x.id,x.name),esc(x.track),...stats(summary(x.entries))
    ])):'';
}

let rankRole='Horse', rankMetric='wins', rankMin='2', rankFilters=newContext();
function ranking() {
  return toolHeading('ranking')+'<div class="toolbar">'+select('rank-role','Tipo de ficha',Object.entries(roles),rankRole)+
    select('rank-metric','Ordenar por',[['wins','Victorias'],['pct','Efectividad'],['podiums','Podios'],['n','Clasificadas']],rankMetric)+
    select('rank-min','Mínimo de clasificaciones',[1,2,3,5,10,20].map(n=>[n,n]),rankMin)+contextControls('rank',rankFilters)+'</div><div id="rank-results"></div>';
}
function showRank() {
  const out=document.querySelector('#rank-results');
  if(invalidDates(rankFilters)){out.innerHTML=empty('Revisá el orden de las fechas.');return;}
  const rows=entities(rankRole,'').map(x=>({x,s:summary(x.entries.filter(e=>inContext(e.r,rankFilters)))}))
    .filter(x=>x.s.n>=Number(rankMin)).sort((a,b)=>b.s[rankMetric]-a.s[rankMetric]||b.s.n-a.s.n||a.x.name.localeCompare(b.x.name,'es'));
  out.innerHTML='<p>'+rows.length+' fichas cumplen la muestra mínima.</p>'+table(['Nombre','Hipódromo','Clasificadas','Victorias','Podios','Efectividad'],
    rows.slice(0,100).map(({x,s})=>[link('ficha',x.id,x.name),esc(x.track),...stats(s)]));
}

let notes, noteSearch='', noteFeedback='';
function raceNote(r) {
  return '<section><h2>Mi nota</h2><form id="race-note" class="card editor">'+
    '<label>Observaciones<textarea name="nota" rows="4" maxlength="3000" placeholder="Anotá lo que quieras recordar de esta carrera.">'+esc(notes.get(r.ID)||'')+'</textarea></label>'+
    '<div class="toolbar"><button class="primary" type="submit">Guardar nota</button>'+
    (notes.has(r.ID)?'<button id="note-delete" type="button">Eliminar nota</button>':'')+
    link('cuaderno','','Ver cuaderno')+'</div>'+(noteFeedback?'<p role="status" class="notice">'+esc(noteFeedback)+'</p>':'')+'</form></section>';
}
function bindRaceNote(id) {
  const form = document.querySelector('#race-note');
  if (!form) return;
  form.onsubmit=e=>{
    e.preventDefault();
    const note=form.elements.nota.value.trim();
    if (!note) {form.elements.nota.focus();return;}
    notes.set(id,note);
    store.set('tp-race-notes',[...notes]);
    noteFeedback='Nota guardada.';
    render();
  };
  const remove=document.querySelector('#note-delete');
  if (remove) remove.onclick=()=>{
    if (!window.confirm('¿Eliminar la nota de esta carrera?')) return;
    notes.delete(id);
    store.set('tp-race-notes',[...notes]);
    noteFeedback='Nota eliminada.';
    render();
  };
}
function notebook() {
  return toolHeading('cuaderno')+'<div class="toolbar">'+input('note-search','Buscar en mis notas',noteSearch)+'</div><div id="note-list"></div>';
}
function showNotes() {
  const raceByID=new Map(data.Races.map(r=>[r.ID,r]));
  const list=[...notes].reverse().filter(([id,note])=>{
    const r=raceByID.get(id);
    return fold([note,r?.Name,r?.Track].join(' ')).includes(fold(noteSearch));
  });
  document.querySelector('#note-list').innerHTML=list.length?'<div class="feature-grid">'+list.map(([id,note])=>{
    const r=raceByID.get(id);
    return '<article class="card"><h3>'+esc(r?raceTitle(r):'Carrera pendiente en la base local')+'</h3>'+
      (r?'<p class="muted">'+esc(r.Track)+' · '+formatDay(r.Date)+'</p>':'')+'<p class="note-text">'+esc(note)+'</p>'+
      (r?link('carrera',id,'Abrir carrera y editar nota'):'')+'</article>';
  }).join('')+'</div>':empty('Sin notas para mostrar. Podés guardarlas desde el detalle de una carrera.');
}

function bindTool(page) {
  function bind(id,change,refresh) {
    document.getElementById(id).oninput=e=>{change(e.target.value);refresh();};
  }
  switch (page) {
    case 'radar':
      bind('radar-mode',v=>radarMode=v,showRadar);
      bind('radar-role',v=>radarRole=v,showRadar);
      showRadar(); break;
    case 'tiempos':
      bind('time-group',v=>timeGroup=v,showTimes);
      bind('time-from',v=>timeFrom=v,showTimes);
      bind('time-to',v=>timeTo=v,showTimes);
      showTimes(); break;
    case 'padres':
      bind('sire-query',v=>{sireQuery=v;sireChosen='';},showSires);
      bind('sire-track',v=>{sireTrack=v;sireChosen='';},showSires);
      showSires(); break;
    case 'ranking':
      bind('rank-role',v=>rankRole=v,showRank);
      bind('rank-metric',v=>rankMetric=v,showRank);
      bind('rank-min',v=>rankMin=v,showRank);
      bindContext('rank',rankFilters,showRank);
      showRank(); break;
    case 'cuaderno':
      bind('note-search',v=>noteSearch=v,showNotes);
      showNotes(); break;
  }
}

const validReplay = id => /^[A-Za-z0-9_-]{11}$/.test(id||'');
const replayURL = id => 'https://www.youtube.com/watch?v='+id;
function replayCard(r,library=false) {
  const hasReplay=validReplay(r.ReplayID);
  const query=[r.Track,r.Date,r.Number+'ª carrera',r.Name].join(' ');
  const url=hasReplay?replayURL(r.ReplayID):'https://www.youtube.com/results?search_query='+encodeURIComponent(query);
  return '<article class="replay-card"><div class="replay-art" aria-hidden="true"><span></span></div><div class="replay-body">'+
    '<span class="pill">'+(hasReplay?'Video enlazado por el hipódromo':'Búsqueda en YouTube')+'</span>'+
    '<h3>'+esc(raceTitle(r))+'</h3><p>'+esc(r.Track)+' · '+formatDay(r.Date)+'</p>'+
    '<div class="replay-actions">'+external(url,hasReplay?'Abrir en YouTube':'Buscar en YouTube','replay-link')+
    (library?link('carrera',r.ID,'Ver carrera'):'')+'</div></div></article>';
}
function raceReplay(r) {
  return r.Number&&(isResult(r)||validReplay(r.ReplayID))?'<section><h2>Repetición</h2>'+
    (!validReplay(r.ReplayID)?'<p class="muted">La ficha oficial no incluye un enlace individual para esta carrera.</p>':'')+replayCard(r)+'</section>':'';
}
let replayTrack='', replayDate='', replayQuery='', replayLimit=30;
function replayLibrary() {
  const tracks=uniqueValues(data.Races.filter(r=>validReplay(r.ReplayID)),'Track').sort();
  return '<h1>Repeticiones</h1><p>Encontrá los videos enlazados por cada hipódromo y abrilos en YouTube.</p>'+
    '<div class="toolbar">'+select('replay-track','Hipódromo',[['','Todos'],...tracks.map(t=>[t,t])],replayTrack)+
    input('replay-date','Fecha',replayDate,'date')+input('replay-query','Buscar por carrera o caballo',replayQuery)+'</div><div id="replay-list"></div>';
}
function showReplays() {
  const records=data.Races.filter(r=>validReplay(r.ReplayID)&&(!replayTrack||r.Track===replayTrack)&&(!replayDate||r.Date===replayDate)&&
    (!replayQuery||fold(r.Name).includes(fold(replayQuery))||entriesFor(r).some(h=>fold(h.Horse).includes(fold(replayQuery)))));
  const count=Math.min(records.length,replayLimit);
  document.querySelector('#replay-list').innerHTML=records.length?'<p>'+count+' de '+records.length+' repeticiones</p><div class="replay-grid">'+
    records.slice(0,count).map(r=>replayCard(r,true)).join('')+'</div>'+
    (count<records.length?'<button id="replay-more" type="button">Mostrar más repeticiones</button>':''):empty('No hay videos enlazados para esos filtros.');
  const more = document.querySelector('#replay-more');
  if (more) more.onclick=()=>{
    replayLimit+=30;
    showReplays();
    document.querySelectorAll('#replay-list .replay-card')[count]?.querySelector('a')?.focus();
  };
}
function bindReplays() {
  const updates={'replay-track':v=>replayTrack=v,'replay-date':v=>replayDate=v,'replay-query':v=>replayQuery=v};
  for(const [id,update] of Object.entries(updates)) document.getElementById(id).oninput=e=>{update(e.target.value);replayLimit=30;showReplays();};
  showReplays();
}
