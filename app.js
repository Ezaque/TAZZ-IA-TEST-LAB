'use strict';
const $=s=>document.querySelector(s), app=$('#app'), modal=$('#modal'), key='tazz-test-lab-v1';
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const sample=[{id:'demo1',title:'Geração de interface futurista',category:'Design / UI',type:'Comparação',status:'Concluído',date:'2026-12-18',objective:'Avaliar fidelidade visual, composição e aderência ao briefing de uma interface futurista minimalista.',prompt:'Crie uma interface de dashboard com vidro fosco, fundo preto e detalhes verde neon.',demo:true,runs:[{id:'d1',tool:'ChatGPT',model:'Exemplo',label:'Prompt original',score:84,result:'Boa estrutura visual e hierarquia. Alguns detalhes do briefing foram omitidos.'},{id:'d2',tool:'ChatGPT',model:'Exemplo',label:'Prompt refinado',score:93,result:'Melhor consistência visual, contraste e organização dos elementos.'},{id:'d3',tool:'Gemini',model:'Exemplo',label:'Prompt original',score:81,result:'Composição equilibrada, porém o efeito de vidro ficou pouco evidente.'},{id:'d4',tool:'Gemini',model:'Exemplo',label:'Prompt refinado',score:88,result:'Evolução no contraste e na definição dos painéis.'}]},{id:'demo2',title:'Criação de landing page responsiva',category:'Código',type:'Individual',status:'Em andamento',date:'2026-12-17',objective:'Verificar a capacidade de gerar uma página funcional e responsiva.',prompt:'Crie uma landing page responsiva em HTML, CSS e JS.',demo:true,runs:[{id:'d5',tool:'Claude',model:'Exemplo',label:'Execução 1',score:91,result:'Código organizado, estrutura semântica e responsividade adequada.'}]},{id:'demo3',title:'Geração de imagens com referência',category:'Imagem',type:'Comparação',status:'Planejado',date:'2026-12-16',objective:'Medir fidelidade à referência e qualidade estética.',prompt:'',demo:true,runs:[]}];
sample.push(
  {id:'demo4',title:'Roteiro de vídeo para redes sociais',category:'Texto',type:'Comparação',status:'Concluído',date:'2026-12-15',demo:true,objective:'Comparar clareza e ritmo de roteiros de 30 segundos.',prompt:'Apresente uma dica de JavaScript em 30 segundos.',runs:[
    {id:'d6',tool:'Claude',label:'Versão direta',score:86,result:'Abertura curta e exemplo claro.'},
    {id:'d7',tool:'Gemini',label:'Versão narrativa',score:82,result:'Boa analogia, mas o roteiro passa do tempo.'}]},
  {id:'demo5',title:'Revisão de código JavaScript',category:'Código',type:'Individual',status:'Em andamento',date:'2026-12-14',demo:true,objective:'Verificar se a explicação ajuda um iniciante.',runs:[
    {id:'d8',tool:'Copilot',label:'Primeira revisão',score:79,result:'A correção funciona, mas faltam exemplos.'}]}
);
let tests=sample,db=null,legacy=null;
try{legacy=JSON.parse(localStorage.getItem(key));if(Array.isArray(legacy))tests=legacy}catch{}
function openDB(){return new Promise((resolve,reject)=>{if(!window.indexedDB){reject(Error('IndexedDB indisponível'));return}let req=indexedDB.open('tazz-test-lab-storage',1);req.onupgradeneeded=()=>req.result.createObjectStore('workspace');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Banco bloqueado'))})}
// Read the revision alongside the data. A stale tab must not overwrite a newer save.
let revision=0;
function dbRead(){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('workspace','readonly');
    const store=tx.objectStore('workspace');
    const data=store.get(key), rev=store.get(key+'-rev');
    tx.oncomplete=()=>{ revision=rev.result??0; resolve(data.result) };
    tx.onabort=()=>reject(tx.error);
  });
}
function dbWrite(value){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('workspace','readwrite');
    const store=tx.objectStore('workspace');
    const check=store.get(key+'-rev');
    let conflict=false;
    check.onsuccess=()=>{
      if((check.result??0)!==revision){conflict=true;tx.abort();return}
      store.put(value,key);
      store.put(revision+1,key+'-rev');
    };
    tx.oncomplete=()=>{revision++;resolve()};
    tx.onabort=()=>reject(conflict?Error('conflict'):tx.error);
  });
}
let view='dash',selected=null,query='',filter='Todos',compareId=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL=v=>{try{let u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const formatDate=s=>s?new Date(s+'T12:00:00').toLocaleDateString('pt-BR'):'—';
const getRuns=()=>tests.flatMap(t=>t.runs);
const statusClass=s=>s==='Concluído'?'done':s==='Em andamento'?'running':'';
const pill=s=>'<span class="pill '+statusClass(s)+'">'+esc(s)+'</span>';
const avg=Lab.mean;
const fileLimitLabel=Lab.fileLimitMB+' MB';
const codeExt=/\.(html?|css|js|mjs|cjs|java)$/i;
const codeLanguage=name=>{let ext=String(name).split('.').pop().toLowerCase();return ext==='html'||ext==='htm'?'HTML':ext==='css'?'CSS':ext==='java'?'Java':'JS'};
const formatSize=n=>n<1024?n+' B':n<1024*1024?(n/1024).toFixed(1)+' KB':(n/(1024*1024)).toFixed(2)+' MB';
const validCode=o=>o&&typeof o.name==='string'&&codeExt.test(o.name)&&typeof o.content==='string';
const codesOf=o=>Array.isArray(o?.codeFiles)?o.codeFiles.filter(validCode):[];

// Keep the submitted page inside an opaque-origin frame, even in a new tab.
function isHtmlFile(file){
  return !!file && /\.html?$/i.test(file.name) && typeof file.content==='string';
}
function previewButton(file,attrs){
  return isHtmlFile(file)
    ? '<button type="button" class="open-html" '+attrs+' aria-label="Abrir no navegador: '+esc(file.name)+'">Abrir no navegador <span aria-hidden="true">↗</span></button>'
    : '';
}
function previewAsset(files,ref,type){
  const path=String(ref||'').trim().replaceAll('\\','/');
  if(!path || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(path))return null;
  let name=path.split(/[?#]/)[0].split('/').pop();
  try{name=decodeURIComponent(name)}catch{return null}
  if(!(type==='css'?/\.css$/i:/\.(?:js|mjs|cjs)$/i).test(name))return null;
  return files.find(f=>f.name===name) || files.find(f=>f.name.toLowerCase()===name.toLowerCase()) || null;
}
const previewPolicy="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
function buildPagePreview(file,files){
  const meta='<meta http-equiv="Content-Security-Policy" content="'+previewPolicy+'">';
  const doc=new DOMParser().parseFromString('<!doctype html>'+meta+file.content,'text/html');
  const missing=new Set();
  for(const element of doc.querySelectorAll('base,meta[http-equiv="refresh" i]'))element.remove();
  for(const node of doc.querySelectorAll('link[rel~="stylesheet" i][href],script[src]')){
    const css=node.localName==='link';
    const attr=css?'href':'src';
    const ref=node.getAttribute(attr);
    if(/^data:/i.test(ref.trim()))continue;
    const match=previewAsset(files,ref,css?'css':'js');
    if(!match){
      missing.add(ref.slice(0,100));
      node.remove();
      continue;
    }
    const mime=css?'text/css':'text/javascript';
    node.removeAttribute('integrity');
    node.setAttribute(attr,'data:'+mime+';charset=utf-8,'+encodeURIComponent(match.content));
  }
  return {html:'<!doctype html>'+doc.documentElement.outerHTML,missing:[...missing]};
}
function openHtml(file,files){
  if(!isHtmlFile(file))return;
  let tab=null;
  try{
    tab=window.open('about:blank','_blank');
    if(tab)tab.opener=null;
  }catch{tab=null}
  try{
    const preview=buildPagePreview(file,files);
    const separate=tab&&!tab.closed;
    const doc=separate?tab.document:document;
    const host=doc.createElement(separate?'main':'dialog');
    host.style.cssText='display:flex;flex-direction:column;background:#101514;color:#eff7ef;border:1px solid #26382f;border-radius:12px;box-sizing:border-box;overflow:hidden;padding:0;width:96vw;height:92dvh;max-height:96dvh;max-width:100vw;font:14px system-ui,sans-serif';
    if(separate){
      doc.title=file.name+' · TAZZ Test Lab';
      const viewport=doc.createElement('meta');
      viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';
      doc.head.append(viewport);
      doc.body.style.margin='0';
      host.style.cssText+=';width:100%;height:100vh;height:100dvh;max-height:none;border:0;border-radius:0';
    }
    const top=doc.createElement('div');
    top.style.cssText='padding:10px 16px;display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap';
    const label=doc.createElement('strong');
    label.style.overflowWrap='anywhere';
    label.textContent='TAZZ IA  /  '+file.name;
    const close=doc.createElement('button');
    close.type='button';
    close.style.cssText='color:#adff54;background:#18261f;border:1px solid #45633d;border-radius:8px;padding:8px 13px;cursor:pointer';
    close.textContent='Fechar prévia';
    close.onclick=()=>separate?tab.close():host.close();
    top.append(label,close);
    if(preview.missing.length){
      const warning=doc.createElement('small');
      warning.style.cssText='flex-basis:100%;color:#ffda91;overflow-wrap:anywhere;max-height:60px;overflow:auto';
      warning.textContent='Recursos externos ou ausentes: '+preview.missing.join(', ');
      top.append(warning);
    }
    const frame=doc.createElement('iframe');
    frame.title='Prévia de '+file.name;
    frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy='no-referrer';
    frame.style.cssText='background:white;display:block;flex:1;width:100%;min-height:0;border:0';
    frame.srcdoc=preview.html;
    host.append(top,frame);
    doc.body.append(host);
    if(!separate){
      host.addEventListener('close',()=>host.remove(),{once:true});
      host.showModal();
    }
  }catch{
    if(tab&&!tab.closed)tab.close();
    toast('Não foi possível abrir o HTML. Verifique o arquivo e tente novamente.');
  }
}

function codeFileRow(f,actions){let lang=codeLanguage(f.name);return '<div class="code-file"><div class="code-file-icon '+lang.toLowerCase()+'">'+lang+'</div><div class="code-file-meta"><b>'+esc(f.name)+'</b><small>'+lang+' · '+formatSize(new Blob([f.content]).size)+'</small></div><div class="code-file-actions">'+actions+'</div></div>'}
function codeList(owner,t,r){let fs=codesOf(owner);return fs.length?'<div class="code-section"><h3>Arquivos de código · '+fs.length+'</h3><div class="code-list">'+fs.map((f,i)=>{let attrs=' data-id="'+esc(t.id)+'" data-run="'+esc(r?.id||'')+'" data-file="'+i+'"';return codeFileRow(f,previewButton(f,'data-act="open-html"'+attrs)+'<button class="text-btn" data-act="view-code"'+attrs+'>Ver código</button><button class="text-btn" data-act="download-code"'+attrs+'>Baixar</button>')}).join('')+'</div></div>':''}
function codeEditor(title,files){let entries=codesOf({codeFiles:files}).map(f=>({...f})),pending=false;
let container=document.createElement('section');container.className='code-editor';
container.innerHTML='<label>'+esc(title)+'</label><div class="code-drop" tabindex="0"><strong>Anexe os arquivos do projeto</strong><p class="hint">HTML, CSS, JavaScript e Java · até '+fileLimitLabel+' por arquivo</p><button type="button" class="outline choose-code">＋ Adicionar arquivos</button><input class="code-input" type="file" accept=".html,.htm,.css,.js,.mjs,.cjs,.java" multiple hidden></div><details class="code-paste"><summary>Colar código manualmente</summary><label for="pasteName">Nome do arquivo</label><input id="pasteName" class="paste-filename" placeholder="index.html, style.css, app.js..."><label for="pasteSource">Conteúdo</label><textarea id="pasteSource" class="paste-source" placeholder="Cole o código aqui..."></textarea><button class="outline add-pasted" type="button">Adicionar código</button></details><div class="code-list"></div>';
$('#fields').append(container);
let list=container.querySelector('.code-list'),drop=container.querySelector('.code-drop'),input=container.querySelector('.code-input');
function refresh(){list.innerHTML=entries.length?entries.map((f,i)=>codeFileRow(f,previewButton(f,'data-preview-index="'+i+'"')+'<button type="button" class="text-btn danger" data-remove-code="'+i+'">Remover</button>')).join(''):'<p class="hint">Nenhum arquivo de código anexado.</p>'}
function add(name,content){name=String(name).trim();if(!Lab.validFiles([{name,content:''}])){toast('Use arquivos .html, .css, .js ou .java.');return false}if(new Blob([content]).size>Lab.fileLimitBytes){toast('Cada arquivo deve ter até '+fileLimitLabel+'.');return false}entries.push({name,content});refresh();return true}
async function addFiles(fileList){if(pending)return;pending=true;try{for(let file of fileList){if(!codeExt.test(file.name)){toast('Formato inválido em '+file.name+'. Use HTML, CSS, JavaScript ou Java.');continue}if(file.size>Lab.fileLimitBytes){toast(file.name+' excede o limite de '+fileLimitLabel+' por arquivo.');continue}try{add(file.name,await file.text())}catch{toast('Não foi possível ler '+file.name)}}}finally{pending=false;input.value=''}}
container.querySelector('.choose-code').onclick=()=>input.click();input.onchange=()=>addFiles([...input.files]);drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');addFiles([...e.dataTransfer.files])};
list.onclick=e=>{
 const open=e.target.closest('[data-preview-index]');
 if(open){
   if(pending){toast('Aguarde a leitura dos arquivos.');return}
   openHtml(entries[Number(open.dataset.previewIndex)],entries);
   return;
 }
 let b=e.target.closest('[data-remove-code]');if(b){entries.splice(Number(b.dataset.removeCode),1);refresh()}};
container.querySelector('.add-pasted').onclick=()=>{let n=container.querySelector('.paste-filename'),c=container.querySelector('.paste-source');if(!c.value.trim()){toast('Cole o código antes de adicionar.');return}if(add(n.value,c.value)){n.value='';c.value='';toast('Código adicionado.')}};
refresh();return {get draft(){return !!container.querySelector('.paste-source').value.trim()},get files(){return entries},get busy(){return pending}}}
function downloadCode(f){let url=URL.createObjectURL(new Blob([f.content],{type:'text/plain;charset=utf-8'}));let a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function showCode(f){let d=document.createElement('dialog');d.className='code-viewer';d.innerHTML='<div class="section-head"><div><p class="eyebrow">'+codeLanguage(f.name)+'</p><h2>'+esc(f.name)+'</h2><span class="hint">'+formatSize(new Blob([f.content]).size)+' · '+f.content.split('\n').length+' linhas</span></div><button class="icon-btn close-code" aria-label="Fechar código">×</button></div><pre><code></code></pre><p class="hint code-truncated" hidden>Prévia limitada às primeiras 100 mil posições. Baixe para ver o arquivo completo.</p><div class="actions"><button class="outline copy-code">Copiar código</button><button class="primary download-code">Baixar arquivo</button></div>';
d.querySelector('code').textContent=f.content.slice(0,100000);if(f.content.length>100000)d.querySelector('.code-truncated').hidden=false;d.querySelector('.close-code').onclick=()=>d.close();d.querySelector('.download-code').onclick=()=>downloadCode(f);d.querySelector('.copy-code').onclick=async()=>{try{await navigator.clipboard.writeText(f.content);toast('Código copiado.')}catch{toast('Não foi possível copiar automaticamente. Selecione o texto ou baixe o arquivo.')}};document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()}
function resultCard(r,t,editing=true){return '<article class="result"><div class="result-head"><div><b>'+esc(r.label)+'</b><div class="hint">'+esc(r.tool)+(r.model?' · '+esc(r.model):'')+'</div></div><span class="score">'+(r.score!==''&&r.score!=null?esc(r.score)+'/100':'—')+'</span></div>'+(r.result?'<p>'+esc(r.result)+'</p>':'')+(r.image&&/^data:image\/(png|jpe?g|webp|gif);base64,/.test(r.image)?'<div class="evidence-image"><button class="image-button" data-act="zoom" data-id="'+t.id+'" data-run="'+r.id+'" aria-label="Ampliar evidência"><img alt="Evidência de '+esc(r.label)+'" src="'+esc(r.image)+'"></button></div><div class="evidence-caption"><span>'+esc(r.imageName||'Imagem do resultado')+'</span><button class="text-btn" data-act="zoom" data-id="'+t.id+'" data-run="'+r.id+'">Ampliar</button></div>':'')+(safeURL(r.link)?'<a href="'+esc(safeURL(r.link))+'" target="_blank" rel="noopener noreferrer">Abrir evidência ↗</a>':'')+codeList(r,t,r)+(r.runPrompt?'<details><summary class="hint">Prompt utilizado</summary><p>'+esc(r.runPrompt)+'</p></details>':'')+(editing?'<div class="actions"><button class="outline" data-act="edit-run" data-id="'+t.id+'" data-run="'+r.id+'">Editar</button><button class="text-btn danger" data-act="delete-run" data-id="'+t.id+'" data-run="'+r.id+'">Excluir</button></div>':'')+'</article>'}
function groups(t,editing=true){let m=new Map;t.runs.forEach(r=>{let k=Lab.fold(r.tool);if(!m.has(k))m.set(k,[]);m.get(k).push(r)});return m.size?[...m.values()].map(rs=>'<section class="glass panel group"><div class="section-head"><h3>'+esc(rs[0].tool)+'</h3><span class="pill">'+rs.length+' execuções · '+(avg(rs)===null?'sem nota':'média '+avg(rs)+'/100')+'</span></div><div class="preview-grid">'+rs.map(r=>resultCard(r,t,editing)).join('')+'</div></section>').join(''):'<div class="empty">Adicione a primeira execução para começar a comparar os resultados.</div>'}
function detail(t){return '<div class="detail-top"><button class="text-btn" data-view="tests">‹ Meus testes</button></div>'+title(t.title,'<button class="primary" data-act="add-run" data-id="'+t.id+'">＋ Registrar resultado</button>')+'<div class="actions" style="margin:0 0 20px">'+pill(t.status)+'<span class="hint">'+esc(t.category)+' · '+esc(t.type)+' · '+formatDate(t.date)+'</span>'+action('duplicate','Duplicar estrutura',t.id)+(t.runs.length>1?action('pair','Comparar',t.id):'')+(t.demo?'<span class="pill demo">Exemplo fictício</span>':'')+'<button class="outline" data-act="edit" data-id="'+t.id+'">Editar teste</button><button class="text-btn danger" data-act="delete" data-id="'+t.id+'">Excluir teste</button></div><div class="detail-grid"><section class="glass"><h3>Objetivo</h3><p>'+esc(t.objective)+'</p></section><section class="glass"><h3>Prompt / metodologia</h3><p>'+esc(t.prompt||'Não definido.')+'</p></section></div>'+(codesOf(t).length?'<section class="glass test-code">'+codeList(t,t)+'</section>':'')+'<div class="section-head"><h2>Resultados por ferramenta</h2><span class="pill">'+t.runs.length+' execuções</span></div>'+groups(t) +chart([t])}
function openTest(t){$('#save').disabled=false;$('#form').onpaste=null;$('#modalTitle').textContent=t?'Editar teste':'Novo teste';$('#modalEyebrow').textContent=t?.demo?'EXEMPLO FICTÍCIO':'MEUS DADOS';let opt=(xs,sel)=>xs.map(x=>'<option '+(x===sel?'selected':'')+'>'+x+'</option>').join('');$('#fields').innerHTML='<label for="title">Nome do teste</label><input id="title" name="title" required maxlength="120" placeholder="Ex.: Geração de imagem por referência" value="'+esc(t?.title)+'"><div class="field-row"><div><label for="category">Categoria</label><input id="category" name="category" required list="categories" value="'+esc(t?.category)+'" placeholder="Imagem, código, texto..."><datalist id="categories"><option>Imagem</option><option>Código</option><option>Design / UI</option><option>Texto</option><option>Vídeo</option><option>Áudio</option><option>Automação</option></datalist></div><div><label for="date">Data</label><input id="date" name="date" type="date" required value="'+esc(t?.date||today())+'"></div></div><div class="field-row"><div><label for="type">Tipo</label><select id="type" name="type">'+opt(['Individual','Comparação'],t?.type)+'</select></div><div><label for="status">Status</label><select id="status" name="status">'+opt(['Planejado','Em andamento','Concluído'],t?.status)+'</select></div></div><label for="objective">Objetivo</label><textarea id="objective" name="objective" required placeholder="O que pretende avaliar?">'+esc(t?.objective)+'</textarea><label for="prompt">Prompt / metodologia</label><textarea id="prompt" name="prompt" placeholder="Instruções, condições e critérios do teste">'+esc(t?.prompt)+'</textarea>';let code=codeEditor('Arquivos de referência (opcional)',codesOf(t));$('#form').onsubmit=async e=>{e.preventDefault();if(code.busy){toast('Aguarde a leitura dos arquivos.');return}if(code.draft){toast('Clique em Adicionar código antes de salvar.');return}let d=Object.fromEntries(new FormData(e.target));if(![d.title,d.category,d.objective].every(v=>v.trim())){toast('Preencha nome, categoria e objetivo.');return}let n={...t,...d,edited:Date.now(),id:t?.id||uid(),runs:t?.runs||[],codeFiles:code.files};if(await save(tests.filter(x=>x.id!==n.id).concat(n))){modal.close();selected=n.id;go('detail');toast('Teste salvo.')}};modal.showModal();modal.scrollTop=0}
function openRun(t,r){$('#save').disabled=false;$('#modalTitle').textContent=r?'Editar resultado':'Registrar resultado';$('#modalEyebrow').textContent=(t.demo?'Exemplo fictício · ':'')+t.title;$('#fields').innerHTML='<div class="field-row"><div><label for="tool">Ferramenta / IA</label><input id="tool" name="tool" required list="ais" value="'+esc(r?.tool)+'" placeholder="ChatGPT, Gemini..."><datalist id="ais">'+[...new Set(['ChatGPT','Gemini','Claude','Copilot','Midjourney','Grok',...getRuns().map(x=>x.tool)])].map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist></div><div><label for="model">Modelo / versão</label><input id="model" name="model" value="'+esc(r?.model)+'" placeholder="Opcional"></div></div><div class="field-row"><div><label for="label">Nome da execução</label><input id="label" name="label" required value="'+esc(r?.label||'Execução '+(t.runs.length+1))+'"></div><div><label for="score">Nota (0–100)</label><input id="score" name="score" type="number" min="0" max="100" step="1" value="'+esc(r?.score)+'" placeholder="Opcional"></div></div><label for="result">Resultado / avaliação</label><textarea id="result" name="result" placeholder="Descreva o resultado, pontos fortes e falhas.">'+esc(r?.result)+'</textarea><label for="runPrompt">Prompt específico (opcional)</label><textarea id="runPrompt" name="runPrompt" placeholder="Registre a variação do prompt">'+esc(r?.runPrompt)+'</textarea><label for="link">Link da evidência (opcional)</label><input id="link" name="link" type="url" value="'+esc(r?.link)+'" placeholder="https://..."><label for="image">Print / imagem do resultado (opcional)</label><div class="evidence-drop" id="drop" tabindex="0" aria-label="Área de envio de imagem"><strong>Cole um print da tela ou envie uma imagem</strong><p class="hint">Ctrl + V, arraste um arquivo ou escolha uma imagem. PNG, JPG, WEBP ou GIF · até '+fileLimitLabel+'.</p><div class="evidence-actions"><button class="outline" type="button" id="chooseImage">Escolher imagem</button><button class="outline" type="button" id="pasteImage">Colar print</button><button class="outline" type="button" id="captureImage">Capturar tela</button></div><input id="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden><div id="evidencePreview" class="evidence-preview"></div></div>';let image=r?.image||'',imageName=r?.imageName||'',busy=false;let code=codeEditor('Arquivos de código do resultado (opcional)',codesOf(r));
function preview(){let el=$('#evidencePreview');el.innerHTML=image?'<img src="'+esc(image)+'" alt="Prévia da evidência"><small>'+esc(imageName||'Imagem do resultado')+'</small><button type="button" class="text-btn danger" id="removeEvidence">Remover imagem</button>':'';$('#removeEvidence')?.addEventListener('click',()=>{image='';imageName='';preview()})}
async function attach(file){if(!file)return;if(file.size>Lab.fileLimitBytes||!/^image\/(png|jpeg|webp|gif)$/.test(file.type)){toast('Use PNG, JPEG, WEBP ou GIF de até '+fileLimitLabel+'.');return}busy=true;$('#save').disabled=true;try{image=await new Promise((resolve,reject)=>{let fr=new FileReader;fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(file)});imageName=file.name||'Print da tela.png';preview()}catch{toast('Não foi possível ler a imagem.')}finally{busy=false;$('#save').disabled=false}}
preview();let drop=$('#drop');$('#chooseImage').onclick=()=>$('#image').click();$('#image').onchange=e=>{attach(e.target.files[0]);e.target.value=''};
$('#pasteImage').onclick=async()=>{try{if(!navigator.clipboard?.read)throw Error();let items=await navigator.clipboard.read();for(let item of items){let mime=item.types.find(t=>/^image\/(png|jpeg|webp|gif)$/.test(t));if(mime){let blob=await item.getType(mime);await attach(new File([blob],'Print da tela.'+(mime.split('/')[1]==='jpeg'?'jpg':mime.split('/')[1]),{type:mime}));return}}toast('Nenhuma imagem na área de transferência.')}catch{drop.focus();toast('Use Ctrl + V para colar o print.')}};
$('#captureImage').onclick=async()=>{let stream;try{if(!navigator.mediaDevices?.getDisplayMedia){toast('Captura direta indisponível. Use Win + Shift + S e cole o print.');return}stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});let video=document.createElement('video');video.srcObject=stream;video.muted=true;await video.play();if(!video.videoWidth||!video.videoHeight)await new Promise(resolve=>video.addEventListener('loadedmetadata',resolve,{once:true}));let canvas=document.createElement('canvas');let scale=Math.min(1,3840/video.videoWidth,2160/video.videoHeight);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);stream.getTracks().forEach(t=>t.stop());stream=null;let blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(blob&&blob.size>Lab.fileLimitBytes)blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));if(blob)await attach(new File([blob],'Print da tela.'+(blob.type==='image/png'?'png':'jpg'),{type:blob.type}));else toast('Não foi possível capturar a imagem.')}catch{toast('Captura cancelada ou indisponível. Use Win + Shift + S e Ctrl + V.')}finally{stream?.getTracks().forEach(t=>t.stop())}};
$('#form').onpaste=e=>{let item=[...e.clipboardData.items].find(i=>i.kind==='file'&&i.type.startsWith('image/'));if(item){e.preventDefault();attach(item.getAsFile())}};
drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');attach(e.dataTransfer.files[0])};
$('#form').onsubmit=async e=>{e.preventDefault();if(busy||code.busy){toast('Aguarde a leitura dos arquivos.');return}if(code.draft){toast('Clique em Adicionar código antes de salvar.');return}let d=Object.fromEntries(new FormData(e.target));if(d.link&&!safeURL(d.link)){toast('Use um link HTTP ou HTTPS.');return}let n={...d,id:r?.id||uid(),image,imageName,codeFiles:code.files};if(n.link)n.link=safeURL(n.link);n.tool=n.tool.trim();if(!n.label.trim()){toast('Dê um nome à execução.');return}if(!n.image&&!n.link&&!n.result.trim()&&!n.codeFiles.length&&!Lab.scored(n)){toast('Inclua uma nota, comentário, link ou anexo.');return}if(!n.tool){toast('Informe a ferramenta.');return}let next=tests.map(x=>x.id===t.id?{...x,edited:Date.now(),status:x.status==='Planejado'?'Em andamento':x.status,runs:r?x.runs.map(a=>a.id===r.id?n:a):[...x.runs,n]}:x);if(await save(next)){modal.close();selected=t.id;go('detail');toast('Resultado salvo.')}};modal.showModal();modal.scrollTop=0}

