import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.52.0/+esm';

const db = createClient('https://ddtcafhckklxfzfrdvzy.supabase.co', 'sb_publishable_SU6tuYv4Jeuk4eACbE1kpA_Y8_bS5jl');
const byId = (id) => document.getElementById(id);
const notice = byId('notice');
const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo',dateStyle:'short'}).format(new Date());
const dateKey = (date) => date.toISOString().slice(0,10);
const dateLabel = (key) => new Date(key+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC'});
const limitDate = new Date(today+'T00:00:00Z');
limitDate.setUTCDate(limitDate.getUTCDate()+730);
const limit = dateKey(limitDate);
let month = new Date(today.slice(0,7)+'-01T00:00:00Z');
let chosen;
let user;
let admin;
let availabilityCall = 0;
let requestCall = 0;
let summaryCall = 0;
let usersCall = 0;
let authCall = 0;
let usersOffset = 0;
let clientFilter;
let reserving = false;
const updating = new Set();
const filters = byId("booking-filters");
const listNotice = byId("list-notice");

function selectDate(key) {
  chosen = key;
  byId('selection').textContent = key ? dateLabel(key)+' · 10h às 21h' : 'Selecione uma data';
  byId('send').disabled = !key || reserving;
  byId('block').disabled = !key;
  for (const button of byId('calendar').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.date === key));
  }
}

async function renderCalendar() {
  const call = ++availabilityCall;
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  const last = new Date(Date.UTC(year,index+1,0));
  const grid = byId('calendar');
  grid.replaceChildren();
  byId('calendar-status').textContent = 'Carregando datas…';
  byId('month').textContent = month.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
  byId('prev').disabled = dateKey(month).slice(0,7) <= today.slice(0,7);
  byId('next').disabled = dateKey(month).slice(0,7) >= limit.slice(0,7);
  const {data,error} = await db.rpc('booking_occupied',{start_date:dateKey(month),end_date:dateKey(last)});
  if (call !== availabilityCall) return;
  byId('calendar-status').textContent = error ? 'Não foi possível carregar as datas. Tente novamente.' : '';
  if (error) return selectDate(undefined);
  const occupied = new Set(data);
  for (const day of ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']) {
    const label = document.createElement('span');
    label.textContent = day;
    grid.append(label);
  }
  for(let i=0;i<month.getUTCDay();i++) grid.append(document.createElement('span'));
  for(let day=1;day<=last.getUTCDate();day++){
    const key = dateKey(new Date(Date.UTC(year,index,day)));
    const button = document.createElement('button');
    button.textContent = day;
    const state = key < today ? 'past' : occupied.has(key) ? 'reserved' : key > limit ? 'unavailable' : 'free';
    const labels = { past: 'Já passou', reserved: 'Reservada', unavailable: 'Fora do prazo', free: 'Livre' };
    button.dataset.date = key;
    button.disabled = state !== 'free';
    button.classList.add('is-' + state);
    button.setAttribute('aria-label', dateLabel(key) + ', ' + labels[state]);
    if (state !== 'unavailable') {
      const label = document.createElement('span');
      label.textContent = labels[state];
      label.setAttribute('aria-hidden', 'true');
      button.append(label);
    }
    button.addEventListener('click',()=>selectDate(key));
    grid.append(button);
  }
  selectDate(occupied.has(chosen) ? undefined : chosen);
}

function moveMonth(step) {
  month = new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+step,1));
  selectDate(undefined);
  renderCalendar();
}
byId('prev').onclick = () => moveMonth(-1);
byId('next').onclick = () => moveMonth(1);

function showAuthForm(signup) {
  byId('login-error').hidden = true;
  byId('confirm-panel').hidden = true;
  byId('login-panel').hidden = signup;
  byId('signup-panel').hidden = !signup;
  notice.textContent = '';
  byId(signup ? 'signup' : 'login').querySelector('input').focus();
}
byId('show-signup').onclick = () => showAuthForm(true);
byId('show-login').onclick = () => showAuthForm(false);
byId('confirm-login').onclick = () => showAuthForm(false);

