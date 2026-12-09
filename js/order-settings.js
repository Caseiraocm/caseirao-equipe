(() => {
  function mountSettings() {
    const orders = document.querySelector('.proAdmin[data-pro-section="pedidos"]');
    const content = orders?.querySelector('#admContent');
    const support = orders?.querySelector('#proSupport');
    if (!content || !support) return;

    const extraOptions = [...content.querySelectorAll('details > summary')]
      .find(summary => /^mais opções\b/i.test(summary.textContent.trim()) ||
        summary.parentElement.classList.contains('centralPrinterFold'))
      ?.parentElement;
    const alerts = [...content.querySelectorAll('button')]
      .find(button => /alertas\s+(?:ativos|inativos|desativados|ligados|desligados)/i.test(button.textContent));
    if (!extraOptions && !alerts) return;

    let settings = content.querySelector('#caseiraoOrderSettings');
    if (!settings) {
      settings = document.createElement('dialog');
      settings.id = 'caseiraoOrderSettings';
      settings.setAttribute('aria-labelledby', 'caseiraoOrderSettingsTitle');
      settings.style.cssText = 'width:min(34rem,calc(100% - 2rem));max-height:85dvh;overflow:auto;padding:1rem;border:1px solid #ede0cd;border-radius:14px;color:#371c0c;background:#fff3e0';
      settings.innerHTML = `
        <h2 id="caseiraoOrderSettingsTitle">Configurações</h2>
        <form method="dialog"><button type="submit" class="btn">Fechar</button></form>
      `;
      content.append(settings);
    }

    if (alerts && !settings.contains(alerts)) settings.append(alerts);
    if (extraOptions && !settings.contains(extraOptions)) {
      settings.append(extraOptions);
      extraOptions.open = true;
      const summary = extraOptions.querySelector(':scope > summary');
      if (summary) summary.textContent = 'Impressora e outras opções';
    }

    if (support.dataset.orderSettingsMenu) return;

    const menu = document.createElement('dialog');
    menu.setAttribute('aria-label', 'Atendimento');
    menu.style.cssText = 'padding:1rem;border:1px solid #ede0cd;border-radius:14px;color:#371c0c;background:#fff3e0';
    menu.innerHTML = `
      <form method="dialog">
        <button type="submit" class="btn" value="chat">Abrir atendimento</button>
        <button type="submit" class="btn" value="settings">Configurações</button>
        <button type="submit" class="btn" value="close">Fechar</button>
      </form>
    `;
    orders.append(menu);
    support.dataset.orderSettingsMenu = 'true';
    support.setAttribute('aria-haspopup', 'dialog');

    const openChat = support.onclick;
    support.onclick = () => {
      menu.returnValue = '';
      menu.showModal();
    };
    menu.addEventListener('close', () => {
      if (menu.returnValue === 'chat') openChat?.call(support);
      if (menu.returnValue === 'settings') {
        const currentSettings = content.querySelector('#caseiraoOrderSettings');
        currentSettings?.showModal();
      }
    });
  }

  let frame;
  const observer = new MutationObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      mountSettings();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  mountSettings();
})();
