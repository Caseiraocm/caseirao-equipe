'use strict';
/* CONTROLE FINANCEIRO DO ENTREGADOR — V25
 * Consolida o valor de troco que sai do caixa e o total que precisa voltar.
 * Usa os campos já persistidos pela API (change_float, cash_received e
 * change_given), sem criar dependência de uma migração adicional no banco. */
const driverCashControl=(()=>{
  const moneyNumber=value=>{
    if(typeof value==='number')return Number.isFinite(value)?value:0;
    const raw=String(value??'').trim().replace(/R\$|\s/g,'');
    if(!raw)return 0;
    const normalized=raw.includes(',')?raw.replace(/\./g,'').replace(',','.'):raw;
    const parsed=Number(normalized.replace(/[^0-9.-]/g,''));
    return Number.isFinite(parsed)?parsed:0;
  };
  const isCashOrder=order=>String(order?.payment||'').trim().toLocaleLowerCase('pt-BR')==='dinheiro';
  const suggestedChange=order=>isCashOrder(order)?Math.max(0,moneyNumber(order?.change_for)-moneyNumber(order?.total)):0;
  const expectedReturn=assignment=>{
    const order=assignment?.orders||{};
    const float=Math.max(0,moneyNumber(assignment?.change_float));
    return isCashOrder(order)?float+Math.max(0,moneyNumber(order.total)):float;
  };
  return {isCashOrder,suggestedChange,expectedReturn,moneyNumber};
})();

(()=>{
  const {isCashOrder,suggestedChange,expectedReturn,moneyNumber}=driverCashControl;
  const assignmentFinished=assignment=>['delivered','returned','settled'].includes(assignment?.status);

  const cashControlStyle=document.createElement('style');
  cashControlStyle.textContent=`
    .cashControlHint{margin:9px 0;padding:10px 11px;border:1px solid #cfe1ee;border-radius:11px;background:#f1f8fd;color:#31566f;font-size:11px;line-height:1.45}
    .cashControlHint b{color:#173f59}.cashControlGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:9px 0}
    .cashControlBox{padding:10px;border:1px solid #dce2e7;border-radius:11px;background:#f7f9fa}.cashControlBox small{display:block;color:#68727c;font-size:9px;font-weight:900;text-transform:uppercase}.cashControlBox b{display:block;margin-top:4px;color:#1f252b;font-size:16px}.cashControlBox.return b{color:#147342}
    .cashControlTotals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:11px 0}.cashControlTotal{padding:12px;border:1px solid #dce2e7;border-radius:13px;background:#fff}.cashControlTotal small{display:block;color:#68727c;font-size:9px;font-weight:900;text-transform:uppercase}.cashControlTotal b{display:block;margin-top:5px;font-size:17px}.cashControlTotal.return{border-color:#bcdcc8;background:#f2fbf5}.cashControlTotal.return b{color:#147342}
    @media(max-width:480px){.cashControlTotals{grid-template-columns:1fr 1fr}.cashControlTotal.return{grid-column:1/-1}}
  `;
  document.head.appendChild(cashControlStyle);

  function enhanceAvailableCashFields(root=document){
    root.querySelectorAll('[data-change-float]').forEach(input=>{
      const id=input.dataset.changeFloat;
      const order=(deliveryHub?.orders||[]).find(item=>String(item.id)===String(id));
      if(!order||input.dataset.cashReady==='1')return;
      input.dataset.cashReady='1';
      const suggestion=suggestedChange(order);
      if(suggestion>0&&!input.value)input.value=suggestion.toFixed(2).replace('.',',');
      input.placeholder='R$ 0,00';
      const field=input.closest('.field');
      const label=field?.querySelector('label');
      if(label)label.textContent='Troco que o entregador levará';
      const hint=document.createElement('div');
      hint.className='cashControlHint';
      hint.innerHTML=isCashOrder(order)
        ? `Cliente pediu troco para <b>${fmt(moneyNumber(order.change_for))}</b>. Sugestão de saída: <b>${fmt(suggestion)}</b>. O entregador deverá trazer <b>${fmt(moneyNumber(order.total)+suggestion)}</b>.`
        : 'Pagamento sem dinheiro: deixe o troco em R$ 0,00.';
      field?.appendChild(hint);
    });
  }

  const originalDeliveryAdminCard=deliveryAdminCard;
  deliveryAdminCard=function(assignment){
    const order=assignment?.orders||{};
    const taken=Math.max(0,moneyNumber(assignment?.change_float));
    const expected=expectedReturn(assignment);
    const informed=Math.max(0,moneyNumber(assignment?.cash_received));
    let html=originalDeliveryAdminCard(assignment);
    const label=assignmentFinished(assignment)&&informed>0?'Valor trazido/informado':'Deve trazer ao caixa';
    html=html.replace('<small>Dinheiro a acertar</small><b>'+fmt(informed)+'</b>',`<small>${label}</small><b>${fmt(assignmentFinished(assignment)&&informed>0?informed:expected)}</b>`);
    const details=`<div class="cashControlGrid"><div class="cashControlBox"><small>Saiu para troco</small><b>${fmt(taken)}</b></div><div class="cashControlBox return"><small>${label}</small><b>${fmt(assignmentFinished(assignment)&&informed>0?informed:expected)}</b></div></div>`;
    return html.replace('<div class="mini">',details+'<div class="mini">');
  };

  const deliveryHubCashBase=renderDeliveryHub;
  renderDeliveryHub=async function(box){
    const result=await deliveryHubCashBase(box);
    enhanceAvailableCashFields(box||document);
    if(box&&deliveryHub){
      const assignments=deliveryHub.assignments||[];
      const active=assignments.filter(item=>item.status!=='settled');
      const taken=active.reduce((sum,item)=>sum+Math.max(0,moneyNumber(item.change_float)),0);
      const expected=active.reduce((sum,item)=>sum+expectedReturn(item),0);
      const informed=active.filter(assignmentFinished).reduce((sum,item)=>sum+Math.max(0,moneyNumber(item.cash_received)),0);
      const hero=box.querySelector('.deliveryProHero');
      if(hero&&!hero.nextElementSibling?.classList.contains('cashControlTotals'))hero.insertAdjacentHTML('afterend',`<div class="cashControlTotals"><div class="cashControlTotal"><small>Troco com entregadores</small><b>${fmt(taken)}</b></div><div class="cashControlTotal return"><small>Previsto para retornar</small><b>${fmt(expected)}</b></div><div class="cashControlTotal"><small>Já informado nas entregas</small><b>${fmt(informed)}</b></div></div>`);
    }
    return result;
  };

  async function finishDeliveryWithCash(id,button){
    const assignment=(driverSnapshot?.assignments||[]).find(item=>String(item.id)===String(id));
    if(!assignment||assignmentFinished(assignment))return;
    const order=assignment.orders||{};
    const taken=Math.max(0,moneyNumber(assignment.change_float));
    const expected=expectedReturn(assignment);
    button.disabled=true;button.textContent='CONFIRMANDO ENTREGA...';
    try{
      let current=assignment.status;
      if(current==='assigned'||current==='problem'){await driverAppApi('status',{assignment_id:id,status:'route'});current='route'}
      if(current==='route'){await driverAppApi('status',{assignment_id:id,status:'arrived'});current='arrived'}
      if(current==='arrived'){
        const payload={assignment_id:id,status:'delivered',payment_confirmed:true};
        if(isCashOrder(order)){
          const answer=prompt(`CONFERÊNCIA DO DINHEIRO\n\nTroco levado: ${fmt(taken)}\nValor do pedido: ${fmt(order.total)}\nPrevisto para trazer: ${fmt(expected)}\n\nQuanto o entregador está trazendo ao caixa?`,expected.toFixed(2).replace('.',','));
          if(answer===null){button.disabled=false;button.textContent='✓ MARCAR COMO ENTREGUE';return}
          const actual=moneyNumber(answer);
          if(actual<0)throw new Error('Informe um valor válido.');
          payload.cash_received=actual;
          payload.change_given=suggestedChange(order);
        }
        await driverAppApi('status',payload);
      }
      stopDriverAreaGps();
      await renderDriverArea(null,{returnedFromDelivery:true});
    }catch(error){button.disabled=false;button.textContent='✓ MARCAR COMO ENTREGUE';alert(error.message||'Não foi possível confirmar a entrega.')}
  }

  const driverCashBase=renderDriverArea;
  renderDriverArea=async function(...args){
    const result=await driverCashBase(...args);
    document.querySelectorAll('[data-driver-deliver]').forEach(button=>{
      const id=button.dataset.driverDeliver;
      const assignment=(driverSnapshot?.assignments||[]).find(item=>String(item.id)===String(id));
      const content=button.closest('.driverOrder')?.querySelector('.driverDeliveryInfo');
      if(assignment&&content&&!content.querySelector('.cashControlGrid')){
        const taken=Math.max(0,moneyNumber(assignment.change_float)),expected=expectedReturn(assignment);
        content.insertAdjacentHTML('beforeend',`<div class="cashControlGrid"><div class="cashControlBox"><small>Troco que você levou</small><b>${fmt(taken)}</b></div><div class="cashControlBox return"><small>Valor para trazer</small><b>${fmt(expected)}</b></div></div>`);
      }
      button.onclick=()=>finishDeliveryWithCash(id,button);
    });
    return result;
  };
})();