const values = (form) => Object.fromEntries(new FormData(form));
function submit(id, action) {
  byId(id).addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    button.disabled = true;
    if (id === 'request') reserving = true;
    try { await action(values(form),form); }
    catch { notice.textContent = 'Não foi possível concluir. Tente novamente.'; }
    finally { if (id === 'request') reserving = false; button.disabled = id === 'request' && !chosen; }
  });
}
const loginError = byId('login-error');
const loginErrors = {
  invalid_credentials: 'E-mail ou senha incorretos. Confira os dados e tente novamente.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar. Confira também a pasta de spam.',
  over_request_rate_limit: 'Muitas tentativas de login. Aguarde um pouco e tente novamente.'
};

function showLoginError(message) {
  loginError.textContent = message;
  loginError.hidden = false;
  loginError.focus();
}

submit('login', async ({email, password}, form) => {
  loginError.hidden = true;
  loginError.textContent = '';
  notice.textContent = '';
  const emailInput = form.elements.email;
  const passwordInput = form.elements.password;
  emailInput.value = email.trim();

  if (!emailInput.validity.valid || !passwordInput.validity.valid) {
    showLoginError('Digite um e-mail válido e preencha a senha para entrar.');
    return;
  }

  const button = form.querySelector('button');
  button.textContent = 'Entrando…';
  try {
    const {error} = await db.auth.signInWithPassword({email: emailInput.value, password});
    if (error) {
      showLoginError(loginErrors[error.code] ?? 'Não foi possível entrar. Tente novamente em instantes.');
      return;
    }
    notice.textContent = 'Sessão iniciada.';
    form.reset();
  } catch {
    showLoginError('Falha de conexão. Tente entrar novamente em instantes.');
  } finally {
    button.textContent = 'Entrar';
  }
});
submit('signup',async ({email,password,name,phone},form)=>{
  const {data,error}=await db.auth.signUp({email,password,options:{data:{name,phone},emailRedirectTo:location.origin+'/agenda.html'}});
  if (error) {
    notice.textContent = 'Não foi possível cadastrar. Confira os dados e tente novamente.';
    notice.scrollIntoView({block:'nearest'});
    return;
  }
  form.reset();
  if (data.session) {
    notice.textContent = 'Conta criada. Você já pode solicitar uma reserva.';
    return;
  }
  notice.textContent = '';
  byId('login-panel').hidden = true;
  byId('signup-panel').hidden = true;
  byId('confirm-address').textContent = email.trim();
  const panel = byId('confirm-panel');
  panel.hidden = false;
  byId('confirm-title').focus({preventScroll:true});
  panel.scrollIntoView({block:'nearest'});
});
byId('logout').onclick=async()=>{const {error}=await db.auth.signOut();notice.textContent=error?'Não foi possível sair.':'';};

const statuses = {
  pending: 'Pendente',
  confirmed: 'Confirmada',
  declined: 'Recusada ou encerrada',
  blocked: 'Bloqueada'
};
const bookingActions = {
  pending: [
    { label: 'Confirmar evento', status: 'confirmed', tone: 'confirm' },
    { label: 'Recusar pedido', status: 'declined', tone: 'danger', prompt: 'Recusar este pedido?' }
  ],
  confirmed: [
    { label: 'Cancelar evento', status: 'declined', tone: 'danger', prompt: 'Cancelar este evento e liberar a data?' }
  ],
  blocked: [
    { label: 'Remover bloqueio', status: 'declined', tone: 'neutral', prompt: 'Remover o bloqueio e liberar a data?' }
  ]
};

