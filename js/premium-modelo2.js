/* Modelo 2: usa os pedidos e as rotinas originais de impressão e WhatsApp. */
(()=>{
  'use strict';
  let queued=false;
  const printing=new Set();
  // Keep all legacy order-print callers on the existing ESC/POS Bluetooth path.
  async function printBluetooth(id,sourceOrders=null){
    if(printing.has(String(id)))return false;
    printing.add(String(id));
    try{
      return await printOrderBluetooth(id,sourceOrders);
    }catch(error){
      const message=String(error?.message||error);
      if(!/cancelled|canceled|chooser/i.test(message))alert(message);
      return false;
    }finally{printing.delete(String(id))}
  }
  printOrderBrowser=printBluetooth;
  const tones={novo:'received',confirmado:'received',preparando:'preparing',pronto:'ready',em_rota:'route',entregue:'finished',cancelado:'cancelled'};
  function enhance(){
    queued=false;
    document.querySelectorAll('details.orderDetailed').forEach(card=>{
      const id=card.querySelector('[data-oid]')?.dataset.oid||card.querySelector('[data-btprint]')?.dataset.btprint||card.querySelector('[data-webprint]')?.dataset.webprint;
      const order=(admin?.orders||[]).find(o=>String(o.id)===String(id));
      if(!order)return;
      const tone=tones[order.status]||'received';
      if(card.dataset.premiumTone!==tone)card.dataset.premiumTone=tone;
      const summary=card.querySelector(':scope > summary');
      if(!summary)return;
      if(!summary.querySelector('.premiumCardHead')){
        const head=document.createElement('div');head.className='premiumCardHead';
        const number=summary.querySelector('.orderNumber'),badge=summary.querySelector('.statusBadge');
        if(number)head.append(number);
        if(badge)head.append(badge);
        summary.prepend(head);
      }
      if(summary.querySelector('.premiumQuick'))return;
      const quick=document.createElement('span');quick.className='premiumQuick';
      const url=customerWhatsAppUrl(order);
      const wa=document.createElement(url?'a':'button');wa.className='premiumWhatsApp';
      wa.textContent='☏ WhatsApp';
      if(url){wa.dataset.whatsappRouteOrder=customerWhatsAppRouteOrder(order);wa.href=url;wa.target=customerWhatsAppTarget;wa.rel='noopener';wa.setAttribute('aria-label',`WhatsApp do cliente do pedido ${order.order_number}`)}
      else {wa.type='button';wa.disabled=true;wa.title='Cliente sem telefone válido';wa.textContent='Sem telefone'}
      // Move o próprio botão de impressão do rodapé, preservando seu comando.
      const originalPrint=card.querySelector('.printActions [data-btprint]');
      const print=originalPrint||document.createElement('button');print.type='button';print.classList.add('premiumPrint');print.textContent='Bluetooth';
      print.setAttribute('aria-label',`Imprimir pedido ${order.order_number} via Bluetooth`);
      print.title='Imprimir comanda por Bluetooth';
      if(!originalPrint){
        print.dataset.btprint=order.id;
        print.onclick=()=>printBluetooth(order.id);
      }
      print.addEventListener('click',event=>{event.preventDefault();event.stopPropagation()});
      wa.addEventListener('click',event=>event.stopPropagation());
      quick.append(wa,print);summary.append(quick);
      card.querySelectorAll('.printActions [data-webprint]').forEach(button=>button.remove());
      card.querySelectorAll('.printActions').forEach(actions=>{if(!actions.children.length)actions.remove()});
    });
    document.querySelectorAll('.printActions').forEach(actions=>{
      const legacy=actions.querySelector('[data-webprint]');
      const bluetooth=actions.querySelector('[data-btprint]');
      if(legacy&&bluetooth)legacy.remove();
      const button=bluetooth||legacy;
      if(button&&button.textContent!=='Bluetooth')button.textContent='Bluetooth';
    });
    document.querySelectorAll('.teamLogo,.admLoginBrand').forEach(logo=>{
      if(!logo.querySelector('img'))logo.innerHTML='<img src="./assets/logo-caseirao.jpg" alt="O Caseirão Burger">';
    });
    const login=document.querySelector('.sheet.admLoginPremium:has(#adminPin)');
    if(login&&!login.querySelector('.entryHeader')){
      const header=document.createElement('header');
      header.className='entryHeader';
      header.innerHTML='<span class="entryBrand"><img src="./assets/logo-caseirao.jpg" alt="" width="48" height="48"/>Caseirão Burger</span>';
      const back=login.querySelector('[data-smart-back]')||document.createElement('button');
      if(!back.isConnected)back.addEventListener('click',()=>closeModal());
      back.type='button';
      back.className='entryBack';
      back.textContent='← Voltar aos acessos';
      header.append(back);
      login.querySelector('.modalNav')?.remove();
      login.prepend(header);
      const intro=login.querySelector('.admLoginIntro');
      intro.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg><h1>Central Administrativa</h1><p>Digite seu PIN para entrar.</p>';
      login.classList.add('entryLogin');
    }
    document.querySelectorAll('.packOrder,.kitchenCard,.deliveryCard').forEach(card=>{
      if(!card.classList.contains('premiumPanelCard'))card.classList.add('premiumPanelCard');
    });
  }
  new MutationObserver(records=>{
    if(queued||!records.some(r=>r.addedNodes.length))return;
    queued=true;requestAnimationFrame(enhance);
  }).observe(document.body,{childList:true,subtree:true});
  enhance();
})();
