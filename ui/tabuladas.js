'use strict';

let campaignIndex=new Map(), campaignByHorse=new Map();
let tabQuery='', tabFilters=newContext(), tabStatus='', tabSort='latest', tabLimit=50;

function indexCampaigns(races) {
  campaignIndex=new Map();
  campaignByHorse=new Map();
  const ids=new Map();
  for(const r of races) for(const h of entriesFor(r)) {
    if (!h.HorseID || !h.RegistryID) continue;
    if(!ids.has(h.HorseID)) ids.set(h.HorseID,new Set());
    ids.get(h.HorseID).add(h.RegistryID);
  }
  for(const r of races) for(const h of entriesFor(r)) {
    if(!h.HorseID || !h.Horse) continue;
    const candidates=ids.get(h.HorseID);
    const registry=h.RegistryID || (candidates?.size===1 ? [...candidates][0] : '');
    const key=registry ? 'registro|'+registry : 'ficha|'+h.HorseID;
    if(!campaignIndex.has(key)) campaignIndex.set(key,{key,name:h.Horse,origin:r.Track,events:[],officialUrl:''});
    const group=campaignIndex.get(key);
    group.events.push({r,h});
    if(h.CampaignURL) group.officialUrl=h.CampaignURL;
    if(!candidates || candidates.size<=1) campaignByHorse.set(h.HorseID,key);
  }
  for(const group of campaignIndex.values()) group.events.sort(latestFirst);
}
function resolveCampaign(h) {
  return campaignIndex.get(h.RegistryID?'registro|'+h.RegistryID:campaignByHorse.get(h.HorseID));
}
function tabLink(h,label='Ver tabuladas') {
  const campaign=resolveCampaign(h);
  return campaign?link('tabuladas',campaign.key,label):'';
}
function tabulatedForm(r,h) {
  const group=resolveCampaign(h);
  const prior=(group?.events||[]).filter(e=>isClassified(e) && (e.r.Date<r.Date ||
    (e.r.Date===r.Date && e.r.Track===r.Track && e.r.Number<r.Number)));
  const recent=prior.slice(0,5).map(e=>link('carrera',e.r.ID,e.h.Position+'º')).join(' · ');
  return (recent?'<span class="form-line">'+recent+'</span> ':h.Form?'<span class="form-line">'+esc(h.Form)+'</span> ':'')+
    tabLink(h,'Tabuladas');
}
function tabuladas(id) {
  if (id) return campaignPage(id);
  return '<h1>Tabuladas</h1><p>Explorá la campaña de cada caballo, compará sus actuaciones y abrí las fichas de origen.</p>'+
    '<div class="toolbar">'+input('tab-query','Buscar caballo',tabQuery)+'</div><div id="tab-list"></div>';
}
function fillCampaignList() {
  const q=fold(tabQuery);
  const groups=[...campaignIndex.values()].filter(g=>!q||fold(g.name).includes(q)).sort((a,b)=>a.name.localeCompare(b.name,'es')||a.origin.localeCompare(b.origin,'es'));
  const rows=groups.slice(0,100).map(g=>{
    const s=summary(g.events);
    const origins=[...new Set(g.events.map(e=>e.r.Track))].sort().join(', ');
    return [link('tabuladas',g.key,g.name),esc(origins),s.n,s.wins,s.podiums,percent(s),formatDay(g.events[0].r.Date)];
  });
  document.querySelector('#tab-list').innerHTML='<p>'+groups.length+' campañas'+(groups.length>100?' · afiná la búsqueda para ver más':'')+'</p>'+
    table(['Caballo','Hipódromos','Clasificadas','Victorias','Podios','Efectividad','Último registro'],rows,'Sin campañas para esta búsqueda.');
}
function campaignPage(id) {
  const g=campaignIndex.get(id);
  if (!g) return '<p>'+link('tabuladas','','← Tabuladas')+'</p>'+empty('Campaña no disponible en la base local.');
  const sourceLink=g.officialUrl?'<p>'+external(g.officialUrl,'Abrir performance detallada en el Stud Book')+'</p>':'';
  const histories=new Map();
  for (const e of g.events) for (const f of (e.h.Recent||[])) histories.set(f.URL,f);
  const form=histories.size?'<h2>Antecedentes enlazados por el Stud Book</h2><p class="form-line">'+
    [...histories.values()].slice(0,12).map(f=>external(f.URL,f.Label)).join(' · ')+'</p>':'';
  return '<p>'+link('tabuladas','','← Tabuladas')+'</p><h1>'+esc(g.name)+'</h1>'+
    '<p>Actuaciones, resultados publicados y programas registrados en Turf Piepoli.</p>'+sourceLink+
    '<div class="toolbar">'+contextControls('tab',tabFilters,g.events.map(e=>e.r))+
    select('tab-status','Estado',[['','Todos'],['classified','Clasificaciones oficiales'],['published','Resultado provisional'],['program','Programas']],tabStatus)+
    select('tab-sort','Orden',[['latest','Recientes primero'],['oldest','Antiguas primero'],['place','Mejor puesto primero']],tabSort)+'</div>'+
    '<div id="tab-campaign"></div>'+form;
}
function campaignRows(g) {
  if(invalidDates(tabFilters)) return [];
  const rows=g.events.filter(({r,h})=>inContext(r,tabFilters)&&(!tabStatus||
    tabStatus==='classified'&&isClassified({r,h}) || tabStatus==='published'&&r.Status==='RESULTADO_PUBLICADO' ||
    tabStatus==='program'&&!isResult(r)));
  if(tabSort==='oldest') return rows.sort((a,b)=>chronological(a.r,b.r));
  if(tabSort==='place') return rows.sort((a,b)=>(a.h.Position||Infinity)-(b.h.Position||Infinity)||latestFirst(a,b));
  return rows;
}
function tabValues({r,h}) {
  return [r.Date,r.Track,r.Number,r.Name,r.Distance||'',r.Surface,r.Going,h.Bib,
    h.Position||'',h.Status,h.Jockey,h.Trainer,h.Weight,h.BodyWeight,h.Odds,h.Margin,h.TrailingMargin,r.Time,
    entriesFor(r).filter(e=>e.Position===1).map(e=>e.Horse).join(' / '),status(r),r.ResultURL||r.URL];
}
const tabHeaders=['Fecha','Hipódromo','Nº carrera','Carrera','Distancia (m)','Pista','Estado de pista','Orden','Puesto','Estado del caballo','Jockey','Entrenador','Kg asignados','Kg caballo','Dividendo','Margen','Margen acumulado','Tiempo de carrera','Ganador','Estado del registro','Fuente'];
function renderCampaign(id) {
  const g=campaignIndex.get(id);
  const out=document.querySelector('#tab-campaign');
  const rows=campaignRows(g);
  const s=summary(rows);
  const display=rows.slice(0,tabLimit).map(e=>{
    const values=tabValues(e).map(v=>v===0?'0':missing(v));
    values[0]=formatDay(e.r.Date);
    values[3]=link('carrera',e.r.ID,e.r.Name);
    values[values.length-1]=external(e.r.ResultURL||e.r.URL,'Ver fuente');
    return values;
  });
  const options=rows.length?'<div class="toolbar"><button id="tab-export" type="button">Exportar tabuladas CSV</button>'+
    (rows.length>tabLimit?'<button id="tab-more" type="button">Mostrar más actuaciones</button>':'')+'</div>':'';
  out.innerHTML=(invalidDates(tabFilters)?'<p class="notice">Revisá el orden de las fechas.</p>':'')+
    '<div class="grid">'+stat(s.n,'Clasificadas')+stat(s.wins,'Victorias')+stat(s.podiums,'Podios')+stat(percent(s),'Efectividad')+'</div>'+
    '<h2>Actuaciones</h2><p>'+display.length+' de '+rows.length+' registros. El tiempo corresponde a la carrera.</p>'+
    table(tabHeaders,display,'Sin actuaciones para estos filtros.')+options;
  const save=document.querySelector('#tab-export');
  if(save)save.onclick=()=>saveCsv('turf-tabuladas.csv',[tabHeaders,...rows.map(tabValues)]);
  const more=document.querySelector('#tab-more');
  if(more)more.onclick=()=>{tabLimit+=50;renderCampaign(id);};
}
function bindTabuladas(id) {
  if(!id) {
    document.querySelector('#tab-query').oninput=e=>{tabQuery=e.target.value;fillCampaignList();};
    fillCampaignList();
    return;
  }
  if(!campaignIndex.has(id)) return;
  const refresh=()=>{tabLimit=50;renderCampaign(id);};
  bindContext('tab',tabFilters,refresh);
  document.querySelector('#tab-status').onchange=e=>{tabStatus=e.target.value;refresh();};
  document.querySelector('#tab-sort').onchange=e=>{tabSort=e.target.value;refresh();};
  renderCampaign(id);
}