async function updateBooking(entry, action) {
  if (updating.has(entry.id)) return;
  if (action.prompt && !window.confirm(action.prompt)) return;
  updating.add(entry.id);
  try {
    for (const button of byId('list').querySelectorAll('[data-booking-id]')) {
      if (button.dataset.bookingId === entry.id) button.disabled = true;
    }
    const table = db.from('booking_requests');
    const change = action.remove ? table.delete() : table.update({status: action.status});
    const {data, error} = await change.eq('id', entry.id).eq('status', entry.status).select('id');
    if (error?.code === '23505') {
      listNotice.textContent = 'Esta data já tem um evento confirmado ou um bloqueio.';
    } else if (error || !data?.length) {
      listNotice.textContent = 'Não foi possível salvar. A solicitação pode ter sido alterada.';
    } else if (action.remove) {
      listNotice.textContent = 'Registro excluído.';
    } else {
      listNotice.textContent = {
        pending: action.status === 'confirmed' ? 'Evento confirmado.' : 'Pedido recusado.',
        confirmed: 'Evento cancelado. A data foi liberada.',
        blocked: 'Bloqueio removido. A data foi liberada.'
      }[entry.status];
    }
  } catch {
    listNotice.textContent = 'Falha de conexão. Confira o status antes de tentar novamente.';
  } finally {
    updating.delete(entry.id);
    await Promise.all([loadRequests(), renderCalendar()]);
  }
}

function bookingCard(entry, canManage) {
  const row = document.createElement('article');
  row.className = 'booking-row';
  const heading = document.createElement('div');
  heading.className = 'booking-heading';
  const title = document.createElement('h3');
  title.textContent = entry.event_type;
  const badge = document.createElement('span');
  badge.className = 'booking-status status-' + entry.status;
  badge.textContent = statuses[entry.status] ?? entry.status;
  heading.append(title, badge);
  const date = document.createElement('p');
  date.className = 'booking-date';
  date.textContent = dateLabel(entry.event_date) + ' · 10h às 21h';
  row.append(heading, date);

  if (canManage && entry.status !== 'blocked') {
    const contact = document.createElement('p');
    contact.textContent = [entry.contact_name, entry.phone, entry.guests + ' convidados'].join(' · ');
    const details = document.createElement('details');
    details.className = 'booking-details';
    const summary = document.createElement('summary');
    summary.textContent = 'Observações internas';
    details.append(summary, bookingNotes(entry));
    row.append(contact, details, paymentPanel(entry));
  }

  if (canManage && entry.status !== 'blocked') {
    const number = entry.phone.replace(/\D/g, '');
    const whatsapp = /^[0-9]{10,11}$/.test(number) ? '55' + number : /^55[0-9]{10,11}$/.test(number) ? number : '';
    if (whatsapp && !/^0+$/.test(number)) {
      const link = document.createElement('a');
      link.className = 'button outline booking-whatsapp';
      link.textContent = 'Chamar no WhatsApp';
      link.href = 'https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(
        'Olá! Aqui é do Espaço Bella Liz. Podemos conversar sobre seu evento de ' + dateLabel(entry.event_date) + '?'
      );
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      row.append(link);
    }
  }

  const actions = canManage ? [
    ...(bookingActions[entry.status] ?? []),
    { label: 'Excluir registro', tone: 'danger', remove: true,
      prompt: 'Excluir permanentemente o registro de ' + dateLabel(entry.event_date) + ' e suas observações?' }
  ] : undefined;
  if (actions) {
    const controls = document.createElement('div');
    controls.className = 'booking-actions';
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button booking-action action-' + action.tone;
      button.textContent = action.label;
      button.dataset.bookingId = entry.id;
      button.disabled = updating.has(entry.id);
      button.onclick = () => updateBooking(entry, action);
      controls.append(button);
    }
    row.append(controls);
  }
  return row;
}

async function loadRequests() {
  const call = ++requestCall;
  const activeId = user?.id;
  if (!activeId) return;
  const canManage = admin;
  if (canManage) loadSummary();
  const container = byId('list');
  const {date, event, status} = values(filters);
  container.setAttribute('aria-busy', 'true');
  const fields = canManage ? '*,booking_admin_notes(body),booking_payments(total_cents,deposit_cents)' : '*';
  let query = db.from('booking_requests').select(fields).order('event_date').order('created_at').order('id');
  if (canManage) {
    if (date) query = query.eq('event_date', date);
    if (event === 'other') {
      const categories = [...filters.elements.event.options].map((option) => option.value).filter((value) => value && value !== 'other');
      query = query.not('event_type', 'in', '(' + [...categories, 'Bloqueio administrativo'].map(JSON.stringify).join(',') + ')');
    } else if (event) query = query.eq('event_type', event);
    if (status) query = query.eq('status', status);
    if (clientFilter) query = query.eq('user_id', clientFilter.user_id);
  }
  const {data, error} = await query;
  if (call !== requestCall || user?.id !== activeId) return;
  container.removeAttribute('aria-busy');
  if (error || !data?.length) {
    container.textContent = error ? 'Não foi possível carregar as solicitações.' : 'Nenhuma solicitação encontrada.';
    return;
  }
  const unique = new Map(data.map((entry) => [entry.id, entry]));
  const cards = document.createDocumentFragment();
  for (const entry of unique.values()) cards.append(bookingCard(entry, canManage));
  container.replaceChildren(cards);
}

