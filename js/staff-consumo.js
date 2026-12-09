'use strict';
(()=>{
 const C=window.CaseiraoStaff,F=window.CaseiraoFinance,money=C.currency;
 const call=(action,payload={})=>api('caseirao-staff',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:sessionStorage.getItem('caseirao_admin_pin')||'',action,payload})});
 const now=()=>C.day(new Date()),date=v=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'});
 let state={members:[],entries:[],products:[],addons:[]},selected=null,start=now().slice(0,8)+'01',end=now(),version=0;
 let printing=false;
 const pendingKey=id=>'caseirao_staff_pending_'+id;
 const pending=id=>{try{return JSON.parse(localStorage.getItem(pendingKey(id))||'null');}catch{return null;}};
 const oldWrite=btWrite;let printerQueue=Promise.resolve();btWrite=function(bytes){const next=printerQueue.then(()=>oldWrite(bytes));printerQueue=next.catch(()=>{});return next;};
 const currentMember=()=>state.members.find(m=>m.id===selected);
 function statement(){return C.build(currentMember(),state.entries,start,end);}
 async function send(request){
  const ids=[...new Set([request.member_id,...(request.shares||[]).map(p=>p.member_id)])];
  ids.forEach(id=>localStorage.setItem(pendingKey(id),JSON.stringify(request)));
  try{const r=await call(request.action||'post',request);ids.forEach(id=>localStorage.removeItem(pendingKey(id)));return r;}
  catch(e){if(e.httpStatus&&e.httpStatus<500)ids.forEach(id=>localStorage.removeItem(pendingKey(id)));throw e;}
 }
 async function reload(box){
  const id=++version;box.innerHTML='<div class="notice">Carregando fichas e saldos…</div>';
  try{const result=await call('snapshot');if(!box.isConnected||id!==version||adminTab!=='consumo')return;state=result;if(!selected||!currentMember())selected=state.members[0]?.id;paint(box);}
  catch(e){if(box.isConnected&&id===version){box.innerHTML='<div class="err">'+esc(e.message)+'</div><button class="secondary" id="staffRetry">Tentar novamente</button>';box.querySelector('#staffRetry').onclick=()=>reload(box);}}
 }
 const info=error=>error?.httpStatus&&error.httpStatus<500?error.message:'A resposta não foi confirmada. Volte à ficha e use “Conferir lançamento anterior” antes de lançar novamente.';
 function financeHistory(member){
  const entries=(state.finance_entries||[]).filter(entry=>entry.member_id===member.id
    && (!start||entry.competence>=start) && (!end||entry.competence<=end));
  const daily=member.payment_frequency==='daily';
  if(!daily&&!entries.length)return '';
  const formatDay=day=>day.split('-').reverse().join('/');
  return `<section class="staffLedger" aria-labelledby="staffFinanceHeading">
   <h3 id="staffFinanceHeading">Pagamentos vinculados ao Financeiro</h3>
   ${daily?`<p>Diária cadastrada de <b>${money(member.payment_base_cents)}</b>.</p>`:''}
   ${entries.length?`<p>Para quitar um lançamento em aberto, use “Dar baixa” no Financeiro.</p>`:''}
   ${entries.map(entry=>{
    const status=entry.voided_at?'Anulado':entry.paid_on?'Pago em '+formatDay(entry.paid_on):'Em aberto';
    return `<article class="staffEntry"><header><div><b>${esc(entry.description)}</b>
     <small>${formatDay(entry.competence)} · ${status}</small></div><strong>${money(entry.amount_cents)}</strong></header></article>`;
   }).join('')||'<p>Nenhum lançamento vinculado neste período.</p>'}
  </section>`;
 }
 function paint(box){
  const member=currentMember(),s=member?statement():null,unresolved=member&&pending(member.id);
  box.innerHTML=`<section class="staffHero"><div><small>CONTROLE INTERNO</small><h2>Consumo dos funcionários</h2><p>Uma ficha para cada pessoa, com produtos, pagamentos e saldo.</p></div><div><button class="secondary" id="staffRefresh">Atualizar</button><button class="secondary" id="staffNewMember">+ Funcionário</button></div></section><div class="staffMembers">${state.members.map(m=>`<button class="staffMember ${m.id===selected?'selected':''}" data-staff-member="${m.id}"><span class="staffAvatar">${esc(m.name.split(' ').map(p=>p[0]).slice(0,2).join(''))}</span><span><b>${esc(m.name)}</b><small>${Number(m.balance_cents)>0?'Saldo em aberto':'Conta em dia'}</small></span><strong class="${Number(m.balance_cents)>0?'staffDue':'staffPaid'}">${money(m.balance_cents)}</strong></button>`).join('')}</div>${s?`<section class="staffAccount"><header class="staffAccountHead"><div><small>FICHA INDIVIDUAL</small><h2>${esc(member.name)}</h2></div><div><small>SALDO ATUAL</small><b class="${s.current>0?'staffDue':'staffPaid'}">${money(s.current)}</b></div></header>${unresolved?'<div class="staffAlert"><b>Há um lançamento aguardando confirmação.</b><p>Confira a tentativa anterior para evitar duplicidade.</p><button class="primary" id="staffCheckPrevious">Conferir lançamento anterior</button><div id="staffPendingError"></div></div>':''}<div class="staffActions"><button class="primary" id="staffCharge" ${unresolved?'disabled':''}>+ Lançar consumo</button><button class="secondary" id="staffReceive" ${unresolved||s.current<=0?'disabled':''}>Receber da ficha</button><button class="secondary" id="staffGift" ${unresolved?'disabled':''}>Cortesia da casa</button><button class="secondary" data-payroll-member="${member.id}">Pagamento ao funcionário / recibo</button><button class="secondary" id="staffSplit" ${unresolved?'disabled':''}>Dividir consumo</button><button class="secondary" id="staffByValue" ${unresolved?'disabled':''}>Consumo por valor</button><button class="secondary" id="staffAdvance" ${unresolved?'disabled':''}>+ Vale em dinheiro / Pix</button></div><div class="staffFilters"><label>De<input type="date" class="in" id="staffStart" value="${start}"></label><label>Até<input type="date" class="in" id="staffEnd" value="${end}"></label><button class="secondary" id="staffAll">Todo o histórico</button><button class="secondary" id="staffMonth">Este mês</button></div><div class="staffPeriodCards"><article><span>Saldo anterior ao período</span><b>${money(s.opening)}</b></article><article><span>Consumo cobrado no período</span><b>${money(s.charged)}</b></article><article><span>Vales entregues no período</span><b>${money(s.advances)}</b></article><article><span>Pagamentos / compensações no período</span><b>${money(s.paid)}</b></article><article><span>Saldo no fim do período</span><b>${money(s.closing)}</b></article></div><div class="staffExport"><button class="primary" id="staffPrint">Bluetooth · Imprimir extrato</button><button class="secondary" id="staffConnect">Conectar Bluetooth</button><button class="secondary" id="staffPdf">Imprimir / PDF</button><button class="secondary" id="staffCsv">Baixar extrato CSV</button><small id="staffPrinterState">${typeof printerStatusText==='function'?esc(printerStatusText()):''}</small></div><p class="staffHint">O extrato inclui o saldo anterior. Os totais do período consideram as correções registradas. Cortesias não geram dívida. Este registro não envia pedidos para a cozinha.</p>${financeHistory(member)}<div class="staffLedger">${s.rows.length?s.rows.slice().reverse().map(e=>`<article class="staffEntry ${e.kind}"><header><div><span class="staffBadge">${esc(e.label)}</span>${e.reversed?'<span class="staffBadge corrected">Correção registrada</span>':''}<small>${esc(date(e.created_at))} · ${esc(e.actor)}</small></div><strong>${['payment','payroll_offset'].includes(e.kind)?'− ':['charge','advance'].includes(e.kind)?'+ ':''}${money(e.amount_cents)}</strong></header>${(e.items||[]).length?'<div class="staffItems">'+e.items.map(i=>`<div><span><b>${i.qty}× ${esc(i.name)}</b>${(i.addons||[]).length?'<small>+ '+i.addons.map(a=>esc(a.name)).join(' · ')+'</small>':''}${i.note?'<small>'+esc(i.note)+'</small>':''}</span><b>${money(i.total_cents)}</b></div>`).join('')+'</div>':''}${e.sharing?.shares?'<div class="staffSharedInfo"><b>Consumo dividido · total '+money(e.sharing.total_cents)+'</b><p>Sua parte: '+money(e.amount_cents)+'</p>'+e.sharing.shares.map(p=>'<small>'+esc(p.name)+': '+money(p.amount_cents)+'</small>').join('')+'</div>':''}${e.kind==='advance'?'<p>Vale entregue em '+esc(e.consumed_on)+'. Não é consumo de produto.</p>':''}${e.kind==='charge'||e.kind==='gift'?'<p>Consumido em '+esc(e.consumed_on)+'</p>':''}${e.method?'<p>Forma: <b>'+esc(e.method)+'</b></p>':''}${e.source?'<p>Corrige '+esc(C.labels[e.source.kind])+' de '+esc(date(e.source.created_at))+'.</p>':''}${e.note?'<p>'+esc(e.note)+'</p>':''}<footer><span>Saldo após o lançamento: <b>${money(e.balance_cents)}</b></span>${!e.reversed&&e.kind!=='reversal'&&!e.payroll_id?`<button class="staffCorrection" data-staff-reverse="${e.id}" ${unresolved?'disabled':''}>Corrigir lançamento</button>`:''}</footer></article>`).join(''):'<div class="staffEmpty"><b>Nenhum lançamento neste período.</b><p>Use “Lançar consumo” para começar a ficha.</p></div>'}</div></section>`:'<div class="notice">Cadastre um funcionário para começar.</div>'}`;
  box.querySelector('#staffRefresh').onclick=()=>reload(box);box.querySelector('#staffNewMember').onclick=()=>registerMember();
  box.querySelectorAll('[data-staff-member]').forEach(b=>b.onclick=()=>{selected=b.dataset.staffMember;paint(box);});
  if(!s)return;
  box.querySelector('#staffCharge').onclick=()=>openConsumption(false);box.querySelector('#staffGift').onclick=()=>openConsumption(true);box.querySelector('#staffReceive').onclick=openPayment;box.querySelector('#staffSplit').onclick=()=>openConsumption(false,true);box.querySelector('#staffByValue').onclick=()=>openByValue();box.querySelector('#staffAdvance').onclick=()=>openAdvance();
  const filter=()=>{const a=box.querySelector('#staffStart').value,b=box.querySelector('#staffEnd').value;if(a&&b&&a>b){alert('A data inicial precisa ser anterior à final.');return;}start=a;end=b;paint(box);};
  box.querySelector('#staffStart').onchange=filter;box.querySelector('#staffEnd').onchange=filter;
  box.querySelector('#staffAll').onclick=()=>{start='';end='';paint(box);};box.querySelector('#staffMonth').onclick=()=>{start=now().slice(0,8)+'01';end=now();paint(box);};
  box.querySelector('#staffPrint').onclick=()=>printBluetooth(s,box.querySelector('#staffPrint'));
  box.querySelector('#staffConnect').onclick=async()=>{try{await connectBluetoothPrinter();box.querySelector('#staffPrinterState').textContent=printerStatusText();}catch(e){alert(e.message||String(e));}};
  box.querySelector('#staffPdf').onclick=()=>printPdf(s);box.querySelector('#staffCsv').onclick=()=>exportCsv(s);
  box.querySelectorAll('[data-staff-reverse]').forEach(b=>b.onclick=()=>reverseEntry(b.dataset.staffReverse));
  if(unresolved)box.querySelector('#staffCheckPrevious').onclick=async()=>{const b=box.querySelector('#staffCheckPrevious');b.disabled=true;try{await send(unresolved);showAppToast('Lançamento conferido sem duplicar.','ok');await reload(box);}catch(e){box.querySelector('#staffPendingError').textContent=info(e);b.disabled=false;if(!pending(member.id))await reload(box);}};
 }
 const back=()=>{adminTab='consumo';renderAdmin();};
 function shell(title,content){modal(`<div class="sheeth"><div><h2>${esc(title)}</h2><div class="adminSub">${esc(currentMember()?.name||'Consumo de funcionários')}</div></div><button class="x" id="staffBack">←</button></div><div id="staffFormError" aria-live="polite"></div>${content}`,true);$('#staffBack').onclick=back;}
 async function saveOperation(kind,data,button,shares=null){
  if(pending(selected)||(shares||[]).some(p=>pending(p.member_id))){alert('Existe um lançamento pendente para uma das pessoas. Confira antes de continuar.');back();return;}
  const request={member_id:selected,kind:kind==='split'?'charge':kind,action:kind==='split'?'split':'post',data,request_id:crypto.randomUUID(),...(shares?{shares}:{})};button.disabled=true;button.textContent='Salvando…';
  try{await send(request);showAppToast('Lançamento registrado.','ok');back();}
  catch(e){$('#staffFormError').innerHTML='<div class="err">'+esc(info(e))+'</div>';button.disabled=!!pending(selected);button.textContent=pending(selected)?'Volte à ficha para conferir':'Tentar novamente';}
 }
 function openConsumption(gift,shared=false){
  if(pending(selected)){back();return;}
  const picked=new Map(),addons=new Map(),notes=new Map();
  const unit=p=>Math.round((Number(p.promo_price)>0?Number(p.promo_price):Number(p.price||0))*100)+(addons.get(p.id)||[]).reduce((sum,id)=>sum+Math.round(Number(state.addons.find(a=>a.id===id)?.price||0)*100),0);
  const total=()=>state.products.reduce((sum,p)=>sum+(picked.get(p.id)||0)*unit(p),0);
  const catalog = new Map((admin?.products || []).map(product => [String(product.id), product]));
  const products = state.products.map(product => {
   const details = catalog.get(String(product.id));
   return {
    ...product,
    category: String(details?.category || product.category || 'Outros').trim() || 'Outros',
    image_url: String(details?.image_url || product.image_url || '').trim(),
   };
  });
  products.sort((a,b) => a.name.localeCompare(b.name,'pt-BR'));
  const categories = [...new Set(products.map(product => product.category))].sort((a,b) => a.localeCompare(b,'pt-BR'));
  const normalizeSearch = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim();
  const cards = products.map(product => `
   <article data-staff-product="${esc(product.id)}">
    <div class="staffProductPhoto">
     <span aria-hidden="true">Sem foto</span>
     ${product.image_url ? `<img src="${esc(product.image_url)}" alt="" loading="lazy" decoding="async">` : ''}
    </div>
    <div class="staffProductInfo">
     <small>${esc(product.category)}</small>
     <b>${esc(product.name)}</b>
     <strong data-staff-unit>${money(unit(product))}</strong>
     ${product.stock_enabled ? `<small>${Number(product.stock_quantity)>0 ? Number(product.stock_quantity)+' em estoque' : 'Sem estoque'}</small>` : ''}
    </div>
    <div class="staffQty">
     <button type="button" data-step="-1" aria-label="Remover uma unidade de ${esc(product.name)}" disabled>−</button>
     <b data-staff-quantity>0</b>
     <button type="button" data-step="1" aria-label="Adicionar uma unidade de ${esc(product.name)}" ${product.stock_enabled&&product.stock_quantity<=0?'disabled':''}>+</button>
    </div>
    <details class="staffCustomize">
     <summary>Adicionais e observação</summary>
     <div>
      ${state.addons.map(addon => `<label><input type="checkbox" data-staff-addon value="${esc(addon.id)}"> ${esc(addon.name)} · ${fmt(addon.price)}</label>`).join('')}
      <input class="in" data-staff-note aria-label="Observação de ${esc(product.name)}" placeholder="Observação do item" maxlength="200">
     </div>
    </details>
   </article>`).join('');
  const description = gift?'Os produtos ficam registrados como cortesia e não aumentam a dívida.':shared?'Selecione os produtos e distribua o valor. Cada ficha receberá apenas a parte correspondente.':'Os produtos selecionados serão somados à ficha deste funcionário.';
  shell(gift?'Registrar cortesia':shared?'Dividir consumo entre pessoas':'Lançar consumo',`
   <div class="staffConsumption">
    <div class="staffFormInfo">${description}</div>
    <div class="staffFilters staffCatalogFilters">
     <label>Buscar produto<input type="search" class="in" id="staffProductSearch" placeholder="Digite o nome do produto"></label>
     <label>Categoria<select class="in" id="staffProductCategory"><option value="">Todas as categorias</option>${categories.map(category => `<option value="${esc(category)}">${esc(category)}</option>`).join('')}</select></label>
     <label>Data do consumo<input type="date" id="staffConsumedOn" class="in" value="${now()}" max="${now()}"></label>
    </div>
    <div id="staffProductResults" class="staffProductResults" role="status"></div>
    <div class="staffProductList">${cards}</div>
    ${shared?sharingHtml():''}
    <div class="field"><label for="staffConsumptionNote">${gift?'Motivo da cortesia (obrigatório)':'Observação do lançamento'}</label><input class="in" id="staffConsumptionNote" maxlength="400" placeholder="${gift?'Ex.: refeição liberada pela casa':'Ex.: consumo no intervalo'}"></div>
    <div class="staffSaveBar"><span>${gift?'Valor de referência':'Total a cobrar'}<b id="staffCartTotal">${money(0)}</b></span><button class="primary" id="staffSaveConsumption" disabled>${gift?'Registrar cortesia':shared?'Salvar divisão nas fichas':'Lançar na ficha'}</button></div>
   </div>`);
  const update = () => {
   const cents = total();
   $('#staffCartTotal').textContent = money(cents);
   $('#staffSaveConsumption').disabled = cents<=0;
   if(shared)updateSharing(cents);
  };
  if(shared)bindSharing(total);
  const rows = [...document.querySelectorAll('[data-staff-product]')].map((card,index) => {
   const product = products[index];
   const id = product.id;
   const max = product.stock_enabled ? Math.max(0,Number(product.stock_quantity)||0) : 999;
   const minus = card.querySelector('[data-step="-1"]');
   const plus = card.querySelector('[data-step="1"]');
   const count = card.querySelector('[data-staff-quantity]');
   const photo = card.querySelector('img');
   if(photo){
    photo.onerror = () => photo.remove();
    if(photo.complete&&!photo.naturalWidth)photo.remove();
   }
   function setQuantity(quantity){
    picked.set(id,quantity);
    count.textContent = quantity;
    minus.disabled = quantity===0;
    plus.disabled = quantity>=max;
    card.classList.toggle('staffProductSelected',quantity>0);
    update();
   }
   plus.disabled = max===0;
   minus.onclick = () => setQuantity(Math.max(0,(picked.get(id)||0)-1));
   plus.onclick = () => setQuantity(Math.min(max,(picked.get(id)||0)+1));
   const choices = [...card.querySelectorAll('[data-staff-addon]')];
   choices.forEach(input => input.onchange = () => {
    addons.set(id,choices.filter(input => input.checked).map(input => input.value));
    card.querySelector('[data-staff-unit]').textContent = money(unit(product));
    update();
   });
   const note = card.querySelector('[data-staff-note]');
   note.oninput = () => notes.set(id,note.value);
   return {card,category:product.category,search:normalizeSearch(product.name+' '+product.category)};
  });
  const search = $('#staffProductSearch');
  const category = $('#staffProductCategory');
  function filterProducts(){
   const terms = normalizeSearch(search.value).split(/\s+/).filter(Boolean);
   let visible = 0;
   for(const row of rows){
    row.card.hidden = (category.value!==''&&row.category!==category.value)||!terms.every(term => row.search.includes(term));
    if(!row.card.hidden)visible++;
   }
   $('#staffProductResults').textContent = rows.length===0 ? 'Nenhum produto ativo no cardápio.' : visible===0 ? 'Nenhum produto encontrado. Tente outro nome ou categoria.' : visible===1 ? '1 produto' : visible+' produtos';
  }
  search.oninput = filterProducts;
  category.onchange = filterProducts;
  filterProducts();
  $('#staffSaveConsumption').onclick=()=>{const note=$('#staffConsumptionNote').value.trim(),consumed_on=$('#staffConsumedOn').value;if(!consumed_on||consumed_on>now()){alert('Confira a data do consumo.');return;}if(gift&&note.length<3){alert('Informe o motivo da cortesia.');return;}const items=state.products.filter(p=>picked.get(p.id)>0).map(p=>({product_id:p.id,qty:picked.get(p.id),addon_ids:addons.get(p.id)||[],note:notes.get(p.id)||''}));let shares=null;if(shared){try{shares=readShares(total());}catch(e){alert(e.message);return;}}if(!confirm(shared?'Salvar a divisão de '+money(total())+' entre '+shares.length+' pessoas?':(gift?'Registrar cortesia de ':'Lançar ')+money(total())+' para '+currentMember().name+'?'))return;saveOperation(shared?'split':gift?'gift':'charge',{items,expected_cents:total(),note,consumed_on},$('#staffSaveConsumption'),shares);};
 }
 function sharingHtml(){return `<section class="staffSharing"><h3>Quanto fica para cada pessoa?</h3><p>Marque os participantes e informe cada parte, ou divida igualmente.</p><div class="staffShares">${state.members.map(m=>`<div><label><input type="checkbox" data-staff-share="${m.id}" ${m.id===selected?'checked':''} ${pending(m.id)?'disabled':''}> ${esc(m.name)}</label><input class="in" data-staff-share-amount="${m.id}" inputmode="decimal" placeholder="0,00" aria-label="Parte de ${esc(m.name)}" ${m.id===selected?'':'disabled'}></div>`).join('')}</div><button class="secondary" id="staffEqualShares">Dividir igualmente</button><div id="staffShareTotal" aria-live="polite"></div><small>Para incluir outra pessoa, cadastre em “+ Funcionário” antes de iniciar.</small></section>`;}
 function chosenShares(){return [...document.querySelectorAll('[data-staff-share]')].filter(e=>e.checked);}
 function updateSharing(total){const sum=[...document.querySelectorAll('[data-staff-share-amount]')].filter(e=>!e.disabled).reduce((sum,e)=>sum+(C.amount(e.value)||0),0),el=$('#staffShareTotal');if(el){el.textContent='Total: '+money(total)+' · Distribuído: '+money(sum)+' · Diferença: '+money(total-sum);el.className=sum===total&&total>0?'staffSplitBalanced':'staffSplitUnbalanced';}}
 function bindSharing(getTotal){
  document.querySelectorAll('[data-staff-share]').forEach(e=>e.onchange=()=>{const field=[...document.querySelectorAll('[data-staff-share-amount]')].find(a=>a.dataset.staffShareAmount===e.dataset.staffShare);field.disabled=!e.checked;updateSharing(getTotal());});
  document.querySelectorAll('[data-staff-share-amount]').forEach(e=>e.oninput=()=>updateSharing(getTotal()));
  $('#staffEqualShares').onclick=()=>{const people=chosenShares();try{const values=C.divideEqual(getTotal(),people.length);people.forEach((p,i)=>{document.querySelector('[data-staff-share-amount="'+p.dataset.staffShare+'"]').value=(values[i]/100).toFixed(2).replace('.',',');});updateSharing(getTotal());}catch(e){alert(e.message);}};updateSharing(getTotal());
 }
 function readShares(total){const people=chosenShares();if(people.length<2)throw new Error('Selecione pelo menos duas pessoas.');const shares=people.map(p=>({member_id:p.dataset.staffShare,amount_cents:C.amount(document.querySelector('[data-staff-share-amount="'+p.dataset.staffShare+'"]').value)}));if(shares.some(p=>!p.amount_cents))throw new Error('Informe uma parte positiva para cada participante.');if(shares.reduce((sum,p)=>sum+p.amount_cents,0)!==total)throw new Error('A soma das partes precisa fechar exatamente o total do consumo.');return shares;}
 function openByValue(){
  if(pending(selected)){back();return;}
  shell('Consumo por valor',`<div class="staffFormInfo">Use para registrar uma parte de produto, consumo avulso ou valor combinado. Para dinheiro entregue ao funcionário, use “Vale”.</div><div class="field"><label>Descrição do consumo</label><input id="staffValueDescription" class="in" maxlength="200" placeholder="Ex.: metade da Coca de litro"></div><div class="field"><label>Valor total deste consumo</label><input id="staffValueAmount" class="in" inputmode="decimal" placeholder="Ex.: 5,00"></div><div class="field"><label>Data do consumo</label><input id="staffValueDate" class="in" type="date" value="${now()}" max="${now()}"></div><label class="staffToggle"><input id="staffValueShared" type="checkbox"> Dividir este valor entre várias pessoas</label><div id="staffValueSharing" hidden>${sharingHtml()}</div><div class="field"><label>Observação</label><input id="staffValueNote" class="in" maxlength="400"></div><button id="staffSaveValue" class="primary">Salvar consumo</button>`);
  const total=()=>C.amount($('#staffValueAmount').value)||0;bindSharing(total);$('#staffValueAmount').oninput=()=>updateSharing(total());$('#staffValueShared').onchange=()=>{$('#staffValueSharing').hidden=!$('#staffValueShared').checked;};
  $('#staffSaveValue').onclick=()=>{const amount=total(),description=$('#staffValueDescription').value.trim(),consumed_on=$('#staffValueDate').value;let shares=null;if(!amount||description.length<3||!consumed_on||consumed_on>now()){alert('Confira a descrição, o valor e a data do consumo.');return;}if($('#staffValueShared').checked){try{shares=readShares(amount);}catch(e){alert(e.message);return;}}if(!confirm(shares?'Salvar '+money(amount)+' dividido entre '+shares.length+' pessoas?':'Lançar '+money(amount)+' na ficha de '+currentMember().name+'?'))return;saveOperation(shares?'split':'charge',{manual:true,amount_cents:amount,description,note:$('#staffValueNote').value.trim(),consumed_on},$('#staffSaveValue'),shares);};
 }
 function openAdvance(){
  if(pending(selected)){back();return;}
  shell('Registrar vale em dinheiro / Pix',`<div class="staffFormInfo">Registre somente o dinheiro ou Pix que você já entregou ao funcionário. O vale aumenta o saldo a devolver e fica separado dos produtos consumidos.</div><div class="field"><label>Valor entregue</label><input id="staffAdvanceAmount" class="in" inputmode="decimal" placeholder="Ex.: 50,00"></div><div class="field"><label>Como o vale foi entregue?</label><select id="staffAdvanceMethod" class="sel"><option>Dinheiro</option><option>Pix</option></select></div><div class="field"><label>Data da entrega</label><input id="staffAdvanceDate" class="in" type="date" value="${now()}" max="${now()}"></div><div class="field"><label>Motivo do vale</label><input id="staffAdvanceNote" class="in" maxlength="400" placeholder="Ex.: vale solicitado pelo funcionário"></div><button id="staffSaveAdvance" class="primary">Confirmar vale entregue</button>`);
  $('#staffSaveAdvance').onclick=()=>{const amount=C.amount($('#staffAdvanceAmount').value),note=$('#staffAdvanceNote').value.trim(),consumed_on=$('#staffAdvanceDate').value,method=$('#staffAdvanceMethod').value;if(!amount||note.length<3||!consumed_on||consumed_on>now()){alert('Confira o valor, a data e o motivo do vale.');return;}if(!confirm('Você já entregou '+money(amount)+' em '+method+' para '+currentMember().name+'?'))return;saveOperation('advance',{amount_cents:amount,note,method,consumed_on},$('#staffSaveAdvance'));};
 }
 function openPayment(){
  const m=currentMember();if(pending(selected)){back();return;}
  shell('Registrar pagamento',`<div class="staffBalancePanel"><span>Saldo atual de ${esc(m.name)}</span><b>${money(m.balance_cents)}</b></div><div class="field"><label>Valor que foi recebido</label><input class="in" id="staffPaymentAmount" inputmode="decimal" placeholder="Ex.: 20,00"></div><button class="secondary" id="staffPayFull">Preencher saldo total</button><div class="field"><label>Forma de pagamento recebida</label><select class="sel" id="staffPaymentMethod"><option>Pix</option><option>Dinheiro</option><option>Cartão de débito</option><option>Cartão de crédito</option></select></div><div class="field"><label>Observação</label><input class="in" id="staffPaymentNote" maxlength="400" placeholder="Opcional"></div><p class="staffHint">Registre somente após conferir que recebeu. O saldo restante continua em aberto.</p><button class="primary" id="staffSavePayment">Confirmar pagamento recebido</button>`);
  $('#staffPayFull').onclick=()=>$('#staffPaymentAmount').value=(Number(m.balance_cents)/100).toFixed(2).replace('.',',');
  $('#staffSavePayment').onclick=()=>{const amount=C.amount($('#staffPaymentAmount').value);if(!amount||amount>Number(m.balance_cents)){alert('Informe um valor positivo até o saldo em aberto.');return;}const method=$('#staffPaymentMethod').value;if(!confirm('Confirma que recebeu '+money(amount)+' em '+method+' de '+m.name+'?'))return;saveOperation('payment',{amount_cents:amount,method,note:$('#staffPaymentNote').value.trim()},$('#staffSavePayment'));};
 }
 function reverseEntry(id){
  const entry=state.entries.find(e=>e.id===id);if(!entry||pending(selected))return;
  shell('Corrigir lançamento',`<div class="staffFormInfo"><b>${esc(C.labels[entry.kind])} · ${money(entry.amount_cents)}</b><p>${esc(date(entry.created_at))}</p><p>A correção mantém o original no histórico e registra o ajuste. Não transfere nem devolve dinheiro automaticamente.</p></div><div class="field"><label>Motivo da correção</label><input class="in" id="staffReverseNote" maxlength="400" placeholder="Ex.: produto lançado por engano"></div><button class="primary" id="staffConfirmReverse">Confirmar correção</button>`);
  $('#staffConfirmReverse').onclick=()=>{const note=$('#staffReverseNote').value.trim();if(note.length<3){alert('Informe o motivo.');return;}if(confirm('Confirma o estorno deste registro?'))saveOperation('reversal',{entry_id:id,note},$('#staffConfirmReverse'));};
 }
 function registerMember(){
  shell('Cadastrar funcionário',`<div class="field"><label>Nome completo</label><input class="in" id="staffMemberName" maxlength="100"></div><button class="primary" id="staffSaveMember">Cadastrar</button>`);
  $('#staffSaveMember').onclick=async()=>{const name=$('#staffMemberName').value.trim(),b=$('#staffSaveMember');if(name.length<2)return;try{b.disabled=true;const r=await call('register',{name});selected=r.member_id;back();}catch(e){$('#staffFormError').innerHTML='<div class="err">'+esc(e.message)+'</div>';b.disabled=false;}};
 }
 async function freshStatement(s){const r=await call('snapshot',{member_id:s.member.id}),m=r.members.find(m=>m.id===s.member.id);if(!m)throw new Error('Funcionário não encontrado. Atualize a ficha.');return C.build(m,r.entries,s.start,s.end);}
 async function printBluetooth(s,button){
  if(printing)return;if(!printerConnected()){alert('Conecte a impressora pelo botão “Conectar Bluetooth” antes de imprimir.');return;}
  printing=true;button.disabled=true;try{s=await freshStatement(s);const width=printerTextWidth(),lines=C.receipt(s,date(new Date()),width).flatMap(l=>wrapReceipt(stripAccents(l),width));const text=lines.join('\n')+'\n\n\n';const bytes=new TextEncoder().encode(text),out=new Uint8Array(bytes.length+5);out.set([27,64]);out.set(bytes,2);out.set([27,100,3],bytes.length+2);await btWrite(out);showAppToast('Extrato enviado à impressora.','ok');}catch(e){alert(e.message||String(e));}finally{printing=false;button.disabled=false;}
 }
 async function printPdf(s){
  const win=window.open('','_blank');if(!win){alert('Permita a abertura da janela de impressão.');return;}
  try{s=await freshStatement(s);}catch(e){win.close();alert(e.message||String(e));return;}
  const lines=C.receipt(s,date(new Date())).join('\n');win.document.write('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Extrato · '+esc(s.member.name)+'</title><style>body{font:14px Arial;margin:24px;color:#4b3020}pre{font:13px monospace;white-space:pre-wrap;line-height:1.5}button{padding:12px;border:0;background:#7d5109;color:#fff3e0;border-radius:8px}@media print{button{display:none}@page{margin:15mm}}</style><button onclick="window.print()">Imprimir / Salvar em PDF</button><pre>'+esc(lines)+'</pre></html>');win.document.close();
 }
 async function exportCsv(s){
  try{s=await freshStatement(s);}catch(e){alert(e.message||String(e));return;}
  const rows=[['Funcionário',s.member.name],['Período',s.start+' a '+s.end],['Saldo anterior',F.decimal(s.opening)],['Saldo final do período',F.decimal(s.closing)],['Saldo atual',F.decimal(s.current)],[],['Data registrada','Data do consumo / entrega','Tipo','Valor','Variação do saldo','Forma','Produtos / adicionais','Observação','Responsável','Saldo após registro','ID','Corrige ID','Divisão ID','Total compartilhado','Participantes e partes'],...s.rows.map(e=>[date(e.created_at),e.consumed_on,e.label,F.decimal(e.amount_cents),F.decimal(e.debt_delta_cents),e.method,(e.items||[]).map(i=>i.qty+'x '+i.name+((i.addons||[]).length?' + '+i.addons.map(a=>a.name).join(', '):'')+' · '+money(i.total_cents)).join(' | '),e.note,e.actor,F.decimal(e.balance_cents),e.id,e.reverses_id,e.group_id,e.sharing?.total_cents?F.decimal(e.sharing.total_cents):'',(e.sharing?.shares||[]).map(p=>p.name+': '+money(p.amount_cents)).join(' | ')])];
  const url=URL.createObjectURL(new Blob([F.csv(rows)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='caseirao-consumo-'+s.member.name.replace(/[^a-zA-Z0-9]/g,'-')+'-'+now()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }
 const baseTab=renderAdminTab;renderAdminTab=function(){if(adminTab!=='consumo')return baseTab();const box=$('#admContent');if(box)reload(box);};
 window.CaseiraoStaffUI={printPdf,printBluetooth,exportCsv};
})();
