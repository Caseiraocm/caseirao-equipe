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
    select.append(new Option('Crédito', 'credito_pos'), new Option('Débito', 'debito_pos'));
    select.value = receive ? (order.card_requested_mode || 'credito_pos')
      : (order.payment === 'Cartão online débito' ? 'debito_pos' : 'credito_pos');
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
      if (receive && !window.confirm('O pagamento foi recebido na maquininha e você conferiu o comprovante?')) return;
      submit.disabled = close.disabled = select.disabled = true;
      feedback.textContent = 'Conferindo…';
      try {
        await adminCall(receive ? 'receive_card_delivery' : 'switch_card_delivery',
          {order_id: order.id, mode: select.value, ...(receive ? {received: true} : {})});
        dialog.close();
        admin = await adminCall('snapshot');
        renderAdmin();
      } catch (error) {
        feedback.textContent = error.message || 'Não foi possível concluir. Atualize e confira o pedido.';
        submit.disabled = close.disabled = select.disabled = false;
      }
    };
    dialog.append(title, explanation, label, feedback, submit, close);
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    document.body.append(dialog);
    dialog.showModal();
  }
  function scan() {
    if (typeof admin === 'undefined' || !admin?.orders) return;
    document.querySelectorAll('.orderDetailed[data-order-id]').forEach(card => {
      const order = admin.orders.find(o => String(o.id) === card.dataset.orderId);
      const body = card.querySelector('.orderBody');
      if (!order || !body) return;
      const switchable = ['delivery','counter','pickup'].includes(order.type) && online.has(order.payment) &&
        order.payment_status === 'pending' && ['novo','confirmado','preparando','pronto','em_rota'].includes(order.status);
      const receivable = order.card_delivery_switch && order.payment_status === 'pay_on_delivery' &&
        (['pronto','em_rota','entregue'].includes(order.status) ||
          (['counter','pickup'].includes(order.type) && ['novo','confirmado'].includes(order.status)));
      const existing = body.querySelector('[data-card-delivery-action]');
      const kind = switchable ? 'switch' : receivable ? 'receive' : '';
      if (existing?.dataset.cardDeliveryAction === kind) return;
      existing?.remove();
      if (!kind) return;
      if (switchable) {
        const field = document.createElement('label');
        field.dataset.cardDeliveryAction = 'switch';
        field.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0;font-weight:700';
        field.append(document.createTextNode('Trocar para maquininha '));
        const select = document.createElement('select');
        select.className = 'sel';
        select.append(new Option('Escolha a modalidade',''), new Option('Crédito','credito_pos'), new Option('Débito','debito_pos'));
        const feedback = document.createElement('span');
        feedback.setAttribute('role','status');
        select.onchange = async () => {
          if (!select.value) return;
          select.disabled = true;
          feedback.textContent = 'Alterando…';
          try {
            const result = await adminCall('switch_card_delivery', {order_id:order.id, mode:select.value});
            if (result.warning) window.alert(result.warning);
            admin = await adminCall('snapshot');
            renderAdmin();
          } catch (error) {
            feedback.textContent = error.message || 'Não foi possível alterar.';
            select.disabled = false;
            select.value = '';
          }
        };
        field.append(select, feedback);
        body.prepend(field);
        return;
      }
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'secondary';
      button.dataset.cardDeliveryAction = kind;
      button.textContent = switchable ? (order.type === 'delivery' ? 'Enviar maquininha ao entregador' : 'Trocar para maquininha') : 'Confirmar cartão recebido na maquininha';
      button.onclick = () => open(order, receivable);
      body.prepend(button);
    });
  }
  new MutationObserver(scan).observe(document.body, {childList:true,subtree:true});
  scan();
})();
