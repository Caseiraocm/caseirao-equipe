/* A assinatura continua visível em Loja e expediente. A edição fica em Personalização. */
(() => {
  'use strict';

  const previous = window.renderAdminTab;
  window.renderAdminTab = function (...args) {
    const result = previous.apply(this, args);
    if (adminTab !== 'loja') return result;
    const content = document.querySelector('.proAdmin #admContent');
    if (!content || content.querySelector('.cbOwnerSettings')) return result;
    const card = document.createElement('section');
    card.className = 'cbOwnerSettings';
    card.innerHTML = `<div class="cbOwnerSettingsTop"><div><h2>Assinatura dos proprietários</h2>
      <p>Nomes exibidos na Central.</p></div><button type="button" class="cbOwnerSettingsEdit">Abrir Personalização</button>
      </div><div class="cbOwnerSettingsPreview"><strong data-caseirao-owner-names>ROMÁRIO &amp; JEYCIANE</strong>
      <small>PROPRIETÁRIOS</small></div>`;
    card.querySelector('button').onclick = () => window.caseiraoOpenAppearance('identidade');
    content.prepend(card);
    return result;
  };
})();
