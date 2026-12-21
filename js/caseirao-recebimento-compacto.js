(() => {
  'use strict';
  const methods = ['Dinheiro', 'Pix', 'Cartão de débito', 'Cartão de crédito'];
  const onlineCards = ['Cartão online crédito', 'Cartão online débito'];
  const currency = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
  let active;
  const element = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const request = (action, payload) => api('caseirao-finance', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({pin:sessionStorage.getItem('caseirao_admin_pin') || '', action, payload})
  });
  function close() {
    active?.remove();
    active = null;
  }
  function details(id) {
    close();
    if (typeof window.caseiraoOpenPayment === 'function') {
      window.caseiraoOpenPayment(id);
      return;
    }
    const notice = element('p','cbMessage','Abra o histórico de pagamento pelo menu do pedido.');
    notice.setAttribute('role','status');
    document.body.append(notice);
  }
  async function open(card, id) {
    if (active?.dataset.orderId === String(id)) { close(); return; }
    close();
    const host = card.querySelector('.orderBody') || card;
    card.open = true;
    const panel = element('section', 'cbReceive');
    panel.dataset.orderId = String(id);
    panel.setAttribute('aria-label', 'Recebimento rápido');
    panel.append(element('p', 'cbLoading', 'Consultando pagamento…'));
    active = panel;
    if (host === card) host.append(panel); else host.prepend(panel);
    try {
      // Abre com os dados já exibidos na central. A consulta fica para a confirmação.
      let o = typeof admin !== 'undefined' && Array.isArray(admin?.orders)
        ? admin.orders.find(item => String(item.id) === String(id)) : null;
      if (!o) {
        const result = await request('payment_detail', {order_id:id});
        o = result.order;
      }
      if (!panel.isConnected || active !== panel) return;
      if (!o || o.table_session_id || ['Misto','Cartão Caseirão'].includes(o.payment) ||
          ['cancelado','entregue','agendado','agendado_confirmado'].includes(o.status) ||
          ['confirmed','on_account'].includes(o.payment_status) || Number(o.additional_payment_due)>0) {
        return details(id);
      }
      const isOnline = onlineCards.includes(o.payment);
      const pos = Boolean(o.card_delivery_switch);
      const posReady = pos && o.payment_status === 'pay_on_delivery' &&
        (['pronto','em_rota','entregue'].includes(o.status) ||
          (['counter','pickup'].includes(o.type) && ['novo','confirmado'].includes(o.status)));
      if (pos && !posReady) return details(id);
      const choices = pos || isOnline ? methods.slice(2) : methods;
      let selected = pos || isOnline ? '' : (choices.includes(o.payment) ? o.payment : '');
      panel.replaceChildren();
      const head = element('div','cbHead');
      const title = element('div','cbTitle');
      title.append(element('span','cbEyebrow','RECEBIMENTO RÁPIDO'),
        element('strong','cbOrder','Pedido #' + o.order_number));
      head.append(title, element('strong','cbAmount',currency.format(Number(o.total || 0))));
      const dismiss = element('button','cbClose','×');
      dismiss.type = 'button'; dismiss.setAttribute('aria-label','Fechar recebimento');
      dismiss.onclick = close; head.append(dismiss);
      panel.append(head);
      const hint = element('p','cbHint', isOnline
        ? 'Pagamento online pendente. Se o cliente pedir maquininha, selecione a modalidade.'
        : pos ? 'Selecione o cartão recebido na maquininha.'
        : 'Forma atual · ' + (o.payment || 'Não informada'));
      panel.append(hint, element('div','cbLabel','Forma de pagamento'));
      const group = element('div','cbMethods');
      group.setAttribute('role','group'); group.setAttribute('aria-label','Forma de pagamento');
      const buttons = choices.map(method => {
        const b = element('button','cbMethod',method.replace('Cartão de ',''));
        b.type = 'button'; b.onclick = () => { selected=method; sync(); };
        group.append(b); return b;
      });
      panel.append(group);
      const change = element('label','cbChange','Troco para (opcional)');
      const input = element('input','cbInput');
      input.inputMode = 'decimal'; input.placeholder = 'Ex.: 100,00';
      input.value = String(o.change_for || '');
      change.append(input); panel.append(change);
      const confirm = element('button','cbConfirm');
      confirm.type = 'button';
      const message = element('p','cbMessage');
      message.setAttribute('role','status');
      const foot = element('p','cbFoot', isOnline
        ? 'A troca para maquininha não confirma o recebimento.'
        : 'Confira o pagamento antes de confirmar. A modalidade será registrada junto.');
      const history = element('button','cbHistory','Pagamento e histórico');
      history.type = 'button'; history.onclick = () => details(id);
      panel.append(confirm, message, foot, history);
      let busy = false;
      function sync() {
        buttons.forEach((b,i) => {
          b.setAttribute('aria-pressed', String(choices[i]===selected)); b.disabled=busy;
        });
        change.hidden = selected !== 'Dinheiro';
        confirm.disabled = busy || !selected;
        dismiss.disabled = history.disabled = busy;
        confirm.textContent = isOnline ? 'Solicitar maquininha' :
          'Confirmar recebimento · ' + currency.format(Number(o.total || 0));
      }
      confirm.onclick = async () => {
        if (busy || !selected) return;
        busy = true; sync(); message.textContent = 'Registrando…';
        const mode = selected === 'Cartão de crédito' ? 'credito_pos' : 'debito_pos';
        try {
          let operationResult;
          // Atualiza os dados antes de registrar para evitar uma confirmação desatualizada.
          const fresh = await request('payment_detail', {order_id:id});
          if (!fresh.order || fresh.order.updated_at !== o.updated_at ||
              ['confirmed','on_account'].includes(fresh.order.payment_status)) {
            message.textContent = 'O pedido mudou. Feche e abra o recebimento novamente.';
            busy = false; sync(); confirm.disabled = true; return;
          }
          if (isOnline || pos) {
            operationResult = await adminCall(isOnline ? 'switch_card_delivery' : 'receive_card_delivery',
              {order_id:id, mode, ...(pos ? {received:true} : {})});
          } else {
            operationResult = await request('quick_receive', {order_id:id, method:selected,
              change_for:selected === 'Dinheiro' ? input.value.trim() : '',
              expected_updated_at:o.updated_at});
          }
          close();
          try {
            admin = await adminCall('snapshot');
            renderAdmin();
            if (operationResult?.warning) window.alert(operationResult.warning);
            if (typeof showAppToast === 'function')
              showAppToast(isOnline ? 'Maquininha solicitada.' : 'Recebimento confirmado.', 'ok');
          } catch (_) {
            window.alert('Operação registrada. Atualize a central para conferir o pedido.');
          }
        } catch (error) {
          busy = false; sync();
          message.textContent = (error.message || 'Não foi possível concluir.') +
            ' Confira o status do pedido antes de tentar novamente.';
        }
      };
      sync();
      panel.scrollIntoView({block:'nearest', behavior:'smooth'});
    } catch (error) {
      panel.replaceChildren(element('p','cbMessage', error.message || 'Não foi possível consultar o pagamento.'));
      const b = element('button','cbHistory','Fechar'); b.type='button'; b.onclick=close; panel.append(b);
    }
  }
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest('button, [role="button"], [data-fin-payment], [data-card-delivery-action="receive"]');
    if (!button || button.closest('.cbReceive')) return;
    const label = (button.textContent || '').trim().toLowerCase();
    const known = button.hasAttribute('data-fin-payment') ||
      button.dataset.cardDeliveryAction === 'receive';
    if (!known && !/^receber(?: pedido)?$/.test(label)) return;
    const card = button.closest('details.orderDetailed, .orderDetailed, [data-order-id]');
    if (!card) return;
    const orders = typeof admin !== 'undefined' && Array.isArray(admin?.orders) ? admin.orders : [];
    const number = card.querySelector('summary')?.textContent?.match(/#(\d+)/)?.[1];
    const id = button.dataset.finPayment || button.dataset.orderId || button.dataset.id ||
      card.dataset.orderId || card.dataset.id ||
      (number && orders.find(item => String(item.order_number) === number)?.id);
    if (!id) return;
    const order = orders.find(item => String(item.id) === String(id));
    if (order && (order.table_session_id || ['Misto','Cartão Caseirão'].includes(order.payment) ||
        ['cancelado','entregue','agendado','agendado_confirmado'].includes(order.status) ||
        ['confirmed','on_account'].includes(order.payment_status))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void open(card, id);
  }, true);
})();
