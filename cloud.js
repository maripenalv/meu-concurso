"use strict";
// Chave publicável: pode estar no navegador. A privacidade depende das políticas RLS
// configuradas no arquivo configurar_supabase.sql, não de esconder esta chave.
const SUPABASE_URL = "https://mpransfixswmdakzyubp.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_T56onnNM4sr2RiJuFWfpGg_CaheFzXA";
const CLOUD_TABLE = "meu_concurso_state";
const PDF_BUCKET = "meu-concurso-editais";
const cloud = {client:null,user:null,ready:false,loading:true,error:"",status:"Conectando…",revision:0,baseline:{contests:[]},dirty:false,busy:false,conflict:null,timer:null,pullBusy:false,generation:0,cacheError:false};
const copyState = x => JSON.parse(JSON.stringify(x));
const emptyState = () => ({contests:[]});
function stableValue(x){if(Array.isArray(x))return x.map(stableValue);if(x&&typeof x==="object")return Object.fromEntries(Object.keys(x).sort().map(k=>[k,stableValue(x[k])]));return x}
const equalState=(a,b)=>JSON.stringify(stableValue(a))===JSON.stringify(stableValue(b));
const idPattern=/^[a-zA-Z0-9-]{1,90}$/;
function checkedId(x){if(typeof x!=="string"||!idPattern.test(x))throw Error("Identificador de registro inválido.");return x}
const textValue=(s,max=100000)=>String(s??"").slice(0,max);
function checkedDate(s,optional=false){if(optional&&!s)return "";if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error("Data inválida no banco de dados.");return s}
const checkedNumber=(v,max=Number.MAX_SAFE_INTEGER)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>max)throw Error("Quantidade inválida no banco de dados.");return n};
function checkedArray(v){if(!Array.isArray(v))throw Error("Estrutura de registros inválida.");return v}
function safeStoredLink(s){if(!s)return "";try{const u=new URL(s);return ["http:","https:"].includes(u.protocol)?u.href:""}catch{return ""}}
function checkedPenalty(v){const p=Number(v);if(!Number.isFinite(p)||p<0||p>10)throw Error("Penalidade inválida.");return p}
function normalizeExerciseFile(x,cid){const path=String(x.path||"");const parts=path.split("/");if(parts.length!==3||!idPattern.test(parts[0])||parts[1]!==cid||!/^[-a-zA-Z0-9]+\.pdf$/.test(parts[2])||(cloud.user&&parts[0]!==cloud.user.id))throw Error("Arquivo de exercício inválido.");return {id:checkedId(x.id),name:textValue(x.name,500),size:checkedNumber(x.size,50000000),path,kind:x.kind==="answer"?"answer":"exercise"}}
function normalizeState(st){
 if(!st||!Array.isArray(st.contests))throw Error("Os dados armazenados têm um formato inválido.");
 return {contests:st.contests.map(c=>{
  let pdf=null;
  if(c.pdf){const path=String(c.pdf.path||"");if(!/^[-a-zA-Z0-9]+\/[-a-zA-Z0-9]+\/[-a-zA-Z0-9]+\.pdf$/.test(path)||cloud.user&&path.split("/")[0]!==cloud.user.id)throw Error("Arquivo de edital inválido.");pdf={name:textValue(c.pdf.name,500),size:checkedNumber(c.pdf.size,50000000),path}}
  return {id:checkedId(c.id),name:textValue(c.name,160),cargo:textValue(c.cargo,160),banca:textValue(c.banca,100),date:checkedDate(c.date,true),color:color(c.color),link:safeStoredLink(c.link),registration:textValue(c.registration,300),pdf,
   subjects:checkedArray(c.subjects).map(s=>({id:checkedId(s.id),name:textValue(s.name,160),weight:textValue(s.weight,30),topics:checkedArray(s.topics).map(t=>({id:checkedId(t.id),name:textValue(t.name),theory:!!t.theory,exercise:!!t.exercise,review:!!t.review}))})),
   sessions:checkedArray(c.sessions).map(s=>({id:checkedId(s.id),subjectId:checkedId(s.subjectId),topic:textValue(s.topic,300),date:checkedDate(s.date),time:/^\d{2}:\d{2}$/.test(s.time||"")?s.time:"",kind:["theory","exercise","review"].includes(s.kind)?s.kind:"theory",minutes:checkedNumber(s.minutes,60059),actual:s.actual==null?null:checkedNumber(s.actual,60059),done:!!s.done})),
   lists:checkedArray(c.lists).map(l=>({id:checkedId(l.id),name:textValue(l.name,180),subjectId:checkedId(l.subjectId),topic:textValue(l.topic,300),date:checkedDate(l.date),a:checkedNumber(l.a),e:checkedNumber(l.e),b:checkedNumber(l.b),topicId:l.topicId?checkedId(l.topicId):"",status:["pending","progress","done"].includes(l.status)?l.status:((+l.a||+l.e||+l.b)?"done":"pending"),total:l.total==null?null:checkedNumber(l.total),penalty:l.penalty==null?0:checkedPenalty(l.penalty),notes:textValue(l.notes),links:checkedArray(l.links??[]).map(x=>({id:checkedId(x.id),name:textValue(x.name,500),url:safeStoredLink(x.url),kind:x.kind==="answer"?"answer":"exercise"})),attachments:checkedArray(l.attachments??[]).map(x=>normalizeExerciseFile(x,c.id)),attempts:checkedArray(l.attempts??[]).map(x=>({id:checkedId(x.id),date:checkedDate(x.date),a:checkedNumber(x.a),e:checkedNumber(x.e),b:checkedNumber(x.b)})),errors:checkedArray(l.errors).map(e=>({id:checkedId(e.id),subjectId:checkedId(e.subjectId),topic:textValue(e.topic,300),reason:textValue(e.reason),description:textValue(e.description),question:textValue(e.question,80),category:textValue(e.category,100),redone:!!e.redone}))})),
   logs:checkedArray(c.logs).map(r=>({id:checkedId(r.id),subjectId:checkedId(r.subjectId),date:checkedDate(r.date),minutes:checkedNumber(r.minutes,60059)}))
  }
 })};
}
function cloudTools(){
 return '<div class="cloud-account"><strong>'+E(cloud.user?.email||"Minha conta")+'</strong><span class="cloud-indicator" id="cloud-summary">'+E(cloud.status)+'</span></div><div class="cloud-actions">'+
 button("Sincronizar","cloud-sync","secondary sm","")+
 button("Resolver conflito","cloud-conflict","secondary sm","",cloud.conflict?"":"hidden")+
 button("Sair","cloud-signout","ghost sm","")+
 '</div>'
}
function statusCloud(message){
 cloud.status=message;
 const s=document.getElementById("cloud-status");if(s)s.textContent=message;
 const summary=document.getElementById("cloud-summary");if(summary)summary.textContent=message;
 const b=document.querySelector('[data-action="cloud-conflict"]');if(b)b.hidden=!cloud.conflict;
}
function cloudError(e){
 const m=String(e?.message||e||"");
 if(/invalid login credentials/i.test(m))return "E-mail ou senha incorretos. Confira a conta criada no Supabase.";
 if(/email not confirmed/i.test(m))return "A conta ainda não foi confirmada no Supabase.";
 if(/relation .* does not exist|schema cache|permission denied for table|could not find the table/i.test(m))return "O banco ainda não está configurado. Execute configurar_supabase.sql no SQL Editor do Supabase.";
 if(/failed to fetch|network|fetch failed|load failed/i.test(m))return "Não foi possível conectar. Verifique sua internet ou se o projeto Supabase está ativo.";
 if(/row-level security|permission denied/i.test(m))return "Acesso bloqueado pelo banco. Revise as políticas de segurança do script de configuração.";
 if(/bucket not found/i.test(m))return "O armazenamento de PDFs ainda não foi configurado.";
 return m?m.slice(0,240):"Não foi possível concluir esta operação.";
}
function renderCloudGate(){
 const base='<div class="login-shell"><section class="login-intro"><div class="brand"><span class="brand-mark">'+icon("graduation")+'</span><div><strong>Meu Concurso</strong><span>Organizador de estudos</span></div></div><div><h1>Seu estudo, onde você estiver.</h1><p>Organize cada concurso, acompanhe suas horas e mantenha seu progresso em todos os dispositivos.</p></div><div class="login-bullets"><div>'+icon("calendar")+' Cronograma semanal</div><div>'+icon("book")+' Edital verticalizado</div><div>'+icon("shield")+' Dados privados na nuvem</div></div></section><section class="login-side"><div class="login-card">';
 let html;
 if(cloud.loading)html='<h2>Carregando sua conta…</h2><p class="muted">Aguarde enquanto conectamos ao banco de dados.</p>';
 else if(cloud.user)html='<h2>Conectar à nuvem</h2><p class="muted">Sua conta está autenticada, mas não foi possível carregar os registros.</p><div class="notice">'+E(cloud.error)+'</div><div class="row-actions">'+button("Tentar novamente","cloud-retry","","") +button("Sair","cloud-signout","secondary","")+'</div>';
 else html='<h2>Entrar na minha conta</h2><p class="muted">Use o e-mail e a senha definidos para a sua conta do Meu Concurso.</p><form id="cloud-login-form"><div id="login-error" class="form-error" role="alert">'+E(cloud.error)+'</div><div class="field"><label for="login-email">E-mail</label><input id="login-email" name="email" type="email" autocomplete="username" required placeholder="seu@email.com"></div><div class="field"><label for="login-password">Senha</label><input id="login-password" name="password" type="password" autocomplete="current-password" required placeholder="Sua senha"></div><button class="button full" type="submit" id="login-submit">Entrar</button></form><p class="small muted login-note">Não é necessário ter conta no ChatGPT. O acesso é feito pela conta criada no Supabase.</p>';
 app.innerHTML=base+html+'</div></section></div>';
 const f=document.getElementById("cloud-login-form");
 if(f)f.onsubmit=async ev=>{ev.preventDefault();const b=document.getElementById("login-submit");b.disabled=true;b.textContent="Entrando…";const v=new FormData(f);try{if(!cloud.client)throw Error("Falha ao carregar o serviço de autenticação. Recarregue a página.");const r=await cloud.client.auth.signInWithPassword({email:String(v.get("email")).trim(),password:String(v.get("password"))});if(r.error)throw r.error;await acceptSession(r.data.session)}catch(e){const el=document.getElementById("login-error");if(el)el.textContent=cloudError(e);b.disabled=false;b.textContent="Entrar"}};
}
function cacheKey(){return "mc-cloud-v1:"+cloud.user?.id}
function readCache(){try{const v=JSON.parse(localStorage.getItem(cacheKey())||"null");if(!v)return null;return {revision:checkedNumber(v.revision),dirty:!!v.dirty,state:normalizeState(v.state),baseline:normalizeState(v.baseline||v.state)}}catch{return null}}
function cacheState(){if(!cloud.user)return false;try{localStorage.setItem(cacheKey(),JSON.stringify({revision:cloud.revision,dirty:cloud.dirty,state:data,baseline:cloud.baseline}));cloud.cacheError=false;return true}catch{cloud.cacheError=true;return false}}
async function remoteRow(){const r=await cloud.client.from(CLOUD_TABLE).select("state,revision").eq("user_id",cloud.user.id).maybeSingle();if(r.error)throw r.error;return r.data?{state:normalizeState(r.data.state),revision:checkedNumber(r.data.revision)}:null}
async function acceptSession(session){
 if(!session?.user){
  cloud.generation++;clearTimeout(cloud.timer);cloud.user=null;cloud.ready=false;cloud.loading=false;cloud.error="";cloud.conflict=null;cloud.dirty=false;cloud.busy=false;cloud.pullBusy=false;data=emptyState();view={id:null,tab:"overview",subject:null,week:monday(),filter:"all"};if(dialog.open)dialog.close();render();return;
 }
 if(cloud.user?.id===session.user.id&&(cloud.ready||cloud.loading))return;
 cloud.generation++;cloud.user=session.user;cloud.ready=false;cloud.loading=false;cloud.error="";cloud.conflict=null;cloud.dirty=false;cloud.busy=false;cloud.pullBusy=false;data=emptyState();view={id:null,tab:"overview",subject:null,week:monday(),filter:"all"};
 await loadAccount();
}
async function startCloud(){
 if(!window.supabase){cloud.loading=false;cloud.error="O serviço de autenticação não carregou. Recarregue a página com conexão à internet.";render();return}
 cloud.client=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:"meu-concurso-auth-v1"}});
 render();
 cloud.client.auth.onAuthStateChange((event,session)=>{if(event==="INITIAL_SESSION")return;setTimeout(()=>acceptSession(session),0)});
 try{const r=await cloud.client.auth.getSession();if(r.error)throw r.error;cloud.loading=false;await acceptSession(r.data.session)}catch(e){cloud.loading=false;cloud.error=cloudError(e);render()}
 setInterval(()=>{if(cloud.ready&&document.visibilityState==="visible"&&!dialog.open)syncNow(false)},30000);
 window.addEventListener("online",()=>syncNow(false));
 window.addEventListener("focus",()=>{if(!dialog.open)syncNow(false)});
}
async function loadAccount(){
 if(!cloud.user)return;const generation=cloud.generation,id=cloud.user.id;
 cloud.loading=true;cloud.ready=false;cloud.error="";render();
 try{
  let row=await remoteRow();
  if(generation!==cloud.generation)return;
  if(!row){
   const first=await cloud.client.from(CLOUD_TABLE).insert({user_id:id,state:emptyState(),revision:0}).select("state,revision").maybeSingle();
   if(first.error&&first.error.code!=="23505")throw first.error;
   row=first.data?{state:normalizeState(first.data.state),revision:checkedNumber(first.data.revision)}:await remoteRow();
   if(!row)throw Error("Não foi possível criar os registros da sua conta.");
  }
  if(generation!==cloud.generation)return;
  const draft=readCache();cloud.conflict=null;
  cloud.revision=row.revision;cloud.baseline=copyState(row.state);data=copyState(row.state);cloud.dirty=false;
  if(draft?.dirty&&!equalState(draft.state,row.state)){
   data=copyState(draft.state);cloud.dirty=true;
   if(draft.revision!==row.revision){cloud.revision=draft.revision;cloud.baseline=copyState(draft.baseline);cloud.conflict=row}
  }
  cloud.ready=true;cloud.loading=false;
  cacheState();statusCloud(cloud.conflict?"Conflito: revise as duas versões":cloud.dirty?"Alterações locais pendentes":"Sincronizado na nuvem");render();
  if(cloud.dirty&&!cloud.conflict)flushCloud();
 }catch(e){
  if(generation!==cloud.generation)return;
  const draft=readCache();
  if(draft&&/fetch|network|internet/i.test(cloudError(e))){
   data=draft.state;cloud.baseline=draft.baseline;cloud.revision=draft.revision;cloud.dirty=draft.dirty;cloud.ready=true;cloud.loading=false;statusCloud("Sem conexão · cópia deste dispositivo");render()
  }else{cloud.loading=false;cloud.ready=false;cloud.error=cloudError(e);render()}
 }
}
function queueCloudSave(){
 if(!cloud.ready||!cloud.user)return false;
 cloud.dirty=true;
 const saved=cacheState();
 statusCloud(cloud.conflict?"Conflito: revise as duas versões":saved?"Salvando na nuvem…":"Salvando · cópia local indisponível");
 clearTimeout(cloud.timer);cloud.timer=setTimeout(flushCloud,250);
 return true;
}
function pathSet(st){return new Set(st.contests.flatMap(c=>[c.pdf?.path,...c.lists.flatMap(l=>(l.attachments||[]).map(x=>x.path))]).filter(Boolean))}
async function removeRetiredPdfs(oldState,newState){
 const keep=pathSet(newState);const currentPaths=pathSet(data);const gone=[...pathSet(oldState)].filter(p=>!keep.has(p)&&!currentPaths.has(p));
 if(!gone.length)return;
 try{const r=await cloud.client.storage.from(PDF_BUCKET).remove(gone);if(r.error)console.warn("Não foi possível remover arquivo anterior",r.error.message)}catch{}
}
async function flushCloud(){
 if(!cloud.ready||!cloud.user||!cloud.dirty||cloud.busy||cloud.conflict)return false;
 const generation=cloud.generation,id=cloud.user.id;cloud.busy=true;
 let completed=false;
 try{
  const snap=normalizeState(data),previous=copyState(cloud.baseline),expected=cloud.revision;
  statusCloud("Sincronizando…");
  const r=await cloud.client.from(CLOUD_TABLE).update({state:snap,revision:expected+1,updated_at:new Date().toISOString()}).eq("user_id",id).eq("revision",expected).select("state,revision").maybeSingle();
  if(generation!==cloud.generation)return false;
  if(r.error)throw r.error;
  let row=r.data?{state:normalizeState(r.data.state),revision:checkedNumber(r.data.revision)}:await remoteRow();
  if(generation!==cloud.generation)return false;
  if(!row)throw Error("Registro da conta não encontrado.");
  if(!r.data&&!equalState(row.state,snap)){
   // Não substitui silenciosamente alterações de outro dispositivo.
   cloud.conflict=row;statusCloud("Conflito: revise as duas versões");cacheState();msg("Outro dispositivo alterou seus dados. Resolva o conflito no menu.");return false;
  }
  cloud.revision=row.revision;cloud.baseline=copyState(row.state);cloud.dirty=!equalState(normalizeState(data),row.state);cacheState();statusCloud(cloud.dirty?"Alterações pendentes":"Sincronizado na nuvem");
  completed=true;
  await removeRetiredPdfs(previous,row.state);
  return !cloud.dirty;
 }catch(e){if(generation===cloud.generation){statusCloud(cloud.cacheError?"Não salvo — mantenha a página aberta":"Pendente: "+cloudError(e));cacheState()}return false}
 finally{if(generation===cloud.generation){cloud.busy=false;if(completed&&cloud.dirty&&!cloud.conflict){clearTimeout(cloud.timer);cloud.timer=setTimeout(flushCloud,100)}}}
}
async function syncNow(manual=true){
 if(!cloud.ready||!cloud.user)return;
 if(cloud.conflict){if(manual)resolveConflictDialog();return}
 if(cloud.dirty){await flushCloud();if(manual&&!cloud.dirty)msg("Dados sincronizados.");return}
 if(cloud.busy||cloud.pullBusy)return;
 cloud.pullBusy=true;const generation=cloud.generation;
 try{const row=await remoteRow();if(generation!==cloud.generation||cloud.dirty)return;if(!row)throw Error("Dados não encontrados.");if(row.revision!==cloud.revision){if(dialog.open){statusCloud("Há dados novos na nuvem");return}data=copyState(row.state);cloud.revision=row.revision;cloud.baseline=copyState(row.state);cacheState();statusCloud("Sincronizado na nuvem");render()}else statusCloud("Sincronizado na nuvem");if(manual)msg("Dados sincronizados.")}
 catch(e){if(generation===cloud.generation)statusCloud("Sem conexão: "+cloudError(e))}
 finally{if(generation===cloud.generation)cloud.pullBusy=false}
}
function jsonBackup(st){
 const blob=new Blob([JSON.stringify({format:"meu-concurso-dados-v1",state:st},null,2)],{type:"application/json"});const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="meu-concurso-dados-"+today()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)
}
function resolveConflictDialog(){
 if(!cloud.conflict){msg("Não há conflito pendente.");return}
 openModal("Dados alterados em outro dispositivo",'<p>Este dispositivo tem alterações pendentes, mas outra sessão atualizou seus registros na nuvem. Escolha qual versão deseja manter. A versão descartada será baixada como uma cópia dos registros (sem os PDFs) para evitar perda silenciosa.</p><div class="field" style="margin-top:15px"><label for="f-resolution">Versão a manter</label><select name="resolution" id="f-resolution" required><option value="">Escolher versão</option><option value="remote">Manter versão da nuvem</option><option value="local">Manter alterações deste dispositivo</option></select></div>',async f=>{
  if(!f.resolution)throw Error("Escolha uma versão.");
  const row=await remoteRow();if(!row)throw Error("Não foi possível obter a versão da nuvem.");
  if(f.resolution==="remote"){jsonBackup(data);data=copyState(row.state);cloud.dirty=false;cloud.revision=row.revision;cloud.baseline=copyState(row.state);cloud.conflict=null;cacheState();statusCloud("Sincronizado na nuvem");render();msg("Versão da nuvem carregada.")}
  else{jsonBackup(row.state);cloud.revision=row.revision;cloud.baseline=copyState(row.state);cloud.conflict=null;cloud.dirty=true;cacheState();statusCloud("Salvando alterações…");await flushCloud();render()}
 },"Confirmar escolha")
}
async function cloudSignOut(){
 if(!cloud.client)return;
 if(cloud.dirty&&!cloud.conflict)await flushCloud();
 if(cloud.dirty||cloud.busy){
  openModal("Alterações ainda não sincronizadas",'<p>Se sair agora, as alterações pendentes ficarão somente neste navegador até você entrar novamente e sincronizar. Não limpe os dados deste navegador.</p>',async()=>{if(!cacheState())throw Error("Não foi possível guardar a cópia local. Sincronize antes de sair.");const r=await cloud.client.auth.signOut({scope:"local"});if(r.error)throw r.error;await acceptSession(null)},"Sair mesmo assim");
  return
 }
 const r=await cloud.client.auth.signOut({scope:"local"});if(r.error)throw r.error;await acceptSession(null)
}
async function attachPdf(c,f){
 if(!f||!f.size)return false;
 if(f.size>50000000)throw Error("O edital não pode ultrapassar 50 MB no plano gratuito.");
 if(f.type!=="application/pdf"&&!f.name.toLowerCase().endsWith(".pdf"))throw Error("Selecione um arquivo PDF.");
 const head=new Uint8Array(await f.slice(0,5).arrayBuffer());if(String.fromCharCode(...head)!=="%PDF-")throw Error("O arquivo selecionado não parece ser um PDF válido.");
 if(!cloud.user||!cloud.ready)throw Error("Entre na conta antes de anexar o edital.");
 const path=cloud.user.id+"/"+checkedId(c.id)+"/"+uid()+".pdf";
 const r=await cloud.client.storage.from(PDF_BUCKET).upload(path,f,{contentType:"application/pdf",upsert:false,cacheControl:"3600"});
 if(r.error)throw Error(cloudError(r.error));
 c.pdf={name:f.name,size:f.size,path};return true
}
async function getCloudPdf(pdf){
 if(!pdf?.path||!cloud.user||!pdf.path.startsWith(cloud.user.id+"/"))throw Error("O arquivo não está disponível para esta conta.");
 const r=await cloud.client.storage.from(PDF_BUCKET).download(pdf.path);if(r.error)throw Error(cloudError(r.error));return r.data
}

async function uploadExercisePdf(c,f,kind){
 if(!f||!f.size||f.size>50000000)throw Error("Selecione um PDF de até 50 MB.");
 if(!f.name.toLowerCase().endsWith(".pdf")&&f.type!=="application/pdf")throw Error("Selecione um PDF.");
 const head=new Uint8Array(await f.slice(0,5).arrayBuffer());if(String.fromCharCode(...head)!=="%PDF-")throw Error("O arquivo não parece ser um PDF válido.");
 if(!cloud.user||!cloud.ready)throw Error("Entre na conta para anexar arquivos.");
 const id=uid(),path=cloud.user.id+"/"+checkedId(c.id)+"/"+id+".pdf";
 const r=await cloud.client.storage.from(PDF_BUCKET).upload(path,f,{contentType:"application/pdf",upsert:false,cacheControl:"3600"});if(r.error)throw Error(cloudError(r.error));
 return {id,path,name:f.name.slice(0,500),size:f.size,kind};
}