const icons={
 dash:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 tests:'M9 3h6 M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3 M8 14h8',
 compare:'M4 5h6v14H4z M14 5h6v14h-6z',
 tools:'M9 2h6v5h5v10h-5v5H9v-5H4V7h5z M9 10h6v4H9z',
 plus:'M12 5v14 M5 12h14', backup:'M4 5a8 3 0 0 0 16 0a8 3 0 0 0-16 0v14a8 3 0 0 0 16 0V5 M4 12a8 3 0 0 0 16 0',
 layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
 star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
 pulse:'M2 12h5l3-9 4 18 3-9h5', code:'M7 6l-6 6 6 6 M17 6l6 6-6 6 M14 4l-4 16',
 image:'M3 4h18v16H3z M3 17l6-6 5 5 3-3 4 4 M16 8h.5v.5H16z',
 text:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h3', clock:'M12 3a9 9 0 1 0 .01 0 M12 7v5l3 2',
 search:'M10 3a7 7 0 1 0 .01 0 M15 15l6 6', chart:'M4 20v-7 M12 20V4 M20 20V9',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', check:'M4 12l5 5L20 6'
};
const icon = n => '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[n]+'"/></svg>';
const modes={final:'Integrada',dev:'Dev sênior',ux:'UI/UX',web:'Web design'};
let mode=document.body.dataset.mode,layout='list',scope='real',all=[],loaded=false;
let first='',second='',category='',sort='recent',undo=null,toolFilter='',saving=false;
const options=$('#options');
const statuses=['Planejado','Em andamento','Concluído'];
const score=n=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
const roll=source=>source.flatMap(t=>t.runs);
const sourceKey='tazz-test-lab-v1';
const kind=t=>({imagem:'image',codigo:'code',texto:'text','design / ui':'layers',video:'image'}[Lab.fold(t.category)]||'tests');
const symbol=t=>'<i class="tile '+kind(t)+'">'+icon(kind(t))+'</i>';
const opt=(v,l,sel)=>'<option value="'+esc(v)+'" '+(v===sel?'selected':'')+'>'+esc(l)+'</option>';
const action=(a,title,id='',cls='outline')=>'<button class="'+cls+'" data-act="'+a+'" data-id="'+esc(id)+'">'+title+'</button>';
const empty=s=>'<div class="empty">'+s+'</div>';
const newButton=action('new',icon('plus')+'Novo teste','','primary');
const toolMatches=(t,name)=>t.runs.some(r=>Lab.fold(r.tool)===Lab.fold(name));
const scopeName=()=>scope==='demo'?'Exemplos fictícios':'Meus dados';
function setScope(s){
 scope=s;
 tests=all.filter(t=>Boolean(t.demo)===(s==='demo'));
 query=category=toolFilter=first=second='';
 filter='Todos';
 compareId=null;
}
function order(items){
 return [...items].sort((a,b)=>b.date.localeCompare(a.date)||(b.edited||0)-(a.edited||0));
}
function toast(msg){
 const el=$('#toast')||document.createElement('div');el.id='toast';el.setAttribute('role','status');
 (document.querySelector('dialog[open]:last-of-type')||document.querySelector('dialog[open]')||document.body).append(el);
 el.textContent=msg; el.classList.add('show');
 clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),4500);
}
async function initialize(){
 try{
   db=await openDB();
   all=(await dbRead())??legacy??sample;
 }catch{
   db=null; all=legacy??sample;
 }
 if(!Array.isArray(all)) all=[];
 layout=({dev:'ledger',ux:'board',web:'gallery',final:'list'})[mode];
 setScope(all.length && all.every(t=>t.demo)?'demo':'real');
 loaded=true;
 go('dash');
 if(!db)toast('Armazenamento limitado neste navegador. Faça backups frequentes.');
}
async function persist(next){
 if(saving)return false;
 saving=true;
 try{
   if(db)await dbWrite(next);
   else localStorage.setItem(sourceKey,JSON.stringify(next));
   all=next;
   return true;
 }catch(err){
   if(err?.message==='conflict'){toast('Outra aba salvou alterações. Copie seu rascunho e recarregue antes de editar.');return false}
   toast('Falha ao gravar. Verifique o espaço disponível e faça um backup.');
   return false;
 }finally{saving=false}
}
async function save(next){
 const added=next.some(t=>!t.demo);
 if(!await persist([...all.filter(t=>!tests.includes(t)),...next]))return false;
 undo=null;setScope(added?'real':scope);
 return true;
}
const sections = [['dash','Visão geral'],['tests','Testes'],['compare','Comparar'],['tools','Ferramentas']];
const scopes = [['real','Meus dados'],['demo','Exemplos fictícios']];
const rail = '<i class="rail" aria-hidden="true"></i>';
function updateRail(group, key, attr, value){
  const buttons = [...group.querySelectorAll('button')];
  const index = buttons.findIndex(button => button.dataset[key] === value);
  if(index < 0) return;
  group.style.setProperty('--slot', String(index));
  buttons.forEach((button,i)=>{
    if(attr === 'aria-current'){
      if(i === index) button.setAttribute(attr,'page');
      else button.removeAttribute(attr);
    }else button.setAttribute(attr,String(i === index));
  });
}
function nav(){
  const bar = $('#nav');
  if(!bar.firstElementChild){
    bar.innerHTML = rail + sections.map(([v,l]) =>
      '<button data-view="'+v+'">'+icon(v)+'<span>'+l+'</span></button>').join('');
    $('#backup').innerHTML=icon('backup')+'<span>Backup</span>';
    $('#versions').innerHTML=icon('layers')+'<span></span>';
    app.innerHTML='<div class="context"><div class="switch" role="group" aria-label="Conjunto de dados">'+rail+
      scopes.map(([k,l])=>'<button data-act="scope" data-id="'+k+'">'+l+'</button>').join('')+
      '</div><div id="undo-area"></div></div><div id="view-content"></div>';
  }
  $('#versions span').textContent=modes[mode];
  $('#undo-area').innerHTML=undo?action('undo','Desfazer exclusão','','text-btn'):'';
  updateRail(bar,'view','aria-current',view==='detail'?'tests':view);
  updateRail($('.switch'),'id','aria-pressed',scope);
}
function title(h,buttons=newButton){
 return '<div class="heading"><h1>'+esc(h)+'</h1><div class="buttons">'+buttons+'</div></div>';
}
function stats(){
 const rs=roll(tests), groups=Lab.ranking(tests);
 const items=[['tests','Testes',tests.length],['pulse','Execuções',rs.length],['layers','Ferramentas',groups.length],['star','Nota média',score(Lab.mean(rs))]];
 return '<section class="stats" aria-label="Indicadores">'+items.map(([i,name,n])=>'<div><i class="tile '+i+'">'+icon(i)+'</i><div><span>'+name+'</span><strong>'+n+(i==='star'&&n!=='—'?'<small> / 100</small>':'')+'</strong></div></div>').join('')+'</section>';
}
function chart(source){
 const groups=Lab.ranking(source);
 return '<section class="panel ranking"><h2>'+icon('chart')+'Média por ferramenta</h2>'+
 (groups.length?groups.map(g=>'<div class="rank"><div><b>'+esc(g.name)+'</b><span>'+score(g.average)+'</span></div><div class="track"><i style="width:'+(g.average??0)+'%"></i></div><small>'+g.count+' de '+g.runs.length+' com nota</small></div>').join('')+
 '<p class="hint">Cada execução avaliada tem o mesmo peso. A escala vai de 0 a 100.</p>':empty('Registre uma execução para ver o desempenho.'))+'</section>';
}
function row(t){
 return '<button class="row" data-act="detail" data-id="'+t.id+'">'+symbol(t)+'<span class="name"><b>'+esc(t.title)+'</b><small>'+esc(t.category)+' · '+t.runs.length+' '+(t.runs.length===1?'execução':'execuções')+'</small></span>'+pill(t.status)+'<time>'+formatDate(t.date)+'</time></button>';
}
function list(xs){return xs.length?xs.map(row).join(''):empty('Nenhum teste por aqui. '+newButton)}
function board(xs){
 return '<div class="board">'+statuses.map(s=>{
 const ts=xs.filter(t=>t.status===s);
 return '<section class="panel"><div class="section-head">'+pill(s)+'<b>'+ts.length+'</b></div>'+ts.map(t=>'<article>'+symbol(t)+action('detail',esc(t.title),t.id,'link-title')+'<p>'+esc(t.objective)+'</p><small>'+t.runs.length+' execuções</small><div class="actions">'+action('add-run','Registrar',t.id)+action('edit','Editar',t.id,'text-btn')+(s!=='Concluído'?action('advance',s==='Planejado'?'Iniciar':'Concluir',t.id,'text-btn'):'')+'</div></article>').join('')+(!ts.length?empty('Sem testes nesta etapa.'):'')+'</section>'
 }).join('')+'</div>';
}
function gallery(xs){
 return '<div class="gallery">'+xs.map(t=>{
 const r=t.runs.find(r=>r.image);
 return '<button data-act="detail" data-id="'+t.id+'" class="panel exhibit"><div class="cover '+kind(t)+'">'+(r?'<img src="'+esc(r.image)+'" alt="'+esc(r.label)+'">':symbol(t))+'</div><div class="cap"><small>'+esc(t.category)+'</small><h3>'+esc(t.title)+'</h3>'+pill(t.status)+'</div></button>'
 }).join('')+'</div>';
}
function ledger(xs){
 return '<div class="panel scroll"><table><thead><tr><th>Teste</th><th>Ferramenta</th><th>Modelo</th><th>Execução</th><th>Nota</th><th>Arquivos</th></tr></thead><tbody>'+xs.map(t=>(t.runs.length?t.runs:[{}]).map(r=>'<tr><td>'+action('detail',esc(t.title),t.id,'text-btn')+'</td><td>'+esc(r.tool||'—')+'</td><td>'+esc(r.model||'—')+'</td><td>'+esc(r.label||'—')+'</td><td>'+score(Lab.scored(r)?r.score:null)+'</td><td>'+codesOf(r).length+'</td></tr>').join('')).join('')+'</tbody></table></div>';
}
function dashboard(){
 const xs=order(tests), top=xs.find(t=>t.runs.length>=2);
 const main='<div class="overview"><section class="panel recent"><div class="section-head"><h2>'+icon('clock')+'Testes recentes</h2><button class="text-btn" data-view="tests">Ver todos</button></div>'+list(xs.slice(0,5))+'</section>'+chart(xs)+'</div>';
 let content=main;
 if(mode==='dev')content=ledger(xs)+chart(xs);
 if(mode==='ux')content=board(xs);
 if(mode==='web')content=gallery(xs)+chart(xs);
 return '<section class="hero"><canvas aria-hidden="true"></canvas>'+title(({dev:'Registro de execuções',ux:'Fluxo de testes',web:'Galeria de testes',final:'Visão geral'})[mode],(mode==='dev'?action('csv',icon('download')+'CSV'):'')+newButton)+'</section>'+stats()+content+
 (top?'<div class="panel quick"><div class="section-head"><h2>'+icon('compare')+'Comparação recente</h2>'+action('pair','Comparar resultados',top.id,'text-btn')+'</div><h3>'+esc(top.title)+'</h3>'+pairView(top,false)+'</div>':'');
}
function searchRows(){
 const xs=order(tests).filter(t=>(filter==='Todos'||t.status===filter)&&(!category||category===t.category)&&(!toolFilter||toolMatches(t,toolFilter))&&Lab.fold([t.title,t.category,t.prompt,t.objective,...t.runs.flatMap(r=>[r.tool,r.model,r.label,r.result])].join(' ')).includes(Lab.fold(query)));
 if(sort==='name')xs.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
 if(sort==='score')xs.sort((a,b)=>(Lab.mean(b.runs)??-1)-(Lab.mean(a.runs)??-1));
 return !xs.length?empty('Nenhum teste encontrado. '+action('clear','Limpar filtros','','text-btn')):layout==='board'?board(xs):layout==='gallery'?gallery(xs):layout==='ledger'?ledger(xs):'<div class="panel">'+list(xs)+'</div>';
}
function listPage(){
 return title('Meus testes')+'<div class="toolbar"><input id="search" type="search" placeholder="Buscar teste, prompt ou IA" aria-label="Buscar" value="'+esc(query)+'">'+
 [['filter','Status',['Todos',...statuses],filter],['category','Categoria',['',...new Set(tests.map(t=>t.category))],category],['toolFilter','Ferramenta',['',...Lab.ranking(tests).map(g=>g.name)],toolFilter]].map(([id,label,values,sel])=>'<select id="'+id+'" aria-label="'+label+'">'+values.map(x=>opt(x,x||label,sel)).join('')+'</select>').join('')+
 '<select id="sort" aria-label="Ordenar">'+[['recent','Recentes'],['name','Nome'],['score','Maior nota']].map(([k,v])=>opt(k,v,sort)).join('')+'</select><select id="layout" aria-label="Visualização">'+[['list','Lista'],['board','Quadro'],['gallery','Galeria'],['ledger','Tabela']].map(([k,v])=>opt(k,v,layout)).join('')+'</select></div><div id="cards">'+searchRows()+'</div>';
}

