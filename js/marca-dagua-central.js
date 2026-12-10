(() => {
  const modalRoot = document.getElementById('modalRoot');
  const template = document.getElementById('caseiraoAdminWatermark');

  function showWatermark() {
    const adminContent = modalRoot.querySelector('#admContent');
    if (!adminContent || adminContent.nextElementSibling?.matches('.caseirao-watermark--central')) {
      return;
    }
    adminContent.after(template.content.cloneNode(true));
  }

  new MutationObserver(showWatermark).observe(modalRoot, {
    childList: true,
    subtree: true
  });
  showWatermark();
})();
