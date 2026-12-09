'use strict';

const palettes = [
  {id:'pista', name:'Pista clásica', mode:'light', bg:'#f6f5ef', panel:'#fffefa', accent:'#17674f', side:'#13362f'},
  {id:'nocturna', name:'Reunión nocturna', mode:'dark', bg:'#16201d', panel:'#202c28', accent:'#88d6b2', side:'#0e2620'},
  {id:'arena', name:'Arena', mode:'light', bg:'#f5eee0', panel:'#fff9ee', accent:'#975027', side:'#563520'},
  {id:'celeste', name:'Celeste', mode:'light', bg:'#e9f2f8', panel:'#f8fcff', accent:'#195b87', side:'#153e61'},
  {id:'malbec', name:'Malbec', mode:'dark', bg:'#241920', panel:'#342631', accent:'#f4a8bd', side:'#41182c'},
  {id:'oliva', name:'Oliva', mode:'light', bg:'#edf0e5', panel:'#fafbf0', accent:'#4c6427', side:'#2d3e24'},
  {id:'pizarra', name:'Pizarra', mode:'dark', bg:'#171d26', panel:'#232d3a', accent:'#92bdff', side:'#101e33'},
  {id:'lila', name:'Lila', mode:'light', bg:'#f1eef8', panel:'#fcfaff', accent:'#694ca1', side:'#393053'},
  {id:'cobre', name:'Cobre', mode:'dark', bg:'#261d17', panel:'#352923', accent:'#ffb987', side:'#37251a'},
  {id:'menta', name:'Menta', mode:'light', bg:'#e7f4f0', panel:'#f7fffc', accent:'#206956', side:'#164d42'}
];
const colorFields = {accent:'Color principal', side:'Navegación', bg:'Fondo', panel:'Tarjetas y tablas'};
const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
let customThemes, themeID, editingTheme = null, themeFeedback = '';

