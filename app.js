const $=s=>document.querySelector(s), main=$('main'), box=$('dialog')
const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,t,c='',n='')=>`<button class="${c}" data-a="${a}" data-n="${n}">${t}</button>`
const tags={wait:'Ожидает',work:'Подготовка',ready:'В очереди',oral:'Отвечает',done:'Оценён'}
const modes={hold:'Выдача приостановлена',open:'Выдача открыта',closed:'Экзамен закрыт'}
let key=sessionStorage.keyExam||'', state, offset=0, dirty=false, revision, busy=false, editAt=0, warning, conflict=false
function warn(t){if(box.open){
 let msg=box.querySelector('[role=alert]')
 if(!msg){msg=document.createElement('p');msg.setAttribute('role','alert');box.prepend(msg)}
 msg.textContent=t;msg.scrollIntoView({block:'nearest'});return}$('aside').hidden=false;$('aside').textContent=t;clearTimeout(warning);warning=setTimeout(()=>$('aside').hidden=true,5500)}
function login(){
 main.innerHTML=`<section class="login"><div class="art"><div class="fan"><div class="card"></div><div class="card"></div><div class="card"></div></div><small>ДИСТАНЦИОННЫЙ ЭКЗАМЕН</small><h1>Виртуальная аудитория</h1><p>Пройдите квест «Вектор» или выберите билет и подготовьтесь к защите.</p></div>
 <form id="login"><small>КАФЕДРА &nbsp; / &nbsp; ВХОД</small><h1>Войти в кабинет</h1><p>Студенту нужен личный код от преподавателя. Для управления экзаменом введите ключ преподавателя.</p><label>Код или ключ<input required type="password" name="code" autocomplete="off" placeholder="Введите код доступа"></label><button class="primary">Войти →</button></form></section>`
}
let awaiting=null
function monitoring(){return (state?.me?.phased||state?.me?.fixed) && state.me.status==='work'}
function paused(){return monitoring() && (awaiting || state.me.blocked)}
function shield(){
 const cover=$('#guard')
 main.inert=!!paused()
 cover.hidden=!main.inert
 if(main.inert){
  if(box.open)box.close()
  $('#guardState').textContent=awaiting?'Передаём событие. При отсутствии сети оставьте страницу открытой.':'Событие принято. Дождитесь разрешения преподавателя.'
  $('#guardTime').innerHTML='Осталось на этапе '+timer(state.me.limit||state.me.end)
  clock()
 }
}
function remember(){
 try{if(awaiting)sessionStorage.focusEvent=JSON.stringify({...awaiting,exam:state.id,seat:state.me.variant})
 else delete sessionStorage.focusEvent}catch{}
}
function leave(why){
 if(!monitoring()||paused())return
 awaiting={why,token:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
 remember();shield()
 if(busy)fetch('https://yzgbatzafodhwjjjkjne.supabase.co/functions/v1/kafedra-api',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json','X-Key':key},body:JSON.stringify({a:'away',...awaiting})}).catch(()=>{})
 run('away',awaiting)
}
window.addEventListener('blur',()=>leave('blur'))
window.addEventListener('pagehide',()=>leave('pagehide'))
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave('hidden')})
function syncGuard(a,first){
 if(!state.me?.phased&&!state.me?.fixed)return
 if(first){
  try{const item=JSON.parse(sessionStorage.focusEvent||'null')
   if(item?.exam===state.id&&item.seat===state.me.variant)awaiting=item
  }catch{}
 }
 if(a==='away'||!monitoring()||state.me.blocked){awaiting=null;remember()}
 shield()
 if(monitoring()&&(first||a==='draw')&&(document.hidden||!document.hasFocus()))leave(document.hidden?'hidden':'blur')
}
function historyView(x){
 const date=t=>new Date(t*1000).toLocaleString('ru-RU')
 return (x.alerts||[]).map(z=>'<p>'+date(z.at)+' · этап '+z.stage+' · '+({blur:'Окно потеряло фокус',hidden:'Страница скрыта',pagehide:'Уход со страницы'})[z.why]+'<br>'+(z.resume?'Снято '+date(z.resume):'Без снятия')+'</p>').join('')
}
async function run(a='state',data={}){
 if(paused()&&!['state','away'].includes(a))return
 if(a==='away'&&(!awaiting||data.token!==awaiting.token))return
 if(busy){if(a!='state'||data.id)setTimeout(()=>run(a,a==='submit'?{...data,rev:revision}:data),180);return}
 if(state?.quest&&['submit','lock','draft','unlock','hint'].includes(a))data.rev=revision
 busy=true
 try{
 let r
 for(let attempt=0;;attempt++){
 try{
 r=await fetch('https://yzgbatzafodhwjjjkjne.supabase.co/functions/v1/kafedra-api',{method:'POST',keepalive:a==='away',headers:{'Content-Type':'application/json','X-Key':key},body:JSON.stringify({a,id:state?.id,...data}),...(typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(a==='state'?12000:30000)}:{})})
 if(!r.ok){
 const detail=await r.json().catch(()=>({}))
 const ex=Error(detail.error||'Ошибка сервера HTTP '+r.status)
 ex.transient=[408,429,500,502,503,504].includes(r.status)
 throw ex
 }
 break
 }catch(ex){
 if(a!=='state'||attempt>=1||!(ex.transient||['TimeoutError','TypeError','AbortError'].includes(ex.name)))throw ex
 await new Promise(resolve=>setTimeout(resolve,500+Math.random()*800))
 }
 }
 if(['results','codes'].includes(a)){
 let l=document.createElement('a');l.href=URL.createObjectURL(workbook(await r.json(),a));l.download=(a==='codes'?'Коды':'Ведомость')+'.xlsx';l.click();setTimeout(()=>URL.revokeObjectURL(l.href),15000);return}
 let next=await r.json()
 offset=next.now-Date.now()/1000
 if(['save','submit','ping'].includes(a)&&next.me?.answer===data.answer&&$('#answer')?.value===data.answer)dirty=false
 if(next.me&&dirty&&next.me.status!=='work'){
   if($('#answer')?.value!==next.me.answer)modal('<h2>Время вышло</h2><p>Сдана последняя сохранённая версия. Скопируйте несохранённый текст для обсуждения с преподавателем.</p><textarea readonly>'+h($('#answer')?.value)+'</textarea>')
   dirty=false
 }
 if(next.me&&dirty&&a==='state'&&next.me.rev!==revision){conflict=true;warn('Ответ менялся в другом окне. Скопируйте текст и обновите страницу.')}
 if(!['state','save','draft','paste'].includes(a))box.close()
 sessionStorage.keyExam=key
 $('#exit').hidden=false
 $('#role').textContent=next.admin?'Преподаватель':next.me.name
 if(next.admin)teacher(next)
 else if(next.quest)play(next,a)
 else if(next.fixed&&next.me.ticket)fixedStudent(next)
 else student(next)
 const first=!state
 state=next;syncGuard(a,first);clock();showCallNotice(next)
 }catch(err){
 if(!state){key='';delete sessionStorage.keyExam;login()}
 warn(err.name==='TimeoutError'?'Сервер не ответил вовремя. Проверьте сохранение.':err instanceof TypeError&&/fetch|network|load failed/i.test(err.message)?'Запрос не прошёл. Проверьте соединение и сохранение ответа.':err.message)
 }finally{busy=false}
}
function modal(body){box.innerHTML='<div class="top"><small>КАФЕДРА</small>'+btn('close','Закрыть ×')+'</div>'+body;box.showModal()}
// Keep focus inside the exam. A real window blur must still lock input.
function ask(title,description,label,accept){
 if(paused()||box.open)return
 const prev=state.me
 modal('<h2 id="confirmTitle">'+h(title)+'</h2><p>'+h(description)+'</p><div class="actions">'+btn('close','Отмена')+'<button type="button" class="primary" id="acceptAction">'+h(label)+'</button></div>')
 const yes=$('#acceptAction')
 yes.onclick=()=>{
  if(!box.open||paused())return
  box.close()
  if(prev.status!==state.me.status||prev.stage!==state.me.stage){
   warn('Этап уже изменился. Проверьте текущий этап.');return
  }
  accept()
 }
}
function teacher(s){
 const list=s.people.map((x,n)=>({...x,n})),count=t=>list.filter(x=>x.status===t).length
 const rows=list.slice().sort((x,y)=>({oral:0,ready:1,work:2,wait:3,done:4}[x.status]-({oral:0,ready:1,work:2,wait:3,done:4}[y.status]))||x.queued-y.queued||x.n-y.n)
 const html=`<div class="top"><select id="select" aria-label="Экзамен">${s.exams.map(([i,t])=>`<option value="${i}" ${i===s.id?'selected':''}>${h(t)}</option>`).join('')}</select>${btn('newFixed','＋ Защита АС · 20 билетов','primary')}${btn('new','＋ Билеты')}${btn('newQuest','＋ Создать квест','primary')}</div>
 <section><small>${s.quest?'КВЕСТ • ВЕКТОР':'БИЛЕТЫ'} · ${modes[s.mode]} · ${s.minutes} МИН</small><h1>${h(s.title)}</h1><div class="actions">${s.mode!=='open'?btn('open','Открыть выдачу','primary'):btn('hold','Приостановить выдачу')}${s.mode!=='closed'?btn('closed','Завершить подготовку','danger'):''}${btn('codes','↓ Коды входа')}${btn('results','↓ Ведомость')}${s.quest?btn('rules','Правила и баллы'):btn('cards','Все билеты')}</div></section>
 <div class="stats">${[[s.quest?'Не начали':'Свободно билетов',s.deck.filter(Boolean).length],['Готовятся',count('work')],['В очереди',count('ready')],['Оценены',count('done')+' / '+list.length]].map(([t,n])=>`<article>${t}<strong>${n}</strong></article>`).join('')}</div>
 <section><div class="top"><h2>Студенты</h2><small>По очереди защиты</small></div><div class="scroll"><table><thead><tr><th>Студент</th><th>${s.quest?'Этапы · Баллы':'Билет'}</th><th>Осталось</th><th>Статус</th><th>Оценка</th><th>Управление</th></tr></thead><tbody>
 ${rows.map(x=>`<tr><td><em class="${s.now-x.seen<15?'on':''}"></em>${h(x.name)}${x.fio?'<br>'+h(x.fio):''}${x.alerts?.length?'<br><b class="focusFlag">'+(x.blocked&&x.status==='work'?'Ввод заблокирован':'Блокировки')+' · '+x.alerts.length+'</b>':''}</td><td>${s.quest?x.steps.filter(z=>z.locked).length+'/5 · '+(x.score+(x.manual||0))+(x.manual===null?'/80':'/100'):x.ticket||'—'}</td><td>${x.status==='work'?(x.phased?(x.stage<5?'Этап '+(x.stage+1):'Отчёт')+' · '+timer(x.limit):timer(x.end)):'—'}</td><td><span class="pill ${x.status}">${x.status==='wait'&&!x.allowed?'Выдача запрещена':tags[x.status]}</span></td><td>${x.grade||'—'}</td><td>${btn('detail',x.ticket?'Открыть':'Код входа','',x.n)} ${x.status==='wait'?btn('allow',x.allowed?'Запретить':'Разрешить','',x.n):x.status==='ready'&&!count('oral')?btn('call','Вызвать','primary',x.n):callButton(x.status,x.n)}</td></tr>`).join('')}</tbody></table></div><p>Зелёная точка означает, что кабинет связывался с сервером за последние 15 секунд.</p></section>`
 if(main.dataset.layout!==html){let left=$('.scroll')?.scrollLeft||0;main.innerHTML=html;main.dataset.layout=html;$('.scroll').scrollLeft=left}
 if(box.open&&$('#live')&&(s.id!==state?.id||!list[+$('#live').dataset.n]||list[+$('#live').dataset.n].code!==state.people[+$('#live').dataset.n]?.code||list[+$('#live').dataset.n].ticket!==state.people[+$('#live').dataset.n]?.ticket)){box.close();return}
 if(box.open&&$('#focusPanel')&&$('#live'))$('#focusPanel').innerHTML=focusPanel(list[+$('#live').dataset.n],+$('#live').dataset.n)
 if(box.open&&$('#live')){
 const x=list[+$('#live').dataset.n]
 if(s.fixed){if($('#live').dataset.rev!=x.rev){$('#live').innerHTML=paperReview(x,s.bank[x.ticket-1],true);$('#live').dataset.rev=x.rev}}
 else $('#live').textContent=x.answer||'Пока пусто'
 }
}
function detail(n){
 if(state.quest)return reviewQuest(n)
 let x=state.people[n],s=x.status
 modal(`<h2>${h(x.name)}</h2><p>Личный код</p><code>${x.code}</code>${!x.ticket?'':`
 <h3>Билет № ${x.ticket} · ${tags[s]}</h3>${state.fixed?`<div id="focusPanel">${focusPanel(x,n)}</div><div id="live" data-n="${n}" data-rev="${x.rev}">${paperReview(x,state.bank[x.ticket-1],true)}</div>`:`<pre>${h(state.cards[x.ticket-1])}</pre><h3>Ответ студента</h3><pre id="live" data-n="${n}">${h(x.answer)||'Пока пусто'}</pre>`}
 <div class="actions">${['work','ready'].includes(s)?btn('extend','Добавить 5 минут','',n):''}${s==='ready'?btn('call','Вызвать на защиту','primary',n):callButton(s,n)}</div>
 ${s!=='done'?`<label>Дополнительный вопрос для устного ответа<textarea id="extra" maxlength="2000">${h(x.extra)}</textarea></label>${btn('extra','Отправить вопрос','',n)}`:`<pre>${h(x.extra)}</pre>`}
 ${['oral','done'].includes(s)?'<h3>Выставить оценку</h3>'+['2','3','4','5'].map(g=>btn('grade',g,g===x.grade?'primary':'',n)).join(' '):''}`}`)
}
function create(game=false){
 modal(`<h2>${game==="fixed"?"Защита АС · до 20 участников":game?"Квест «Вектор»":"Новый экзамен"}</h2><form id="create" data-game="${game}"><label>Дисциплина и группа<input name="title" required maxlength="150"></label><label>Минут на подготовку<input type="number" name="minutes" min="1" max="360" value="${game==="fixed"?90:30}" required></label><label>Студенты, по одному в строке<textarea name="names" required placeholder="Иванов И.И.&#10;Петров П.П."></textarea></label>${game==='fixed'?'<p>20 фиксированных билетов. Пять открытых вопросов, сетевая лаборатория и обязательное ФИО. Контроль окна включён.</p>':game?'<p>Пять станций, учебный терминал и итоговый отчёт. Исходные данные формируются индивидуально.</p>':`<label>Билеты по порядку, разделитель — строка из трёх дефисов<textarea class="big" required name="cards" placeholder="Вопросы первого билета&#10;---&#10;Вопросы второго билета"></textarea></label>`}<p id="total"></p><button class="primary">Создать с закрытой выдачей</button></form>`)
}
function timer(t){return '<b data-end="'+t+'"></b>'}
function clock(){document.querySelectorAll('[data-end]').forEach(el=>{let t=Math.max(0,Math.ceil(el.dataset.end-Date.now()/1000-offset));el.textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0')})}
function student(s){
 let p=s.me, t=p.status,work=t==='work',can=p.allowed&&s.mode==='open'
 if(t==='wait'){
 let layout=JSON.stringify([s.slots,s.mode,p.allowed])
 if(main.dataset.layout===layout)return
 main.dataset.layout=layout
 main.innerHTML=`<div class="top"><small>${h(s.title)}</small><b>${s.minutes} мин на подготовку</b></div><section class="board"><small>ЭКЗАМЕНАЦИОННЫЙ СТОЛ</small><h1>${can?'Выберите билет':s.mode==='closed'?'Экзамен закрыт':'Ожидайте начала'}</h1><p>${can?'После подтверждения запустится таймер. Заменить билет нельзя.':'Билеты станут доступны с разрешения преподавателя.'}</p>${s.fixed?'<p>Пять развёрнутых ответов и сборка сети. Укажите ФИО перед сдачей. Смена окна блокирует ввод до разрешения преподавателя. Время продолжает идти. Регистрируются уход со страницы и вставки текста.</p>':''}<div class="deck">${s.slots.map((v,i)=>v?`<button aria-label="Выбрать карту ${i+1}" data-a="draw" data-n="${i}" class="card" ${can?'':'disabled'}></button>`:'').join('')}</div></section>`
 return}
 if(!work||!$('#answer')){
 main.innerHTML=`<div class="top"><small>${h(s.title)}</small><b>${tags[t]}</b></div><section class="paper ${state?.me?.status==='wait'?'reveal':''}">
 <div class="top"><h1>Билет № ${p.ticket}</h1><strong id="timer"></strong></div>
 ${work?'':`<h2 class="notice">${t==='ready'?'Ответ принят · Ваше место в очереди — '+s.position:t==='oral'?'Устная защита':'Ваша оценка — '+p.grade}</h2>`}
 <pre>${h(s.question)}</pre><pre id="question"></pre>
 ${work?`<label>Ваш ответ<textarea maxlength="20000" class="big" id="answer" placeholder="Запишите ответы по пунктам…">${h(p.answer)}</textarea></label><div class="top"><span id="saved"></span>${btn('submit','Готов к ответу →','primary')}</div>`:`<h3>Сданный ответ</h3><pre>${h(p.answer)||'Без письменного ответа'}</pre>`}</section>`
 }
 $('#question').textContent=p.extra?'Дополнительный вопрос · ответьте устно\n'+p.extra:''
 if(work){
 $('#timer').innerHTML=timer(p.end)
 if(!dirty&&$('#answer').value!==p.answer)$('#answer').value=p.answer
 if(!conflict)revision=p.rev
 $('#saved').textContent=conflict?'Конфликт версий. Скопируйте ответ и обновите страницу.':dirty?'Есть несохранённые изменения':'Сохранено'
 }
}
$('#exit').onclick=()=>{const exit=()=>{dirty=false;delete sessionStorage.keyExam;location.reload()};if(!dirty)exit();else ask('Выйти из кабинета?','Несохранённые изменения будут потеряны.','Выйти',exit)}
document.onsubmit=e=>{e.preventDefault();let data=Object.fromEntries(new FormData(e.target));if(e.target.id==='login'){key=data.code.trim();if(key.length===16)key=key.toUpperCase();run()}else run(e.target.dataset.game==='fixed'?'createFixed':e.target.dataset.game==='true'?'createQuest':'create',data)}
document.onchange=e=>{if(e.target.id==='select')run('state',{id:+e.target.value})}
document.oninput=e=>{
 if(e.target.id==='answer'){dirty=true;editAt=Date.now();$('#saved').textContent='Есть несохранённые изменения'}
 if($('#create')){let f=$('#create').elements;$('#total').textContent='Студентов — '+f.names.value.split('\n').filter(v=>v.trim()).length+(f.cards?' · Билетов — '+f.cards.value.split('\n---\n').filter(v=>v.trim()).length:'')}
}
document.onclick=e=>{
 let b=e.target.closest('[data-a]');if(!b)return
 let a=b.dataset.a,n=+b.dataset.n
 if(a==='resume'){if(confirm('Разрешить продолжить работу?'))run('resume',{n,count:Number(b.dataset.count)});return}
 if(questClick(a,n,b))return
 if(a==='close')box.close()
 else if(a==='new')create()
 else if(a==='detail')detail(n)
 else if(a==='cards'&&state.fixed)modal(state.bank.map((z,i)=>'<details><summary>Билет № '+(i+1)+'</summary>'+z.questions.map((q,j)=>'<h3>'+h(q)+'</h3><p>'+h(z.answers[j])+'</p>').join('')+diagram(z.plan)+'</details>').join(''))
 else if(a==='cards')modal(state.cards.map((c,i)=>'<h3>Билет № '+(i+1)+'</h3><pre>'+h(c)+'</pre>').join(''))
 else if(a==='allow')run(a,{n,allow:!state.people[n].allowed})
 else if(a==='extra')run(a,{n,extra:$('#extra').value})
 else if(a==='grade'){if(confirm('Сохранить оценку '+b.textContent+'?'))run(a,{n,grade:b.textContent})}
 else if(a==='draw'){ask('Открыть билет?','Начнётся отсчёт времени.','Открыть',()=>run(a,{slot:n}))}
 else if(a==='submit'){if(!conflict&&(!state.fixed||validPaper()))ask('Сдать работу?','После сдачи редактирование завершится, и вы попадёте в очередь на защиту.','Сдать работу',()=>{if(!conflict)run(a,{answer:$('#answer').value,rev:revision})})}
 else if(a in modes){if(a!=='closed'||confirm('Завершить подготовку всех студентов? В очередь попадут последние сохранённые ответы.'))run('mode',{mode:a})}
 else if(a!=='extend'||confirm('Разрешить ещё 5 минут подготовки? Студент выйдет из очереди, если уже сдал ответ.'))run(a,{n})
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
setInterval(clock,300)
let tick=0
setInterval(()=>{if(!state||busy)return;tick++
 if(paused()){if(awaiting)run('away',awaiting);else if(tick%2===0)run();return}
 if(dirty&&!conflict&&(Date.now()-editAt>500||tick%4===0))run('save',{answer:$('#answer').value,rev:revision})
 else if(tick%4===0)run()
},750)


const names=['Проходная','Кабинет администратора','Серверная','Отдел ИБ','Центр мониторинга','Кабинет руководителя']
const icons=[
'M5 3H19V21H5Z M9 3V21 M12 12H14 M2 21H22',
'M2 4H22V17H2Z M12 17V21 M7 21H17 M6 8L9 11L6 14 M12 14H16',
'M3 3H21V10H3Z M3 14H21V21H3Z M6 6H8 M6 17H8 M15 6H18 M15 17H18',
'M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6Z M8 11L11 14L16 9',
'M2 12H6L9 4L14 20L17 12H22 M3 20H8 M16 4H21',
'M5 2H15L20 7V22H5Z M14 2V8H20 M9 12H16 M9 16H14']
const glyph=i=>`<svg width="34" height="34" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[i]}"/></svg>`
const rubric=['Причины и подтверждающие события','Порядок восстановления','Проверка результата','Обоснование на устной защите']
const rules=`<h2>Как пройти квест</h2><p>Выберите кабинет на карте. Этапы 01–05 можно проходить в любом порядке. Выбор сохраняется на сервере. Пока этап не сдан, вы можете вернуться и изменить ответы.</p><p>За каждое верное решение начисляется 4 балла. Подсказка стоит 2 балла за этап, минимум за этап — 0. После сдачи исправления закрываются, и вы получаете символ ключа.</p><p>Введите пять символов в порядке номеров кабинетов. Подготовьте отчёт, затем дождитесь вызова в видеоконференции. По таймеру сдаются сохранённые данные. Незавершённые этапы дают 0 баллов.</p><h3>До 80 баллов за этапы и до 20 за защиту</h3>${rubric.map(t=>'<p>0–5 · '+t+'</p>').join('')}<p>85–100 → 5 &nbsp; 70–84 → 4 &nbsp; 50–69 → 3 &nbsp; 0–49 → 2</p>`
let room=-1,logs=[],layout='',pending=0
function instructions(s){
 if(!(s.phased||s.me?.phased))return rules
 return rules.replace(/Выберите кабинет.*?изменить ответы\./,'Внимание! При смене вкладки, сворачивании, обновлении страницы или переходе в другое окно ввод блокируется до разрешения преподавателя. Время продолжает идти. Фиксируются тип события, этап и время. Проходите кабинеты по порядку. На каждый отводится '+(s.minutes*8)+' сек. Таймер идёт и на карте, и без подключения. При досрочной сдаче остаток добавляется к отчёту. На отчёт останется не менее '+(s.minutes*20)+' сек.').replace('Незавершённые этапы дают 0 баллов.','Засчитываются сохранённые решения. Сервер отмечает время выбора и число изменений. В отчёте регистрируются события вставки без чтения буфера. Вставки не влияют на баллы. На видеосвязи объясните решение и пересчитайте RPO по новому условию.')
}
document.addEventListener('paste',e=>{
 if((e.target.id==='answer'&&state?.me?.phased)||(state?.me?.fixed&&e.target.matches('[data-text]')))run('paste')
})
function play(s,a){
 const p=s.me,st=p.status,work=st==='work',steps=p.steps,done=steps.filter(z=>z.locked).length,ready=done===5
 if(a==='draw'){room=-1;window.scrollTo(0,0)}
 if(a==='unlock')room=5
 if(p.phased&&work&&state?.me?.status==='work'&&p.stage>state.me.stage){
  if(box.open)box.close()
  room=p.stage
  window.scrollTo(0,0)
 }
 if(!conflict)revision=p.rev
 const sign=JSON.stringify([st,p.allowed,p.limit,s.mode,room,steps.map(z=>[z.locked,z.hint]),p.unlocked,p.grade,s.position,p.manual])
 if(layout!==sign){
 layout=sign
 const heading=`<div class="top"><small>${h(s.title)} &nbsp; / &nbsp; Заявка № ${100+p.variant}</small>${work?'<strong>'+(p.phased?(p.stage<5?'Этап '+(p.stage+1)+' · ':'Отчёт · ')+timer(p.limit)+' / Всего ':'')+timer(p.end)+'</strong>':btn('rules','Правила и баллы')}</div><pre id="question"></pre>`
 const keybox=`<div class="keybox" aria-label="Ключ">${steps.map(z=>'<b>'+h(z.fragment||'·')+'</b>').join('')}</div>`
 if(st==='wait'){
 main.innerHTML=heading+`<section class="floor intro"><small>ВЕКТОР &nbsp; / &nbsp; ИТ-СЛУЖБА</small><h1>Авария в сети</h1><p>Работники потеряли доступ к общей папке. Один из документов изменился. У вас ${s.minutes} мин, чтобы разобраться в двух событиях и составить план восстановления.</p><div class="actions">${s.mode==='open'&&p.allowed?btn('startQuest','Принять заявку →','gold'):'<b>'+(s.mode==='closed'?'Экзамен закрыт':'Ожидайте допуска преподавателя')+'</b>'}</div></section><section>${instructions(s)}</section>`
 }else if(!work){
 main.innerHTML=heading+`<section><small>Этапы · ${done}/5</small><h1>${st==='ready'?'Место в очереди — '+s.position:st==='oral'?'Вас вызывают на защиту':'Оценка — '+p.grade}</h1><p>${st==='done'?'За этапы '+p.score+'/80 · За защиту '+p.manual+'/20 · Всего '+(p.score+p.manual)+'/100':'Оставайтесь в видеоконференции. Подготовьтесь объяснить свои решения.'}</p>${p.challenge?'<article><small>УСТНАЯ МИНИ-ЗАЩИТА · ориентир 3 минуты</small><pre>'+h(p.challenge)+'</pre><p>Ответьте преподавателю по видеосвязи.</p></article>':''}<h3>Отчёт</h3><pre>${h(p.answer)||'Отчёт не заполнен'}</pre>${evidence(s)}</section>`
 }else if(room===-1){
 main.innerHTML=heading+`<section class="floor"><div class="top"><div><small>ВЕКТОР &nbsp; / &nbsp; ЭТАЖ 01</small><h1>Карта предприятия</h1></div>${keybox}</div>
 <div class="top"><span>Сдано этапов · ${done} из 5</span>${btn('rules','Правила','ghost')}</div><progress max="5" value="${done}"></progress>
 <div class="rooms">${names.map((name,i)=>{
 let z=steps[i],finished=z?.locked,access=p.phased?i<=p.stage:i<5||ready
 return `<button data-a="room" data-n="${i}" class="unit ${finished?'finished':''}" ${access?'':'disabled'}><span>0${i+1} ${glyph(i)}</span><b>${name}</b><span>${i===5?(ready?'Открыть отчёт →':'Нужно 5 символов'):!access?'Закрыто':finished?'Сдано · '+z.fragment:z.choices.some(Boolean)?'Продолжить →':'Войти →'}</span></button>`}).join('')}</div>
 <p>${ready?'Ключ собран. Перейдите в кабинет руководителя.':p.phased?'Откройте кабинет № '+(p.stage+1)+'. Отсчёт уже идёт.':'Выберите кабинет. Можно пропустить этап и вернуться к нему позже.'}</p></section>`
 }else if(room===5){
 main.innerHTML=heading+`<section><div class="top">${btn('map','← Карта')}<small>06 · Кабинет руководителя</small></div>${p.unlocked?
 `<h1>Заключение по инциденту</h1><p>Укажите факты из журнала, причины двух проблем, порядок восстановления и способ проверки. Объясните, что ещё требует расследования.</p>${evidence(s)}
 <label>Служебная записка<textarea class="big" maxlength="20000" id="answer" placeholder="По заявке № ${p.variant+100} установлено…">${h(p.answer)}</textarea></label><div class="top"><span id="saved"></span>${btn('submit','Передать отчёт и встать в очередь','primary')}</div>`:
 `<h1>Введите ключ</h1>${keybox}<label>Символы кабинетов 01–05<input id="unlock" maxlength="5" autocomplete="off"></label>${btn('unlock','Открыть отчёт →','primary')}`}</section>`
 }else{
 const z=steps[room],r=s.rooms[room]
 main.innerHTML=heading+`<div class="top">${btn('map','← Карта')}<small>0${room+1} · ${names[room]}</small><b>${z.locked?'Сдано · '+z.fragment:'До 16 баллов'}</b></div>
 <div class="workbench"><section class="source"><small>${h(r.source)}</small><pre>${h(r.doc)}</pre>${r.commands?`<h3>Учебный терминал</h3><pre id="log">${h(logs.join('\n'))||'Выберите команду ниже'}</pre>${Object.keys(r.commands).map((c,j)=>btn('cmd','› '+h(c),'command',j)).join('')}`:''}
 ${r.hint?'<pre class="clue">Подсказка · −2\n'+h(r.hint)+'</pre>':z.locked?'':btn('hint','Подсказка · −2 балла','ghost')}</section>
 <section><h2>${h(r.title)}</h2><p>${h(r.brief)}</p>${r.questions.map((q,j)=>`<label>${j+1}. ${h(q.label)}<select class="choice" ${z.locked?'disabled':''}><option value="">Выберите ответ</option>${q.options.map(v=>`<option ${z.choices[j]===v?'selected':''} value="${h(v)}">${h(v)}</option>`).join('')}</select></label>`).join('')}
 <div class="actions">${z.locked?btn('map','К карте','primary'):btn('lock','Сдать этап →','primary')+btn('map','На карту')+'<small id="sync"></small>'}</div></section></div>`
 }
 }
 $('#question').textContent=p.extra?'Дополнительный вопрос · '+p.extra:''
 if($('#saved'))$('#saved').textContent=dirty?'Есть несохранённые изменения':'Сохранено'
 if($('#sync')&&!pending)$('#sync').textContent=JSON.stringify(getChoices())===JSON.stringify(steps[room].choices)?'Сохранено':'Не сохранено'
}
function evidence(s){
 return s.rooms.map((r,i)=>`<details><summary>0${i+1} · ${names[i]}</summary><pre>${h(r.doc)}</pre>${r.commands?'<pre>'+h(Object.entries(r.commands).map(x=>x.join(' → ')).join('\n'))+'</pre>':''}${r.questions.map((q,j)=>'<p>'+h(q.label)+' — '+h(s.me.steps[i].choices[j]||'—')+'</p>').join('')}</details>`).join('')
}
function getChoices(){return Array.from(document.querySelectorAll('.choice'),el=>el.value)}
document.addEventListener('change',async e=>{
 if(!e.target.matches('.choice'))return
 $('#sync').textContent='Сохранение…'
 const i=room,choices=getChoices()
 pending++
 while(busy)await new Promise(resolve=>setTimeout(resolve,60))
 await run('draft',{room:i,choices})
 pending--
 if(room===i&&$('#sync')&&!pending)$('#sync').textContent=JSON.stringify(getChoices())===JSON.stringify(state.me.steps[i].choices)?'Сохранено':'Не сохранено'
})
function questClick(a,n,b){
 if(a==='newFixed')create('fixed')
 else if(a==='newQuest')create(true)
 else if(a==='rules')modal(instructions(state))
 else if(a==='startQuest'){ask('Начать экзамен?','При уходе со страницы или потере фокуса ввод заблокируется до разрешения преподавателя.','Запустить таймер',()=>run('draw'))}
 else if(a==='map'||a==='room'){
 if(state.me.phased&&a==='room'&&n>state.me.stage)return true
 if(pending||dirty){warn('Дождитесь сохранения');return true}
 if($('#sync')&&$('#sync').textContent==='Не сохранено'){run('draft',{room,choices:getChoices()});return true}
 room=a==='map'?-1:n;play(state,'navigate');window.scrollTo(0,0)
 }
 else if(a==='hint'){if(!pending)ask('Открыть подсказку?','За подсказку вы потеряете 2 балла на этом этапе.','Открыть подсказку',()=>run('hint',{room}))}
 else if(a==='lock'){
 if(!getChoices().every(Boolean))warn('Выберите все четыре ответа')
 else {const data={room,choices:getChoices()};ask('Сдать этап '+(room+1)+'?','После сдачи изменить ответы этого этапа нельзя.','Сдать этап',async()=>{
   const submit=main.querySelector('[data-a="lock"]')
   submit.disabled=true;submit.textContent='Отправка…'
   try{
    while(pending||busy)await new Promise(resolve=>setTimeout(resolve,50))
    if(!paused()&&state.me.status==='work'&&state.me.stage===data.room)await run('lock',data)
   }finally{submit.disabled=false;submit.textContent='Сдать этап →'}
  })}
 }
 else if(a==='cmd'){
 const cmd=Object.entries(state.rooms[2].commands)[n]
 logs.push('› '+cmd[0]+'\n'+cmd[1]);logs=logs.slice(-3);$('#log').textContent=logs.join('\n')
 }
 else if(a==='unlock')run('unlock',{key:$('#unlock').value})
 else if(a==='assess'){
 const parts=Array.from(document.querySelectorAll('.part'),el=>Number(el.value))
 if(parts.every(x=>Number.isInteger(x)&&x>=0&&x<=5)&&Array.from(document.querySelectorAll('.part')).every(el=>el.value!=='')&&confirm('Выставить оценку? Итого '+(state.people[n].score+parts.reduce((x,y)=>x+y,0))+' из 100'))run('grade',{n,parts,notes:$('#notes')?.value})
 else if(parts.some(x=>!Number.isInteger(x)||x<0||x>5)||Array.from(document.querySelectorAll('.part')).some(el=>el.value===''))warn('Укажите четыре целых числа от 0 до 5')
 }
 else return false
 return true
}
function focusPanel(x,n){
 return (x.blocked&&x.status==='work'?`<button class="primary" data-a="resume" data-n="${n}" data-count="${x.alerts.length}">Разблокировать ввод</button>`:'')+historyView(x)
}
function trace(x){
 if(!x.phased||!x.ticket)return ''
 return `<section><small>ХОД ЭКЗАМЕНА</small><p>Время последнего выбора от начала кабинета, в секундах. В скобках — число выборов, включая первый.</p>
 ${x.steps.map((z,i)=>'<p><b>'+names[i]+'</b> · '+(z.reason?z.reason+' за '+z.seconds+' с':x.stage===i?'в работе':'—')+'<br>'+z.times.map((t,j)=>'№'+(j+1)+' — '+(t===null?'—':t+' с ('+z.changes[j]+')')).join(' · ')+'</p>').join('')}
 <p>Вставки в отчёт · ${x.pastes.length} ${x.pastes.length?'('+x.pastes.join(', ')+' с от начала отчёта)':''}. Сами по себе не подтверждают списывание.</p></section>
 ${x.challenge?`<section><small>МИНИ-ЗАЩИТА · ${x.oralSeconds!=null?x.oralSeconds+' с':timer(x.oralAt+180)}</small><pre>${h(x.challenge)}</pre><b>Ориентир для проверки</b><pre>${h(x.guide)}</pre><label>Кратко запишите устный ответ или причину отсутствия ответа<textarea id="notes" maxlength="2000">${h(x.notes)}</textarea></label></section>`:''}`
}
function reviewQuest(n){
 let x=state.people[n],s=x.status
 modal(`<h2>${h(x.name)}</h2><code>${x.code}</code>${s==='wait'?'':`
 <h3>Заявка № ${x.variant+100} · ${x.score}/80</h3><p>Данные на момент открытия. Переоткройте карточку для обновления.</p>
 <div id="focusPanel">${focusPanel(x,n)}</div>${trace(x)}${x.review.map(room=>`<details><summary>${room.name} · ${room.locked?room.points+'/16':'Не сдано'} ${room.hint?' · Подсказка':''}</summary>${room.items.map(([q,v,c])=>`<p><b>${h(q)}</b><br>${v===c?'✓':'×'} ${h(v||'Нет ответа')}${v!==c?'<br>Верно — '+h(c):''}</p>`).join('')}</details>`).join('')}
 <h3>Отчёт</h3><pre id="live" data-n="${n}">${h(x.answer)||'Пока пусто'}</pre>
 <div class="actions">${['work','ready'].includes(s)?btn('extend','Добавить 5 минут','',n):''}${s==='ready'?btn('call','Вызвать на защиту','primary',n):callButton(s,n)}</div>
 ${s!=='done'?`<label>Вопрос для устного ответа<textarea id="extra" maxlength="2000">${h(x.extra)}</textarea></label>${btn('extra','Отправить вопрос','',n)}`:'<pre>'+h(x.extra)+'</pre>'}
 ${['oral','done'].includes(s)?'<h3>Защита · до 20 баллов</h3>'+rubric.map((t,i)=>`<label>${t} · 0–5<input type="number" class="part" min="0" max="5" value="${x.parts?.[i]??''}"></label>`).join('')+btn('assess','Рассчитать и сохранить оценку','primary',n):''}`}`)
}



function workbook(s,action){
 const rows=s.fixed&&action==='results'?[[s.title],['Место','ФИО студента','Билет','Статус','Сдача','Оценка','Сеть /40','Линии /5','Адреса /4','Контрольный ping','Ответ 1','Ответ 2','Ответ 3','Ответ 4','Ответ 5','Схема и настройки','Журнал ping','Блокировки','Вставки','Доп. вопрос'],...s.people.map(p=>[p.name,p.fio,p.ticket,tags[p.status],p.confirmed?'Сдано':'Черновик',p.grade,p.net.points,p.net.links,p.net.correct,p.net.passed?'Да':'Нет',...paperOf(p).text,JSON.stringify(paperOf(p).lab),logText(p),p.alerts.length,p.pastes.length,p.extra])]:action==='codes'?[['Студент','Личный код'],...s.people.map(p=>[p.name,p.code])]:
 [[s.title],['Студент','Статус','Оценка','Билет или заявка','Этапы /80','Защита /20','Всего','Отчёт','Ответы','Время этапов, с','Время выбора, с','Изменения выбора','Вставки, с','Блокировки','Журнал UTC','Вопрос','Мини-защита','Протокол','Критерии','Защита, с','Отчёт, с','Подсказки','Баллы по этапам'],
 ...s.people.map(p=>[p.name,tags[p.status],p.grade,s.quest?100+p.variant:p.ticket,p.score,p.manual,p.manual==null?'':p.score+p.manual,p.answer,p.steps?.map(z=>z.choices.join(' / ')).join('\n'),p.steps?.map(z=>z.seconds).join(' / '),p.steps?.map(z=>z.times.join(',')).join(' / '),p.steps?.map(z=>z.changes.join(',')).join(' / '),p.pastes?.join(', '),p.alerts?.length,p.alerts?.map(z=>new Date(z.at*1000).toISOString()+' · '+z.why+' · '+z.stage+' · '+(z.resume?new Date(z.resume*1000).toISOString():'—')).join('\n'),p.extra,p.challenge,p.notes,p.parts?.join(', '),p.oralSeconds,p.stage===5&&p.queued?p.queued-p.opened:'',p.steps?.filter(z=>z.hint).length,p.steps?.map(z=>z.points).join(' / ')])]
 const ns='http://schemas.openxmlformats.org/',sheet=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
 const link=(kind,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+target+'"/></Relationships>'
 const files={
 '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':link('officeDocument','xl/workbook.xml'),'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Экзамен" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><cols><col min="1" max="23" width="28" customWidth="1"/></cols><sheetData>'+rows.map(row=>'<row>'+row.map(v=>'<c t="inlineStr"><is><t>'+h(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>'}
 const body=[],dir=[],enc=new TextEncoder(),u=n=>[n&255,n>>>8&255],w=n=>[...u(n),...u(n>>>16)]
 let off=0
 for(const [path,xml] of Object.entries(files)){
 const b=enc.encode(xml),name=enc.encode(path)
 let crc=-1
 for(const byte of b){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const head=[...u(20),0,0,0,0,0,0,33,0,...w(~crc),...w(b.length),...w(b.length),...u(name.length),0,0]
 body.push(Uint8Array.from([80,75,3,4,...head,...name]),b)
 dir.push(80,75,1,2,20,0,...head,...Array(10).fill(0),...w(off),...name)
 off+=30+name.length+b.length
 }
 return new Blob([...body,Uint8Array.from([...dir,80,75,5,6,0,0,0,0,5,0,5,0,...w(dir.length),...w(off),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}

const blankPaper=()=>({text:Array(5).fill(''),lab:{nodes:{},ip:{},mask:{},wires:[]},fio:''})
const paperOf=p=>p.answer?JSON.parse(p.answer):blankPaper()
const choices=a=>a.map(x=>'<option>'+h(x)+'</option>').join('')
const linkName=w=>w[0]+' — '+w[1]+' · '+w[3]+' · '+(w[2]==='cross'?'перекрёстный':'прямой')
function diagram(plan){
 const nodes={S1:[25,50],S2:[75,50]}
 for(const sw of ['S1','S2']){
  const ends=plan.links.filter(w=>w[1]===sw&&w[0]!=='S1')
  ends.forEach(([id],j)=>{nodes[id]=[(sw==='S1'?25:75)+(j===2?0:ends.length===1?0:j===0?-11:11),j===2?83:17]})
 }
 return '<details open><summary>Образец сети · расположение можно менять</summary><div class="boardNet reference">'+drawing({nodes,wires:plan.links})+'</div></details><div class="netlist">'+plan.links.map(l=>'<div>'+h(linkName(l))+'</div>').join('')+'</div><p>'+plan.hosts.map(id=>id+' = '+plan.ip[id]).join(' · ')+' · маска 255.255.255.0</p><b>Контрольный ping: '+plan.pair.join(' → ')+'</b>'
}
function netResult(p){
 const z=p.net
 return '<b>Сеть · '+z.points+'/40</b><p>Размещение '+(z.placed?5:0)+'/5 · Линии '+(z.links||0)+'/5 · Адреса '+(z.correct||0)+'/4 · Контрольный ping '+(z.passed?'пройден':'не пройден')+'</p>'
}
function logText(p){return p.log.map(x=>x.from+' → '+x.to+'   '+(x.msg==='OK'?'4 из 4 · потери 0%':x.msg)).join('\n')}
function drawing(l){
 return '<svg viewBox="0 0 100 100" preserveAspectRatio="none">'+l.wires.map(([a,b,c])=>'<line x1="'+l.nodes[a][0]+'" y1="'+l.nodes[a][1]+'" x2="'+l.nodes[b][0]+'" y2="'+l.nodes[b][1]+'" stroke="'+(c==='cross'?'#fac565':'#77e5cb')+'" stroke-width="3" vector-effect="non-scaling-stroke" '+(c==='cross'?'stroke-dasharray="6 4"':'')+'/>').join('')+'</svg>'+Object.entries(l.nodes).map(([id,[x,y]])=>'<span style="left:'+x+'%;top:'+y+'%">'+(id.startsWith('PC')?'▣ ':id==='SRV'?'▤ ':'⇆ ')+id+'</span>').join('')
}
function paperReview(p,card,teacher){
 const w=paperOf(p)
 return '<h3>'+h(p.fio||'ФИО не заполнено')+'</h3><p>'+(p.confirmed?'Отчёт отправлен':'Сохранённый черновик')+'</p>'+card.questions.map((q,i)=>'<h3>'+(i+1)+'. '+h(q)+'</h3><pre>'+h(w.text[i]||'Нет ответа')+'</pre>'+(teacher?'<details><summary>Эталонный ответ</summary><p>'+h(card.answers[i])+'</p></details>':'')).join('')+'<h3>Сеть студента</h3>'+netResult(p)+'<div class="boardNet">'+drawing(w.lab)+'</div><pre>'+h([...w.lab.wires.map(linkName),...card.plan.hosts.map(id=>id+' '+(w.lab.ip[id]||'—')+' / '+(w.lab.mask[id]||'—')),logText(p)].join('\n'))+'</pre><details><summary>Заданная схема</summary>'+diagram(card.plan)+'</details>'
}
let paper,activeNode
function fixedStudent(s){
 const p=s.me,plan=s.task.plan
 if(p.status!=='work'){
 main.innerHTML='<section><small>Билет № '+p.ticket+'</small><h1>'+h(p.status==='done'?'Оценка '+p.grade:p.status==='oral'?'Устная защита':'Очередь на защиту · '+s.position)+'</h1><pre>'+h(p.extra)+'</pre>'+paperReview(p,s.task,false)+'</section>'
 return
 }
 if(!$('#fixedPaper')){
 paper=paperOf(p);activeNode=null
 const ids=['S1','S2',...plan.hosts]
 main.innerHTML=`<div class="top sticky"><b>Билет № ${p.ticket} · ${timer(p.end)}</b><a href="#network">К сети ↓</a><span id="saved"></span></div><pre id="question"></pre>
 <div id="fixedPaper"><section><small>Часть 1 · Темы 2.4–2.7</small><h1>Защита автоматизированных систем</h1><p>Дайте полный развёрнутый ответ на каждый вопрос. Используйте примеры, объясняйте причины и критерии проверки.</p>
 ${s.task.questions.map((q,i)=>`<label>${i+1}. ${h(q)}<textarea rows="6" maxlength="6000" data-text="${i}">${h(paper.text[i])}</textarea></label>`).join('')}</section>
 <section id="network"><small>Часть 2 · Сетевая лаборатория</small><h2>Соберите сеть по заданной схеме</h2>
 ${diagram(plan)}<p>В модели одна подсеть /24 без маршрутизатора. Автоопределение кабеля отключено. Каждый узел использует один порт. Разместите узлы и соедините их по схеме.</p>
 <h3>1. Размещение</h3><p>Нажмите устройство, затем свободную точку поля. Повторите для переноса.</p>
 <div class="actions">${ids.map(id=>'<button data-node="'+id+'">'+id+'</button>').join('')}</div>
 <div id="canvasNet" class="boardNet"></div>
 <h3>2. Кабели</h3><div class="actions"><label>От<select id="startNet">${choices([...plan.hosts,'S1'])}</select></label><label>Куда<select id="endNet">${choices(['S1','S2'])}</select></label><label>Порт коммутатора<select id="portNet">${choices([1,2,3,4,24])}</select></label><label>Кабель<select id="wireNet"><option value="straight">Прямой</option><option value="cross">Перекрёстный</option></select></label><button id="cable">Соединить</button></div><div id="lines"></div>
 <h3>3. IPv4</h3><p>Введите адрес и маску каждого узла. Коммутаторы работают на втором уровне.</p>
 ${plan.hosts.map(id=>`<div class="ipRow"><b>${id}</b>${['ip','mask'].map(k=>`<input maxlength="15" aria-label="${id} ${k}" data-ip="${id}" data-field="${k}" value="${h(paper.lab[k][id])}" placeholder="${k==='ip'?'IPv4':'Маска'}">`).join('')}</div>`).join('')}
 <h3>4. Проверка связи</h3><div class="actions"><label>Источник<select id="srcNet">${choices(plan.hosts)}</select></label><label>Назначение<select id="dstNet">${choices(plan.hosts)}</select></label><button id="pingNet" class="primary">ping</button></div>
 <pre id="terminal"></pre><div id="scoreNet"></div><p>За каждую верную линию даётся 3 балла, за адрес с маской — 3, за все устройства — 5. Последние 8 баллов даёт контрольный ping на правильной схеме. После изменения сети повторите его.</p></section>
 <section><h2>Отправка отчёта</h2><label>ФИО студента<input id="fio" required maxlength="180" autocomplete="name" value="${h(paper.fio)}" placeholder="Фамилия Имя Отчество"></label>
 <input type="hidden" id="answer"><p id="validation" role="alert"></p>${btn('submit','Отправить отчёт','primary')}</section></div>`
 const l=paper.lab
 function update(){
 $('#answer').value=JSON.stringify(paper)
 dirty=true;editAt=Date.now();$('#saved').textContent='Сохраняем…';$('#validation').textContent=''
 }
 function paint(){
 $('#canvasNet').innerHTML=drawing(l)
 $('#lines').innerHTML=l.wires.map((w,i)=>'<div class="top"><span>'+h(linkName(w))+'</span><button data-cut="'+i+'">Убрать</button></div>').join('')
 }
 paint();$('#answer').value=JSON.stringify(paper)
 $('#srcNet').value=plan.pair[0];$('#dstNet').value=plan.pair[1]
 $('#fixedPaper').oninput=e=>{
 let el=e.target,d=el.dataset
 if(d.text!=null)paper.text[+d.text]=el.value
 else if(d.ip)l[d.field][d.ip]=el.value
 else if(el.id==='fio')paper.fio=el.value
 else return
 update()
 }
 $('#fixedPaper').onclick=e=>{
 let el=e.target,d=el.dataset
 if(d.node){activeNode=d.node;document.querySelectorAll('[data-node]').forEach(b=>b.classList.toggle('primary',b===el));return}
 if(el.id==='canvasNet'){
 if(!activeNode)return warn('Сначала выберите устройство')
 const b=el.getBoundingClientRect(),x=Math.round(100*(e.clientX-b.left)/b.width),y=Math.round(100*(e.clientY-b.top)/b.height)
 if(x<10||x>90||y<10||y>90)return warn('Выберите точку ближе к центру')
 if(Object.entries(l.nodes).some(([k,[u,v]])=>k!==activeNode&&Math.abs(u-x)<13&&Math.abs(v-y)<14))return warn('Точка занята')
 l.nodes[activeNode]=[x,y];activeNode=null;document.querySelectorAll('[data-node]').forEach(b=>b.classList.remove('primary'))
 }else if(d.cut!=null)l.wires.splice(+d.cut,1)
 else if(el.id==='cable'){
 const a=$('#startNet').value,b=$('#endNet').value,c=$('#wireNet').value,num=$('#portNet').value,port=(a==='S1'?'Fa0/24':'Fa0')+' ↔ Fa0/'+num
 if(!l.nodes[a]||!l.nodes[b])return warn('Разместите оба устройства')
 if(a==='S1'?b!=='S2'||num!=='24':num==='24')return warn('Порт 24 зарезервирован для связи S1 с S2')
 if(l.wires.some(w=>w[0]===a||w[1]===b&&w[3]===port))return warn('Порт уже занят')
 l.wires.push([a,b,c,port])
 }else if(el.id==='pingNet'){
 if(busy)return warn('Дождитесь сохранения и повторите ping')
 run('ping',{pair:[$('#srcNet').value,$('#dstNet').value],answer:$('#answer').value,rev:revision});return
 }else return
 paint();update()
 }
 }
 if(!conflict)revision=p.rev
 $('#question').textContent=p.extra
 $('#saved').textContent=dirty?'Сохраняем…':'Сохранено'
 $('#scoreNet').innerHTML=netResult(p)
 $('#terminal').textContent=logText(p)||'Ожидание команды ping'
}
function validPaper(){
 let error=''
 if(paper.fio.trim().split(/\s+/u).filter(v=>/\p{L}/u.test(v)).length<3)error='Укажите фамилию, имя и отчество'
 else if(paper.text.some(x=>!x.trim()))error='Заполните все пять ответов'
 $('#validation').textContent=error
 if(error){if(error.startsWith('Укажите'))$('#fio').focus();return false}
 return true
}

function callButton(status,n){
 return ['work','oral'].includes(status)?btn('notify','Вызвать','primary',n):''
}
function showCallNotice(s){
 const p=s.me
 const token=p&&['work','ready','oral'].includes(p.status)&&(p.callNotice||(p.status==='oral'?'oral-'+s.id+'-'+p.ticket:''))
 let bar=$('#callNotice')
 if(!token||sessionStorage.dismissedCall===token){bar?.remove();return}
 if(bar?.dataset.token===token)return
 bar?.remove()
 bar=document.createElement('div')
 bar.id='callNotice'
 bar.dataset.token=token
 bar.setAttribute('role','alert')
 bar.style.cssText='position:fixed;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;z-index:900;width:min(680px,94vw);padding:14px 18px;box-sizing:border-box;border-radius:14px;background:#ffdf91;color:#172637;box-shadow:0 5px 28px #0004;font:600 16px/1.4 system-ui'
 bar.innerHTML='<span>Преподаватель вызывает вас в голосовой чат. Подключитесь на внешней площадке</span><button type="button" style="margin-left:auto;background:#172637;color:white">Понятно</button>'
 bar.querySelector('button').onclick=()=>{sessionStorage.dismissedCall=token;bar.remove()}
 document.body.append(bar)
}
if(key)run();else login()
