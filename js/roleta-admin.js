(() => {
  const types = {
    percent: 'Desconto em %', fixed: 'Desconto em reais',
    free_delivery: 'Entrega grátis', gift: 'Brinde do cardápio'
  };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const number = value => value === '' ? NaN : Number(value);
  const percent = value => (value / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

  function mount(box, call, products) {
    const panel = document.createElement('section');
    panel.className = 'cb-roulette-admin';
    panel.innerHTML = `<div class="cb-roulette-toolbar"><div><h3>Roleta da Sorte</h3><p data-campaign role="status">Consultando campanha…</p></div>
      <button class="secondary" type="button" data-toggle disabled>Ativar roleta</button>
      <button class="secondary" type="button" data-open disabled>Editar prêmios</button></div>
      <p data-message aria-live="polite"></p><div data-editor hidden></div>`;
    box.prepend(panel);
    const get = selector => panel.querySelector(selector);
    const editor = get('[data-editor]');
    const toggle = get('[data-toggle]');
    const open = get('[data-open]');
    const message = get('[data-message]');
    let config, draft, busy = false;

    const drawStatus = () => {
      get('[data-campaign]').textContent = config.enabled ? 'Ativa no cardápio' : 'Desativada no cardápio';
      toggle.textContent = config.enabled ? 'Desativar roleta' : 'Ativar roleta';
      toggle.disabled = busy;
      open.disabled = busy;
    };

    async function load() {
      try {
        config = await call('roulette_get');
        drawStatus();
        message.textContent = '';
      } catch {
        get('[data-campaign]').textContent = 'A campanha não pôde ser consultada.';
        open.textContent = 'Consultar novamente';
        open.disabled = false;
      }
    }
    toggle.onclick = async () => {
      busy = true;
      drawStatus();
      try {
        const response = await call('roulette_set', {enabled: !config.enabled});
        config.enabled = response.enabled;
        message.textContent = '';
      } catch(error) {
        message.textContent = error.message;
      } finally {
        busy = false;
        drawStatus();
      }
    };
    open.onclick = () => {
      if (!config) { open.textContent = 'Editar prêmios'; return load(); }
      if (!editor.hidden) { editor.hidden = true; open.textContent = 'Editar prêmios'; return; }
      draft = structuredClone(config);
      editor.hidden = false;
      open.textContent = 'Fechar edição';
      render();
    };

    function render() {
      editor.innerHTML = `<div class="cb-roulette-settings">
        <label>Nome da campanha<input data-setting="title" maxlength="40" value="${escape(draft.title)}"></label>
        <label>Validade do prêmio (minutos)<input data-setting="validity_minutes" type="number" min="5" max="1440" value="${escape(draft.validity_minutes)}"></label></div>
        <div data-prizes>${draft.prizes.map(row => prizeMarkup(row, products)).join('')}</div>
        <div class="cb-roulette-toolbar cb-roulette-editor-actions"><button type="button" class="secondary" data-add>Adicionar prêmio</button><button type="button" class="secondary" data-fill>Completar com “Tente na próxima”</button>
        <strong data-total role="status"></strong><button class="primary" type="button" data-save>Salvar roleta</button></div>`;
      const activeTotal = () => draft.prizes.reduce((sum, row) => sum + (row.enabled ? row.chance : 0), 0);
      const showTotal = () => {
        const total = activeTotal();
        get('[data-total]').textContent = `Chances ativas: ${Number.isFinite(total) ? percent(total) : '—'}%`;
        get('[data-total]').dataset.valid = total === 10000 ? 'true' : 'false';
      };
      showTotal();

      editor.querySelectorAll('[data-setting]').forEach(input => {
        input.oninput = () => { draft[input.dataset.setting] = input.type === 'number' ? number(input.value) : input.value; };
      });
      editor.querySelectorAll('[data-prize]').forEach(fieldset => {
        const row = draft.prizes.find(item => item.id === fieldset.dataset.prize);
        fieldset.querySelectorAll('[data-field]').forEach(input => {
          const field = input.dataset.field;
          input.oninput = () => {
            if (field === 'chance') row.chance = Math.round(number(input.value) * 100);
            else if (field === 'enabled') row.enabled = input.checked;
            else if (field === 'value') row.value = number(input.value);
            else row[field] = input.value;
            if (field === 'kind') render();
            else showTotal();
          };
        });
        const remove = fieldset.querySelector('[data-remove-prize]');
        if (remove) remove.onclick = () => {
          draft.prizes = draft.prizes.filter(item => item !== row);
          render();
        };
      });
      get('[data-add]').disabled = draft.prizes.length >= 12;
      get('[data-add]').onclick = () => {
        draft.prizes.push({id: crypto.randomUUID(),kind:'percent',label:'Novo desconto',value:5,chance:0,enabled:true});
        render();
        editor.querySelector('[data-prize]:last-child input').focus();
      };
      get('[data-fill]').onclick = () => {
        const loss = draft.prizes.find(row => row.kind === 'none');
        const remaining = 10000 - activeTotal() + loss.chance;
        if (!Number.isFinite(remaining) || remaining < 1) {
          message.textContent = 'Reduza a soma dos prêmios para deixar uma chance para “Tente na próxima”.';
          return;
        }
        loss.chance = remaining;
        message.textContent = '';
        render();
      };
      get('[data-save]').onclick = async () => {
        const save = get('[data-save]');
        save.disabled = true;
        editor.inert = true;
        open.disabled = true;
        try {
          const revision = draft.revision;
          config = await call('roulette_config_save', {...draft, revision});
          draft = structuredClone(config);
          message.textContent = 'Roleta salva. As regras valem para os próximos giros.';
          drawStatus();
          render();
        } catch(error) {
          message.textContent = error.message;
          save.disabled = false;
        } finally {
          editor.inert = false;
          open.disabled = busy;
        }
      };
    }

    load();
  }

  function prizeMarkup(row, products) {
    const loss = row.kind === 'none';
    const selectType = loss ? '' : `<label>Tipo de prêmio<select data-field="kind">${Object.entries(types).map(([value,label]) => `<option value="${value}" ${row.kind===value?'selected':''}>${label}</option>`).join('')}</select></label>`;
    const value = ['percent','fixed'].includes(row.kind) ? `<label>${row.kind==='percent'?'Desconto (%)':'Desconto (R$)'}<input data-field="value" type="number" min="0.01" step=".01" max="${row.kind==='percent'?100:1000}" value="${escape(Number.isFinite(row.value)?row.value:'')}"></label>` : '';
    const options = products.map(product => `<option value="${escape(product.id)}" ${row.product_id===product.id?'selected':''}>${escape(product.name)}${product.active===false?' (inativo)':''}</option>`).join('');
    const gift = row.kind === 'gift' ? `<label>Produto grátis<select data-field="product_id"><option value="">Escolha o produto</option>${options}</select></label>` : '';
    return `<fieldset data-prize="${escape(row.id)}"><legend>${loss?'Resultado sem prêmio':'Prêmio'}</legend>
      <label>Texto na roleta<input data-field="label" maxlength="42" value="${escape(row.label)}"></label>
      ${selectType}${value}${gift}
      <label>Chance (%)<input data-field="chance" type="number" min="0" max="100" step=".01" value="${Number.isFinite(row.chance)?row.chance/100:''}"></label>
      ${loss?'':`<label class="cb-roulette-check"><input data-field="enabled" type="checkbox" ${row.enabled?'checked':''}>Liberado</label><button class="secondary" type="button" data-remove-prize>Remover</button>`}</fieldset>`;
  }

  window.caseiraoRoletaAdm = { mount };
})();