function pairView(t,interactive){
 const {a,b,delta}=Lab.pair(t.runs,interactive?first:'',interactive?second:'');
 if(!b)return empty('Registre duas execuções para comparar. '+action('add-run','Registrar resultado',t.id));
 if(interactive){first=a.id;second=b.id}
 function column(r,label){
  const selector=interactive?'<label>Resultado '+label+'<select id="side'+label+'">'+t.runs.filter(x=>label==='A'||x!==a).map(x=>opt(x.id,(t.runs.indexOf(x)+1)+'. '+x.tool+' · '+x.label+(x.model?' · '+x.model:''),r.id)).join('')+'</select></label>':'';
  return '<div>'+selector+resultCard(r,t,false)+'</div>';
 }
 return '<div class="preview-grid">'+column(a,'A')+column(b,'B')+'</div><div class="delta">'+(delta===null?'Dê uma nota a cada execução para calcular a diferença.':delta===0?'As duas execuções têm a mesma nota.':'Diferença de B em relação a A <b>'+(delta>0?'+':'')+score(delta)+' pontos</b>')+'</div>';
}
function comparison(){
 const xs=order(tests);
 const t=xs.find(t=>t.id===compareId)||xs.find(t=>t.runs.length>1)||xs[0];
 if(!t)return title('Comparar')+empty('Crie seu primeiro teste para comparar execuções.');
 compareId=t.id;
 return title('Comparar',action('csv',icon('download')+'Exportar CSV'))+
 '<div class="panel compare"><label>Experimento<select id="compareSelect">'+xs.map(x=>opt(x.id,x.title+' · '+x.runs.length+' execuções',t.id)).join('')+'</select></label><p>'+esc(t.objective)+'</p>'+pairView(t,true)+action('detail','Abrir teste',t.id)+'</div><div class="detail-grid"><div><h3>Neste teste</h3>'+chart([t])+'</div><div><h3>Todos os testes</h3>'+chart(xs)+'</div></div>';
}
function toolsPage(){
 const data=Lab.ranking(tests);
 return title('Ferramentas',action('csv','Exportar CSV'))+(data.length?'<div class="gallery">'+data.map(g=>'<div class="panel"><h2>'+esc(g.name)+'</h2><p>'+g.count+' de '+g.runs.length+' com nota · Média '+score(g.average)+'</p><p>'+esc([...new Set(g.runs.map(r=>r.model).filter(Boolean))].join(' · '))+'</p><button class="outline" data-act="tool-tests" data-tool="'+esc(g.name)+'">Ver testes</button></div>').join('')+'</div>':empty('As ferramentas aparecem ao registrar resultados.'));
}
function drawWave(){
 const c=$('.hero canvas');
 if(!c||!c.clientWidth)return;
 const w=c.clientWidth,h=c.clientHeight,d=Math.min(devicePixelRatio||1,2);
 c.width=w*d;c.height=h*d;
 const ctx=c.getContext('2d');if(!ctx)return;
 ctx.scale(d,d);
 const grad=ctx.createLinearGradient(0,0,w,0);
 grad.addColorStop(0,'rgba(55,208,147,0)');grad.addColorStop(.35,'rgba(39,217,156,.38)');
 grad.addColorStop(.65,'rgba(167,255,53,.78)');grad.addColorStop(1,'rgba(139,245,87,0)');
 ctx.strokeStyle=grad;
 for(let j=0;j<54;j++){
   const z=j/53;ctx.beginPath();ctx.globalAlpha=.25+.65*Math.pow(Math.cos(z*4),2);ctx.lineWidth=.85;
   for(let x=0;x<=w;x+=2){
     const u=x/w, y=h*(.49+.29*Math.sin(u*8.7+z*2.5)+.12*Math.cos(u*15-z*3)+(z-.5)*.24);
     ctx.lineTo(x,y);
   }
   ctx.stroke();
 }
}
let lastFrame=null, entrance=null;
function revealContent(node,axis,offset){
  entrance?.cancel();
  entrance=null;
  if(!node?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  entrance=node.animate([
    {opacity:0.55,transform:'translate'+axis+'('+offset+'px)'},
    {opacity:1,transform:'translate'+axis+'(0px)'}
  ],{duration:220,easing:'cubic-bezier(.2,.78,.24,1)'});
}
function render(change=''){
  const t=tests.find(x=>x.id===selected);
  if(view==='detail'&&!t)view='tests';
  nav();
  const panel=$('#view-content');
  const next={view,scope,mode,selected,tab:sections.findIndex(([name])=>name===(view==='detail'?'tests':view))};
  panel.innerHTML=({dash:dashboard,tests:listPage,detail:()=>detail(t),compare:comparison,tools:toolsPage}[view])();
  if(view==='dash')drawWave();
  if(lastFrame){
    const direction=Math.sign(next.tab-lastFrame.tab);
    if(direction)revealContent(panel,'X',direction*9);
    else if(next.view!==lastFrame.view || next.scope!==lastFrame.scope || next.mode!==lastFrame.mode || (view==='detail'&&next.selected!==lastFrame.selected))
      revealContent(panel,'Y',6);
    else if(change)revealContent(view==='tests'?$('#cards'):$('.compare .preview-grid'),'Y',4);
  }
  lastFrame=next;
}
function go(v){
  const keepFocus=document.activeElement?.closest?.('#nav, .switch');
  view=v; render();window.scrollTo(0,0);
  if(!keepFocus)app.focus({preventScroll:true});
}
app.addEventListener('input',e=>{
 if(e.target.id==='search'){query=e.target.value;$('#cards').innerHTML=searchRows()}
});
app.addEventListener('change',e=>{
 const {id,value}=e.target;
 switch(id){
 case 'filter':filter=value;break;
 case 'toolFilter':toolFilter=value;break;
 case 'category':category=value;break;
 case 'sort':sort=value;break;
 case 'layout':layout=value;break;
 case 'compareSelect':compareId=value;first=second='';break;
 case 'sideA':first=value;second='';break;
 case 'sideB':second=value;break;
 default:return;
 }
 render(id);$('#'+id)?.focus({preventScroll:true});
});
window.addEventListener('resize',drawWave);
function showOptions(label,body){
 options.innerHTML='<div class="section-head"><h2 id="optionsTitle">'+label+'</h2><button class="icon-btn" aria-label="Fechar" data-act="close">×</button></div>'+body;
 if(!options.open)options.showModal();
}
function download(data,type,name){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function backup(){
 download(JSON.stringify({version:2,tests:all},null,2),'application/json','tazz-test-lab-'+today()+'.json');
}
$('#versions').onclick=()=>showOptions('Versões do Test Lab',Object.entries(modes).map(([v,l],i)=>action('mode','<b>'+l+'</b><small>'+['Painel e todas as visualizações','Registro técnico e exportação','Quadro por etapa','Galeria de evidências'][i]+'</small>',v,'choice '+(mode===v?'chosen':''))).join(''));
$('#backup').onclick=()=>showOptions('Dados e backup','<p>Os testes ficam neste navegador. O backup JSON inclui os dois conjuntos de dados e os anexos.</p><div class="actions">'+action('export','Exportar JSON','','primary')+action('import','Importar JSON')+action('csv','CSV da seleção')+'</div><p class="hint">O CSV contém os resultados de “'+scopeName()+'” sem os anexos.</p>'+(all.some(t=>t.demo)?action('clear-demo','Remover exemplos','','text-btn danger'):''));
let incoming;
$('#importFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
   incoming=Lab.restore(JSON.parse(await file.text()),uid);
   showOptions('Restaurar backup','<p>'+incoming.length+' testes no arquivo e '+all.length+' no navegador. Mesclar mantém os atuais e pode gerar duplicatas.</p><div class="actions">'+action('merge','Mesclar','','primary')+action('replace','Substituir tudo')+action('close','Cancelar')+'</div>');
 }catch(err){toast(err instanceof SyntaxError?'JSON inválido. Seus dados foram mantidos.':err.message)}
};
async function removeItems(next){
 const previous=all;
 if(await persist(next)){
  undo=previous;
  setScope(scope==='demo'&&!all.some(t=>t.demo)?'real':scope);
  go(view==='detail'&&!tests.some(t=>t.id===selected)?'tests':view);
  toast('Exclusão concluída. Você pode desfazer até a próxima alteração.');
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-view],[data-act]');
 if(!b||!loaded||saving)return;
 const {act,id,run,tool}=b.dataset;
 const t=tests.find(x=>x.id===id);
 if(b.dataset.view){
   if(b.dataset.view==='tests'){query=toolFilter=category='';filter='Todos'}
   go(b.dataset.view);return;
 }
 if(act==='scope'){setScope(id);go(view==='detail'?'tests':view);return}
 if(act==='mode'){
   mode=id;document.body.dataset.mode=mode;
   layout=({dev:'ledger',ux:'board',web:'gallery',final:'list'})[mode];
   options.close();go('dash');return;
 }
 if(act==='close'){options.close();return}
 if(act==='export'){backup();options.close();return}
 if(act==='import'){$('#importFile').click();return}
 if(act==='csv'){
   download(Lab.csv(tests),'text/csv;charset=utf-8','tazz-'+scope+'-'+today()+'.csv');
   options.close();return;
 }
 if(act==='merge'||act==='replace'){
   if(!incoming)return;
   if(act==='replace'&&!confirm('Substituir todos os testes e anexos locais? Exporte um backup antes de continuar.'))return;
   if(await persist(act==='merge'?[...all,...incoming]:incoming)){
     undo=null;incoming=null;options.close();setScope(all.some(x=>!x.demo)?'real':all.length?'demo':'real');go('dash');toast('Backup restaurado.');
   }return;
 }
 if(act==='undo'&&undo){
   if(await persist(undo)){undo=null;setScope(scope);go('dash');toast('Exclusão desfeita.')}return;
 }
 if(act==='clear-demo'){
   if(confirm('Excluir os testes de exemplo e suas alterações?')){options.close();await removeItems(all.filter(x=>!x.demo))}
   return;
 }
 if(act==='clear'){setScope(scope);go('tests');return}
 if(act==='new'){openTest();return}
 if(act==='tool-tests'){setScope(scope);toolFilter=tool;go('tests');return}
 if(!t)return;
 if(act==='pair'){compareId=id;first=second='';go('compare');return}
 if(act==='detail'){selected=id;go('detail');return}
 if(act==='edit'){openTest(t);return}
 if(act==='advance'&&t.status!=='Concluído'){
   const status=t.status==='Planejado'?'Em andamento':'Concluído';
   if(await persist(all.map(x=>x===t?{...t,status,edited:Date.now()}:x))){
     undo=null;tests=all.filter(x=>!!x.demo===(scope==='demo'));render();toast('Etapa atualizada.');
   }
   return;
 }
 if(act==='add-run'){openRun(t);return}
 if(act==='edit-run'){openRun(t,t.runs.find(x=>x.id===run));return}
 if(act==='duplicate'){
   const next={...t,id:uid(),title:(t.title+' (cópia)').slice(0,120),demo:false,status:'Planejado',date:today(),edited:Date.now(),runs:[]};
   if(await persist([...all,next])){undo=null;setScope('real');selected=next.id;go('detail');toast('Estrutura copiada para Meus dados, sem as execuções.')}return;
 }
 if(act==='delete'&&confirm('Excluir teste e resultados?'))await removeItems(all.filter(x=>x.id!==id));
 if(act==='delete-run'&&confirm('Excluir esta execução?'))await removeItems(all.map(x=>x.id===id?{...x,runs:x.runs.filter(r=>r.id!==run)}:x));
 if(act==='open-html'){
   const owner=run?t.runs.find(x=>x.id===run):t;
   const files=codesOf(owner);
   openHtml(files[Number(b.dataset.file)],files);
   return;
 }
 if(act==='view-code'||act==='download-code'){
   const owner=run?t.runs.find(x=>x.id===run):t;
   const f=codesOf(owner)[Number(b.dataset.file)];
   if(f)act==='view-code'?showCode(f):downloadCode(f);
 }
 if(act==='zoom'){
   const r=t.runs.find(x=>x.id===run);
   if(!r?.image)return;
   const d=document.createElement('dialog');
   d.className='image-viewer';
   d.innerHTML='<div class="section-head"><h3>'+esc(r.label)+'</h3><button class="icon-btn" aria-label="Fechar imagem">×</button></div><img alt="Evidência ampliada" src="'+esc(r.image)+'"><a download="'+esc(r.imageName||'evidencia.png')+'" href="'+esc(r.image)+'">Baixar imagem</a>';
   document.body.append(d);d.querySelector('button').onclick=()=>d.close();
   d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
 }
});
$('#cancel').onclick=$('#closeModal').onclick=()=>modal.close();

initialize();