/* Correção segura de pedidos das mesas — disponível para Atendimento e ADM. */
const tableOrderEditStyle=document.createElement('style');tableOrderEditStyle.textContent=`
.tableOrderActions{display:grid;grid-template-columns:1fr;gap:8px;margin-top:10px}.tableOrderEdit{width:100%;min-height:43px;border:1px solid #d59a6d;border-radius:11px;background:#fff5ec;color:#9b4013;font-size:12px;font-weight:950}.tableOrderEdit:disabled{opacity:.55}.tableEditNotice{margin:10px 0;padding:11px 12px;border:1px solid #e8c69f;border-radius:12px;background:#fff8ee;color:#684226;font-size:12px;line-height:1.45}.tableEditTotal{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 0;font-size:14px}.tableEditTotal b{font-size:21px}.tableEditLocked{padding:9px 10px;border:1px solid #dfe3e7;border-radius:10px;background:#f5f6f7;color:#68717a;font-size:11px;font-weight:800}
`;document.head.appendChild(tableOrderEditStyle);

function editableTableOrder(order){return order&&!['entregue','cancelado'].includes(String(order.status||''))}
function tableOrderDetailsHtml(order,mode){
  const items=(order.order_items||[]).map(item=>`<div class="tableItemLine"><span>${Number(item.quantity||1)}x ${esc(item.product_name||'Item')}${(item.order_item_addons||[]).map(addon=>`<small class="tableAddonLine">+ ${esc(addon.addon_name||'Adicional')}${Number(addon.price||0)>0?` • ${fmt(addon.price)}`:''}</small>`).join('')}${item.note?`<small style="display:block">Obs.: ${esc(item.note)}</small>`:''}</span><b>${fmt(item.line_total||Number(item.unit_price||0)*Number(item.quantity||1))}</b></div>`).join('');
  const action=editableTableOrder(order)?`<div class="tableOrderActions"><button class="tableOrderEdit" data-edit-table-order="${esc(order.id)}" data-edit-mode="${mode}">CORRIGIR PEDIDO</button></div>`:`<div class="tableEditLocked">Pedido finalizado — edição bloqueada.</div>`;
  return `${items}${order.notes?`<div class="mini">${esc(order.notes)}</div>`:''}${action}`;
}
remoteOrdersHtml=function(session,mode='employee'){
  const orders=session.orders||[];
  return orders.length?orders.map(order=>`<details class="tableOrder"><summary><span><b>Pedido #${esc(order.order_number)}</b><small>${esc(statusLabel[order.status]||order.status)}${order.employee_id?' • funcionário':''}</small></span><b>${fmt(order.total)}</b></summary><div>${tableOrderDetailsHtml(order,mode)}</div></details>`).join(''):'<div class="empty cleanEmpty"><b>Comanda vazia</b><span>Aguardando lançamento.</span></div>';
};

function bindTableOrderEditButtons(table,session,adminMode){
  document.querySelectorAll('[data-edit-table-order]').forEach(button=>button.onclick=()=>{
    const order=(session.orders||[]).find(item=>String(item.id)===String(button.dataset.editTableOrder));
    if(order)openTableOrderEditor(table,session,order,adminMode);
  });
}

function tableOrderItemsPayload(products,quantities,unitNotes){
  return products.flatMap(product=>{
    const quantity=quantities.get(String(product.id))||0,notes=unitNotes.get(String(product.id))||[];
    return Array.from({length:quantity},(_,index)=>({product_id:product.id,qty:1,addon_ids:[],note:String(notes[index]||'').trim()}));
  });
}

