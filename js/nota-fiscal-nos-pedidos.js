(() => {
  'use strict';
  const endpoint = 'https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-nfce-emitir';
  const selector = 'details.order[data-order-id]';
  const states = new Map();
  let busy = false, lastFetch = 0, timer, failed = false;
  const labels = {
    autorizado: 'Nota emitida',
    processando: 'Nota em processamento',
    rejeitado: 'Nota rejeitada',
    bloqueado: 'Emissão bloqueada',
    cancelado: 'Nota cancelada',
    sem_nota: 'Nota não emitida'
  };
  const shortLabels = {
    autorizado: 'Emitida', processando: 'Processando', rejeitado: 'Rejeitada',
    bloqueado: 'Bloqueada', cancelado: 'Cancelada', sem_nota: 'Pendente'
  };
  function paint(card) {
    const id = card.dataset.orderId;
    const summary = card.querySelector('.summaryRight');
    const body = card.querySelector('.orderBody');
    if (!id || !summary || !body) return;
    const pin = sessionStorage.getItem('caseirao_admin_pin');
    const entry = states.get(id);
    let label = !pin ? 'Entre na Central para consultar' :
      failed ? 'Consulta fiscal indisponível' : entry
        ? (labels[entry.status] || 'Situação fiscal em revisão') : 'Sem registro fiscal';
    if (pin && !failed && entry?.status === 'autorizado' && entry.numero)
      label += ' · nº ' + entry.numero;
    for (const [parent, cls, prepend] of [[summary, 'nfceCardBadge', false], [body, 'nfceCardDetail', true]]) {
      let badge = parent.querySelector('.' + cls);
      if (!badge) {
        badge = document.createElement('span');
        badge.className = cls;
        prepend ? parent.prepend(badge) : parent.append(badge);
      }
      const tone = pin && !failed && entry?.status === 'autorizado' ? 'ok' :
        pin && !failed && ['rejeitado','bloqueado','cancelado'].includes(entry?.status) ? 'error' : 'pending';
      const compact = cls === 'nfceCardBadge';
      const short = !pin || failed ? 'Indisp.' : entry ? (shortLabels[entry.status] || 'Revisão') : 'Sem registro';
      const text = compact ? 'NF · ' + short : 'NFC-e · ' + label;
      if (badge.textContent !== text) badge.textContent = text;
      if (badge.title !== label) badge.title = label;
      if (badge.getAttribute('aria-label') !== 'NFC-e · ' + label) badge.setAttribute('aria-label', 'NFC-e · ' + label);
      if (badge.dataset.tone !== tone) badge.dataset.tone = tone;
    }
  }
  function paintAll() { document.querySelectorAll(selector).forEach(paint); }
  async function refresh() {
    if (busy || document.hidden) return;
    const pin = sessionStorage.getItem('caseirao_admin_pin');
    const ids = [...new Set([...document.querySelectorAll(selector)].map(c => c.dataset.orderId).filter(Boolean))];
    if (!pin || !ids.length) { states.clear(); failed = false; paintAll(); return; }
    busy = true; lastFetch = Date.now();
    try {
      const next = new Map();
      for (let i = 0; i < ids.length; i += 250) {
        const response = await fetch(endpoint, {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({action:'listar_status_fiscais', order_ids:ids.slice(i,i+250), pin})
        });
        const data = await response.json();
        if (!response.ok || data.status !== 'status_fiscais') throw new Error('consulta');
        for (const row of data.pedidos || []) next.set(String(row.order_id), row);
      }
      states.clear();
      for (const [id,row] of next) states.set(id,row);
      failed = false;
    } catch { failed = true; }
    finally { busy = false; paintAll(); }
  }
  function schedule() {
    paintAll();
    clearTimeout(timer);
    timer = setTimeout(refresh, Math.max(500, 10000 - (Date.now() - lastFetch)));
  }
  function start() {
    const observer = new MutationObserver(records => {
      if (records.some(r => [...r.addedNodes].some(n => n.nodeType === 1 &&
        (n.matches?.(selector) || n.querySelector?.(selector))))) schedule();
    });
    observer.observe(document.body, {childList:true, subtree:true});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
    window.addEventListener('caseirao:fiscal-return', schedule);
    setInterval(refresh, 20000);
    schedule();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();

