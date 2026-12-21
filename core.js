'use strict';
const Lab = (() => {
  const fold = text => String(text ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const scored = r => r.score !== null && r.score !== undefined && String(r.score).trim() !== '' && Number.isFinite(Number(r.score));
  const mean = rows => {
    const valid = rows.filter(scored);
    if (!valid.length) return null;
    return Math.round(valid.reduce((n,r) => n + Number(r.score), 0) * 10 / valid.length) / 10;
  };
  function ranking(tests) {
    const groups = new Map();
    for (const t of tests) for (const r of t.runs) {
      const key = fold(r.tool);
      if (!groups.has(key)) groups.set(key,{name:r.tool.trim(), runs:[]});
      groups.get(key).runs.push(r);
    }
    return [...groups.values()].map(g => ({
      ...g, average:mean(g.runs), count:g.runs.filter(scored).length
    })).sort((a,b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name));
  }
  function pair(runs, first, second) {
    const a = runs.find(r => r.id === first) || runs[0];
    const others = runs.filter(r => r !== a);
    const b = others.find(r => r.id === second) || others.find(r => fold(r.tool) === fold(a.tool)) || others[0];
    return {a,b,delta:a && b && scored(a) && scored(b) ? Math.round((Number(b.score)-Number(a.score))*10)/10 : null};
  }
  const fileLimitMB = 15;
  const fileLimitBytes = fileLimitMB * 1024 * 1024;
  function validImage(url) {
    const prefix = /^data:image\/(?:png|jpe?g|gif|webp);base64,/.exec(url);
    if (!prefix) return false;
    const length = url.length - prefix[0].length;
    if (!length || length % 4 !== 0 || length > 4 * Math.ceil(fileLimitBytes / 3)) return false;
    const padding = url.endsWith('==') ? 2 : url.endsWith('=') ? 1 : 0;
    return length / 4 * 3 - padding <= fileLimitBytes &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(url.slice(prefix[0].length));
  }
  const validFiles = fs => fs == null || (Array.isArray(fs) && fs.every(f =>
    f && typeof f.name === 'string' && /^[^\/\\\0\r\n]+\.(html?|css|js|mjs|cjs|java)$/i.test(f.name)
    && typeof f.content === 'string' && new Blob([f.content]).size <= fileLimitBytes));
  const text = s => s == null || typeof s === 'string';
  const required = s => typeof s === 'string' && !!s.trim();
  function validRun(r) {
    return r && required(r.tool) && required(r.label) && validFiles(r.codeFiles) &&
      [r.result,r.model,r.runPrompt,r.link,r.imageName,r.image].every(text) &&
      (!r.image || validImage(r.image)) &&
      (!r.link || /^https?:\/\//i.test(r.link)) &&
      (r.score == null || r.score === '' || (['string','number'].includes(typeof r.score) &&
       scored(r) && Number(r.score) >= 0 && Number(r.score) <= 100));
  }
  function restore(data, uid) {
    if (![1,2].includes(data?.version) || !Array.isArray(data.tests)) throw Error('Formato de backup inválido.');
    return data.tests.map((t,i) => {
      if (!t || ![t.title,t.category,t.objective].every(required) || !text(t.prompt) ||
        !['Planejado','Em andamento','Concluído'].includes(t.status) ||
        !['Individual','Comparação'].includes(t.type) || !/^\d{4}-\d\d-\d\d$/.test(t.date) ||
        !Number.isFinite(Date.parse(t.date)) || new Date(t.date).toISOString().slice(0,10)!==t.date ||
        !validFiles(t.codeFiles) || !Array.isArray(t.runs) || !t.runs.every(validRun)) {
        throw Error('Verifique os campos, notas e anexos do teste '+(i+1)+'.');
      }
      return {...t, id:uid(), demo:t.demo === true, runs:t.runs.map(r => ({...r,id:uid()}))};
    });
  }
  function csv(source) {
    const cell = v => {
      let s = String(v ?? '');
      if (/^\s*[=+@-]/.test(s)) s = "'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    };
    const rows = [['Teste','Data','Categoria','Status','Objetivo','Ferramenta','Modelo','Execução','Prompt','Nota','Resultado','Link']];
    for (const t of source) for (const r of t.runs.length ? t.runs : [{}])
      rows.push([t.title,t.date,t.category,t.status,t.objective,r.tool,r.model,r.label,r.runPrompt || t.prompt,r.score,r.result,r.link]);
    return '\uFEFF'+rows.map(row => row.map(cell).join(';')).join('\r\n');
  }
  return {fold,scored,mean,ranking,pair,restore,csv,validFiles,fileLimitBytes,fileLimitMB};
})();
if (typeof module !== 'undefined') module.exports = Lab;
