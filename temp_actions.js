function showContextMenu(event, kind, id){
event.preventDefault(); event.stopPropagation(); closeContextMenu();
const isSpace = kind==='space';
const entity = isSpace ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
const lockAction = (isSpace || entity?.type==='folder') && state.auth.user.isAdmin ? `
<button onclick="toggleExclusiveAccess('${kind}','${id}')" class="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-left hover:bg-surface-3">${Icon(entity?.locked?'lock_open':'lock','text-[18px] text-text-muted')} ${entity?.locked?'Liberar acesso':'Somente ADM'}</button>` : '';
const menu = document.createElement('div');
menu.id = 'context-menu';
menu.className = 'fixed z-50 min-w-[180px] bg-surface-2 border border-border rounded-lg shadow-2xl p-1 fade-in';
menu.style.left = `${Math.min(event.clientX, window.innerWidth - 200)}px`;
menu.style.top = `${Math.min(event.clientY, window.innerHeight - 150)}px`;
const label = isSpace ? 'espaço' : 'item';
const favoriteAction = !isSpace ? `<button onclick="toggleFavorite('${id}')" class="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-left hover:bg-surface-3">${Icon(entity?.favorite?'star':'star_border',`text-[18px] ${entity?.favorite?'text-warning':'text-text-muted'}`)} ${entity?.favorite?'Remover dos favoritos':'Adicionar aos favoritos'}</button>` : '';
menu.innerHTML
<truncated 1907 bytes>
tton aria-label="Mais ações" title="Mais ações" onclick="showContextMenu(event,'${kind}','${id}')" class="p-1.5 rounded hover:bg-surface-4">${Icon('more_vert','text-[20px] text-text-muted')}</button>`; }
function renameEntity(kind,id){
const entity = kind==='space' ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
closeContextMenu(); if(!entity) return;
const name = prompt(`Novo nome ${kind==='space'?'do espaço':'do item'}:`, entity.name);
if(!name?.trim()) return;
entity.name = name.trim(); toast('Nome atualizado com sucesso','success'); render();
}
function shareEntity(kind,id){
const entity = kind==='space' ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
closeContextMenu(); if(!entity) return;
if(kind==='file') entity.sharedFlag = true;
const link = `${location.href.split('#')[0]}#/share/${state.share.token}`;
if(navigator.clipboard) navigator.clipboard.writeText(link).catch(()=>{});
toast(`Link para “${entity.name}” copiado para compartilhar`, 'success'); render();
}
function deleteEntity(kind,id){
const entity = kind==='space' ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
closeContextMenu(); if(!entity) return;
const detail = kind==='space' ? ` Isso moverá ${state.files.filter(f=>f.space===id && !f.trashed).length} item(ns) para a lixeira.` : ' O item poderá ser restaurado pela Lixeira.';
if(!confirm(`Excluir “${entity.name}”?${detail}`)) return;
if(kind==='space'){
state.files.filter(f=>f.space===id).forEach(f=>f.trashed=true);
state.spaces = state.spaces.filter(s=>s.id!==id);
navigate('/dashboard'); toast(`Espaço “${entity.name}” excluído`);
} else trashFile(id);
}