function openTableOrderEditor(table,session,order,adminMode){
  if(!editableTableOrder(order))return alert('Esse pedido já foi finalizado e não pode mais ser alterado.');
  const products=(adminMode?(admin?.products||data.products||[]):(employeeSnapshot?.products||[])).filter(product=>product.active!==false),quantities=new Map(),unitNotes=new Map();
  (order.order_items||[]).forEach(item=>{
    const id=String(item.product_id||''),product=products.find(entry=>String(entry.id)===id);if(!product)return;
    const quantity=Math.max(1,Number(item.quantity)||1),current=quantities.get(id)||0,notes=unitNotes.get(id)||[];
    quantities.set(id,current+quantity);for(let index=0;index<quantity;index++)notes.push(index===0?String(item.note||''):'');unitNotes.set(id,notes);
  });
  const total=()=>products.reduce((sum,product)=>sum+(quantities.get(String(product.id))||0)*counterPriceOf(product),0);
  modal(`<div class="sheeth"><div><h2>Corrigir pedido #${esc(order.order_number)}</h2><div class="adminSub">Mesa ${String(table.table_number).padStart(2,'0')} • ${adminMode?'Administrador':'Atendimento'}</div></div><button class="x" id="backTableEdit">←</button></div><div class="tableEditNotice"><b>Atenção:</b> ao salvar, a comanda e o total da mesa serão atualizados. Confira os itens antes de confirmar.</div><div class="employeeProductSearch"><span>⌕</span><input id="tableEditSearch" class="in" placeholder="Buscar produto..."></div><div class="employeeCatalog">${operationalCatalogHtml(products)}</div><div class="field"><label>Observação geral do pedido</label><textarea id="tableEditNotes" class="ta" placeholder="Opcional">${esc(order.notes||'')}</textarea></div><div class="manualFooter"><div><span>Novo total</span><b id="tableEditTotal">${fmt(total())}</b></div><button id="saveTableEdit" class="primary">SALVAR CORREÇÃO</button></div>`,true);
  const refresh=()=>{products.forEach(product=>{const id=String(product.id),quantity=quantities.get(id)||0,counter=$(`[data-rqty="${CSS.escape(id)}"]`);if(counter){counter.textContent=quantity;counter.closest('.employeeProductCard')?.classList.toggle('selected',quantity>0)}if(quantity)renderUnitNotes(id,product.name||'Item',quantity,unitNotes)});$('#tableEditTotal').textContent=fmt(total())};
  $('#backTableEdit').onclick=()=>adminMode?renderRemoteAdminAccount(table,session):openEmployeeTable(table.id);
  $('#tableEditSearch').oninput=event=>filterOperationalCatalog(event.target.value);
  document.querySelectorAll('[data-rproduct]').forEach(button=>button.onclick=()=>{const id=String(button.dataset.rproduct),next=Math.max(0,(quantities.get(id)||0)+Number(button.dataset.d)),product=products.find(entry=>String(entry.id)===id);quantities.set(id,next);renderUnitNotes(id,product?.name||'Item',next,unitNotes);const counter=$(`[data-rqty="${CSS.escape(id)}"]`);if(counter){counter.textContent=next;counter.closest('.employeeProductCard')?.classList.toggle('selected',next>0)}$('#tableEditTotal').textContent=fmt(total())});
  refresh();
  $('#saveTableEdit').onclick=async()=>{const button=$('#saveTableEdit'),items=tableOrderItemsPayload(products,quantities,unitNotes);if(!items.length)return alert('O pedido precisa ter pelo menos um item. Para cancelar, use o fluxo de cancelamento.');if(!confirm(`Salvar a correção do pedido #${order.order_number}?`))return;try{button.disabled=true;button.textContent='SALVANDO...';await employeeApi('update_table_order',{table_session_id:session.id,order_id:order.id,items,notes:$('#tableEditNotes').value.trim()},adminMode);if(adminMode){await loadEmployeeAdmin();const fresh=remoteSessionForTable(table.id);if(!fresh)throw new Error('A mesa não está mais aberta.');showAppToast(`Pedido #${order.order_number} corrigido pelo ADM.`,'ok');renderRemoteAdminAccount(table,fresh)}else{employeeSnapshot=await employeeApi('employee_snapshot');showAppToast(`Pedido #${order.order_number} corrigido.`,'ok');openEmployeeTable(table.id)}}catch(error){alert(error.message||String(error));button.disabled=false;button.textContent='SALVAR CORREÇÃO'}};
}

const renderRemoteAdminAccountEditBase=renderRemoteAdminAccount;renderRemoteAdminAccount=function(table,session){
  renderRemoteAdminAccountEditBase(table,session);const list=[...document.querySelectorAll('.tableOrder')];list.forEach((card,index)=>{const order=(session.orders||[])[index],body=card.querySelector('summary+div');if(order&&body){body.innerHTML=tableOrderDetailsHtml(order,'admin')}});bindTableOrderEditButtons(table,session,true);
};
const openEmployeeTableEditBase=openEmployeeTable;openEmployeeTable=async function(tableId){await openEmployeeTableEditBase(tableId);const table=(employeeSnapshot?.tables||[]).find(item=>String(item.id)===String(tableId)),session=remoteSessionForTable(tableId,employeeSnapshot);if(table&&session){const list=[...document.querySelectorAll('.tableOrder')];list.forEach((card,index)=>{const order=(session.orders||[])[index],body=card.querySelector('summary+div');if(order&&body)body.innerHTML=tableOrderDetailsHtml(order,'employee')});bindTableOrderEditButtons(table,session,false)}};

