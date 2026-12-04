/* Dezembro Vermelho (HIV/aids): mapa Azure Maps com swipe (esquerda x direita), camadas coropléticas por divisão (município, DRS, RRAS, Região de Saúde),
   seletor de estilo do mapa e painel lateral "liquid glass" com os indicadores e filtros. Dados: dv_dados.js; gráficos: dv_graficos.js. */
(function () {
  'use strict';
  var DVD = window.DVD, DVG = window.DVG, PAL = DVG.PAL, nf = DVG.nf, pct = DVG.pct, esc = DVG.esc;
  var $ = function (id) { return document.getElementById(id); };
  var EMBED = /[?&]embed=1/.test(location.search);
  var ID_PROP = { municipio: 'CD_MUN', drs: 'DRS_ID', rras: 'RRAS_ID', rs: 'RS_ID' };
  var CHAVE_T = { municipio: 'mun', drs: 'drs', rras: 'rras', rs: 'rs' };
  var ARQ_GEO = { municipio: 'data/geo_municipios.geojson', drs: 'data/geo_drs.geojson', rras: 'data/geo_rras.geojson', rs: 'data/geo_rs.geojson' };
  var SEM = '__nenhum__';
  // referência do Brasil: sumário executivo "Monitoramento integrado do cuidado do HIV e da aids 2025" (Ministério da Saúde), jan–set/2025
  var BR = { tardio: 26, oportuno: 55, tarv30: 69, vinc: 96, tarv: 82, comCV: 78, cvSupr: 96 };
  // população trans e travestis, Brasil (Monitoramento clínico do HIV/aids na população trans, Ministério da Saúde, jan–nov/2025)
  var TRANS = [
    { rot: 'Em Tarv', sub: '% das pessoas vivendo com HIV/aids', cis: 92, trans: 84, mtt: 83 },
    { rot: 'Primeiro CD4 < 200', sub: '% (diagnóstico em aids avançada)', cis: 24, trans: 15, mtt: 14 },
    { rot: 'Atraso > 90 dias na retirada', sub: '% dos antirretrovirais', cis: 7, trans: 14, mtt: 15 },
    { rot: 'Interrupção da Tarv', sub: '% (o painel não traz o valor das pessoas cis)', cis: null, trans: 16, mtt: 17 }
  ];
  var NOTAS = {
    pimc: 'Local do cuidado (município da unidade que pediu o exame ou notificou), não o município de residência. Municípios pequenos vêm agrupados pelo Ministério e ficam sem valor no mapa.',
    res: 'Município de residência (cascata do HIV do Ministério da Saúde). Não responde aos filtros de sexo, idade, raça/cor e escolaridade.',
    prev: 'Município do serviço que dispensou. Não responde aos filtros de sexo, idade, raça/cor e escolaridade.'
  };
  var E = {
    nivel: 'drs', E: { camada: 'taxa', ano: 2016 }, D: { camada: 'taxa', ano: 2024 }, opac: 0.86,
    f: { sexo: -1, idade: -1, raca: -1, esc: -1 }, t: { drs: '', rras: '', rs: '', mun: '' }, ano: 2024, medida: 'casos', painel: true
  };
  var GEO = {}, FEATS = {}, lados = { E: null, D: null }, swipe = null, posicaoSwipe = function () {}, AUTH = null, DADOS = null, ANOS = [], pendente = false, cartoes = [];

  function json(url) { return fetch(url, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(url + ' → HTTP ' + r.status); return r.json(); }); }
  function msg(h) { var m = $('dvMsg'); m.innerHTML = h; m.hidden = !h; }
  function erro(e) { var c = $('dvCarregando'); if (c) { c.classList.add('erro'); c.innerHTML = '<b>Não foi possível carregar os dados.</b><br>' + esc(String(e && e.message || e)) + '<br><br><button class="dvbtn" onclick="location.reload()">Tentar de novo</button>'; } }

  // ------------------------------------------------------------------ formatação
  function fmtValor(c, v) {
    if (v == null || !isFinite(v)) return 'sem dado';
    if (c.unid === '%') return nf(v, 1) + '%';
    if (c.unid === 'por 100 mil') return nf(v, c.decimais) + ' por 100 mil';
    return nf(v, 0) + ' ' + c.unid;
  }
  function nomeUn(nivel, id) { return DVD.nomeUnidade(nivel, id); }
  function descFiltros() {
    var d = DADOS.dims, p = [], t = E.t;
    if (t.drs) p.push(nomeUn('drs', t.drs)); if (t.rras) p.push(nomeUn('rras', t.rras)); if (t.rs) p.push(nomeUn('rs', t.rs)); if (t.mun) p.push(nomeUn('municipio', t.mun));
    if (E.f.sexo >= 0) p.push(d.sexo[E.f.sexo]); if (E.f.idade >= 0) p.push(d.idade[E.f.idade] + (E.f.idade < 6 ? ' anos' : '')); if (E.f.raca >= 0) p.push('raça/cor ' + d.raca[E.f.raca].toLowerCase()); if (E.f.esc >= 0) p.push('escolaridade ' + d.esc[E.f.esc].toLowerCase());
    return p;
  }
  function chipsLista() {   // [tipo, chave, texto] de cada filtro ativo (cada chip remove o seu)
    var d = DADOS.dims, t = E.t, o = [];
    if (t.drs) o.push(['t', 'drs', nomeUn('drs', t.drs)]); if (t.rras) o.push(['t', 'rras', nomeUn('rras', t.rras)]); if (t.rs) o.push(['t', 'rs', nomeUn('rs', t.rs)]); if (t.mun) o.push(['t', 'mun', nomeUn('municipio', t.mun)]);
    if (E.f.sexo >= 0) o.push(['f', 'sexo', d.sexo[E.f.sexo]]); if (E.f.idade >= 0) o.push(['f', 'idade', d.idade[E.f.idade] + (E.f.idade < 6 ? ' anos' : '')]);
    if (E.f.raca >= 0) o.push(['f', 'raca', 'raça/cor ' + d.raca[E.f.raca].toLowerCase()]); if (E.f.esc >= 0) o.push(['f', 'esc', 'escolaridade ' + d.esc[E.f.esc].toLowerCase()]);
    return o;
  }
  function algumDemo() { return E.f.sexo >= 0 || E.f.idade >= 0 || E.f.raca >= 0 || E.f.esc >= 0; }

  // ------------------------------------------------------------------ cores e legenda
  function coresDe(k) {
    if (k <= 1) return [PAL[4]];
    var out = []; for (var i = 0; i < k; i++) out.push(PAL[Math.round(i * 9 / (k - 1))]); return out;
  }
  function expressao(q) {
    var cores = coresDe(q.cortes.length + 1), e = ['step', ['get', 'v'], 'rgba(150,150,150,.16)', 0, cores[0]];
    q.cortes.forEach(function (c, i) { e.push(c, cores[i + 1]); });
    return e;
  }
  function legendaLado(L) {
    var c = L.c, q = L.q, cores = coresDe(q.cortes.length + 1), el = $('dvLeg' + L.lado), nivelNome = DVD.NIVEIS.filter(function (n) { return n[0] === E.nivel; })[0][1];
    var rot = [0].concat(q.cortes).concat([q.max]), pos = [0, Math.floor(rot.length / 3), Math.floor(rot.length * 2 / 3), rot.length - 1];
    var fm = function (v) { return v === 0 ? '0' : c.unid === '%' ? nf(v, v < 10 ? 1 : 0) + '%' : (v >= 1000 ? nf(v / 1000, v >= 10000 ? 0 : 1) + ' mil' : nf(v, v < 10 && c.decimais ? 1 : 0)); };
    var aviso = '';
    if (DVD.indisponivel(c, E.f)) aviso = 'Sem população para este filtro (raça/cor, escolaridade ou “sem informação”): a taxa não pode ser calculada. Escolha “casos”.';
    else if (!c.demog && algumDemo()) aviso = 'Os filtros de sexo, idade, raça/cor e escolaridade não se aplicam a esta camada.';
    el.innerHTML = '<div class="tit">' + esc(c.rotulo) + '</div><div class="sub">' + (L.lado === 'E' ? 'Esquerda' : 'Direita') + ' · ' + E[L.lado].ano + ' · por ' + esc(nivelNome) + '</div>' +
      '<div class="blocos">' + cores.map(function (k, i) { return '<i style="background:' + k + '" title="' + (i === 0 ? 'até ' + fm(q.cortes[0] || q.max) : (q.cortes[i] ? fm(q.cortes[i - 1]) + ' a ' + fm(q.cortes[i]) : 'acima de ' + fm(q.cortes[i - 1]))) + '"></i>'; }).join('') + '</div>' +
      '<div class="rotulos">' + pos.map(function (p) { return '<span>' + fm(rot[p]) + '</span>'; }).join('') + '</div>' + (aviso ? '<div class="aviso">' + esc(aviso) + '</div>' : '');
  }

  // ------------------------------------------------------------------ mapa
  function iniciarMapas() {
    if (typeof atlas === 'undefined') { msg('<b>O SDK do Azure Maps não carregou.</b><br>Confira o acesso a <code>atlas.microsoft.com</code>. Os indicadores do painel continuam funcionando.'); return; }
    if (!AUTH) { msg('<b>Falta a chave do Azure Maps.</b><br>No app publicado, o recurso <code>azure-maps-key</code> entrega a chave em <code>/api/maps-auth</code>. O painel de indicadores funciona sem o mapa.'); return; }
    var base = { view: 'Auto', language: 'pt-BR', authOptions: AUTH, style: 'grayscale_dark', center: [-48.6, -22.3], zoom: 5.8, pitch: 0, maxPitch: 0, dragRotate: false, touchPitch: false };
    var mE = new atlas.Map('dvMapaE', base), mD = new atlas.Map('dvMapaD', Object.assign({}, base));
    lados.E = { lado: 'E', map: mE }; lados.D = { lado: 'D', map: mD };
    swipe = new atlas.SwipeMap(mE, mD, { style: 'dark' });                       // comparação esquerda x direita, como no exemplo da Microsoft
    mE.controls.add(new atlas.control.StyleControl({ mapStyles: 'all', layout: 'icons' }), { position: 'top-left' });   // seletor de estilo do mapa (um por lado)
    mD.controls.add([new atlas.control.ZoomControl(), new atlas.control.StyleControl({ mapStyles: 'all', layout: 'icons' })], { position: 'top-right' });
    var prontos = 0;
    var meio = function () { return Math.round((window.innerWidth - (E.painel && window.innerWidth > 980 ? 492 : 0)) / 2); };
    posicaoSwipe = function () { try { swipe.setOptions({ sliderPosition: meio() }); } catch (e) { /* sem swipe */ } };
    [lados.E, lados.D].forEach(function (L) {
      L.map.events.add('ready', function () { prepararLado(L); if (++prontos === 2) { aplicarMapas(); enquadrar(true); posicaoSwipe(); } });
    });
  }
  function garantir(L) {   // trocar o estilo do mapa derruba camadas adicionadas por código: recoloca
    try {
      if (!L.map.sources.getById(L.ds.getId())) L.map.sources.add(L.ds);
      if (!L.map.layers.getLayerById('dvFill' + L.lado)) {
        try { L.map.layers.add([L.fill, L.lin, L.sel, L.hov], 'labels'); } catch (e) { L.map.layers.add([L.fill, L.lin, L.sel, L.hov]); }
      }
    } catch (e) { /* o estilo ainda carrega: o próximo styledata tenta de novo */ }
  }
  function prepararLado(L) {
    L.ds = new atlas.source.DataSource(); L.map.sources.add(L.ds);
    L.fill = new atlas.layer.PolygonLayer(L.ds, 'dvFill' + L.lado, { fillColor: 'rgba(0,0,0,0)', fillOpacity: E.opac });
    L.lin = new atlas.layer.LineLayer(L.ds, 'dvLin' + L.lado, { strokeColor: 'rgba(255,255,255,.5)', strokeWidth: 0.6 });
    L.sel = new atlas.layer.LineLayer(L.ds, 'dvSel' + L.lado, { strokeColor: '#FFEC9D', strokeWidth: 3, filter: ['==', ['get', 'id'], SEM] });
    L.hov = new atlas.layer.LineLayer(L.ds, 'dvHov' + L.lado, { strokeColor: '#FFFFFF', strokeWidth: 3.4, filter: ['==', ['get', 'id'], SEM] });   // região sob o mouse (no mapa ou nos gráficos do painel)
    garantir(L);
    L.popup = new atlas.Popup({ pixelOffset: [0, -6], closeButton: true });
    L.map.events.add('styledata', function () { clearTimeout(L.tg); L.tg = setTimeout(function () { garantir(L); }, 120); });
    L.map.events.add('mousemove', L.fill, function (e) {
      var p = propsDe(e); if (!p) return; L.map.getCanvasContainer().style.cursor = 'pointer'; focar(p.id);
      var r = L.map.getMapContainer().getBoundingClientRect(), un = L.res && L.res.un, i = un ? un.ix[p.id] : null;
      var vv = i == null ? NaN : L.res.v[i];
      mostrarTip(r.left + e.pixel[0] + 16, r.top + e.pixel[1] + 16, '<span class="tp-t"><i class="tp-dot" style="background:' + corValor(L, vv) + '"></i>' + esc(p.nome || p.id) + '</span><span class="tp-v">' + esc(fmtValor(L.c, vv)) + '</span><span class="tp-x">' + esc(L.c.rotulo) + ' · ' + E[L.lado].ano + '</span>');
    });
    L.map.events.add('mouseleave', L.fill, function () { L.map.getCanvasContainer().style.cursor = ''; esconderTip(); focar(null); });
    L.map.events.add('click', L.fill, function (e) {
      var p = propsDe(e); if (!p) return;
      L.popup.setOptions({ content: popupHtml(L, p.id), position: e.position }); L.popup.open(L.map);
      selecionarUnidade(E.nivel, p.id, true);
    });
  }
  function corValor(L, v) {   // cor da classe do coroplético em que o valor cai (mesma regra da expressão 'step')
    if (v == null || !isFinite(v) || v < 0) return 'rgba(170,170,170,.6)';
    var cores = coresDe(L.q.cortes.length + 1), i = 0; while (i < L.q.cortes.length && v >= L.q.cortes[i]) i++;
    return cores[i];
  }
  function propsDe(e) {
    var s = e.shapes && e.shapes[0]; if (!s) return null;
    var p = s.getProperties ? s.getProperties() : s.properties; return p && p.id != null ? p : null;
  }
  function popupHtml(L, id) {
    var un = L.res.un, i = un.ix[id], c = L.c, ano = E[L.lado].ano, v = L.res.v[i], linhas = '';
    var add = function (r, x) { linhas += '<tr><td>' + esc(r) + '</td><td>' + esc(x) + '</td></tr>'; };
    if (L.res.den && isFinite(v)) { if (c.unid === '%') { add('Pessoas na conta', nf(L.res.num[i])); add('Total considerado', nf(L.res.den[i])); } else add('Casos', nf(L.res.num[i])), add('População', nf(L.res.den[i])); }
    if (c.demog && c.id !== 'casos' && c.id !== 'taxa') {
      var cs = DVD.valoresCamada(DVD.camada('casos'), E.f, E.nivel, ano).v[i]; add('Diagnósticos no ano', nf(cs));
    }
    return '<div class="dvpop"><b class="n"><i class="tp-dot" style="background:' + corValor(L, v) + '"></i>' + esc(un.nomes[id]) + '</b><div class="v">' + esc(fmtValor(c, v)) + '</div><span class="ch">' + esc(c.rotulo) + ' · ' + ano + '</span>' +
      (linhas ? '<table>' + linhas + '</table>' : '') + '<small>' + esc(c.demog ? NOTAS.pimc : (c.anos === 'prep' || c.anos === 'pep' ? NOTAS.prev : NOTAS.res)) + '</small></div>';
  }
  function aplicarLado(L) {
    var cfg = E[L.lado], c = DVD.camada(cfg.camada), anos = DVD.anosDe(c);
    if (anos.indexOf(cfg.ano) < 0) cfg.ano = anos.reduce(function (b, a) { return Math.abs(a - cfg.ano) < Math.abs(b - cfg.ano) ? a : b; }, anos[0]);
    var res = DVD.valoresCamada(c, E.f, E.nivel, cfg.ano), q = DVD.quebras(c, E.f, E.nivel, 10);
    L.res = res; L.c = c; L.q = q;
    legendaLado(L);
    if (!L.ds) return;
    var feats = FEATS[E.nivel].map(function (f) {
      var i = res.un.ix[f.id], v = i == null ? NaN : res.v[i];
      return { type: 'Feature', geometry: f.geometry, properties: { id: f.id, nome: res.un.nomes[f.id] || f.nome, v: isFinite(v) ? v : -1 } };
    });
    L.ds.clear(); L.ds.add({ type: 'FeatureCollection', features: feats });
    L.fill.setOptions({ fillColor: expressao(q), fillOpacity: E.opac });
    destacarLado(L);
  }
  function idsSelecionados() {
    var t = E.t; if (!(t.drs || t.rras || t.rs || t.mun)) return [];
    var sel = DVD.selecaoMun(t), un = DVD.unidades(E.nivel), set = {}, out = [];
    for (var m = 0; m < DVD.NM(); m++) if (sel[m] && un.de[m] >= 0) { var id = un.ids[un.de[m]]; if (!set[id]) { set[id] = 1; out.push(id); } }
    return out;
  }
  function destacarLado(L) {
    if (!L.sel) return; var ids = idsSelecionados();
    L.sel.setOptions({ filter: ids.length ? ['in', ['get', 'id'], ['literal', ids]] : ['==', ['get', 'id'], SEM] });
  }
  function aplicarMapas() { ['E', 'D'].forEach(function (k) { var L = lados[k]; if (L) aplicarLado(L); }); }
  function enquadrar(inicial) {
    var L = lados.E; if (!L || !L.map) return;
    var ids = idsSelecionados(), feats = ids.length ? FEATS[E.nivel].filter(function (f) { return ids.indexOf(f.id) >= 0; }) : FEATS.drs, b = [180, 90, -180, -90];
    feats.forEach(function (f) { b = [Math.min(b[0], f.bbox[0]), Math.min(b[1], f.bbox[1]), Math.max(b[2], f.bbox[2]), Math.max(b[3], f.bbox[3])]; });
    var dir = E.painel ? (window.innerWidth > 980 ? 510 : 30) : 40, bx = window.innerWidth > 980 ? 40 : 20;
    try { L.map.setCamera({ bounds: b, padding: { top: 96, bottom: 56, left: bx + 20, right: dir }, type: inicial ? 'jump' : 'ease', duration: 650 }); } catch (e) { /* mapa ainda sem estilo */ }
  }
  function bboxDe(g) {
    var b = [180, 90, -180, -90];
    (function rec(c) { if (typeof c[0] === 'number') { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; } else c.forEach(rec); })(g.coordinates);
    return b;
  }

  // ------------------------------------------------------------------ região em foco: o mapa e os gráficos do painel destacam a mesma região
  var focoId = null;
  function focar(id) {
    id = id == null ? null : String(id);
    if (id === focoId) return; focoId = id;
    ['E', 'D'].forEach(function (k) { var L = lados[k]; if (L && L.hov) L.hov.setOptions({ filter: ['==', ['get', 'id'], id == null ? SEM : id] }); });
    var corpo = $('dvPainelCorpo'); if (!corpo) return;
    Array.prototype.forEach.call(corpo.querySelectorAll('.dvhl'), function (e) { e.classList.remove('dvhl'); });
    if (id != null) Array.prototype.forEach.call(corpo.querySelectorAll('[data-id]'), function (e) { if (e.getAttribute('data-id') === id) e.classList.add('dvhl'); });
  }
  function refocar() { var f = focoId; focoId = null; if (f != null) focar(f); }

  // ------------------------------------------------------------------ balão
  function tipTexto(txt) {   // "Região · 2024: 6.226 casos · extra" -> título, rótulo, valor e linhas de apoio
    var partes = String(txt).split(' · '), titulo = '';
    if (partes.length > 1 && partes[0].indexOf(': ') < 0) titulo = partes.shift();
    var main = partes[0], extras = partes.slice(1), k = '', v = main, i = main.indexOf(': ');
    if (i > 0 && i < 26) { k = main.slice(0, i); v = main.slice(i + 2); }
    return (titulo ? '<span class="tp-t">' + esc(titulo) + '</span>' : '') +
      '<span class="tp-l">' + (k ? '<span class="tp-k">' + esc(k) + '</span>' : '') + '<span class="tp-v">' + esc(v) + '</span></span>' +
      extras.map(function (x) { return '<span class="tp-x">' + esc(x) + '</span>'; }).join('');
  }
  function mostrarTip(x, y, h) { var t = $('dvTip'); t.innerHTML = h; t.hidden = false; var w = t.offsetWidth; t.style.left = Math.min(x, window.innerWidth - w - 8) + 'px'; t.style.top = Math.min(y, window.innerHeight - t.offsetHeight - 8) + 'px'; }
  function esconderTip() { $('dvTip').hidden = true; }

  // ------------------------------------------------------------------ seleção de território
  function selecionarUnidade(nivel, id, vindoDoMapa) {
    var k = CHAVE_T[nivel], era = E.t[k] === id;   // clicar de novo na região filtrada tira o filtro
    E.t = { drs: '', rras: '', rs: '', mun: '' };
    if (!era) E.t[k] = id;
    atualizar(); enquadrar(false);
  }

  // ------------------------------------------------------------------ painel de camadas
  function construirCamadas() {
    var el = $('dvCamadas'), grupos = [], seen = {};
    DVD.CAMADAS.forEach(function (c) { if (!seen[c.grupo]) { seen[c.grupo] = 1; grupos.push(c.grupo); } });
    var opts = grupos.map(function (g) { return '<optgroup label="' + esc(g) + '">' + DVD.CAMADAS.filter(function (c) { return c.grupo === g; }).map(function (c) { return '<option value="' + c.id + '">' + esc(c.rotulo) + '</option>'; }).join('') + '</optgroup>'; }).join('');
    function lado(k, titulo) {
      return '<div class="dvlado ' + k.toLowerCase() + '"><h3><i></i>' + titulo + '</h3><label class="campo">Camada<select id="selCam' + k + '">' + opts + '</select></label>' +
        '<div class="dvlinha"><div></div><label class="campo">Ano<select id="selAno' + k + '"></select></label></div><div class="nota" id="notaCam' + k + '"></div></div>';
    }
    el.innerHTML = '<h2>Divisão territorial</h2><div class="dvseg" id="dvNivel">' + DVD.NIVEIS.map(function (n) { return '<button type="button" data-n="' + n[0] + '">' + n[1] + '</button>'; }).join('') + '</div>' +
      lado('E', 'Mapa da esquerda') + lado('D', 'Mapa da direita') +
      '<button type="button" class="dvbtn" id="dvTrocar">⇄ Trocar os lados</button><button type="button" class="dvbtn" id="dvComparar">Comparar anos na mesma camada (esquerda × direita)</button>' +
      '<label class="campo" style="margin-top:12px">Opacidade do mapa temático<input type="range" id="dvOpac" min="30" max="100" value="' + Math.round(E.opac * 100) + '"></label>' +
      '<div class="dvlado"><div class="nota">Arraste a barra do mapa para comparar. Clique numa região para filtrar o painel. O ícone de estilo no canto de cada mapa troca o mapa-base (ruas, satélite, escuro, claro…).</div></div>';
    $('dvNivel').addEventListener('click', function (e) { var b = e.target.closest('button[data-n]'); if (!b) return; E.nivel = b.getAttribute('data-n'); E.t = { drs: '', rras: '', rs: '', mun: '' }; atualizar(); enquadrar(false); });
    ['E', 'D'].forEach(function (k) {
      $('selCam' + k).addEventListener('change', function () { E[k].camada = this.value; atualizar(); });
      $('selAno' + k).addEventListener('change', function () { E[k].ano = +this.value; if (k === 'D') { E.ano = E.D.ano; } atualizar(); });
    });
    $('dvTrocar').onclick = function () { var x = E.E; E.E = E.D; E.D = x; atualizar(); };
    $('dvComparar').onclick = function () { var c = DVD.camada(E.E.camada), a = DVD.anosDe(c); E.D.camada = E.E.camada; E.E.ano = a[0]; E.D.ano = a[a.length - 1]; E.ano = E.D.ano; atualizar(); };
    $('dvOpac').oninput = function () { E.opac = this.value / 100; ['E', 'D'].forEach(function (k) { if (lados[k] && lados[k].fill) lados[k].fill.setOptions({ fillOpacity: E.opac }); }); };
    $('dvBtnCamadas').onclick = function (ev) { ev.stopPropagation(); var abrir = el.hidden; el.hidden = !abrir; this.setAttribute('aria-expanded', String(abrir)); };
    document.addEventListener('click', function (ev) { if (!el.hidden && !ev.target.closest('#dvCamadas,#dvBtnCamadas')) { el.hidden = true; $('dvBtnCamadas').setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !el.hidden) { el.hidden = true; $('dvBtnCamadas').setAttribute('aria-expanded', 'false'); } });
  }
  function sincronizarCamadas() {
    Array.prototype.forEach.call(document.querySelectorAll('#dvNivel button'), function (b) { b.classList.toggle('on', b.getAttribute('data-n') === E.nivel); });
    ['E', 'D'].forEach(function (k) {
      var c = DVD.camada(E[k].camada), anos = DVD.anosDe(c);
      if (anos.indexOf(E[k].ano) < 0) E[k].ano = anos.reduce(function (b, a) { return Math.abs(a - E[k].ano) < Math.abs(b - E[k].ano) ? a : b; }, anos[0]);
      $('selCam' + k).value = c.id;
      $('selAno' + k).innerHTML = anos.map(function (a) { return '<option value="' + a + '"' + (a === E[k].ano ? ' selected' : '') + '>' + a + (a === 2025 && c.anos === 'pimc' ? '*' : '') + '</option>'; }).join('');
      $('notaCam' + k).textContent = (c.demog ? NOTAS.pimc : (c.anos === 'prep' || c.anos === 'pep' ? NOTAS.prev : NOTAS.res)) + (c.anos === 'pimc' && anos.indexOf(2025) >= 0 ? ' * 2025 em consolidação.' : '');
    });
  }

  // ------------------------------------------------------------------ painel de indicadores
  function opcao(v, r, sel) { return '<option value="' + esc(v) + '"' + (String(sel) === String(v) ? ' selected' : '') + '>' + esc(r) + '</option>'; }
  function construirPainel() {
    var d = DADOS.dims;
    var sel = function (id, rot, cls) { return '<label class="campo ' + (cls || '') + '">' + rot + '<select id="' + id + '"></select></label>'; };
    $('dvPainelCorpo').innerHTML =
      '<div class="dvfiltros"><h2>Filtros<button type="button" id="dvLimpar">Limpar</button></h2>' +
      sel('fDrs', 'DRS') + sel('fRras', 'RRAS') + sel('fRs', 'Região de Saúde') + sel('fMun', 'Município') +
      sel('fSexo', 'Sexo') + sel('fIdade', 'Faixa etária') + sel('fRaca', 'Raça/cor') + sel('fEsc', 'Escolaridade (anos de estudo)') +
      sel('fAno', 'Ano (também no mapa da direita)', 'larg') + '</div><div class="dvchips" id="dvChips"></div><div class="dvkpis" id="dvKpis"></div><p class="dvdica">Clique num indicador para pintá-lo no mapa da direita; passe o mouse num ponto ou numa linha do ranking para ver a região no mapa.</p><div id="dvCards"></div>';
    var tem = function (arr) { return '<option value="-1">Todos</option>' + arr.map(function (r, i) { return opcao(i, r, ''); }).join(''); };
    $('fSexo').innerHTML = tem(d.sexo); $('fIdade').innerHTML = tem(d.idade.map(function (r) { return r === 'Sem informação' ? r : r + ' anos'; }));
    $('fRaca').innerHTML = tem(d.raca); $('fEsc').innerHTML = tem(d.esc);
    $('fAno').innerHTML = ANOS.map(function (a) { return opcao(a, a + (a === DADOS.meta.anoParcial ? ' (em consolidação)' : ''), E.ano); }).join('');
    [['fDrs', 'drs'], ['fRras', 'rras'], ['fRs', 'rs'], ['fMun', 'mun']].forEach(function (p) {
      $(p[0]).addEventListener('change', function () { E.t[p[1]] = this.value; atualizar(); enquadrar(false); });
    });
    [['fSexo', 'sexo'], ['fIdade', 'idade'], ['fRaca', 'raca'], ['fEsc', 'esc']].forEach(function (p) { $(p[0]).addEventListener('change', function () { E.f[p[1]] = +this.value; atualizar(); }); });
    $('fAno').addEventListener('change', function () { E.ano = +this.value; E.D.ano = E.ano; atualizar(); });
    $('dvLimpar').onclick = function () { E.t = { drs: '', rras: '', rs: '', mun: '' }; E.f = { sexo: -1, idade: -1, raca: -1, esc: -1 }; atualizar(); enquadrar(false); };

    cartoes = [
      { id: 'espiral', t: 'Streamgraph: diagnósticos por ano', s: 'mês a mês, 2016–2025', aberto: true, r: cartaoEspiral },
      { id: 'bolhas', t: 'Casos de HIV por região, na linha do tempo', s: 'cada ponto é uma região', aberto: true, r: cartaoBolhas },
      { id: 'cuidado', t: 'Cuidado contínuo e supressão viral', s: 'cascata 95-95-95', aberto: true, r: cartaoCuidado },
      { id: 'momento', t: 'Momento do diagnóstico e início da Tarv', s: 'CD4 e tempo até o tratamento', aberto: false, r: cartaoMomento },
      { id: 'perfil', t: 'Perfil das pessoas diagnosticadas', s: 'clique numa barra para filtrar', aberto: true, r: cartaoPerfil },
      { id: 'sinan', t: 'Sinan: aids no estado de São Paulo', s: 'notificações, painel do Ministério', aberto: false, r: cartaoSinan },
      { id: 'prev', t: 'Prevenção combinada: PrEP e PEP', s: 'serviços do território', aberto: false, r: cartaoPrev },
      { id: 'trans', t: 'População trans e travestis', s: 'Brasil, Ministério da Saúde 2025', aberto: false, r: cartaoTrans },
      { id: 'fontes', t: 'Fontes, método e limites', s: '', aberto: false, r: cartaoFontes }
    ];
    $('dvCards').innerHTML = cartoes.map(function (c) { return '<details class="dvcard" id="dvc-' + c.id + '"' + (c.aberto ? ' open' : '') + '><summary>' + esc(c.t) + '<small>' + esc(c.s) + '</small></summary><div class="corpo" id="cp-' + c.id + '"></div></details>'; }).join('');
    $('dvPainelCorpo').addEventListener('toggle', function (ev) { var det = ev.target; if (det.open && det.id && det.id.indexOf('dvc-') === 0) renderCartao(det.id.slice(4)); }, true);
    $('dvPainelCorpo').addEventListener('click', cliquePainel);
    $('dvPainelCorpo').addEventListener('mouseover', function (ev) { var t = ev.target.closest && ev.target.closest('[data-id]'); focar(t ? t.getAttribute('data-id') : null); });
    $('dvPainelCorpo').addEventListener('mouseleave', function () { focar(null); });
    document.addEventListener('mousemove', function (ev) {
      var t = ev.target.closest && ev.target.closest('[data-tip]'); if (!t) { if (!ev.target.closest || !ev.target.closest('#dvMapas')) esconderTip(); return; }
      mostrarTip(ev.clientX + 16, ev.clientY + 16, tipTexto(t.getAttribute('data-tip')));
    });
    $('dvPainelCorpo').addEventListener('mouseleave', esconderTip);
  }
  function cliquePainel(ev) {
    var b = ev.target.closest('.dvbh-l');
    if (b) { var dim = b.getAttribute('data-dim'), v = +b.getAttribute('data-v'); E.f[dim] = E.f[dim] === v ? -1 : v; atualizar(); return; }
    var m = ev.target.closest('[data-medida]'); if (m) { E.medida = m.getAttribute('data-medida'); renderCartao('bolhas'); refocar(); return; }
    var rk = ev.target.closest('.dvrk'); if (rk) { selecionarUnidade(E.nivel, rk.getAttribute('data-id'), false); return; }
    var kc = ev.target.closest('[data-camada]'); if (kc) { E.D.camada = kc.getAttribute('data-camada'); E.D.ano = E.ano; atualizar(); return; }   // indicador do painel -> camada do mapa da direita
    var rm = ev.target.closest('[data-rm]');
    if (rm) { var pr = rm.getAttribute('data-rm').split('|'); if (pr[0] === 't') { E.t[pr[1]] = ''; atualizar(); enquadrar(false); } else { E.f[pr[1]] = -1; atualizar(); } return; }
    var c = ev.target.closest('[data-clique]');
    if (c) {
      var svgEl = c.closest('svg'), val = c.getAttribute('data-clique');
      if (svgEl && svgEl.classList.contains('bolhas')) selecionarUnidade(E.nivel, val, false);
      else if (/^\d{4}$/.test(val)) { E.ano = +val; E.D.ano = E.ano; atualizar(); }
    }
  }
  function renderFiltros() {
    var op = DVD.opcoesTerritorio(E.t), num = function (a, b) { return +a - +b; }, G = DADOS.geo;
    $('fDrs').innerHTML = opcao('', 'Todas', E.t.drs) + Object.keys(op.drs).sort(num).map(function (i) { return opcao(i, 'DRS ' + i + ' – ' + G.drs_nomes[i], E.t.drs); }).join('');
    $('fRras').innerHTML = opcao('', 'Todas', E.t.rras) + Object.keys(op.rras).sort(num).map(function (i) { return opcao(i, G.rras_nomes[i] || 'RRAS ' + i, E.t.rras); }).join('');
    $('fRs').innerHTML = opcao('', 'Todas', E.t.rs) + Object.keys(op.rs).sort(function (a, b) { return (G.rs_nomes[a] || a).localeCompare(G.rs_nomes[b] || b, 'pt-BR'); }).map(function (i) { return opcao(i, G.rs_nomes[i] || i, E.t.rs); }).join('');
    $('fMun').innerHTML = opcao('', 'Todos (645)', E.t.mun) + op.mun.map(function (m) { return opcao(m[0], m[1], E.t.mun); }).join('');
    $('fSexo').value = E.f.sexo; $('fIdade').value = E.f.idade; $('fRaca').value = E.f.raca; $('fEsc').value = E.f.esc; $('fAno').value = E.ano;
    var ch = chipsLista();
    $('dvChips').innerHTML = ch.length ? ch.map(function (c) { return '<button type="button" data-rm="' + c[0] + '|' + c[1] + '" title="Tirar este filtro">' + esc(c[2]) + ' <b aria-hidden="true">✕</b></button>'; }).join('') : '<span class="leve">Estado de São Paulo · todas as pessoas</span>';
  }
  function renderCartao(id) {
    var c = cartoes.filter(function (x) { return x.id === id; })[0], det = $('dvc-' + id); if (!c || !det || !det.open) return;
    $('cp-' + id).innerHTML = c.r();
  }
  function renderPainel() {
    renderFiltros(); renderKpis();
    cartoes.forEach(function (c) { renderCartao(c.id); });
    refocar();
  }

  // ------------------------------------------------------------------ cartões
  function serie() { return DVD.serieAnual(E.t, E.f); }
  function renderKpis() {
    var S = serie(), a = E.ano - ANOS[0], s = S[a], p = a > 0 ? S[a - 1] : null, parcial = E.ano === DADOS.meta.anoParcial;
    var delta = p && p.n ? (s.n - p.n) / p.n * 100 : null;
    var kp = function (v, r, em, cls, cam) { return '<button type="button" class="dvkpi' + (E.D.camada === cam ? ' on' : '') + '" data-camada="' + cam + '" title="Pintar no mapa da direita"><b>' + v + '</b><span>' + r + '</span>' + (em ? '<em class="' + (cls || '') + '">' + em + '</em>' : '') + '</button>'; };
    $('dvKpis').innerHTML =
      kp(nf(s.n), 'diagnósticos em ' + E.ano + (parcial ? ' (em consolidação)' : ''), delta == null ? '' : (delta >= 0 ? '▲ ' : '▼ ') + nf(Math.abs(delta), 1) + '% vs ' + (E.ano - 1), delta != null && delta < 0 ? 'ok' : '', 'casos') +
      kp(s.taxa == null ? '–' : nf(s.taxa, 1), 'taxa de detecção por 100 mil hab.', s.taxa == null ? 'sem população para este filtro' : '', '', 'taxa') +
      kp(pct(s.tardio), 'diagnóstico tardio (CD4 < 200)', 'Brasil ' + BR.tardio + '%', '', 'tardio') +
      kp(pct(s.tarv30), 'iniciaram a Tarv em até 30 dias', 'Brasil ' + BR.tarv30 + '%', '', 'tarv30') +
      kp(pct(s.pTarv), 'em Tarv no fim do ano', 'Brasil ' + BR.tarv + '%', '', 'emtarv') +
      kp(pct(s.pCV), 'carga viral suprimida (< 1.000)', 'Brasil ' + BR.cvSupr + '%', '', 'cv');
  }
  function escopoTerritorio() { var p = descFiltros().slice(0, [E.t.drs, E.t.rras, E.t.rs, E.t.mun].filter(Boolean).length); return p.length ? p.join(' · ') : 'Estado de São Paulo'; }
  function escopo() { var d = descFiltros(); return d.length ? d.join(' · ') : 'Estado de São Paulo'; }
  function cartaoEspiral() {
    var S = serie(), M = DVD.serieMensal(E.t, E.f);
    return '<p class="leg">' + esc(escopo()) + '. A espessura da faixa é o número de diagnósticos de cada mês; cada volta da espiral é um ano (janeiro no topo, sentido horário, de 2016 no centro a 2025 na borda).</p>' +
      DVG.espiral(M, ANOS, S.map(function (x) { return x.taxa; })) +
      '<h4>Casos (colunas) e taxa de detecção por 100 mil (linha) por ano de diagnóstico</h4>' + DVG.colunasAnuais(S, { ano: E.ano, parcial: DADOS.meta.anoParcial }) +
      '<p class="fonte">Fonte: PIMC (Sinan-HIV/aids, SIM, Siscel e Siclom), Ministério da Saúde. Local do cuidado. ' + esc(DADOS.meta.popNota) + '</p>';
  }
  function cartaoBolhas() {
    var taxaOk = !DVD.indisponivel(DVD.camada('taxa'), E.f), medida = E.medida === 'taxa' && !taxaOk ? 'casos' : E.medida, nivelNome = DVD.NIVEIS.filter(function (n) { return n[0] === E.nivel; })[0][1];
    var res = DVD.valoresUnidades(E.nivel, E.f, medida), ids = idsSelecionados();
    return '<div class="dvseg2"><button type="button" data-medida="casos" class="' + (medida === 'casos' ? 'on' : '') + '">Casos</button><button type="button" data-medida="taxa" class="' + (medida === 'taxa' ? 'on' : '') + '"' + (taxaOk ? '' : ' disabled title="Sem população para este filtro"') + '>Taxa por 100 mil</button></div>' +
      '<p class="leg">Cada ponto é ' + (E.nivel === 'municipio' ? 'um município' : (E.nivel === 'rs' ? 'uma Região de Saúde' : 'uma ' + nivelNome)) + ' em um ano de diagnóstico; a linha tracejada é a média das regiões. ' +
      (res.un.n > 100 ? 'Escala de raiz quadrada, para a capital não achatar os demais. ' : '') + 'Destaque amarelo: a região filtrada. Clique num ponto para filtrar. A divisão muda no botão Camadas.</p>' +
      DVG.bolhas(res, { sel: ids.length < 8 ? ids : [], ano: E.ano, unid: medida === 'taxa' ? 'por 100 mil' : 'casos', dec: medida === 'taxa' ? 1 : 0 }) +
      ranking(res, medida, ids) +
      '<p class="fonte">Regiões sem diagnósticos registrados no local de cuidado não aparecem no ano. As regiões “sem município” (agrupadas pelo Ministério) ficam de fora.</p>';
  }
  function ranking(res, medida, selIds) {   // maiores valores do ano; passar o mouse destaca a região no mapa, clicar filtra e dá zoom
    var v = res.v[E.ano - ANOS[0]], un = res.un, ix = [], j;
    for (j = 0; j < v.length; j++) if (isFinite(v[j]) && v[j] > 0) ix.push(j);
    ix.sort(function (a, b) { return v[b] - v[a]; });
    var top = ix.slice(0, 10), mx = top.length ? v[top[0]] : 1;
    var fmt = function (x) { return medida === 'taxa' ? nf(x, 1) : nf(x, 0); };
    var linha = function (jj, pos) {
      var id = un.ids[jj], on = selIds.indexOf(id) >= 0;
      return '<button type="button" class="dvrk' + (on ? ' on' : '') + '" data-id="' + esc(id) + '" title="Ver no mapa e filtrar"><span class="pos">' + pos + '</span><span class="rot">' + esc(un.nomes[id] || id) + '</span><span class="bar"><i style="width:' + Math.max(2, v[jj] / mx * 100) + '%"></i></span><span class="val">' + fmt(v[jj]) + '</span></button>';
    };
    var corpo = top.map(function (jj, i) { return linha(jj, i + 1); }).join('');
    if (selIds.length === 1) {
      var js = un.ix[selIds[0]], pos = js == null ? -1 : ix.indexOf(js);
      if (pos >= 10) corpo += '<div class="dvrk-sep">…</div>' + linha(js, pos + 1);
    }
    return '<h4>Maiores valores em ' + E.ano + (medida === 'taxa' ? ' (por 100 mil)' : ' (casos)') + '</h4><div class="dvrank">' + corpo + '</div>';
  }
  function cartaoCuidado() {
    var S = serie(), s = S[E.ano - ANOS[0]], anos = ANOS;
    var vinc = s.pessoas ? (s.pessoas - s.gv) / s.pessoas * 100 : null;
    var h = '<p class="leg">' + esc(escopo()) + ' · ' + E.ano + '. Pessoas vivendo com HIV/aids no cuidado do SUS, no último dia do ano.</p>' +
      DVG.cascata([
        { rot: 'Vinculadas ao cuidado', sub: 'com exame ou Tarv', pct: vinc, n: s.pessoas - s.gv, br: BR.vinc, cor: PAL[2] },
        { rot: 'Em Tarv regular', sub: 'sem atraso > 60 dias', pct: s.pTarv, n: s.tarv, br: BR.tarv, cor: PAL[3] },
        { rot: 'Com carga viral medida', sub: '% das pessoas em Tarv', pct: s.pComCV, n: s.comCV, br: BR.comCV, cor: PAL[5] },
        { rot: 'Carga viral suprimida', sub: '< 1.000 cópias/mL, entre as testadas', pct: s.pCV, n: s.cvS, br: BR.cvSupr, cor: PAL[6] }
      ]);
    h += '<h4>Evolução: em Tarv, interrupção e carga viral suprimida (%)</h4>' + DVG.linhas([
      { nome: 'Em Tarv', v: S.map(function (x) { return x.pTarv; }), cor: PAL[2] },
      { nome: 'Interrupção da Tarv', v: S.map(function (x) { return x.pInt; }), cor: PAL[4] },
      { nome: 'Carga viral suprimida (< 1.000)', v: S.map(function (x) { return x.pCV; }), cor: PAL[0] }
    ], anos, { sufixo: '%', ano: E.ano, ref: [{ v: 95, rot: 'meta 95', cor: 'rgba(255,255,255,.7)' }] });
    h += '<div class="dvleg"><span><i style="background:' + PAL[2] + '"></i>Em Tarv</span><span><i style="background:' + PAL[4] + '"></i>Interrupção</span><span><i style="background:' + PAL[0] + '"></i>CV suprimida</span></div>';
    h += '<h4>Situação de tratamento no fim do ano</h4>' + DVG.empilhado(S, [
      { k: 'tarv', rot: 'Em Tarv', cor: PAL[2] }, { k: 'int', rot: 'Interrupção', cor: PAL[4] }, { k: 'gt', rot: 'Gap de tratamento', cor: PAL[6] }, { k: 'gv', rot: 'Gap de vinculação', cor: PAL[7] }
    ], anos, { ano: E.ano });
    h += '<p class="fonte">Gap de tratamento: com exame, sem Tarv. Gap de vinculação: só notificação, sem exame. Marcador amarelo = Brasil (jan–set/2025), para comparação.</p>';
    return h;
  }
  function cartaoMomento() {
    var S = serie();
    var h = '<p class="leg">' + esc(escopo()) + '. Primeiro CD4 até 6 meses após o diagnóstico: abaixo de 200 = doença avançada; 350 ou mais = diagnóstico oportuno.</p>' + DVG.linhas([
      { nome: 'CD4 < 200 (tardio)', v: S.map(function (x) { return x.tardio; }), cor: PAL[4] }, { nome: 'CD4 ≥ 350 (oportuno)', v: S.map(function (x) { return x.oportuno; }), cor: PAL[0] }
    ], ANOS, { sufixo: '%', ano: E.ano, max: 80 });
    h += '<div class="dvleg"><span><i style="background:' + PAL[4] + '"></i>CD4 &lt; 200 (tardio)</span><span><i style="background:' + PAL[0] + '"></i>CD4 ≥ 350 (oportuno)</span></div>';
    var T = DADOS.tempo, cores = [PAL[0], PAL[1], PAL[2], PAL[3], PAL[5], PAL[7]];
    h += '<h4>Tempo entre o diagnóstico e o início da Tarv</h4>' + DVG.empilhado(S.map(function (x) { var o = {}; x.tempo.forEach(function (v, i) { o['t' + i] = v; }); return o; }),
      T.map(function (r, i) { return { k: 't' + i, rot: r.replace('TARV', 'Tarv'), cor: cores[i] }; }), ANOS, { ano: E.ano });
    return h + '<p class="fonte">No Brasil (jan–set/2025): 55% com CD4 ≥ 350, 26% com CD4 &lt; 200 e 69% iniciaram a Tarv em até 30 dias.</p>';
  }
  function cartaoPerfil() {
    var d = DADOS.dims, grupos = [['sexo', 'Sexo'], ['idade', 'Faixa etária (anos)'], ['raca', 'Raça/cor'], ['esc', 'Escolaridade (anos de estudo)']];
    var h = '<p class="leg">Diagnósticos de ' + E.ano + ' · ' + esc(escopo()) + '. Cada grupo ignora o próprio filtro, para mostrar as demais categorias.</p>';
    grupos.forEach(function (g) {
      var v = DVD.perfil(g[0], E.t, E.f, E.ano);
      h += '<h4>' + g[1] + '</h4>' + DVG.barrasH(d[g[0]].map(function (r, i) { return { rot: r, v: v[i] }; }), { dim: g[0], sel: E.f[g[0]] });
    });
    return h;
  }
  function cartaoSinan() {
    var tx = DVD.tabelaSinan('Geral', 0), th = DVD.tabelaSinan('Homens', 1), tm = DVD.tabelaSinan('Mulheres', 1);   // 2ª tabela com "Homens"/"Mulheres" = taxa de detecção
    if (!tx || !th || !tm) return '<p class="leg">Tabelas do Sinan indisponíveis.</p>';
    var anos = []; for (var y = 2013; y <= 2023; y++) anos.push(y);
    var pega = function (t, rot) { var arr = rot; return anos.map(function (a) { var i = t.colunas.indexOf(String(a)); return i >= 0 ? arr[i] : null; }); };
    var casH = DVD.tabelaSinan('Homens', 0), casM = DVD.tabelaSinan('Mulheres', 0), casT = DVD.tabelaSinan('Total', 0);
    var h = '<p class="leg">Estado todo (o painel do Ministério não abre por município). Casos de aids notificados no Sinan por ano de diagnóstico, até 2023; 2024 ainda está incompleto.</p>';
    h += '<h4>Casos de aids notificados</h4>' + DVG.linhas([
      { nome: 'Total', v: pega(casT, casT.valores), cor: PAL[0] }, { nome: 'Homens', v: pega(casH, casH.valores), cor: PAL[3] }, { nome: 'Mulheres', v: pega(casM, casM.valores), cor: PAL[5] }
    ], anos, { max: 9000, min: 0, sufixo: '' });
    h += '<div class="dvleg"><span><i style="background:' + PAL[0] + '"></i>Total</span><span><i style="background:' + PAL[3] + '"></i>Homens</span><span><i style="background:' + PAL[5] + '"></i>Mulheres</span></div>';
    h += '<h4>Taxa de detecção de aids por 100 mil hab.</h4>' + DVG.linhas([
      { nome: 'Geral', v: pega(tx, tx.valores), cor: PAL[0] }, { nome: 'Homens', v: pega(th, th.valores), cor: PAL[3] }, { nome: 'Mulheres', v: pega(tm, tm.valores), cor: PAL[5] }
    ], anos, { max: 30, min: 0, sufixo: '' });
    var raz = DVD.tabelaSinan('Razão de Sexos', 0), og = raz ? raz.valores[raz.colunas.indexOf('2023')] : null;
    return h + '<p class="fonte">Fonte: Painel de monitoramento HIV/aids, Estado de São Paulo (Sinan). Razão de sexos em 2023: ' + (og == null ? '–' : nf(og, 1)) + ' homens para cada mulher.</p>';
  }
  function cartaoPrev() {
    var prep = DVD.serieMunicipal('prep', 'em', E.t, true), pep = DVD.serieMunicipal('pep', 'disp', E.t, true);
    var anosP = prep.map(function (x) { return x.ano; }), mxP = Math.max.apply(null, prep.map(function (x) { return x.v; })) || 1, mxE = Math.max.apply(null, pep.map(function (x) { return x.v; })) || 1;
    var h = '<p class="leg">' + esc(escopoTerritorio()) + '. Só o filtro de território vale aqui.</p>';
    h += '<h4>Usuários em PrEP em 31/12</h4>' + DVG.linhas([{ nome: 'Em PrEP', v: prep.map(function (x) { return x.v; }), cor: PAL[0] }], anosP, { min: 0, max: niceMax(mxP), sufixo: '' });
    h += '<h4>Dispensações de PEP (UDM + URE)</h4>' + DVG.linhas([{ nome: 'PEP', v: pep.map(function (x) { return x.v; }), cor: PAL[3] }], pep.map(function (x) { return x.ano; }), { min: 0, max: niceMax(mxE), sufixo: '' });
    var u = prep[prep.length - 1];
    return h + '<p class="fonte">Em PrEP: dispensação válida em 31/12 (' + u.ano + ': ' + nf(u.v) + ' usuários' + (u.taxa != null ? ', ' + nf(u.taxa, 1) + ' por 100 mil hab.' : '') + '). Município do serviço dispensador. Fonte: painéis de PrEP e PEP do Ministério da Saúde.</p>';
  }
  function niceMax(v) { var m = Math.pow(10, Math.floor(Math.log10(v || 1))); return Math.ceil(v / m * 2) / 2 * m; }
  function cartaoTrans() {
    var h = '<p class="leg">Indicadores nacionais do primeiro monitoramento clínico específico (jan–nov/2025). As bases abertas não trazem identidade de gênero, então estes números <b>não respondem aos filtros</b> e não existem por município.</p><div class="dvtrans">';
    TRANS.forEach(function (t) {
      var b = function (rot, v, cor) { return '<div class="b"><div><i style="width:' + (v == null ? 0 : v) + '%;background:' + cor + '"></i></div><span>' + (v == null ? '–' : v + '%') + '</span></div>'; };
      h += '<div class="linha"><div class="rot">' + esc(t.rot) + '<small>' + esc(t.sub) + '</small></div><div class="trio">' +
        b('Pessoas cis', t.cis, PAL[2]) + b('Pessoas trans', t.trans, PAL[4]) + b('Mulheres trans e travestis', t.mtt, PAL[6]) + '</div></div>';
    });
    h += '</div><div class="dvleg"><span><i style="background:' + PAL[2] + '"></i>Pessoas cis</span><span><i style="background:' + PAL[4] + '"></i>Pessoas trans</span><span><i style="background:' + PAL[6] + '"></i>Mulheres trans e travestis</span></div>';
    h += '<h4>Cascata do cuidado contínuo, Brasil, 2024</h4><div class="dvnota">Estimadas 23.500 pessoas trans: <b>91%</b> identificadas, <b>80%</b> dessas em Tarv e <b>93%</b> das em Tarv com carga viral &lt; 1.000. Entre as 15.520 mulheres trans e travestis estimadas: <b>91%</b>, <b>81%</b> e <b>94%</b>. Entre mulheres trans e travestis com Tarv, 92% tinham carga viral &lt; 1.000 e 80%, &lt; 50 cópias/mL (2025).</div>';
    return h + '<p class="fonte">Fonte: Ministério da Saúde/SVSA/Dathi, “Monitoramento clínico do HIV e da aids na população trans”, sumário executivo 2025 (Siscel e Siclom).</p>';
  }
  function cartaoFontes() {
    return '<ul class="dvlista"><li><b>PIMC</b> (Painel Integrado de Monitoramento do Cuidado do HIV): bases PVHA_prim (primeiro evento, com data do diagnóstico) e PVHA_ano (situação em 31/12), 2016–2025. Cruza Sinan-HIV/aids, SIM, Siscel e Siclom. <b>O município é o do local do cuidado</b> (unidade que pediu o exame ou notificou), não o de residência; por isso a capital e os polos regionais aparecem inflados e o boletim nacional (por residência) não bate exatamente. Pessoas sem exame no SUS ficam alocadas ao município da notificação ou da dispensação. Municípios pequenos vêm agrupados pelo Ministério (UF99999) e entram só nos totais do estado.</li>' +
      '<li><b>Diagnóstico</b> = primeiro evento com confirmação de HIV (notificação no Sinan, óbito por aids no SIM, carga viral detectável ou dispensação de Tarv). Não é a notificação do Sinan isolada: as bases abertas não trazem o Sinan por município. <b>2025</b> está em consolidação.</li>' +
      '<li><b>Taxa de detecção</b> = diagnósticos ÷ população SEADE × 100 mil (2025 = 2024 × crescimento do NIES-Pop). A faixa de 15 a 19 anos é dividida entre 13–17 e 18–24 (3/5 e 2/5). Sem taxa quando o filtro é raça/cor ou escolaridade (não há população por essas categorias).</li>' +
      '<li><b>Cascata do HIV (BI)</b>, <b>PQAVS 12</b>, <b>PrEP</b> e <b>PEP</b>: camadas por município de residência ou do serviço; não respondem aos filtros demográficos.</li>' +
      '<li><b>Sinan/aids SP</b> e os sumários de <b>Brasil</b> e da <b>população trans</b> são séries e números prontos do Ministério, sem recorte municipal.</li>' +
      '<li>Percentuais com menos de 5 pessoas no denominador não são mostrados; camadas por município exigem 10 a 20 pessoas. O recorte por região não é causal: compare tendências, não posições absolutas.</li></ul>' +
      '<h4>Onde baixar os dados</h4><ul class="dvlista dvfontes">' +
      '<li><a href="https://www.gov.br/saude/pt-br/composicao/svsa/cnie/painel-hiv" target="_blank" rel="noopener">Painel HIV</a>: Ministério da Saúde, SVSA/CNIE (PIMC, cascata, PrEP e PEP).</li>' +
      '<li><a href="https://www.gov.br/saude/pt-br/composicao/svsa/cnie" target="_blank" rel="noopener">Painéis da CNIE</a>: Coordenação-Geral de Informações e Análises Epidemiológicas.</li>' +
      '<li><a href="https://www.gov.br/aids/pt-br/assuntos/hiv-aids/materiais-informativos" target="_blank" rel="noopener">Materiais informativos de HIV/aids</a>: Dathi, sumários e boletins.</li></ul>';
  }

  // ------------------------------------------------------------------ ciclo de atualização
  function atualizar() {
    if (pendente) return; pendente = true;
    requestAnimationFrame(function () {
      pendente = false;
      sincronizarCamadas(); renderPainel(); aplicarMapas();
    });
  }

  // ------------------------------------------------------------------ início
  function iniciar() {
    DADOS = DVD.dados(); ANOS = DADOS.meta.anos.slice();
    Object.keys(ARQ_GEO).forEach(function (n) {
      FEATS[n] = GEO[n].features.map(function (f) { var id = String(f.properties[ID_PROP[n]]); return { id: id, nome: f.properties.DRS_NOME || f.properties.RRAS_NOME || f.properties.RS_NOME || id, geometry: f.geometry, bbox: bboxDe(f.geometry) }; });
    });
    construirCamadas(); construirPainel();
    $('dvBtnPainel').onclick = function () { E.painel = !E.painel; document.body.classList.toggle('painelAberto', E.painel); this.setAttribute('aria-pressed', String(E.painel)); posicaoSwipe(); enquadrar(false); };
    if (EMBED) { var f = $('dvBtnFechar'); f.hidden = false; f.onclick = function () { parent.postMessage({ dv: 'fechar' }, '*'); }; }
    sincronizarCamadas(); renderPainel();
    iniciarMapas();
    if (!lados.E) { ['E', 'D'].forEach(function (k) { lados[k] = { lado: k }; aplicarLado(lados[k]); }); }
    window.DV = { E: E, DVD: DVD, DVG: DVG, atualizar: atualizar, lados: lados };
  }
  var noms = Object.keys(ARQ_GEO);
  Promise.all([DVD.carregar('data/hiv_dados.json')].concat(noms.map(function (n) { return json(ARQ_GEO[n]).then(function (g) { GEO[n] = g; }); }))
    .concat([json('api/maps-auth').then(function (r) { if (!r || !r.auth) throw 0; AUTH = r.auth; })
      .catch(function () { return json('/api/maps-config').then(function (r) { AUTH = r.key ? { authType: 'subscriptionKey', subscriptionKey: r.key } : null; }); })   // site estático (portfólio): a função /api/maps-config entrega a chave
      .catch(function () { AUTH = null; })]))
    .then(iniciar).catch(erro);
})();
