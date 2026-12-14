(() => {
  'use strict';

  const states = new Map();

  function addAction(options, order) {
    if (!options || !order?.id || order.status === 'cancelado') return;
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
      status.textContent = simulated
        ? 'Simulação concluída para este pedido. Nenhuma nota fiscal foi emitida.'
        : 'Demonstração. Emissão fiscal aguardando configuração.';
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

  function showBesideReceipt(receipt) {
    const body = receipt.closest('.orderBody');
    const id = receipt.dataset.saleReceipt;
    if (!body || !id) return;
    let panel = body.querySelector('.caseiraoFiscal');
    if (!panel) {
      addAction(receipt.parentElement, { id });
      panel = body.querySelector('.caseiraoFiscal');
    }
    if (panel && receipt.nextElementSibling !== panel) receipt.after(panel);
  }

  function scan(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches('[data-sale-receipt]')) showBesideReceipt(node);
    node.querySelectorAll('[data-sale-receipt]').forEach(showBesideReceipt);
  }

  window.caseiraoFiscal = Object.freeze({ addAction });
  const observer = new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  scan(document.body);
})();
