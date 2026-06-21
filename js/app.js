/* ============================================================================
 * BRAZA · App (auth, store offline-first, sincronização realtime, UI, IA)
 * Depende de: config.js, calc.js (BRAZA_CALC), @supabase/supabase-js (UMD)
 * ========================================================================= */
(function () {
  'use strict';
  var C = window.BRAZA_CALC;
  var CFG = window.BRAZA_CONFIG;
  var moeda = C.moeda, pct = C.pct, num = C.num;

  /* ----------------------------- helpers DOM ------------------------------ */
  function $(s, r) { return (r || document).querySelector(s); }
  function show(el) { el.classList.remove('hidden'); }
  function hide(el) { el.classList.add('hidden'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function parseNum(v) {
    if (v == null || v === '') return 0;
    var n = parseFloat(String(v).trim().replace(/\s/g, '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
  }
  function uuid() {
    return (crypto && crypto.randomUUID) ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
          var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
  }

  function toast(msg, kind) {
    var t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2600);
    setTimeout(function () { t.remove(); }, 3000);
  }

  /* ------------------------------- ícones --------------------------------- */
  var ICN = {
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',
    empty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l8-4 8 4v10l-8 4-8-4z"/><path d="M4 7l8 4 8-4M12 11v10"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>'
  };

  /* ------------------------------- estado --------------------------------- */
  var TABLES = ['config', 'insumos', 'custos_fixos', 'canais', 'produtos', 'produto_insumos', 'historico_insumos'];
  var state = {
    user: null,
    insumos: [], custos_fixos: [], canais: [], produtos: [], produto_insumos: [], historico_insumos: [],
    config: null,
    screen: 'painel',
    online: navigator.onLine
  };
  var supa = null;

  var CACHE_KEY = 'braza_cache_v1';
  var QUEUE_KEY = 'braza_queue_v1';

  function saveCache() {
    try {
      var c = {};
      TABLES.forEach(function (t) { c[t] = state[t]; });
      c.config = state.config;
      localStorage.setItem(CACHE_KEY, JSON.stringify(c));
    } catch (e) {}
  }
  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
      TABLES.forEach(function (t) { if (Array.isArray(c[t])) state[t] = c[t]; });
      if (c.config) state.config = c.config;
    } catch (e) {}
  }

  /* --------------------- fila de escrita offline -------------------------- */
  function getQueue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (e) { return []; } }
  function setQueue(q) { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); }
  function enqueue(op) { var q = getQueue(); q.push(op); setQueue(q); }

  async function flushQueue() {
    if (!supa || !navigator.onLine) return;
    var q = getQueue();
    if (!q.length) return;
    var rest = [];
    for (var i = 0; i < q.length; i++) {
      var op = q[i];
      try {
        if (op.op === 'upsert') {
          var r = await supa.from(op.table).upsert(op.payload).select();
          if (r.error) throw r.error;
        } else if (op.op === 'delete') {
          var d = await supa.from(op.table).delete().eq('id', op.id);
          if (d.error) throw d.error;
        }
      } catch (e) { rest.push(op); }
    }
    setQueue(rest);
    if (q.length && !rest.length) toast('Alterações sincronizadas ✓', 'ok');
    updateSyncDot();
  }

  /* ------- mutações otimistas: atualizam estado local + enfileiram -------- */
  function localUpsert(table, row) {
    var arr = state[table];
    var i = arr.findIndex(function (x) { return x.id === row.id; });
    if (i >= 0) arr[i] = Object.assign({}, arr[i], row); else arr.push(row);
    saveCache();
  }
  function localDelete(table, id) {
    state[table] = state[table].filter(function (x) { return x.id !== id; });
    saveCache();
  }

  async function remoteUpsert(table, row) {
    localUpsert(table, row);
    enqueue({ op: 'upsert', table: table, payload: row });
    await flushQueue();
  }
  async function remoteDelete(table, id) {
    localDelete(table, id);
    enqueue({ op: 'delete', table: table, id: id });
    await flushQueue();
  }

  /* ------------------------------- config init ---------------------------- */
  function getCreds() {
    var url = CFG.SUPABASE_URL || localStorage.getItem('braza_url') || '';
    var key = CFG.SUPABASE_ANON_KEY || localStorage.getItem('braza_key') || '';
    return { url: url, key: key };
  }

  function initSupabase() {
    var cr = getCreds();
    if (!cr.url || !cr.key) return false;
    supa = window.supabase.createClient(cr.url, cr.key, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    return true;
  }

  /* =========================== BOOTSTRAP ================================== */
  async function boot() {
    loadCache();
    if (!initSupabase()) { showSetup(); return; }
    var sess = await supa.auth.getSession();
    if (sess.data.session) { state.user = sess.data.session.user; await enterApp(); }
    else { showAuth(); }
    supa.auth.onAuthStateChange(function (_e, session) {
      if (session && !state.user) { state.user = session.user; enterApp(); }
      if (!session && state.user) { state.user = null; location.reload(); }
    });
    window.addEventListener('online', function () { state.online = true; updateSyncDot(); flushQueue(); refreshAll(); });
    window.addEventListener('offline', function () { state.online = false; updateSyncDot(); });
  }

  /* ----------------------------- SETUP screen ----------------------------- */
  function showSetup() {
    hide($('#auth')); hide($('#app')); show($('#setup'));
    $('#setupForm').onsubmit = function (e) {
      e.preventDefault();
      localStorage.setItem('braza_url', $('#supaUrl').value.trim());
      localStorage.setItem('braza_key', $('#supaKey').value.trim());
      location.reload();
    };
  }

  /* ------------------------------ AUTH screen ----------------------------- */
  var authMode = 'login';
  function showAuth() {
    hide($('#setup')); hide($('#app')); show($('#auth'));
    var seg = $('#authSeg');
    seg.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      authMode = b.dataset.mode;
      [].forEach.call(seg.children, function (c) { c.classList.toggle('active', c === b); });
      $('#authSubmit').textContent = authMode === 'login' ? 'Entrar' : 'Criar conta';
      $('#authPass').autocomplete = authMode === 'login' ? 'current-password' : 'new-password';
      $('#authMsg').textContent = '';
    };
    $('#forgotBtn').onclick = async function () {
      var email = $('#authEmail').value.trim();
      if (!email) { $('#authMsg').textContent = 'Digite seu e-mail acima primeiro.'; return; }
      var r = await supa.auth.resetPasswordForEmail(email, { redirectTo: location.href });
      $('#authMsg').textContent = r.error ? r.error.message : 'Enviamos um link de recuperação para seu e-mail.';
    };
    $('#authForm').onsubmit = async function (e) {
      e.preventDefault();
      var email = $('#authEmail').value.trim(), pass = $('#authPass').value;
      var btn = $('#authSubmit'); btn.disabled = true; var old = btn.textContent; btn.textContent = '...';
      var r;
      if (authMode === 'login') r = await supa.auth.signInWithPassword({ email: email, password: pass });
      else r = await supa.auth.signUp({ email: email, password: pass });
      btn.disabled = false; btn.textContent = old;
      if (r.error) { $('#authMsg').textContent = r.error.message; return; }
      if (authMode === 'signup' && !r.data.session) {
        $('#authMsg').textContent = 'Conta criada! Confirme pelo e-mail (se exigido) e faça login.';
      }
    };
  }

  /* ------------------------------ ENTER APP ------------------------------- */
  async function enterApp() {
    hide($('#setup')); hide($('#auth')); show($('#app'));
    bindNav();
    render(); // mostra cache imediatamente
    await refreshAll();
    subscribeRealtime();
    flushQueue();
    setTimeout(checkProLabore, 800);
  }

  async function refreshAll() {
    if (!supa || !navigator.onLine) { updateSyncDot(); return; }
    try {
      var res = await Promise.all([
        supa.from('config').select('*').maybeSingle(),
        supa.from('insumos').select('*').order('nome'),
        supa.from('custos_fixos').select('*').order('nome'),
        supa.from('canais').select('*').order('nome'),
        supa.from('produtos').select('*').order('nome'),
        supa.from('produto_insumos').select('*'),
        supa.from('historico_insumos').select('*').order('data', { ascending: false }).limit(50)
      ]);
      state.config = res[0].data || state.config;
      state.insumos = res[1].data || [];
      state.custos_fixos = res[2].data || [];
      state.canais = res[3].data || [];
      state.produtos = res[4].data || [];
      state.produto_insumos = res[5].data || [];
      state.historico_insumos = res[6].data || [];
      if (!state.config) await ensureConfig();
      saveCache(); updateSyncDot(); render();
    } catch (e) { console.warn(e); updateSyncDot(); }
  }

  async function ensureConfig() {
    var row = {
      user_id: state.user.id, meta_pedidos_mes: 0,
      cmv_limite_pct: CFG.CMV_LIMITE_PADRAO, margem_desejada_pct: 20,
      custo_variavel_padrao_pct: 4, canal_referencia_id: null
    };
    state.config = row;
    if (supa && navigator.onLine) { try { await supa.from('config').upsert(row); } catch (e) {} }
    saveCache();
  }

  function subscribeRealtime() {
    if (!supa) return;
    var ch = supa.channel('braza-rt');
    ['config', 'insumos', 'custos_fixos', 'canais', 'produtos', 'produto_insumos'].forEach(function (t) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, function () { refreshAll(); });
    });
    ch.subscribe();
  }

  function updateSyncDot() {
    var d = $('#syncDot'); if (!d) return;
    var pending = getQueue().length;
    if (!navigator.onLine) { d.className = 'badge warn'; d.innerHTML = '<span class="dot"></span>offline'; renderOfflinePill(true); }
    else if (pending) { d.className = 'badge warn'; d.innerHTML = '<span class="dot"></span>' + pending + ' p/ enviar'; renderOfflinePill(false); }
    else { d.className = 'badge ember'; d.innerHTML = '<span class="dot"></span>sync'; renderOfflinePill(false); }
  }
  function renderOfflinePill(on) {
    $('#offlinePill').innerHTML = on ? '<div class="offline-pill">Offline — alterações salvas no aparelho</div>' : '';
  }

  /* ============================= DERIVADOS =============================== */
  function cfg() { return state.config || { meta_pedidos_mes: 0, cmv_limite_pct: 35, margem_desejada_pct: 20, custo_variavel_padrao_pct: 4 }; }
  function insumoById(id) { return state.insumos.find(function (x) { return x.id === id; }); }
  function totalFixos() { return C.totalCustosFixos(state.custos_fixos); }
  function custoFixoRat() { return C.custoFixoRateado(totalFixos(), cfg().meta_pedidos_mes); }

  function itensDoProduto(prodId) {
    return state.produto_insumos.filter(function (pi) { return pi.produto_id === prodId; });
  }
  function produtosQueUsam(insumoId) {
    var ids = {};
    state.produto_insumos.forEach(function (pi) { if (pi.insumo_id === insumoId) ids[pi.produto_id] = 1; });
    return Object.keys(ids).length;
  }

  // Calcula tudo de um produto (CMV + custo total). Retorna objeto rico.
  function calcProduto(prod) {
    var cvPct = (prod.custo_variavel_pct == null) ? cfg().custo_variavel_padrao_pct : prod.custo_variavel_pct;
    var itens = itensDoProduto(prod.id).map(function (pi) {
      var ins = insumoById(pi.insumo_id);
      var cu = ins ? C.custosInsumo(ins) : null;
      return {
        pi: pi, insumo: ins,
        quantidadeBase: pi.quantidade_base,
        custoBaseUtil: cu ? cu.custoBaseUtil : 0,
        unidadeBase: ins ? C.unidadeBaseLabel(ins.unidade) : 'un',
        subtotal: (cu ? cu.custoBaseUtil : 0) * pi.quantidade_base
      };
    });
    var cmv = C.cmvProduto(itens, prod.embalagem_custo, cvPct);
    var fixoRat = custoFixoRat();
    return {
      cvPct: cvPct, itens: itens, cmv: cmv,
      custoFixoRat: fixoRat,
      custoTotal: cmv.cmv + fixoRat
    };
  }

  function canalRef() {
    var id = cfg().canal_referencia_id;
    return state.canais.find(function (c2) { return c2.id === id; }) || state.canais[0] || null;
  }

  // Ponto de equilíbrio: usa preço ideal de cada produto no canal de referência.
  function calcPontoEquilibrio() {
    var canal = canalRef();
    if (!canal || !state.produtos.length) return { ok: false, motivo: 'Cadastre produtos e um canal de venda.', canal: canal };
    var margem = cfg().margem_desejada_pct;
    var soma = 0, n = 0;
    state.produtos.forEach(function (p) {
      var cp = calcProduto(p);
      var pi = C.precoIdeal(cp.custoTotal, canal, margem);
      if (!pi.ok) return;
      var mc = C.margemContribuicao(pi.preco, cp.cmv, canal);
      soma += mc; n++;
    });
    if (!n) return { ok: false, motivo: 'Não foi possível precificar nenhum produto neste canal.', canal: canal };
    var mcMedia = soma / n;
    var pe = C.pontoEquilibrio(totalFixos(), mcMedia);
    return { ok: pe.ok, pedidos: pe.pedidos, mcMedia: mcMedia, canal: canal, motivo: pe.motivo };
  }

  /* =============================== ROUTER ================================ */
  function bindNav() {
    $('#bottomnav').onclick = function (e) {
      var b = e.target.closest('.navbtn'); if (!b) return;
      go(b.dataset.screen);
    };
    $('#fab').onclick = function () {
      if (state.screen === 'insumos') openInsumo();
      else if (state.screen === 'custos') openCusto();
      else if (state.screen === 'produtos') openProduto();
      else if (state.screen === 'canais') openCanal();
    };
  }
  function go(scr) {
    state.screen = scr;
    [].forEach.call($('#bottomnav').children, function (b) { b.classList.toggle('active', b.dataset.screen === scr); });
    // sub-telas (canais/config/etc.) mantêm "Mais" ativo
    if (['canais', 'config', 'marketing', 'export'].indexOf(scr) >= 0) {
      [].forEach.call($('#bottomnav').children, function (b) { b.classList.toggle('active', b.dataset.screen === 'mais'); });
    }
    render();
    document.querySelector('.screen-wrap').scrollTo({ top: 0 });
  }

  function render() {
    var root = $('#screenRoot'); if (!root) return;
    var fab = $('#fab');
    var withFab = ['insumos', 'custos', 'produtos', 'canais'];
    fab.classList.toggle('hidden', withFab.indexOf(state.screen) < 0);
    var fn = SCREENS[state.screen] || SCREENS.painel;
    root.innerHTML = fn();
    if (AFTER[state.screen]) AFTER[state.screen]();
  }

  /* =============================== SCREENS =============================== */
  var SCREENS = {};
  var AFTER = {};

  /* ----------------------------- PAINEL ----------------------------------- */
  SCREENS.painel = function () {
    var c = cfg();
    var tf = totalFixos();
    var fr = custoFixoRat();
    var pe = calcPontoEquilibrio();
    var nProd = state.produtos.length;

    // alertas de saúde
    var alerts = [];
    var proLab = state.custos_fixos.filter(function (x) { return x.tipo === 'pro_labore'; })
      .reduce(function (a, b) { return a + (b.valor_mensal || 0); }, 0);
    if (proLab <= 0) {
      alerts.push(alert('warn', 'Você não está se pagando',
        'Sem <b>pró-labore</b>, seu "lucro" é ilusão — você está trabalhando de graça. Cadastre em Custos.'));
    }
    if (!c.meta_pedidos_mes) {
      alerts.push(alert('info', 'Defina sua meta de pedidos',
        'Sem ela o custo fixo não é diluído nos preços. Ajuste em Mais → Configurações.'));
    } else if (pe.ok && c.meta_pedidos_mes < pe.pedidos) {
      alerts.push(alert('bad', 'Meta abaixo do ponto de equilíbrio',
        'Nesse volume você terá <b>prejuízo</b>. Você precisa vender pelo menos <b>' +
        Math.ceil(pe.pedidos) + ' pedidos/mês</b> (sua meta: ' + c.meta_pedidos_mes + ').'));
    }
    // produtos com CMV alto
    var cmvAltos = state.produtos.filter(function (p) {
      var cp = calcProduto(p); var canal = canalRef();
      if (!canal) return false;
      var pi = C.precoIdeal(cp.custoTotal, canal, c.margem_desejada_pct);
      if (!pi.ok) return false;
      return C.cmvPercentual(cp.cmv.cmv, pi.preco) > (c.cmv_limite_pct / 100);
    }).length;
    if (cmvAltos) alerts.push(alert('warn', cmvAltos + ' produto(s) com CMV alto',
      'Acima do limite de ' + c.cmv_limite_pct + '%. Veja em Produtos (marcados em vermelho).'));

    var peCard = pe.ok ? (
      '<div class="hero card">' +
        '<small>PONTO DE EQUILÍBRIO (' + esc(pe.canal.nome) + ')</small>' +
        '<div class="big tabnum">' + Math.ceil(pe.pedidos) + ' <span style="font-size:18px">pedidos/mês</span></div>' +
        '<small>Vender menos que isso = prejuízo. Margem de contribuição média ' + moeda(pe.mcMedia) + '/pedido.</small>' +
      '</div>'
    ) : (
      '<div class="card"><div class="card-head"><h3>Ponto de equilíbrio</h3></div>' +
      '<p class="muted small">' + esc(pe.motivo) + '</p></div>'
    );

    return '' +
      '<div class="screen">' +
      '<div class="screen-title"><div><h2>Painel</h2><p class="muted small">Visão geral à prova de prejuízo</p></div></div>' +
      (state.online ? '' : '<div class="alert warn mt2" style="margin-bottom:12px">' + ICN.warn + '<div>Você está offline. Mostrando os últimos dados sincronizados.</div></div>') +
      peCard +
      '<div class="stats mt3">' +
        stat('Custos fixos/mês', moeda(tf)) +
        stat('Custo fixo por pedido', c.meta_pedidos_mes ? moeda(fr) : '—') +
        stat('Produtos', String(nProd)) +
        stat('Insumos', String(state.insumos.length)) +
      '</div>' +
      (alerts.length ? '<div class="stack mt3">' + alerts.join('') + '</div>' :
        '<div class="alert ok mt3">' + ICN.ok + '<div>Tudo certo: pró-labore lançado, meta coerente e CMV saudável.</div></div>') +
      '<div class="card mt3"><div class="card-head"><h3>Atalhos</h3></div>' +
        '<div class="row wrap">' +
          '<button class="btn" data-go="produtos">Ver produtos & preços</button>' +
          '<button class="btn" data-go="marketing">' + ICN.spark + ' Ideias de IA</button>' +
          '<button class="btn ghost" data-go="config">Configurações</button>' +
        '</div></div>' +
      '</div>';
  };
  AFTER.painel = function () {
    [].forEach.call(document.querySelectorAll('[data-go]'), function (b) {
      b.onclick = function () { go(b.dataset.go); };
    });
  };

  function stat(label, value) {
    return '<div class="stat"><div class="label">' + esc(label) + '</div><div class="value tabnum">' + esc(value) + '</div></div>';
  }
  function alert(kind, title, body) {
    var icon = kind === 'bad' || kind === 'warn' ? ICN.warn : (kind === 'ok' ? ICN.ok : ICN.info);
    return '<div class="alert ' + kind + '">' + icon + '<div><b>' + title + '</b><br><span>' + body + '</span></div></div>';
  }

  /* ----------------------------- INSUMOS ---------------------------------- */
  SCREENS.insumos = function () {
    var items = state.insumos.map(function (ins) {
      var cu = C.custosInsumo(ins);
      var perda = ins.fator_perda_pct > 0;
      return '<div class="item">' +
        '<div class="meta"><div class="name">' + esc(ins.nome) + '</div>' +
        '<div class="sub tabnum">' + moeda(cu.custoCompra) + '/' + esc(ins.unidade) +
        (perda ? ' · com perda ' + num(ins.fator_perda_pct) + '%: <b style="color:var(--ember)">' + moeda(cu.custoCompraUtil) + '/' + esc(ins.unidade) + '</b>' : '') +
        '</div></div>' +
        '<div class="actions">' +
          btnIcon('edit', 'editInsumo', ins.id) +
          btnIcon('trash', 'delInsumo', ins.id, 'danger') +
        '</div></div>';
    }).join('');
    return screenWrap('Insumos', 'Matéria-prima e custo por unidade (com perda)',
      state.insumos.length ? '<div class="card">' + items + '</div>'
        : empty('Nenhum insumo ainda', 'Toque em + para cadastrar arroz, frango, embalagem...'));
  };
  AFTER.insumos = function () { bindRowActions(); };

  /* ----------------------------- CUSTOS ----------------------------------- */
  SCREENS.custos = function () {
    var tf = totalFixos();
    var labelTipo = { fixo: 'Fixo', pro_labore: 'Pró-labore', salario: 'Salário' };
    var items = state.custos_fixos.map(function (c2) {
      var ef = C.valorEfetivoCustoFixo(c2);
      var extra = c2.tipo === 'salario' && c2.encargos_pct > 0
        ? ' (' + moeda(c2.valor_mensal) + ' + ' + num(c2.encargos_pct) + '% encargos)' : '';
      return '<div class="item"><div class="meta">' +
        '<div class="name">' + esc(c2.nome) + ' <span class="badge ' + (c2.tipo === 'pro_labore' ? 'ember' : 'warn') + '" style="font-size:10px;padding:2px 7px">' + (labelTipo[c2.tipo] || 'Fixo') + '</span></div>' +
        '<div class="sub tabnum">' + moeda(ef) + '/mês' + extra + '</div></div>' +
        '<div class="actions">' + btnIcon('edit', 'editCusto', c2.id) + btnIcon('trash', 'delCusto', c2.id, 'danger') + '</div></div>';
    }).join('');
    var proLab = state.custos_fixos.some(function (x) { return x.tipo === 'pro_labore' && x.valor_mensal > 0; });
    return screenWrap('Custos fixos', 'Grupo B — diluídos por pedido (rateio)',
      (proLab ? '' : '<div class="alert warn" style="margin-bottom:12px">' + ICN.warn +
        '<div><b>Você não está se pagando.</b> Sem pró-labore, seu lucro é ilusão — você trabalha de graça. Toque em + e escolha "Pró-labore".</div></div>') +
      (state.custos_fixos.length
        ? '<div class="card"><div class="card-head between"><h3>Total mensal</h3><span class="badge ember tabnum">' + moeda(tf) + '</span></div>' + items + '</div>'
        : empty('Nenhum custo fixo', 'Cadastre aluguel, luz, pró-labore, salário...')));
  };
  AFTER.custos = function () { bindRowActions(); };

  /* ----------------------------- CANAIS ----------------------------------- */
  SCREENS.canais = function () {
    var ref = cfg().canal_referencia_id;
    var items = state.canais.map(function (c2) {
      var cob = C.coberturaEntrega(c2);
      var temEntrega = (c2.taxa_entrega_cliente || c2.custo_entrega_medio);
      return '<div class="item"><div class="meta">' +
        '<div class="name">' + esc(c2.nome) + (c2.id === ref ? ' <span class="badge ember" style="font-size:10px;padding:2px 7px">referência</span>' : '') + '</div>' +
        '<div class="sub tabnum">comissão ' + num(c2.comissao_pct) + '% · imposto ' + num(c2.imposto_pct) + '% · cartão ' + num(c2.taxa_cartao_pct) + '%' +
        (temEntrega ? '<br>entrega: cliente ' + moeda(c2.taxa_entrega_cliente) + ' vs custo ' + moeda(c2.custo_entrega_medio) +
          (cob.cobre ? ' <span style="color:var(--ok)">cobre ✓</span>' : ' <span style="color:var(--bad)">falta ' + moeda(-cob.saldo) + '</span>') : '') +
        '</div></div>' +
        '<div class="actions">' + btnIcon('edit', 'editCanal', c2.id) + btnIcon('trash', 'delCanal', c2.id, 'danger') + '</div></div>';
    }).join('');
    return screenWrap('Canais de venda', 'Site, iFood, WhatsApp... cada um com suas taxas',
      (state.canais.length ? '<div class="card">' + items + '</div>'
        : empty('Nenhum canal', 'Cadastre Site Próprio, iFood, balcão...')));
  };
  AFTER.canais = function () { bindRowActions(); };

  /* ----------------------------- PRODUTOS --------------------------------- */
  SCREENS.produtos = function () {
    var c = cfg();
    if (!state.produtos.length) {
      return screenWrap('Produtos', 'Ficha técnica, CMV e preço ideal por canal',
        empty('Nenhum produto', 'Toque em + para montar sua primeira ficha técnica.'));
    }
    if (!state.canais.length) {
      return screenWrap('Produtos', 'Ficha técnica, CMV e preço ideal por canal',
        '<div class="alert info" style="margin-bottom:12px">' + ICN.info + '<div>Cadastre ao menos um <b>canal de venda</b> (Mais → Canais) para ver os preços ideais.</div></div>' +
        produtosCards());
    }
    return screenWrap('Produtos', 'Ficha técnica, CMV e preço ideal por canal', produtosCards());
  };
  function produtosCards() {
    var c = cfg();
    return state.produtos.map(function (p) {
      var cp = calcProduto(p);
      var canal = canalRef();
      var cmvP = canal ? C.cmvPercentual(cp.cmv.cmv, (C.precoIdeal(cp.custoTotal, canal, c.margem_desejada_pct).preco || 0)) : 0;
      var status = C.statusCMV(cmvP, c.cmv_limite_pct);
      var badge = '<span class="badge ' + (status === 'ok' ? 'ok' : status === 'alerta' ? 'warn' : 'bad') + '"><span class="dot"></span>CMV ' + pct(cmvP) + '</span>';
      // chips de preço por canal
      var chips = state.canais.map(function (cn) {
        var pi = C.precoIdeal(cp.custoTotal, cn, c.margem_desejada_pct);
        if (!pi.ok) return '<div class="pricechip block-bad"><div class="ch">' + esc(cn.nome) + '</div><div class="pr" style="font-size:13px;color:var(--bad)">trava</div></div>';
        return '<div class="pricechip"><div class="ch">' + esc(cn.nome) + '</div><div class="pr tabnum">' + moeda(pi.preco) + '</div></div>';
      }).join('');
      return '<div class="card">' +
        '<div class="card-head"><h3>' + esc(p.nome) + '</h3>' + badge + '</div>' +
        '<div class="row between small muted"><span>CMV ' + moeda(cp.cmv.cmv) + ' + rateio ' + moeda(cp.custoFixoRat) + '</span><span>custo total ' + moeda(cp.custoTotal) + '</span></div>' +
        '<div class="chips mt3">' + (chips || '<span class="muted small">sem canais</span>') + '</div>' +
        '<div class="row wrap mt3">' +
          '<button class="btn sm" data-act="detProduto" data-id="' + p.id + '">Memorial & detalhes</button>' +
          '<button class="btn sm ghost" data-act="simProduto" data-id="' + p.id + '">Simulador</button>' +
          '<span class="grow"></span>' +
          btnIcon('edit', 'editProduto', p.id) + btnIcon('trash', 'delProduto', p.id, 'danger') +
        '</div>' +
      '</div>';
    }).join('');
  }
  AFTER.produtos = function () { bindRowActions(); };

  /* ------------------------------- MAIS ----------------------------------- */
  SCREENS.mais = function () {
    var email = state.user ? state.user.email : '';
    function row(scr, title, sub) {
      return '<button class="item" data-go="' + scr + '" style="width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--border-soft);cursor:pointer">' +
        '<div class="meta"><div class="name">' + title + '</div><div class="sub">' + sub + '</div></div>' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button>';
    }
    return '<div class="screen"><div class="screen-title"><div><h2>Mais</h2><p class="muted small">' + esc(email) + '</p></div></div>' +
      '<div class="card" style="padding:4px 16px">' +
        row('canais', 'Canais de venda', 'Taxas de iFood, site, balcão...') +
        row('config', 'Configurações', 'Meta de pedidos, margem, limite de CMV') +
        row('marketing', 'Ideias de promoção (IA)', 'Promoções e marketing inteligentes') +
        row('export', 'Exportar / Backup', 'CSV e relatório em PDF') +
      '</div>' +
      '<div class="card mt3"><div class="card-head"><h3>Sistema</h3></div>' +
        '<div class="row wrap">' +
          '<button class="btn ghost sm" id="runTests">Rodar testes de cálculo</button>' +
          '<button class="btn danger sm" id="logoutBtn">Sair da conta</button>' +
        '</div><p class="tiny dim mt2" id="testOut"></p></div>' +
    '</div>';
  };
  AFTER.mais = function () {
    [].forEach.call(document.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { go(b.dataset.go); }; });
    $('#logoutBtn').onclick = async function () {
      if (!confirm('Sair da conta neste aparelho?')) return;
      await supa.auth.signOut(); location.reload();
    };
    $('#runTests').onclick = function () {
      var r = C.runSelfTests();
      $('#testOut').innerHTML = (r.failed ? '<span style="color:var(--bad)">' : '<span style="color:var(--ok)">') +
        r.passed + ' testes OK, ' + r.failed + ' falhas. (detalhes no console)</span>';
    };
  };

  /* ------------------------------ CONFIG ---------------------------------- */
  SCREENS.config = function () {
    var c = cfg();
    var canalOpts = state.canais.map(function (cn) {
      return '<option value="' + cn.id + '"' + (cn.id === c.canal_referencia_id ? ' selected' : '') + '>' + esc(cn.nome) + '</option>';
    }).join('');
    return '<div class="screen"><div class="screen-title"><div><h2>Configurações</h2><p class="muted small">Parâmetros dos cálculos</p></div></div>' +
      '<div class="alert info" style="margin-bottom:12px">' + ICN.info + '<div>Negócio abrindo agora? A <b>meta de pedidos</b> é uma estimativa. Depois do 1º mês real, volte e ajuste com o volume verdadeiro.</div></div>' +
      '<form id="cfgForm" class="card stack">' +
        field('Meta de pedidos por mês', 'metaPedidos', c.meta_pedidos_mes, 'number', 'Só para diluir o custo fixo — não registra vendas.') +
        field('Margem de lucro desejada (%)', 'margem', c.margem_desejada_pct, 'number', 'Embutida no preço via markup divisor.') +
        field('Limite saudável de CMV (%)', 'cmvLimite', c.cmv_limite_pct, 'number', 'Acima disso, o produto fica vermelho.') +
        field('Custo variável padrão "por olho" (%)', 'cvPadrao', c.custo_variavel_padrao_pct, 'number', 'Tempero, óleo, gás. Pode sobrescrever por produto.') +
        '<label class="field"><span class="lbl">Canal de referência (ponto de equilíbrio)</span>' +
          '<select id="cfgCanalRef">' + (canalOpts || '<option value="">— cadastre um canal —</option>') + '</select></label>' +
        '<button class="btn primary block">Salvar configurações</button>' +
      '</form></div>';
  };
  AFTER.config = function () {
    $('#cfgForm').onsubmit = async function (e) {
      e.preventDefault();
      var row = Object.assign({}, state.config, {
        user_id: state.user.id,
        meta_pedidos_mes: Math.round(parseNum($('#metaPedidos').value)),
        margem_desejada_pct: parseNum($('#margem').value),
        cmv_limite_pct: parseNum($('#cmvLimite').value),
        custo_variavel_padrao_pct: parseNum($('#cvPadrao').value),
        canal_referencia_id: $('#cfgCanalRef').value || null
      });
      state.config = row;
      await remoteUpsert('config', row);
      toast('Configurações salvas ✓', 'ok');
      go('painel');
    };
  };

  /* ----------------------------- MARKETING (IA) --------------------------- */
  SCREENS.marketing = function () {
    return '<div class="screen"><div class="screen-title"><div><h2>Ideias de IA</h2><p class="muted small">Promoções e marketing com base nas suas margens reais</p></div></div>' +
      '<div class="card"><div class="card-head"><h3>' + ICN.spark + ' Gerar sugestões</h3></div>' +
        '<p class="muted small">A IA recebe seus produtos e margens líquidas reais e nunca sugere desconto que gere prejuízo.</p>' +
        '<div class="seg mt3" id="aiKind"><button class="active" data-k="promo">Promoções da semana</button><button data-k="mkt">Marketing</button></div>' +
        '<button class="btn primary block mt3" id="aiRun">' + ICN.spark + ' Gerar ideias</button>' +
        '<p class="tiny dim mt2">Usa a API do Claude (' + esc(CFG.AI_MODEL) + '). Sua chave fica salva só neste aparelho.</p>' +
      '</div>' +
      '<div id="aiResult" class="mt3"></div></div>';
  };
  AFTER.marketing = function () {
    var kind = 'promo';
    $('#aiKind').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; [].forEach.call($('#aiKind').children, function (x) { x.classList.toggle('active', x === b); }); };
    $('#aiRun').onclick = function () { runAI(kind); };
  };

  /* ------------------------------ EXPORT ---------------------------------- */
  SCREENS.export = function () {
    return '<div class="screen"><div class="screen-title"><div><h2>Exportar / Backup</h2><p class="muted small">Para backup ou enviar ao contador</p></div></div>' +
      '<div class="card stack">' +
        '<button class="btn block" id="expCsv">Baixar tudo em CSV</button>' +
        '<button class="btn block" id="expPdf">Gerar relatório (PDF / imprimir)</button>' +
        '<p class="tiny dim">O CSV inclui insumos, custos, canais, produtos e fichas técnicas. O PDF abre a janela de impressão (escolha "Salvar como PDF").</p>' +
      '</div></div>';
  };
  AFTER.export = function () {
    $('#expCsv').onclick = exportCSV;
    $('#expPdf').onclick = exportPDF;
  };

  /* ============================ HELPERS UI =============================== */
  function screenWrap(title, sub, body) {
    return '<div class="screen"><div class="screen-title"><div><h2>' + esc(title) + '</h2><p class="muted small">' + esc(sub) + '</p></div></div>' + body + '</div>';
  }
  function empty(t, s) { return '<div class="empty">' + ICN.empty + '<div style="font-weight:600;color:var(--text-2)">' + esc(t) + '</div><div class="small">' + esc(s) + '</div></div>'; }
  function btnIcon(icon, act, id, cls) { return '<button class="iconbtn ' + (cls || '') + '" data-act="' + act + '" data-id="' + id + '">' + ICN[icon] + '</button>'; }
  function field(label, id, val, type, hint, suffix) {
    var input = '<input id="' + id + '" type="' + (type || 'text') + '" ' + (type === 'number' ? 'inputmode="decimal" step="any"' : '') + ' value="' + esc(val == null ? '' : val) + '" />';
    if (suffix) input = '<div class="inline-suffix">' + input + '<span class="suffix">' + esc(suffix) + '</span></div>';
    return '<label class="field"><span class="lbl">' + esc(label) + '</span>' + input + (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</label>';
  }

  function bindRowActions() {
    [].forEach.call(document.querySelectorAll('[data-act]'), function (b) {
      b.onclick = function () {
        var id = b.dataset.id, a = b.dataset.act;
        var map = {
          editInsumo: function () { openInsumo(insumoById(id)); },
          delInsumo: function () { confirmDel('insumos', id, 'Excluir este insumo?'); },
          editCusto: function () { openCusto(find('custos_fixos', id)); },
          delCusto: function () { confirmDel('custos_fixos', id, 'Excluir este custo?'); },
          editCanal: function () { openCanal(find('canais', id)); },
          delCanal: function () { confirmDel('canais', id, 'Excluir este canal?'); },
          editProduto: function () { openProduto(find('produtos', id)); },
          delProduto: function () { confirmDel('produtos', id, 'Excluir este produto e sua ficha?'); },
          detProduto: function () { detalheProduto(id); },
          simProduto: function () { simuladorProduto(id); }
        };
        if (map[a]) map[a]();
      };
    });
  }
  function find(t, id) { return state[t].find(function (x) { return x.id === id; }); }
  async function confirmDel(table, id, msg) {
    if (!confirm(msg)) return;
    await remoteDelete(table, id);
    if (table === 'produtos') { // limpa ficha técnica
      var its = itensDoProduto(id);
      for (var i = 0; i < its.length; i++) await remoteDelete('produto_insumos', its[i].id);
    }
    toast('Excluído', 'ok'); updateSyncDot(); render();
  }

  /* ============================== MODAIS ================================= */
  function openModal(html) {
    $('#modalRoot').innerHTML = '<div class="scrim"><div class="sheet"><div class="grab"></div>' + html + '</div></div>';
    var scrim = $('#modalRoot .scrim');
    scrim.onclick = function (e) { if (e.target === scrim) closeModal(); };
  }
  function closeModal() { $('#modalRoot').innerHTML = ''; }

  /* ----- insumo ----- */
  function openInsumo(ins) {
    ins = ins || {};
    var unidades = ['kg', 'g', 'L', 'ml', 'un', 'pacote'];
    var opts = unidades.map(function (u) { return '<option' + (ins.unidade === u ? ' selected' : '') + '>' + u + '</option>'; }).join('');
    openModal('<h3>' + (ins.id ? 'Editar' : 'Novo') + ' insumo</h3>' +
      '<form id="insForm" class="stack">' +
        field('Nome', 'iNome', ins.nome, 'text', '') +
        '<div class="grid2">' +
          '<label class="field"><span class="lbl">Unidade de compra</span><select id="iUnid">' + opts + '</select></label>' +
          field('Quantidade comprada', 'iQtd', ins.quantidade, 'number', '') +
        '</div>' +
        field('Preço pago (R$)', 'iPreco', ins.preco, 'number', 'Pelo total da quantidade acima') +
        field('Fator de perda (%)', 'iPerda', ins.fator_perda_pct, 'number', 'Opcional. Ex.: carne perde 8% ao moer.') +
        '<div id="iPreview" class="memo"></div>' +
        '<button class="btn primary block">' + (ins.id ? 'Salvar' : 'Cadastrar') + '</button>' +
      '</form>');
    function preview() {
      var tmp = { unidade: $('#iUnid').value, quantidade: parseNum($('#iQtd').value), preco: parseNum($('#iPreco').value), fator_perda_pct: parseNum($('#iPerda').value) };
      var cu = C.custosInsumo(tmp);
      $('#iPreview').innerHTML =
        '<div class="ln"><span>Custo de compra</span><span class="tabnum">' + moeda(cu.custoCompra) + '/' + tmp.unidade + '</span></div>' +
        '<div class="ln"><span>Custo real (após perda)</span><span class="tabnum">' + moeda(cu.custoCompraUtil) + '/' + tmp.unidade + '</span></div>' +
        '<div class="ln"><span>Usado na ficha (por ' + cu.unidadeBase + ')</span><span class="tabnum">' + moeda(cu.custoBaseUtil) + '/' + cu.unidadeBase + '</span></div>';
    }
    ['iUnid', 'iQtd', 'iPreco', 'iPerda'].forEach(function (id) { $('#' + id).oninput = preview; $('#' + id).onchange = preview; });
    preview();
    $('#insForm').onsubmit = async function (e) {
      e.preventDefault();
      var oldPrice = ins.preco;
      var row = {
        id: ins.id || uuid(), user_id: state.user.id,
        nome: $('#iNome').value.trim(), unidade: $('#iUnid').value,
        quantidade: parseNum($('#iQtd').value), preco: parseNum($('#iPreco').value),
        fator_perda_pct: parseNum($('#iPerda').value)
      };
      if (!row.nome) return;
      await remoteUpsert('insumos', row);
      closeModal(); render(); updateSyncDot();
      if (ins.id && oldPrice && oldPrice !== row.preco) {
        var n = produtosQueUsam(row.id);
        var v = ((row.preco - oldPrice) / oldPrice) * 100;
        toast(row.nome + (v > 0 ? ' subiu ' : ' caiu ') + num(Math.abs(v)) + '% → ' + n + ' produto(s) recalculados', 'ok');
      } else toast('Insumo salvo ✓', 'ok');
    };
  }

  /* ----- custo fixo ----- */
  function openCusto(c2) {
    c2 = c2 || { tipo: 'fixo' };
    var tipos = [['fixo', 'Custo fixo'], ['pro_labore', 'Pró-labore (seu sustento)'], ['salario', 'Salário de funcionário']];
    var opts = tipos.map(function (t) { return '<option value="' + t[0] + '"' + (c2.tipo === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('');
    openModal('<h3>' + (c2.id ? 'Editar' : 'Novo') + ' custo</h3>' +
      '<form id="cstForm" class="stack">' +
        field('Nome', 'cNome', c2.nome, 'text') +
        '<label class="field"><span class="lbl">Tipo</span><select id="cTipo">' + opts + '</select></label>' +
        field('Categoria', 'cCat', c2.categoria, 'text', 'Ex.: aluguel, energia, água...') +
        field('Valor mensal (R$)', 'cValor', c2.valor_mensal, 'number') +
        '<div id="cEncWrap">' + field('Encargos (%)', 'cEnc', c2.encargos_pct == null ? 70 : c2.encargos_pct, 'number', 'CLT: FGTS, 13º, férias, INSS ≈ 70%. Multiplica o salário.') + '</div>' +
        '<div id="cInfo" class="memo"></div>' +
        '<button class="btn primary block">' + (c2.id ? 'Salvar' : 'Cadastrar') + '</button>' +
      '</form>');
    function upd() {
      var tipo = $('#cTipo').value;
      $('#cEncWrap').style.display = tipo === 'salario' ? '' : 'none';
      var tmp = { tipo: tipo, valor_mensal: parseNum($('#cValor').value), encargos_pct: parseNum($('#cEnc').value) };
      var ef = C.valorEfetivoCustoFixo(tmp);
      var msg = tipo === 'salario'
        ? '<div class="ln"><span>Salário</span><span class="tabnum">' + moeda(tmp.valor_mensal) + '</span></div><div class="ln total"><span>Custo real no rateio</span><span class="tabnum">' + moeda(ef) + '</span></div>'
        : tipo === 'pro_labore'
          ? '<div class="ln"><span>Seu pagamento mensal entra 100% no rateio.</span></div>'
          : '<div class="ln"><span>Entra integral no rateio.</span></div>';
      $('#cInfo').innerHTML = msg;
    }
    ['cTipo', 'cValor', 'cEnc'].forEach(function (id) { $('#' + id).oninput = upd; $('#' + id).onchange = upd; });
    upd();
    $('#cstForm').onsubmit = async function (e) {
      e.preventDefault();
      var row = {
        id: c2.id || uuid(), user_id: state.user.id, nome: $('#cNome').value.trim(),
        tipo: $('#cTipo').value, categoria: $('#cCat').value.trim(),
        valor_mensal: parseNum($('#cValor').value), encargos_pct: $('#cTipo').value === 'salario' ? parseNum($('#cEnc').value) : 0
      };
      if (!row.nome) return;
      await remoteUpsert('custos_fixos', row);
      closeModal(); render(); updateSyncDot(); toast('Custo salvo ✓', 'ok');
    };
  }

  /* ----- canal ----- */
  function openCanal(c2) {
    c2 = c2 || {};
    openModal('<h3>' + (c2.id ? 'Editar' : 'Novo') + ' canal</h3>' +
      '<form id="cnForm" class="stack">' +
        field('Nome', 'cnNome', c2.nome, 'text', 'Ex.: iFood, Site Próprio, Balcão') +
        '<div class="grid2">' +
          field('Comissão (%)', 'cnCom', c2.comissao_pct, 'number') +
          field('Imposto (%)', 'cnImp', c2.imposto_pct, 'number') +
        '</div>' +
        field('Taxa de cartão/pagamento (%)', 'cnCard', c2.taxa_cartao_pct, 'number') +
        '<div class="grid2">' +
          field('Entrega cobrada do cliente (R$)', 'cnTax', c2.taxa_entrega_cliente, 'number', 'Opcional') +
          field('Custo médio de entrega (R$)', 'cnCusto', c2.custo_entrega_medio, 'number', 'Gasolina/motoboy') +
        '</div>' +
        '<button class="btn primary block">' + (c2.id ? 'Salvar' : 'Cadastrar') + '</button>' +
      '</form>');
    $('#cnForm').onsubmit = async function (e) {
      e.preventDefault();
      var row = {
        id: c2.id || uuid(), user_id: state.user.id, nome: $('#cnNome').value.trim(),
        comissao_pct: parseNum($('#cnCom').value), imposto_pct: parseNum($('#cnImp').value),
        taxa_cartao_pct: parseNum($('#cnCard').value), taxa_entrega_cliente: parseNum($('#cnTax').value),
        custo_entrega_medio: parseNum($('#cnCusto').value)
      };
      if (!row.nome) return;
      await remoteUpsert('canais', row);
      // se for o primeiro canal, vira referência
      if (!cfg().canal_referencia_id) { var cf = Object.assign({}, state.config, { canal_referencia_id: row.id, user_id: state.user.id }); state.config = cf; await remoteUpsert('config', cf); }
      closeModal(); render(); updateSyncDot(); toast('Canal salvo ✓', 'ok');
    };
  }

  /* ----- produto (ficha técnica) ----- */
  function openProduto(p) {
    p = p || {};
    var isEdit = !!p.id;
    var pid = p.id || uuid();
    // itens em memória (cópia editável)
    var linhas = isEdit ? itensDoProduto(pid).map(function (x) { return { id: x.id, insumo_id: x.insumo_id, quantidade_base: x.quantidade_base }; }) : [];

    function insumoOpts(sel) {
      if (!state.insumos.length) return '<option value="">— cadastre insumos primeiro —</option>';
      return '<option value="">escolha...</option>' + state.insumos.map(function (i) {
        return '<option value="' + i.id + '"' + (i.id === sel ? ' selected' : '') + '>' + esc(i.nome) + ' (' + C.unidadeBaseLabel(i.unidade) + ')</option>';
      }).join('');
    }
    function draw() {
      var rows = linhas.map(function (ln, idx) {
        var ins = insumoById(ln.insumo_id);
        var base = ins ? C.unidadeBaseLabel(ins.unidade) : 'un';
        var sub = ins ? C.custosInsumo(ins).custoBaseUtil * (ln.quantidade_base || 0) : 0;
        return '<div class="item" style="gap:8px">' +
          '<select data-ln="' + idx + '" data-f="insumo" style="flex:2">' + insumoOpts(ln.insumo_id) + '</select>' +
          '<div class="inline-suffix" style="flex:1"><input data-ln="' + idx + '" data-f="qtd" type="number" inputmode="decimal" step="any" value="' + (ln.quantidade_base || '') + '" placeholder="0" /><span class="suffix">' + base + '</span></div>' +
          '<span class="small tabnum muted" style="width:64px;text-align:right">' + moeda(sub) + '</span>' +
          '<button type="button" class="iconbtn danger" data-rm="' + idx + '">' + ICN.trash + '</button>' +
        '</div>';
      }).join('');
      $('#fichaList').innerHTML = rows || '<p class="muted small">Nenhum item. Adicione insumos abaixo.</p>';
      bindFicha();
      drawPreview();
    }
    function drawPreview() {
      var emb = parseNum($('#pEmb').value);
      var cv = $('#pCv').value === '' ? cfg().custo_variavel_padrao_pct : parseNum($('#pCv').value);
      var itens = linhas.map(function (ln) {
        var ins = insumoById(ln.insumo_id);
        return { quantidadeBase: ln.quantidade_base || 0, custoBaseUtil: ins ? C.custosInsumo(ins).custoBaseUtil : 0 };
      });
      var cmv = C.cmvProduto(itens, emb, cv);
      var fr = custoFixoRat();
      $('#pPreview').innerHTML =
        '<div class="ln"><span>Insumos</span><span class="tabnum">' + moeda(cmv.custoInsumos) + '</span></div>' +
        '<div class="ln"><span>+ Variável "por olho" (' + num(cv) + '%)</span><span class="tabnum">' + moeda(cmv.custoVariavel) + '</span></div>' +
        '<div class="ln"><span>+ Embalagem</span><span class="tabnum">' + moeda(cmv.custoEmbalagem) + '</span></div>' +
        '<div class="ln total"><span>CMV do produto</span><span class="tabnum">' + moeda(cmv.cmv) + '</span></div>' +
        '<div class="ln"><span>+ Custo fixo rateado</span><span class="tabnum">' + moeda(fr) + '</span></div>' +
        '<div class="ln total"><span>Custo total</span><span class="tabnum">' + moeda(cmv.cmv + fr) + '</span></div>';
    }
    function bindFicha() {
      [].forEach.call(document.querySelectorAll('#fichaList [data-ln]'), function (el) {
        el.onchange = el.oninput = function () {
          var i = +el.dataset.ln;
          if (el.dataset.f === 'insumo') { linhas[i].insumo_id = el.value; draw(); }
          else linhas[i].quantidade_base = parseNum(el.value);
          drawPreview();
        };
      });
      [].forEach.call(document.querySelectorAll('#fichaList [data-rm]'), function (el) {
        el.onclick = function () { linhas.splice(+el.dataset.rm, 1); draw(); };
      });
    }

    openModal('<h3>' + (isEdit ? 'Editar' : 'Novo') + ' produto</h3>' +
      '<form id="prodForm" class="stack">' +
        field('Nome do produto', 'pNome', p.nome, 'text', 'Ex.: Marmitex Grande') +
        '<div class="grid2">' +
          field('Embalagem (R$)', 'pEmb', p.embalagem_custo, 'number', 'Por unidade') +
          field('Variável por olho (%)', 'pCv', p.custo_variavel_pct, 'number', 'Vazio = padrão (' + num(cfg().custo_variavel_padrao_pct) + '%)') +
        '</div>' +
        '<div class="card-head"><h3 style="font-size:15px">Ficha técnica</h3></div>' +
        '<div id="fichaList"></div>' +
        '<button type="button" class="btn ghost sm" id="addLinha">+ Adicionar insumo</button>' +
        '<div id="pPreview" class="memo"></div>' +
        '<button class="btn primary block">' + (isEdit ? 'Salvar' : 'Cadastrar') + '</button>' +
      '</form>');
    $('#addLinha').onclick = function () { linhas.push({ insumo_id: '', quantidade_base: 0 }); draw(); };
    $('#pEmb').oninput = $('#pCv').oninput = drawPreview;
    draw();

    $('#prodForm').onsubmit = async function (e) {
      e.preventDefault();
      var row = {
        id: pid, user_id: state.user.id, nome: $('#pNome').value.trim(),
        embalagem_custo: parseNum($('#pEmb').value),
        custo_variavel_pct: $('#pCv').value === '' ? null : parseNum($('#pCv').value)
      };
      if (!row.nome) return;
      await remoteUpsert('produtos', row);
      // sincroniza linhas: apaga as antigas, grava as novas válidas
      var antigas = isEdit ? itensDoProduto(pid) : [];
      for (var a = 0; a < antigas.length; a++) await remoteDelete('produto_insumos', antigas[a].id);
      for (var i = 0; i < linhas.length; i++) {
        if (!linhas[i].insumo_id || !linhas[i].quantidade_base) continue;
        await remoteUpsert('produto_insumos', {
          id: linhas[i].id || uuid(), user_id: state.user.id, produto_id: pid,
          insumo_id: linhas[i].insumo_id, quantidade_base: linhas[i].quantidade_base
        });
      }
      closeModal(); render(); updateSyncDot(); toast('Produto salvo ✓', 'ok');
    };
  }

  /* ----- detalhe / memorial do produto ----- */
  function detalheProduto(id) {
    var p = find('produtos', id); if (!p) return;
    var c = cfg();
    var cp = calcProduto(p);
    var itens = cp.itens.map(function (it) {
      return '<div class="ln"><span>' + esc(it.insumo ? it.insumo.nome : '?') + ' · ' + num(it.quantidadeBase) + it.unidadeBase + '</span><span class="tabnum">' + moeda(it.subtotal) + '</span></div>';
    }).join('');
    var canaisHtml = state.canais.map(function (cn) {
      var pi = C.precoIdeal(cp.custoTotal, cn, c.margem_desejada_pct);
      if (!pi.ok) {
        return '<div class="memo" style="border-color:rgba(239,68,68,.4)"><div class="ln total" style="color:var(--bad)">' + esc(cn.nome) + ': ' + esc(pi.motivo) + '</div></div>';
      }
      var cmvP = C.cmvPercentual(cp.cmv.cmv, pi.preco);
      var st = C.statusCMV(cmvP, c.cmv_limite_pct);
      return '<div class="memo mt2">' +
        '<div class="ln total"><span>' + esc(cn.nome) + '</span><span class="tabnum" style="color:var(--ember)">' + moeda(pi.preco) + '</span></div>' +
        '<div class="ln"><span class="op">custo total</span><span class="tabnum">' + moeda(cp.custoTotal) + '</span></div>' +
        '<div class="ln"><span class="op">soma % (com.+imp.+cartão+margem)</span><span class="tabnum">' + pct(pi.soma) + '</span></div>' +
        '<div class="ln"><span class="op">divisor (1 − soma)</span><span class="tabnum">' + num(pi.divisor) + '</span></div>' +
        '<div class="ln"><span class="op">preço = custo ÷ divisor</span><span class="tabnum">' + moeda(cp.custoTotal) + ' ÷ ' + num(pi.divisor) + '</span></div>' +
        '<div class="ln"><span>CMV neste preço</span><span class="badge ' + (st === 'ok' ? 'ok' : st === 'alerta' ? 'warn' : 'bad') + '">' + pct(cmvP) + '</span></div>' +
      '</div>';
    }).join('');
    openModal('<h3>' + esc(p.nome) + '</h3>' +
      '<div class="memo">' + (itens || '<div class="ln">sem itens</div>') +
        '<div class="ln"><span>+ Variável (' + num(cp.cvPct) + '%)</span><span class="tabnum">' + moeda(cp.cmv.custoVariavel) + '</span></div>' +
        '<div class="ln"><span>+ Embalagem</span><span class="tabnum">' + moeda(cp.cmv.custoEmbalagem) + '</span></div>' +
        '<div class="ln total"><span>CMV</span><span class="tabnum">' + moeda(cp.cmv.cmv) + '</span></div>' +
        '<div class="ln"><span>+ Custo fixo rateado</span><span class="tabnum">' + moeda(cp.custoFixoRat) + '</span></div>' +
        '<div class="ln total"><span>Custo total</span><span class="tabnum">' + moeda(cp.custoTotal) + '</span></div>' +
      '</div>' +
      '<h3 style="font-size:15px;margin:18px 0 0">Preço ideal por canal (markup divisor)</h3>' +
      (canaisHtml || '<p class="muted small">Cadastre canais para ver os preços.</p>') +
      '<button class="btn block mt3" onclick="document.getElementById(\'modalRoot\').innerHTML=\'\'">Fechar</button>');
  }

  /* ----- simulador de margem ----- */
  function simuladorProduto(id) {
    var p = find('produtos', id); if (!p) return;
    var cp = calcProduto(p);
    var canalOpts = state.canais.map(function (cn) { return '<option value="' + cn.id + '">' + esc(cn.nome) + '</option>'; }).join('');
    if (!canalOpts) { openModal('<h3>Simulador</h3><p class="muted">Cadastre um canal primeiro.</p><button class="btn block mt3" onclick="document.getElementById(\'modalRoot\').innerHTML=\'\'">Fechar</button>'); return; }
    openModal('<h3>Simulador — ' + esc(p.nome) + '</h3>' +
      '<label class="field"><span class="lbl">Canal</span><select id="simCanal">' + canalOpts + '</select></label>' +
      field('Se eu vender por (R$)', 'simPreco', '', 'number', 'Digite o preço e veja quanto sobra de verdade.') +
      '<div id="simOut" class="memo"></div>' +
      '<button class="btn block mt3" onclick="document.getElementById(\'modalRoot\').innerHTML=\'\'">Fechar</button>');
    function run() {
      var cn = find('canais', $('#simCanal').value);
      var preco = parseNum($('#simPreco').value);
      if (!preco) { $('#simOut').innerHTML = '<div class="ln muted">Digite um preço.</div>'; return; }
      var s = C.simularMargem(preco, cp.cmv.cmv, cp.custoFixoRat, cn);
      $('#simOut').innerHTML =
        '<div class="ln"><span>Preço de venda</span><span class="tabnum">' + moeda(preco) + '</span></div>' +
        '<div class="ln"><span>− CMV</span><span class="tabnum">' + moeda(s.cmv) + '</span></div>' +
        '<div class="ln"><span>− Custo fixo rateado</span><span class="tabnum">' + moeda(s.custoFixoRat) + '</span></div>' +
        '<div class="ln"><span>− Taxas do canal (' + pct(s.taxasPct) + ')</span><span class="tabnum">' + moeda(s.taxasValor) + '</span></div>' +
        '<div class="ln total" style="color:' + (s.prejuizo ? 'var(--bad)' : 'var(--ok)') + '"><span>' + (s.prejuizo ? 'PREJUÍZO' : 'Sobra (margem líquida)') + '</span><span class="tabnum">' + moeda(s.margemLiquidaRS) + ' (' + pct(s.margemLiquidaPct) + ')</span></div>';
    }
    $('#simCanal').onchange = run; $('#simPreco').oninput = run; run();
  }

  /* ============================ IA (Claude) ============================== */
  function getAIKey() {
    var k = localStorage.getItem('braza_ai_key');
    if (!k) { k = prompt('Cole sua API key do Claude (sk-ant-...). Fica salva só neste aparelho.'); if (k) localStorage.setItem('braza_ai_key', k.trim()); }
    return k;
  }
  function produtosResumoParaIA() {
    var c = cfg(); var canal = canalRef();
    return state.produtos.map(function (p) {
      var cp = calcProduto(p);
      var info = { nome: p.nome, cmv: +cp.cmv.cmv.toFixed(2), custo_total: +cp.custoTotal.toFixed(2) };
      if (canal) {
        var pi = C.precoIdeal(cp.custoTotal, canal, c.margem_desejada_pct);
        if (pi.ok) {
          var mc = C.margemContribuicao(pi.preco, cp.cmv, canal);
          info.preco_ideal = +pi.preco.toFixed(2);
          info.margem_contribuicao = +mc.toFixed(2);
          info.preco_minimo_sem_prejuizo = +(cp.custoTotal / (1 - C.somaPercentuais(canal, 0))).toFixed(2);
        }
      }
      return info;
    });
  }
  async function runAI(kind) {
    var key = getAIKey(); if (!key) return;
    if (!state.produtos.length) { toast('Cadastre produtos primeiro', 'bad'); return; }
    var btn = $('#aiRun'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Gerando...';
    var canal = canalRef();
    var dados = produtosResumoParaIA();
    var sys = 'Você é um consultor de marketing para um restaurante chamado BRAZA (comida brasileira, marmitas/churrasco), que está ABRINDO agora. ' +
      'Responda em português do Brasil, de forma prática e direta, em tópicos curtos. ' +
      'REGRA INEGOCIÁVEL: nunca sugira desconto que deixe o preço abaixo do "preco_minimo_sem_prejuizo" de cada produto. ' +
      'Priorize promover produtos com MAIOR margem_contribuicao; evite promover os de margem baixa. ' +
      'Use os números reais fornecidos (canal de referência: ' + (canal ? canal.nome : 'n/d') + ').';
    var pedido = kind === 'promo'
      ? 'Crie 3 a 5 ideias de PROMOÇÃO da semana usando os produtos abaixo. Para cada uma: nome chamativo, qual produto, mecânica, e por que é segura para a margem (cite o número). Sugira também 1 combo lucrativo.'
      : 'Crie ideias de MARKETING para o restaurante: 3 posts para redes sociais (com legenda curta), 2 combos, gatilhos de venda, e datas comemorativas próximas para aproveitar. Baseie-se nos produtos e margens reais.';
    var body = {
      model: CFG.AI_MODEL, max_tokens: 1500,
      system: sys,
      messages: [{ role: 'user', content: pedido + '\n\nProdutos (JSON):\n' + JSON.stringify(dados, null, 2) }]
    };
    try {
      var resp = await fetch(CFG.AI_ENDPOINT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(body)
      });
      var data = await resp.json();
      if (!resp.ok) throw new Error((data.error && data.error.message) || ('HTTP ' + resp.status));
      var txt = (data.content || []).map(function (b) { return b.text || ''; }).join('\n');
      $('#aiResult').innerHTML = '<div class="card"><div class="card-head"><h3>' + ICN.spark + ' Sugestões</h3></div><div class="ai-out">' + esc(txt) + '</div></div>';
    } catch (e) {
      if (String(e.message).toLowerCase().indexOf('authentication') >= 0 || String(e.message).indexOf('401') >= 0) localStorage.removeItem('braza_ai_key');
      $('#aiResult').innerHTML = '<div class="alert bad">' + ICN.warn + '<div>Falha na IA: ' + esc(e.message) + '</div></div>';
    } finally { btn.disabled = false; btn.innerHTML = ICN.spark + ' Gerar ideias'; }
  }

  /* ============================ EXPORT ================================== */
  function csvLine(arr) { return arr.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(',') + '\n'; }
  function download(name, content, type) {
    var blob = new Blob([content], { type: type });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function exportCSV() {
    var out = '';
    out += 'INSUMOS\n' + csvLine(['nome', 'unidade', 'preco', 'quantidade', 'perda%', 'custo/un', 'custo real/un']);
    state.insumos.forEach(function (i) { var cu = C.custosInsumo(i); out += csvLine([i.nome, i.unidade, i.preco, i.quantidade, i.fator_perda_pct, cu.custoCompra.toFixed(4), cu.custoCompraUtil.toFixed(4)]); });
    out += '\nCUSTOS FIXOS\n' + csvLine(['nome', 'tipo', 'categoria', 'valor', 'encargos%', 'valor efetivo']);
    state.custos_fixos.forEach(function (c2) { out += csvLine([c2.nome, c2.tipo, c2.categoria, c2.valor_mensal, c2.encargos_pct, C.valorEfetivoCustoFixo(c2).toFixed(2)]); });
    out += '\nCANAIS\n' + csvLine(['nome', 'comissao%', 'imposto%', 'cartao%', 'entrega cliente', 'custo entrega']);
    state.canais.forEach(function (c2) { out += csvLine([c2.nome, c2.comissao_pct, c2.imposto_pct, c2.taxa_cartao_pct, c2.taxa_entrega_cliente, c2.custo_entrega_medio]); });
    out += '\nPRODUTOS\n' + csvLine(['nome', 'CMV', 'custo total'].concat(state.canais.map(function (c2) { return 'preço ' + c2.nome; })));
    state.produtos.forEach(function (p) {
      var cp = calcProduto(p);
      var precos = state.canais.map(function (cn) { var pi = C.precoIdeal(cp.custoTotal, cn, cfg().margem_desejada_pct); return pi.ok ? pi.preco.toFixed(2) : 'trava'; });
      out += csvLine([p.nome, cp.cmv.cmv.toFixed(2), cp.custoTotal.toFixed(2)].concat(precos));
    });
    out += '\nFICHAS TECNICAS\n' + csvLine(['produto', 'insumo', 'quantidade', 'unidade', 'subtotal']);
    state.produtos.forEach(function (p) {
      calcProduto(p).itens.forEach(function (it) { out += csvLine([p.nome, it.insumo ? it.insumo.nome : '?', it.quantidadeBase, it.unidadeBase, it.subtotal.toFixed(4)]); });
    });
    download('braza-backup-' + new Date().toISOString().slice(0, 10) + '.csv', '﻿' + out, 'text/csv;charset=utf-8');
    toast('CSV gerado ✓', 'ok');
  }
  function exportPDF() {
    var c = cfg(); var pe = calcPontoEquilibrio();
    var rows = state.produtos.map(function (p) {
      var cp = calcProduto(p);
      var precos = state.canais.map(function (cn) { var pi = C.precoIdeal(cp.custoTotal, cn, c.margem_desejada_pct); return '<td>' + (pi.ok ? moeda(pi.preco) : 'trava') + '</td>'; }).join('');
      return '<tr><td>' + esc(p.nome) + '</td><td>' + moeda(cp.cmv.cmv) + '</td><td>' + moeda(cp.custoTotal) + '</td>' + precos + '</tr>';
    }).join('');
    var head = state.canais.map(function (cn) { return '<th>' + esc(cn.nome) + '</th>'; }).join('');
    var w = window.open('', '_blank');
    w.document.write('<html><head><title>BRAZA — Relatório</title><style>body{font-family:Arial;padding:24px;color:#111}h1{color:#FF4500}table{border-collapse:collapse;width:100%;margin-top:8px;font-size:13px}th,td{border:1px solid #ccc;padding:6px;text-align:left}th{background:#222;color:#fff}</style></head><body>' +
      '<h1>BRAZA — Relatório de Custos e Preços</h1><p>' + new Date().toLocaleDateString('pt-BR') + '</p>' +
      '<p><b>Custos fixos/mês:</b> ' + moeda(totalFixos()) + ' &nbsp; <b>Meta:</b> ' + c.meta_pedidos_mes + ' pedidos &nbsp; <b>Ponto de equilíbrio:</b> ' + (pe.ok ? Math.ceil(pe.pedidos) + ' pedidos/mês' : '—') + ' &nbsp; <b>Margem alvo:</b> ' + num(c.margem_desejada_pct) + '%</p>' +
      '<table><thead><tr><th>Produto</th><th>CMV</th><th>Custo total</th>' + head + '</tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p style="margin-top:16px;font-size:11px;color:#666">Preços calculados por markup divisor: preço = custo ÷ (1 − comissão − imposto − cartão − margem).</p>' +
      '</body></html>');
    w.document.close(); w.focus(); setTimeout(function () { w.print(); }, 400);
  }

  /* -------- aviso pró-labore na entrada (uma vez por sessão) -------------- */
  var proLabWarned = false;
  function checkProLabore() {
    if (proLabWarned) return; proLabWarned = true;
    var has = state.custos_fixos.some(function (x) { return x.tipo === 'pro_labore' && x.valor_mensal > 0; });
    if (!has && state.custos_fixos.length >= 0 && state.user) {
      // discreto: só toast, o alerta forte está no painel
      if (!has) toast('⚠️ Cadastre seu pró-labore em Custos', 'bad');
    }
  }

  /* ------------------------------- start ---------------------------------- */
  document.addEventListener('DOMContentLoaded', boot);
})();
