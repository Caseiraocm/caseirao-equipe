(() => {
  'use strict';
  const online = new Set(['Cartão online crédito', 'Cartão online débito']);
  let dialog;
  function open(order, receive) {
    dialog?.remove();
    dialog = document.createElement('dialog');
    dialog.style.cssText = 'max-width:min(440px,92vw);border:1px solid #ddd;border-radius:16px;padding:20px;color:#222;background:white';
    const title = document.createElement('h2');
    title.textContent = receive ? 'Confirmar pagamento na maquininha' : order.type === 'delivery' ? 'Enviar maquininha' : 'Trocar para maquininha';
    const explanation = document.createElement('p');
    explanation.textContent = receive
      ? 'Selecione a modalidade realmente recebida no comprovante da maquininha.'
      : 'Selecione crédito ou débito para registrar a maquininha.';
    const label = document.createElement('label');
    label.textContent = 'Modalidade do cartão ';
    const select = document.createElement('select');
    select.className = 'sel';
    select.append(new Option('Escolha a modalidade', ''), new Option('Crédito', 'credito_pos'), new Option('Débito', 'debito_pos'));
    select.value = receive ? (order.card_requested_mode || 'credito_pos')
      : '';
    label.append(select);
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    const submit = document.createElement('button');
    submit.type = 'button'; submit.className = 'primary';
    submit.textContent = receive ? 'Confirmar recebimento' : 'Confirmar envio da maquininha';
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'secondary'; close.textContent = 'Voltar';
    close.onclick = () => dialog.close();
    submit.onclick = async () => {
      if (!select.value) return;
      if (receive && !window.confirm('O pagamento foi recebido na maquininha e você conferiu o comprovante?')) return;
      submit.disabled = close.disabled = select.disabled = true;
      feedback.textContent = 'Conferindo…';
      try {
        const result = await adminCall(receive ? 'receive_card_delivery' : 'switch_card_delivery',
          {order_id: order.id, mode: select.value, ...(receive ? {received: true} : {})});
        dialog.close();
        if (result?.warning) window.alert(result.warning);
        admin = await adminCall('snapshot');
        renderAdmin();
      } catch (error) {
        feedback.textContent = error.message || 'Não foi possível concluir. Atualize e confira o pedido.';
        submit.disabled = close.disabled = select.disabled = false;
      }
    };
    if (!receive) {
      submit.textContent = 'Trocar para maquininha';
      select.onchange = () => { if (select.value) submit.click(); };
    }
    dialog.append(title, explanation, label, feedback, submit, close);
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    document.body.append(dialog);
    dialog.showModal();
  }
  function scan() {
    if (typeof admin === 'undefined' || !Array.isArray(admin?.orders)) return;
    document.querySelectorAll('details[data-order-id]').forEach(card => {
      const order = admin.orders.find(o => String(o.id) === String(card.dataset.orderId));
      const summary = card.querySelector('summary');
      const body = card.querySelector('.orderBody');
      if (!order || !summary || !body) return;
      const switchable = ['delivery','counter','pickup'].includes(order.type) &&
        online.has(String(order.payment).trim()) && order.payment_status === 'pending' &&
        ['novo','confirmado','preparando','pronto','em_rota'].includes(order.status);
      const receivable = order.card_delivery_switch && order.payment_status === 'pay_on_delivery' &&
        (['pronto','em_rota','entregue'].includes(order.status) ||
          (['counter','pickup'].includes(order.type) && ['novo','confirmado'].includes(order.status)));
      let switchButton = summary.querySelector('[data-pos-switch-visible]');
      if (switchable && !switchButton) {
        switchButton = document.createElement('button');
        switchButton.type = 'button';
        switchButton.className = 'secondary';
        switchButton.dataset.posSwitchVisible = 'true';
        switchButton.textContent = 'Trocar para maquininha';
        switchButton.style.cssText = 'margin:6px;white-space:normal';
        summary.append(switchButton);
      }
      if (switchButton) {
        if (!switchable) switchButton.remove();
        else switchButton.onclick = event => {
          event.preventDefault(); event.stopPropagation(); open(order, false);
        };
      }
      let receiveButton = body.querySelector('[data-card-delivery-action]');
      if (receiveButton && receiveButton.dataset.cardDeliveryAction !== 'receive') {
        receiveButton.remove(); receiveButton = null;
      }
      if (receivable && !receiveButton) {
        receiveButton = document.createElement('button');
        receiveButton.type = 'button'; receiveButton.className = 'secondary';
        receiveButton.dataset.cardDeliveryAction = 'receive';
        body.prepend(receiveButton);
      }
      if (receiveButton) {
        if (!receivable) receiveButton.remove();
        else {
          if (receiveButton.textContent !== 'Confirmar cartão recebido na maquininha')
            receiveButton.textContent = 'Confirmar cartão recebido na maquininha';
          receiveButton.onclick = () => open(order, true);
        }
      }
    });
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; scan(); });
  }
  new MutationObserver(schedule).observe(document.body, {childList:true,subtree:true});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  setInterval(() => { if (!document.hidden) schedule(); }, 5000);
  schedule();
})();