function luminance(color) {
  const channels = [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
  return channels.map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4)
    .reduce((total,c,i)=>total+c*[0.2126,0.7152,0.0722][i],0);
}
function legibleInk(background) {
  return luminance(background)>0.179 ? '#000000' : '#ffffff';
}
function legibleAccent(accent, surface) {
  const base = luminance(surface);
  const light = luminance(accent);
  if ((Math.max(light,base)+0.05)/(Math.min(light,base)+0.05)>=4.5) return accent;
  return legibleInk(surface);
}
function allThemes() { return [...palettes,...customThemes]; }
function currentTheme() { return allThemes().find(t=>t.id===themeID) || palettes[0]; }
function initThemes() {
  customThemes = storedList('tp-custom-themes').filter(t=>t && typeof t.id==='string' && typeof t.name==='string' &&
    t.id.startsWith('propio-') && ['light','dark'].includes(t.mode) && Object.keys(colorFields).every(k=>isHex(t[k])));
  themeID = store.get('tp-active-theme',store.get('tp-theme','light')==='dark'?'nocturna':'pista');
  applyTheme();
  applyDensity();
}
function applyDensity() {
  document.documentElement.classList.toggle('compact',store.get('tp-density','normal')==='compact');
}
function applyTheme() {
  const t = currentTheme();
  const root = document.documentElement;
  root.style.colorScheme = t.mode;
  for (const key of Object.keys(colorFields)) root.style.setProperty('--'+key,t[key]);
  const ink = legibleInk(t.bg);
  const panelInk = legibleInk(t.panel);
  const sideInk = legibleInk(t.side);
  const tint = ink==='#ffffff'?'255,255,255':'0,0,0';
  root.style.setProperty('--ink',ink);
  root.style.setProperty('--panel-ink',panelInk);
  root.style.setProperty('--side-ink',sideInk);
  root.style.setProperty('--side-hover',sideInk==='#ffffff'?'#ffffff26':'#0000001c');
  root.style.setProperty('--muted',ink);
  root.style.setProperty('--line','rgba('+tint+',.21)');
  root.style.setProperty('--accent-text',legibleAccent(t.accent,t.bg));
  root.style.setProperty('--accent-panel',legibleAccent(t.accent,t.panel));
  root.style.setProperty('--accent-ink',legibleInk(t.accent));
  document.querySelector('meta[name="theme-color"]').content=t.side;
}
function swatches(palette) {
  return '<span class="swatches" aria-hidden="true">'+Object.keys(colorFields)
    .map(key=>'<i style="background:'+palette[key]+'"></i>').join('')+'</span>';
}
function themeTile(t) {
  const active = currentTheme().id===t.id;
  return '<button type="button" class="theme-tile" data-theme="'+esc(t.id)+'" aria-pressed="'+active+'">'+
    swatches(t)+'<strong>'+esc(t.name)+'</strong><span>'+(active?'En uso':t.mode==='dark'?'Oscuro':'Claro')+'</span></button>';
}
function customization() {
  const selected = currentTheme();
  const draft = allThemes().find(t=>t.id===editingTheme) || {...selected,name:''};
  return '<h1>Personalización</h1><p>Elegí un tema o guardá una combinación de colores para usarla de nuevo.</p>'+
    (themeFeedback?'<p role="status" class="notice">'+esc(themeFeedback)+'</p>':'')+
    '<h2>Temas incluidos</h2><div class="theme-grid">'+palettes.map(themeTile).join('')+'</div>'+
    '<h2>Mis temas</h2>'+(customThemes.length?'<div class="theme-grid">'+customThemes.map(themeTile).join('')+'</div>':empty('Todavía no guardaste temas propios.'))+
    '<form id="theme-form" class="card editor"><h3>'+(editingTheme?'Editar tema':'Crear un tema')+'</h3>'+
    '<div class="toolbar"><label>Nombre<input name="nombre" required maxlength="40" value="'+esc(draft.name)+'" placeholder="Mi tema"></label>'+
    '<label>Apariencia<select name="modo">'+opts([['light','Clara'],['dark','Oscura']],draft.mode)+'</select></label></div>'+
    '<div class="theme-colors">'+Object.entries(colorFields).map(([key,label])=>'<label>'+label+'<input type="color" name="'+key+'" value="'+draft[key]+'"></label>').join('')+'</div>'+
    '<div id="theme-preview" class="theme-preview" aria-label="Vista previa de los colores">'+swatches(draft)+'</div>'+
    '<div class="toolbar"><button class="primary" type="submit">Guardar y aplicar</button>'+
    (editingTheme?'<button id="theme-cancel" type="button">Cancelar edición</button>':'')+
    '</div></form>'+
    (selected.id.startsWith('propio-')?'<div class="toolbar"><button id="theme-edit" type="button">Editar «'+esc(selected.name)+'»</button><button id="theme-delete" type="button">Eliminar «'+esc(selected.name)+'»</button></div>':'')+
    '<h2>Lectura</h2><div class="toolbar">'+select('density','Densidad de tablas',[['normal','Normal'],['compact','Compacta']],store.get('tp-density','normal'))+'</div>';
}
function bindCustomization() {
  const form = document.querySelector('#theme-form');
  view.querySelectorAll('[data-theme]').forEach(button=>{
    button.onclick=()=>{
      themeID=button.dataset.theme;
      editingTheme=null;
      themeFeedback='';
      store.set('tp-active-theme',themeID);
      applyTheme();
      render();
      view.querySelector('[aria-pressed="true"]').focus();
    };
  });
  form.onsubmit=e=>{
    e.preventDefault();
    const values = new FormData(form);
    const name = String(values.get('nombre')).trim();
    if (!name) {
      form.elements.nombre.setCustomValidity('Ingresá un nombre.');
      form.elements.nombre.reportValidity();
      return;
    }
    const id = editingTheme || 'propio-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    const theme = {id,name,mode:values.get('modo')};
    for(const key of Object.keys(colorFields)) theme[key]=values.get(key);
    customThemes = [...customThemes.filter(t=>t.id!==id),theme];
    store.set('tp-custom-themes',customThemes);
    store.set('tp-active-theme',id);
    themeID=id;
    editingTheme=null;
    themeFeedback='Tema guardado y aplicado.';
    applyTheme();
    render();
  };
  form.elements.nombre.oninput=()=>form.elements.nombre.setCustomValidity('');
  for (const [index,key] of Object.keys(colorFields).entries()) {
    form.elements[key].oninput=e=>{
      document.querySelectorAll('#theme-preview .swatches i')[index].style.background=e.target.value;
    };
  }
  const edit = document.querySelector('#theme-edit');
  if (edit) edit.onclick=()=>{editingTheme=themeID;themeFeedback='';render();document.querySelector('#theme-form [name="nombre"]').focus();};
  const cancel = document.querySelector('#theme-cancel');
  if (cancel) cancel.onclick=()=>{editingTheme=null;render();};
  const remove = document.querySelector('#theme-delete');
  if (remove) remove.onclick=()=>{
    if (!window.confirm('¿Eliminar el tema «'+currentTheme().name+'»?')) return;
    customThemes=customThemes.filter(t=>t.id!==themeID);
    themeID=palettes[0].id;
    editingTheme=null;
    themeFeedback='Tema eliminado.';
    store.set('tp-custom-themes',customThemes);
    store.set('tp-active-theme',themeID);
    applyTheme();
    render();
  };
  document.querySelector('#density').onchange=e=>{store.set('tp-density',e.target.value);applyDensity();};
}