let teamFilters=newContext(), teamMin='3', teamQuery='';
function teams() {
  return toolHeading('duplas')+'<div class="toolbar">'+input('team-query','Buscar jockey o entrenador',teamQuery)+
    select('team-min','Mínimo de clasificaciones',[1,2,3,5,10,20].map(n=>[n,n]),teamMin)+contextControls('team',teamFilters)+'</div><div id="team-list"></div>';
}
function teamResults() {
  const map=new Map();
  const out=document.querySelector('#team-list');
  if(invalidDates(teamFilters)){out.innerHTML=empty('Revisá el orden de las fechas.');return;}
  for(const r of data.Races) {
    if(!inContext(r,teamFilters))continue;
    for(const h of entriesFor(r)) {
      if(!h.Jockey||!h.Trainer||!isClassified({r,h})||!fold(h.Jockey+' '+h.Trainer).includes(fold(teamQuery)))continue;
      const key=JSON.stringify([r.Track,fold(h.Jockey),fold(h.Trainer)]);
      if(!map.has(key))map.set(key,[]);
      map.get(key).push({r,h});
    }
  }
  const items=[...map.values()].map(events=>({first:events[0],stats:summary(events)})).filter(x=>x.stats.n>=Number(teamMin))
    .sort((a,b)=>b.stats.wins-a.stats.wins||b.stats.n-a.stats.n||a.first.h.Jockey.localeCompare(b.first.h.Jockey,'es'));
  out.innerHTML='<p>'+items.length+' duplas por hipódromo · ordenadas por victorias.</p>'+table(['Jockey','Entrenador','Hipódromo','Clasificadas','Victorias','Podios','Efectividad'],
    items.slice(0,100).map(({first:{r,h},stats:s})=>[link('ficha',entityKey(r,h,'Jockey'),h.Jockey),link('ficha',entityKey(r,h,'Trainer'),h.Trainer),esc(r.Track),...stats(s)]));
}
let intervalFilters=newContext();
const intervalGroups=[['0 a 14 días',14],['15 a 30 días',30],['31 a 60 días',60],['61 a 90 días',90],['Más de 90 días',Infinity]];
function runIntervals() {
  return toolHeading('intervalos')+'<p class="muted">El intervalo se mide entre clasificaciones consecutivas registradas de un mismo caballo. Puede haber actuaciones no incorporadas entre ambas.</p>'+
    '<div class="toolbar">'+contextControls('interval',intervalFilters)+'</div><div id="interval-list"></div>';
}
function intervalResults() {
  const out=document.querySelector('#interval-list');
  if(invalidDates(intervalFilters)){out.innerHTML=empty('Revisá el orden de las fechas.');return;}
  const buckets=intervalGroups.map(()=>[]);
  for(const g of campaignIndex.values()) {
    const events=g.events.filter(isClassified);
    for(let i=0;i+1<events.length;i++){
      const current=events[i], previous=events[i+1];
      if(!inContext(current.r,intervalFilters)||current.r.Date===previous.r.Date)continue;
      const days=(Date.parse(current.r.Date)-Date.parse(previous.r.Date))/86400000;
      const bucket=intervalGroups.findIndex(([,max])=>days>0&&days<=max);
      if(bucket>=0)buckets[bucket].push(current);
    }
  }
  const count=buckets.reduce((sum,rows)=>sum+rows.length,0);
  out.innerHTML='<p>'+count+' actuaciones con una clasificación previa conocida en la base local.</p>'+
    table(['Intervalo','Clasificadas','Victorias','Podios','Efectividad'],intervalGroups.map(([label],i)=>[esc(label),...stats(summary(buckets[i]))]));
}
function bindNewTools(page) {
  if(page==='duplas') {
    document.querySelector('#team-query').oninput=e=>{teamQuery=e.target.value;teamResults();};
    document.querySelector('#team-min').onchange=e=>{teamMin=e.target.value;teamResults();};
    bindContext('team',teamFilters,teamResults);
    teamResults();
  }
  if(page==='intervalos') {
    bindContext('interval',intervalFilters,intervalResults);
    intervalResults();
  }
}

function regionalDocuments(docs) {
  return table(['Hipódromo','Fecha indicada','Documento','Tipo'],docs.map(d=>
    [esc(d.Track),formatDay(d.Date),external(d.URL,d.Title),esc(d.Kind)]),'No hay documentos regionales sincronizados todavía.');
}
