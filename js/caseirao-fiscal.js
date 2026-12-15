(() => {
  'use strict';

  const states = new Map();

  function addAction(options, order) {
    if (!options || !order?.id || order.status === 'cancelado') return;
    if (order.payment === 'Cartão Caseirão' && order.payment_status !== 'on_account') return;
    if (options.closest('.orderBody')?.querySelector('.caseiraoFiscal')) return;

    const id = String(order.id);
    const panel = document.createElement('section');
    panel.className = 'caseiraoFiscal';
    panel.setAttribute('aria-label', 'Cupom fiscal em demonstração');

    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Simular emissão de cupom';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');

    function render() {
      const simulated = states.has(id);
      button.disabled = simulated;
      const detail = order.payment === 'Cartão Caseirão' ? ' Cartão Caseirão · venda a prazo.' : '';
      status.textContent = (simulated
        ? 'Simulação concluída para este pedido. Nenhuma nota fiscal foi emitida.'
        : 'Demonstração. Emissão fiscal aguardando configuração.') + detail;
    }

    button.addEventListener('click', event => {
      event.stopPropagation();
      states.set(id, true);
      render();
    });

    panel.append(button, status);
    if (order.payment === 'Cartão Caseirão' && order.payment_status === 'on_account') {
      const test = document.createElement('button');
      test.type = 'button';
      test.textContent = 'Testar NFC-e do cartão (Sujinho)';
      const result = document.createElement('p');
      result.setAttribute('role', 'status');

      test.addEventListener('click', async event => {
        event.stopPropagation();
        const access = window.prompt('Digite a senha de teste fiscal configurada no Supabase.');
        if (!access) return;
        test.disabled = true;
        result.textContent = 'Enviando venda simulada de R$ 14,00 em homologação…';
        try {
          const response = await fetch('https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-nfce-teste', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Fiscal-Test-Key': access },
            body: '{}'
          });
          const data = await response.json();
          result.textContent = data.status === 'autorizado'
            ? 'NFC-e de teste autorizada. Referência: ' + data.ref
            : (data.mensagem || 'A Focus não autorizou a nota de teste.');
        } catch {
          result.textContent = 'Não foi possível consultar o serviço de teste fiscal.';
        } finally {
          test.disabled = false;
        }
      });
      panel.append(test, result);
    }
    options.append(panel);
    render();
  }

  const anchors = '[data-sale-receipt], [data-fin-payment]';

  function mount(element) {
    const body = element.closest('.orderBody');
    if (!body) return;
    const receipt = body.querySelector('[data-sale-receipt]');
    const payment = body.querySelector('[data-fin-payment]');
    const id = receipt?.dataset.saleReceipt || payment?.dataset.finPayment;
    const order = typeof admin === 'undefined' ? null
      : admin?.orders?.find(item => String(item.id) === id);
    const cardSale = order?.payment === 'Cartão Caseirão';
    if (cardSale && (order.payment_status !== 'on_account' || order.status === 'cancelado')) return;
    const anchor = receipt || (cardSale ? payment : null);
    if (!anchor || !id) return;
    let panel = body.querySelector('.caseiraoFiscal');
    if (!panel) {
      addAction(anchor.parentElement, order || { id });
      panel = body.querySelector('.caseiraoFiscal');
    }
    if (panel && anchor.nextElementSibling !== panel) anchor.after(panel);
  }

  function scan(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches(anchors)) mount(node);
    node.querySelectorAll(anchors).forEach(mount);
  }

  window.caseiraoFiscal = Object.freeze({ addAction });
  const observer = new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  scan(document.body);
})();