/* Lançamento de mesa com adicionais — Atendimento e ADM. */
function tableCatalogSource(adminMode){return adminMode?(admin||data):(employeeSnapshot||{})}
function tableAllowedAddons(productId,adminMode){
  const source=tableCatalogSource(adminMode),links=source.product_addons||[],allowed=new Set(links.filter(link=>String(link.product_id)===String(productId)).map(link=>String(link.addon_id)));
  return (source.addons||[]).filter(addon=>allowed.has(String(addon.id))&&addon.active!==false&&!addon.sold_out);
}
openRemoteOrderForm=function(table,session,adminMode){
  const products=(adminMode?(admin?.products||data.products||[]):(employeeSnapshot?.products||[])).filter(product=>product.active!==false&&!product.sold_out),quantities=new Map(),unitNotes=new Map(),addonSelections=new Map();
  const total=()=>products.reduce((sum,product)=>{const id=String(product.id),quantity=quantities.get(id)||0,selected=addonSelections.get(id)||new Set(),extra=tableAllowedAddons(id,adminMode).filter(addon=>selected.has(String(addon.id))).reduce((value,addon)=>value+Number(addon.price||0),0);return sum+quantity*(counterPriceOf(product)+extra)},0);
  const drawTotal=()=>{const output=$('#remoteOrderTotal');if(output)output.textContent=fmt(total())};
  modal(`<div class="sheeth"><div><h2>Mesa ${String(table.table_number).padStart(2,'0')}</h2><div class="adminSub">Escolha os produtos e adicionais</div></div><button class="x" id="backRemoteOrder">←</button></div><div class="employeeProductSearch"><span>⌕</span><input id="remoteProductSearch" class="in" placeholder="Buscar lanche, bebida, batata..."></div><div class="employeeCatalog">${operationalCatalogHtml(products)}</div><div class="field"><label>Observação geral da mesa</label><textarea id="remoteOrderNotes" class="ta" placeholder="Opcional: recado geral para toda a rodada"></textarea></div><div class="manualFooter"><div><span>Total com adicionais</span><b id="remoteOrderTotal">${fmt(0)}</b></div><button id="saveRemoteOrder" class="primary">ENVIAR À PRODUÇÃO</button></div>`,true);
  products.forEach(product=>{const id=String(product.id),card=$(`[data-rqty="${CSS.escape(id)}"]`)?.closest('.employeeProductCard'),addons=tableAllowedAddons(id,adminMode);if(!card||!addons.length)return;card.insertAdjacentHTML('beforeend',`<div class="manualAddonBox tableAddonBox" data-table-addons="${esc(id)}"><b>ADICIONAIS</b><div>${addons.map(addon=>`<label><input type="checkbox" data-table-addon="${esc(id)}" value="${esc(addon.id)}"><span>${esc(addon.name)}</span><strong>+ ${fmt(addon.price)}</strong></label>`).join('')}</div><small>Os adicionais selecionados valem para todas as unidades deste item.</small></div>`)});
  $('#backRemoteOrder').onclick=()=>adminMode?renderRemoteAdminAccount(table,session):openEmployeeTable(table.id);
  $('#remoteProductSearch').oninput=event=>filterOperationalCatalog(event.target.value);
  document.querySelectorAll('[data-rproduct]').forEach(button=>button.onclick=()=>{const id=String(button.dataset.rproduct),quantity=Math.max(0,(quantities.get(id)||0)+Number(button.dataset.d)),product=products.find(item=>String(item.id)===id);quantities.set(id,quantity);const counter=$(`[data-rqty="${CSS.escape(id)}"]`),card=counter?.closest('.employeeProductCard');if(counter)counter.textContent=quantity;card?.classList.toggle('selected',quantity>0);card?.querySelector('.tableAddonBox')?.classList.toggle('visible',quantity>0);renderUnitNotes(id,product?.name||'Item',quantity,unitNotes);drawTotal()});
  document.querySelectorAll('[data-table-addon]').forEach(input=>input.onchange=()=>{const id=String(input.dataset.tableAddon),selected=addonSelections.get(id)||new Set(),addonId=String(input.value);if(input.checked){if(selected.size>=10){input.checked=false;return alert('Escolha no máximo 10 adicionais por item.')}selected.add(addonId)}else selected.delete(addonId);addonSelections.set(id,selected);drawTotal()});
  $('#saveRemoteOrder').onclick=async()=>{const button=$('#saveRemoteOrder'),items=products.flatMap(product=>{const id=String(product.id),quantity=quantities.get(id)||0,notes=unitNotes.get(id)||[],addonIds=[...(addonSelections.get(id)||new Set())];return Array.from({length:quantity},(_,index)=>({product_id:product.id,qty:1,addon_ids:addonIds,note:String(notes[index]||'').trim()}))});if(!items.length)return alert('Adicione pelo menos um item.');try{button.disabled=true;button.textContent='ENVIANDO...';await employeeApi('create_table_order',{table_session_id:session.id,items,notes:$('#remoteOrderNotes').value,phone:data.settings?.whatsapp||'86995653888'},adminMode);if(adminMode){await loadEmployeeAdmin();const fresh=remoteSessionForTable(table.id);showAppToast(`Itens lançados na Mesa ${table.table_number} pelo ADM.`,'ok');renderRemoteAdminAccount(table,fresh)}else{employeeSnapshot=await employeeApi('employee_snapshot');showAppToast(`Pedido lançado na Mesa ${table.table_number}.`,'ok');openEmployeeTable(table.id)}}catch(error){alert(error.message||String(error));button.disabled=false;button.textContent='ENVIAR À PRODUÇÃO'}};
};

/* Detecta correções reais da comanda sem repetir avisos por simples mudança de updated_at. */
const tableOrderContentSignature=order=>JSON.stringify({
  total:Math.round(Number(order?.total||0)*100),
  notes:String(order?.notes||''),
  items:(order?.order_items||[]).map(item=>({
    id:String(item.id||''),product:String(item.product_id||item.product_name||''),quantity:Number(item.quantity||1),
    unit:Math.round(Number(item.unit_price||0)*100),line:Math.round(Number(item.line_total||0)*100),note:String(item.note||''),
    addons:(item.order_item_addons||[]).map(addon=>`${addon.addon_id||addon.addon_name||''}:${Math.round(Number(addon.price||0)*100)}`).sort()
  })).sort((a,b)=>(a.id+a.product+a.note).localeCompare(b.id+b.product+b.note))
});
const notifiedTableEdits=new Map();
const checkNewOrdersTableEditBase=checkNewOrders;checkNewOrders=async function(){
  const before=new Map();
  for(const order of admin?.orders||[]){
    before.set(String(order.id),{
      order,
      signature:order.table_session_id?tableOrderContentSignature(order):null,
      status:String(order.status||'')
    });
  }
  await checkNewOrdersTableEditBase();
  const edited=(admin?.orders||[]).filter(order=>{
    if(!order.table_session_id)return false;
    const id=String(order.id),old=before.get(id);
    if(!old||String(order.status||'')!==old.status)return false;
    const signature=tableOrderContentSignature(order);
    if(notifiedTableEdits.get(id)===signature||signature===(old.signature??tableOrderContentSignature(old.order)))return false;
    notifiedTableEdits.set(id,signature);
    return true;
  });
  if(!edited.length)return;
  const box=$('#admContent');
  if(box){if(adminTab==='pedidos')renderOrders(box);else if(adminTab==='producao')renderKitchen(box);else if(adminTab==='caixa')renderCash(box);else if(adminTab==='mesas')await renderRemoteTables(box)}
  const numbers=edited.slice(0,3).map(order=>`#${order.order_number}`).join(', '),extra=edited.length>3?` e mais ${edited.length-3}`:'';
  showAppToast(`${edited.length===1?'Pedido':'Pedidos'} ${numbers}${extra} ${edited.length===1?'foi corrigido':'foram corrigidos'}. Confira os itens.`,'ok');
};

