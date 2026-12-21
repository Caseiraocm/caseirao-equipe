(() => {
  'use strict';
  const endpoint = 'https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-nfce-emitir';
  const states = new Map(), seen = new Set();
  const labels = {
    autorizado: ['Nota emitida', '#dcfce7', '#166534'],
    sem_nota: ['Falta emitir nota', '#ffedd5', '#9a3412'],
    rejeitado: ['Nota rejeitada · conferir', '#fee2e2', '#991b1b'],
    bloqueado: ['Nota bloqueada · conferir', '#fee2e2', '#991b1b'],
    cancelado: ['Nota cancelada', '#fee2e2', '#991b1b'],
    processando: ['Nota em processamento', '#dbeafe', '#1e40af']
  };
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  let timer, busy = false;
  function appearance(state) {
    return labels[state] || ['Consultando nota fiscal', '#f1f5f9', '#475569'];
  }
  function badge(id, state) {
    const [label, bg, fg] = appearance(state);
    return '<span data-caseirao-fiscal-v2="' + id + '" role="status" style="display:inline-flex;align-items:center;flex-shrink:0;border-radius:8px;padding:4px 8px;margin:3px 5px;font-size:12px;font-weight:700;line-height:1.3;background:' + bg + ';color:' + fg + '">' + label + '</span>';
  }
  function paint() {
    document.querySelectorAll('[data-caseirao-fiscal-v2]').forEach(el => {
      const [label,bg,fg] = appearance(states.get(el.dataset.caseiraoFiscalV2));
      if (el.textContent !== label) el.textContent = label;
      el.style.backgroundColor = bg;
      el.style.color = fg;
    });
  }
  async function refresh() {
    const pin = sessionStorage.getItem('caseirao_admin_pin');
    const ids = [...new Set(Array.from(document.querySelectorAll('[data-caseirao-fiscal-v2]'))
      .map(el => el.dataset.caseiraoFiscalV2).filter(id => uuid.test(id)))];
    if (busy || !pin || !ids.length) return;
    busy = true;
    try {
      for (let i = 0; i < ids.length; i += 250) {
        const chunk = ids.slice(i, i + 250);
        try {
          const response = await fetch(endpoint, {method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({action:'listar_status_fiscais',order_ids:chunk,pin})});
          const data = await response.json();
          if (!response.ok || data.status !== 'status_fiscais' || !Array.isArray(data.pedidos)) throw Error();
          chunk.forEach(id => states.set(id, 'sem_nota'));
          data.pedidos.forEach(row => { if (chunk.includes(String(row.order_id))) states.set(String(row.order_id), row.status); });
        } catch { chunk.forEach(id => states.delete(id)); }
      }
    } finally { busy = false; paint(); }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), 300);
  }
  function install() {
    if (typeof orderAdminCard !== 'function') return false;
    if (orderAdminCard.caseiraoFiscalV2) return true;
    const original = orderAdminCard;
    const wrapped = function(order, ...args) {
      let html = original.call(this, order, ...args);
      const id = String(order?.id || '');
      if (!uuid.test(id) || typeof html !== 'string' || !html.includes('</summary>')) return html;
      if (order.fiscal_status) states.set(id, order.fiscal_status);
      if (!seen.has(id)) { seen.add(id); schedule(); }
      return html.replace('</summary>', () => badge(id, states.get(id)) + '</summary>');
    };
    wrapped.caseiraoFiscalV2 = true;
    orderAdminCard = wrapped;
    return true;
  }
  if (!install()) {
    let attempts = 0;
    const retry = setInterval(() => { if (install() || ++attempts >= 40) clearInterval(retry); }, 250);
  }
  window.addEventListener('focus', schedule);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  setInterval(() => { if (!document.hidden) void refresh(); }, 20000);
  new MutationObserver(records => {
    if (records.some(r => Array.from(r.addedNodes).some(n => n.nodeType === 1 &&
      (n.matches('[data-caseirao-fiscal-v2]') || n.querySelector('[data-caseirao-fiscal-v2]'))))) schedule();
  }).observe(document.body, {childList:true, subtree:true});
})();
