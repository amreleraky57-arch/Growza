/* Administration credentials stay in this closure; no browser storage or token URLs. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const leadStatus = { new: 'جديد', contacted: 'تم التواصل', qualified: 'مؤهّل', won: 'مكتسب', lost: 'مغلق دون اتفاق' };
  const eventTypes = { 'lead.created': 'طلب جديد', 'lead.updated': 'تحديث طلب', 'lead.converted': 'تحويل طلب إلى عميل', 'client.created': 'عميل جديد', 'client.updated': 'تحديث عميل', 'payment.paid': 'سداد تم التحقق منه' };
  let token = '';
  let sessionRevision = 0;
  let authenticated = false;
  let selectedLead = null;
  let paymentRequestId = crypto.randomUUID();
  let selectedClientId = null;
  let leadSelection = 0;
  let clientSelection = 0;
  const controllers = new Set();
  const listState = () => ({ items: [], total: 0, offset: 0, limit: 20, sequence: 0 });
  const lists = { leads: listState(), clients: listState(), events: listState() };

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined && text !== null) element.textContent = String(text);
    if (className) element.className = className;
    return element;
  }
  function date(value) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short', calendar: 'gregory', timeZone: 'Africa/Cairo' }).format(parsed);
  }
  function notify(message, kind = '') {
    if (!authenticated) return;
    $('admin-status').textContent = message;
    $('admin-status').className = `admin-status${kind ? ` is-${kind}` : ''}`;
  }
  function handleError(error) {
    if (error.code !== 'SESSION_CLOSED') notify(error.message || 'تعذر إتمام العملية. أعد المحاولة.', 'error');
  }
  function clearSession(reason = '') {
    token = '';
    authenticated = false;
    sessionRevision++;
    controllers.forEach(controller => controller.abort());
    controllers.clear();
    selectedLead = null; selectedClientId = null; $('payment-list').replaceChildren(); $('payment-readiness').textContent=''; paymentRequestId=crypto.randomUUID(); leadSelection++; clientSelection++;
    Object.keys(lists).forEach(key => { lists[key] = listState(); $(`${key}-table`).replaceChildren(); $(`${key}-table`).removeAttribute('aria-busy'); $(`${key}-page`).textContent = ''; $(`${key}-prev`).disabled = true; $(`${key}-next`).disabled = true; });
    ['stat-leads', 'stat-clients', 'stat-events'].forEach(id => { $(id).textContent = '—'; });
    ['lead-fields', 'lead-message', 'lead-detail-title', 'lead-client-state', 'leads-count', 'clients-count', 'admin-status', 'erp-mode'].forEach(id => $(id).replaceChildren());
    ['login-form', 'lead-update', 'client-form', 'lead-filter', 'client-filter', 'payment-form'].forEach(id => $(id).reset());
    document.querySelectorAll('input, textarea, select').forEach(field => { field.setCustomValidity(''); field.removeAttribute('aria-invalid'); });
    $('lead-detail').hidden = true; $('client-detail').hidden = true;
    $('dashboard').hidden = true; $('logout').hidden = true; $('login-panel').hidden = false;
    $('login-status').textContent = reason;
  }
  async function api(path, { method = 'GET', body } = {}) {
    if (!token) throw Object.assign(new Error('أعد تسجيل الدخول.'), { code: 'SESSION_CLOSED' });
    const revision = sessionRevision;
    const controller = new AbortController();
    controllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), path.startsWith('/payments') ? 28000 : 10000);
    try {
      const response = await fetch(`/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, credentials: 'same-origin', cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
      if (revision !== sessionRevision) throw Object.assign(new Error('انتهت الجلسة.'), { code: 'SESSION_CLOSED' });
      let result;
      try { result = await response.json(); } catch { throw new Error('تعذر قراءة استجابة الخادم. أعد المحاولة.'); }
      if (revision !== sessionRevision) throw Object.assign(new Error('انتهت الجلسة.'), { code: 'SESSION_CLOSED' });
      if (response.status === 401) {
        clearSession('مفتاح الإدارة غير صحيح أو انتهت الجلسة. أدخل المفتاح مجددًا.');
        throw Object.assign(new Error('أعد تسجيل الدخول.'), { code: 'SESSION_CLOSED' });
      }
      if (!response.ok) throw Object.assign(new Error(result.error?.message || 'تعذر إتمام العملية.'), { code: result.error?.code, fields: result.error?.fields });
      if (!Object.hasOwn(result, 'data')) throw new Error('استجابة غير مكتملة من الخادم.');
      return result;
    } catch (error) {
      if (revision !== sessionRevision) throw Object.assign(new Error('انتهت الجلسة.'), { code: 'SESSION_CLOSED' });
      if (error.name === 'AbortError') throw new Error('انتهت مهلة الانتظار. أعد المحاولة.');
      if (error instanceof TypeError) throw new Error('تعذر الاتصال بالخادم. تحقق من تشغيل الخدمة.');
      throw error;
    } finally { clearTimeout(timeout); controllers.delete(controller); }
  }
  async function busy(target, action) {
    const controls = target.matches('button') ? [target] : [...target.querySelectorAll('button, input, select, textarea')];
    const states = controls.map(control => [control, control.disabled]);
    controls.forEach(control => { control.disabled = true; }); target.setAttribute('aria-busy', 'true');
    try { return await action(); } finally { states.forEach(([control, disabled]) => { control.disabled = disabled; }); target.removeAttribute('aria-busy'); }
  }
  function applyErrors(form, error) {
    let first;
    Object.entries(error.fields || {}).forEach(([key, value]) => {
      const field = form.elements.namedItem(key);
      if (!field) return;
      field.setCustomValidity(Array.isArray(value) ? value.join(' ') : String(value)); field.setAttribute('aria-invalid', 'true');
      if (!first) first = field;
    });
    first?.reportValidity(); handleError(error);
  }
  document.querySelectorAll('input, textarea, select').forEach(field => {
    const clear = () => { field.setCustomValidity(''); field.removeAttribute('aria-invalid'); };
    field.addEventListener('input', clear); field.addEventListener('change', clear);
  });
  function emptyRow(target, columns, message) { const row = node('tr'); const cell = node('td', message, 'empty-row'); cell.colSpan = columns; row.append(cell); target.replaceChildren(row); }
  function statusPill(value, labels = leadStatus) { return node('span', labels[value] || value || '—', `status-pill status-${Object.hasOwn(labels, value) ? value : 'other'}`); }
  function actionButton(label, action, accessible) { const button = node('button', label, 'row-action'); button.type = 'button'; if (accessible) button.setAttribute('aria-label', accessible); button.addEventListener('click', action); return button; }
  function cell(value) { return node('td', value ?? ''); }
  function pagination(kind) {
    const list = lists[kind];
    const start = list.total ? list.offset + 1 : 0;
    $(`${kind}-page`).textContent = `${start}–${Math.min(list.offset + list.limit, list.total)} من ${list.total}`;
    $(`${kind}-prev`).disabled = list.offset === 0;
    $(`${kind}-next`).disabled = list.offset + list.limit >= list.total;
  }
  function renderLeads() {
    const tbody = $('leads-table'); tbody.replaceChildren();
    if (!lists.leads.items.length) emptyRow(tbody, 6, 'لا توجد طلبات مطابقة حاليًا.');
    lists.leads.items.forEach(lead => {
      const row = node('tr'); const statusCell = cell(); statusCell.append(statusPill(lead.status)); const action = cell();
      action.append(actionButton('التفاصيل', () => openLead(lead.id), `تفاصيل الطلب ${lead.reference}`));
      row.append(cell(lead.reference), cell(lead.name), cell(lead.service), statusCell, cell(date(lead.created_at)), action); tbody.append(row);
    });
    $('leads-count').textContent = `${lists.leads.total} طلب ضمن النتائج`; pagination('leads');
  }
  function renderClients() {
    const tbody = $('clients-table'); tbody.replaceChildren();
    if (!lists.clients.items.length) emptyRow(tbody, 5, 'لا توجد سجلات عملاء مطابقة حاليًا.');
    lists.clients.items.forEach(client => {
      const row = node('tr'); const email = cell(client.email); email.dir = 'ltr'; const action = cell();
      action.append(actionButton('عرض وتعديل', () => openClient(client.id), `عرض وتعديل العميل ${client.name}`));
      row.append(cell(client.name), email, cell(client.business || '—'), cell(date(client.created_at)), action); tbody.append(row);
    });
    $('clients-count').textContent = `${lists.clients.total} عميل ضمن النتائج`; pagination('clients');
  }
  function renderEvents() {
    const tbody = $('events-table'); tbody.replaceChildren();
    if (!lists.events.items.length) emptyRow(tbody, 4, 'لا توجد أحداث مسجلة حاليًا.');
    lists.events.items.forEach(event => {
      const row = node('tr'); const id = cell(event.entity_id); id.dir = 'ltr';
      row.append(cell(eventTypes[event.type] || event.type), id, cell(event.status === 'pending' ? 'بانتظار الربط' : event.status === 'acknowledged' ? 'تم الإقرار' : event.status), cell(date(event.created_at))); tbody.append(row);
    }); pagination('events');
  }
  async function loadList(kind) {
    const list = lists[kind]; const sequence = ++list.sequence;
    const params = new URLSearchParams({ limit: String(list.limit), offset: String(list.offset) });
    if (kind === 'leads') { if ($('lead-search').value.trim()) params.set('q', $('lead-search').value.trim()); if ($('lead-status-filter').value) params.set('status', $('lead-status-filter').value); }
    if (kind === 'clients' && $('client-search').value.trim()) params.set('q', $('client-search').value.trim());
    const path = kind === 'events' ? '/integrations/erp/events' : `/${kind}`;
    $(`${kind}-table`).setAttribute('aria-busy', 'true');
    try {
      const result = await api(`${path}?${params}`);
      if (sequence !== lists[kind].sequence) return false;
      if (!Array.isArray(result.data)) throw new Error('تعذر قراءة قائمة البيانات.');
      Object.assign(list, { items: result.data, total: result.meta?.total ?? result.data.length, limit: result.meta?.limit ?? list.limit, offset: result.meta?.offset ?? list.offset });
      if (kind === 'leads') { renderLeads(); if (!params.has('q') && !params.has('status')) $('stat-leads').textContent = String(list.total); }
      if (kind === 'clients') { renderClients(); if (!params.has('q')) $('stat-clients').textContent = String(list.total); }
      if (kind === 'events') renderEvents();
      return true;
    } catch (error) { handleError(error); return false; } finally { if (sequence === lists[kind].sequence) $(`${kind}-table`).removeAttribute('aria-busy'); }
  }
  async function loadErpStatus() {
    try {
      const result = await api('/integrations/erp/status');
      $('erp-mode').textContent = result.data.mode === 'not_connected' ? 'غير متصل بنظام ERP' : 'حالة الاتصال تحتاج مراجعة';
      $('stat-events').textContent = String(result.data.pending_events ?? 0);
      return true;
    } catch (error) { handleError(error); return false; }
  }
  async function refreshTotals() {
    try {
      const [leads, clients] = await Promise.all([api('/leads?limit=1'), api('/clients?limit=1')]);
      $('stat-leads').textContent = String(leads.meta?.total ?? 0); $('stat-clients').textContent = String(clients.meta?.total ?? 0);
    } catch (error) { handleError(error); }
  }
  function setPane(kind) {
    document.querySelectorAll('[data-tab]').forEach(button => { const active = button.dataset.tab === kind; button.classList.toggle('active', active); if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current'); });
    ['leads', 'clients', 'erp'].forEach(key => { $(`panel-${key}`).hidden = key !== kind; });
  }
  document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
    if (!authenticated) return;
    setPane(button.dataset.tab);
    notify('');
    if (button.dataset.tab === 'erp') void Promise.all([loadErpStatus(), loadList('events')]);
    else void loadList(button.dataset.tab);
  }));
  $('login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const key = $('admin-key').value.trim();
    if (!key) return;
    clearSession(); token = key;
    $('login-status').textContent = 'جارٍ التحقق…';
    try {
      const result = await busy($('login-form'), () => api('/leads?limit=20'));
      if (!Array.isArray(result.data)) throw new Error('تعذر قراءة بيانات الإدارة.');
      authenticated = true;
      $('admin-key').value = ''; $('login-status').textContent = '';
      $('login-panel').hidden = true; $('dashboard').hidden = false; $('logout').hidden = false;
      Object.assign(lists.leads, { items: result.data, total: result.meta?.total ?? result.data.length, limit: result.meta?.limit ?? 20, offset: result.meta?.offset ?? 0 });
      $('stat-leads').textContent = String(lists.leads.total); renderLeads(); setPane('leads');
      void Promise.all([loadList('clients'), loadErpStatus()]);
    } catch (error) { if (error.code !== 'SESSION_CLOSED') { clearSession(error.message); } }
  });
  $('logout').addEventListener('click', () => { clearSession('تم تسجيل الخروج ومسح بيانات الجلسة من الصفحة.'); $('admin-key').focus(); });
  ['lead', 'client'].forEach(prefix => $(`${prefix}-filter`).addEventListener('submit', async event => { event.preventDefault(); const kind = `${prefix}s`; lists[kind].offset = 0; await busy(event.currentTarget, () => loadList(kind)); }));
  ['leads', 'clients', 'events'].forEach(kind => ['prev', 'next'].forEach(direction => $(`${kind}-${direction}`).addEventListener('click', async event => {
    lists[kind].offset = Math.max(0, lists[kind].offset + (direction === 'next' ? lists[kind].limit : -lists[kind].limit));
    await busy(event.currentTarget, () => loadList(kind));
  })));
  $('refresh-all').addEventListener('click', async event => {
    const results = await busy(event.currentTarget, () => Promise.all([loadList('leads'), loadList('clients'), loadErpStatus(), loadList('events')]));
    if (results.every(Boolean)) notify('تم تحديث البيانات.', 'success');
  });
  $('erp-refresh').addEventListener('click', async event => { await busy(event.currentTarget, () => Promise.all([loadErpStatus(), loadList('events')])); });

  function revealPanel(panel, heading) {
    panel.hidden = false;
    heading.tabIndex = -1; heading.focus({ preventScroll: true });
    if (typeof panel.scrollIntoView === 'function') panel.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  }
  function showLead(lead) {
    const changed = selectedLead?.id !== lead.id;
    selectedLead = lead;
    if(changed){$('payment-form').reset();paymentRequestId=crypto.randomUUID();$('pay-title').value=lead.service||'';$('pay-mobile').value=(lead.phone||'').replace(/[^+0-9]/g,'');}
    void loadPayments(lead.id);
    $('lead-detail-title').textContent = lead.reference;
    const entries = [['الاسم', lead.name], ['البريد الإلكتروني', lead.email], ['الهاتف', lead.phone], ['النشاط', lead.business], ['الخدمة', lead.service], ['تاريخ الطلب', date(lead.created_at)], ['آخر تحديث', date(lead.updated_at)]];
    $('lead-fields').replaceChildren(...entries.map(([label, value]) => { const item = node('div'); item.append(node('dt', label), node('dd', value || '—')); return item; }));
    $('lead-message').textContent = lead.message;
    $('lead-status').value = lead.status; $('lead-notes').value = lead.internal_notes || '';
    [$('lead-status'), $('lead-notes')].forEach(field => { field.setCustomValidity(''); field.removeAttribute('aria-invalid'); });
    $('lead-client-state').textContent = lead.client_id ? 'هذا الطلب مرتبط بسجل عميل.' : 'يمكن إنشاء سجل عميل من بيانات هذا الطلب.';
    $('convert-lead').disabled = Boolean(lead.client_id);
    $('convert-lead').textContent = lead.client_id ? 'تم إنشاء سجل العميل' : 'تحويل إلى عميل ↗';
  }
  const paymentLabels={creating:'جارٍ الإنشاء',pending:'بانتظار السداد',paid:'تم التحقق من السداد',canceled:'ملغى',reconcile_required:'يحتاج مطابقة مع بوابة الدفع'};
  async function loadPayments(id){
    $('pay-create').disabled=true;
    try{
      const [config,result]=await Promise.all([api('/payments/config'),api('/payments?lead_id='+encodeURIComponent(id))]);
      if(selectedLead?.id!==id)return;
      const ready=config.data.enabled&&config.data.configured&&config.data.schema_ready;
      $('pay-create').disabled=!ready;
      $('payment-readiness').textContent=ready?(config.data.environment==='production'?'بوابة الدفع — الوضع الفعلي':(config.data.gateway==='moyasar'?'ميسر':'Paylink')+' — وضع تجريبي، لا تستخدم بطاقات حقيقية'):'الدفع غير جاهز. أكمل إعدادات بوابة الدفع وجداول قاعدة البيانات على الخادم.';
      $('payment-list').replaceChildren(...result.data.map(payment=>{
        const row=node('article',undefined,'record-message');
        row.append(node('strong',payment.title+' — '+(payment.amount_minor/100).toFixed(2)+' ر.س'),node('p',paymentLabels[payment.status]+(payment.review_required?' / يحتاج مراجعة':'')),node('p',payment.reference));
        if(payment.payment_url){
          const url=new URL(payment.payment_url);
          if(url.protocol==='https:'&&(url.hostname==='checkout.moyasar.com'||url.hostname==='paylink.sa'||url.hostname.endsWith('.paylink.sa'))){
            const link=node('a','فتح رابط بوابة الدفع ↗');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';row.append(link);
            const copy=node('button','نسخ الرابط','button ghost');copy.type='button';copy.addEventListener('click',()=>{void navigator.clipboard.writeText(url.href).then(()=>notify('تم نسخ رابط الدفع.','success'),()=>notify('تعذر النسخ. افتح الرابط وانسخه من العنوان.','error'));});row.append(copy);
          }
        }
        const form=node('form');
        let number;
        if(!payment.transaction_no){const label=node('label','رقم المعاملة من لوحة بوابة الدفع للمطابقة (لا تنشئ رابطًا بديلًا)');number=node('input');number.required=true;number.pattern='[a-zA-Z0-9_-]{1,100}';number.maxLength=100;label.append(number);form.append(label);}
        const check=node('button',payment.transaction_no?'تحقق من السداد':'مطابقة المعاملة','button secondary');check.type='submit';check.disabled=!ready;form.append(check);
        form.addEventListener('submit',async event=>{event.preventDefault();try{await busy(form,()=>api('/payments/'+payment.id+'/reconcile',{method:'POST',body:number?{transaction_no:number.value.trim()}: {}}));await loadPayments(id);}catch(error){handleError(error);}});row.append(form);return row;
      }));
    }catch(error){if(selectedLead?.id===id){$('payment-readiness').textContent='تعذر قراءة إعدادات الدفع.';handleError(error);}}
  }
  $('payment-form').addEventListener('submit',async event=>{
    event.preventDefault();if(!selectedLead)return;
    const id=selectedLead.id,raw=$('pay-amount').value;
    if(!/^\d+(?:\.\d{1,2})?$/.test(raw)){notify('أدخل مبلغًا بمنزلتين عشريتين بحد أقصى.','error');return;}
    const [whole,fraction='']=raw.split('.'),minor=Number(BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')));
    try{
      await busy(event.currentTarget,()=>api('/payments',{method:'POST',body:{lead_id:id,request_id:paymentRequestId,title:$('pay-title').value.trim(),amount_minor:minor,mobile:$('pay-mobile').value.trim(),price_confirmed:$('pay-confirm').checked}}));
      paymentRequestId=crypto.randomUUID();$('pay-amount').value='';$('pay-confirm').checked=false;notify('تم إنشاء رابط الدفع. شاركه مع العميل بعد مراجعة المبلغ.','success');
    }catch(error){handleError(error);notify((error.message||'تعذر تأكيد إنشاء الرابط.')+' راجع قائمة المعاملات ولوحة بوابة الدفع قبل إنشاء طلب جديد.','error');}
    finally{if(selectedLead?.id===id)await loadPayments(id);}
  });
  async function openLead(id) {
    const selection = ++leadSelection; $('lead-detail').hidden = true;
    try { const result = await api(`/leads/${encodeURIComponent(id)}`); if (selection !== leadSelection) return; showLead(result.data); revealPanel($('lead-detail'), $('lead-detail-title')); } catch (error) { handleError(error); }
  }
  $('close-lead').addEventListener('click', () => { leadSelection++; selectedLead = null; $('lead-detail').hidden = true; });
  $('lead-update').addEventListener('submit', async event => {
    event.preventDefault(); if (!selectedLead) return;
    const id = selectedLead.id;
    const body = { status: $('lead-status').value, internal_notes: $('lead-notes').value.trim() };
    try {
      const result = await busy(event.currentTarget, () => api(`/leads/${encodeURIComponent(id)}`, { method: 'PATCH', body }));
      if (selectedLead?.id === id) showLead(result.data);
      notify('تم حفظ حالة الطلب وملاحظات المتابعة.', 'success');
      await Promise.all([loadList('leads'), loadErpStatus()]);
    } catch (error) { applyErrors($('lead-update'), error); }
  });
  $('convert-lead').addEventListener('click', async event => {
    if (!selectedLead || selectedLead.client_id) return;
    const id = selectedLead.id;
    try {
      const result = await busy(event.currentTarget, () => api(`/leads/${encodeURIComponent(id)}/convert`, { method: 'POST', body: {} }));
      if (selectedLead?.id === id) showLead(result.data.lead);
      notify('تم ربط الطلب بسجل عميل.', 'success');
      await Promise.all([loadList('leads'), loadList('clients'), refreshTotals(), loadErpStatus()]);
    } catch (error) { handleError(error); }
  });

  function showClient(client) {
    selectedClientId = client?.id || null;
    $('client-form').reset();
    ['name', 'email', 'phone', 'business', 'notes', 'external_id'].forEach(key => { const field = $('client-form').elements.namedItem(key); field.value = client?.[key] || ''; field.setCustomValidity(''); field.removeAttribute('aria-invalid'); });
    $('client-detail-title').textContent = client ? client.name : 'إضافة عميل';
    $('client-save').textContent = client ? 'حفظ التعديلات' : 'حفظ العميل';
    revealPanel($('client-detail'), $('client-detail-title'));
  }
  async function openClient(id) {
    const selection = ++clientSelection; $('client-detail').hidden = true;
    try { const result = await api(`/clients/${encodeURIComponent(id)}`); if (selection !== clientSelection) return; showClient(result.data); } catch (error) { handleError(error); }
  }
  $('new-client').addEventListener('click', () => { clientSelection++; showClient(null); $('client-name').focus(); });
  $('close-client').addEventListener('click', () => { clientSelection++; selectedClientId = null; $('client-detail').hidden = true; });
  $('client-form').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget;
    const data = new FormData(form); const id = selectedClientId;
    const body = Object.fromEntries(['name', 'email', 'phone', 'business', 'notes'].map(key => [key, String(data.get(key) || '').trim()]));
    body.external_id = String(data.get('external_id') || '').trim();
    if (body.name.length < 2) { const field = form.elements.namedItem('name'); field.setCustomValidity('الاسم يحتاج حرفين على الأقل.'); field.reportValidity(); return; }
    if (!form.reportValidity()) return;
    try {
      const result = await busy(form, () => api(id ? `/clients/${encodeURIComponent(id)}` : '/clients', { method: id ? 'PATCH' : 'POST', body }));
      if (selectedClientId === id) showClient(result.data);
      notify(id ? 'تم حفظ تعديلات العميل.' : 'تم إنشاء سجل العميل.', 'success');
      await Promise.all([loadList('clients'), refreshTotals(), loadErpStatus()]);
    } catch (error) { applyErrors(form, error); }
  });
  clearSession();
})();