/* Pedido de balcão com adicionais vinculados ao produto. */
(() => {
  function allowedManualAddons(productId){
    const links=admin?.product_addons||data.product_addons||[];
    const allowed=new Set(links.filter(link=>String(link.product_id)===String(productId)).map(link=>String(link.addon_id)));
    return (admin?.addons||data.addons||[]).filter(addon=>allowed.has(String(addon.id))&&addon.active!==false&&!addon.sold_out);
  }
  function manualItems(products,quantities,unitNotes,addonSelections){
    return products.flatMap(product=>{
      const id=String(product.id),quantity=quantities.get(id)||0,notes=unitNotes.get(id)||[],addonIds=[...(addonSelections.get(id)||new Set())];
      return Array.from({length:quantity},(_,index)=>({product_id:product.id,qty:1,addon_ids:addonIds,note:String(notes[index]||'').trim()}));
    });
  }

  openManualOrder=function(){
    let manualType='pickup';
    const counterCustomerName='Cliente Balcão';
    const counterDisplayPhone='(00) 00000-0000';
    const products=(admin?.products||data.products||[]).filter(product=>product.active!==false&&!product.sold_out);
    const quantities=new Map(),unitNotes=new Map(),addonSelections=new Map();
    const combo=window.CaseiraoComboDrinks;
    const catalog={
      products:admin?.products||data.products||[],
      addons:admin?.addons||data.addons||[],
      product_addons:admin?.product_addons||data.product_addons||[]
    };
    const drinkOptions=new Map(products.map(product=>[String(product.id),combo.options(catalog,product.id)]));
    const drinkDraft=new Map();
    const addonsFor=id=>allowedManualAddons(id).filter(addon=>!combo.includes(addon.id));
    const selectedDrinks=id=>{
      const drinkBox=workspace.querySelector(`[data-manual-drinks="${CSS.escape(id)}"]`);
      return Array.from(drinkBox?.querySelectorAll('[data-combo-drink]')||[],select=>select.value);
    };
    const itemPrice=product=>{
      const id=String(product.id),selected=addonSelections.get(id)||new Set();
      return counterPriceOf(product)+addonsFor(id).filter(addon=>selected.has(String(addon.id)))
        .reduce((sum,addon)=>sum+Number(addon.price||0),0);
    };

    modal(`
      <section class="manualOrderWorkspace" aria-labelledby="manualOrderTitle">
        <header class="manualOrderHeader">
          <button type="button" id="backToAdmin" aria-label="Voltar à Central">← <span>Voltar</span></button>
          <h2 id="manualOrderTitle">Novo pedido manual</h2>
        </header>
        <div class="manualOrderColumns">
          <section class="manualCatalogPane" aria-labelledby="manualCatalogTitle">
            <div class="manualCatalogHead">
              <h3 id="manualCatalogTitle">Produtos</h3>
              <input id="manualProductSearch" class="in" type="search" aria-label="Buscar produtos" placeholder="Buscar lanche, combo, bebida...">
            </div>
            <div class="manualCatalogScroll">
              <div class="employeeCatalog">${operationalCatalogHtml(products)}</div>
              <p class="manualCatalogEmpty" hidden>Nenhum produto encontrado.</p>
            </div>
          </section>
          <section class="manualDetailsPane" aria-labelledby="manualDetailsTitle">
            <h3 id="manualDetailsTitle">Dados do pedido</h3>
            <div class="manualOrderTypes" role="group" aria-label="Tipo do pedido">
              <button type="button" data-mtype="delivery" aria-pressed="false">Entrega</button>
              <button type="button" data-counter-order aria-pressed="false">Balcão</button>
              <button type="button" data-mtype="pickup" class="on" aria-pressed="true">Retirada</button>
              <button type="button" data-mtype="local" aria-pressed="false">No local</button>
            </div>
            <div class="manualFields">
              <div class="field" id="manualNameField"><label for="mName">Nome do cliente</label><input id="mName" class="in" autocomplete="off"></div>
              <div class="field" id="manualPhoneField"><label for="mPhone">Telefone</label><input id="mPhone" class="in" inputmode="tel" placeholder="(86) 99999-9999"></div>
            </div>
            <div id="manualCustomerMatches" aria-label="Clientes encontrados" hidden></div>
            <div class="mini" id="manualCustomerStatus" role="status" hidden></div>
            <div id="manualAddress" hidden>
              <h4>Endereço da entrega</h4>
              <div class="manualFields">
                <div class="field"><label for="mStreet">Rua / Avenida</label><input id="mStreet" class="in"></div>
                <div class="field"><label for="mNumber">Número</label><input id="mNumber" class="in"></div>
                <div class="field manualFullField"><label for="mNeighborhood">Bairro</label><select id="mNeighborhood" class="sel"><option value="">Selecione</option>${(admin?.neighborhoods||[]).filter(n=>n.active!==false).map(n=>`<option value="${esc(n.id)}">${esc(n.name)} • ${fmt(n.fee)}</option>`).join('')}</select></div>
                <div class="field"><label for="mComplement">Complemento</label><input id="mComplement" class="in"></div>
                <div class="field"><label for="mReference">Referência</label><input id="mReference" class="in"></div>
              </div>
            </div>
            <div class="manualFields">
              <div class="field"><label for="mPayment">Pagamento</label><select id="mPayment" class="sel"><option>Pix</option><option>Dinheiro</option><option>Cartão</option></select></div>
              <div class="field" id="manualChangeField" hidden><label for="mChange">Troco para</label><input id="mChange" class="in" inputmode="decimal" placeholder="R$ 0,00" disabled></div>
            </div>
            <section class="manualBasket" aria-labelledby="manualBasketTitle">
              <h4 id="manualBasketTitle">Itens do pedido</h4>
              <div id="manualBasketItems" aria-live="polite"></div>
            </section>
            <details class="manualNotes">
              <summary>Observação geral</summary>
              <textarea id="mNotes" class="ta" aria-label="Observação geral do pedido" placeholder="Recado para toda a comanda"></textarea>
            </details>
          </section>
        </div>
        <footer class="manualOrderSubmit">
          <div id="manualOrderError" class="manualOrderError" role="alert" tabindex="-1" hidden></div>
          <div class="manualOrderTotal"><span id="manualTotalLabel">Total estimado</span><b id="manualTotal">${fmt(0)}</b></div>
          <button type="button" id="saveManual" class="primary">Criar pedido</button>
        </footer>
      </section>`,true);

    const workspace=$('.manualOrderWorkspace');
    const types=[...workspace.querySelectorAll('.manualOrderTypes button')];
    const nameInput=$('#mName'),phoneInput=$('#mPhone'),neighborhoodInput=$('#mNeighborhood');
    const matches=$('#manualCustomerMatches'),customerStatus=$('#manualCustomerStatus');
    const addressFields={
      street:$('#mStreet'),
      number:$('#mNumber'),
      neighborhood_id:neighborhoodInput,
      complement:$('#mComplement'),
      reference:$('#mReference')
    };
    let customerTimer,searchRevision=0,selectedCustomer=false;
    const suggestedValues=new Map();
    const canSearchCustomer=()=>['delivery','pickup'].includes(manualType);
    function showCustomerStatus(message=''){
      customerStatus.textContent=message;
      customerStatus.hidden=!message;
    }
    function resetCustomerSearch(){
      clearTimeout(customerTimer);
      searchRevision++;
      matches.replaceChildren();
      matches.hidden=true;
      showCustomerStatus();
    }
    function clearSuggestedValues(editedInput){
      for(const [field,value] of suggestedValues){
        if(field!==editedInput&&field.value===value)field.value='';
      }
      suggestedValues.clear();
      selectedCustomer=false;
    }
    function fillCustomer(customer){
      resetCustomerSearch();
      selectedCustomer=true;
      for(const [key,field] of Object.entries(addressFields)){
        field.value=customer.address?.[key]??'';
        if(field===neighborhoodInput&&!field.value&&!customer.address?.neighborhood_id){
          const savedName=customer.address?.neighborhood_name?.trim().toLocaleLowerCase('pt-BR');
          const neighborhood=(admin?.neighborhoods||[]).find(item=>
            item.active!==false&&savedName&&item.name?.trim().toLocaleLowerCase('pt-BR')===savedName);
          field.value=neighborhood?.id??'';
        }
        if(field.value)suggestedValues.set(field,field.value);
      }
      nameInput.value=customer.name;
      phoneInput.value=phoneMask(String(customer.phone).replace(/^55(?=\d{10,11}$)/,''));
      suggestedValues.set(phoneInput,phoneInput.value);
      syncCustomerStatus();
      nameInput.focus();
    }
    function syncCustomerStatus(){
      if(!selectedCustomer||!canSearchCustomer())return;
      if(manualType==='pickup'){
        showCustomerStatus('Contato preenchido pelo cadastro.');
      }else if(!addressFields.street.value){
        showCustomerStatus('Nenhum endereço salvo. Preencha o endereço da entrega.');
      }else if(!neighborhoodInput.value){
        showCustomerStatus('Confira o endereço e selecione o bairro da entrega.');
      }else{
        showCustomerStatus('Confira o endereço cadastrado antes de criar o pedido.');
      }
    }
    function queueCustomerSearch(input){
      if(selectedCustomer)clearSuggestedValues(input);
      resetCustomerSearch();
      const query=input.value.trim();
      if(!canSearchCustomer()||(input===phoneInput?digits(query).length<4:query.length<2))return;
      const revision=searchRevision;
      const isCurrent=()=>workspace.isConnected&&revision===searchRevision;
      customerTimer=setTimeout(async()=>{
        showCustomerStatus('Buscando clientes…');
        try{
          const result=await adminCall('search_manual_order_customers',{query});
          if(!isCurrent())return;
          const customers=result?.customers||[];
          for(const customer of customers){
            const button=document.createElement('button');
            button.type='button';
            button.className='secondary';
            button.style.margin='4px';
            button.textContent=customer.name+' · '+phoneMask(String(customer.phone).replace(/^55(?=\d{10,11}$)/,''));
            button.onclick=()=>fillCustomer(customer);
            matches.append(button);
          }
          matches.hidden=!customers.length;
          showCustomerStatus(customers.length?'Selecione o cliente pelo nome e WhatsApp.':'Nenhum cadastro encontrado. Você pode preencher os dados manualmente.');
        }catch(error){
          if(isCurrent())showCustomerStatus('Busca indisponível. Você pode preencher os dados manualmente.');
        }
      },250);
    }
    function drawBasket(){
      const rows=products.filter(product=>quantities.get(String(product.id))>0);
      $('#manualBasketItems').innerHTML=rows.length?`<ul>${rows.map(product=>{
        const id=String(product.id),quantity=quantities.get(id);
        const selected=addonSelections.get(id)||new Set();
        const additions=addonsFor(id).filter(addon=>selected.has(String(addon.id))).map(addon=>esc(addon.name));
        const drinks=selectedDrinks(id).map(value=>drinkOptions.get(id).find(option=>option.id===value)?.name||'Refrigerante a escolher');
        const details=[...drinks,...additions];
        return `<li><span><b>${quantity} × ${esc(product.name)}</b>${details.length?`<small>${details.join(', ')}</small>`:''}</span><strong>${fmt(quantity*itemPrice(product))}</strong></li>`;
      }).join('')}</ul>`:'<p>Nenhum item adicionado.</p>';
      $('#manualTotal').textContent=fmt(rows.reduce((sum,product)=>sum+quantities.get(String(product.id))*itemPrice(product),0));
    }
    function syncType(){
      const isCounter=manualType==='counter',isDelivery=manualType==='delivery';
      $('#manualPhoneField label').textContent=isCounter?'Telefone (opcional no balcão)':'WhatsApp';
      $('#manualAddress').hidden=!isDelivery;
      $('#manualTotalLabel').textContent=isDelivery?'Total dos itens':'Total estimado';
    }
    function syncPayment(){
      const cash=$('#mPayment').value==='Dinheiro';
      $('#manualChangeField').hidden=!cash;
      $('#mChange').disabled=!cash;
    }
    $('#backToAdmin').onclick=renderAdmin;
    types.forEach(button=>button.onclick=()=>{
      const nextType=button.dataset.mtype||'counter';
      resetCustomerSearch();
      if(nextType==='counter'&&manualType!=='counter'){
        if(!nameInput.value.trim())nameInput.value=counterCustomerName;
        if(!phoneInput.value.trim())phoneInput.value=counterDisplayPhone;
      }else if(nextType!=='counter'&&manualType==='counter'){
        if(nameInput.value===counterCustomerName)nameInput.value='';
        if(digits(phoneInput.value)===digits(counterDisplayPhone))phoneInput.value='';
      }
      manualType=nextType;
      types.forEach(option=>{
        option.classList.toggle('on',option===button);
        option.setAttribute('aria-pressed',String(option===button));
      });
      syncType();
      syncCustomerStatus();
    });
    $('#mPayment').onchange=syncPayment;
    nameInput.oninput=()=>queueCustomerSearch(nameInput);
    phoneInput.oninput=()=>{
      phoneInput.value=phoneMask(phoneInput.value);
      queueCustomerSearch(phoneInput);
    };
    Object.values(addressFields).forEach(field=>field.addEventListener('input',()=>{
      suggestedValues.delete(field);
      syncCustomerStatus();
    }));
    const empty=workspace.querySelector('.manualCatalogEmpty');
    $('#manualProductSearch').oninput=event=>{
      filterOperationalCatalog(event.target.value);
      empty.hidden=Boolean(workspace.querySelector('[data-rprow]:not(.hide)'));
    };
    empty.hidden=products.length>0;
    syncType();
    syncPayment();
    drawBasket();
    products.forEach(product=>{
      const id=String(product.id),card=$(`[data-rqty="${CSS.escape(id)}"]`)?.closest('.employeeProductCard'),addons=addonsFor(id);
      if(!card)return;
      if(drinkOptions.get(id).length){
        card.insertAdjacentHTML('beforeend',`<div class="comboDrinkGroup" data-manual-drinks="${esc(id)}" hidden></div>`);
        const drinkBox=card.querySelector('[data-manual-drinks]');
        drinkBox.addEventListener('change',()=>{
          drinkDraft.set(id,selectedDrinks(id));
          drawBasket();
        });
      }
      if(!addons.length)return;
      card.insertAdjacentHTML('beforeend',`<div class="manualAddonBox" data-manual-addons="${esc(id)}"><b>ADICIONAIS</b><div>${addons.map(addon=>`<label><input type="checkbox" data-manual-addon="${esc(id)}" value="${esc(addon.id)}"><span>${esc(addon.name)}</span><strong>+ ${fmt(addon.price)}</strong></label>`).join('')}</div><small>Os adicionais selecionados valem para todas as unidades deste item.</small></div>`);
    });

    workspace.querySelectorAll('[data-rproduct]').forEach(button=>button.onclick=()=>{
      const id=String(button.dataset.rproduct),quantity=Math.max(0,(quantities.get(id)||0)+Number(button.dataset.d)),product=products.find(item=>String(item.id)===id);
      quantities.set(id,quantity);const counter=$(`[data-rqty="${CSS.escape(id)}"]`),card=counter?.closest('.employeeProductCard');
      if(counter)counter.textContent=quantity;card?.classList.toggle('selected',quantity>0);card?.querySelector('.manualAddonBox')?.classList.toggle('visible',quantity>0);
      const drinkBox=card?.querySelector('[data-manual-drinks]');
      if(drinkBox){
        const saved=drinkDraft.get(id)||[];
        selectedDrinks(id).forEach((value,index)=>{saved[index]=value;});
        drinkDraft.set(id,saved);
        drinkBox.innerHTML=combo.fields(drinkOptions.get(id),quantity,saved);
        drinkBox.hidden=quantity===0;
      }
      renderUnitNotes(id,product?.name||'Item',quantity,unitNotes);drawBasket();
    });
    workspace.querySelectorAll('[data-manual-addon]').forEach(input=>input.onchange=()=>{
      const id=String(input.dataset.manualAddon),selected=addonSelections.get(id)||new Set(),addonId=String(input.value);
      if(input.checked){const maxAddons=drinkOptions.get(id).length?9:10;if(selected.size>=maxAddons){input.checked=false;return alert(`Escolha no máximo ${maxAddons} adicionais por item.`)}selected.add(addonId)}else selected.delete(addonId);
      addonSelections.set(id,selected);drawBasket();
    });
    const button=$('#saveManual'),errorBox=$('#manualOrderError');
    let pendingOrder=null;
    button.onclick=async()=>{
      if(button.disabled)return;
      errorBox.hidden=true;
      let made;
      try{
        const name=$('#mName').value.trim();
        const enteredPhone=$('#mPhone').value.trim();
        const phone=manualType==='counter'&&digits(enteredPhone)===digits(counterDisplayPhone)?'':enteredPhone;
        const items=manualItems(products,quantities,unitNotes,addonSelections);
        const perProduct=new Map();
        for(const item of items){
          const id=String(item.product_id);
          const options=drinkOptions.get(id);
          if(!options.length)continue;
          const index=perProduct.get(id)||0;
          const selected=selectedDrinks(id)[index];
          if(!options.some(option=>option.id===selected&&option.available)){
            throw new Error('Escolha o refrigerante de cada combo.');
          }
          item.addon_ids=[...item.addon_ids,selected];
          perProduct.set(id,index+1);
        }
        if(name.length<2)throw new Error('Informe o nome do cliente.');
        if(manualType!=='counter'&&!validPhone(phone))throw new Error('Informe um telefone válido com DDD.');
        if(!items.length)throw new Error('Adicione pelo menos um item.');
        const payment=$('#mPayment').value;
        if(phone&&!validPhone(phone))throw new Error('Confira o WhatsApp com DDD.');
        const payload={customer:{name,phone},type:manualType,payment,change_use:Boolean(phone),
          change_for:payment==='Dinheiro'?$('#mChange').value.trim():'',coupon_code:'',
          notes:$('#mNotes').value.trim(),items,source:'manual'};
        if(manualType==='delivery'){
          const street=$('#mStreet').value.trim(),number=$('#mNumber').value.trim(),neighborhood=$('#mNeighborhood').value;
          if(!street||!number||!neighborhood)throw new Error('Preencha rua, número e bairro.');
          payload.address={street,number,neighborhood_id:neighborhood,complement:$('#mComplement').value.trim(),reference:$('#mReference').value.trim()};
        }
        const fingerprint=JSON.stringify(payload);
        if(pendingOrder?.fingerprint!==fingerprint)pendingOrder={fingerprint,id:crypto.randomUUID()};
        button.disabled=true;
        button.textContent='Criando…';
        made=await adminCall('create_manual_order',{...payload,client_request_id:pendingOrder.id});
      }catch(error){
        errorBox.textContent=error.message||String(error);
        errorBox.hidden=false;
        errorBox.focus();
        button.disabled=false;
        button.textContent='Criar pedido';
        return;
      }
      let refreshed=false;
      try{
        const snapshot=await adminCall('snapshot');
        if(workspace.isConnected){
          admin=snapshot;
          knownOrderIds=new Set((admin.orders||[]).map(order=>order.id));
          knownOrderStatuses=new Map((admin.orders||[]).map(order=>[String(order.id),String(order.status||'')]));
          refreshed=true;
        }
      }catch(error){console.warn('Caseirão: pedido criado, atualização da Central pendente.',error);}
      if(workspace.isConnected){adminTab='pedidos';renderAdmin();}
      const credit=Number(made.change_credit_cents||0);
      showAppToast(credit>0
        ? `Pedido #${made.order_number} · Crédito de troco ${fmt(credit/100)} · A pagar ${fmt(made.total)}`
        : refreshed?`Pedido #${made.order_number} criado com sucesso.`:`Pedido #${made.order_number} criado. Atualize a Central se ele ainda não aparecer.`,'ok');
    };
  };
})();

