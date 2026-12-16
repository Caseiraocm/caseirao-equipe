(() => {
  'use strict';

  const states = new Map();

  async function sendFiscal(endpoint, payload) {
    async function send(body) {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      return { response, data: await response.json() };
    }
    const body = { ...payload };
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await send(body);
      if (result.data.status === 'detalhe_cartao' && !body.card_mode) {
        const chosen = window.prompt('Digite 1 para crédito ou 2 para débito.')?.trim();
        if (chosen !== '1' && chosen !== '2') return result;
        body.card_mode = chosen === '1' ? 'credito_pos' : 'debito_pos';
        continue;
      }
      if (result.data.status === 'detalhe_entrega' && !body.confirm_delivery_dispatch) {
        const customer = window.prompt('CPF do cliente para a NFC-e de entrega.')?.trim();
        if (!customer) return result;
        const carrierName = window.prompt('Nome completo do entregador.')?.trim();
        if (!carrierName) return result;
        const carrier = window.prompt('CPF do entregador.')?.trim();
        if (!carrier || !window.confirm('Emitir NFC-e de entrega agora? Total R$ ' +
          result.data.total + ', com R$ ' + result.data.frete + ' de frete. Confirme que o pedido ainda está na loja e que não há nota emitida por fora.')) return result;
        Object.assign(body, { recipient_cpf: customer, carrier_cpf: carrier,
          carrier_name: carrierName, confirm_delivery_dispatch: true });
        continue;
      }
      return result;
    }
    throw new Error('Não foi possível concluir a solicitação fiscal.');
  }


  function addAction(options, order) {
    if (!options || !order?.id || order.status === 'cancelado') return;
    if (order.payment === 'Cartão Caseirão' && order.payment_status !== 'on_account') return;
    if (options.closest('.orderBody')?.querySelector('.caseiraoFiscal')) return;

    const id = String(order.id);
    const panel = document.createElement('section');
    panel.className = 'caseiraoFiscal';
    panel.setAttribute('aria-label', 'Cupom fiscal');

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

    const endpoint = 'https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-nfce-emitir';
    if (order.status === 'entregue' || (order.type === 'delivery' && order.status === 'pronto')) {
      const issue = document.createElement('button');
      const lookup = document.createElement('button');
      const receipt = document.createElement('p');
      issue.type = lookup.type = 'button';
      issue.textContent = 'Emitir NFC-e';
      lookup.textContent = 'Consultar NFC-e';
      receipt.setAttribute('role', 'status');

      async function run(event, action) {
        event.stopPropagation();
        if (action === 'emitir' && !window.confirm(
          'Emitir NFC-e em produção para o pedido #' + (order.order_number || id) +
          '? Confirme que este pedido ainda não tem cupom emitido por outro sistema.'
        )) return;
        const pin = window.prompt('Digite o PIN da Central.');
        if (!pin) return;
        issue.disabled = lookup.disabled = true;
        receipt.textContent = 'Consultando a Focus NFe…';
        try {
          const { response, data } = await sendFiscal(endpoint, { order_id: id, action, pin });
          const authorized = response.ok && data.status === 'autorizado';
          receipt.textContent = authorized
            ? 'NFC-e autorizada' + (data.numero ? ' · nº ' + data.numero : '') + (data.chave ? ' · chave ' + data.chave : '')
            : (data.sefaz ? data.sefaz + ' · ' : '') + (data.mensagem || 'Retorno fiscal indisponível.');
          issue.dataset.authorized = String(authorized);
        } catch {
          receipt.textContent = 'Retorno indisponível. Use Consultar NFC-e antes de tentar emitir novamente.';
        } finally {
          issue.disabled = issue.dataset.authorized === 'true';
          lookup.disabled = false;
        }
      }

      issue.addEventListener('click', event => run(event, 'emitir'));
      lookup.addEventListener('click', event => run(event, 'consultar'));
      panel.append(issue, lookup, receipt);
    }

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


  function bindFiscalShortcut(button, action, label, requirePin = false) {
    button.addEventListener('click', async () => {
      const number = window.prompt('Número do pedido (sem #).')?.trim();
      if (!number) return;
      if (!/^\d{1,9}$/.test(number) || Number(number) === 0) {
        window.alert('Digite um número de pedido válido.');
        return;
      }
      if (action === 'emitir' && !window.confirm('Emitir NFC-e em produção para o pedido #' + number +
        '? Confira o pedido e confirme que ainda não existe cupom emitido por fora.')) return;
      const savedPin = requirePin ? null : sessionStorage.getItem('caseirao_admin_pin');
      const pin = savedPin || window.prompt('Digite o PIN da Central.');
      if (!pin) return;
      button.disabled = true;
      button.textContent = 'Consultando Focus…';
      try {
        const { response, data } = await sendFiscal('https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-nfce-emitir', { order_number: number, action, pin });
        const prefix = 'Pedido #' + number + '\n';
        if (response.ok && data.status === 'autorizado') {
          window.alert(prefix + 'NFC-e autorizada.' + (data.chave ? '\nChave: ' + data.chave : ''));
        } else {
          window.alert(prefix + (data.sefaz ? data.sefaz + ' · ' : '') +
            (data.mensagem || 'Retorno fiscal indisponível.'));
        }
      } catch {
        window.alert('Retorno indisponível. Use Consultar NFC-e antes de tentar emitir novamente.');
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  }

  function mountFiscalShortcuts(header) {
    if (header.nextElementSibling?.matches('[data-fiscal-toolbar]')) return;
    const toolbar = document.createElement('div');
    toolbar.dataset.fiscalToolbar = 'true';
    toolbar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;padding:8px 12px';
    for (const [action, label] of [
      ['consultar', 'Consultar NFC-e'],
      ['emitir', 'Emitir NFC-e por pedido']
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = label;
      bindFiscalShortcut(button, action, label);
      toolbar.append(button);
    }
    header.after(toolbar);
  }

  const entryLookup = document.getElementById('teamFiscalLookup');
  if (entryLookup) bindFiscalShortcut(entryLookup, 'consultar', 'Consultar NFC-e');

  const entryIssue = document.getElementById('teamFiscalIssue');
  if (entryIssue) {
    bindFiscalShortcut(entryIssue, 'emitir', 'Emitir NFC-e por pedido', true);
    entryIssue.disabled = false;
  }

  function scan(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches('.adminHead')) mountFiscalShortcuts(node);
    node.querySelectorAll('.adminHead').forEach(mountFiscalShortcuts);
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
