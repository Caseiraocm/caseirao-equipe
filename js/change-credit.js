(() => {
  'use strict';

  const request = (mode, payload = {}) => adminCall('change_credit', {mode, ...payload});
  const money = cents => fmt(Number(cents || 0) / 100);
  function phoneKey(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits;
  }
  function cents(value) {
    const amount = String(value).trim();
    if (!/^\d{1,6}([,.]\d{1,2})?$/.test(amount)) return NaN;
    return Math.round(Number(amount.replace(',', '.')) * 100);
  }

  function shareLink(node, result) {
    const url = 'https://caseiraopedidos.api.br/#credito-troco=' + result.token;
    const message = 'Seu crédito de troco no Caseirão Burger está guardado. Abra este link no aparelho em que você faz os pedidos. O crédito será aplicado automaticamente ao informar seu WhatsApp. ' + url;
    const link = document.createElement('a');
    link.href = 'https://wa.me/55' + result.phone + '?text=' + encodeURIComponent(message);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Abrir WhatsApp para enviar o link';
    node.append(' ', link);
  }

  function openSave(order) {
    const savedPhone = phoneKey(order.customer_phone);
    const knownPhone = /^[1-9]\d{9,10}$/.test(savedPhone);
    modal(`<div class="sheeth"><h2>Guardar troco do pedido #${esc(order.order_number)}</h2><button type="button" class="x" data-close>×</button></div>
      <p>Total a pagar <strong>${esc(fmt(order.total))}</strong></p>
      <form id="caseiraoChangeSave">
        <div class="field"><label for="caseiraoChangePhone">WhatsApp com DDD</label>
          <input id="caseiraoChangePhone" class="in" type="tel" required value="${esc(knownPhone ? savedPhone : '')}" ${knownPhone ? 'readonly' : ''}></div>
        <div class="field"><label for="caseiraoCashReceived">Dinheiro efetivamente recebido</label>
          <input id="caseiraoCashReceived" class="in" inputmode="decimal" placeholder="Ex. 50,00" required></div>
        <p id="caseiraoChangeAmount">Troco a guardar · R$ 0,00</p>
        <label><input required type="checkbox"> O cliente pediu para deixar o troco como crédito.</label>
        <p id="caseiraoChangeStatus" role="status"></p>
        <button class="primary" type="submit">Guardar troco</button>
      </form>`);
    bindClose();
    const form = $('#caseiraoChangeSave');
    const received = $('#caseiraoCashReceived');
    const status = $('#caseiraoChangeStatus');
    const button = form.querySelector('button[type=submit]');
    received.oninput = () => {
      const difference = Math.max(0,cents(received.value)-Math.round(Number(order.total)*100));
      $('#caseiraoChangeAmount').textContent = 'Troco a guardar · ' + money(difference);
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (button.disabled) return;
      const phone = phoneKey($('#caseiraoChangePhone').value);
      const amount = cents(received.value);
      if (!/^[1-9]\d{9,10}$/.test(phone) || !Number.isSafeInteger(amount) || amount<=Math.round(Number(order.total)*100)) {
        status.textContent = 'Confira o WhatsApp e informe um valor recebido acima do total a pagar.';
        return;
      }
      button.disabled = true;
      try {
        const result = await request('save',{order_id:order.id,phone,cash_cents:amount});
        if (!form.isConnected) return;
        status.textContent = `${money(result.saved)} ${result.duplicate ? 'já registrado' : 'guardado'}. Saldo atual ${money(result.balance)}.`;
        if (result.token) shareLink(status,result);
      } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
      }
    };
  }

  const kinds = {saved:'Troco guardado',used:'Usado no pedido',returned:'Crédito devolvido',voided:'Troco estornado'};
  async function render(box) {
    box.innerHTML = '<p role="status">Carregando créditos…</p>';
    try {
      const {accounts} = await request('list');
      if (!box.isConnected) return;
      box.innerHTML = `<div class="field"><label for="caseiraoChangeSearch">Buscar nome ou WhatsApp</label>
        <input id="caseiraoChangeSearch" class="in" type="search"></div><div data-change-accounts></div>
        <div data-change-history role="status"></div>`;
      const list = box.querySelector('[data-change-accounts]');
      const history = box.querySelector('[data-change-history]');
      const search = box.querySelector('input');
      function draw() {
        const term = search.value.trim().toLocaleLowerCase();
        list.innerHTML = accounts.filter(row => !term || row.name.toLocaleLowerCase().includes(term) || row.phone.includes(term.replace(/[()+\s-]/g,'')))
          .map(row => `<article class="notice"><strong>${esc(row.name)}</strong> · ${esc(row.phone)} · <b>${esc(money(row.balance))}</b>
            <div><button class="secondary" type="button" data-history="${esc(row.phone)}">Ver histórico</button>
            <button class="secondary" type="button" data-link="${esc(row.phone)}">Gerar novo link</button></div></article>`).join('') || '<p>Nenhum crédito encontrado.</p>';
      }
      search.oninput = draw;
      let revision = 0;
      list.onclick = async event => {
        const btn = event.target.closest('button');
        if (!btn || btn.disabled) return;
        const current = ++revision;
        btn.disabled = true;
        history.textContent = 'Consultando…';
        try {
          if (btn.dataset.link) {
            const result = await request('link',{phone:btn.dataset.link});
            if (current !== revision) return;
            history.textContent = 'Novo link gerado. O link anterior foi substituído.';
            shareLink(history,result);
          } else {
            const result = await request('history',{phone:btn.dataset.history});
            if (current !== revision) return;
            history.innerHTML = `<h3>Histórico · ${esc(btn.dataset.history)}</h3><ul>${result.history.map(row =>
              `<li>${esc(kinds[row.kind])} no pedido #${esc(row.order_number)} · ${esc(money(row.cents))} · ${esc(new Date(row.created_at).toLocaleString('pt-BR'))}</li>`).join('')}</ul>`;
          }
        } catch (error) {
          if (current === revision) history.textContent = error.message;
        } finally { btn.disabled = false; }
      };
      draw();
    } catch (error) { if (box.isConnected) box.textContent = error.message; }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-save-change]');
    if (!button || !button.closest('.proAdmin')) return;
    const order = admin?.orders?.find(row => String(row.id) === button.dataset.saveChange);
    if (order) openSave(order);
  });

  const previous = window.renderAdminTab;
  window.renderAdminTab = function (...args) {
    if (adminTab !== 'creditos_troco') return previous.apply(this,args);
    const box = $('#admContent');
    if (box) void render(box);
  };
})();
