/* O Caseirão Burger — Central Profissional v2 */
(()=>{
  'use strict';
  const sections=[
    {group:'Operação',items:[['visao','⌂','Visão geral'],['pedidos','⚡','Pedidos'],['fiscal_finalizados','▤','Finalizados · NFC-e'],['notas_fiscais','▤','Notas Fiscais'],['atendimento_chat','◌','Atendimento'],['faturas_pagas','▤','Faturas pagas'],['feedback','★','Feedback'],['agendados','▣','Agendados'],['mesas','▦','Mesas'],['producao','🍔','Produção'],['entregas','🛵','Entregas'],['caixa','$','Caixa']]},
    {group:'Clientes e vendas',items:[['cartao_caseirao','▣','Cartão Caseirão'],['cashback','◆','Cashback'],['creditos_troco','$','Créditos de troco'],['premiado','🎁','Pedido premiado'],['fidelidade_pontos','★','Clube Pontos'],['promocoes','🔥','Promoções']]},
    {group:'Gestão',items:[['gestao','▥','Indicadores'],['relatorios','▥','Relatórios'],['financeiro','▤','Financeiro'],['reserva_impostos','%','Reserva de impostos'],['consumo','▤','Consumo funcionários'],['pagamentos_equipe','▣','Pagamentos da equipe'],['estoque','▥','Estoque'],['produtos','🍔','Produtos'],['adicionais','＋','Adicionais'],['bairros','⌖','Bairros e taxas'],['cupons','%','Cupons'],['banner','▣','Banners'],['funcionarios','♟','Funcionários'],['loja','⚙','Loja e expediente']]}
  ];
  window.isCaseiraoAdminTab = tab => sections.some(section => section.items.some(([key]) => key === tab));
  const money=value=>Number(value||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const paymentKey=value=>{const key=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(key.includes('pix'))return'pix';if(key.includes('dinheiro'))return'dinheiro';if(key.includes('cartao')||key.includes('credito')||key.includes('debito'))return'cartao';return''};
  const navHtml=()=>sections.map(section=>`<section class="proNavGroup"><div class="proNavLabel">${section.group}</div>${section.items.map(([key,icon,label])=>`<button type="button" data-pro-tab="${key}" class="proNavButton ${adminTab===key?'active':''}"><span>${icon}</span><b>${label}</b>${key==="faturas_pagas"?'<strong class="invoiceUnread" data-invoice-unread hidden></strong>':""}${key==='atendimento_chat'?'<strong class="supportBadge" data-support-unread hidden></strong>':''}</button>`).join('')}</section>`).join('');
  function enhanceHome(){const card=document.querySelector('.teamLauncherCard');if(!card)return;const kicker=card.querySelector('.teamLauncherKicker');if(kicker&&kicker.textContent!=='CENTRAL OFICIAL DO CASEIRÃO')kicker.textContent='CENTRAL OFICIAL DO CASEIRÃO';const live=card.querySelector('.teamLauncherLive');if(live&&live.textContent!=='● SISTEMA ONLINE')live.textContent='● SISTEMA ONLINE'}
  function cashMetrics(){
    const orders=typeof shiftOrders==='function'?shiftOrders():(admin.orders||[]);
    const valid=orders.filter(order=>typeof orderCountsAsSale==='function'?orderCountsAsSale(order):order.status!=='cancelado');
    const sales=valid.reduce((sum,order)=>sum+Number(order.total||0),0);
    const active=orders.filter(order=>!['entregue','cancelado'].includes(order.status)).length;
    const payments=valid.reduce((sum,order)=>{const key=paymentKey(order.payment==='Cartão Caseirão'?'':order.payment);if(key)sum[key]+=Number(order.total||0);return sum},{pix:0,dinheiro:0,cartao:0});
    return `<section class="proMetrics"><article><span class="proMetricIcon yellow">⚡</span><div><small>EM ANDAMENTO</small><b>${active}</b><em>pedidos ativos</em></div></article><article><span class="proMetricIcon dark">▣</span><div><small>PEDIDOS DO CAIXA</small><b>${orders.length}</b><em>neste expediente</em></div></article><article><span class="proMetricIcon green">$</span><div><small>COMANDAS LIBERADAS</small><b>${money(sales)}</b><em>valor dos pedidos do turno</em></div></article><article><span class="proMetricIcon blue">◆</span><div><small>COMANDAS PIX</small><b>${money(payments.pix)}</b><em>valor dos pedidos confirmados</em></div></article></section>`;
  }
  function openTaxReserve(box) {
    if (typeof window.renderTaxReserve === 'function') {
      window.renderTaxReserve(box);
      return;
    }

    const status = document.createElement('p');
    status.className = 'notice';
    status.setAttribute('role', 'status');
    status.textContent = 'Carregando a reserva de impostos…';
    box.replaceChildren(status);

    const retry = document.createElement('script');
    retry.src = new URL('./js/tax-reserve.js', document.baseURI).href + '?v=20261123-reserva-v3-retry';
    const finish = () => {
      retry.remove();
      if (!box.isConnected) return;
      if (typeof window.renderTaxReserve === 'function') {
        window.renderTaxReserve(box);
        return;
      }
      status.className = 'err';
      status.textContent = 'A reserva de impostos não carregou. Toque em Atualizar no topo para tentar novamente.';
    };
    retry.onload = finish;
    retry.onerror = finish;
    document.head.appendChild(retry);
  }
  let cardScriptLoad;
  function loadCardPanelScript() {
    if (!cardScriptLoad) {
      cardScriptLoad = new Promise(resolve => {
        const original = document.querySelector('script[data-caseirao-card-admin]');
        const url = new URL(original?.src || './js/caseirao-card-admin.js', document.baseURI);
        url.searchParams.set('retry', String(Date.now()));
        const script = document.createElement('script');
        script.src = url.href;
        script.onload = script.onerror = () => {
          script.remove();
          resolve();
        };
        document.head.appendChild(script);
      }).finally(() => { cardScriptLoad = undefined; });
    }
    return cardScriptLoad;
  }

  async function openCardPanel(box) {
    const status = document.createElement('p');
    status.className = 'notice';
    status.setAttribute('role', 'status');
    status.textContent = 'Carregando o Cartão Caseirão…';
    box.replaceChildren(status);

    try {
      if (typeof window.renderCaseiraoCardAdmin !== 'function') await loadCardPanelScript();
      if (!box.isConnected) return;
      await window.renderCaseiraoCardAdmin(box);
    } catch {
      if (!box.isConnected) return;
      status.textContent = 'Não foi possível abrir o Cartão Caseirão.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'secondary';
      retry.textContent = 'Tentar novamente';
      retry.onclick = () => openCardPanel(box);
      box.replaceChildren(status, retry);
    }
  }


  const invoiceStyle = document.createElement('style');
  invoiceStyle.textContent = "\n    .proAdmin .invoiceUnread { background:#ad174e; color:white; border-radius:1rem; padding:.1rem .45rem; font-size:.75rem; }\n    .proAdmin .invoiceUnread[hidden], .proAdmin #proInvoiceNotice[hidden] { display:none; }\n    @media (min-width:681px) { .proAdmin .invoiceMenuBadge { display:none; } }\n    .proAdmin #proInvoices { gap:.4rem; white-space:nowrap; }\n    .proAdmin #proInvoiceNotice { width:100%; margin-top:.65rem; padding:.75rem; border:1px solid #9e3062; border-radius:.7rem; background:#fdf0f6; color:#651137; font:inherit; font-weight:700; text-align:left; cursor:pointer; }\n    .proAdmin .invoiceReceipts { display:grid; gap:.65rem; }\n    .proAdmin .invoiceReceipt { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.65rem; padding:1rem; border:1px solid #dcd5dc; border-radius:.75rem; background:#fff; color:#241524; }\n    .proAdmin .invoiceReceiptNew { border-color:#ad174e; background:#fff6fb; }\n    .proAdmin .invoiceReceipt:focus { outline:2px solid #ad174e; outline-offset:2px; }\n    .proAdmin .invoiceReceipt time, .proAdmin .invoiceReceipt strong small { display:block; font-size:.8rem; margin-top:.25rem; }\n    .proAdmin .invoiceReceipt small { color:#651137; }\n    @media (max-width:680px) {\n      .proAdmin #proInvoices { display:none; }\n      .proAdmin #proMenu { position:relative; }\n      .proAdmin #proMenu .invoiceUnread { position:absolute; right:0; top:0; }\n    }\n";
  document.head.append(invoiceStyle);

  const invoiceSeenKey = 'caseirao_confirmed_invoice_pix_seen';
  const invoiceTime = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Fortaleza'
  });
  let invoiceReceipts = [];
  let invoiceSeen = new Set();
  let invoiceHighlights = new Set();
  let invoiceLoaded = false;
  let invoiceLoading = false;
  let invoiceError = false;
  let selectedInvoice = '';

  function readInvoiceSeen() {
    try {
      const ids = JSON.parse(localStorage.getItem(invoiceSeenKey) || '[]');
      if (Array.isArray(ids)) for (const id of ids) invoiceSeen.add(id);
    } catch {}
  }

  function unseenInvoices() {
    return invoiceReceipts.filter(receipt => !invoiceSeen.has(receipt.id));
  }

  function markInvoicesSeen(receipts) {
    for (const receipt of receipts) invoiceSeen.add(receipt.id);
    try {
      localStorage.setItem(invoiceSeenKey, JSON.stringify([...invoiceSeen].slice(-300)));
    } catch {}
  }

  function openPaidInvoices(id = '') {
    invoiceHighlights = new Set(unseenInvoices().map(receipt => receipt.id));
    selectedInvoice = id;
    markInvoicesSeen(id ? invoiceReceipts.filter(receipt => receipt.id === id) : invoiceReceipts);
    adminTab = 'faturas_pagas';
    renderAdmin();
    const detail = id && document.getElementById('paid-invoice-' + id);
    (detail || $('.proPageTitle h1'))?.focus();
  }

  function renderPaidInvoices() {
    const content = $('#admContent');
    if (!content) return;
    if (!invoiceLoaded) {
      content.innerHTML = invoiceError
        ? '<p class="notice">Falha ao consultar os pagamentos. A Central vai tentar novamente.</p>'
        : '<p class="notice">Consultando os pagamentos…</p>';
      return;
    }
    const rows = invoiceReceipts.map(receipt => {
      const fresh = invoiceHighlights.has(receipt.id);
      return `<article id="paid-invoice-${esc(receipt.id)}" tabindex="-1"
        class="invoiceReceipt${fresh ? ' invoiceReceiptNew' : ''}"
        ${receipt.id === selectedInvoice ? 'aria-current="true"' : ''}>
        <div><b>${esc(receipt.name)}</b>${fresh ? ' <small>Novo</small>' : ''}
        <time datetime="${esc(receipt.paidAt)}">${invoiceTime.format(new Date(receipt.paidAt))}</time></div>
        <strong>${money(receipt.amount / 100)}<small>Pix confirmado</small></strong>
      </article>`;
    }).join('');
    content.innerHTML = rows
      ? '<section class="invoiceReceipts" aria-label="Pix de faturas do Cartão Caseirão">' + rows + '</section>'
      : '<p class="notice">Nenhum Pix de fatura confirmado ainda.</p>';
  }

  function updateInvoiceIndicators() {
    const unread = unseenInvoices();
    document.querySelectorAll('[data-invoice-unread]').forEach(badge => {
      badge.hidden = !unread.length;
      badge.textContent = unread.length || '';
    });
    const notice = $('#proInvoiceNotice');
    if (!notice) return;
    const latest = unread[0];
    notice.hidden = !latest || adminTab === 'faturas_pagas';
    if (notice.hidden) return;
    notice.textContent = latest.name + ' pagou ' + money(latest.amount / 100) + ' via Pix'
      + (unread.length > 1 ? ' · +' + (unread.length - 1) + ' pagamento(s)' : '');
    notice.onclick = () => openPaidInvoices(latest.id);
  }

  async function refreshPaidInvoices() {
    const pin = sessionStorage.getItem('caseirao_admin_pin');
    if (invoiceLoading || document.hidden || !pin || !$('#proInvoices')) return;
    invoiceLoading = true;
    try {
      const result = await api('caseirao-card', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({action:'paid_invoice_notifications', pin})
      });
      if (pin !== sessionStorage.getItem('caseirao_admin_pin') || !$('#proInvoices')) return;
      readInvoiceSeen();
      const receipts = result.receipts;
      const changed = !invoiceLoaded || receipts.map(row => row.id).join() !== invoiceReceipts.map(row => row.id).join();
      invoiceReceipts = receipts;
      invoiceLoaded = true;
      invoiceError = false;
      if (adminTab === 'faturas_pagas' && changed) {
        for (const receipt of unseenInvoices()) invoiceHighlights.add(receipt.id);
        if (!selectedInvoice) markInvoicesSeen(receipts);
        renderPaidInvoices();
      }
      updateInvoiceIndicators();
    } catch {
      invoiceError = true;
      if (adminTab === 'faturas_pagas' && !invoiceLoaded) renderPaidInvoices();
    } finally {
      invoiceLoading = false;
    }
  }

  window.addEventListener('storage', event => {
    if (event.key !== invoiceSeenKey) return;
    readInvoiceSeen();
    updateInvoiceIndicators();
  });
  document.addEventListener('visibilitychange', refreshPaidInvoices);
  setInterval(refreshPaidInvoices, 20000);

  window.renderAdmin=function(){
    if(!admin)return;
    setInternalResume('admin:' + adminTab);
    operationalMode='admin';
    const opened=!!admin.settings?.store_open;
    const title=sections.flatMap(x=>x.items).find(x=>x[0]===adminTab)?.[2]||'Central';
    modal(`<div class="proAdmin proCaseiraoHeader" data-pro-section="${adminTab}"><header class="proHeader">
      <button type="button" id="proMenu" class="proMenu" aria-label="Abrir menu" aria-controls="proSidebar" aria-expanded="false">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18"/></svg><strong class="invoiceUnread invoiceMenuBadge" data-invoice-unread hidden></strong>
      </button>
      <div class="proBrand">
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M2 15a14 11 0 0 1 28 0z"/><rect x="2" y="20" width="28" height="6" rx="3"/></svg>
        <b>Caseirão <em>Burger</em></b>
      </div>
      <span class="proHeaderSection" aria-current="page">${title}</span>
      <div class="proHeaderStatus ${opened?'open':'closed'}"><i aria-hidden="true"></i>${opened?'Loja aberta':'Loja fechada'}</div>
      <button type="button" id="proSupport" class="proHeaderButton" aria-label="Atendimento"><span>Atendimento</span><strong class="supportBadge" data-support-unread hidden></strong></button>
      <button type="button" id="proInvoices" class="proHeaderButton" aria-label="Faturas pagas"><span>Faturas pagas</span><strong class="invoiceUnread" data-invoice-unread hidden></strong></button>
      <button type="button" id="proSchedules" class="proHeaderButton scheduleShortcut" aria-label="Ver agendamentos" title="Ver agendamentos">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4m-7 8h6"/></svg>
        <strong hidden></strong>
      </button>
      <button type="button" id="proRefresh" class="proHeaderButton" aria-label="Atualizar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4v6h-6M21 10a9 9 0 1 0 0 5"/></svg>
        <span>Atualizar</span>
      </button>
    </header><aside class="proSidebar" id="proSidebar" hidden><div class="proSidebarHead"><b>MENU PRINCIPAL</b><button type="button" id="proMenuClose" aria-label="Fechar menu">×</button></div><nav class="proSectionNav" aria-label="Menu principal">${navHtml()}</nav><section class="proNavGroup proSessionActions" aria-label="Sessão">
      <button type="button" id="proHome" class="proNavButton"><span aria-hidden="true">⌂</span><b>Início</b></button>
      <button type="button" id="adminLogout" class="proNavButton"><span aria-hidden="true">↪</span><b>Sair</b></button>
    </section><div class="proSidebarFoot"><span class="${opened?'on':'off'}"></span><div><b>${opened?'Expediente aberto':'Expediente fechado'}</b><small>O Caseirão Burger</small></div></div></aside><button type="button" class="proBackdrop" id="proBackdrop" aria-label="Fechar menu" tabindex="-1" hidden></button><main class="proMain"><div class="invoiceNotice" aria-live="polite"><button type="button" id="proInvoiceNotice" hidden></button></div><section class="proPageTitle"><div><small>PAINEL ADMINISTRATIVO</small><h1 tabindex="-1">${title}</h1></div>${['estoque','cartao_caseirao','reserva_impostos','faturas_pagas','notas_fiscais'].includes(adminTab)?'':'<button type="button" id="proManualOrder">＋ Novo pedido</button>'}</section>${adminTab==='caixa'?cashMetrics():''}<section class="proContent" id="admContent" aria-live="polite"></section></main></div>`,true);
    bindClose();
    const menu = $('#proMenu');
    const closeMenu = $('#proMenuClose');
    const sidebar = $('#proSidebar');
    const backdrop = $('#proBackdrop');
    const main = $('.proMain');
    function setMenu(open) {
      sidebar.hidden = !open;
      backdrop.hidden = !open;
      backdrop.classList.toggle('show', open);
      main.inert = open;
      menu.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
      (open ? closeMenu : menu).focus({preventScroll: true});
    }
    menu.onclick = () => setMenu(sidebar.hidden);
    closeMenu.onclick = backdrop.onclick = () => setMenu(false);
    menu.closest('.proAdmin').addEventListener('keydown', event => {
      if (event.key === 'Escape' && !sidebar.hidden) {
        event.preventDefault();
        setMenu(false);
      }
    });
    sidebar.querySelectorAll('[data-pro-tab]').forEach(button => {
      button.onclick = () => {
        if (button.dataset.proTab === 'faturas_pagas') return openPaidInvoices();
        adminTab = button.dataset.proTab;
        renderAdmin();
        $('.proPageTitle h1')?.focus({preventScroll: true});
      };
    });
    $('#proHome').onclick=()=>{clearInternalResume();leaveOperationalMode()};
    $('#adminLogout').onclick=()=>{sessionStorage.removeItem('caseirao_admin_pin');clearInternalResume();if(orderWatcher)clearInterval(orderWatcher);admin=null;openAdmin()};
    $('#proSupport').onclick=()=>{adminTab='atendimento_chat';renderAdmin()};
    $('#proInvoices').onclick=()=>openPaidInvoices();
    updateInvoiceIndicators();
    void refreshPaidInvoices();
    window.caseiraoMountScheduleAlerts?.($('#proSchedules'));
    $('#proRefresh').onclick=async()=>{
      const button=$('#proRefresh');
      const label=button.querySelector('span');
      button.disabled=true;
      button.setAttribute('aria-label','Atualizando');
      label.textContent='Atualizando…';
      try{
        const snapshot=await adminCall('snapshot');
        if(!button.isConnected)return;
        admin=snapshot;
        renderAdmin();
        $('#proRefresh')?.focus({preventScroll:true});
      }catch(error){
        if(!button.isConnected)return;
        button.disabled=false;
        button.setAttribute('aria-label','Atualizar');
        label.textContent='Atualizar';
        alert(error.message||String(error));
      }
    };
    const manualOrder=$('#proManualOrder');
    if(manualOrder)manualOrder.onclick=()=>openManualOrder();
    if (adminTab === 'faturas_pagas') renderPaidInvoices();
    else if (adminTab === 'notas_fiscais') {
      const box = $('#admContent');
      if (window.caseiraoFiscal?.renderIssuedNotes) window.caseiraoFiscal.renderIssuedNotes(box);
      else box.textContent = 'Atualize a Central para carregar as notas fiscais.';
    }
    else if (adminTab === 'fiscal_finalizados') {
      const box = $('#admContent');
      if (window.caseiraoFiscal?.renderFinalized) window.caseiraoFiscal.renderFinalized(box);
      else box.textContent = 'Atualize a Central para carregar os pedidos finalizados.';
    }
    else if (adminTab === 'cartao_caseirao') openCardPanel($('#admContent'));
    else if (adminTab === 'reserva_impostos') openTaxReserve($('#admContent'));
    else if (adminTab === 'financeiro') {
      const box = $('#admContent');
      if (typeof window.renderBusinessFinance === 'function') window.renderBusinessFinance(box);
      else box.innerHTML = '<p class="notice">O Financeiro não carregou. Atualize a Central e tente novamente.</p>';
    }
    else if (adminTab === 'fidelidade_pontos') window.renderCaseiraoPointsAdmin($('#admContent'));
    else if (adminTab === 'feedback') window.renderCaseiraoFeedbackAdmin($('#admContent'));
    else renderAdminTab();
  };
  new MutationObserver(enhanceHome).observe(document.body,{childList:true,subtree:true});enhanceHome();
})();
