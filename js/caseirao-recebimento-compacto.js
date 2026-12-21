(() => {
  'use strict';
  const methods = ['Dinheiro','Pix','Cartão de débito','Cartão de crédito'];
  const onlineCards = ['Cartão online crédito','Cartão online débito'];
  const money = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  let dialog = null;
  let previousFocus = null;
  let busy = false;
  const el = (tag,cls,text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const orders = () => typeof admin !== 'undefined' && Array.isArray(admin?.orders) ? admin.orders : [];
  const request = (action,payload) => api('caseirao-finance',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({pin:sessionStorage.getItem('caseirao_admin_pin') || '',action,payload})
  });
  function close() {
    if (!dialog || busy) return;
    const old = dialog;
    dialog = null;
    if (old.open && typeof old.close === 'function') old.close();
    old.remove();
    document.body.classList.remove('cbReceiveOpen');
    previousFocus?.focus({preventScroll:true});
    previousFocus = null;
  }
  function openHistory(id) {
    const fn = window.caseiraoOpenPayment || window.CaseiraoFinanceUI?.openPayment;
    if (typeof fn !== 'function') return false;
    close();
    void fn(id);
    return true;
  }
  function createDialog(trigger) {
    if (dialog) close();
    if (dialog) return null;
    previousFocus = trigger;
    const d = el('dialog','cbReceiveDialog');
    d.setAttribute('aria-label','Recebimento rápido');
    d.addEventListener('cancel', e => {e.preventDefault(); close();});
    d.addEventListener('click', e => { if (e.target === d) close(); });
    document.body.append(d);
    dialog = d;
    document.body.classList.add('cbReceiveOpen');
    if (typeof d.showModal === 'function') d.showModal();
    else { d.setAttribute('open',''); d.setAttribute('aria-modal','true'); }
    return d;
  }
  function render(d,id,o) {
    if (dialog !== d) return;
    d.replaceChildren();
    const panel = el('section','cbReceive');
    d.append(panel);
    const head = el('div','cbHead');
    const title = el('div','cbTitle');
    title.append(el('span','cbEyebrow','RECEBIMENTO RÁPIDO'),
      el('strong','cbOrder','Pedido #' + (o?.order_number || '—')));
    const dismiss = el('button','cbClose','×');
    dismiss.type='button'; dismiss.setAttribute('aria-label','Fechar'); dismiss.onclick=close;
    head.append(title,el('strong','cbAmount',money.format(Number(o?.total || 0))),dismiss);
    panel.append(head);
    const message = el('p','cbMessage');
    message.setAttribute('role','status');
    if (!o) {
      panel.append(message, dismiss);
      message.textContent='Não foi possível localizar este pedido. Atualize a central e tente novamente.';
      dismiss.focus({preventScroll:true});
      return;
    }
    const special = o.table_session_id || ['Misto','Cartão Caseirão'].includes(o.payment) ||
      ['confirmed','on_account'].includes(o.payment_status) ||
      ['cancelado','agendado','agendado_confirmado'].includes(o.status) || Number(o.additional_payment_due)>0;
    if (special) {
      panel.append(el('p','cbHint','Este pedido tem um fluxo específico de pagamento.'));
      const history = el('button','cbConfirm','Abrir pagamento');
      history.type='button';
      history.onclick=()=>{if (!openHistory(id)) {
        message.textContent='O painel de pagamento completo não está disponível nesta central.';
      }};
      panel.append(history,message);
      dismiss.focus({preventScroll:true});
      return;
    }
    const online = onlineCards.includes(o.payment);
    const pos = Boolean(o.card_delivery_switch);
    if (pos && o.payment_status !== 'pay_on_delivery') {
      panel.append(el('p','cbHint','Confira a situação da maquininha no pagamento do pedido.'));
      const history=el('button','cbConfirm','Abrir pagamento'); history.type='button';
      history.onclick=()=>{if (!openHistory(id)) message.textContent='Painel completo indisponível.';};
      panel.append(history,message); dismiss.focus({preventScroll:true}); return;
    }
    const choices = online || pos ? methods.slice(2) : methods;
    let selected = online || pos ? '' : (choices.includes(o.payment) ? o.payment : '');
    panel.append(el('p','cbHint', online ? 'Pagamento online pendente. Escolha a maquininha solicitada.' :
      pos ? 'Selecione a modalidade recebida na maquininha.' : 'Forma atual · ' + (o.payment || 'Não informada')));
    panel.append(el('div','cbLabel','Forma de pagamento'));
    const group = el('div','cbMethods'); group.setAttribute('role','group');
    group.setAttribute('aria-label','Forma de pagamento');
    const change = el('label','cbChange','Troco para (opcional)');
    const input = el('input','cbInput'); input.inputMode='decimal'; input.placeholder='Ex.: 100,00';
    input.value=String(o.change_for || ''); change.append(input);
    const confirm = el('button','cbConfirm'); confirm.type='button';
    const history = el('button','cbHistory','Pagamento e histórico'); history.type='button';
    history.onclick=()=>{if (!openHistory(id)) message.textContent='Painel completo indisponível.';};
    const buttons = choices.map(method=>{
      const b=el('button','cbMethod',method.replace('Cartão de ',''));
      b.type='button'; b.onclick=()=>{selected=method;message.textContent='';sync();};
      group.append(b); return b;
    });
    function sync() {
      buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',String(choices[i]===selected));b.disabled=busy;});
      change.hidden=selected!=='Dinheiro';
      confirm.disabled=busy || !selected;
      dismiss.disabled=history.disabled=busy;
      confirm.textContent=online ? 'Solicitar maquininha' : 'Confirmar recebimento · '+money.format(Number(o.total || 0));
    }
    confirm.onclick=async()=>{
      if (busy || !selected) return;
      busy=true;sync();message.textContent='Registrando…';
      let recorded=false;
      try {
        const fresh=await request('payment_detail',{order_id:id});
        if (!fresh.order || fresh.order.updated_at!==o.updated_at ||
            ['confirmed','on_account'].includes(fresh.order.payment_status)) {
          message.textContent='O pedido mudou. Feche e abra novamente.';
          busy=false;sync();confirm.disabled=true;return;
        }
        let result;
        if (online || pos) {
          result=await adminCall(online ? 'switch_card_delivery' : 'receive_card_delivery',{
            order_id:id,mode:selected==='Cartão de crédito'?'credito_pos':'debito_pos',
            ...(pos ? {received:true} : {})
          });
        } else {
          result=await request('quick_receive',{order_id:id,method:selected,
            change_for:selected==='Dinheiro'?input.value.trim():'',expected_updated_at:o.updated_at});
        }
        recorded=true;busy=false;close();
        try {
          admin=await adminCall('snapshot');renderAdmin();
          if (result?.warning) window.alert(result.warning);
          if (typeof showAppToast==='function') showAppToast(online?'Maquininha solicitada.':'Recebimento confirmado.','ok');
        } catch (_) {window.alert('Operação registrada. Atualize a central para conferir.');}
      } catch (error) {
        busy=false;sync();
        message.textContent=recorded?'Atualize a central para conferir.':
          (error.message || 'Não foi possível concluir.')+' Confira o pedido antes de tentar novamente.';
      }
    };
    panel.append(group,change,confirm,message,
      el('p','cbFoot',online?'A troca para maquininha não confirma o recebimento.':
        'Confira o pagamento antes de confirmar.'),history);
    sync(); dismiss.focus({preventScroll:true});
  }
  async function open(id,trigger) {
    const d=createDialog(trigger);
    if (!d) return;
    const o=orders().find(item=>String(item.id)===String(id));
    if (o) {render(d,id,o);return;}
    d.append(el('p','cbLoading','Consultando pagamento…'));
    try {const result=await request('payment_detail',{order_id:id});render(d,id,result.order);}
    catch (error) {
      if (dialog!==d) return;
      d.replaceChildren();
      const panel=el('section','cbReceive');
      const b=el('button','cbClose','×');b.type='button';b.onclick=close;
      panel.append(el('p','cbMessage',error.message || 'Não foi possível consultar.'),b);d.append(panel);
    }
  }
  async function chooseOrder(trigger) {
    const d=createDialog(trigger);
    if (!d) return;
    const panel=el('section','cbReceive');
    const top=el('div','cbHead');
    const title=el('strong','cbOrder','Selecionar pedido');
    const dismiss=el('button','cbClose','×');
    dismiss.type='button';dismiss.setAttribute('aria-label','Fechar');dismiss.onclick=close;
    top.append(title,dismiss);panel.append(top);d.append(panel);
    const status=el('p','cbHint','Localizando pedidos…');panel.append(status);
    let list=orders();
    if (!list.length) {
      try {const snapshot=await adminCall('snapshot');list=snapshot.orders || [];}
      catch (_) {status.textContent='Não foi possível consultar os pedidos. Atualize a central.';return;}
    }
    if (dialog!==d) return;
    const pending=list.filter(o=>!['cancelado','entregue','agendado','agendado_confirmado'].includes(o.status)
      && !['confirmed','on_account'].includes(o.payment_status));
    if (!pending.length) {status.textContent='Nenhum pedido aguardando recebimento.';return;}
    status.textContent='Escolha o número do pedido para abrir o recebimento.';
    const select=el('select','cbInput');
    const first=el('option','','Selecione o pedido');first.value='';select.append(first);
    for (const o of pending) {
      const option=el('option','','#'+o.order_number+' · '+money.format(Number(o.total || 0)));
      option.value=String(o.id);select.append(option);
    }
    const go=el('button','cbConfirm','Abrir recebimento');go.type='button';go.disabled=true;
    select.onchange=()=>{go.disabled=!select.value;};
    go.onclick=()=>{if (!select.value) return;const id=select.value;close();void open(id,trigger);};
    panel.append(select,go);dismiss.focus({preventScroll:true});
  }
  // Captura antes dos eventos do card e impede navegação ou download pelo botão.
  window.addEventListener('click',event=>{
    const target=event.target instanceof Element ? event.target : null;
    const button=target?.closest('button, a, [role="button"], [data-fin-payment], [data-card-delivery-action="receive"]');
    if (!button || button.closest('.cbReceiveDialog')) return;
    const label=(button.textContent || '').trim().toLowerCase();
    const known=button.hasAttribute('data-fin-payment') || button.dataset.cardDeliveryAction==='receive';
    if (!known && !/^receber(?: pedido)?$/.test(label)) return;
    const card=button.closest('details.orderDetailed, .orderDetailed, [data-order-id], [data-order_id]');
    const number=card?.querySelector('summary')?.textContent?.match(/#(\d+)/)?.[1];
    const list=orders();
    const id=button.dataset.finPayment || button.dataset.orderId || card?.dataset.orderId ||
      card?.dataset.order_id || (card?.dataset.id && list.find(x=>String(x.id)===String(card.dataset.id))?.id) ||
      (number && list.find(x=>String(x.order_number)===number)?.id);
    if (!id && !card && !known) return;
    event.preventDefault();event.stopImmediatePropagation();
    if (id) void open(id,button);
    else void chooseOrder(button);
  },true);
})();
