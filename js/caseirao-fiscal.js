(() => {
  'use strict';

  const states = new Map();

  function addAction(options, order) {
    if (!order?.id || order.status === 'cancelado') return;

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

  window.caseiraoFiscal = Object.freeze({ addAction });
})();