async function loadSummary() {
  const call = ++summaryCall;
  const {data, error} = await db.rpc('booking_admin_summary');
  if (call !== summaryCall || !admin) return;
  byId('booking-summary').hidden = false;
  byId('summary-pending').textContent = error || !data ? '—' : data.pending;
  byId('summary-upcoming').textContent = error || !data ? '—' : data.upcoming;
  byId('summary-next').textContent = error || !data ? 'Indisponível' : data.next
    ? dateLabel(data.next.date) + ' · ' + data.next.type : 'Nenhuma festa confirmada';
}

const brl = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
function paymentPanel(entry) {
  const saved = entry.booking_payments?.[0] ?? entry.booking_payments;
  const details = document.createElement('details');
  details.className = 'booking-details';
  const summary = document.createElement('summary');
  const showBalance = (total, deposit) => {
    summary.textContent = total == null ? 'Valores da reserva' : 'Falta receber ' + brl.format((total - deposit) / 100);
  };
  showBalance(saved?.total_cents, saved?.deposit_cents);

  const form = document.createElement('form');
  const inputFor = (title, amount) => {
    const label = document.createElement('label');
    label.textContent = title;
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = '1000000';
    input.step = '0.01';
    input.value = amount == null ? '' : (amount / 100).toFixed(2);
    label.append(input);
    form.append(label);
    return input;
  };
  const total = inputFor('Valor combinado (R$)', saved?.total_cents);
  total.required = true;
  const deposit = inputFor('Sinal recebido (R$)', saved?.deposit_cents);
  const balance = document.createElement('p');
  balance.setAttribute('aria-live', 'polite');
  const cents = (input) => Math.round(Number(input.value) * 100);
  form.addEventListener('input', () => {
    deposit.setCustomValidity(cents(deposit) > cents(total) ? 'O sinal não pode ser maior que o valor combinado.' : '');
    balance.textContent = total.value && deposit.validity.valid
      ? 'Valor restante: ' + brl.format((cents(total) - cents(deposit)) / 100) : '';
  });
  form.dispatchEvent(new Event('input'));

  const button = document.createElement('button');
  button.className = 'button outline';
  button.textContent = 'Salvar valores';
  const feedback = document.createElement('p');
  feedback.setAttribute('role','status');
  form.append(balance, button, feedback);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const total_cents = cents(total);
    const deposit_cents = cents(deposit);
    button.disabled = true;
    try {
      const {error} = await db.from('booking_payments').upsert({booking_id:entry.id,total_cents,deposit_cents});
      if (!error) showBalance(total_cents, deposit_cents);
      feedback.textContent = error ? 'Não foi possível salvar os valores.' : 'Valores salvos.';
    } catch {
      feedback.textContent = 'Falha de conexão. Tente novamente.';
    } finally {
      button.disabled = false;
    }
  });
  details.append(summary, form);
  return details;
}

function bookingNotes(entry) {
  const form = document.createElement('form');
  const label = document.createElement('label');
  label.textContent = 'Observações internas';
  const field = document.createElement('textarea');
  field.rows = 2;
  field.maxLength = 3000;
  field.value = entry.booking_admin_notes?.body ?? entry.booking_admin_notes?.[0]?.body ?? '';
  label.append(field);
  const button = document.createElement('button');
  button.className = 'button outline';
  button.textContent = 'Salvar observações';
  const feedback = document.createElement('p');
  feedback.setAttribute('role', 'status');
  form.append(label, button, feedback);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    try {
      const {error} = await db.from('booking_admin_notes').upsert({booking_id: entry.id, body: field.value.trim()});
      feedback.textContent = error ? 'Não foi possível salvar as observações.' : 'Observações salvas.';
    } catch {
      feedback.textContent = 'Falha de conexão. Tente salvar novamente.';
    } finally {
      button.disabled = false;
    }
  });
  return form;
}

