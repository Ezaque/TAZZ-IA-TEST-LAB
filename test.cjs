const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Lab=require('./core.js');
const runs=[{tool:' ChatGPT ',score:0,id:'a',label:'A'},{tool:'Gemini',score:98,id:'b',label:'B'},{tool:'chatgpt',score:72,id:'c',label:'C'},{tool:'Gemini',score:'',id:'d',label:'D'}];
const experiment={title:'Teste',objective:'Comparar',category:'Código',date:'2026-12-19',status:'Concluído',type:'Comparação',runs};
test('Zero tem peso e nota em branco fica fora da média',()=>{
 assert.equal(Lab.mean(runs),56.7);
 assert.equal(Lab.mean([{score:null},{score:''}]),null);
 const groups=Lab.ranking([experiment]);
 assert.deepEqual(groups.map(g=>[g.average,g.count]),[[98,1],[36,2]]);
});
test('A/B prioriza a mesma IA e aceita pares entre modelos',()=>{
 assert.equal(Lab.pair(runs).b.id,'c');
 assert.equal(Lab.pair(runs,'b','c').delta,-26);
 assert.equal(Lab.pair(runs,'a','d').delta,null);
 assert.equal(Lab.pair(runs,'b','b').b.id,'d');
 assert.equal(Lab.pair([]).b,undefined);
});
test('Backups da V3 e V4 preservam anexos e renovam identificadores',()=>{
 let next=0;
 const codeFiles=[{name:'App.java',content:'class App {}'}];
 for(const version of [1,2]){
  const [t]=Lab.restore({version,tests:[{...experiment,codeFiles}]},()=>String(++next));
  assert.deepEqual(t.codeFiles,codeFiles);
  assert.notEqual(t.runs[0].id,'a');
 }
});
test('Importação descarta a operação inteira com nota, data ou arquivo inválido',()=>{
 for(const bad of [{runs:[{...runs[0],score:101}]},{date:'2026-02-30'},{codeFiles:[{name:'a.exe',content:''}]},{runs:[{...runs[0],image:'data:text/html,invalid'}]}])
 assert.throws(()=>Lab.restore({version:1,tests:[experiment,{...experiment,...bad}]},()=>1));
});
test('Código aceita 15 MiB por arquivo e rejeita o byte extra em UTF-8',()=>{
 const limit=15*1024*1024;
 const f={name:'index.html',content:'á'.repeat(limit/2)};
 assert.equal(Lab.fileLimitBytes,limit);
 assert.ok(Lab.validFiles([f,{name:'style.css',content:'body{}'}]));
 assert.ok(!Lab.validFiles([{...f,content:f.content+'1'}]));
});
test('O backup aceita imagens de 15 MiB e rejeita o byte extra',()=>{
 const restore=image=>Lab.restore({version:2,tests:[{...experiment,runs:[{...runs[0],image}]}]},()=>1);
 const data='data:image/png;base64,'+'A'.repeat(15*1024*1024/3*4);
 assert.equal(restore(data)[0].runs[0].image,data);
 assert.throws(()=>restore(data+'AA=='));
 assert.throws(()=>restore('data:image/png;base64,Y==='));
 assert.ok(restore('data:image/webp;base64,YQ=='));
});
test('CSV protege células e preserva aspas',()=>{
 assert.ok(Lab.csv([{...experiment,title:'=1+"2"'}]).includes('"\u0027=1+""2"""'));
});
test('HTML inicial das quatro visões, detalhes e estado vazio',()=>{
 const element={addEventListener(){},dataset:{mode:'final'},append(){},classList:{add(){},remove(){}}};
 const context=vm.createContext({document:{body:element,querySelector:()=>element,addEventListener(){}},window:element,Blob,URL,Lab,console});
 const s=fs.readFileSync('app.js','utf8').replace(/initialize\(\);\s*$/,'');
 vm.runInContext(s,context);
 vm.runInContext("all=sample;setScope('demo')",context);
 const layouts=new Set();
 for (const mode of ['dev','ux','web','final']){
   const html=vm.runInContext("mode='"+mode+"';dashboard()",context);
   assert.ok(html.includes('Geração de interface'));
   layouts.add(html);
 }
 assert.equal(layouts.size,4);
 for(const call of ['detail(tests[0])','comparison()','toolsPage()','listPage()']) assert.ok(vm.runInContext(call,context).length);
 assert.equal(vm.runInContext("setScope('real');tests.length",context),0);
 assert.ok(vm.runInContext("dashboard().includes('Novo teste')",context));
});

