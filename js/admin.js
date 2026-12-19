'use strict';
/* CORRECOES ADM CASEIRAO */
function shiftOrders(){
  if(!admin?.open_shift)return [];
  const opened=Date.parse(admin.open_shift.opened_at||0);
  return (admin.orders||[]).filter(o=>!o.archived_at&&(o.shift_id===admin.open_shift.id||!opened||Date.parse(o.created_at)>=opened));
}
function orderPaymentConfirmed(o){
  const method=String(o?.payment||'').trim().toLowerCase();
  const requiresConfirmation=['pix','cartão online crédito','cartão online débito'].includes(method);
  return !requiresConfirmation||(String(o?.payment_status||'').toLowerCase()==='confirmed'&&Number(o?.additional_payment_due||0)<=0);
}
function orderCountsAsSale(o){return o?.status!=='cancelado'&&orderPaymentConfirmed(o)}
function customerWhatsAppNumber(phone){
  let digits=String(phone||'').replace(/\D/g,'');
  if(digits.startsWith('00'))digits=digits.slice(2);
  if(digits.startsWith('55')&&(digits.length===12||digits.length===13))return digits;
  if(digits.length===10||digits.length===11)return '55'+digits;
  if(digits.length===8||digits.length===9)return '5586'+digits;
  return '';
}
const useWhatsAppBusinessApp=navigator.userAgentData?.platform==='Android'
  || /Android/i.test(navigator.userAgent)
  || (/Linux/i.test(navigator.userAgent)&&navigator.maxTouchPoints>1&&window.matchMedia('(pointer: coarse)').matches);
const customerWhatsAppTarget=useWhatsAppBusinessApp?'_self':'_blank';
const customerWhatsAppName=useWhatsAppBusinessApp?'WhatsApp Business':'WhatsApp Web';

function customerWhatsAppContactUrl(phone,message=''){
  const number=customerWhatsAppNumber(phone);
  if(!number)return '';
  const query='phone='+number+'&text='+encodeURIComponent(message);
  if(useWhatsAppBusinessApp){
    const fallback=encodeURIComponent('https://play.google.com/store/apps/details?id=com.whatsapp.w4b');
    return `intent://send?${query}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=${fallback};end`;
  }
  return 'https://web.whatsapp.com/send?'+query;
}
function orderDisplayTotal(order){
  const cardTotal = order.caseirao_card_total_cents;
  if(order.payment === 'Cartão Caseirão' && Number.isSafeInteger(cardTotal) && cardTotal >= 0){
    return cardTotal / 100;
  }
  return order.total;
}
function customerWhatsAppMessage(order, status=order.status, stopsAhead=0){
  const message = customerWhatsAppStatusMessage(order, status, stopsAhead);
  if(status !== 'confirmado' && status !== 'cancelado' && order.payment === 'Cartão Caseirão'
    && Number.isSafeInteger(order.caseirao_card_total_cents) && order.caseirao_card_total_cents >= 0){
    return message + '\n\n' + `*Total no Cartão Caseirão: ${fmt(orderDisplayTotal(order))}*`;
  }
  return message;
}
function customerWhatsAppStatusMessage(order, status, stopsAhead){
  const name=String(order.customer_name||'').trim().split(/\s+/)[0];
  const greeting=name?`Oi, ${name}!`:'Oi!';
  const lead=name?`${name}, seu pedido`:'Seu pedido';
  const number=String(order.order_number??'').trim();
  const reference=number?` #${number}`:'';

  switch(status){
    case 'novo':
      return `${greeting} Aqui é do Caseirão Burger. Recebemos seu pedido${reference} e já vamos conferir. Assim que ele for aceito, te avisamos por aqui!`;
    case 'confirmado': {
      const items=(Array.isArray(order.order_items)?order.order_items:[]).map(item=>{
        const note=String(item.note||'').trim();
        const addons=(Array.isArray(item.order_item_addons)?item.order_item_addons:[])
          .map(addon=>String(addon.addon_name||'').trim()).filter(Boolean);
        return [
          `• ${Number(item.quantity)||1}× ${item.product_name||'Item'}${note?` — ${note}`:''}`,
          ...addons.map(addon=>`  + ${addon}`)
        ].join('\n');
      });
      const amount=orderDisplayTotal(order);
      const total=amount!=null&&amount!==''&&Number.isFinite(Number(amount))
        ?`*Total: ${fmt(amount)}${order.type?` · ${orderTypeLabel(order.type)}`:''}*`:'';
      return [
        `${greeting} Seu pedido${reference} foi aceito pelo Caseirão Burger 🍔`,
        items.length?`Você pediu:\n${items.join('\n')}`:'',
        [total,'Assim que seu lanche estiver pronto, te avisamos!'].filter(Boolean).join('\n')
      ].filter(Boolean).join('\n\n');
    }
    case 'preparando':
      return `${lead}${reference} já está na chapa! A equipe do Caseirão começou a preparar seu lanche 🍔`;
    case 'pronto':
      if(order.type==='delivery')return `${lead}${reference} ficou pronto! Agora ele está aguardando o entregador sair. Te avisamos assim que estiver a caminho 🛵`;
      if(order.type==='pickup')return `${lead}${reference} já está pronto pra retirada! Pode passar no Caseirão Burger, na Av. Monsenhor Mateus, 340, no bairro Flores.`;
      if(order.type==='counter')return `${lead}${reference} já está pronto! Pode buscar no balcão do Caseirão Burger 🍔`;
      return `${lead}${reference} já está pronto! A equipe do Caseirão vai levar até sua mesa 🍔`;
    case 'em_rota':
      if(order.type==='delivery'&&Number.isInteger(stopsAhead)&&stopsAhead>0){
        const stops=stopsAhead===1?'1 entrega':`${stopsAhead} entregas`;
        return `🛵 ${lead}${reference} saiu para entrega!\n\n📍 *Tem ${stops} na sua frente nesta rota.* Assim que o entregador concluir ${stopsAhead===1?'essa parada':'essas paradas'}, ele segue para o seu endereço.`;
      }
      return `${lead}${reference} saiu para entrega e já está a caminho! Se precisar passar alguma referência pro entregador, pode responder por aqui.`;
    case 'entregue':
      return `${lead}${reference} foi finalizado. Valeu por pedir no Caseirão Burger! Bom apetite 🍔`;
    case 'cancelado':
      return `${name?`Oi, ${name}.`:'Oi.'} Seu pedido${reference} foi cancelado. Se quiser saber mais ou fazer um novo pedido, pode falar com a gente por aqui.`;
    default:
      return `${greeting} Aqui é do Caseirão Burger. Estamos falando sobre seu pedido${reference}.`;
  }
}
function customerWhatsAppUrl(order,status=order.status,stopsAhead=0){
  return customerWhatsAppContactUrl(order.customer_phone,customerWhatsAppMessage(order,status,stopsAhead));
}
function customerWhatsAppRouteOrder(order,status=order.status){
  return status==='em_rota'&&order.status==='em_rota'&&order.type==='delivery'?String(order.id||''):'';
}

let whatsappWebConnectionPrepared=false;
function prepareWhatsAppWebConnection(){
  if(useWhatsAppBusinessApp||whatsappWebConnectionPrepared)return;
  whatsappWebConnectionPrepared=true;
  const hint=document.createElement('link');
  hint.rel='preconnect';
  hint.href='https://web.whatsapp.com';
  document.head.append(hint);
}

const whatsappRouteLookups=new WeakMap();
function getWhatsAppRouteQueue(link,id){
  const key=link.closest('details.orderDetailed')||link;
  const cached=whatsappRouteLookups.get(key);
  const now=Date.now();
  if(cached?.id===id&&(!cached.ready||now-cached.finishedAt<10000))return cached;

  const lookup={id,ready:false};
  let timer;
  lookup.request=Promise.race([
    Promise.resolve().then(()=>driverAppApi('admin_route_queue',{order_id:id},true)),
    new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000);})
  ]).catch(()=>null).then(result=>{
    clearTimeout(timer);
    lookup.result=result;
    lookup.ready=true;
    lookup.finishedAt=Date.now();
    return result;
  });
  whatsappRouteLookups.set(key,lookup);
  return lookup;
}

if(useWhatsAppBusinessApp){
  const prefetchWhatsAppRoute=event=>{
    const link=event.target.closest?.('a[data-whatsapp-route-order]');
    if(link?.dataset.whatsappRouteOrder)getWhatsAppRouteQueue(link,link.dataset.whatsappRouteOrder);
  };
  document.addEventListener('pointerover',prefetchWhatsAppRoute,true);
  document.addEventListener('focusin',prefetchWhatsAppRoute,true);
}

document.addEventListener('click',async event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const summary=event.target.closest?.('.orderSummary');
  const card=summary?.closest('details.orderDetailed');
  if(card&&!card.open&&!event.target.closest('a,button,input,select,textarea')){
    const link=card.querySelector('a[data-whatsapp-route-order]');
    if(link){
      prepareWhatsAppWebConnection();
      if(link.dataset.whatsappRouteOrder)getWhatsAppRouteQueue(link,link.dataset.whatsappRouteOrder);
    }
    return;
  }

  const link=event.target.closest?.('a[data-whatsapp-route-order]');
  const id=link?.dataset.whatsappRouteOrder;
  if(!id)return;
  const order=(admin?.orders||[]).find(item=>String(item.id)===id);
  if(!order||!customerWhatsAppRouteOrder(order))return;
  const lookup=getWhatsAppRouteQueue(link,id);
  const routeUrl=result=>customerWhatsAppUrl(order,'em_rota',Number(result?.stops_ahead||0));
  if(useWhatsAppBusinessApp){
    if(lookup.ready){
      link.href=routeUrl(lookup.result);
      return;
    }
    // Chrome needs a fresh tap to launch the app after an asynchronous lookup.
    event.preventDefault();
    event.stopPropagation();
    if(link.getAttribute('aria-busy')==='true')return;
    const originalLabel=link.textContent;
    link.setAttribute('aria-busy','true');
    link.textContent='Consultando rota…';
    link.href=routeUrl(await lookup.request);
    link.removeAttribute('aria-busy');
    link.textContent=originalLabel;
    showAppToast('Mensagem pronta. Toque novamente para abrir o WhatsApp Business.','ok');
    return;
  }
  const destination=window.open('about:blank','_blank');
  if(!destination)return;
  event.preventDefault();
  event.stopPropagation();
  destination.opener=null;
  destination.document.title='Abrindo WhatsApp';
  destination.document.body.textContent='Consultando a rota…';
  destination.location.replace(routeUrl(await lookup.request));
},true);
function driverReadyWhatsAppHtml(order){
  if(order.type!=='delivery'||order.status!=='pronto'||order.archived_at||!orderPaymentConfirmed(order))return '';
  const name=String(order.customer_name||'').trim();
  const customer=name?' de '+name:'';
  const message=`🚨 *ATENÇÃO, ENTREGADOR!*\n\nO pedido #${order.order_number}${customer} já está pronto e aguardando retirada. Favor realizar a entrega o quanto antes. 🛵💨\n\nAdministração | Caseirão Burger`;
  const url=customerWhatsAppContactUrl('86994982140',message);
  return `<a class="driverReadyWhatsApp" href="${esc(url)}" target="${customerWhatsAppTarget}" rel="noopener" data-driver-ready-whatsapp>🛵 AVISAR ENTREGADOR</a>`;
}
function driverAddressWhatsAppUrl(o){
  if(o.type!=='delivery')return '';
  const address=orderAddress(o);
  if(!address)return '';
  const items=(Array.isArray(o.order_items)?o.order_items:[]).map(it=>{
    const addons=(Array.isArray(it.order_item_addons)?it.order_item_addons:[])
      .map(a=>`   + ${a.addon_name}${Number(a.price||0)>0?` (${fmt(a.price)})`:''}`);
    const note=it.note?`   *OBS. DO ITEM:* ${it.note}`:'';
    return [`*${Number(it.quantity||1)}x ${it.product_name||'Item'}*`,...addons,note].filter(Boolean).join('\n');
  }).join('\n\n')||'Itens não disponíveis';
  const payment=paymentLabel(o.payment);
  const change=o.change_for?`\n*TROCO PARA:* ${o.change_for}`:'';
  const generalNotes=o.notes?`\n\n*OBSERVAÇÕES GERAIS*\n${o.notes}`:'';
  const message=`🍔 *O CASEIRÃO BURGER — ENTREGA*\n*PEDIDO #${o.order_number}*\n\n*CLIENTE*\n${o.customer_name||'Cliente'}\n${o.customer_phone||'Telefone não informado'}\n\n*ENDEREÇO COMPLETO*\n${address}\n\n*ITENS DO PEDIDO*\n${items}${generalNotes}\n\n*PAGAMENTO*\n${payment}${change}\n\n*TOTAL: ${fmt(o.total)}*`;
  return 'intent://send?text='+encodeURIComponent(message)+'#Intent;scheme=whatsapp;package=com.whatsapp.w4b;end';
}
function centralPaymentBadge(payment){
  const name = String(payment ?? '').trim();
  const kind = paymentKind(name) || 'other';
  const labels = {pix:'Pix', dinheiro:'Dinheiro', cartao:'Cartão'};
  const label = labels[kind]?.localeCompare(name, 'pt-BR', {sensitivity:'base'}) === 0
    ? labels[kind]
    : name || 'Pagamento não informado';
  const symbols = {
    pix: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4.6" y="4.6" width="14.8" height="14.8" rx="3" transform="rotate(45 12 12)"/><path d="M4 12h3l4-4a1.4 1.4 0 0 1 2 0l4 4h3M4 12h3l4 4a1.4 1.4 0 0 0 2 0l4-4h3"/></svg>',
    dinheiro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2.5" y="5.5" width="19" height="13" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.5m11 0h.5"/></svg>',
    cartao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 9.5h18m-14 5h3"/></svg>',
    other: '•'
  };
  return `<span class="centralPaymentBadge" data-kind="${kind}"><span class="centralPaymentIcon" aria-hidden="true">${symbols[kind]}</span><span class="centralPaymentLabel">${esc(label)}</span></span>`;
}

