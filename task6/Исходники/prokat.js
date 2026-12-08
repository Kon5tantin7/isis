(() => {
  'use strict';
  const stateKey = 'prokat-workplace-v1';
  const roleKey = 'prokat-role-v1';
  const day = 86400000;
  const cars = [
    { id:'rio', name:'Kia Rio', plate:'А 123 ВС 86', rate:2400, mileage:42180, color:'Серебристый' },
    { id:'solaris', name:'Hyundai Solaris', plate:'М 438 КО 86', rate:2500, mileage:38520, color:'Белый' },
    { id:'polo', name:'Volkswagen Polo', plate:'В 640 РЕ 86', rate:2700, mileage:28640, color:'Чёрный' },
    { id:'vesta', name:'Lada Vesta', plate:'Е 715 АМ 86', rate:2200, mileage:30460, color:'Серый' },
  ];
  const roles = {
    manager:{ name:'Менеджер', queue:['new','confirmed','settled'] },
    fleet:{ name:'Сотрудник выдачи', queue:['ready','issued'] },
    cashier:{ name:'Кассир', queue:['signed','returned'] },
  };
  const stages = {
    new:'На проверке', confirmed:'Подтверждена', signed:'Ожидает оплаты', ready:'Готов к выдаче',
    issued:'В прокате', returned:'Ожидает расчёта', settled:'Расчёт завершён',
    closed:'Договор закрыт', cancelled:'Отменена',
  };
  const stageRoles = {
    new:'manager', confirmed:'manager', signed:'cashier', ready:'fleet',
    issued:'fleet', returned:'cashier', settled:'manager',
  };
  const nav = [['home','◫','Рабочий стол'],['bookings','≡','Заявки'],['fleet','▤','Автопарк']];
  const money = n => new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(n);
  const date = value => new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
  const dateOnly = value => new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'}).format(new Date(value));
  const localTime = value => {
    const time = new Date(value);
    return new Date(time - time.getTimezoneOffset()*60000).toISOString().slice(0,16);
  };
  const epoch = value => new Date(value).valueOf();
  const todayAt = (offset,hour) => {
    const time = new Date();
    time.setDate(time.getDate()+offset);
    time.setHours(hour,0,0,0);
    return localTime(time);
  };
  const carOf = id => cars.find(car=>car.id===id);
  const days = (start,end) => Math.ceil((epoch(end)-epoch(start))/day);
  const active = row => ['confirmed','signed','ready','issued'].includes(row.status);
  const pin = row => 'З-'+String(row.id).padStart(4,'0');
  const contractNumber = row => 'Д-'+String(row.id).padStart(4,'0');
  const linkTo = row => '#booking/'+row.id;
  const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function initialState() {
    const base = (id,client,car,start,end,status) => ({
      id,client,car,start,end,status,channel:'Офис',contact:'', rate:carOf(car).rate,
      contract:status==='new'?null:{deposit:10000,rental:carOf(car).rate*days(start,end)},
      events:[{ at:todayAt(-2,9), text:'Заявка зарегистрирована' }],
    });
    const a=base(248,'Денис Орлов','rio',todayAt(0,10),todayAt(2,10),'new');
    a.channel='Сайт';
    const b=base(247,'Мария Соколова','solaris',todayAt(-1,15),todayAt(0,15),'issued');
    b.issue={at:todayAt(-1,15),mileage:38520,fuel:8,condition:'Без замечаний'};
    b.events.push({at:b.issue.at,text:'Автомобиль выдан'});
    const c=base(246,'Иван Петров','polo',todayAt(-2,10),todayAt(0,10),'returned');
    c.issue={at:todayAt(-2,10),mileage:28200,fuel:8,condition:'Без замечаний'};
    c.returned={at:todayAt(0,10),mileage:28640,fuel:6,condition:'Без новых замечаний',fuelFee:600,additional:0,reason:'',total:600};
    c.events.push({at:c.returned.at,text:'Акт возврата оформлен'});
    const d=base(245,'Анна Яковлева','vesta',todayAt(1,11),todayAt(3,11),'ready');
    d.events.push({at:todayAt(-1,12),text:'Аренда и залог получены'});
    return {nextId:249,bookings:[a,b,c,d]};
  }
  function readState() {
    const saved=localStorage.getItem(stateKey);
    if(!saved) return initialState();
    const value=JSON.parse(saved);
    if(!Array.isArray(value.bookings)||!Number.isInteger(value.nextId)) throw Error('Хранилище заявок повреждено.');
    return value;
  }
  let state, role, startupError='';
  try {
    state=readState();
    const savedRole=localStorage.getItem(roleKey);
    role=Object.hasOwn(roles,savedRole)?savedRole:'manager';
  } catch(error) {
    startupError=error.message==='Хранилище заявок повреждено.'?error.message:'Браузер заблокировал локальное хранилище.';
    state=initialState();
    role='manager';
  }
  let query='', filter='', flash='';
  const app = document.querySelector('#app');
  function route() {
    const [page,id] = location.hash.slice(1).split('/');
    return {page:page||'home',id};
  }
  function blockers(data,id,start,end,except) {
    return data.bookings.find(row=>row.car===id && row.id!==except && active(row) &&
      epoch(row.start)<epoch(end) &&
      (row.status==='issued'&&epoch(row.end)<=Date.now() || epoch(start)<epoch(row.end)));
  }
  function currentUse(id) {
    const now=Date.now();
    return state.bookings.find(row=>row.car===id && active(row) &&
      (row.status==='issued' || (epoch(row.start)<=now&&now<epoch(row.end))));
  }
  function latestMileage(data,id) {
    return Math.max(carOf(id).mileage,...data.bookings.filter(row=>row.car===id)
      .flatMap(row=>[row.issue?.mileage||0,row.returned?.mileage||0]));
  }
  function availability(data,id,start,end,except) {
    if (!carOf(id)) throw Error('Выберите автомобиль.');
    if(!Number.isFinite(epoch(start))||!Number.isFinite(epoch(end))||epoch(end)<=epoch(start)) {
      throw Error('Окончание проката должно быть позже начала.');
    }
    const conflict=blockers(data,id,start,end,except);
    if(conflict) throw Error('Автомобиль занят на этот период по заявке '+pin(conflict)+'.');
  }
  const badge = (status,label=stages[status]) => `<span class="badge ${status}">${label}</span>`;
  const button = (caption,target,main=false) => `<a class="button ${main?'primary':''}" href="${target}">${caption}</a>`;
  const submit = title => `<button class="button primary" type="submit">${title}</button>`;
  const option = (value,label,selected) => `<option value="${escape(value)}"${String(value)===String(selected)?' selected':''}>${escape(label)}</option>`;
  const input = (label,name,type,value='',attrs='') => `<label>${label}<input name="${name}" type="${type}" value="${escape(value)}" ${attrs}></label>`;
  const check = (label,name,required=true) => `<label class="check"><input type="checkbox" name="${name}" ${required?'required':''}> ${label}</label>`;
  const select = (label,name,values,selected) => `<label>${label}<select name="${name}">${values.map(([id,text])=>option(id,text,selected)).join('')}</select></label>`;
  const textarea = (title,name,value='') => `<label>${title}<textarea name="${name}" maxlength="260">${escape(value)}</textarea></label>`;
  const heading = (title,description='',action='') => `<div class="page-heading"><div><h1>${title}</h1>${description?`<p>${description}</p>`:''}</div>${action}</div>`;
  const facts = list => `<dl class="facts">${list.map(([name,value])=>`<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  const panel = (title,content) => `<section class="panel"><h2>${title}</h2>${content}</section>`;
  const envelope = (id,fields,caption,row) => `<form class="form" data-operation="${id}"${row?` data-id="${row.id}" data-revision="${row.events.length}"`:''}><div class="form-error" role="alert" hidden></div>${fields}<div class="actions">${submit(caption)}</div></form>`;
  const notice = (text,success=false) => `<p class="notice${success?' success':''}">${text}</p>`;
  function table(rows) {
    if (!rows.length) return '<div class="empty"><strong>Заявок нет</strong>Измените запрос или выберите другой статус.</div>';
    return `<div class="scroll-table"><table><thead><tr><th>Заявка</th><th>Клиент</th><th>Автомобиль</th><th>Период</th><th>Статус</th></tr></thead><tbody>${rows.map(row=>{
      const car = carOf(row.car);
      return `<tr><td><a href="${linkTo(row)}"><strong>${pin(row)}</strong></a><span class="small">${escape(row.channel)}</span></td><td>${escape(row.client)}</td><td>${car.name}<span class="small">${car.plate}</span></td><td>${dateOnly(row.start)} — ${dateOnly(row.end)}</td><td>${badge(row.status)}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  function home() {
    const queue=state.bookings.filter(row=>roles[role].queue.includes(row.status)).sort((a,b)=>epoch(a.start)-epoch(b.start));
    const first=queue[0];
    const actions=role==='manager'?button('Новая заявка','#new',true):button('Все заявки','#bookings');
    const next=first?`<section class="hero"><div><div class="eyebrow">Следующая задача</div><h2>${stages[first.status]} · ${carOf(first.car).name}</h2><p>${pin(first)} · ${escape(first.client)}</p></div>${button('Открыть заявку',linkTo(first))}</section>`:'';
    const metrics=[
      [queue.length,'Требуют внимания','Текущая рабочая роль','#bookings/queue'],
      [state.bookings.filter(row=>row.status==='issued').length,'В прокате','Автомобили у клиентов','#bookings/issued'],
      [cars.filter(car=>!currentUse(car.id)).length,'Доступны сейчас','Автопарк пункта проката','#fleet'],
    ];
    const summary=`<div class="metric-grid">${metrics.map(([count,title,sub,href])=>`<a class="metric" href="${href}"><span class="metric-number">${count}</span><span><strong>${title}</strong><small>${sub}</small></span></a>`).join('')}</div>`;
    return heading('Рабочий стол',new Intl.DateTimeFormat('ru-RU',{dateStyle:'full'}).format(new Date()),actions)+next+summary+
      `<section class="panel table-panel"><div class="panel-heading"><h2>Очередь задач</h2><a href="#bookings">Все заявки</a></div>${queue.length?table(queue):'<div class="empty"><strong>Очередь пуста</strong>Здесь появятся заявки, которые требуют действий вашей роли.</div>'}</section>`;
  }
  function matchingRows() {
    const q=query.trim().toLocaleLowerCase('ru');
    return state.bookings.filter(row=>{
      const txt=[pin(row),row.client,carOf(row.car).name,carOf(row.car).plate].join(' ').toLocaleLowerCase('ru');
      return txt.includes(q)&&(!filter||(filter==='queue'?roles[role].queue.includes(row.status):row.status===filter));
    }).sort((a,b)=>b.id-a.id);
  }
  function results() {
    const rows=matchingRows();
    return `<div class="panel-heading"><h2>Журнал заявок</h2><span class="small">Найдено: ${rows.length}</span></div>${table(rows)}`;
  }
  function bookings() {
    const values=[['','Все статусы'],['queue','Требуют внимания'],...Object.entries(stages)];
    return heading('Заявки','Бронирования и договоры пункта проката',role==='manager'?button('Новая заявка','#new',true):'')+
      `<div class="panel filters">${input('Поиск по номеру, клиенту или автомобилю','query','search',query,'id="search" placeholder="Например, Kia Rio"')}${select('Статус','filter',values,filter)}</div><section id="results" class="panel table-panel" aria-live="polite">${results()}</section>`;
  }
  function fleet() {
    return heading('Автопарк','Тарифы и текущая доступность автомобилей')+`<div class="fleet-grid">${cars.map(car=>{
      const use=currentUse(car.id);
      return `<section class="panel car-card"><div class="car-head"><span class="car-icon" aria-hidden="true">▰</span><div><h2>${car.name}</h2><span class="small">${car.plate}</span></div></div>${facts([['Тариф',money(car.rate)+' / сутки'],['Пробег',latestMileage(state,car.id).toLocaleString('ru')+' км'],['Статус',use?badge(use.status):badge('available','Доступен')]])}${use?button('Открыть заявку',linkTo(use)):role==='manager'?button('Забронировать','#new/'+car.id):''}</section>`;
    }).join('')}</div>`;
  }
  function newBooking(carId) {
    if(role!=='manager') return heading('Новая заявка')+notice('Создание заявки доступно менеджеру.');
    const fields=`<div class="form-grid">${input('ФИО клиента','client','text','','required maxlength="100" autocomplete="name"')}
      ${input('Телефон или электронная почта','contact','text','','maxlength="100"')}
      ${select('Автомобиль','car',cars.map(car=>[car.id,car.name+' · '+money(car.rate)+' / сутки']),carId)}
      ${select('Канал заявки','channel',[['Офис','Офис'],['Сайт','Сайт'],['Приложение','Приложение']],'Офис')}
      ${input('Начало проката','start','datetime-local',todayAt(1,10),'required')}
      ${input('Окончание проката','end','datetime-local',todayAt(2,10),'required')}</div>
      <p class="small" id="booking-estimate"></p>`;
    return `<p class="breadcrumb"><a href="#bookings">Заявки</a></p>`+heading('Новая заявка','Укажите клиента, автомобиль и период проката')+
      `<div class="booking-form">${panel('Данные бронирования',envelope('new',fields,'Создать заявку'))}</div>`;
  }
  function formFor(row) {
    if (['closed','cancelled'].includes(row.status)) return notice(stages[row.status],row.status==='closed');
    const nextRole=stageRoles[row.status];
    if (role!==nextRole) return notice('Следующее действие выполняет '+
      ({manager:'менеджер',fleet:'сотрудник выдачи',cashier:'кассир'})[nextRole]+'.');
    const book = row.contract;
    const fuel=Array.from({length:9},(_,i)=>[i,`${i}/8`]);
    switch(row.status) {
      case 'new':
        return envelope('confirm',check('Паспорт и водительское удостоверение проверены','verified'),'Подтвердить заявку',row)+
          `<form class="actions" data-operation="cancel" data-id="${row.id}" data-revision="${row.events.length}"><button type="submit" class="button">Отменить заявку</button><div class="form-error" role="alert" hidden></div></form>`;
      case 'confirmed':
        return envelope('contract',facts([['Договор',contractNumber(row)],['Прокат',days(row.start,row.end)+' сут.'],['Аренда',money(row.rate*days(row.start,row.end))]])+
          input('Возвратный залог, ₽','deposit','number',10000,'required min="0" max="1000000" step="1"')+
          check('Договор подписан клиентом','signed'),'Сохранить договор',row);
      case 'signed':
        return envelope('pay',facts([['Аренда',money(book.rental)],['Залог',money(book.deposit)]])+
          select('Канал оплаты','method',[['Офис','Офис'],['Онлайн','Онлайн']],'Офис')+
          check('Получение аренды и залога подтверждено','received'),'Подтвердить оплату',row);
      case 'ready':
        return envelope('issue',`<div class="form-grid">${input('Дата и время','at','datetime-local',localTime(Date.now()),'required')}${input('Пробег, км','mileage','number',latestMileage(state,row.car),'required min="0" max="9999999" step="1"')}</div>`+
          select('Топливо','fuel',fuel,8)+textarea('Состояние автомобиля','condition','Без замечаний'),'Оформить выдачу',row);
      case 'issued':
        return envelope('return',`<div class="form-grid">${input('Дата и время','at','datetime-local',localTime(Date.now()),'required')}${input('Пробег, км','mileage','number',row.issue.mileage,'required min="0" max="9999999" step="1"')}${select('Топливо','fuel',fuel,row.issue.fuel)}${input('Прочие доплаты, ₽','additional','number',0,'required min="0" max="1000000" step="1"')}</div>`+
          textarea('Состояние или основание доплаты','condition','Без новых замечаний')+
          input('Основание прочей доплаты','reason','text','','maxlength="130"')+
          '<p class="small" id="return-estimate"></p>','Оформить возврат',row);
      case 'returned': {
        const total=row.returned.total;
        const refund=Math.max(0,book.deposit-total);
        const balance=Math.max(0,total-book.deposit);
        return envelope('settle',facts([['Залог',money(book.deposit)],['За топливо',money(row.returned.fuelFee)],['Прочие доплаты',money(row.returned.additional)],['Вернуть клиенту',money(refund)],['Получить от клиента',money(balance)]])+
          check('Итоговый расчёт с клиентом выполнен','settled'),'Подтвердить расчёт',row);
      }
      case 'settled':
        return envelope('close',notice('Акт возврата оформлен, расчёт подтверждён кассиром.',true),'Закрыть договор',row);
    }
  }
  function booking(id) {
    const row=state.bookings.find(entry=>String(entry.id)===id);
    if(!row) return heading('Заявка не найдена','Проверьте номер или вернитесь к журналу.',button('К заявкам','#bookings'));
    const car=carOf(row.car);
    const notices=flash?notice(escape(flash),true):'';
    flash='';
    const ledger=row.contract?panel('Договор и расчёты',facts([
      ['Номер',contractNumber(row)],['Аренда',money(row.contract.rental)],['Залог',money(row.contract.deposit)],
      ...(row.settlement?[['Возвращено',money(row.settlement.refund)],['Получено дополнительно',money(row.settlement.balance)]]:[]),
    ])):'';
    const log=`<ul class="activity">${row.events.slice().reverse().map(event=>`<li>${escape(event.text)}<small>${date(event.at)}${event.role?' · '+roles[event.role].name:''}</small></li>`).join('')}</ul>`;
    const acts=[
      ...(row.issue?[['Выдача',date(row.issue.at)+' · '+row.issue.mileage.toLocaleString('ru')+' км']]:[]),
      ...(row.returned?[['Возврат',date(row.returned.at)+' · '+row.returned.mileage.toLocaleString('ru')+' км']]:[]),
    ];
    return `<p class="breadcrumb"><a href="#bookings">Заявки</a> / ${pin(row)}</p><div class="page-heading"><div><h1>Заявка ${pin(row)}</h1><p>${escape(row.client)} · ${escape(row.channel)}</p><div class="page-status">${badge(row.status)}</div></div></div>`+
      `<div class="details"><div class="stack">${notices}${panel('Действия по заявке',formFor(row))}${panel('История операций',log)}</div><div class="stack">${panel('Автомобиль и период',facts([['Автомобиль',car.name],['Госномер',car.plate],['Начало',date(row.start)],['Окончание',date(row.end)],...(row.contact?[['Контакт',escape(row.contact)]]:[]),...acts]))}${ledger}</div></div>`;
  }
  function render() {
    const {page,id}=route();
    const titles={home:'Рабочий стол',bookings:'Заявки',fleet:'Автопарк',new:'Новая заявка',booking:'Карточка заявки'};
    const selected=['new','booking'].includes(page)?'bookings':page;
    const views={home,bookings,fleet,new:newBooking,booking};
    const content=Object.hasOwn(views,page)?views[page](id):heading('Страница не найдена','',button('На рабочий стол','#home'));
    document.title=(titles[page]||'Прокат')+' · Прокат';
    app.innerHTML=`<div class="shell"><aside class="rail"><a class="brand" href="#home"><span class="brand-mark" aria-hidden="true">П</span><span class="brand-title">Прокат<span class="brand-note">Управление прокатом</span></span></a><nav aria-label="Разделы">${nav.map(([key,icon,label])=>`<a href="#${key}"${selected===key?' aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</a>`).join('')}</nav><div class="seat">${select('Рабочая роль','role',Object.entries(roles).map(([id,r])=>[id,r.name]),role)}</div></aside><div><header class="topbar"><strong>${roles[role].name}</strong><span class="branch">Пункт проката · Сургут</span></header><main id="main">${startupError?`<p class="form-error" role="alert">${escape(startupError)} Изменения сохранять нельзя.</p>`:''}${content}</main></div></div>`;
    updateEstimate();
  }
  function updateEstimate() {
    const form=app.querySelector('form[data-operation="new"],form[data-operation="return"]');
    if(!form) return;
    const values=new FormData(form);
    if(form.dataset.operation==='new') {
      const car=carOf(values.get('car'));
      const period=days(values.get('start'),values.get('end'));
      const conflict=blockers(state,car?.id,values.get('start'),values.get('end'));
      app.querySelector('#booking-estimate').textContent=period>0&&car
        ?(conflict?'Автомобиль занят по заявке '+pin(conflict)+'.':'Расчёт аренды: '+money(period*car.rate)+' за '+period+' сут.')
        :'Укажите начало и конец проката.';
      return;
    }
    const row=state.bookings.find(entry=>entry.id===Number(form.dataset.id));
    const fee=Math.max(0,row.issue.fuel-Number(values.get('fuel')))*300;
    app.querySelector('#return-estimate').textContent='Доплата за топливо: '+money(fee)+'. Всего доплат: '+money(fee+Number(values.get('additional')||0))+'.';
  }
  const readText = (values,key) => String(values.get(key)||'').trim();
  function amount(values,key,min,max) {
    const raw=readText(values,key);
    const n=Number(raw);
    if(!raw||!Number.isSafeInteger(n)||n<min||n>max) throw Error('Проверьте числовые поля формы.');
    return n;
  }
  function required(values,key) {
    if (!values.has(key)) throw Error('Подтвердите выполнение операции.');
  }
  function change(data,form,values) {
    const operation=form.dataset.operation;
    const now=localTime(Date.now());
    if(operation==='new') {
      if(role!=='manager') throw Error('Создание заявки доступно менеджеру.');
      const client=readText(values,'client'), car=readText(values,'car'), start=readText(values,'start'), end=readText(values,'end');
      if(!client) throw Error('Укажите ФИО клиента.');
      availability(data,car,start,end);
      const channel=readText(values,'channel');
      if(!['Офис','Сайт','Приложение'].includes(channel)) throw Error('Выберите канал заявки.');
      const row={id:data.nextId++,client,car,start,end,channel,contact:readText(values,'contact'),
        rate:carOf(car).rate,status:'new',events:[{at:now,role,text:'Заявка зарегистрирована'}]};
      data.bookings.push(row);
      return [row,'Заявка создана'];
    }
    const row=data.bookings.find(entry=>entry.id===Number(form.dataset.id));
    if(!row||row.events.length!==Number(form.dataset.revision)) throw Error('Заявка изменилась в другой вкладке. Откройте её заново.');
    const expected={confirm:'new',cancel:'new',contract:'confirmed',pay:'signed',issue:'ready',return:'issued',settle:'returned',close:'settled'};
    if(!Object.hasOwn(expected,operation)||expected[operation]!==row.status||stageRoles[row.status]!==role) throw Error('Операция недоступна на текущем этапе.');
    const next={confirm:['confirmed','Заявка подтверждена'],cancel:['cancelled','Заявка отменена'],contract:['signed','Договор сохранён'],pay:['ready','Аренда и залог получены'],issue:['issued','Автомобиль выдан'],return:['returned','Акт возврата оформлен'],settle:['settled','Расчёт проведён'],close:['closed','Договор закрыт']};
    switch(operation) {
      case 'confirm':
        required(values,'verified');
        availability(data,row.car,row.start,row.end,row.id);
        break;
      case 'contract':
        required(values,'signed');
        row.contract={deposit:amount(values,'deposit',0,1000000),rental:row.rate*days(row.start,row.end)};
        break;
      case 'pay':
        required(values,'received');
        row.payment={method:readText(values,'method'),at:now};
        break;
      case 'issue':
      case 'return': {
        const returning=operation==='return';
        const at=readText(values,'at');
        if(!Number.isFinite(epoch(at))||(returning&&epoch(at)<epoch(row.issue.at))) throw Error('Проверьте время операции.');
        if(!returning&&data.bookings.some(other=>other.id!==row.id&&other.car===row.car&&other.status==='issued')) throw Error('У этого автомобиля есть незакрытая выдача.');
        const mileage=amount(values,'mileage',returning?row.issue.mileage:latestMileage(data,row.car),9999999);
        const fuel=amount(values,'fuel',0,8);
        const condition=readText(values,'condition');
        if(returning) {
          const additional=amount(values,'additional',0,1000000);
          const reason=readText(values,'reason');
          if(additional&&!reason) throw Error('Укажите основание прочей доплаты.');
          const fuelFee=Math.max(0,row.issue.fuel-fuel)*300;
          row.returned={at,mileage,fuel,condition,additional,reason,fuelFee,total:fuelFee+additional};
        } else row.issue={at,mileage,fuel,condition};
        break;
      }
      case 'settle':
        required(values,'settled');
        row.settlement={refund:Math.max(0,row.contract.deposit-row.returned.total),balance:Math.max(0,row.returned.total-row.contract.deposit)};
        break;
    }
    const [status,message]=next[operation];
    row.status=status;
    row.events.push({at:now,role,text:message});
    return [row,message];
  }
  app.addEventListener('submit',async event=>{
    const form=event.target;
    if(!form.matches('form[data-operation]')) return;
    event.preventDefault();
    const errorEl=form.querySelector('.form-error');
    try {
      if(startupError) throw Error(startupError);
      if(form.dataset.operation==='cancel'&&!window.confirm('Отменить эту заявку?')) return;
      const values=new FormData(form);
      const commit=()=>{
        const nextState=localStorage.getItem(stateKey)?readState():structuredClone(state);
        const result=change(nextState,form,values);
        localStorage.setItem(stateKey,JSON.stringify(nextState));
        state=nextState;
        return result;
      };
      const [row,message]=navigator.locks?await navigator.locks.request(stateKey,commit):commit();
      flash=message;
      if(location.hash===linkTo(row)) render();
      else location.hash=linkTo(row);
    } catch(error) {
      errorEl.textContent=error.message;
      errorEl.hidden=false;
    }
  });
  app.addEventListener('input',event=>{
    if(event.target.id==='search') {
      query=event.target.value;
      app.querySelector('#results').innerHTML=results();
    }
    updateEstimate();
  });
  app.addEventListener('change',event=>{
    if(event.target.name==='role'&&Object.hasOwn(roles,event.target.value)) {
      role=event.target.value;
      try { localStorage.setItem(roleKey,role); } catch {}
      render();
    }
    if(event.target.name==='filter') {
      filter=event.target.value;
      app.querySelector('#results').innerHTML=results();
    }
    updateEstimate();
  });
  addEventListener('hashchange',()=>{
    const {page,id}=route();
    if(page==='bookings') filter=id==='queue'||Object.hasOwn(stages,id)?id:'';
    render();
    window.scrollTo(0,0);
  });
  addEventListener('storage',event=>{
    if(event.key!==stateKey) return;
    try { state=readState(); render(); } catch {}
  });
  const firstRoute=route();
  if(firstRoute.page==='bookings'&&(firstRoute.id==='queue'||Object.hasOwn(stages,firstRoute.id))) filter=firstRoute.id;
  render();
})();
