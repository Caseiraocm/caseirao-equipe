(() => {
  let opened = false;
  window.caseiraoConfirmReceived = (order) => {
    if (!order || opened) return Promise.resolve(null);
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.setAttribute('aria-labelledby', 'receivedPaymentTitle');
      dialog.style.cssText = 'width:min(92vw,380px);border:1px solid #ddd;border-radius:14px;padding:20px;background:#fff;color:#21150f';
      dialog.innerHTML = `<form method="dialog">
        <h2 id="receivedPaymentTitle">Como o cliente pagou?</h2><p data-original-payment></p>
        <label for="receivedPayment">Forma recebida</label>
        <select id="receivedPayment" class="input" required>
          <option value="">Selecione a forma recebida</option>
          <option value="card">Cartão de crédito ou débito</option>
          <option value="store">Cartão Caseirão</option>
          <option value="pix">Pix</option>
          <option value="cash">Dinheiro</option>
        </select>
        <div data-card-mode hidden style="margin-top:10px">
          <label for="receivedCardMode">Tipo do cartão</label>
          <select id="receivedCardMode" class="input" disabled>
            <option value="">Selecione crédito ou débito</option>
            <option value="credito_pos">Crédito</option>
            <option value="debito_pos">Débito</option>
          </select>
        </div>
        <p data-payment-hint aria-live="polite"></p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">
          <button class="secondary" value="cancel" formnovalidate>Voltar</button>
          <button class="primary" value="confirm" disabled>Confirmar e finalizar</button>
        </div>
      </form>`;
      const method = dialog.querySelector('#receivedPayment');
      const mode = dialog.querySelector('#receivedCardMode');
      const names = { cash:'Dinheiro', card:'Cartão', pix:'Pix', store:'Cartão Caseirão' };
      const hint = dialog.querySelector('[data-payment-hint]');
      const requested = { credito_pos: 'crédito', debito_pos: 'débito' }[order.card_requested_mode];
      const original = order.payment === 'Cartão' && requested ? 'Cartão de ' + requested : order.payment;
      dialog.querySelector('[data-original-payment]').textContent = 'Pedido #' + order.order_number + ' · escolha original: ' + original;
      const confirmButton = dialog.querySelector('[value="confirm"]');
      const syncConfirmButton = () => {
        confirmButton.disabled = !method.value || (method.value === 'card' && !mode.value);
      };
      mode.addEventListener('change', syncConfirmButton);
      method.addEventListener('change', () => {
        const card = method.value === 'card';
        mode.disabled = !card;
        mode.required = card;
        mode.value = '';
        dialog.querySelector('[data-card-mode]').hidden = !card;
        syncConfirmButton();
        hint.textContent = method.value === 'pix' ? 'Confirme o recebimento no extrato antes de finalizar.'
          : method.value === 'store' ? 'A compra precisa estar aprovada no Cartão Caseirão.' : '';
      });
      dialog.addEventListener('close', () => {
        const selected = names[method.value];
        opened = false;
        dialog.remove();
        resolve(dialog.returnValue === 'confirm' && selected && !confirmButton.disabled ? {
          received_payment: selected,
          received_card_mode: method.value === 'card' ? mode.value : null
        } : null);
      }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
      opened = true;
    });
  };
})();