function orderAdminCard(o,finished=false){
  const actions=[['confirmado','Confirmado'],['preparando','Preparando'],['pronto','Pronto'],['em_rota','Em rota'],['entregue','Entregue'],['cancelado','Cancelado']];
  const when=new Date(o.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}),delivery=Number(o.delivery_fee||0),deliveryDiscount=Number(o.delivery_discount||0),discount=Number(o.discount||0),cashback=Number(o.cashback_used||0),change=o.change_for?String(o.change_for):'';
  const total = orderDisplayTotal(o);
  const cardInterest = o.caseirao_card_interest_cents;
  const waUrl=customerWhatsAppUrl(o);
  const driverWaUrl=driverAddressWhatsAppUrl(o);
  return `<details class="order orderDetailed ${finished?'finishedOrder':''}" data-order-id="${esc(o.id)}"><summary class="orderSummary"><div class="summaryMain"><div class="orderNumber">#${o.order_number}</div><div class="summaryCustomer"><b>${esc(o.customer_name||'Cliente')}</b><span class="centralOrderDate">${esc(orderTypeLabel(o.type))} • ${esc(when)}</span></div></div><div class="summaryRight"><span class="statusBadge ${statusTone(o.status)}">${esc(statusLabel[o.status]||o.status)}</span><b>${fmt(total)}</b>${centralPaymentBadge(o.payment)}</div></summary><div class="orderBody">${Number(o.change_credit_cents)>0?`<div class="notice"><b>Crédito de troco utilizado ${fmt(o.change_credit_cents/100)}</b> · Valor a pagar ${fmt(o.total)}</div>`:''}${o.status==='entregue'&&o.payment==='Dinheiro'&&o.payment_status==='confirmed'&&!o.table_session_id&&Number(o.total)>0?`<button class="secondary" type="button" data-save-change="${esc(o.id)}">Guardar troco como crédito</button>`:''}<div class="orderInfoGrid"><div class="orderInfo"><span>Cliente</span><b>${esc(o.customer_name||'Não informado')}</b><small>${esc(o.customer_phone||'Sem telefone')}</small></div><div class="orderInfo"><span>Pagamento</span><b>${esc(paymentLabel(o.payment))}</b><small>${change?`Troco para ${esc(change)}`:'Sem troco'}</small></div></div>${waUrl?`<a class="whatsappAction" href="${esc(waUrl)}" data-whatsapp-route-order="${esc(customerWhatsAppRouteOrder(o))}" target="${customerWhatsAppTarget}" rel="noopener">💬 AVISAR CLIENTE NO ${customerWhatsAppName.toUpperCase()}</a>`:`<span class="whatsappAction disabled">⚠️ TELEFONE INVÁLIDO</span>`}${driverReadyWhatsAppHtml(o)}${driverWaUrl?`<a class="deliveryAction" href="${esc(driverWaUrl)}" target="_blank" rel="noopener">📲 ENVIAR AO ENTREGADOR NO APP</a>`:''}${o.type==='delivery'?`<div class="addressBoxAdmin"><b>Endereço</b>${esc(orderAddress(o))}</div>`:''}<div class="orderItemsBox">${orderItemsHtml(o)}</div>${o.notes?`<div class="notesBoxAdmin"><b>Observações</b>${esc(o.notes)}</div>`:''}<div class="orderTotalsBox"><div class="orderTotalLine"><span>Subtotal</span><b>${fmt(o.subtotal)}</b></div>${delivery?`<div class="orderTotalLine"><span>Taxa de entrega</span><b>+ ${fmt(delivery)}</b></div>`:''}${deliveryDiscount?`<div class="orderTotalLine"><span>Desconto na entrega</span><b>- ${fmt(deliveryDiscount)}</b></div>`:''}${discount?`<div class="orderTotalLine"><span>Desconto</span><b>- ${fmt(discount)}</b></div>`:''}${cashback?`<div class="orderTotalLine"><span>Cashback usado</span><b>- ${fmt(cashback)}</b></div>`:''}${cardInterest > 0 ? `<div class="orderTotalLine"><span>Juros do Cartão Caseirão</span><b>+ ${fmt(cardInterest / 100)}</b></div>` : ''}<div class="orderTotalLine grand"><span>Total final</span><b>${fmt(total)}</b></div></div><div class="printActions"><button class="mainPrint" data-webprint="${o.id}">IMPRIMIR</button>${navigator.bluetooth?`<button class="bt" data-btprint="${o.id}">Bluetooth direto</button>`:''}</div>${finished?`<div class="orderactions"><button class="statusAction selected" disabled>${esc(statusLabel[o.status]||o.status)} ✓</button></div>`:`<div class="orderactions statusGrid">${actions.map(([st,label])=>`<button data-st="${st}" data-oid="${o.id}" class="statusAction ${statusTone(st)} ${o.status===st?'selected':''}">${o.status===st?'✓ ':''}${label}</button>`).join('')}</div>`}</div></details>`;
}
function printOrderBrowser(id,sourceOrders=null){
  const o=(sourceOrders||admin?.orders||[]).find(x=>String(x.id)===String(id));if(!o)return alert('Pedido não encontrado.');
  document.querySelector('#caseiraoPrintFrame')?.remove();
  const frame=document.createElement('iframe');frame.id='caseiraoPrintFrame';frame.title='Impressão do pedido';frame.style.cssText='position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:.01;pointer-events:none';frame.srcdoc=receiptBrowserHtml(o);document.body.appendChild(frame);setTimeout(()=>frame.remove(),60000);
}
function openManualOrder(){
  let manualType='pickup';
  const quantities=new Map(),products=(admin?.products||data.products||[]).filter(p=>p.active!==false);
  const total=()=>products.reduce((s,p)=>s+(quantities.get(String(p.id))||0)*counterPriceOf(p),0);
  const drawTotal=()=>{const el=$('#manualTotal');if(el)el.textContent=fmt(total())};
  const drawAddress=()=>{const box=$('#manualAddress');if(box)box.innerHTML=manualType==='delivery'?`<div class="row"><div class="field"><label>Rua / Avenida</label><input id="mStreet" class="in"></div><div class="field"><label>Número</label><input id="mNumber" class="in"></div></div><div class="field"><label>Bairro</label><select id="mNeighborhood" class="sel"><option value="">Selecione</option>${(admin.neighborhoods||[]).filter(n=>n.active!==false).map(n=>`<option value="${n.id}">${esc(n.name)} • ${fmt(n.fee)}</option>`).join('')}</select></div><div class="row"><div class="field"><label>Complemento</label><input id="mComplement" class="in"></div><div class="field"><label>Referência</label><input id="mReference" class="in"></div></div>`:''};
  modal(`<div class="sheeth"><div><h2>Novo pedido manual</h2><div class="adminSub">Balcão ou telefone</div></div><button class="x" id="backToAdmin">←</button></div><div class="seg"><button data-mtype="delivery">Entrega</button><button data-mtype="pickup" class="on">Retirada</button><button data-mtype="local">No local</button></div><div class="row"><div class="field"><label>Nome do cliente</label><input id="mName" class="in"></div><div class="field"><label>Telefone</label><input id="mPhone" class="in" inputmode="tel"></div></div><div id="manualAddress"></div><div class="row"><div class="field"><label>Pagamento</label><select id="mPayment" class="sel"><option>Pix</option><option>Dinheiro</option><option>Cartão</option></select></div><div class="field"><label>Troco para</label><input id="mChange" class="in"></div></div><div class="field"><label>Itens</label><div class="manualProducts">${products.map(p=>`<div class="manualProduct"><div class="grow"><b>${esc(p.name)}</b><span>${fmt(counterPriceOf(p))}</span></div><div class="qty"><button data-mproduct="${p.id}" data-d="-1">−</button><b data-mqty="${p.id}">0</b><button data-mproduct="${p.id}" data-d="1">+</button></div></div>`).join('')}</div></div><div class="field"><label>Observações</label><textarea id="mNotes" class="ta"></textarea></div><div class="manualFooter"><div><span>Total estimado</span><b id="manualTotal">${fmt(0)}</b></div><button id="saveManual" class="primary">CRIAR PEDIDO</button></div>`,true);
  $('#backToAdmin').onclick=renderAdmin;drawAddress();
  document.querySelectorAll('[data-mtype]').forEach(b=>b.onclick=()=>{manualType=b.dataset.mtype;document.querySelectorAll('[data-mtype]').forEach(x=>x.classList.toggle('on',x===b));drawAddress()});
  document.querySelectorAll('[data-mproduct]').forEach(b=>b.onclick=()=>{const id=String(b.dataset.mproduct),next=Math.max(0,(quantities.get(id)||0)+Number(b.dataset.d));quantities.set(id,next);const q=document.querySelector(`[data-mqty="${CSS.escape(id)}"]`);if(q)q.textContent=next;drawTotal()});
  $('#saveManual').onclick=async()=>{const btn=$('#saveManual');try{const name=$('#mName').value.trim(),phone=$('#mPhone').value.trim(),items=products.map(p=>({product_id:p.id,qty:quantities.get(String(p.id))||0,addon_ids:[],note:''})).filter(i=>i.qty>0);if(!name)throw new Error('Informe o nome.');if(!phone)throw new Error('Informe o telefone.');if(!items.length)throw new Error('Adicione pelo menos um item.');const payload={customer:{name,phone},type:manualType,payment:$('#mPayment').value,change_for:$('#mChange').value.trim(),coupon_code:'',notes:('[PEDIDO MANUAL] '+$('#mNotes').value.trim()).trim(),items};if(manualType==='delivery'){const n=$('#mNeighborhood').value;if(!$('#mStreet').value.trim()||!$('#mNumber').value.trim()||!n)throw new Error('Preencha rua, número e bairro.');payload.address={street:$('#mStreet').value.trim(),number:$('#mNumber').value.trim(),neighborhood_id:n,complement:$('#mComplement').value.trim(),reference:$('#mReference').value.trim()}}btn.disabled=true;btn.textContent='Criando...';const made=await api('create-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});admin=await adminCall('snapshot');knownOrderIds=new Set((admin.orders||[]).map(o=>o.id));adminTab='pedidos';renderAdmin();alert(`Pedido #${made.order_number} criado.`)}catch(e){alert(e.message||String(e));btn.disabled=false;btn.textContent='CRIAR PEDIDO'}};
}
function renderStoreAdmin(box){
  const s=admin.settings,isOpen=!!s.store_open;
  const manualMark='[[MANUAL_OPEN]]',manualOpen=s.manual_store_open===true,
    manualClosed=s.manual_store_open===false, manualActive=manualOpen||manualClosed;
  const cleanStatus=String(s.status_text||'Aberto').replace(manualMark,'').trim()||'Aberto';
  const hours=`${String(s.open_time||'18:00').slice(0,5)} às ${String(s.close_time||'23:20').slice(0,5)}`;
  const scheduleHelp=manualActive
    ? s.manual_store_until
      ? 'Controle manual até '+new Date(s.manual_store_until).toLocaleString('pt-BR',{weekday:'short',hour:'2-digit',minute:'2-digit',timeZone:'America/Fortaleza'})+'.'
      : 'Controle manual ativo.'
    : s.schedule_enabled?`Horário automático: ${hours}.`:'Horário automático desligado.';
  box.innerHTML=`<div class="storeControl storeOpeningControl"><div class="storeState"><div><div class="mini">LOJA AGORA</div><b class="${isOpen?'green':'red'}">${isOpen?(manualOpen?'● ABERTA MANUALMENTE':'● ABERTA'):(manualClosed?'● FECHADA MANUALMENTE':'● FECHADA')}</b></div></div><button id="toggleStoreNow" class="storeNowBtn ${isOpen?'closeNow':'openNow'}">${isOpen?'FECHAR LOJA E ENCERRAR CAIXA':'ABRIR LOJA AGORA'}</button>${manualActive&&s.schedule_enabled?'<button id="returnAutomatic" class="secondary" style="margin-top:10px">VOLTAR AO HORÁRIO AUTOMÁTICO</button>':''}<div class="mini storeOpeningHelp">${esc(scheduleHelp)}</div>${!isOpen&&admin.open_shift?'<button id="finalizeStoreCash" class="secondary">ENCERRAR CAIXA E ARQUIVAR PEDIDOS</button>':''}</div><div class="field"><label>Nome da loja</label><input id="sName" class="in" value="${esc(s.store_name)}"></div><div class="row"><div class="field"><label>WhatsApp</label><input id="sWhats" class="in" value="${esc(s.whatsapp)}"></div><div class="field"><label>Pedido mínimo</label><input id="sMin" class="in" value="${esc(s.min_order)}"></div></div><div class="field"><label>Endereço</label><input id="sAddr" class="in" value="${esc(s.address)}"></div><div class="field"><label>Texto quando aberta</label><input id="sStatus" class="in" value="${esc(cleanStatus)}"></div><div class="field"><label>Aviso do Pix</label><textarea id="sPix" class="ta">${esc(s.pix_text)}</textarea></div><div class="row"><div class="field"><label>Abertura padrão</label><input id="sOpen" class="in" type="time" value="${esc(String(s.open_time||'18:00').slice(0,5))}"></div><div class="field"><label>Fechamento padrão</label><input id="sClose" class="in" type="time" value="${esc(String(s.close_time||'23:20').slice(0,5))}"></div></div><label class="addon"><input id="sAutomatic" type="checkbox" ${s.schedule_enabled?'checked':''}><span>Abrir e fechar a loja automaticamente</span></label><button id="saveStore" class="primary">SALVAR CONFIGURAÇÕES DA LOJA</button>`;
  window.caseiraoRoletaAdm?.mount(box, adminCall, admin.products || []);
  $('#saveStore').onclick=async()=>{try{await adminCall('save_settings',{store_name:$('#sName').value.trim(),whatsapp:$('#sWhats').value.trim(),address:$('#sAddr').value.trim(),status_text:(manualOpen?manualMark:'')+($('#sStatus').value.trim()||'Aberto'),pix_text:$('#sPix').value.trim(),schedule_enabled:$('#sAutomatic').checked,open_time:$('#sOpen').value,close_time:$('#sClose').value,delivery_eta:s.delivery_eta,pickup_eta:s.pickup_eta,min_order:num($('#sMin').value),banner_active:s.banner_active,banner_text:s.banner_text});admin=await adminCall('snapshot');await catalog();adminTab='loja';renderAdmin()}catch(e){alert(e.message)}};
  const refreshStore=async tab=>{
    admin=await adminCall('snapshot');
    await catalog();
    adminTab=tab;
    renderAdmin();
  };
  const closeAndArchive=async()=>{
    if(!confirm('Fechar o caixa e arquivar os pedidos do expediente?'))return;
    const j=await adminCall('close_shift',{});
    if(j.shift)await archiveCall('archive_shift',{shift_id:j.shift.id,opened_at:j.shift.opened_at,closed_at:j.shift.closed_at});
    await refreshStore('pedidos');
    alert('Caixa fechado e pedidos arquivados.');
  };
  const run=action=>async event=>{
    const button=event.currentTarget;
    button.disabled=true;
    try{await action()}catch(error){alert(error.message||String(error))}
    finally{button.disabled=false}
  };
  $('#toggleStoreNow').onclick=run(async()=>{
    if(isOpen)await closeAndArchive();
    else{await adminCall('open_shift',{});await refreshStore('loja')}
  });
  if($('#finalizeStoreCash'))$('#finalizeStoreCash').onclick=run(closeAndArchive);
  if($('#returnAutomatic'))$('#returnAutomatic').onclick=run(async()=>{
    await adminCall('automatic_store_hours',{});
    await refreshStore('loja');
  });
}
async function deliveryApi(action,payload={},withPin=false){const body={action,payload};if(withPin)body.pin=sessionStorage.getItem('caseirao_admin_pin')||'';return api('delivery-tracking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
function mapFrameHtml(point){if(!point||point.latitude==null||point.longitude==null)return '<div class="empty cleanEmpty"><b>Aguardando a primeira localização</b><span>O entregador precisa abrir o link, permitir o GPS e iniciar o compartilhamento.</span></div>';const lat=Number(point.latitude),lng=Number(point.longitude),d=.007,bbox=[lng-d,lat-d,lng+d,lat+d].join('%2C'),src=`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}`,maps=`https://www.google.com/maps?q=${lat},${lng}`,updated=point.updated_at?new Date(point.updated_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'agora',accuracy=point.accuracy?` • precisão aproximada de ${Math.round(Number(point.accuracy))} m`:'';return `<iframe class="deliveryMap" src="${esc(src)}" loading="lazy" referrerpolicy="no-referrer"></iframe><div class="mini" style="margin-top:7px">Atualizado às ${esc(updated)}${esc(accuracy)}</div><a class="secondary" style="display:block;text-align:center;text-decoration:none;margin-top:8px" href="${esc(maps)}" target="_blank" rel="noopener">ABRIR NO GOOGLE MAPS</a>`}
async function copyText(value){try{await navigator.clipboard.writeText(value);return true}catch{const area=document.createElement('textarea');area.value=value;document.body.appendChild(area);area.select();const ok=document.execCommand('copy');area.remove();return ok}}
async function openAdminDeliveryTracking(orderId,orderNumber){if(deliveryPoll){clearInterval(deliveryPoll);deliveryPoll=null}modal(`<div class="sheeth"><div><h2>Entrega #${esc(orderNumber)}</h2><div class="adminSub">Localização do entregador</div></div><button class="x" id="backToOrders">←</button></div><div id="adminDeliveryBody"><div class="notice">Carregando rastreamento...</div></div>`,true);$('#backToOrders').onclick=()=>{if(deliveryPoll)clearInterval(deliveryPoll);deliveryPoll=null;renderAdmin()};const draw=async(shareUrl='')=>{try{const result=await deliveryApi('admin_get',{order_id:orderId},true),tracking=result.tracking,box=$('#adminDeliveryBody');if(!box)return;if(!tracking||!tracking.active){box.innerHTML=`<div class="locationState"><strong>Rastreamento ainda não iniciado</strong><div class="mini">Gere o link e envie para o celular do entregador.</div></div><button id="startDeliveryTracking" class="primary">GERAR LINK DO ENTREGADOR</button>`;$('#startDeliveryTracking').onclick=async()=>{try{const made=await deliveryApi('admin_start',{order_id:orderId},true),link=`${location.origin}${location.pathname}#entregador=${made.token}`;draw(link)}catch(e){alert(e.message)}};return}box.innerHTML=`<div class="locationState"><strong>● Rastreamento ativo</strong><div class="mini">O mapa atualiza automaticamente enquanto o entregador compartilha o GPS.</div></div>${shareUrl?`<div class="notice"><b>Link exclusivo do entregador</b><br><span style="word-break:break-all">${esc(shareUrl)}</span></div><div class="locationButtons"><button id="shareDriverLink" class="primary">ENVIAR LINK</button><button id="copyDriverLink" class="secondary">COPIAR LINK</button></div>`:''}<div id="adminLocationLive" style="margin-top:10px">${mapFrameHtml(tracking)}</div><div class="locationButtons"><button id="newDriverLink" class="secondary">GERAR NOVO LINK</button><button id="stopDeliveryTracking" class="secondary danger">ENCERRAR RASTREAMENTO</button></div>`;if(shareUrl){$('#copyDriverLink').onclick=async()=>alert(await copyText(shareUrl)?'Link copiado.':'Não foi possível copiar.');$('#shareDriverLink').onclick=async()=>{if(navigator.share)await navigator.share({title:`Entrega #${orderNumber}`,text:'Abra este link e permita a localização para iniciar a entrega:',url:shareUrl});else{await copyText(shareUrl);alert('Link copiado. Envie ao entregador.')}}}$('#newDriverLink').onclick=async()=>{if(!confirm('Gerar um novo link? O link anterior deixará de funcionar.'))return;const made=await deliveryApi('admin_start',{order_id:orderId},true);draw(`${location.origin}${location.pathname}#entregador=${made.token}`)};$('#stopDeliveryTracking').onclick=async()=>{if(!confirm('Encerrar o rastreamento desta entrega?'))return;await deliveryApi('admin_stop',{order_id:orderId},true);draw()}}catch(e){const box=$('#adminDeliveryBody');if(box)box.innerHTML=`<div class="err">${esc(e.message)}</div>`}};await draw();deliveryPoll=setInterval(async()=>{try{const result=await deliveryApi('admin_get',{order_id:orderId},true),live=$('#adminLocationLive');if(live&&result.tracking?.active)live.innerHTML=mapFrameHtml(result.tracking)}catch{}},8000)}
async function loadCustomerDeliveryMap(code,phone){if(deliveryPoll){clearInterval(deliveryPoll);deliveryPoll=null}const draw=async()=>{try{const result=await deliveryApi('customer_get',{tracking_code:code,phone}),box=$('#customerDeliveryMap');if(!box)return;box.innerHTML=result.tracking?.active?`<div class="sectionTitle">Seu entregador no mapa</div>${mapFrameHtml(result.tracking)}`:''}catch{}};await draw();deliveryPoll=setInterval(draw,8000)}
async function openDriverTracking(token){if(!token)return;try{const result=await deliveryApi('driver_get',{token}),orderNumber=result.order?.order_number||'';modal(`<div class="driverScreen"><div class="sheeth"><div><h2>Entrega #${esc(orderNumber)}</h2><div class="adminSub">O Caseirão Burger</div></div></div><div class="locationState"><div style="display:flex;align-items:center;gap:10px"><span id="driverPulse" class="driverPulse" style="background:#897362;animation:none"></span><strong id="driverTitle" style="margin:0">Pronto para iniciar</strong></div><div id="driverMessage" class="mini" style="margin-top:7px">Ative a localização do celular e mantenha esta página aberta durante a entrega.</div></div><button id="startDriverGps" class="primary">INICIAR COMPARTILHAMENTO</button><button id="stopDriverGps" class="secondary danger" style="margin-top:10px" disabled>FINALIZAR COMPARTILHAMENTO</button></div>`,true);const start=$('#startDriverGps'),stop=$('#stopDriverGps'),title=$('#driverTitle'),message=$('#driverMessage'),pulse=$('#driverPulse');start.onclick=async()=>{if(!navigator.geolocation)return alert('Este celular não permite usar o GPS pelo navegador.');start.disabled=true;start.textContent='SOLICITANDO GPS...';try{if(navigator.wakeLock)driverWakeLock=await navigator.wakeLock.request('screen')}catch{}let lastSent=0;driverWatch=navigator.geolocation.watchPosition(async position=>{const now=Date.now();if(now-lastSent<5000)return;lastSent=now;try{await deliveryApi('driver_update',{token,latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy});title.textContent='Localização sendo compartilhada';message.textContent=`Última atualização às ${new Date().toLocaleTimeString('pt-BR')}. Mantenha esta tela aberta.`;pulse.removeAttribute('style');start.textContent='COMPARTILHAMENTO ATIVO';stop.disabled=false}catch(e){title.textContent='Falha ao enviar localização';message.textContent=e.message}},error=>{start.disabled=false;start.textContent='TENTAR NOVAMENTE';title.textContent='Não foi possível acessar o GPS';message.textContent=error.code===1?'Permita o acesso à localização nas configurações do navegador.':'Verifique se a localização do celular está ativada.'},{enableHighAccuracy:true,maximumAge:3000,timeout:15000})};stop.onclick=async()=>{if(!confirm('Finalizar o compartilhamento desta entrega?'))return;try{if(driverWatch!=null)navigator.geolocation.clearWatch(driverWatch);driverWatch=null;await deliveryApi('driver_stop',{token});try{await driverWakeLock?.release()}catch{}title.textContent='Compartilhamento finalizado';message.textContent='A localização não está mais sendo enviada.';pulse.style.background='#777';pulse.style.animation='none';start.disabled=true;stop.disabled=true;history.replaceState(null,'',location.pathname)}catch(e){alert(e.message)}}}catch(e){modal(`<div class="driverScreen"><div class="err"><b>Link indisponível</b><br>${esc(e.message)}</div></div>`,true)}}
async function openDriverTrackingReliable(token){
  if(!token)return;
  try{
    const result=await deliveryApi('driver_get',{token}),orderNumber=result.order?.order_number||'';
    modal(`<div class="driverScreen"><div class="sheeth"><div><h2>Entrega #${esc(orderNumber)}</h2><div class="adminSub">O Caseirão Burger</div></div></div><div class="locationState"><div style="display:flex;align-items:center;gap:10px"><span id="driverPulse" class="driverPulse" style="background:#897362;animation:none"></span><strong id="driverTitle" style="margin:0">Pronto para iniciar</strong></div><div id="driverMessage" class="mini" style="margin-top:7px">Ative a localização precisa e mantenha esta tela aberta durante toda a entrega.</div></div><button id="startDriverGps" class="primary">INICIAR COMPARTILHAMENTO</button><button id="stopDriverGps" class="secondary danger" style="margin-top:10px" disabled>FINALIZAR COMPARTILHAMENTO</button></div>`,true);
    const start=$('#startDriverGps'),stop=$('#stopDriverGps'),title=$('#driverTitle'),message=$('#driverMessage'),pulse=$('#driverPulse');
    let sharing=false,lastSuccess=0,lastPosition=null;
    const gpsOptions={enableHighAccuracy:true,maximumAge:0,timeout:20000};
    const acquireWakeLock=async()=>{try{if(navigator.wakeLock&&(!driverWakeLock||driverWakeLock.released))driverWakeLock=await navigator.wakeLock.request('screen')}catch{}};
    const sendPosition=async position=>{
      if(!sharing||driverSending)return;
      const now=Date.now();
      if(now-lastSuccess<3500)return;
      driverSending=true;
      try{
        await deliveryApi('driver_update',{token,latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy});
        lastSuccess=Date.now();lastPosition=position;
        title.textContent='Localização sendo compartilhada';
        message.textContent=`GPS atualizado às ${new Date().toLocaleTimeString('pt-BR')} • precisão ${Math.round(position.coords.accuracy||0)} m. Mantenha esta tela aberta.`;
        pulse.removeAttribute('style');start.textContent='COMPARTILHAMENTO ATIVO';stop.disabled=false;
      }catch(e){title.textContent='Falha ao enviar localização';message.textContent=`${e.message}. Tentando novamente automaticamente...`}
      finally{driverSending=false}
    };
    const gpsError=error=>{
      title.textContent='Não foi possível atualizar o GPS';
      message.textContent=error.code===1?'Permita a localização precisa para este site nas configurações do navegador.':'Confira se o GPS está ligado e mantenha esta tela aberta.';
      if(!sharing){start.disabled=false;start.textContent='TENTAR NOVAMENTE'}
    };
    const forceGps=()=>{if(sharing)navigator.geolocation.getCurrentPosition(sendPosition,gpsError,gpsOptions)};
    const cleanup=async()=>{
      sharing=false;
      if(driverWatch!=null)navigator.geolocation.clearWatch(driverWatch);
      driverWatch=null;
      if(driverGpsTimer)clearInterval(driverGpsTimer);
      driverGpsTimer=null;
      if(driverVisibilityHandler)document.removeEventListener('visibilitychange',driverVisibilityHandler);
      driverVisibilityHandler=null;
      try{await driverWakeLock?.release()}catch{}
      driverWakeLock=null;
    };
    start.onclick=async()=>{
      if(!navigator.geolocation)return alert('Este celular não permite usar o GPS pelo navegador.');
      await cleanup();sharing=true;start.disabled=true;start.textContent='SOLICITANDO GPS...';
      await acquireWakeLock();
      driverWatch=navigator.geolocation.watchPosition(sendPosition,gpsError,gpsOptions);
      driverGpsTimer=setInterval(()=>{if(Date.now()-lastSuccess>6500)forceGps();else if(lastPosition)sendPosition(lastPosition)},7000);
      driverVisibilityHandler=()=>{if(document.visibilityState==='visible'){acquireWakeLock();forceGps()}else{title.textContent='Mantenha esta tela aberta';message.textContent='O Android pode pausar o GPS quando o navegador fica em segundo plano.'}};
      document.addEventListener('visibilitychange',driverVisibilityHandler);
      forceGps();
    };
    stop.onclick=async()=>{
      if(!confirm('Finalizar o compartilhamento desta entrega?'))return;
      try{await cleanup();await deliveryApi('driver_stop',{token});title.textContent='Compartilhamento finalizado';message.textContent='A localização não está mais sendo enviada.';pulse.style.background='#777';pulse.style.animation='none';start.disabled=true;stop.disabled=true;history.replaceState(null,'',location.pathname)}catch(e){alert(e.message)}
    };
  }catch(e){modal(`<div class="driverScreen"><div class="err"><b>Link indisponível</b><br>${esc(e.message)}</div></div>`,true)}
}
openDriverTracking=openDriverTrackingReliable;
function exposeDeliveryTrackingButton(card){
  const source=card.querySelector('.orderBody [data-delivery-map]');
  const summary=card.querySelector('.orderSummary .summaryRight');
  if(!source||!summary||summary.querySelector('[data-delivery-map]'))return;
  const quick=document.createElement('button');
  quick.type='button';
  quick.className='trackingQuick';
  quick.dataset.deliveryMap=source.dataset.deliveryMap;
  quick.dataset.orderNumber=source.dataset.orderNumber;
  quick.textContent='📍 RASTREAMENTO';
  summary.prepend(quick);
}
const orderTrackingCardSelector='details.orderDetailed';
const trackingObserver=new MutationObserver(records=>{
  const changedCards=new Set();
  for(const {target,addedNodes} of records){
    for(const node of addedNodes){
      if(node.nodeType!==Node.ELEMENT_NODE||!node.isConnected)continue;
      if(node.matches(orderTrackingCardSelector)){
        changedCards.add(node);
        continue;
      }
      node.querySelectorAll(orderTrackingCardSelector).forEach(card=>changedCards.add(card));
      if(node.matches('[data-delivery-map]:not(.trackingQuick), .orderSummary, .summaryRight')
        ||node.querySelector('[data-delivery-map]:not(.trackingQuick), .summaryRight')){
        const card=target.closest?.(orderTrackingCardSelector);
        if(card)changedCards.add(card);
      }
    }
  }
  changedCards.forEach(exposeDeliveryTrackingButton);
});
trackingObserver.observe($('#modalRoot'),{childList:true,subtree:true});
document.addEventListener('click',event=>{const button=event.target.closest('[data-delivery-map]');if(button){event.preventDefault();event.stopPropagation();openAdminDeliveryTracking(button.dataset.deliveryMap,button.dataset.orderNumber)}});

/* CASEIRAO PROFESSIONAL V2 — camada organizada de experiência e operação */
const customerMemory=()=>{try{return JSON.parse(localStorage.getItem('caseirao_customer')||'{}')}catch{return{}}};
const saveCustomerMemory=value=>{try{localStorage.setItem('caseirao_customer',JSON.stringify(value))}catch{}};
const digits=value=>String(value||'').replace(/\D/g,'');
const phoneMask=value=>{const d=digits(value).slice(0,11);if(d.length<=2)return d;if(d.length<=6)return `(${d.slice(0,2)}) ${d.slice(2)}`;if(d.length<=10)return `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`};
const orderMinutes=o=>Math.max(0,Math.floor((Date.now()-new Date(o.created_at).getTime())/60000));
const orderWaitHtml=o=>{const m=orderMinutes(o),late=m>=35&&!['entregue','cancelado'].includes(o.status);return `<span class="waitBadge ${late?'late':''}">${late?'⚠️ ':''}${m} min</span>`};
const validPhone=value=>digits(value).length>=10;
const CASEIRAO_PIX={key:'53401547000165',display:'53.401.547/0001-65',bank:'Stone',holder:'Romário Remerson Alves de Carvalho'};

function renderPixPaymentPanel(){
  const payment=$('#payment'),change=$('#changeFor');if(!payment)return;
  let panel=$('#pixPaymentPanel');
  if(!panel){
    panel=document.createElement('div');panel.id='pixPaymentPanel';panel.className='pixPaymentPanel';
    panel.innerHTML=`<div class="pixPaymentTitle">◆ PAGAMENTO VIA PIX</div><div class="pixPaymentData"><div class="pixPaymentRow"><span>Banco</span><b>${esc(CASEIRAO_PIX.bank)}</b></div><div class="pixPaymentRow"><span>Titular</span><b>${esc(CASEIRAO_PIX.holder)}</b></div><div class="pixPaymentRow"><span>Tipo da chave</span><b>CNPJ</b></div></div><div class="pixKeyBox"><code>${esc(CASEIRAO_PIX.display)}</code><button type="button" class="copyPixBtn" id="copyPixBtn">COPIAR</button></div><div id="pixCopied" class="pixCopied" aria-live="polite"></div><div class="pixWarning"><b>Importante:</b> após realizar o pagamento, confirme o pedido e envie o comprovante pelo WhatsApp do Caseirão. O pagamento via Pix somente será confirmado após o recebimento do comprovante.</div>`;
    payment.closest('.row').insertAdjacentElement('afterend',panel);
    $('#copyPixBtn').onclick=async()=>{try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(CASEIRAO_PIX.key);else{const input=document.createElement('textarea');input.value=CASEIRAO_PIX.key;input.style.position='fixed';input.style.opacity='0';document.body.appendChild(input);input.select();document.execCommand('copy');input.remove()}$('#pixCopied').textContent='✓ Chave Pix copiada: '+CASEIRAO_PIX.display;$('#copyPixBtn').textContent='COPIADO ✓';setTimeout(()=>{if($('#copyPixBtn'))$('#copyPixBtn').textContent='COPIAR'},2500)}catch{$('#pixCopied').textContent='Não foi possível copiar. Toque e segure a chave acima.'}};
  }
  const isPix=payment.value==='Pix';panel.classList.toggle('hide',!isPix);if(change){change.disabled=payment.value!=='Dinheiro';change.closest('.field').classList.toggle('hide',payment.value!=='Dinheiro');if(payment.value!=='Dinheiro')change.value=''}
}

function openProduct(id){
  const p=data.products.find(x=>String(x.id)===String(id));if(!p)return;const adds=allowedAddons(p);let qty=1;
  modal(`<div class="sheeth"><div><h2>${esc(p.name)}</h2><div class="adminSub">Monte do seu jeito</div></div><button class="x" data-close aria-label="Fechar">×</button></div><div class="notice">${esc(p.description||'Escolha os adicionais e observações.')}</div><div class="field"><label>Adicionais</label>${adds.length?adds.map(a=>`<label class="addon"><input type="checkbox" data-addon="${a.id}"><span class="grow">${esc(a.name)}</span><b>+ ${fmt(a.price)}</b></label>`).join(''):'<div class="mini">Este produto não possui adicionais cadastrados.</div>'}</div><div class="field"><label>Retirar ingrediente ou observação</label><textarea id="itemNote" class="ta" placeholder="Ex.: sem cebola, molho separado..."></textarea></div><div class="qtyHero"><button id="productMinus" aria-label="Diminuir quantidade">−</button><b id="productQty">1 unidade</b><button id="productPlus" aria-label="Aumentar quantidade">+</button></div><button id="confirmAdd" class="primary">Adicionar • ${fmt(priceOf(p))}</button>`);bindClose();
  const total=()=>{const extras=[...document.querySelectorAll('[data-addon]:checked')].reduce((s,i)=>s+Number(data.addons.find(a=>String(a.id)===String(i.dataset.addon))?.price||0),0);$('#productQty').textContent=`${qty} ${qty===1?'unidade':'unidades'}`;$('#confirmAdd').textContent=`Adicionar • ${fmt((priceOf(p)+extras)*qty)}`};
  $('#productMinus').onclick=()=>{qty=Math.max(1,qty-1);total()};$('#productPlus').onclick=()=>{qty=Math.min(30,qty+1);total()};document.querySelectorAll('[data-addon]').forEach(i=>i.onchange=total);
  $('#confirmAdd').onclick=()=>{const selected=[...document.querySelectorAll('[data-addon]:checked')].map(i=>data.addons.find(a=>String(a.id)===String(i.dataset.addon))).filter(Boolean);cart.push({key:crypto.randomUUID(),product:p,addons:selected,note:$('#itemNote').value.trim(),qty});closeModal();updateCartBar()};
}

function openCheckout(){
  const st=data.settings||{},saved=customerMemory();
  modal(`<div class="sheeth"><div><h2>Finalizar pedido</h2><div class="adminSub">Confira tudo antes de enviar</div></div><button class="x" data-close aria-label="Fechar">×</button></div><div class="checkoutSteps"><span class="on"></span><span class="on"></span><span></span></div><div class="seg"><button data-type="delivery" class="${orderType==='delivery'?'on':''}">Entrega</button><button data-type="pickup" class="${orderType==='pickup'?'on':''}">Retirada</button><button data-type="local" class="${orderType==='local'?'on':''}">No local</button></div><div class="row"><div class="field"><label>Seu nome *</label><input id="custName" class="in" autocomplete="name" value="${esc(saved.name||'')}"></div><div class="field"><label>WhatsApp *</label><input id="custPhone" class="in" inputmode="tel" autocomplete="tel" placeholder="(86) 99999-9999" value="${esc(saved.phone||'')}"></div></div><div id="addressBox"></div><div class="row"><div class="field"><label>Pagamento</label><select id="payment" class="sel"><option value="Pix">Pix</option><option value="Dinheiro">Dinheiro</option><option value="Cartão">Cartão</option></select></div><div class="field"><label>Troco para</label><input id="changeFor" class="in" inputmode="decimal" placeholder="Ex.: 50,00"></div></div><div class="field"><label>Cupom</label><input id="coupon" class="in" autocapitalize="characters" placeholder="Opcional"><div id="couponFeedback" class="mini"></div></div><div class="field"><label>Observações gerais</label><textarea id="orderNotes" class="ta" placeholder="Alguma observação sobre o pedido?"></textarea></div>${st.pix_text?`<div class="notice">${esc(st.pix_text)}</div>`:''}<div id="checkoutSum" class="sum"></div><div class="trustline"><span>✓ Valores conferidos</span><span>✓ Acompanhamento do pedido</span><span>✓ Dados protegidos</span></div><button id="sendOrder" class="primary">CONFIRMAR E ENVIAR PEDIDO</button>`);bindClose();
  document.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{orderType=b.dataset.type;openCheckout()});renderAddress();
  if(orderType==='delivery'){const n=$('#neighborhood');if(saved.neighborhood_id)n.value=saved.neighborhood_id;$('#street').value=saved.street||'';$('#number').value=saved.number||'';$('#complement').value=saved.complement||'';$('#reference').value=saved.reference||'';const gps=document.createElement('button');gps.type='button';gps.id='useCustomerGps';gps.className='secondary gpsFill';gps.textContent='📍 Usar minha localização como referência';$('#addressBox').appendChild(gps);gps.onclick=()=>{if(!navigator.geolocation)return alert('Localização não disponível neste aparelho.');gps.disabled=true;gps.textContent='Buscando localização...';navigator.geolocation.getCurrentPosition(pos=>{const link=`https://maps.google.com/?q=${pos.coords.latitude},${pos.coords.longitude}`;$('#reference').value=($('#reference').value.trim()?$('#reference').value.trim()+' • ':'')+link;gps.textContent='✓ Localização adicionada'},()=>{gps.disabled=false;gps.textContent='Tentar localização novamente'},{enableHighAccuracy:true,timeout:15000})}}
  renderPixPaymentPanel();$('#payment').onchange=renderPixPaymentPanel;$('#custPhone').oninput=e=>e.target.value=phoneMask(e.target.value);$('#coupon').oninput=e=>{e.target.value=e.target.value.toUpperCase();const c=(data.coupons||[]).find(x=>String(x.code).toUpperCase()===e.target.value.trim());$('#couponFeedback').textContent=e.target.value.trim()?(c&&c.active!==false?'Cupom encontrado. O desconto será confirmado ao enviar.':'O cupom será validado ao enviar.') : ''};$('#neighborhood')?.addEventListener('change',renderCheckoutSum);renderCheckoutSum();$('#sendOrder').onclick=sendOrder;
}

async function sendOrder(){
  const btn=$('#sendOrder');try{const customer={name:$('#custName').value.trim(),phone:$('#custPhone').value.trim()};if(customer.name.length<2)throw new Error('Informe o seu nome.');if(!validPhone(customer.phone))throw new Error('Informe um WhatsApp válido com DDD.');if(!cart.length)throw new Error('Seu carrinho está vazio.');if(!data.settings.store_open)throw new Error('A loja está fechada no momento.');const min=Number(data.settings.min_order||0);if(cartSubtotal()<min)throw new Error(`O pedido mínimo é ${fmt(min)}.`);const payload={customer,type:orderType,payment:$('#payment').value,change_for:$('#changeFor').value.trim(),coupon_code:$('#coupon').value.trim(),notes:$('#orderNotes').value.trim(),items:cart.map(x=>({product_id:x.product.id,qty:x.qty,addon_ids:x.addons.map(a=>a.id),note:x.note}))};if(payload.payment!=='Dinheiro')payload.change_for='';if(orderType==='delivery'){payload.address={street:$('#street').value.trim(),number:$('#number').value.trim(),neighborhood_id:$('#neighborhood').value,complement:$('#complement').value.trim(),reference:$('#reference').value.trim()};if(!payload.address.street||!payload.address.number||!payload.address.neighborhood_id)throw new Error('Preencha rua, número e bairro para entrega.')}btn.disabled=true;btn.textContent='ENVIANDO PEDIDO...';const j=await api('create-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});saveCustomerMemory({name:customer.name,phone:phoneMask(customer.phone),...(payload.address||{})});localStorage.setItem('caseirao_last_tracking',JSON.stringify({tracking_code:j.tracking_code,phone:customer.phone}));cart=[];updateCartBar();const wa=digits(data.settings.whatsapp||'86995653888');const receiptText=`Olá! Acabei de fazer o pedido #${j.order_number}. Código ${j.tracking_code}.`;modal(`<div class="sheeth"><div><h2>Pedido recebido ✅</h2><div class="adminSub">Agora é com o Caseirão</div></div><button class="x" data-close>×</button></div><div class="success"><b>Pedido #${j.order_number}</b><br>Código: <b>${esc(j.tracking_code)}</b><br>Total: <b>${fmt(j.total)}</b></div><div class="operationHint">Guarde o código. Você poderá acompanhar todas as etapas do pedido.</div><button id="trackNow" class="primary">ACOMPANHAR PEDIDO</button>${payload.payment==='Pix'?`<a class="whatsappAction" href="https://wa.me/55${wa}?text=${encodeURIComponent(receiptText+' Vou enviar o comprovante do Pix.')}">ENVIAR COMPROVANTE DO PIX</a>`:''}`);bindClose();$('#trackNow').onclick=()=>openTracking(j.tracking_code,customer.phone)}catch(e){alert(e.message||String(e));if(btn){btn.disabled=false;btn.textContent='CONFIRMAR E ENVIAR PEDIDO'}}
}

function paymentKind(value){const key=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();if(key.includes('pix'))return'pix';if(key.includes('dinheiro'))return'dinheiro';if(key.includes('cartao')||key.includes('credito')||key.includes('debito'))return'cartao';return''}
function renderAdmin(){if(!admin)return;const current=shiftOrders(),valid=current.filter(o=>o.status!=='cancelado'),sales=valid.reduce((s,o)=>s+Number(o.total||0),0),payments=valid.reduce((totals,o)=>{const kind=paymentKind(o.payment);if(kind)totals[kind]+=Number(o.total||0);return totals},{pix:0,dinheiro:0,cartao:0});modal(`<div class="sheeth adminHead"><div class="grow"><h2>Central Caseirão</h2><div class="adminSub">Operação e gestão do negócio</div></div><button id="adminLogout" class="secondary adminLogout">Sair</button><button class="x" data-close aria-label="Fechar">×</button></div><div class="admgrid compactMetrics"><div class="metric"><b>${current.length}</b><span>Pedidos no caixa</span></div><div class="metric"><b>${fmt(sales)}</b><span>Vendas no caixa</span></div><div class="metric storeMetric"><b class="${admin.settings.store_open?'green':'red'}">${admin.settings.store_open?'ABERTA':'FECHADA'}</b><span>Loja agora</span></div></div><div class="paymentMetrics" aria-label="Vendas por forma de pagamento"><div class="paymentMetric">${centralPaymentBadge('Cartão')}<b>${fmt(payments.cartao)}</b></div><div class="paymentMetric">${centralPaymentBadge('Pix')}<b>${fmt(payments.pix)}</b></div><div class="paymentMetric">${centralPaymentBadge('Dinheiro')}<b>${fmt(payments.dinheiro)}</b></div></div><div class="admbar">${[['pedidos','Operação'],['premiado','🎁 Pedido Premiado'],['producao','Produção'],['caixa','Caixa'],['entregas','🛵 Entregas'],['gestao','Gestão'],['relatorios','Histórico'],['produtos','Produtos'],['bairros','Bairros'],['adicionais','Adicionais'],['cupons','Cupons'],['banner','Banner'],['loja','Loja']].map(([k,n])=>`<button data-tab="${k}" class="${adminTab===k?'on':''}">${n}</button>`).join('')}</div><div id="admContent"></div>`,true);bindClose();$('#adminLogout').onclick=()=>{sessionStorage.removeItem('caseirao_admin_pin');if(orderWatcher)clearInterval(orderWatcher);admin=null;openAdmin()};document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdmin()});renderAdminTab()}

function renderAdminTab(){const box=$('#admContent');if(!box)return;if(adminTab==='atendimento_chat')renderCustomerSupportInbox(box);else if(adminTab==='pedidos')renderOrders(box);else if(adminTab==='producao')renderKitchen(box);else if(adminTab==='caixa')renderCash(box);else if(adminTab==='entregas')renderDeliveryHub(box);else if(adminTab==='gestao')renderManagement(box);else if(adminTab==='fidelidade')renderLoyaltyAdmin(box);else if(adminTab==='relatorios')renderReportsAdmin(box);else if(adminTab==='produtos')renderProductsAdmin(box);else if(adminTab==='bairros')renderNeighborhoodsAdmin(box);else if(adminTab==='adicionais')renderAddonsAdmin(box);else if(adminTab==='cupons')renderCouponsAdmin(box);else if(adminTab==='banner')renderBannerAdmin(box);else if(adminTab==='loja')renderStoreAdmin(box)}

function orderMatchesPaymentFilter(order,filter){
  if(!filter||filter==='all')return true;
  const kind=paymentKind(order.payment);
  const isStoreCard=String(order.payment||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()==='cartao caseirao';
  return filter==='caseirao'?isStoreCard:kind===filter&&!isStoreCard;
}

function orderCashChange(order){
  if(paymentKind(order.payment)!=='dinheiro')return null;
  const raw=String(order.change_for??'').trim();
  if(!raw||/^(?:sem troco|n[aã]o(?: precisa(?: de troco)?)?|pix)$/i.test(raw)){
    return {target:null,amount:0};
  }
  const value=raw.replace(/^(?:troco\s+(?:para|pra)\s*:?\s*)?(?:r\$\s*)?/i,'').trim();
  const brazilianValue=/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/;
  const decimalValue=/^\d+\.\d{1,2}$/;
  const target=brazilianValue.test(value)?Number(value.replace(/\./g,'').replace(',','.')):
    decimalValue.test(value)?Number(value):NaN;
  const total=Number(order.total);
  if(!Number.isFinite(target)||order.total==null||!Number.isFinite(total)||total<0){
    return {target:null,amount:null};
  }
  if(target===0)return {target:null,amount:0};
  const cents=Math.round(target*100)-Math.round(total*100);
  return {target,amount:cents>=0?cents/100:null};
}

function orderMatchesBoardFilter(order,filter){
  const status=order.status;
  const finished=status==='entregue'||status==='cancelado';
  if(filter==='active')return !finished;
  if(filter==='finished')return finished;
  if(filter==='novo')return status==='novo'||status==='confirmado';
  return filter===status;
}

function renderOrders(box){
  const all=shiftOrders(),filter=box.dataset.orderFilter||'active',searchText=box.querySelector('#orderSearch')?.value||'';
  const query=searchText.trim().toLowerCase();
  const paymentFilter=box.dataset.orderPayment||'all';
  const paymentOptions=[['all','Todos'],['pix','Pix'],['cartao','Cartão'],['dinheiro','Dinheiro'],['caseirao','Cartão Caseirão']];

  const draw=()=>{
    const visible=all.filter(o=>{
      const matches=!query||`${o.order_number} ${o.customer_name} ${o.customer_phone}`.toLowerCase().includes(query);
      const group=orderMatchesBoardFilter(o,filter);
      return matches&&group&&orderMatchesPaymentFilter(o,paymentFilter);
    });

    box.innerHTML=`${caseiraoPrinterPanelHtml()}<div class="operationHint">Pedidos atrasados ficam destacados após 35 minutos. Use a busca para localizar nome, telefone ou número.</div><div class="proToolbar"><input id="orderSearch" class="in" placeholder="Buscar pedido..." value="${esc(query)}"><button id="manualOrder" class="primary">+ PEDIDO MANUAL</button></div><div class="orderPaymentFilters" role="group" aria-label="Forma de pagamento">${paymentOptions.map(([key,label])=>`<button type="button" data-order-payment="${key}" aria-pressed="${key===paymentFilter}">${label}</button>`).join('')}</div><div class="proFilters">${[['active','Em andamento'],['novo','Novos'],['preparando','Em preparo'],['pronto','Prontos'],['em_rota','Em rota'],['finished','Finalizados']].map(([k,n])=>`<button data-ofilter="${k}" class="${filter===k?'on':''}">${n}</button>`).join('')}</div>${visible.length?visible.map(o=>orderAdminCard(o,['entregue','cancelado'].includes(o.status))).join(''):'<div class="empty cleanEmpty"><b>Nenhum pedido nesta lista</b><span>Os pedidos aparecerão aqui automaticamente.</span></div>'}`;

    const printerPanel=box.querySelector('#caseiraoPrinterPanel');
    const operationHint=box.querySelector('.operationHint');
    if(operationHint)box.append(operationHint);
    if(printerPanel)box.append(printerPanel);
    bindCaseiraoPrinterPanel();
    $('#manualOrder').onclick=openManualOrder;
    $('#orderSearch').value=searchText;
    $('#orderSearch').oninput=e=>{
      const {selectionStart,selectionEnd}=e.target;
      const wasFocused=document.activeElement===e.target;
      renderOrders(box);
      const input=box.querySelector('#orderSearch');
      if(wasFocused&&input){
        input.focus({preventScroll:true});
        input.setSelectionRange(selectionStart,selectionEnd);
      }
    };
    document.querySelectorAll('[data-ofilter]').forEach(b=>b.onclick=()=>{
      box.dataset.orderFilter=b.dataset.ofilter;
      renderOrders(box);
    });
    box.querySelectorAll('[data-order-payment]').forEach(button=>button.onclick=()=>{
      box.dataset.orderPayment=button.dataset.orderPayment;
      renderOrders(box);
      box.querySelector('[data-order-payment][aria-pressed="true"]')?.focus({preventScroll:true});
    });
    bindPrintButtons();

    document.querySelectorAll('[data-st]').forEach(b=>b.onclick=async()=>{
      const next=b.dataset.st;
      const orderId=String(b.dataset.oid||'');
      const card=b.closest('details.order');
      const wasOpen=!!card?.open;
      const cardTop=card?.getBoundingClientRect().top;
      const scrollHost=document.querySelector('.admWorkspaceMain')||document.querySelector('.sheet.full');
      const savedScroll=scrollHost?.scrollTop||0;

      if(next==='cancelado'){
        const reason=prompt('Informe o motivo do cancelamento:');
        if(!reason)return;
        b.dataset.cancelReason=reason
      }

      try{
        b.disabled=true;
        const order = admin.orders.find(item => String(item.id) === orderId);
        const payment = next === 'entregue' ? await window.caseiraoConfirmReceived(order) : {};
        if (!payment) { b.disabled=false; return; }
        await adminCall('update_status',{
          order_id:orderId,
          status:next,
          reason:b.dataset.cancelReason||'',
          ...payment
        });

        if(['entregue','cancelado'].includes(next)){
          await deliveryApi('admin_stop',{order_id:orderId},true).catch(()=>{})
        }

        admin=await adminCall('snapshot');

        /* Atualiza somente a lista de pedidos.
           Não chama renderAdmin(), pois isso recriava o modal inteiro
           e fechava o pedido aberto ao trocar o status. */
        renderOrders(box);

        // Mantém os pedidos recolhidos após mudar de etapa e marca o pedido
        // movimentado com uma borda vermelha temporária.
        const sameOrder=[...box.querySelectorAll('details.orderDetailed')]
          .find(el=>[...el.querySelectorAll('[data-oid]')].some(btn=>String(btn.dataset.oid||'')===orderId));
        if(sameOrder){
          sameOrder.open=false;
          sameOrder.classList.add('caseiraoPedidoMovido');
          if(scrollHost && Number.isFinite(cardTop)){
            const delta=sameOrder.getBoundingClientRect().top-cardTop;
            scrollHost.scrollTop+=delta;
          }
          setTimeout(()=>sameOrder.classList.remove('caseiraoPedidoMovido'),4200);
        }else if(scrollHost){
          scrollHost.scrollTop=savedScroll;
        }
      }catch(e){
        b.disabled=false;
        alert(e.message)
      }
    });
  };

  draw()
}

function kitchenWhatsAppHtml(o){
  if(!customerWhatsAppNumber(o.customer_phone))return '<div class="kitchenPhoneMissing">⚠️ Cliente sem WhatsApp válido</div>';
  const stages=[['novo','RECEBIDO'],['confirmado','ACEITO'],['preparando','EM PREPARO'],
    ['pronto',o.type==='pickup'?'PODE BUSCAR':'PRONTO']];
  if(o.type==='delivery')stages.push(['em_rota','EM ROTA']);
  stages.push(['entregue',o.type==='pickup'?'RETIRADO':o.type==='delivery'?'ENTREGUE':'FINALIZADO']);
  return `<div class="kitchenWhatsApp"><b>💬 AVISAR CLIENTE NO ${customerWhatsAppName.toUpperCase()}</b><div>${stages.map(([stage,label])=>
    `<a href="${esc(customerWhatsAppUrl(o,stage))}" data-whatsapp-route-order="${esc(customerWhatsAppRouteOrder(o,stage))}" target="${customerWhatsAppTarget}" rel="noopener">${label}</a>`).join('')}</div></div>`;
}
function renderKitchen(box){const orders=shiftOrders().filter(o=>['novo','confirmado','preparando','pronto'].includes(o.status));box.innerHTML=`<div class="kitchenToolbar"><button id="manualOrderKitchen" class="primary">+ PEDIDO MANUAL</button><button id="connectPrinterKitchen" class="secondary">🖨️ CONECTAR BLUETOOTH</button><button id="refreshKitchen" class="secondary">↻ ATUALIZAR</button></div><div id="printerState" class="printerState kitchenPrinterState">${btWriteChar&&btDevice?.gatt?.connected?`Conectada: ${esc(btPrinterName)}`:navigator.bluetooth?'Impressora Bluetooth disponível no Chrome.':'Bluetooth indisponível neste navegador.'}</div><div class="operationHint">Produção completa: cliente, tempo, pagamento, endereço, itens, impressão e mensagens do WhatsApp.</div><div class="kitchenGrid">${orders.length?orders.map(o=>{const m=orderMinutes(o),late=m>=35,created=new Date(o.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),change=o.change_for?` • Troco para ${esc(o.change_for)}`:'';return `<article class="kitchenCard kitchenFullCard ${late?'late':''}"><div class="ordertop kitchenOrderTop"><div><b class="orderNumber">#${o.order_number}</b><div class="kitchenCreated">Recebido às ${esc(created)}</div></div><span class="grow"></span>${orderWaitHtml(o)}</div><div class="kitchenCustomer"><div><span>CLIENTE</span><b>${esc(o.customer_name||'Não informado')}</b><a href="tel:${esc(o.customer_phone||'')}">${esc(o.customer_phone||'Sem telefone')}</a></div><div><span>PEDIDO E PAGAMENTO</span><b>${esc(orderTypeLabel(o.type))}</b><small>${esc(paymentLabel(o.payment))} • ${fmt(o.total)}${change}</small></div></div>${o.type==='delivery'?`<div class="kitchenAddress"><b>📍 ENDEREÇO COMPLETO</b><span>${esc(orderAddress(o))}</span></div>`:`<div class="kitchenAddress pickup"><b>📦 ${esc(orderTypeLabel(o.type))}</b><span>Cliente busca no estabelecimento</span></div>`}<div class="kitchenItems">${(o.order_items||[]).map(i=>`<div class="kitchenItem"><b>${Number(i.quantity||1)}x ${esc(i.product_name||'Item')}</b>${(i.order_item_addons||[]).map(a=>`<div class="kitchenAddon">+ ${esc(a.addon_name)}</div>`).join('')}${i.note?`<div class="kitchenNote">Observação do item: ${esc(i.note)}</div>`:''}</div>`).join('')}</div>${o.notes?`<div class="kitchenNote"><b>OBSERVAÇÃO GERAL:</b> ${esc(o.notes)}</div>`:''}<div class="printActions kitchenPrintActions"><button class="mainPrint" data-webprint="${o.id}">🧾 IMPRIMIR PEDIDO</button><button class="bt" data-btprint="${o.id}">🖨️ BLUETOOTH</button></div>${kitchenWhatsAppHtml(o)}${driverReadyWhatsAppHtml(o)}${o.status==='pronto'?'<div class="notice">✓ Pedido pronto</div>':`<button class="primary kitchenMainAction" data-kitchen="${o.id}" data-next="${o.status==='novo'||o.status==='confirmado'?'preparando':'pronto'}">${o.status==='novo'||o.status==='confirmado'?'INICIAR PREPARO':'MARCAR COMO PRONTO'}</button>`}</article>`}).join(''):'<div class="empty">Nenhum pedido aguardando produção.</div>'}</div>`;$('#manualOrderKitchen').onclick=openManualOrder;$('#refreshKitchen').onclick=async()=>{admin=await adminCall('snapshot');renderKitchen(box)};$('#connectPrinterKitchen').onclick=async()=>{try{await connectBluetoothPrinter()}catch(e){setPrinterState(e.message||String(e),'error');alert(e.message||String(e))}};bindPrintButtons(orders);document.querySelectorAll('[data-kitchen]').forEach(b=>b.onclick=async()=>{try{b.disabled=true;await adminCall('update_status',{order_id:b.dataset.kitchen,status:b.dataset.next});admin=await adminCall('snapshot');renderKitchen(box)}catch(e){b.disabled=false;alert(e.message)}})}

const renderKitchenPaymentBase=renderKitchen;
renderKitchen=function(box){
  const originalShiftOrders=shiftOrders;
  shiftOrders=()=>originalShiftOrders().filter(orderPaymentConfirmed);
  try{return renderKitchenPaymentBase(box)}finally{shiftOrders=originalShiftOrders}
};

const renderOrdersPaymentBase=renderOrders;
renderOrders=function(box){
  renderOrdersPaymentBase(box);
  shiftOrders().filter(o=>!orderPaymentConfirmed(o)).forEach(o=>{
    const action=box.querySelector(`[data-oid="${CSS.escape(String(o.id))}"]`);
    const card=action?.closest('.orderDetailed');
    if(!card)return;
    card.classList.add('paymentPendingOrder');
    const body=card.querySelector('.orderBody');
    if(body&&!body.querySelector('.pixPendingWarning'))body.insertAdjacentHTML('afterbegin',`<div class="err pixPendingWarning"><b>${String(o.payment).toLowerCase()==='pix'?'PIX':'CARTÃO ONLINE'} PENDENTE</b><br>Aguarde a confirmação do pagamento para liberar a produção e a impressão.</div>`);
    card.querySelectorAll('[data-st]').forEach(button=>{if(!['novo','cancelado'].includes(button.dataset.st))button.disabled=true});
    card.querySelectorAll('[data-webprint],[data-btprint]').forEach(button=>button.disabled=true);
  });
};

function cashOrders(){return shiftOrders().filter(orderCountsAsSale)}
function renderCash(box){const orders=cashOrders(),sales=orders.reduce((s,o)=>s+Number(o.total||0),0),delivery=orders.reduce((s,o)=>s+Number(o.delivery_fee||0),0),discount=orders.reduce((s,o)=>s+Number(o.discount||0)+Number(o.delivery_discount||0),0),byPay={};orders.forEach(o=>byPay[o.payment||'Não informado']=(byPay[o.payment||'Não informado']||0)+Number(o.total||0));box.innerHTML=`<div class="financeGrid"><div class="financeCard"><span>Valor dos pedidos liberados</span><b>${fmt(sales)}</b></div><div class="financeCard"><span>Pedidos válidos</span><b>${orders.length}</b></div><div class="financeCard"><span>Ticket médio</span><b>${fmt(orders.length?sales/orders.length:0)}</b></div><div class="financeCard"><span>Taxas de entrega</span><b>${fmt(delivery)}</b></div><div class="financeCard"><span>Descontos concedidos</span><b>${fmt(discount)}</b></div><div class="financeCard"><span>Cancelados</span><b>${shiftOrders().filter(o=>o.status==='cancelado').length}</b></div></div><div class="sectionTitle">Modalidades dos pedidos</div><div class="reportBreak">${Object.entries(byPay).map(([k,v])=>`<div class="reportRow"><span>${esc(k)}</span><b>${fmt(v)}</b></div>`).join('')||'<div class="mini">Nenhum recebimento.</div>'}</div><div class="operationHint">O fechamento oficial e o arquivamento continuam no menu Loja. Os valores acima são dos pedidos deste expediente. Consulte os recebimentos efetivos e as pendências em Relatórios.</div>`}

function renderManagement(box){const orders=(admin.orders||[]).filter(orderCountsAsSale),sales=orders.reduce((s,o)=>s+Number(o.total||0),0),productCount={},addonCount={},hours={};orders.forEach(o=>{hours[String(new Date(o.created_at).getHours()).padStart(2,'0')+'h']=(hours[String(new Date(o.created_at).getHours()).padStart(2,'0')+'h']||0)+1;(o.order_items||[]).forEach(i=>{productCount[i.product_name||'Item']=(productCount[i.product_name||'Item']||0)+Number(i.quantity||1);(i.order_item_addons||[]).forEach(a=>addonCount[a.addon_name||'Adicional']=(addonCount[a.addon_name||'Adicional']||0)+Number(i.quantity||1))})});const rank=obj=>Object.entries(obj).sort((a,b)=>b[1]-a[1]).slice(0,5);box.innerHTML=`<div class="financeGrid"><div class="financeCard"><span>Vendas carregadas</span><b>${fmt(sales)}</b></div><div class="financeCard"><span>Pedidos válidos</span><b>${orders.length}</b></div><div class="financeCard"><span>Ticket médio</span><b>${fmt(orders.length?sales/orders.length:0)}</b></div></div><div class="sectionTitle">Produtos mais vendidos</div><div class="reportBreak">${rank(productCount).map(([n,q])=>`<div class="rankRow"><b>${esc(n)}</b><span>${q} un.</span></div>`).join('')||'<div class="mini">Sem dados.</div>'}</div><div class="sectionTitle">Adicionais mais escolhidos</div><div class="reportBreak">${rank(addonCount).map(([n,q])=>`<div class="rankRow"><b>${esc(n)}</b><span>${q} un.</span></div>`).join('')||'<div class="mini">Sem dados.</div>'}</div><div class="sectionTitle">Horários com mais pedidos</div><div class="reportBreak">${rank(hours).map(([n,q])=>`<div class="rankRow"><b>${esc(n)}</b><span>${q} pedidos</span></div>`).join('')||'<div class="mini">Sem dados.</div>'}</div>`}

async function renderLoyaltyAdmin(box){box.innerHTML='<div class="notice">Carregando clientes...</div>';try{const result=await loyaltyAdmin('snapshot'),customers=result.customers||[];let target=loyaltyTarget(result);const available=customers.reduce((sum,c)=>sum+Math.max(0,Number(c.loyalty_rewards_earned||0)-Number(c.loyalty_rewards_redeemed||0)),0);const draw=(query='')=>{const q=query.toLowerCase(),list=customers.filter(c=>!q||`${c.name} ${c.phone}`.toLowerCase().includes(q)).sort((a,b)=>{const ab=Number(a.loyalty_rewards_earned||0)-Number(a.loyalty_rewards_redeemed||0),bb=Number(b.loyalty_rewards_earned||0)-Number(b.loyalty_rewards_redeemed||0);return bb-ab||Number(b.order_count||0)-Number(a.order_count||0)});box.innerHTML=`<div class="financeGrid"><div class="financeCard"><span>Clientes cadastrados</span><b>${customers.length}</b></div><div class="financeCard"><span>Brindes disponíveis</span><b>${available}</b></div><div class="financeCard"><span>Regra atual</span><b>${target} pedidos</b></div></div><div class="loyaltyCard"><div class="sectionTitle" style="margin-top:0">Regra da fidelidade</div><div class="operationHint">Escolha quantos lanches/pedidos o cliente precisa completar para ganhar 1 brinde. A alteração vale para todos os clientes.</div><div class="row"><div class="field"><label>Quantidade para ganhar o brinde</label><input id="loyaltyTarget" class="in" type="number" inputmode="numeric" min="1" max="100" step="1" value="${target}"></div><div class="field" style="display:flex;align-items:flex-end"><button id="saveLoyaltyRule" class="primary">SALVAR REGRA</button></div></div><div id="loyaltyRuleFeedback"></div></div><div class="operationHint">Cada pedido soma automaticamente pelo WhatsApp. Ao completar ${target}, o cliente ganha um brinde.</div><input id="loyaltySearch" class="in" placeholder="Buscar cliente ou WhatsApp..." value="${esc(query)}">${list.map(c=>{const count=Number(c.order_count||0),earned=Number(c.loyalty_rewards_earned||0),redeemed=Number(c.loyalty_rewards_redeemed||0),balance=Math.max(0,earned-redeemed),cycle=count%target,progress=cycle===0&&count>0?target:cycle;return `<div class="loyaltyCard"><div class="loyaltyCardTop"><div class="grow"><b>${esc(c.name)}</b><div class="mini">${esc(phoneMask(c.phone))} • ${count} ${count===1?'pedido':'pedidos'}</div></div>${balance>0?`<span class="rewardBadge">🎁 ${balance} disponível</span>`:`<span class="loyaltyCount">${progress}/${target}</span>`}</div><div class="loyaltyTrack"><div class="loyaltyFill" style="width:${Math.min(100,(progress/target)*100)}%"></div></div>${balance>0?`<div class="loyaltyActions"><button class="primary" data-redeem="${c.id}" data-name="${esc(c.name)}">MARCAR BRINDE ENTREGUE</button></div>`:`<div class="mini">Faltam ${cycle===0&&count>0?target:target-cycle} pedidos para o próximo brinde.</div>`}</div>`}).join('')||'<div class="empty">Nenhum cliente encontrado.</div>'}`;$('#loyaltySearch').oninput=e=>draw(e.target.value.trim());$('#saveLoyaltyRule').onclick=async()=>{const btn=$('#saveLoyaltyRule'),feedback=$('#loyaltyRuleFeedback'),value=Math.round(Number($('#loyaltyTarget').value));try{if(!Number.isInteger(value)||value<1||value>100)throw new Error('Informe uma quantidade entre 1 e 100.');btn.disabled=true;btn.textContent='SALVANDO...';const saved=await loyaltyAdmin('save_rule',{orders_required:value});target=loyaltyTarget(saved?.rule||saved);data.settings.loyalty_orders_required=target;if(admin?.settings)admin.settings.loyalty_orders_required=target;feedback.innerHTML='<div class="success" style="margin-top:10px">Regra salva com sucesso.</div>';setTimeout(()=>draw(query),650)}catch(e){feedback.innerHTML=`<div class="err" style="margin-top:10px">${esc(e.message||String(e))}</div>`;btn.disabled=false;btn.textContent='TENTAR SALVAR NOVAMENTE'}};document.querySelectorAll('[data-redeem]').forEach(btn=>btn.onclick=async()=>{if(!confirm(`Confirmar que o brinde de ${btn.dataset.name} foi entregue?`))return;try{btn.disabled=true;await loyaltyAdmin('redeem',{customer_id:btn.dataset.redeem});await renderLoyaltyAdmin(box)}catch(e){btn.disabled=false;alert(e.message||String(e))}})};draw()}catch(e){box.innerHTML=`<div class="err">${esc(e.message||String(e))}</div>`}}

function editAddon(a){a=a||{name:'',price:'',active:true};modal(`<div class="sheeth"><div><h2>${a.id?'Editar adicional':'Novo adicional'}</h2><div class="adminSub">Cadastro seguro</div></div><button class="x" data-close>×</button></div><div class="field"><label>Nome *</label><input id="aName" class="in" value="${esc(a.name)}" placeholder="Ex.: Bacon"></div><div class="field"><label>Preço *</label><input id="aPrice" class="in" inputmode="decimal" value="${esc(a.price)}" placeholder="0,00"></div><label class="addon"><input id="aActive" type="checkbox" ${a.active?'checked':''}><span>Disponível para venda</span></label><div id="addonError"></div><div class="twoBtns"><button id="saveA" class="primary">SALVAR ADICIONAL</button>${a.id?'<button id="delA" class="secondary danger">Excluir</button>':'<button class="secondary" data-close>Cancelar</button>'}</div>`);bindClose();$('#saveA').onclick=async()=>{const btn=$('#saveA'),name=$('#aName').value.trim(),raw=$('#aPrice').value.trim(),price=num(raw),error=$('#addonError');try{error.innerHTML='';if(name.length<2)throw new Error('Informe o nome do adicional.');if(raw===''||price<0)throw new Error('Informe um preço válido.');btn.disabled=true;btn.textContent='SALVANDO...';await adminCall('upsert_addon',{id:a.id||null,name,price,active:$('#aActive').checked});admin=await adminCall('snapshot');adminTab='adicionais';renderAdmin()}catch(e){error.innerHTML=`<div class="err" style="margin-bottom:10px">${esc(e.message||String(e))}</div>`;btn.disabled=false;btn.textContent='TENTAR SALVAR NOVAMENTE'}};if($('#delA'))$('#delA').onclick=async()=>{if(!confirm(`Excluir o adicional “${a.name}”?`))return;try{$('#delA').disabled=true;await adminCall('delete_addon',{id:a.id});admin=await adminCall('snapshot');adminTab='adicionais';renderAdmin()}catch(e){alert(e.message||String(e));$('#delA').disabled=false}}}

/* Correção definitiva da fidelidade: nome e telefone são escritos juntos no
   mesmo bloco visível de cada cartão. */
const renderLoyaltyAdminWithNames=renderLoyaltyAdmin;
renderLoyaltyAdmin=async function(box){
  await renderLoyaltyAdminWithNames(box);
  const reveal=()=>{
    box.querySelectorAll('.loyaltyCardTop .grow').forEach(grow=>{
      const originalName=grow.querySelector('b');
      const details=grow.querySelector('.mini');
      if(!details||details.dataset.customerIdentity==='ready')return;
      const name=String(originalName?.textContent||'').trim()||'Nome não cadastrado';
      const phoneAndOrders=String(details.textContent||'').trim();
      details.dataset.customerIdentity='ready';
      details.innerHTML=`<strong style="display:block!important;margin:0 0 5px!important;color:#291409!important;-webkit-text-fill-color:#291409!important;opacity:1!important;visibility:visible!important;font-size:18px!important;font-weight:950!important;line-height:1.25!important">${esc(name)}</strong><span style="display:block!important;color:#7d6554!important;-webkit-text-fill-color:#7d6554!important;font-size:13px!important">${esc(phoneAndOrders)}</span>`;
      if(originalName)originalName.remove();
    });
  };
  reveal();
  box._loyaltyNameObserver?.disconnect();
  box._loyaltyNameObserver=new MutationObserver(reveal);
  box._loyaltyNameObserver.observe(box,{childList:true,subtree:true});
};

/* CASEIRAO EXPERIENCE V1 — navegação, carrinho, instalação e avisos */
let installPrompt=null,apiPending=0,apiTimer=null,lastCartCount=0;
const nativeAlert=window.alert.bind(window);
function showAppToast(message,type='info'){showPassiveNotice(message,type,String(message||''))}
window.alert=message=>showAppToast(message,/erro|falha|não foi|inválid|indisponível/i.test(String(message))?'err':'ok');
function setLoading(active){apiPending=Math.max(0,apiPending+(active?1:-1));clearTimeout(apiTimer);if(apiPending>0)apiTimer=setTimeout(()=>$('#loadingBar')?.classList.remove('hide'),220);else $('#loadingBar')?.classList.add('hide')}
const apiOriginal=api;api=async function(slug,opts={}){setLoading(true);try{return await apiOriginal(slug,opts)}finally{setLoading(false)}};

function persistCart(){try{localStorage.setItem('caseirao_cart',JSON.stringify(cart))}catch{}}
function restoreCart(){try{const saved=JSON.parse(localStorage.getItem('caseirao_cart')||'[]');if(Array.isArray(saved))cart=saved.filter(x=>x&&x.product&&Number(x.qty)>0).map(x=>({...x,key:x.key||crypto.randomUUID(),qty:Math.min(30,Math.max(1,Number(x.qty)||1)),addons:Array.isArray(x.addons)?x.addons:[]}))}catch{cart=[]}}
const updateCartBarOriginal=updateCartBar;updateCartBar=function(){const count=cartCount();persistCart();updateCartBarOriginal();if(count>lastCartCount&&lastCartCount>=0)showAppToast('Produto adicionado ao carrinho.','ok');lastCartCount=count};

const modalOriginal=modal,closeModalOriginal=closeModal;
function modalHeading(){return modalRoot.querySelector('.sheeth h2')?.textContent?.trim()||''}
modal=function(html,full=false){const wasOpen=!!modalRoot.firstElementChild;modalOriginal(html,full);const sheet=modalRoot.querySelector('.sheet');if(sheet&&!sheet.querySelector('.modalNav'))sheet.insertAdjacentHTML('afterbegin','<nav class="modalNav" aria-label="Navegação"><button type="button" data-smart-back>← Voltar</button><button type="button" data-modal-home>⌂ Início</button></nav>');sheet?.querySelector('[data-smart-back]')?.addEventListener('click',smartBack);sheet?.querySelector('[data-modal-home]')?.addEventListener('click',goHome);if(!wasOpen&&!history.state?.caseiraoModal)history.pushState({caseiraoModal:true},'',location.href)};
closeModal=function(fromHistory=false){closeModalOriginal();if(!fromHistory&&history.state?.caseiraoModal)history.back()};
function smartBack(){if(/Finalizar pedido/i.test(modalHeading()))renderCart();else closeModal()}
function goHome(){closeModal();window.scrollTo({top:0,behavior:'smooth'});$('#search').value='';search='';cat='Todos';if(data.products?.length)renderCatalog()}
window.addEventListener('popstate',()=>{if(!modalRoot.firstElementChild)return;if(/Finalizar pedido/i.test(modalHeading())){renderCart();history.pushState({caseiraoModal:true},'',location.href)}else closeModal(true)});

renderCart=function(){modal(`<div class="sheeth"><div><h2>Seu pedido</h2><div class="adminSub">Confira os itens antes de continuar</div></div><button class="x" data-close aria-label="Fechar">×</button></div><div id="cartLines"></div><div class="cartBreakdown"><div class="sumrow"><span>Produtos</span><b>${fmt(cartSubtotal())}</b></div><div class="sumrow"><span>Entrega</span><span class="mini">Calculada no endereço</span></div><div class="sumrow total"><span>Subtotal</span><b>${fmt(cartSubtotal())}</b></div></div><div class="twoBtns"><button class="secondary" data-close>CONTINUAR COMPRANDO</button><button id="goCheckout" class="primary" ${cart.length?'':'disabled'}>FINALIZAR PEDIDO</button></div>`);bindClose();const box=$('#cartLines');box.innerHTML=cart.length?cart.map(x=>`<div class="lineitem cartLine"><div class="cartDetails">${x.product.image_url?`<img class="cartThumb" src="${esc(x.product.image_url)}" alt="">`:'<div class="cartThumb"></div>'}<div class="grow"><b>${esc(x.product.name)}</b><div class="mini">${x.addons.map(a=>esc(a.name)).join(', ')||'Sem adicionais'}${x.note?'<br>'+esc(x.note):''}</div><div class="mini">${fmt((priceOf(x.product)+x.addons.reduce((s,a)=>s+Number(a.price||0),0))*x.qty)}</div></div></div><div class="qty"><button data-q="${x.key}" data-d="-1" aria-label="Diminuir">−</button><b>${x.qty}</b><button data-q="${x.key}" data-d="1" aria-label="Aumentar">+</button></div></div>`).join(''):'<div class="empty">Seu carrinho está vazio.</div>';document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{const x=cart.find(i=>i.key===b.dataset.q);if(!x)return;x.qty+=Number(b.dataset.d);if(x.qty<=0)cart=cart.filter(i=>i.key!==x.key);updateCartBar();renderCart()});$('#goCheckout')?.addEventListener('click',openCheckout)};

function openCustomerLoyalty(){const saved=(()=>{try{return JSON.parse(localStorage.getItem('caseirao_last_tracking')||'{}')}catch{return{}}})(),memory=customerMemory(),target=loyaltyTarget(data.settings);modal(`<div class="sheeth"><div><h2>Minha fidelidade</h2><div class="adminSub">A cada ${target} pedidos, você ganha um brinde</div></div><button class="x" data-close>×</button></div><div class="notice">Digite somente o mesmo WhatsApp usado nos seus pedidos.</div><div class="field"><label>Seu WhatsApp cadastrado</label><input id="loyaltyPhone" class="in" inputmode="tel" autocomplete="tel" value="${esc(phoneMask(saved.phone||memory.phone||''))}" placeholder="(86) 99999-9999"></div><button id="checkLoyalty" class="primary">VER MINHA FIDELIDADE</button><div id="customerLoyaltyResult"></div>`);bindClose();$('#loyaltyPhone').oninput=e=>e.target.value=phoneMask(e.target.value);$('#checkLoyalty').onclick=async()=>{const btn=$('#checkLoyalty'),phone=$('#loyaltyPhone').value.trim();try{if(!validPhone(phone))throw new Error('Informe um WhatsApp válido com DDD.');btn.disabled=true;btn.textContent='CONSULTANDO...';const result=await loyaltyStatus(phone);saveCustomerMemory({...memory,phone:phoneMask(phone)});$('#customerLoyaltyResult').innerHTML=loyaltyHtml(result.loyalty)}catch(e){$('#customerLoyaltyResult').innerHTML=`<div class="err" style="margin-top:12px">${esc(e.message||String(e))}</div>`}finally{btn.disabled=false;btn.textContent='VER MINHA FIDELIDADE'}}}

function installManifest(){try{const manifest={name:'O Caseirão Burger',short_name:'Caseirão',description:'Cardápio e pedidos do O Caseirão Burger',start_url:location.pathname,scope:location.pathname.replace(/[^/]*$/,''),display:'standalone',background_color:'#f3f4f6',theme_color:'#ffffff',icons:[]};const link=document.createElement('link');link.rel='manifest';link.href=URL.createObjectURL(new Blob([JSON.stringify(manifest)],{type:'application/manifest+json'}));document.head.appendChild(link)}catch{}}
async function installApp(){if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone){showAppToast('O Caseirão já está instalado neste celular.','ok');return}if(installPrompt){installPrompt.prompt();const choice=await installPrompt.userChoice;installPrompt=null;if(choice.outcome==='accepted')showAppToast('Aplicativo instalado com sucesso.','ok');return}modal(`<div class="sheeth"><div><h2>Instalar o Caseirão</h2><div class="adminSub">Crie um atalho na tela inicial</div></div><button class="x" data-close>×</button></div><div class="installSteps"><div class="installStep"><b>1</b><div>Abra o menu do navegador, nos <strong>três pontinhos</strong>.</div></div><div class="installStep"><b>2</b><div>Toque em <strong>Adicionar à tela inicial</strong> ou <strong>Instalar aplicativo</strong>.</div></div><div class="installStep"><b>3</b><div>Confirme em <strong>Instalar</strong>.</div></div></div><div class="notice">Depois disso, o Caseirão abrirá pelo ícone na tela do celular.</div>`);bindClose()}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('#installBtn')?.classList.add('ready')});
window.addEventListener('appinstalled',()=>showAppToast('Caseirão instalado na tela inicial.','ok'));
window.addEventListener('beforeunload',event=>{if(!cart.length)return;event.preventDefault();event.returnValue='' });