function setClientFilter(profile) {
  clientFilter = profile;
  const label = byId('client-filter');
  label.hidden = !profile;
  label.textContent = profile ? 'Agendas de ' + (profile.name || profile.email || 'usuário') : '';
}

filters.addEventListener('submit', (event) => event.preventDefault());
filters.addEventListener('change', loadRequests);
filters.addEventListener('reset', () => setTimeout(() => {
  setClientFilter(undefined);
  loadRequests();
}, 0));

function showAdminSection(users) {
  byId('tab-bookings').setAttribute('aria-pressed', String(!users));
  byId('tab-users').setAttribute('aria-pressed', String(users));
  byId('admin-users').hidden = !users;
  byId('bookings-view').hidden = users;
  if (users && admin) loadUsers();
}

async function loadUsers() {
  const call = ++usersCall;
  const list = byId('users-list');
  const {data,error} = await db.rpc('booking_admin_users', {page_offset:usersOffset});
  if (call !== usersCall || !admin) return;
  byId('users-prev').disabled = usersOffset === 0;
  byId('users-next').disabled = error || !data || data.length < 25;
  list.textContent = error ? 'Não foi possível carregar os usuários.' : '';
  if (error) return;
  if (!data.length) list.textContent = 'Nenhum usuário nesta página.';
  for (const profile of data) {
    const card = document.createElement('article');
    card.className = 'booking-row';
    const title = document.createElement('h3');
    title.textContent = profile.name || profile.email || 'Usuário';
    const contact = document.createElement('p');
    contact.textContent = [profile.email, profile.phone].filter(Boolean).join(' · ');
    const address = document.createElement('p');
    address.textContent = profile.street ? profile.street + ', ' + profile.street_number + ' · ' + profile.neighborhood : 'Endereço ainda não informado.';
    const cpf = document.createElement('p');
    cpf.textContent = profile.cpf ? 'CPF: ' + profile.cpf : 'CPF ainda não informado.';
    const button = document.createElement('button');
    button.className = 'button outline';
    button.textContent = 'Ver agendas (' + profile.booking_count + ')';
    button.onclick = () => {
      filters.reset();
      setTimeout(() => {
        setClientFilter(profile);
        showAdminSection(false);
        loadRequests();
      },0);
    };
    card.append(title,contact,address,cpf,button);
    list.append(card);
  }
}

byId('tab-bookings').onclick = () => showAdminSection(false);
byId('tab-users').onclick = () => showAdminSection(true);
byId('users-prev').onclick = () => { usersOffset = Math.max(0, usersOffset - 25); loadUsers(); };
byId('users-next').onclick = () => { usersOffset += 25; loadUsers(); };

submit('booking-profile', async ({cpf, ...fields}) => {
  const profile = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]));
  const {error} = await db.from('booking_profiles').upsert({...profile, cpf: cpf.replace(/\D/g, '')});
  if (error) {
    notice.textContent = error.code === '23514' ? 'Confira o CPF e os dados do endereço.' : 'Não foi possível salvar o cadastro.';
    return;
  }
  notice.textContent = 'Cadastro completo. Escolha uma data para solicitar sua reserva.';
  byId('booking-profile').reset();
  byId('booking-profile').hidden = true;
  byId('request').hidden = false;
});

