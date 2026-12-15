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