/* Pedido Premiado: compartilha o escopo do ADM e sua API. */
{
  const prizeApi=async(action,payload={})=>api('nightly-prize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:sessionStorage.getItem('caseirao_admin_pin')||'',action,payload})});
  const originalRenderAdminTab=renderAdminTab;
  renderAdminTab=function(){if(adminTab==='premiado')return renderNightlyPrizeAdmin(document.querySelector('#admContent'));return originalRenderAdminTab()};
  async function renderNightlyPrizeAdmin(box){
    if(!box)return;box.innerHTML='<div class="notice" style="margin-top:12px">Carregando o Pedido Premiado da Noite...</div>';
    try{
      const result=await prizeApi('admin_snapshot'),c=result.campaign,w=result.winner;
      const locked=Boolean(c?.winner_order_id),active=Boolean(c?.active&&!locked);
      box.innerHTML=`<div class="prizeAdmin"><div class="prizeHero"><h3>🎁 Pedido Premiado da Noite</h3><div class="mini">Você configura o brinde e autoriza. O sistema sorteia secretamente qual pedido válido será o ganhador.</div></div>${c?`<div class="prizeStatus"><div class="prizeMetric"><span>Situação</span><b>${locked?'Ganhador escolhido':active?'Sorteio ativo':'Pausado'}</b></div><div class="prizeMetric"><span>Pedidos participantes</span><b>${Number(c.eligible_count||0)} de até ${Number(c.max_position||0)}</b></div><div class="prizeMetric"><span>Brinde</span><b>${esc(c.prize_name)}</b></div></div>`:''}${w?`<div class="prizeWinner"><h3>🏆 Pedido premiado encontrado</h3><b>${esc(w.customer_name)} • Pedido #${w.order_number}</b><div class="mini" style="margin-top:5px">${esc(phoneMask(w.customer_phone))} • ${esc(paymentLabel(w.payment))} • ${fmt(w.total)}<br>Código: <b>${esc(c.winner_code||'—')}</b>${c.redeemed_at?'<br>Brinde marcado como entregue.':''}</div>${!c.redeemed_at?'<button id="redeemNightlyPrize" class="primary" style="margin-top:12px">MARCAR BRINDE ENTREGUE</button>':''}</div>`:''}<div class="loyaltyCard"><div class="sectionTitle" style="margin-top:0">Configurar a premiação</div><div class="field"><label>Qual será o brinde?</label><input id="nightPrizeName" class="in" maxlength="120" value="${esc(c?.prize_name||'')}" placeholder="Ex.: Batata pequena"></div><div class="row"><div class="field"><label>Sortear entre os primeiros</label><input id="nightPrizeMax" class="in" type="number" inputmode="numeric" min="1" max="100" value="${Number(c?.max_position||10)}"></div><div class="field"><label>Pedido mínimo</label><input id="nightPrizeMin" class="in" inputmode="decimal" value="${Number(c?.min_order||0).toFixed(2).replace('.',',')}"></div></div><div class="field"><label>Tipos de pedido participantes</label><div class="prizeChecks"><label class="prizeCheck"><input type="checkbox" data-prize-type value="delivery" ${(c?.eligible_types||['delivery','pickup']).includes('delivery')?'checked':''}> Entrega</label><label class="prizeCheck"><input type="checkbox" data-prize-type value="pickup" ${(c?.eligible_types||['delivery','pickup']).includes('pickup')?'checked':''}> Retirada</label></div></div><div class="field"><label>Pagamentos participantes</label><div class="prizeChecks">${['Pix','Dinheiro','Cartão'].map(p=>`<label class="prizeCheck"><input type="checkbox" data-prize-payment value="${p}" ${(c?.eligible_payments||['Pix','Dinheiro','Cartão']).includes(p)?'checked':''}> ${p}</label>`).join('')}</div></div><div class="field"><label>Mensagem para o ganhador</label><textarea id="nightPrizeMessage" class="ta" maxlength="500">${esc(c?.winner_message||'Você ganhou um brinde do Caseirão Burger! Tire um print desta tela e envie para o estabelecimento.')}</textarea></div><div class="prizeActions"><button id="saveNightlyPrize" class="primary" ${locked?'disabled':''}>${c?'SALVAR E REINICIAR SORTEIO':'AUTORIZAR SORTEIO'}</button>${c&&!locked?'<button id="stopNightlyPrize" class="secondary">PAUSAR SORTEIO</button>':''}</div><div class="mini">A posição sorteada fica secreta. Somente pedidos feitos pelo cardápio depois da autorização participam. Existe no máximo um ganhador por noite.</div></div></div>`;
      const save=document.querySelector('#saveNightlyPrize');if(save)save.onclick=async()=>{try{const types=[...document.querySelectorAll('[data-prize-type]:checked')].map(x=>x.value),payments=[...document.querySelectorAll('[data-prize-payment]:checked')].map(x=>x.value);if(!types.length)throw new Error('Marque Entrega ou Retirada.');if(!payments.length)throw new Error('Marque pelo menos uma forma de pagamento.');save.disabled=true;save.textContent='AUTORIZANDO...';await prizeApi('admin_save',{prize_name:document.querySelector('#nightPrizeName').value.trim(),max_position:Number(document.querySelector('#nightPrizeMax').value),min_order:num(document.querySelector('#nightPrizeMin').value),eligible_types:types,eligible_payments:payments,winner_message:document.querySelector('#nightPrizeMessage').value.trim()});showAppToast('Pedido Premiado autorizado para esta noite.','ok');await renderNightlyPrizeAdmin(box)}catch(e){alert(e.message||String(e));save.disabled=false;save.textContent='TENTAR NOVAMENTE'}};
      const stop=document.querySelector('#stopNightlyPrize');if(stop)stop.onclick=async()=>{if(!confirm('Pausar o Pedido Premiado desta noite?'))return;try{stop.disabled=true;await prizeApi('admin_stop',{campaign_id:c.id});await renderNightlyPrizeAdmin(box)}catch(e){alert(e.message||String(e));stop.disabled=false}};
      const redeem=document.querySelector('#redeemNightlyPrize');if(redeem)redeem.onclick=async()=>{if(!confirm('Confirmar que o brinde foi entregue ao ganhador?'))return;try{redeem.disabled=true;await prizeApi('admin_redeem',{campaign_id:c.id});await renderNightlyPrizeAdmin(box)}catch(e){alert(e.message||String(e));redeem.disabled=false}};
    }catch(e){box.innerHTML=`<div class="err" style="margin-top:12px">${esc(e.message||String(e))}</div>`}
  }
}