async function saveRequest(entry, note, form) {
  if (!chosen) return;
  const bookingForm = form ?? byId('request');
  const date = chosen;
  const {data,error} = await db.from('booking_requests').insert({...entry,event_date:date}).select('id').single();
  if (error) {
    notice.textContent = error.code === '23505' ? 'Esta data já está ocupada ou já existe um pedido seu para ela.' : error.message === 'Esta data já está indisponível.' ? error.message : 'Não foi possível salvar. Confira os dados e tente novamente.';
  } else {
    let noteFailed = false;
    if (note) {
      try {
        const result = await db.from('booking_admin_notes').upsert({booking_id:data.id,body:note});
        noteFailed = Boolean(result.error);
      } catch {
        noteFailed = true;
      }
    }
    notice.textContent = noteFailed ? 'Evento confirmado. Salve a observação pelo painel, pois ela não foi gravada.' : entry.status === 'blocked' ? 'Data bloqueada.' : entry.status === 'confirmed' ? 'Evento confirmado.' : 'Solicitação enviada. Aguarde a confirmação.';
    bookingForm.reset();
    eventType.dispatchEvent(new Event('change'));
    selectDate(undefined);
  }
  await Promise.all([loadRequests(),renderCalendar()]);
}
const eventType = byId('event-type');
const otherEvent = byId('event-other');
for (const option of [...eventType.options].slice(1)) filters.elements.event.add(option.cloneNode(true));
eventType.addEventListener('change', () => {
  const isOther = eventType.value === 'other';
  byId('event-other-label').hidden = !isOther;
  otherEvent.disabled = !isOther;
  otherEvent.required = isOther;
  otherEvent.setCustomValidity('');
});
otherEvent.addEventListener('input', () => otherEvent.setCustomValidity(''));

submit('request', ({event_other, event_type, admin_note, ...entry}, form) => {
  const description = event_type === 'other' ? (event_other ?? '').trim() : event_type;
  if (!description) {
    otherEvent.setCustomValidity('Escreva o tipo de evento.');
    otherEvent.reportValidity();
    return;
  }
  return saveRequest({...entry, event_type: description, guests:Number(entry.guests), status:admin ? 'confirmed' : 'pending'}, admin ? admin_note?.trim() : undefined, form);
});
byId('block').onclick=async()=>{byId('block').disabled=true;await saveRequest({status:'blocked',event_type:'Bloqueio administrativo',guests:1,contact_name:'Bella Liz',phone:'0000000000'});};

db.auth.onAuthStateChange((_event,session)=>{
  const call = ++authCall;
  setTimeout(async()=>{
    if (call !== authCall) return;
    const previousId = user?.id;
    user=session?.user;
    if (_event === 'TOKEN_REFRESHED' && user?.id === previousId && !byId('account').hidden) return;
    admin=false;
    summaryCall++;
    byId('booking-summary').hidden=true;
    requestCall++;
    usersCall++;
    usersOffset=0;
    setClientFilter(undefined);
    byId('auth').hidden=Boolean(user);
    byId('account').hidden=!user;
    byId('requests').hidden=!user;
    byId('admin-tools').hidden=true;
    byId('admin-tabs').hidden=true;
    byId('users-list').replaceChildren();
    showAdminSection(false);
    byId('request').hidden=true;
    byId('booking-profile').hidden=true;
    byId('list').removeAttribute('aria-busy');
    listNotice.textContent='';
    byId('list').replaceChildren();
    if(!user) return;
    if (user.id !== previousId) {
      byId('request').reset();
      byId('booking-profile').reset();
      eventType.dispatchEvent(new Event('change'));
    }
    const [{data:isAdmin},{data:profile,error:profileError}] = await Promise.all([
      db.rpc('booking_is_admin'),
      db.from('booking_profiles').select('user_id').eq('user_id',user.id).maybeSingle()
    ]);
    if (call !== authCall) return;
    admin=isAdmin===true;
    const request = byId('request');
    const profileRequired = !admin && !profile;
    byId('booking-profile').hidden=!profileRequired;
    request.hidden=profileRequired;
    if (profileError && !admin) notice.textContent = 'Não foi possível conferir seu cadastro. Tente recarregar a página.';
    if (!admin && user.id !== previousId) {
      request.elements.contact_name.value=user.user_metadata.name??'';
      request.elements.phone.value=user.user_metadata.phone??'';
    }
    request.elements.admin_note.disabled=!admin;
    byId('new-notes-label').hidden=!admin;
    byId('send').textContent=admin?'Confirmar reserva direto':'Solicitar reserva';
    byId('admin-tools').hidden=!admin;
    byId('admin-tabs').hidden=!admin;
    byId('list-title').textContent=admin?'Painel administrativo':'Minhas solicitações';
    loadRequests();
  },0);
});
renderCalendar();