test('Uma gravação desatualizada não substitui o banco da outra aba',async()=>{
 const element={addEventListener(){},dataset:{mode:'final'}};
 const context=vm.createContext({document:{body:element,querySelector:()=>element,addEventListener(){}},window:element,Blob,URL,Lab,console});
 vm.runInContext(fs.readFileSync('app.js','utf8').replace(/initialize\(\);\s*$/,''),context);
 const request={result:10};
 const tx={objectStore:()=>({get:()=>request,put:()=>assert.fail('gravação indevida')}),abort:()=>tx.onabort()};
 context.fakeDB={transaction:()=>tx};
 const pending=vm.runInContext("db=fakeDB;dbWrite([])",context);
 request.onsuccess();
 await assert.rejects(pending,/conflict/);
});

function checkMotion(assert,source,Lab) {
 const group=keys=>({
    items:keys.map(key=>({
      dataset:{view:key,id:key}, attrs:{},
      setAttribute(k,v){this.attrs[k]=v}, removeAttribute(k){delete this.attrs[k]}
    })),
    style:{setProperty(k,v){this[k]=v}},querySelectorAll(){return this.items}
 });
 const menu=group(['dash','tests','compare','tools']);
 const scopesGroup=group(['real','demo']);
 const nodes={};
 const stub=()=>({dataset:{mode:'final'},addEventListener(){},focus(){},innerHTML:''});
 const document={body:stub(),addEventListener(){},querySelector(s){return nodes[s]??(nodes[s]=stub())}};
 const window={addEventListener(){},scrollTo(){},matchMedia(){return {matches:false}}};
 const api=new Function('window','document','Lab',source.replace(/initialize\(\);\s*$/,'')+
   '\nreturn {updateRail,revealContent};')(window,document,Lab);
 for(const [index,key] of [[0,'dash'],[3,'tools'],[1,'tests'],[2,'compare']]){
   api.updateRail(menu,'view','aria-current',key);
   assert.equal(menu.style['--slot'],String(index));
   assert.equal(menu.items.filter(item=>item.attrs['aria-current']==='page').length,1);
   assert.equal(menu.items[index].attrs['aria-current'],'page');
 }
 api.updateRail(scopesGroup,'id','aria-pressed','demo');
 assert.equal(scopesGroup.items[0].attrs['aria-pressed'],'false');
 assert.equal(scopesGroup.items[1].attrs['aria-pressed'],'true');
 let starts=0,cancels=0;
 const panel={animate(){starts++;return {cancel(){cancels++}}}};
 api.revealContent(panel,'X',9);
 api.revealContent(panel,'X',-9);
 assert.equal(starts,2);
 assert.equal(cancels,1);
 window.matchMedia=()=>({matches:true});
 api.revealContent(panel,'Y',6);
 assert.equal(starts,2);
 assert.equal(cancels,2);
}
test('O indicador acompanha a aba e respeita a redução de movimento',()=>{
 checkMotion(assert,fs.readFileSync('app.js','utf8'),Lab);
});

function previewTools(){
  const el={dataset:{mode:'final'},addEventListener(){}};
  const doc={body:el,querySelector:()=>el,addEventListener(){}};
  const source=fs.readFileSync('app.js','utf8').replace(/initialize\(\);\s*$/,'');
  return new Function('window','document','Lab',source+
    '\nreturn {previewAsset,isHtmlFile,codeList,openHtml};')(el,doc,Lab);
}
test('Só HTML e HTM têm ação de abrir, sem perder código e download',()=>{
  const {codeList,isHtmlFile}=previewTools();
  const files=['site.HTML','pagina.htm','a.css','app.js','Teste.java'].map(name=>({name,content:'ok'}));
  assert.deepEqual(files.map(isHtmlFile),[true,true,false,false,false]);
  const t={id:'t',codeFiles:files},r={id:'r',codeFiles:files};
  for(const card of [codeList(t,t),codeList(r,t,r)]){
    assert.equal(card.match(/data-act="open-html"/g).length,2);
    assert.equal(card.match(/data-act="view-code"/g).length,5);
    assert.equal(card.match(/data-act="download-code"/g).length,5);
  }
});
test('O vínculo de recursos respeita o conjunto anexado, caminhos e extensão',()=>{
  const {previewAsset}=previewTools();
  const css={name:'meu estilo.css',content:'body{}'};
  const js={name:'script.js',content:'1'};
  const fs=[css,js];
  assert.equal(previewAsset(fs,'./css/meu%20estilo.css?v=3','css'),css);
  assert.equal(previewAsset(fs,'/js/SCRIPT.js#x','js'),js);
  assert.equal(previewAsset(fs,'https://example.org/script.js','js'),null);
  assert.equal(previewAsset(fs,'//example.org/script.js','js'),null);
  assert.equal(previewAsset(fs,'script.js','css'),null);
  assert.equal(previewAsset([css],'script.js','js'),null);
});
