(() => {
  'use strict';
  const entry='cartao_caseirao';
  const simulator=renderAdminTab;
  let selected='';
  const money=value=>fmt(value/100);
  const date=value=>String(value||'').split('-').reverse().join('/');
  const timestamp=value=>value?new Date(value).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'}):'';
  const number=value=>String(value??'').trim().replace(',','.');
  const formatPercent=value=>Number(value).toLocaleString('pt-BR',{maximumFractionDigits:4});
  const readTerms=data=>{
    const rate=number(data.rate), days=Number(data.days);
    if(!/^\d+(?:\.\d{1,4})?$/.test(rate)||Number(rate)<=0||Number(rate)>100||!Number.isInteger(days)||days<1||days>30)return null;
    return {rate:Number(rate),days,rate_per_term:true};
  };
  const codeField=(required=false)=>`<label class="admCardWide">${required?'Novo código de acesso':'Código de acesso (opcional)'}<input class="in" name="access_code" type="password" inputmode="numeric" pattern="[0-9]{8,10}" maxlength="10" autocomplete="new-password" placeholder="8 a 10 dígitos" ${required?'required':''}></label>`;
  const termFields=(days=7,rate='')=>`
    <label>Prazo por compra, em dias<input class="in" name="days" type="number" min="1" max="30" value="${days}" required></label>
    <label>Juros para o prazo escolhido (%)<input class="in" name="rate" inputmode="decimal" value="${esc(rate)}" required></label>
  `;

  const call=(action,payload={})=>api('caseirao-card',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,payload,pin:sessionStorage.getItem('caseirao_admin_pin')||''})
  });
  const profileAddress=charge=>{
    const order=charge.orders||{};
    return [order.address_street,order.address_number,order.address_complement,order.neighborhood_name].filter(Boolean).join(', ');
  };

  const searchKey=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const phoneDigits=value=>String(value??'').replace(/\D/g,'');
  const shortDate=value=>value?new Date(value).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza',day:'2-digit',month:'2-digit'}):'—';
  const requestStatusLabels={pending:'Em análise',approved:'Aprovadas',declined:'Recusadas'};

  function requestDetails(request){
    const cpf=String(request.cpf??'').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
    const fields=[
      ['CPF',cpf],
      ['Endereço residencial',request.address],
      ['Cidade',request.city],
      ['Profissão ou ocupação',request.occupation],
      ['Renda mensal',Number.isInteger(request.monthly_income)?money(request.monthly_income):'']
    ];
    return '<dl>'+fields.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+esc(value||'Sem registro')+'</dd></div>').join('')+'</dl>'
      + `<div class="admCardFacePhoto">
          <button type="button" class="secondary" data-card-photo="${esc(request.id)}">Ver foto do rosto</button>
          <small data-card-photo-status role="status"></small>
        </div>`;
  }

  function noHistoryMessage(request){
    const name=String(request.name||'').trim().split(/\s+/)[0];
    const text=`Oi, ${name}! Sua solicitação do Cartão Caseirão foi recusada por histórico de compras insuficiente. Para a análise, só contam os pedidos concluídos no sistema do Caseirão Burger com o mesmo número de WhatsApp informado na solicitação. Pedidos feitos com outro número não entram nessa contagem. Faça seus próximos pedidos pelo cardápio usando este WhatsApp e tente solicitar o cartão novamente daqui a 30 dias.`;
    const href=customerWhatsAppContactUrl(request.phone,text);
    return href?`<a class="secondary" href="${esc(href)}" target="${customerWhatsAppTarget}" rel="noopener noreferrer">Enviar mensagem de recusa</a>`:'';
  }

  const messageModels={
    pending:{label:'Cartão em análise',fields:['nome'],text:'Oi, {nome}! Recebemos sua solicitação do Cartão Caseirão. Ela está em análise. Assim que tivermos uma resposta, você pode conferir em Meu Cartão Caseirão no cardápio.'},
    approved:{label:'Cartão aprovado',fields:['nome','limite','link'],text:'Oi, {nome}! Seu Cartão Caseirão foi aprovado com limite inicial de {limite}. Aqui está seu link privado de acesso: {link}'},
    welcome:{label:'Boas-vindas',fields:['nome','limite'],text:'Oi, {nome}! Boas-vindas ao Cartão Caseirão. Seu limite é de {limite}. Se tiver dúvidas, é só falar com a gente por aqui.'},
    purchase:{label:'Compra aprovada',fields:['nome','pedido','valor','vencimento'],text:'Oi, {nome}! Sua compra {pedido} no Cartão Caseirão foi aprovada. O valor é de {valor} e você tem até {vencimento} para efetuar o pagamento. Obrigado por pedir no Caseirão Burger!'}
  };

  function messageLink(kind,phone,name,fields,templates,label){
    const text=(templates[kind]||messageModels[kind].text).replace(/\{(\w+)\}/g,(_,key)=>key==='nome'
      ?String(name||'').trim().split(/\s+/)[0]
      :fields[key]??'');
    const href=customerWhatsAppContactUrl(phone,text);
    if(!href)return '';
    return `<a class="secondary" href="${esc(href)}" target="${customerWhatsAppTarget}" rel="noopener noreferrer">${esc(label)}</a>`;
  }

  function setupInvoiceOverview(root){
    const panel=root.querySelector('[data-card-overview]');
    const workspace=root.querySelector('.admCardWorkspace');
    const toggle=root.querySelector('[data-card-invoices]');
    const form=panel.querySelector('form');
    const status=panel.querySelector('[role="status"]');
    const search=panel.querySelector('input[type="search"]');
    const columns=[...panel.querySelectorAll('[data-overview-column]')];
    const mobileButtons=[...panel.querySelectorAll('[data-overview-view]')];
    const cards=[...panel.querySelectorAll('[data-overview-stat]')];
    let result,filter='',mobileView='pending',request=0;
    function showColumn(view){
      mobileView=view;
      columns.forEach(column=>column.classList.toggle('is-current',column.dataset.overviewColumn===view));
      mobileButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.overviewView===view)));
    }
    function render(){
      if(!result)return;
      const {today,pending,received}=result;
      const statusOf=invoice=>invoice.due<today?'late':invoice.due===today?'today':'future';
      const totals={late:0,today:0,future:0,received:0};
      for(const invoice of pending)totals[statusOf(invoice)]+=invoice.amount;
      for(const receipt of received)totals.received+=receipt.amount;
      for(const card of cards){
        const key=card.dataset.overviewStat;
        card.querySelector('strong').textContent=money(totals[key]);
        card.setAttribute('aria-pressed',String(filter===key));
      }
      const query=searchKey(search.value.trim());
      const matches=row=>searchKey(row.name).includes(query);
      const invoiceRows=pending.filter(row=>matches(row)&&(!filter||filter==='received'||statusOf(row)===filter));
      const receiptRows=received.filter(matches);
      const labels={late:'Vencido',today:'Hoje',future:'A vencer'};
      columns[0].querySelector('tbody').innerHTML=invoiceRows.map(row=>{
        const state=statusOf(row);
        return `<tr><th scope="row">${esc(row.name)}</th><td>${esc(date(row.due))}</td><td>${money(row.amount)}</td>
          <td><span class="admCardOverviewBadge is-${state}">${labels[state]}</span></td></tr>`;
      }).join('')||'<tr><td colspan="4">Nenhuma fatura em aberto encontrada.</td></tr>';
      columns[1].querySelector('tbody').innerHTML=receiptRows.map(row=>`<tr>
        <th scope="row">${esc(row.name)}<small>Vencimento: ${row.dues.slice().sort().map(day=>esc(date(day))).join(', ')}</small></th>
        <td>${esc(new Date(row.paidAt).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'}))}<small>${esc(row.method||'')}</small></td><td>${money(row.amount)}</td>
        <td><span class="admCardOverviewBadge is-paid">Pago</span></td></tr>`).join('')
        ||'<tr><td colspan="4">Nenhum pagamento encontrado no período.</td></tr>';
      status.textContent=`${invoiceRows.length} faturas em aberto · ${receiptRows.length} pagamentos recebidos`;
    }
    async function load(){
      const submit=form.querySelector('button');
      const {start,end}=Object.fromEntries(new FormData(form));
      if(start&&end&&start>end){status.textContent='A data inicial deve ser anterior ou igual à data final.';return;}
      const current=++request;
      status.textContent='Consultando faturas e pagamentos…';
      submit.disabled=true;
      try{
        const data=await call('invoice_overview',{start:start||undefined,end:end||undefined});
        if(!root.isConnected||request!==current)return;
        result=data;
        form.elements.start.value=data.start;
        form.elements.end.value=data.end;
        render();
      }catch(error){
        if(root.isConnected&&request===current){
          result=null;
          for(const column of columns)column.querySelector('tbody').replaceChildren();
          for(const card of cards)card.querySelector('strong').textContent='—';
          status.textContent='Falha ao atualizar faturas. '+error.message;
        }
      }finally{if(request===current)submit.disabled=false;}
    }
    toggle.onclick=()=>{
      const opening=panel.hidden;
      panel.hidden=!opening;
      workspace.hidden=opening;
      root.querySelector('[data-daily-panel]').hidden=opening;
      toggle.setAttribute('aria-expanded',String(opening));
      toggle.textContent=opening?'Voltar para clientes':'Faturas';
      if(opening)load();
    };
    form.onsubmit=event=>{event.preventDefault();load();};
    search.oninput=render;
    for(const button of mobileButtons)button.onclick=()=>showColumn(button.dataset.overviewView);
    for(const card of cards)card.onclick=()=>{
      filter=filter===card.dataset.overviewStat?'':card.dataset.overviewStat;
      if(filter)showColumn(filter==='received'?'received':'pending');
      render();
      if(filter&&!matchMedia('(max-width: 850px)').matches){
        columns[filter==='received'?1:0].scrollIntoView({block:'nearest'});
      }
    };
    showColumn(mobileView);
  }

  async function draw(box){
    box.innerHTML=`<section class="admCardCaseirao">
      <div class="admCardActions admCardToolbar">
        <button type="button" class="secondary" data-card-invoices aria-expanded="false" aria-controls="admCardOverview">Faturas</button>
        <button type="button" class="secondary" data-card-requests>Solicitações</button>
        <button type="button" class="secondary" data-card-messages>Mensagens WhatsApp</button>
        <button type="button" class="secondary" data-card-simulator>Simular taxa</button>
        <button type="button" class="primary" data-card-release>+ Liberar cartão</button>
      </div>
      <section class="admCardOverview" id="admCardOverview" data-card-overview hidden>
        <div class="admCardOverviewHead">
          <h2>Faturas do Cartão Caseirão</h2>
          <form aria-label="Período dos pagamentos recebidos">
            <label>Recebidos desde<input type="date" name="start"></label>
            <label>Até<input type="date" name="end"></label>
            <button type="submit">Atualizar</button>
          </form>
        </div>
        <div class="admCardOverviewStats">
          ${[['late','Vencidos'],['today','Vencem hoje'],['future','A vencer'],['received','Recebidos no período']].map(([key,label])=>
            `<button type="button" data-overview-stat="${key}" aria-pressed="false"><span>${label}</span><strong>—</strong></button>`).join('')}
        </div>
        <input type="search" placeholder="Buscar por nome" aria-label="Buscar faturas e pagamentos por nome">
        <div class="admCardOverviewViews" aria-label="Listas de faturas">
          <button type="button" data-overview-view="pending">Vencimentos</button>
          <button type="button" data-overview-view="received">Pagamentos recebidos</button>
        </div>
        <div class="admCardOverviewColumns">
          ${[['pending','Vencimentos','Vencimento','Valor'],['received','Pagamentos recebidos','Pago em','Valor pago']].map(([key,title,day,value])=>`
            <section data-overview-column="${key}">
              <h3 id="overview-${key}">${title}</h3>
              <table aria-labelledby="overview-${key}"><thead><tr><th scope="col">Cliente</th><th scope="col">${day}</th>
                <th scope="col">${value}</th><th scope="col">Situação</th></tr></thead><tbody></tbody></table>
            </section>`).join('')}
        </div>
        <p role="status"></p>
      </section>
      <section class="admCardPanel" data-daily-panel><h2>Liberação de compras de hoje</h2><p>Carregando configuração…</p></section>
      <div class="admCardWorkspace">
        <section class="admCardPanel admCardClients" aria-labelledby="admCardClientsTitle">
          <div class="admCardClientsHead"><h2 id="admCardClientsTitle">Clientes</h2><span data-card-client-count></span></div>
          <input type="search" class="in admCardSearch" aria-label="Buscar por nome ou telefone" placeholder="Buscar por nome ou telefone">
          <div class="admCardClientList" data-card-clients><p role="status">Consultando cartões…</p></div>
        </section>
        <section class="admCardPanel admCardClientDetail" data-card-detail></section>
      </div>
      <dialog class="admCardDialog" data-card-messages-dialog aria-labelledby="admCardMessagesTitle">
        <section class="admCardPanel">
          <div class="admCardDialogHead"><h2 id="admCardMessagesTitle">Mensagens do Cartão Caseirão</h2><button type="button" class="secondary" data-messages-close>Fechar</button></div>
          <form data-messages-form hidden>
            ${Object.entries(messageModels).map(([key,model])=>`
              <label class="admCardWide">${model.label}<textarea class="in" name="${key}" rows="3" maxlength="500" required></textarea>
                <small>Campos disponíveis: ${model.fields.map(field=>'{'+field+'}').join(' · ')}.</small>
              </label>`).join('')}
            <button type="submit" class="primary">Salvar mensagens</button>
          </form>
          <p role="status" data-messages-status></p>
        </section>
      </dialog>
      <dialog class="admCardDialog" data-card-request-dialog aria-labelledby="admCardRequestsTitle">
        <section class="admCardPanel">
          <div class="admCardDialogHead"><h2 id="admCardRequestsTitle">Solicitações de cartão</h2><button type="button" class="secondary" data-requests-close>Fechar</button></div>
          <label class="admCardRequestFilter">Status
            <select class="in" data-requests-filter>
              ${Object.entries(requestStatusLabels).map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('')}
            </select>
          </label>
          <p role="status" data-requests-status></p>
          <div class="admCardRequests" data-requests-list></div>
          <div class="admCardActions">
            <button type="button" class="secondary" data-requests-prev hidden>Anterior</button>
            <button type="button" class="secondary" data-requests-next hidden>Próxima</button>
            <button type="button" class="secondary" data-requests-reload>Atualizar</button>
          </div>
        </section>
      </dialog>
      <dialog class="admCardDialog" data-card-dialog aria-labelledby="admCardReleaseTitle">
        <section class="admCardPanel">
          <div class="admCardDialogHead"><h2 id="admCardReleaseTitle">Liberar cartão</h2><button type="button" class="secondary" data-card-close>Fechar</button></div>
          <div class="admCardApplicationDetails" data-application-details hidden></div>
          <form data-card-approve>
            <label>Nome completo<input class="in" name="name" maxlength="150" required></label>
            <label>WhatsApp com DDD<input class="in" name="phone" type="tel" required></label>
            <label class="admCardWide">Endereço residencial<input class="in" name="address" maxlength="350" placeholder="Rua, número, bairro, cidade e complemento" required></label>
            <label>Limite em reais<input class="in" name="limit" inputmode="decimal" required></label>
            ${termFields()}
            ${codeField()}
            <input type="hidden" name="request_id">
            <p class="admCardWide">A taxa informada vale para o prazo escolhido acima.</p>
            <button class="primary">Liberar cartão</button>
          </form>
          <div data-card-approve-status role="status"></div>
        </section>
      </dialog>
    </section>`;
    const root=box.querySelector('.admCardCaseirao');
    setupInvoiceOverview(root);
    const clients=root.querySelector('[data-card-clients]');
    const search=root.querySelector('.admCardSearch');
    const detail=root.querySelector('[data-card-detail]');
    const toolbar=root.querySelector('.admCardToolbar');
    const clientCount=root.querySelector('[data-card-client-count]');
    const dialog=root.querySelector('[data-card-dialog]');
    const form=root.querySelector('[data-card-approve]');
    const close=dialog.querySelector('[data-card-close]');
    const status=dialog.querySelector('[data-card-approve-status]');
    const applicationDetails=dialog.querySelector('[data-application-details]');
    const approve=form.querySelector('button');
    const release=toolbar.querySelector('[data-card-release]');
    const simulate=toolbar.querySelector('[data-card-simulator]');
    const requestsButton=toolbar.querySelector('[data-card-requests]');
    const requestsDialog=root.querySelector('[data-card-request-dialog]');
    const requestsList=requestsDialog.querySelector('[data-requests-list]');
    const requestsStatus=requestsDialog.querySelector('[data-requests-status]');
    const requestsFilter=requestsDialog.querySelector('[data-requests-filter]');
    const previousPage=requestsDialog.querySelector('[data-requests-prev]');
    const nextPage=requestsDialog.querySelector('[data-requests-next]');
    const reloadRequests=requestsDialog.querySelector('[data-requests-reload]');
    root.addEventListener('click',async event=>{
      const button=event.target.closest('[data-card-photo]');
      if(!button)return;
      const container=button.parentElement;
      const photoStatus=container.querySelector('[data-card-photo-status]');
      const currentPhoto=container.querySelector('img');
      if(currentPhoto){
        currentPhoto.remove();
        button.textContent='Ver foto do rosto';
        return;
      }
      const pin=sessionStorage.getItem('caseirao_admin_pin');
      button.disabled=true;
      photoStatus.textContent='Carregando foto…';
      try{
        const {photo}=await call('request_photo',{id:button.dataset.cardPhoto});
        if(!container.isConnected||!container.closest('dialog')?.open||sessionStorage.getItem('caseirao_admin_pin')!==pin)return;
        if(!photo){
          photoStatus.textContent='Esta solicitação está sem foto.';
          return;
        }
        const image=document.createElement('img');
        image.alt='Foto de rosto enviada na solicitação';
        image.src='data:image/jpeg;base64,'+photo;
        container.append(image);
        photoStatus.textContent='';
        button.textContent='Ocultar foto';
      }catch(error){
        photoStatus.textContent=error.message;
      }finally{button.disabled=false;}
    });
    dialog.addEventListener('close',()=>{if(!dialog.open)applicationDetails.replaceChildren();});
    requestsDialog.addEventListener('close',()=>{
      if(requestsDialog.open)return;
      requestsLoad++;
      requestsList.replaceChildren();
    });
    let requestsPage=0;
    let requestsLoad=0;
    let reviewing=false;
    const messagesDialog=root.querySelector('[data-card-messages-dialog]');
    const messagesForm=messagesDialog.querySelector('[data-messages-form]');
    const messagesStatus=messagesDialog.querySelector('[data-messages-status]');
    const messagesSubmit=messagesForm.querySelector('button');
    let templates={};
    let templatesReady=false;

    async function loadTemplates(){
      const result=await call('message_templates');
      templates=result.templates;
      templatesReady=true;
    }

    toolbar.querySelector('[data-card-messages]').onclick=async()=>{
      messagesForm.hidden=true;
      messagesStatus.textContent='Carregando mensagens…';
      messagesDialog.showModal();
      try{
        await loadTemplates();
        for(const [key,model] of Object.entries(messageModels))messagesForm.elements[key].value=templates[key]||model.text;
        messagesForm.hidden=false;
        messagesStatus.textContent='';
      }catch(error){messagesStatus.textContent=error.message;}
    };
    messagesDialog.querySelector('[data-messages-close]').onclick=()=>messagesDialog.close();
    messagesForm.onsubmit=async event=>{
      event.preventDefault();
      if(messagesSubmit.disabled)return;
      messagesSubmit.disabled=true;
      try{
        const {templates:saved}=await call('save_message_templates',{templates:Object.fromEntries(new FormData(messagesForm))});
        templates=saved;
        messagesStatus.textContent='Mensagens salvas.';
        await loadDetail();
      }catch(error){messagesStatus.textContent=error.message;}
      finally{messagesSubmit.disabled=false;}
    };
    let accounts=[];
    let detailRequest=0;

    simulate.onclick=()=>{
      toolbar.remove();
      simulator();
      const back=document.createElement('button');
      back.type='button';
      back.className='secondary admCardSimulatorBack';
      back.textContent='← Cartões e compras';
      back.onclick=()=>draw(box);
      box.prepend(back);
    };
    release.disabled=true;
    release.onclick=()=>openRelease();

    function openRelease(request){
      form.reset();
      form.hidden=false;
      form.elements.phone.readOnly=Boolean(request);
      form.elements.request_id.value=request?.id||'';
      status.replaceChildren();
      applicationDetails.hidden=!request;
      applicationDetails.innerHTML=request?requestDetails(request):'';
      if(request){
        form.elements.name.value=request.name;
        form.elements.phone.value=request.phone;
        form.elements.address.value=request.address||'';
        form.elements.days.value='10';
      }
      dialog.showModal();
    }

    async function loadRequests(){
      const load=++requestsLoad;
      const filter=requestsFilter.value;
      requestsStatus.textContent='Consultando solicitações…';
      requestsList.replaceChildren();
      previousPage.hidden=nextPage.hidden=true;
      try{
        const [{requests,count}]=await Promise.all([call('requests',{page:requestsPage,status:filter}),loadTemplates().catch(()=>{})]);
        if(!root.isConnected||load!==requestsLoad)return;
        if(!requests.length&&requestsPage>0){
          requestsPage=Math.max(0,Math.ceil(count/30)-1);
          return loadRequests();
        }
        requestsStatus.textContent=count===1?'1 solicitação':count?count+' solicitações':'Nenhuma solicitação com esse status.';
        previousPage.hidden=requestsPage===0;
        nextPage.hidden=(requestsPage+1)*30>=count;
        const pending=filter==='pending';
        requestsList.innerHTML=requests.map(request=>`
          <details class="admCardRequestTile" data-request-id="${esc(request.id)}">
            <summary>
              <span class="admCardRequestName">${esc(request.name)}</span>
              <span class="admCardRequestCount">${esc(request.purchase_history?.purchase_count??'—')}</span>
              <span class="admCardRequestCountLabel">Pedidos concluídos no Caseirão</span>
            </summary>
            <div class="admCardRequestContent">
              <div class="admCardRequestMeta">
                <span>${esc(request.phone)}</span>
                <span>Solicitado em ${esc(timestamp(request.created_at))}</span>
              </div>
              ${request.purchase_history?.purchase_count>0?`<dl class="admCardRequestDates">
                <div><dt>Primeira compra</dt><dd>${esc(timestamp(request.purchase_history.first_purchase))}</dd></div>
                <div><dt>Última compra</dt><dd>${esc(timestamp(request.purchase_history.last_purchase))}</dd></div>
              </dl>`:`<p class="admCardRequestNote">${request.purchase_history?'Sem pedidos concluídos.':'Histórico indisponível no momento.'}</p>`}
              ${pending?`<div class="admCardRequestActions">
                <button type="button" class="primary" data-review="${esc(request.id)}">Liberar cartão</button>
                <button type="button" class="secondary" data-decline="${esc(request.id)}">Recusar</button>
                ${messageLink('pending',request.phone,request.name,{},templates,'Avisar que está em análise')}
              </div>`:''}
              ${filter==='declined'?`<div class="admCardRequestActions">${noHistoryMessage(request)}</div>`:''}
              <details class="admCardApplicationDetails">
                <summary>Dados da solicitação</summary>
                ${requestDetails(request)}
              </details>
            </div>
          </details>`).join('');
        requestsList.querySelectorAll('[data-review]').forEach((button,index)=>{
          button.onclick=()=>{
            if(reviewing||button.disabled)return;
            requestsDialog.close();
            openRelease(requests[index]);
          };
        });
        requestsList.querySelectorAll('[data-decline]').forEach((button,index)=>{
          button.onclick=async()=>{
            const request=requests[index];
            if(reviewing||!window.confirm(`Recusar a solicitação de ${request.name}?`))return;
            reviewing=button.disabled=true;
            try{
              await call('decline_request',{id:request.id});
              requestsPage=0;
              requestsFilter.value='declined';
              await loadRequests();
              const card=Array.from(requestsList.children).find(item=>item.dataset.requestId===request.id);
              if(card){
                card.open=true;
                card.querySelector('.admCardRequestActions a')?.focus();
              }
            }catch(error){requestsStatus.textContent=error.message;}
            finally{reviewing=button.disabled=false;}
          };
        });
      }catch(error){
        if(root.isConnected&&load===requestsLoad)requestsStatus.textContent=error.message;
      }
    }

    requestsButton.onclick=()=>{
      requestsPage=0;
      requestsFilter.value='pending';
      requestsDialog.showModal();
      loadRequests();
    };
    requestsDialog.querySelector('[data-requests-close]').onclick=()=>requestsDialog.close();
    requestsFilter.onchange=()=>{requestsPage=0;loadRequests();};
    reloadRequests.onclick=loadRequests;
    previousPage.onclick=()=>{requestsPage--;loadRequests();};
    nextPage.onclick=()=>{requestsPage++;loadRequests();};
    close.onclick=()=>dialog.close();
    dialog.addEventListener('cancel',event=>{if(approve.disabled)event.preventDefault();});

    function reflectSelection(){
      clients.querySelectorAll('[data-card-client]').forEach(button=>{
        button.setAttribute('aria-pressed',String(button.dataset.cardClient===selected));
      });
    }

    function renderClients(){
      const query=searchKey(search.value.trim());
      const digits=phoneDigits(query);
      const searchesPhone=digits&&/^[+()\d\s.-]+$/.test(query);
      const visible=accounts.filter(account=>searchKey(account.name).includes(query)
        ||(searchesPhone&&phoneDigits(account.phone).includes(digits)));
      clientCount.textContent=visible.length+' '+(visible.length===1?'cliente':'clientes');
      clients.innerHTML=visible.length?visible.map(account=>{
        const initials=String(account.name||'').trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase('pt-BR');
        return `<button type="button" data-card-client="${esc(account.id)}" aria-pressed="${String(account.id)===selected}">
          <span class="admCardAvatar" aria-hidden="true">${esc(initials)}</span>
          <span><b>${esc(account.name)}</b><small>${esc(account.phone||'')}</small></span>
        </button>`;
      }).join(''):`<p>${accounts.length?'Nenhum cliente encontrado.':'Nenhum cartão cadastrado.'}</p>`;
      clients.querySelectorAll('[data-card-client]').forEach(button=>button.onclick=()=>{
        if(selected===button.dataset.cardClient&&detail.querySelector('.admCardIdentity'))return;
        selected=button.dataset.cardClient;
        reflectSelection();
        loadDetail();
        if(matchMedia('(max-width: 690px)').matches)detail.scrollIntoView({block:'start'});
      });
    }

    async function loadDetail(){
      const request=++detailRequest;
      const id=selected,account=accounts.find(item=>String(item.id)===id);
      if(!account){
        detail.innerHTML='<p class="admCardEmpty">Selecione um cliente para consultar o cartão.</p>';
        return;
      }
      detail.innerHTML='<p role="status">Consultando compras…</p>';
      try{
        const [{charges}]=await Promise.all([call('detail',{account:account.id}),templatesReady?null:loadTemplates().catch(()=>{})]);
        if(!detail.isConnected||request!==detailRequest)return;
        renderDetail(detail,account,charges,()=>selected===id?loadDetail():undefined,templates);
      }catch(error){
        if(detail.isConnected&&request===detailRequest)detail.textContent=error.message;
      }
    }

    form.onsubmit=async event=>{
      event.preventDefault();
      if(approve.disabled||form.hidden)return;
      const data=Object.fromEntries(new FormData(form));
      const terms=readTerms(data);
      if(!/^\d+([.,]\d{1,2})?$/.test(data.limit.trim())||!terms){
        status.textContent='Confira o limite, o prazo e os juros para o prazo escolhido.';
        return;
      }
      approve.disabled=close.disabled=true;
      status.textContent='Liberando cartão…';
      try{
        const result=await call('approve',{...data,limit:Math.round(Number(number(data.limit))*100),...terms});
        if(!root.isConnected)return;
        selected=String(result.account.id);
        const existing=accounts.findIndex(account=>String(account.id)===selected);
        if(existing<0)accounts.push(result.account);
        else accounts[existing]=result.account;
        search.value='';
        renderClients();
        form.hidden=true;
        showCode(status,result.token,result.account,templates);
        if(data.access_code){
          const message=document.createElement('p');
          message.textContent='Código de acesso salvo. O cliente entra com o WhatsApp cadastrado e o código escolhido.';
          status.append(message);
        }
        close.disabled=false;
        close.focus();
        loadDetail();
      }catch(error){status.textContent=error.message;}
      finally{approve.disabled=close.disabled=false;}
    };
    search.oninput=renderClients;
    try{
      const result=await call('accounts');
      if(!root.isConnected)return;
      accounts=result.accounts;
      const daily=root.querySelector('[data-daily-panel]');
      async function dailyDraw(){
        try{
          const state=await call('daily_rules');
          const rule=state.rule||{mode:'auto',max_customers:8,allowed:[]};
          daily.innerHTML=`<h2>Liberação de compras de hoje · ${esc(date(state.day))}</h2>
          <p>${state.used.length} clientes já compraram. ${state.rule?'Regra ativa.':'Sem regra salva hoje: compras seguem normalmente.'}</p>
          <form data-daily-form><label>Modo<select class="in" name="mode"><option value="auto">Automático</option><option value="manual">Manual</option><option value="off">Suspender compras</option></select></label>
          <label>Máximo de clientes distintos<input class="in" type="number" name="max" min="0" max="10000" required value="${rule.max_customers}"></label>
          <div data-daily-list style="max-height:260px;overflow:auto;margin:12px 0">${accounts.filter(a=>a.active).map(a=>`<label style="display:flex;gap:10px;align-items:center;padding:8px"><input type="checkbox" name="allowed" value="${esc(a.id)}" ${rule.allowed.includes(a.id)?'checked':''}>${esc(a.name)} ${state.used.includes(a.id)?' · Já comprou':''}</label>`).join('')}</div>
          <button class="primary" type="submit">Salvar liberação de hoje</button><p role="status" data-daily-status></p></form>`;
          const form=daily.querySelector('form');form.elements.mode.value=rule.mode;
          const sync=()=>{daily.querySelector('[data-daily-list]').hidden=form.elements.mode.value!=='manual';};form.elements.mode.onchange=sync;sync();
          form.onsubmit=async e=>{e.preventDefault();const status=daily.querySelector('[data-daily-status]');const btn=form.querySelector('button');btn.disabled=true;try{await call('save_daily_rules',{mode:form.elements.mode.value,max_customers:Number(form.elements.max.value),allowed:[...form.querySelectorAll('input[name=allowed]:checked')].map(x=>x.value)});await dailyDraw();daily.querySelector('[data-daily-status]').textContent='Configuração salva.';}catch(err){status.textContent=err.message;}finally{btn.disabled=false;}};
        }catch(err){daily.textContent='Não foi possível consultar a liberação diária: '+err.message;}
      }
      dailyDraw();

      selected=String((accounts.find(account=>String(account.id)===selected)||accounts[0])?.id??'');
      release.disabled=false;
      renderClients();
      await loadDetail();
    }catch(error){
      if(root.isConnected)clients.textContent=error.message;
    }
  }

  function showCode(container,token,account,templates){
    const link='https://caseiraopedidos.api.br/#cartao-caseirao='+token;
    const label=document.createElement('label');label.textContent='Link privado. Entregue apenas ao titular.';
    const input=document.createElement('input');input.className='in';input.readOnly=true;input.value=link;
    const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Copiar link privado';
    button.onclick=async()=>{
      input.select();
      try{await navigator.clipboard.writeText(link);button.textContent='Link copiado';}
      catch{button.textContent='Copie o link selecionado';}
    };
    label.append(input);container.replaceChildren(label,button);
    if(account){
      const fields={limite:money(account.credit_limit),link};
      container.insertAdjacentHTML('beforeend',messageLink('approved',account.phone,account.name,fields,templates,'Avisar aprovação no WhatsApp'));
    }
  }

  function renderDetail(detail,account,charges,refresh,templates){
    const active=charges.filter(c=>!c.cancelled_at&&!c.payment_id);
    const balance=active.reduce((sum,c)=>sum+c.principal+c.interest,0);
    const invoiceAmounts=new Map();
    for(const charge of active){
      const amount=(invoiceAmounts.get(charge.due_date)||0)+charge.principal+charge.interest;
      invoiceAmounts.set(charge.due_date,amount);
    }
    const invoices=[...invoiceAmounts.keys()].sort();
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const recent=[...charges].sort((first,second)=>String(second.purchased_at||'').localeCompare(String(first.purchased_at||'')));
    detail.innerHTML=`
      <header class="admCardIdentity">
        <h2>${esc(account.name)}</h2>
        <div class="admCardIdentityState">
          <span class="admCardBadge ${account.active?'is-active':'is-closed'}">${account.active?'Cartão ativo':'Cartão bloqueado'}</span>
          ${invoices.some(day=>day<today)?'<span class="admCardBadge is-overdue">Fatura vencida</span>':''}
        </div>
      </header>
      <dl class="admCardSummary admCardBalances">
        <div><dt>Limite disponível</dt><dd>${money(Math.max(0,account.credit_limit-balance))}</dd></div>
        <div><dt>Em aberto no vencimento</dt><dd>${money(balance)}</dd></div>
        <div><dt>Limite total</dt><dd>${money(account.credit_limit)}</dd></div>
      </dl>
      ${account.active?`<div class="admCardActions">${messageLink('welcome',account.phone,account.name,{limite:money(account.credit_limit)},templates,'Enviar boas-vindas')}</div>`:''}
      <section class="admCardInvoices">
        <h3>Faturas em aberto</h3>
        <div class="admCardInvoiceList">${invoices.map(due=>`
          <button type="button" class="secondary" data-card-invoice="${esc(due)}">
            <span><span class="admCardInvoiceStatus ${due<today?'is-overdue':''}">${due<today?'Vencida':'Vencimento'}</span><b>${esc(date(due))}</b></span>
            <strong>${money(invoiceAmounts.get(due))}</strong>
          </button>`).join('')||'<p>Nenhuma fatura em aberto.</p>'}</div>
        <div data-card-settlement></div>
      </section>
      <section class="admCardPurchases">
        <h3>Compras recentes</h3>
        <div class="admCardTable"><table>
          <thead><tr><th scope="col">Pedido</th><th scope="col">Data</th><th scope="col">Valor</th><th scope="col">Situação</th></tr></thead>
          <tbody>${recent.map(charge=>{
            const state=charge.cancelled_at?'Estornado':charge.payment_id?'Pago':charge.due_date<today?'Vencido':'Em aberto';
            const tone=charge.cancelled_at?'is-closed':charge.payment_id?'is-active':charge.due_date<today?'is-overdue':'is-open';
            const confirmation=!charge.cancelled_at&&!charge.payment_id&&charge.orders?.status!=='cancelado'&&charge.due_date>=today
              ?messageLink('purchase',account.phone,account.name,{
                pedido:'#'+charge.order_number,valor:money(charge.principal+charge.interest),vencimento:date(charge.due_date).replaceAll('-', '/')
              },templates,'Avisar compra aprovada')
              :'';
            return `<tr><td><details class="admCardPurchaseInfo"><summary>#${esc(charge.order_number)}</summary>
              <small>${esc(timestamp(charge.purchased_at))}</small>
              <small>Vencimento ${esc(date(charge.due_date))}</small>
              <small>${esc(profileAddress(charge)||'Retirada ou consumo local')}</small>
              ${charge.payment_id?`<small>${esc(charge.caseirao_card_payments?.method||'')} ${esc(timestamp(charge.caseirao_card_payments?.paid_at))}</small>`:''}
              </details></td><td>${esc(shortDate(charge.purchased_at))}</td>
              <td class="admCardAmount">${money(charge.principal+charge.interest)}${charge.interest?`<small>${money(charge.interest)} de acréscimo</small>`:''}</td>
              <td><span class="admCardBadge ${tone}">${state}</span>${confirmation?`<div class="admCardPurchaseAction">${confirmation}</div>`:''}</td></tr>`;
          }).join('')||'<tr><td colspan="4">Nenhuma compra registrada.</td></tr>'}</tbody>
        </table></div>
      </section>
      <details class="admCardPanel admCardAccountSettings">
        <summary>Gerenciar cartão</summary>
        <dl class="admCardSummary">
          <div><dt>WhatsApp</dt><dd>${esc(account.phone)}</dd></div>
          <div><dt>Endereço residencial</dt><dd>${esc(account.address)}</dd></div>
          <div><dt>Prazo atual</dt><dd>${account.term_days} dias por compra</dd></div>
          <div><dt>Juros atuais</dt><dd>${formatPercent(account.rate)}% ${account.rate_per_term?'no prazo acima':'por 30 dias, proporcional ao prazo'}</dd></div>
        </dl>
        <div class="admCardActions"><button type="button" class="secondary" data-card-toggle>${account.active?'Bloquear novas compras':'Reativar compras'}</button>
          <button type="button" class="secondary" data-card-code>Gerar novo link privado</button></div>
        <div data-card-feedback role="status"></div>
        <h3>Código de acesso do cliente</h3>
        <form data-card-access-code>
          ${codeField(true)}
          <p class="admCardWide">Informe ao cliente o código escolhido. Ele vai usar o mesmo WhatsApp cadastrado neste cartão.</p>
          <button class="primary">Salvar código</button>
          <p class="admCardWide" role="status"></p>
        </form>
        <h3>Editar prazo e juros reais</h3>
        <form data-card-terms>
          ${termFields(account.term_days,account.rate_per_term?formatPercent(account.rate):'')}
          <p class="admCardWide">O prazo e os juros salvos valem para as próximas compras.</p>
          <button class="primary">Salvar prazo e juros</button>
          <p class="admCardWide" role="status"></p>
        </form>
      </details>`;
    const feedback=detail.querySelector('[data-card-feedback]');
    const codeForm=detail.querySelector('[data-card-access-code]');
    if(codeForm)codeForm.onsubmit=async event=>{
      event.preventDefault();
      const input=codeForm.elements.namedItem('access_code');
      const button=codeForm.querySelector('button');
      const status=codeForm.querySelector('[role="status"]');
      if(button.disabled)return;
      if(!/^[0-9]{8,10}$/.test(input.value)){
        status.textContent='Informe um código de 8 a 10 dígitos.';
        return;
      }
      button.disabled=true;
      input.disabled=true;
      status.textContent='Salvando código…';
      try{
        await call('set_access_code',{account:account.id,access_code:input.value});
        input.value='';
        status.textContent='Código salvo. Passe o novo código ao cliente.';
      }catch(error){status.textContent=error.message;}
      finally{button.disabled=false;input.disabled=false;}
    };
    const termsForm=detail.querySelector('[data-card-terms]');
    termsForm.onsubmit=async event=>{
      event.preventDefault();
      const terms=readTerms(Object.fromEntries(new FormData(termsForm)));
      const status=termsForm.querySelector('[role="status"]');
      if(!terms){status.textContent='Informe o prazo de 1 a 30 dias e a taxa para esse prazo.';return;}
      const button=termsForm.querySelector('button');
      button.disabled=true;
      try{
        const result=await call('update_terms',{account:account.id,...terms});
        Object.assign(account,result.account);
        if(detail.isConnected&&detail.contains(termsForm)){
          renderDetail(detail,account,charges,refresh,templates);
          detail.querySelector('.admCardAccountSettings').open=true;
          detail.querySelector('[data-card-terms] [role="status"]').textContent='Prazo e juros salvos para as próximas compras.';
        }
      }catch(error){status.textContent=error.message;}
      finally{button.disabled=false;}
    };
    const toggle=detail.querySelector('[data-card-toggle]');
    toggle.onclick=async()=>{
      toggle.disabled=true;
      try{const result=await call('toggle',{account:account.id,active:!account.active});Object.assign(account,result.account);await refresh();}
      catch(error){feedback.textContent=error.message;toggle.disabled=false;}
    };
    const reset=detail.querySelector('[data-card-code]');
    reset.onclick=async()=>{
      if(!confirm('Gerar um novo link? O link anterior e o código personalizado deste cliente serão invalidados.'))return;
      reset.disabled=true;
      try{const result=await call('reset_code',{account:account.id});showCode(feedback,result.token);}
      catch(error){feedback.textContent=error.message;}
      finally{reset.disabled=false;}
    };
    const settlement=detail.querySelector('[data-card-settlement]');
    detail.querySelectorAll('[data-card-invoice]').forEach(button=>button.onclick=()=>openInvoice(settlement,account,button.dataset.cardInvoice,today,refresh));
  }

  async function openInvoice(box,client,due,today,refresh){
    box.textContent='Conferindo o total da fatura…';
    try{
      const account=client.id;
      const invoice=await call('invoice',{account,due});
      if(!box.isConnected)return;
      const canSettle=invoice.ready&&invoice.amount>0&&!invoice.pix_state;
      const notice=invoice.pix_state==='review'?'Pix em conferência. Consulte a transação no Mercado Pago.':
        invoice.pix_state==='pending'?'Aguardando o Pix online desta fatura.':
        invoice.ready?'Registre depois de conferir o recebimento integral.':'Finalize as comandas desta fatura antes de dar baixa.';
      box.innerHTML=`<form class="admCardPanel" data-card-settle>
      <p><b>Fatura de ${date(due)} · ${money(invoice.amount)}</b></p>
      <label>Como recebeu<select class="in" name="method"><option>Dinheiro</option><option>Débito</option><option>Crédito</option><option>Pix</option></select></label>
      <button class="primary" ${canSettle?'':'disabled'}>Confirmar recebimento</button>
      <p role="status">${notice}</p></form>`;
      if(invoice.ready&&invoice.amount>0&&due<=today&&invoice.pix_state!=='review'){
        const phone=phoneDigits(client.phone);
        if(/^\d{10,11}$/.test(phone)){
          const reminder=document.createElement('a');
          reminder.className='secondary';
          reminder.textContent='Cobrar pelo WhatsApp';
          reminder.target='_blank';
          reminder.rel='noopener noreferrer';
          const name=String(client.name||'').trim().split(/\s+/)[0];
          const timing=due===today?'vence hoje, '+date(due):'venceu em '+date(due);
          const link='https://caseiraopedidos.api.br/#fatura-caseirao='+due;
          const text=`Oi, ${name}! Tudo bem? 😊 Aqui é da equipe do Caseirão Burger. Sua fatura do *Cartão Caseirão* ${timing} e o valor em aberto é de *${money(invoice.amount)}*.

Para pagar por Pix, acesse seu cartão neste link e toque em *Pagar com Pix*:
${link}

Se já pagou, pode responder por aqui para a gente conferir. Obrigado! 🍔`;
          reminder.href='https://wa.me/55'+phone+'?text='+encodeURIComponent(text);
          box.prepend(reminder);
        }
      }
      const form=box.querySelector('form');
      const request=crypto.randomUUID();
      form.onsubmit=async event=>{
        event.preventDefault();
        if(!canSettle)return;
        const method=form.elements.namedItem('method').value;
        if(!confirm(`Você já recebeu ${money(invoice.amount)} via ${method}?`))return;
        const button=form.querySelector('button');
        button.disabled=true;
        try{await call('settle',{account,due,method,amount:invoice.amount,request});await refresh();}
        catch(error){form.querySelector('[role="status"]').textContent=error.message;button.disabled=false;}
      };
    }catch(error){box.textContent=error.message;}
  }

  window.renderCaseiraoCardAdmin=draw;

  renderAdminTab=function(...args){
    if(adminTab!==entry)return simulator.apply(this,args);
    const box=document.querySelector('#admContent');
    if(box)draw(box);
  };
})();

