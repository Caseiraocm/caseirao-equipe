/* Preferências visuais da Central ADM, mantidas neste navegador. */
(() => {
  'use strict';

  const KEY = 'caseirao_adm_appearance_v2';
  const LEGACY_KEY = 'caseirao_adm_appearance_v1';
  const OWNERS_KEY = 'caseirao_adm_proprietarios_v1';
  const tab = 'aparencia';
  const colors = {
    accent: ['Botões principais', '#ffd23e'],
    secondary: ['Botões secundários', '#e9eef5'],
    danger: ['Botões de cancelamento e exclusão', '#a22632'],
    header: ['Barra superior', '#ffffff'],
    background: ['Fundo do painel', '#f4f5f7'],
    panel: ['Cards e painéis', '#ffffff'],
    menu: ['Menu lateral', '#ffffff'],
    column: ['Colunas de pedidos', '#f0f1f2'],
    whatsapp: ['Botão WhatsApp', '#198553'],
    bluetooth: ['Botão Bluetooth', '#2c63c5']
  };
  const identity = {
    brand: ['Nome no topo da Central', 'Caseirão Burger'],
    sidebar: ['Nome no rodapé do menu', 'O Caseirão Burger'],
    menuTitle: ['Título do menu', 'Menu principal'],
    subtitle: ['Identificação do painel', 'Painel administrativo'],
    first: ['Primeiro proprietário', 'Romário'],
    second: ['Segundo proprietário', 'Jeyciane']
  };
  const groups = {
    'Operação': [
      ['visao', 'Visão geral'], ['pedidos', 'Pedidos'], ['atendimento_chat', 'Atendimento'],
      ['feedback', 'Feedback'], ['agendados', 'Agendados'], ['mesas', 'Mesas'],
      ['producao', 'Produção'], ['entregas', 'Entregas'], ['caixa', 'Caixa']
    ],
    'Clientes e vendas': [
      ['cartao_caseirao', 'Cartão Caseirão'], ['cashback', 'Cashback'], ['premiado', 'Pedido premiado'],
      ['fidelidade_pontos', 'Clube Pontos'], ['promocoes', 'Promoções']
    ],
    'Gestão': [
      ['gestao', 'Indicadores'], ['relatorios', 'Relatórios'], ['financeiro', 'Financeiro'],
      ['reserva_impostos', 'Reserva de impostos'], ['consumo', 'Consumo funcionários'],
      ['pagamentos_equipe', 'Pagamentos da equipe'], ['estoque', 'Estoque'], ['produtos', 'Produtos'],
      ['adicionais', 'Adicionais'], ['bairros', 'Bairros e taxas'], ['cupons', 'Cupons'],
      ['banner', 'Banners'], ['funcionarios', 'Funcionários'], ['loja', 'Loja e expediente']
    ]
  };
  // Use a chave da ação, nunca o número do pedido, da mesa ou do cliente.
  const buttons = {
    'Barra superior e sessão': [
      ['proManualOrder, manualOrder, manualOrderKitchen', 'Novo pedido'],
      ['proSupport', 'Atendimento', 'span'], ['proSchedules', 'Agendamentos', 'icon'],
      ['proRefresh', 'Atualizar', 'span'], ['proHome', 'Início', 'b'], ['adminLogout', 'Sair', 'b'],
      ['proMenu', 'Abrir menu', 'icon'], ['proMenuClose', 'Fechar menu', 'icon']
    ],
    'Pedidos e produção': [
      ['.premiumWhatsApp[href]', 'WhatsApp'], ['.premiumPrint', 'Bluetooth'],
      ['.statusDockMenu', 'Outras ações', 'icon'], ['[data-status-proxy="confirmado"]', 'Aceitar ou confirmar pedido', 'b'],
      ['[data-status-proxy="preparando"]', 'Iniciar preparo', 'b'], ['[data-status-proxy="pronto"]', 'Marcar como pronto', 'b'],
      ['[data-status-proxy="em_rota"]', 'Enviar para entrega', 'b'], ['[data-status-proxy="entregue"]', 'Concluir pedido', 'b'],
      ['[data-st="cancelado"]', 'Cancelar pedido'], ['.centralConfirmPix', 'Confirmar Pix'],
      ['connectPrinterKitchen', 'Conectar Bluetooth na produção'], ['refreshKitchen', 'Atualizar produção'],
      ['refreshSchedules, retrySchedules', 'Atualizar agendamentos'],
      ...['Em andamento', 'Novos', 'Em preparo', 'Prontos', 'Em rota', 'Finalizados'].map((label, i) =>
        ['[data-ofilter="' + ['active', 'novo', 'preparando', 'pronto', 'em_rota', 'finished'][i] + '"]', label]),
      ...['Na fila', 'Mais antigo', 'Atenção', 'Prontos pra retirar', 'Em rota'].map((label, i) =>
        ['[data-order-shortcut="' + ['queue', 'oldest', 'alerts', 'pickup', 'route'][i] + '"]', label, '.ca-shortcut-label'])
    ],
    'Mesas e entregas': [
      ['configureTables', 'Configurar mesas'], ['addTableOrder', 'Adicionar pedido à mesa'],
      ['printTable', 'Imprimir mesa'], ['closeTable', 'Fechar mesa'], ['cancelTable', 'Cancelar mesa'],
      ['saveTableOrder', 'Salvar pedido da mesa'], ['addTablePayment', 'Adicionar pagamento'],
      ['confirmTablePayments', 'Confirmar pagamentos'], ['newDriverAccount', 'Novo entregador'],
      ['saveDriverAccount', 'Salvar entregador'], ['deleteDriverAccount', 'Excluir entregador'],
      ['configureDriverRates', 'Configurar taxas'], ['saveDriverRates', 'Salvar taxas de entrega']
    ],
    'Caixa, estoque e equipe': [
      ['finToday', 'Hoje'], ['finMonth', 'Neste mês'], ['finLoad', 'Buscar movimentações'],
      ['finPrint', 'Imprimir relatório'], ['finSaveMethod', 'Salvar forma de pagamento'],
      ['finReceive', 'Registrar recebimento'], ['finRefund', 'Registrar estorno'],
      ['taxReload', 'Atualizar reserva de impostos'], ['stockNew', 'Novo item de estoque'],
      ['stockRefresh', 'Atualizar estoque'], ['stockLoadHistory', 'Histórico do estoque'],
      ['stockExport', 'Exportar estoque'], ['stockSave', 'Salvar movimentação de estoque'],
      ['staffNewMember', 'Novo funcionário'], ['staffSaveConsumption', 'Salvar consumo'],
      ['staffSavePayment', 'Salvar pagamento de consumo'], ['payrollNew', 'Novo pagamento da equipe'],
      ['payrollSave', 'Salvar pagamento da equipe'], ['payrollPdf', 'Gerar PDF do recibo']
    ],
    'Cardápio e loja na Central': [
      ['saveP', 'Salvar produto'], ['delP', 'Excluir produto'], ['saveA', 'Salvar adicional'],
      ['delA', 'Excluir adicional'], ['saveC', 'Salvar cupom'], ['saveN', 'Salvar bairro'],
      ['saveBanner', 'Salvar banner'], ['removeBannerPhoto', 'Remover foto do banner'],
      ['saveStore', 'Salvar configurações da loja'], ['#toggleStoreNow.openNow', 'Abrir loja agora'],
      ['#toggleStoreNow.closeNow', 'Encerrar caixa e arquivar pedidos'],
      ['saveCashback', 'Salvar cashback'], ['saveNightlyPrize', 'Salvar pedido premiado'],
      ['stopNightlyPrize', 'Parar pedido premiado'], ['delC', 'Excluir cupom'], ['delN', 'Excluir bairro']
    ],
    'Fidelidade e roleta': [
      ['button[data-add-gift]', 'Adicionar brinde'], ['button[data-delete-gift]', 'Excluir brinde'],
      ['button[data-delete-menu-reward]', 'Remover recompensa do cardápio'],
      ['button[data-cancel-gift]', 'Cancelar edição do brinde'],
      ['.cb-roulette-admin button[data-add]', 'Adicionar prêmio à roleta'],
      ['.cb-roulette-admin button[data-fill]', 'Completar chances da roleta'],
      ['.cb-roulette-admin button[data-save]', 'Salvar roleta'],
      ['.cb-roulette-admin button[data-remove-prize]', 'Remover prêmio da roleta']
    ]
  };
  const colorIsValid = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const textValue = (value, limit = 45) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
  const copy = value => JSON.parse(JSON.stringify(value));
  const defaults = Object.fromEntries(Object.entries(colors).map(([key, [, color]]) => [key, color]));
  const presets = {
    claro: defaults,
    azul: { ...defaults, accent:'#2563eb', header:'#eaf2ff', background:'#f0f5fb', menu:'#172c49', column:'#e5edf7' },
    verde: { ...defaults, accent:'#15805c', header:'#ecf8f1', background:'#f0f7f3', menu:'#193d32', column:'#e3eee7' },
    grafite: { ...defaults, accent:'#ffd23e', header:'#24282f', background:'#171a20', panel:'#252a33', menu:'#22262d', column:'#1f232a', secondary:'#394250' }
  };
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
  const menuKeys = Object.values(groups).flat().map(([key]) => key);
  const buttonList = Object.values(buttons).flat().map(([target, label, child]) => ({
    target, label, child, selector: target.split(', ').map(part => /^[\w-]+$/.test(part) ? '#' + part : part).join(', ')
  }));
  const columns = {
    received:'Recebidos', preparing:'Em preparo', ready:'Prontos', delivery:'Em rota', finished:'Finalizados'
  };
  const metricLabels = ['Em andamento', 'Pedidos do caixa', 'Comandas liberadas', 'Comandas Pix'];

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); }
    catch (_) { return null; }
  }

  function sanitize(value) {
    const state = { colors:{}, identity:{}, menu:{}, order:{}, buttons:{}, metrics:{}, columns:{}, radius:'', density:'' };
    for (const key of Object.keys(colors)) {
      const color = value?.colors?.[key];
      if (colorIsValid(color)) state.colors[key] = color;
    }
    for (const key of Object.keys(identity)) {
      const text = textValue(value?.identity?.[key], key === 'first' || key === 'second' ? 25 : 45);
      if (text) state.identity[key] = text;
    }
    for (const key of menuKeys) {
      const text = textValue(value?.menu?.[key]);
      if (text) state.menu[key] = text;
    }
    for (const [group, entries] of Object.entries(groups)) {
      const keys = entries.map(([key]) => key);
      const order = value?.order?.[group];
      if (Array.isArray(order)) state.order[group] = [...new Set(order.filter(key => keys.includes(key)).concat(keys))];
    }
    for (const {target} of buttonList) {
      const custom = value?.buttons?.[target];
      const name = textValue(custom?.name);
      const color = custom?.color;
      if (name || colorIsValid(color)) state.buttons[target] = {name, color: colorIsValid(color) ? color : ''};
    }
    metricLabels.forEach((_, index) => {
      const custom = value?.metrics?.[index];
      const name = textValue(custom?.name);
      const color = custom?.color;
      if (name || colorIsValid(color)) state.metrics[index] = {name, color: colorIsValid(color) ? color : ''};
    });
    for (const key of Object.keys(columns)) {
      const name = textValue(value?.columns?.[key]);
      if (name) state.columns[key] = name;
    }
    if (['6', '12', '20'].includes(value?.radius)) state.radius = value.radius;
    if (['compacta', 'confortavel'].includes(value?.density)) state.density = value.density;
    return state;
  }

  function load() {
    return sanitize(read(KEY) || {colors:read(LEGACY_KEY), identity:read(OWNERS_KEY)});
  }

  let saved = load();
  let draft = null;
  let selected = 'identidade';
  let search = '';

  function ink(color) {
    const rgb = color.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722 > .179 ? '#000000' : '#ffffff';
  }

  function paint(node, key, color) {
    for (const [variable, value] of [[key, color], [key + '-ink', color ? ink(color) : '']]) {
      if (value) node.style.setProperty('--ca-' + variable, value);
      else node.style.removeProperty('--ca-' + variable);
    }
  }

  function updateText(node, value) {
    if (node && node.textContent !== value) node.textContent = value;
  }

  const originalLabels = new WeakMap();
  function applyLabel(node, name, child) {
    if (!node) return;
    const label = child && child !== 'icon' ? node.querySelector(child) : node;
    if (!label) return;
    const textNode = child !== 'icon' && [...label.childNodes].find(part => part.nodeType === Node.TEXT_NODE && part.textContent.trim());
    // Preserve ícones, contadores e indicadores inseridos pelos demais módulos.
    if (!textNode) {
      const iconLabel = originalLabels.get(node);
      if (iconLabel !== undefined && !name) {
        if (iconLabel === null) node.removeAttribute('title');
        else node.title = iconLabel;
        originalLabels.delete(node);
      } else if (name && node.title !== name) {
        if (iconLabel === undefined) originalLabels.set(node, node.getAttribute('title'));
        node.title = name;
      }
      return;
    }
    const original = originalLabels.get(textNode);
    if (original && textNode.textContent !== original.custom) originalLabels.delete(textNode);
    const current = originalLabels.get(textNode);
    if (name && name !== textNode.textContent) {
      originalLabels.set(textNode, {original:current?.original ?? textNode.textContent, custom:name});
      textNode.textContent = name;
    } else if (!name && current) {
      textNode.textContent = current.original;
      originalLabels.delete(textNode);
    }
  }

  function applyButtons(root) {
    for (const {target, selector, child} of buttonList) {
      const custom = saved.buttons[target];
      root.querySelectorAll(selector).forEach(button => {
        if (button.closest('.ca-settings')) return;
        const color = custom?.color;
        button.classList.toggle('ca-button-color', Boolean(color));
        paint(button, 'button', color);
        const busy = button.disabled && (button.id === 'proRefresh' || button.matches('.centralConfirmPix'));
        applyLabel(button, busy ? '' : custom?.name || '', child);
      });
    }
  }

  function apply() {
    const root = document.querySelector('.proAdmin');
    const sheet = document.querySelector('#modalRoot .sheet');
    const targets = root ? [root] : operationalMode === 'admin' && admin && sheet ? [sheet] : [];
    for (const target of targets) {
      target.classList.add('ca-scope');
      target.dataset.caColors = Object.keys(saved.colors).join(' ');
      for (const key of Object.keys(colors)) paint(target, key, saved.colors[key]);
      target.dataset.caRadius = saved.radius;
      target.dataset.caDensity = saved.density;
      applyButtons(target);
    }
    if (!root) return;
    const brand = root.querySelector('.proBrand b');
    if (brand) {
      brand.classList.toggle('ca-brand-custom', Boolean(saved.identity.brand));
      applyLabel(brand, saved.identity.brand || '', null);
    }
    const names = ['first', 'second'].map(key => saved.identity[key] || identity[key][1]).join(' & ');
    const identityTargets = {
      sidebar: '.proSidebarFoot small', menuTitle: '.proSidebarHead b', subtitle: '.proPageTitle small'
    };
    for (const [key, selector] of Object.entries(identityTargets)) {
      const element = root.querySelector(selector);
      if (element) applyLabel(element, saved.identity[key] || '', null);
    }
    for (const node of root.querySelectorAll('[data-caseirao-owner-names]')) {
      updateText(node, names.toLocaleUpperCase('pt-BR'));
    }

    for (const [group, entries] of Object.entries(groups)) {
      const order = saved.order[group] || entries.map(([key]) => key);
      const menu = root.querySelector('[data-pro-tab="' + order[0] + '"]')?.parentElement;
      if (!menu) continue;
      for (const [key, label] of entries) {
        updateText(menu.querySelector('[data-pro-tab="' + key + '"] b'), saved.menu[key] || label);
      }
      const buttons = new Map([...menu.querySelectorAll('[data-pro-tab]')]
        .map(button => [button.dataset.proTab, button])
        .filter(([key]) => order.includes(key)));
      const actual = [...buttons.keys()];
      const desired = order.filter(key => buttons.has(key));
      if (desired.some((key, index) => actual[index] !== key)) {
        for (const key of desired) menu.append(buttons.get(key));
      }
    }
    const renderedTab = root.dataset.proSection;
    const originalTitle = Object.values(groups).flat().find(([key]) => key === renderedTab)?.[1];
    const title = renderedTab === tab ? 'Personalização' : saved.menu[renderedTab] || originalTitle;
    if (title) {
      applyLabel(root.querySelector('.proHeaderSection'), renderedTab === tab || saved.menu[renderedTab] ? title : '', null);
      applyLabel(root.querySelector('.proPageTitle h1, .proToolbar h1'), renderedTab === tab || saved.menu[renderedTab] ? title : '', null);
    }
    for (const key of Object.keys(columns)) {
      applyLabel(root.querySelector('[data-kanban="' + key + '"] > header b'), saved.columns[key] || '', null);
    }
    root.querySelectorAll('.proMetrics article').forEach((card, index) => {
      applyLabel(card, saved.metrics[index]?.name || '', 'small');
      paint(card, 'metric', saved.metrics[index]?.color);
      card.classList.toggle('ca-metric-color', Boolean(saved.metrics[index]?.color));
    });
  }

  function labeledInput({kind, key, label, value = '', placeholder = '', limit = 45}) {
    return `<label class="ca-text"><span>${escape(label)}</span><input data-kind="${kind}" data-key="${escape(key)}" maxlength="${limit}" value="${escape(value)}" placeholder="${escape(placeholder)}"></label>`;
  }

  function picker(kind, key, label, color, fallback) {
    return `<label class="ca-color"><span>${escape(label)}</span><input type="color" data-kind="${kind}" data-key="${escape(key)}" aria-label="${escape(label)}" value="${color || fallback}"></label>`;
  }

  function renderFields() {
    if (selected === 'identidade') {
      return Object.entries(identity).map(([key, [label, original]]) =>
        labeledInput({kind:'identity', key, label, value:draft.identity[key], placeholder:original, limit:['first','second'].includes(key) ? 25 : 45})).join('');
    }
    if (selected === 'menus') {
      return Object.entries(groups).map(([group, entries]) => {
        const order = draft.order[group] || entries.map(([key]) => key);
        return `<fieldset><legend>${group}</legend>${order.map((key, index) => {
          const label = entries.find(([id]) => id === key)[1];
          return `<div class="ca-menu-row">${labeledInput({kind:'menu', key, label, value:draft.menu[key], placeholder:label})}
            <button type="button" data-move="-1" data-group="${group}" data-key="${key}" aria-label="Subir ${label}" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" data-move="1" data-group="${group}" data-key="${key}" aria-label="Descer ${label}" ${index === order.length - 1 ? 'disabled' : ''}>↓</button></div>`;
        }).join('')}</fieldset>`;
      }).join('');
    }
    if (selected === 'botoes') {
      const query = search.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return Object.entries(buttons).map(([group, entries]) => {
        const rows = entries.filter(([, label]) => `${group} ${label}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(query));
        if (!rows.length) return '';
        return `<fieldset><legend>${group}</legend>${rows.map(([key,label]) => `<div class="ca-action-row">
          ${labeledInput({kind:'button-name', key, label, placeholder:label, value:draft.buttons[key]?.name})}
          ${picker('button-color', key, 'Cor de ' + label, draft.buttons[key]?.color, draft.colors.accent || defaults.accent)}
          <button type="button" data-clear="buttons" data-key="${escape(key)}" aria-label="Restaurar ${label}">Original</button></div>`).join('')}</fieldset>`;
      }).join('') || '<p>Nenhum botão corresponde à busca.</p>';
    }
    if (selected === 'cards') {
      return `<label class="ca-text"><span>Cantos dos cards</span><select data-kind="radius"><option value="">Original</option>${[['6','Discretos'],['12','Arredondados'],['20','Bem arredondados']].map(([value,label]) =>
        `<option value="${value}" ${draft.radius === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
        <label class="ca-text"><span>Espaçamento dos cards de pedido</span><select data-kind="density"><option value="">Original</option>
        <option value="compacta" ${draft.density === 'compacta' ? 'selected' : ''}>Compacto</option>
        <option value="confortavel" ${draft.density === 'confortavel' ? 'selected' : ''}>Confortável</option></select></label>
        <fieldset><legend>Colunas da tela Pedidos</legend>${Object.entries(columns).map(([key,label]) =>
          labeledInput({kind:'columns', key, label, placeholder:label, value:draft.columns[key]})).join('')}</fieldset>
        <fieldset><legend>Indicadores da tela Caixa</legend>${metricLabels.map((label,key) => `<div class="ca-action-row">
        ${labeledInput({kind:'metric-name', key, label, placeholder:label, value:draft.metrics[key]?.name})}
        ${picker('metric-color', key, 'Cor de ' + label, draft.metrics[key]?.color, draft.colors.panel || defaults.panel)}
        <button type="button" data-clear="metrics" data-key="${key}" aria-label="Restaurar ${label}">Original</button></div>`).join('')}</fieldset>`;
    }
    return `<div class="ca-presets" aria-label="Temas prontos">${[['claro','Caseirão claro'],['azul','Azul'],['verde','Verde'],['grafite','Grafite']].map(([key,label]) =>
      `<button type="button" data-preset="${key}">${label}</button>`).join('')}</div>
      <div class="ca-palette">${Object.entries(colors).map(([key, [label, fallback]]) => `<div>
      ${picker('colors', key, label, draft.colors[key], fallback)}
      <button type="button" data-clear="colors" data-key="${key}" aria-label="Restaurar ${label}">Original</button></div>`).join('')}</div>`;
  }

  function preview() {
    const node = document.querySelector('.ca-preview');
    if (!node || !draft) return;
    for (const [key, color] of Object.entries({...defaults, ...draft.colors})) paint(node, key, color);
    node.dataset.caDensity = draft.density;
    node.style.setProperty('--ca-preview-radius', (draft.radius || '12') + 'px');
    const text = key => draft.identity[key]?.trim() || identity[key][1];
    const chosen = selected === 'botoes' ? document.activeElement?.closest('.ca-action-row')?.querySelector('[data-kind="button-name"]')?.dataset.key : null;
    const manual = buttonList[0].target;
    const example = draft.buttons[chosen || manual];
    paint(node, 'example', example?.color);
    paint(node, 'metric', draft.metrics[0]?.color);
    updateText(node.querySelector('.ca-preview-brand'), text('brand'));
    updateText(node.querySelector('.ca-preview-menu b'), text('menuTitle'));
    updateText(node.querySelector('.ca-preview-owner'), text('first') + ' & ' + text('second'));
    updateText(node.querySelector('.ca-preview-subtitle'), text('subtitle'));
    const menu = node.querySelector('.ca-preview-nav');
    const order = draft.order['Operação'] || groups['Operação'].map(([key]) => key);
    updateText(menu, order.slice(0, 5).map(key => draft.menu[key]?.trim() || groups['Operação'].find(([id]) => key === id)[1]).join(' · '));
    updateText(node.querySelector('.ca-preview-accent'), example?.name?.trim() || buttonList.find(button => button.target === chosen)?.label || 'Novo pedido');
    updateText(node.querySelector('.ca-preview-column-title'), draft.columns.received?.trim() || 'Recebidos');
    updateText(node.querySelector('.ca-preview-metric'), draft.metrics[0]?.name?.trim() || 'Em andamento');
  }

  function draw(box) {
    if (!draft) draft = copy(saved);
    const pages = [['identidade','Identidade'],['menus','Menus'],['cards','Cards'],['botoes','Botões'],['cores','Cores e temas']];
    box.innerHTML = `<section class="ca-settings">
      <header><p>Ajuste o visual da Central ADM, confira a prévia e salve quando gostar.</p></header>
      <nav class="ca-tabs" aria-label="Seções de personalização">${pages.map(([key,label]) =>
        `<button type="button" data-page="${key}" aria-pressed="${selected === key}">${label}</button>`).join('')}</nav>
      <div class="ca-layout"><div class="ca-controls">
        ${selected === 'botoes' ? `<label class="ca-text"><span>Buscar botão pelo nome ou pela área</span><input type="search" id="caSearch" value="${escape(search)}"></label><p class="ca-note">Use Cores e temas para alterar em conjunto os demais botões da Central.</p>` : ''}
        <div id="caFields">${renderFields()}</div>
      </div><aside><h2>Prévia</h2><div class="ca-preview">
        <div class="ca-preview-header"><strong class="ca-preview-brand"></strong><small>Loja aberta</small></div>
        <div class="ca-preview-menu"><b></b><small class="ca-preview-nav"></small></div>
        <div class="ca-preview-main">
          <strong class="ca-preview-subtitle"></strong><div class="ca-preview-column"><b class="ca-preview-column-title"></b><div class="ca-preview-card">
          <b>Pedido de exemplo</b><span class="ca-preview-metric"></span>
          <span class="ca-preview-accent"></span><div class="ca-preview-actions"><span>WhatsApp</span><span>Bluetooth</span></div>
          </div></div><small class="ca-preview-owner"></small>
        </div>
      </div></aside></div>
      <footer class="ca-actions"><button type="button" id="caSave">Salvar alterações</button>
      <button type="button" id="caDiscard">Descartar alterações</button><button type="button" id="caReset">Restaurar padrão</button></footer>
      <p class="ca-note">Estas preferências são salvas neste navegador e aparelho.</p><p id="caMessage" role="status" aria-live="polite"></p>
    </section>`;
    const fields = box.querySelector('#caFields');
    const message = text => { box.querySelector('#caMessage').textContent = text; };
    const redrawFields = () => { fields.innerHTML = renderFields(); preview(); };
    preview();
    box.querySelectorAll('[data-page]').forEach(button => {
      button.onclick = () => {
        selected = button.dataset.page;
        draw(box);
        box.querySelector('[aria-pressed="true"]')?.focus();
      };
    });
    box.querySelector('#caSearch')?.addEventListener('input', event => {
      search = event.target.value;
      redrawFields();
    });
    fields.addEventListener('focusin', preview);
    fields.addEventListener('input', event => {
      const {kind, key} = event.target.dataset;
      const value = event.target.value;
      if (kind === 'radius' || kind === 'density') draft[kind] = value;
      else if (['identity', 'menu', 'colors', 'columns'].includes(kind)) draft[kind][key] = value;
      else if (kind?.includes('-')) {
        const [group, field] = kind.split('-');
        const entries = draft[group === 'button' ? 'buttons' : 'metrics'];
        entries[key] = {...entries[key], [field]:value};
      }
      preview();
      message('Alterações pendentes. Salve para aplicar na Central.');
    });
    fields.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const {key, preset, move, group, clear} = button.dataset;
      if (preset) draft.colors = {...presets[preset]};
      else if (clear) delete draft[clear][key];
      else if (move) {
        const order = draft.order[group] || groups[group].map(([id]) => id);
        const index = order.indexOf(key);
        const next = index + Number(move);
        if (next < 0 || next >= order.length) return;
        [order[index], order[next]] = [order[next], order[index]];
        draft.order[group] = order;
      } else return;
      redrawFields();
      if (move) [...fields.querySelectorAll('button[data-move]')].find(node => node.dataset.key === key && node.dataset.move === move && !node.disabled)?.focus();
      message('Alterações pendentes. Salve para aplicar na Central.');
    });
    box.querySelector('#caSave').onclick = () => {
      const value = sanitize(draft);
      try {
        localStorage.setItem(KEY, JSON.stringify(value));
        saved = value;
        draft = copy(saved);
        apply();
        message('Personalização salva e aplicada neste aparelho.');
      } catch (_) { message('Não foi possível salvar neste navegador.'); }
    };
    box.querySelector('#caDiscard').onclick = () => {
      draft = copy(saved);
      draw(box);
      message('Alterações descartadas.');
    };
    box.querySelector('#caReset').onclick = () => {
      draft = sanitize(null);
      draw(box);
      message('Padrão carregado na prévia. Salve para aplicar na Central.');
    };
  }

  const previousTab = window.renderAdminTab;
  window.renderAdminTab = function (...args) {
    if (adminTab === tab) {
      const box = document.querySelector('#admContent');
      if (box) draw(box);
      return;
    }
    return previousTab.apply(this, args);
  };

  window.caseiraoOpenAppearance = page => {
    if (typeof page === 'string') selected = page;
    adminTab = tab;
    window.renderAdmin();
    document.querySelector('.proPageTitle h1')?.focus();
  };

  let queued = false;
  function refresh() {
    const root = document.querySelector('.proAdmin');
    const nav = root?.querySelector('.proSidebar nav');
    if (nav && !nav.querySelector('[data-ca-open]')) {
      const group = document.createElement('section');
      group.className = 'proNavGroup';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'proNavButton' + (adminTab === tab ? ' active' : '');
      button.dataset.caOpen = '';
      button.innerHTML = '<span aria-hidden="true">◐</span><b>Personalização</b>';
      button.onclick = window.caseiraoOpenAppearance;
      group.append(button);
      nav.append(group);
    }
    apply();
  }

  const previousRender = window.renderAdmin;
  window.renderAdmin = function (...args) {
    if (adminTab !== tab || !admin) draft = null;
    const result = previousRender.apply(this, args);
    refresh();
    return result;
  };

  const modalRoot = document.querySelector('#modalRoot');
  if (modalRoot) {
    new MutationObserver(records => {
      if (queued || !records.some(record => record.addedNodes.length || record.removedNodes.length)) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; refresh(); });
    }).observe(modalRoot, {childList:true, subtree:true});
  }

  window.addEventListener('storage', event => {
    if (event.key !== null && ![KEY, LEGACY_KEY, OWNERS_KEY].includes(event.key)) return;
    saved = load();
    apply();
  });
})();
