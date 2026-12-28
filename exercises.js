"use strict";
// Lists share the existing contest state and private PDF bucket.
const exerciseStatuses = [["pending","Não iniciada"],["progress","Em andamento"],["done","Concluída"]];
const errorCategories = ["Falta de conhecimento","Confusão entre conceitos","Esquecimento do conteúdo","Interpretação incorreta do enunciado","Falta de atenção","Chute","Falta de tempo","Outro"];
const statusOf=l=>l.status||((l.a||l.e||l.b)?"done":"pending");
const topicOf=(c,l)=>subject(c,l.subjectId)?.topics.find(t=>t.id===l.topicId)||(!l.topicId?subject(c,l.subjectId)?.topics.find(t=>t.name===l.topic):null);
const listScope=(c,l)=>topicOf(c,l)?.name||l.topic||"Geral da matéria";
const currentScore=l=>scores([{a:l.a,e:l.e,b:l.b}]);
const totals=(sc)=>'<div class="exercise-totals"><div class="score-box"><div class="small muted">Acertos Totais</div><div class="value green">'+sc.a+'</div></div><div class="score-box"><div class="small muted">Erros Totais</div><div class="value red">'+sc.e+'</div></div></div>';
function exerciseFilter(c,l){
 const scope=view.topicFilter||"all";
 if(view.filter!=="all"&&l.subjectId!==view.filter)return false;
 return scope==="all"|| (scope==="general"?!topicOf(c,l)&&!l.topic:topicOf(c,l)?.id===scope);
}
function exercises(c){
 const ls=c.lists.filter(l=>exerciseFilter(c,l)).sort((a,b)=>b.date.localeCompare(a.date));
 const chosen=subject(c,view.filter), scope=view.topicFilter||"all";
 const filter='<div class="filterline"><select aria-label="Filtrar por matéria" id="filter-exercises"><option value="all">Todas as matérias</option>'+subjectsOpts(c,view.filter)+'</select>'+(chosen?'<select aria-label="Filtrar por assunto" id="filter-topics">'+opts([["all","Todos os assuntos"],["general","Exercícios gerais"],...chosen.topics.map(t=>[t.id,t.name])],scope)+'</select>':"")+'</div>';
 const groups=[];
 for(const l of ls){const key=l.subjectId+"|"+(topicOf(c,l)?.id||l.topic||"general");let group=groups.find(g=>g.key===key);if(!group){group={key,title:subName(c,l.subjectId)+" · "+listScope(c,l),lists:[]};groups.push(group)}group.lists.push(l)}
 return '<section class="panel"><div class="panel-head"><h2>Desempenho</h2>'+filter+'</div>'+totals(scores(ls))+'</section><div class="section-head"><h2>Listas de exercícios</h2>'+button("Nova lista","new-list","","plus")+'</div>'+
 (groups.length?groups.map(g=>'<section class="exercise-group"><h3 class="exercise-group-title">'+E(g.title)+'</h3>'+g.lists.map(l=>exerciseCard(c,l)).join("")+'</section>').join(""):'<section class="panel">'+empty("Nenhuma lista de exercícios","Adicione uma lista nesta matéria ou assunto.","list",button("Criar lista","new-list","secondary","plus"))+'</section>');
}
function exerciseCard(c,l){
 const sc=currentScore(l),status=exerciseStatuses.find(x=>x[0]===statusOf(l))?.[1]||"Não iniciada",remaining=l.total==null?null:Math.max(0,l.total-sc.total);
 const dataId='data-id="'+l.id+'"';
 const attachments=[...(l.attachments||[]),...(l.links||[])];
 const showFiles=(kind)=>attachments.filter(x=>x.kind===kind).map(x=>attachmentRow(l,x)).join("");
 const history=l.attempts||[];
 return '<section class="exercise-list"><div class="exercise-header"><div class="grow"><h3>'+E(l.name)+'</h3><p class="small muted">'+formatDate(l.date)+' · '+E(status)+'</p><div class="exercise-counts"><strong class="green">'+l.a+' acertos</strong><strong class="red">'+l.e+' erros</strong><span>'+l.b+' em branco</span>'+(remaining==null?"":'<span>'+remaining+' pendentes</span>')+'</div></div><div class="row-actions">'+ib("edit","edit-list","Editar lista",dataId)+ib("trash","delete-list","Excluir lista",dataId,"delete")+'</div></div><div class="exercise-notes">'+
 '<div class="exercise-result"><span>Questões registradas: <b>'+sc.total+(l.total!=null?" / "+l.total:"")+'</b></span><span>Aproveitamento: <b>'+(sc.answered?percent(sc.pct):"—")+'</b></span>'+(l.penalty?'<span>Pontuação líquida: <b>'+E(new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2}).format(l.a-l.e*l.penalty))+'</b></span>':"")+'</div>'+
 (l.notes?'<p class="small exercise-observation">'+E(l.notes)+'</p>':"")+
 '<div class="panel-head"><h3>Materiais</h3>'+button("Anexar material","list-attachments","secondary sm","upload",dataId)+'</div>'+
 (attachments.some(x=>x.kind==="exercise")?showFiles("exercise"):'<p class="small muted">Nenhum arquivo ou link anexado.</p>')+
 (attachments.some(x=>x.kind==="answer")?'<details class="exercise-details"><summary>Gabarito</summary>'+showFiles("answer")+'</details>':"")+
 '<div class="exercise-divider"><div class="panel-head"><h3>Histórico de tentativas</h3>'+button("Nova tentativa","new-attempt","secondary sm","plus",dataId)+'</div>'+
 (history.length?history.map((h,i)=>'<div class="attempt-row"><span>Tentativa '+(i+1)+' · '+formatDate(h.date)+'</span><span class="green">'+h.a+' acertos</span><span class="red">'+h.e+' erros</span><span>'+h.b+' em branco</span></div>').join(""):'<p class="small muted">Nenhuma tentativa anterior.</p>')+'</div>'+
 '<div class="exercise-divider"><div class="panel-head"><h3>Caderno de erros <span class="muted small">('+(l.errors||[]).length+')</span></h3>'+button("Registrar erro","new-error","secondary sm","plus",dataId)+'</div>'+
 ((l.errors||[]).length?l.errors.map(e=>'<div class="error-row"><div class="grow"><h4>'+(e.question?'Questão '+E(e.question)+' · ':"")+E(e.topic)+'</h4><p><strong>Motivo:</strong> '+E(e.reason||e.category)+(e.category&&e.reason!==e.category?' · '+E(e.category):"")+'</p>'+(e.description?'<p><strong>Observação:</strong> '+E(e.description)+'</p>':"")+(e.redone?'<span class="chip green">Refeita</span>':"")+'</div><div class="row-actions">'+ib("edit","edit-error","Editar erro",dataId+' data-error="'+e.id+'"',"plain")+ib("trash","delete-error","Excluir erro",dataId+' data-error="'+e.id+'"',"plain delete")+'</div></div>').join(""):'<p class="small muted">Nenhum erro detalhado registrado.</p>')+'</div></div></section>';
}
function attachmentRow(l,x){
 const attrs='data-id="'+l.id+'" data-attachment="'+x.id+'"';
 return '<div class="file-row exercise-file"><span class="metric-icon">'+icon("file")+'</span><div class="grow"><strong>'+E(x.name)+'</strong><p class="tiny muted">'+(x.url?"Link externo":"PDF · "+Math.ceil(x.size/1024)+" KB")+'</p></div><div class="row-actions">'+(x.url?'<a class="button ghost sm" href="'+E(safeStoredLink(x.url))+'" target="_blank" rel="noopener noreferrer">Abrir</a>':button("Visualizar","open-attachment","ghost sm","",attrs)+ib("download","download-attachment","Baixar PDF",attrs))+ib("edit","rename-attachment","Renomear",attrs)+ib("trash","remove-attachment","Remover",attrs,"delete")+'</div></div>';
}
function topicOptions(c,subjectId,selected="",legacy=""){
 const s=subject(c,subjectId),arr=[["","Geral da matéria"],...(s?.topics||[]).map(t=>[t.id,t.name])];
 if(legacy&&!arr.some(x=>x[1]===legacy)&&!selected){arr.push(["legacy",legacy+" (assunto anterior)"]);selected="legacy"}
 return opts(arr,selected);
}
function countsFields(l){return '<div class="form-grid three">'+field("Acertos","a",l?.a??0,"number",'min="0" step="1" required')+field("Erros","e",l?.e??0,"number",'min="0" step="1" required')+field("Em branco","b",l?.b??0,"number",'min="0" step="1" required')+'</div>'}
function readCounts(f,total){const a=number(f.a,"acertos"),e=number(f.e,"erros"),b=number(f.b,"em branco");if(total!=null&&a+e+b>total)throw Error("A soma de acertos, erros e questões em branco supera o total da lista.");return {a,e,b}}
function listForm(c,l=null){
 if(!ensureSubjects(c))return;
 const sid=l?.subjectId||(subject(c,view.filter)?view.filter:c.subjects[0].id);
 const selected=l?(topicOf(c,l)?.id||""):((view.topicFilter||"").match(/^(all|general)$/)?"":view.topicFilter||"");
 openModal(l?"Editar lista":"Nova lista de exercícios",
 field("Nome da lista","name",l?.name||"","text",'required maxlength="180"')+
 selectField("Matéria","subjectId",subjectsOpts(c,sid),"required")+
 selectField("Assunto","topicId",topicOptions(c,sid,selected,l?.topic||""))+
 selectField("Status","status",opts(exerciseStatuses,statusOf(l||{})))+
 field("Data","date",l?.date||today(),"date","required")+
 field("Quantidade de questões (opcional)","total",l?.total??"","number",'min="0" step="1"')+
 countsFields(l)+field("Penalidade por erro (opcional)","penalty",l?.penalty??0,"number",'min="0" max="10" step="0.01"',"0 para sem penalidade. Use 1 se cada erro anular um acerto.")+
 textarea("Observações (opcional)","notes",l?.notes||"","Banca, ano, dificuldade…")+
 (!l?attachmentFields():""),
 async (f,form)=>{
  const name=requireText(f.name,"o nome da lista"),s=subject(c,f.subjectId);if(!s)throw Error("Selecione uma matéria.");
  const t=s.topics.find(x=>x.id===f.topicId),total=f.total===""?null:number(f.total,"quantidade de questões"),count=readCounts(f,total),penalty=checkedPenalty(f.penalty||0);
  const obj=l||{id:uid(),errors:[],attempts:[],attachments:[],links:[]};
  if(!l)await addMaterials(c,obj,form);
  Object.assign(obj,{name,subjectId:s.id,topicId:t?.id||"",topic:t?.name||(f.topicId==="legacy"?l?.topic||"":""),status:f.status,date:f.date,total,penalty,notes:String(f.notes||"").trim(),...count});
  if(!l)c.lists.push(obj);update(l?"Lista atualizada.":"Lista adicionada.");
 },l?"Salvar alterações":"Adicionar lista");
 $("#f-subjectId").addEventListener("change",ev=>{$("#f-topicId").innerHTML=topicOptions(c,ev.target.value)});
}
function attachmentFields(){return '<div class="field"><label for="f-exerciseFiles">Listas em PDF</label><input id="f-exerciseFiles" name="exerciseFiles" type="file" accept=".pdf,application/pdf" multiple></div><div class="field"><label for="f-answerFiles">Gabaritos em PDF</label><input id="f-answerFiles" name="answerFiles" type="file" accept=".pdf,application/pdf" multiple></div>'+textarea("Links de exercícios (opcional)","exerciseLinks","","https://…","Um link por linha.")+textarea("Links de gabarito (opcional)","answerLinks","","https://…","Um link por linha.")}
async function addMaterials(c,l,form){
 const fd=new FormData(form),pending=[],links=[],files=[];
 for(const [k,kind] of [["exerciseLinks","exercise"],["answerLinks","answer"]]){for(const line of String(fd.get(k)||"").split(/\n+/).map(x=>x.trim()).filter(Boolean)){const url=safeUrl(line);links.push({id:uid(),name:new URL(url).hostname,url,kind})}}
 for(const [k,kind] of [["exerciseFiles","exercise"],["answerFiles","answer"]]){for(const f of fd.getAll(k).filter(x=>x.size)){if(f.size>50000000||String.fromCharCode(...new Uint8Array(await f.slice(0,5).arrayBuffer()))!=="%PDF-")throw Error("Selecione somente PDFs de até 50 MB.");files.push([f,kind])}}
 try{for(const [f,kind] of files)pending.push(await uploadExercisePdf(c,f,kind))}
 catch(e){if(pending.length){try{await cloud.client.storage.from(PDF_BUCKET).remove(pending.map(x=>x.path))}catch{}}throw e}
 l.attachments=[...(l.attachments||[]),...pending];l.links=[...(l.links||[]),...links];
}
function attachmentForm(c,l){openModal("Anexar material — "+l.name,attachmentFields(),async(f,form)=>{await addMaterials(c,l,form);update("Materiais salvos.")},"Anexar")}
function findAttachment(l,id){return [...(l.attachments||[]),...(l.links||[])].find(x=>x.id===id)}
async function openExerciseAttachment(l,id,download){
 const x=findAttachment(l,id);if(!x?.path)throw Error("Arquivo indisponível.");
 const w=download?null:window.open("about:blank","_blank");if(!download&&!w)throw Error("Permita pop-ups ou use o botão Baixar.");
 if(w)w.opener=null;
 try{const blob=await getCloudPdf(x);const url=URL.createObjectURL(new Blob([blob],{type:"application/pdf"}));if(download){const a=document.createElement("a");a.href=url;a.download=x.name.toLowerCase().endsWith(".pdf")?x.name:x.name+".pdf";a.click()}else w.location.href=url;setTimeout(()=>URL.revokeObjectURL(url),download?3000:600000)}
 catch(e){if(w)w.close();throw e}
}
function renameAttachment(c,l,id){const x=findAttachment(l,id);if(!x)return;openModal("Renomear material",field("Nome","name",x.name,"text",'required maxlength="500"'),f=>{x.name=requireText(f.name,"o nome");update("Material renomeado.")})}
function removeAttachment(c,l,id){confirmModal("Remover material","O arquivo ou link será removido desta lista após a sincronização.",()=>{l.attachments=(l.attachments||[]).filter(x=>x.id!==id);l.links=(l.links||[]).filter(x=>x.id!==id);update("Material removido.")})}
function attemptForm(c,l){openModal("Nova tentativa — "+l.name,field("Data","date",today(),"date","required")+countsFields(null)+'<p class="small muted">A tentativa atual será preservada no histórico. Os totais somam todas as tentativas registradas.</p>',f=>{
 const count=readCounts(f,l.total??null);if(l.a||l.e||l.b){l.attempts=[...(l.attempts||[]),{id:uid(),date:l.date,a:l.a,e:l.e,b:l.b}]}
 Object.assign(l,{...count,date:f.date,status:l.total!=null&&count.a+count.e+count.b<l.total?"progress":"done"});update("Tentativa registrada.")
 },"Registrar tentativa")}