The above content does NOT show the entire file contents. If you need to view any lines of the file which were not shown to complete your task, call this tool again to view those lines.
","truncated_fields":["content"]}
{"step_index":542,"source":"MODEL","type":"PLANNER_RESPONSE","status":"DONE","created_at":"2026-08-16T03:20:47Z","tool_calls":[{"name":"view_file","args":{"AbsolutePath":""/Users/rennan/Documents/Websites_Work/chatbot-unity/public/ComboDrive/combodrive.html"","EndLine":"540","StartLine":"480","toolAction":""Viewing Preview and Download in ComboDrive/combodrive.html"","toolSummary":""View Preview in combodrive.html""}}]}
{"step_index":543,"source":"MODEL","type":"VIEW_FILE","status":"DONE","created_at":"2026-08-16T03:20:52Z","content":"Created At: 2026-08-16T00:20:52-03:00
Completed At: 2026-08-16T00:20:52-03:00
File Path: `file:///Users/rennan/Documents/Websites_Work/chatbot-unity/public/ComboDrive/combodrive.html`
Total Lines: 1043
Total Bytes: 66904
Showing lines 480 to 540
The following code has been modified to include a line number before every line, in the format: <line_number>: <original_line>. Please note that any changes targeting the original code should remove the line number, colon, and leading space.
const bulk = `<div class="flex flex-wrap items-center justify-between gap-2 mb-3 px-1"><label class="flex items-center gap-2 text-xs text-text-muted"><input type="checkbox" ${selected===list.length?'checked':''} onchange="toggleAllFiles('${list.map(f=>f.id).join(',')}',this.checked)" class="rounded border-border bg-surface text-brand focus:ring-brand"/> Selecionar todos</label>${selected?`<div class="flex items-center gap-2 text-xs"><span class="text-text-muted">${selected} selecionado(s)</span>${Button({label:'Mover para lixeira',icon:'delete',variant:'danger',extra:'px-3 py-1.5 text-xs',onclick:'trashSelectedFiles()'})}</div>`:''}</div>`;
return bulk + (state.view==="grid"
? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">${list.map(FileGridCard).join("")}</div>`
: `<div class="flex flex-col gap-1">${list.map(FileRow).join("")}</div>`);
}

/* ---------- PRÉ-VISUALIZAÇÃO / APIs ----------
O backend pode devolver `previewUrl` (URL assinada) em GET /api/files/:id/preview.
Office Online e Google Docs usam essa URL pública temporária; arquivos locais usam Blob URLs.
*/
const PREVIEW_EXTENSIONS = ['pdf','doc','docx','ppt','pptx','xls','xlsx','pages','csv','cs','json','mp3','mp4','wav','mov','fbx','obj','stl'];
function fileExtension(f){ return f.name.split('.').pop().toLowerCase(); }
function openPreview(id){
const f = state.files.find(x=>x.id===id); if(!f) return;
if(!PREVIEW_EXTENSIONS.includes(fileExtension(f))){ toa
<truncated 4368 bytes>
 import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/FBXLoader.js')
]);
const scene=new THREE.Scene(); scene.background=new THREE.Color('#131315');
const camera=new THREE.PerspectiveCamera(45,mount.clientWidth/mount.clientHeight,.1,1000); camera.position.set(3,2,4);
const renderer=new THREE.WebGLRenderer({antialias:true}); renderer.setSize(mount.clientWidth,mount.clientHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); mount.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff,0x222222,2)); const light=new THREE.DirectionalLight(0xffffff,2); light.position.set(4,5,3); scene.add(light);
const controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true;
const url=f.previewUrl||f.blobUrl, ext=fileExtension(f); const loader=ext==='stl'?new STLLoader():ext==='obj'?new OBJLoader():new FBXLoader();
loader.load(url, loaded=>{ const object=ext==='stl'?new THREE.Mesh(loaded,new THREE.MeshStandardMaterial({color:0xff7a00,roughness:.55})):loaded; const box=new THREE.Box3().setFromObject(object); const center=box.getCenter(new THREE.Vector3()); object.position.sub(center); const size=box.getSize(new THREE.Vector3()).length()||1; camera.position.set(size*1.3,size*.8,size*1.3); controls.update(); scene.add(object); },undefined,()=>{ mount.innerHTML='<p class="p-6 text-sm text-text-muted">Não foi possível carregar este modelo 3D.</p>'; });
(function animate(){ if(!document.body.contains(mount)) return; requestAnimationFrame(animate); controls.update(); renderer.render(scene,camera); })();
}catch(e){ mount.innerHTML='<p class="p-6 text