function errorForm(c,l,r=null){
 openModal(r?"Editar erro":"Registrar erro — "+l.name,
 selectField("Matéria","subjectId",subjectsOpts(c,r?.subjectId||l.subjectId),"required")+
 field("Assunto","topic",r?.topic||l.topic||"","text",'required maxlength="300"')+
 field("Número da questão (opcional)","question",r?.question||"","text",'maxlength="80"')+
 selectField("Categoria (opcional)","category",opts([["","Selecionar"],...errorCategories.map(x=>[x,x])],r?.category||""))+
 textarea("Motivo do erro","reason",r?.reason||"","Ex.: Confundi conceitos.","","required")+
 textarea("Outra descrição (opcional)","description",r?.description||"","Observação ou resolução")+
 '<label class="check-label"><input type="checkbox" name="redone" '+(r?.redone?"checked":"")+'> Questão refeita</label>',
 f=>{const obj=r||{id:uid()};Object.assign(obj,{subjectId:f.subjectId,topic:requireText(f.topic,"o assunto"),question:String(f.question||"").trim(),category:f.category,reason:requireText(f.reason,"o motivo do erro"),description:String(f.description||"").trim(),redone:!!f.redone});if(!r)l.errors.push(obj);update(r?"Erro atualizado.":"Erro registrado.")});
}
