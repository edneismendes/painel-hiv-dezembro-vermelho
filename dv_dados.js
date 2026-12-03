/* Dezembro Vermelho (HIV/aids): motor de dados do widget. Sem DOM: roda no navegador e no Node (tests/test_dv_dados.js).
   Lê data/hiv_dados.json (gerado por scripts/gerar_dezembro_vermelho.py) e responde: camadas do mapa por divisão e ano, séries e
   indicadores do painel com os filtros de território, sexo, idade, raça/cor e escolaridade.
   Município das bases do PIMC = LOCAL DO CUIDADO. O índice NM (645) é "sem município" (municípios pequenos agrupados pelo Ministério). */
(function (raiz) {
  'use strict';
  var D = null, NM = 0, NA = 0, ANO0 = 2016, FM = 0;
  var memo = {};

  var NIVEIS = [['municipio', 'Município'], ['drs', 'DRS'], ['rras', 'RRAS'], ['rs', 'Região de Saúde']];
  var FP = ['n', 'c', 'lt200', 'ge350', 't0', 't1', 't2', 't3', 't4', 't5'];                        // campos do cubo "prim"
  var FA = ['tarv', 'int', 'gt', 'gv', 'cvS', 'cvN', 'c50S', 'c50N'];                              // campos do cubo "ano"

  // ------------------------------------------------------------------ carga
  function tipar(cubo) {
    var o = { len: cubo.cols.length ? cubo[cubo.cols[0]].length : 0 };
    cubo.cols.forEach(function (c) { o[c] = Int32Array.from(cubo[c]); });
    return o;
  }
  function iniciar(dados) {
    D = dados; NM = D.geo.cods.length; NA = D.meta.anos.length; ANO0 = D.meta.anos[0]; FM = NM + 1; memo = {};
    D.prim = tipar(D.prim); D.mes = tipar(D.mes); D.ano = tipar(D.ano);
    var pop = new Float32Array(NM * NA * 12);
    for (var m = 0; m < NM; m++) for (var a = 0; a < NA; a++) for (var s = 0; s < 2; s++) for (var f = 0; f < 6; f++) pop[((m * NA + a) * 2 + s) * 6 + f] = D.pop[m][a][s][f];
    D.popT = pop; D.pop = null;
    // decodifica a chave demográfica k = sexo*168 + idade*24 + raça*4 + escolaridade
    D.kS = new Int8Array(504); D.kI = new Int8Array(504); D.kR = new Int8Array(504); D.kE = new Int8Array(504);
    for (var k = 0; k < 504; k++) { D.kS[k] = Math.floor(k / 168); D.kI[k] = Math.floor(k / 24) % 7; D.kR[k] = Math.floor(k / 4) % 6; D.kE[k] = k % 4; }
    return D;
  }
  function carregar(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(url + ' → HTTP ' + r.status); return r.json(); }).then(iniciar);
  }

  // ------------------------------------------------------------------ filtros
  function filtroDemo(f) { f = f || {}; return { sexo: f.sexo == null ? -1 : +f.sexo, idade: f.idade == null ? -1 : +f.idade, raca: f.raca == null ? -1 : +f.raca, esc: f.esc == null ? -1 : +f.esc }; }
  function chaveDemo(f) { return f.sexo + '|' + f.idade + '|' + f.raca + '|' + f.esc; }
  function mascaraK(f, sem) {
    var m = new Uint8Array(504);
    for (var k = 0; k < 504; k++) {
      m[k] = ((sem === 'sexo' || f.sexo < 0 || D.kS[k] === f.sexo) && (sem === 'idade' || f.idade < 0 || D.kI[k] === f.idade) &&
              (sem === 'raca' || f.raca < 0 || D.kR[k] === f.raca) && (sem === 'esc' || f.esc < 0 || D.kE[k] === f.esc)) ? 1 : 0;
    }
    return m;
  }
  /* Municípios incluídos pelo filtro territorial {drs, rras, rs, mun} (vazio = todos, inclusive "sem município"). */
  function selecaoMun(t) {
    t = t || {};
    var sel = new Uint8Array(FM), alguma = !!(t.drs || t.rras || t.rs || t.mun);
    for (var m = 0; m < NM; m++) {
      sel[m] = (!t.drs || D.geo.drs[m] === t.drs) && (!t.rras || D.geo.rras[m] === t.rras) && (!t.rs || D.geo.rs[m] === t.rs) && (!t.mun || D.geo.cods[m] === t.mun) ? 1 : 0;
    }
    sel[NM] = alguma ? 0 : 1;
    return sel;
  }

  // ------------------------------------------------------------------ matrizes agregadas por (ano, município) para um filtro demográfico
  function matriz(nome, f) {
    var chave = nome + '#' + chaveDemo(f);
    if (memo[chave]) return memo[chave];
    var cubo = D[nome], k = mascaraK(f), campos = nome === 'prim' ? FP : FA, F = campos.length;
    var out = new Float64Array(NA * FM * F), cols = campos.map(function (c) { return cubo[c]; });
    for (var i = 0; i < cubo.len; i++) {
      if (!k[cubo.k[i]]) continue;
      var base = (cubo.a[i] * FM + cubo.m[i]) * F;
      for (var j = 0; j < F; j++) out[base + j] += cols[j][i];
    }
    return (memo[chave] = { v: out, F: F });
  }
  function matrizMes(f) {
    var chave = 'mes#' + chaveDemo(f);
    if (memo[chave]) return memo[chave];
    var c = D.mes, k = mascaraK(f), out = new Float64Array(NA * 12 * FM);
    for (var i = 0; i < c.len; i++) if (k[c.k[i]]) out[c.ym[i] * FM + c.m[i]] += c.n[i];
    return (memo[chave] = out);
  }
  /* População do filtro por (ano, município); null quando o denominador não existe (raça/cor, escolaridade, sexo ou idade sem informação). */
  function populacao(f) {
    if (f.raca >= 0 || f.esc >= 0 || f.sexo === 2 || f.idade === 6) return null;
    var chave = 'pop#' + f.sexo + '|' + f.idade;
    if (memo[chave]) return memo[chave];
    var out = new Float64Array(NA * FM);
    for (var m = 0; m < NM; m++) for (var a = 0; a < NA; a++) {
      var s = 0;
      for (var x = 0; x < 2; x++) { if (f.sexo >= 0 && f.sexo !== x) continue;
        for (var q = 0; q < 6; q++) { if (f.idade >= 0 && f.idade !== q) continue; s += D.popT[((m * NA + a) * 2 + x) * 6 + q]; } }
      out[a * FM + m] = s;
    }
    return (memo[chave] = out);
  }

  // ------------------------------------------------------------------ divisões do mapa
  function unidades(nivel) {
    var chave = 'un#' + nivel;
    if (memo[chave]) return memo[chave];
    var G = D.geo, ids = [], nomes = {}, de = new Int32Array(FM).fill(-1), ix = {};
    function add(id, nome, m) { if (!(id in ix)) { ix[id] = ids.length; ids.push(id); nomes[id] = nome; } de[m] = ix[id]; }
    for (var m = 0; m < NM; m++) {
      if (nivel === 'municipio') add(G.cods[m], D.nomes[m], m);
      else if (nivel === 'drs') add(G.drs[m], 'DRS ' + G.drs[m] + ' – ' + (G.drs_nomes[G.drs[m]] || ''), m);
      else if (nivel === 'rras') add(G.rras[m], G.rras_nomes[G.rras[m]] || 'RRAS ' + G.rras[m], m);
      else add(G.rs[m], G.rs_nomes[G.rs[m]] || G.rs[m], m);
    }
    return (memo[chave] = { ids: ids, nomes: nomes, de: de, ix: ix, n: ids.length });
  }
  function agregarUnidades(porMun, un) {
    var out = new Float64Array(un.n);
    for (var m = 0; m < NM; m++) if (un.de[m] >= 0) out[un.de[m]] += porMun[m];
    return out;
  }

  // ------------------------------------------------------------------ camadas do mapa
  /* cada camada devolve, para um ano, num[] e den[] por município (den null = valor absoluto) e a escala k (100 = %, 1e5 = por 100 mil) */
  var G_PIMC = 'Diagnósticos (PIMC, local do cuidado)', G_CUIDADO = 'Cuidado contínuo (PIMC, local do cuidado)', G_RES = 'Cascata do HIV por município de residência (BI)', G_PREV = 'Prevenção combinada';
  var CAMADAS = [
    { id: 'casos', grupo: G_PIMC, rotulo: 'Pessoas diagnosticadas com HIV/aids (casos)', unid: 'casos', demog: true, anos: 'pimc', decimais: 0 },
    { id: 'taxa', grupo: G_PIMC, rotulo: 'Taxa de detecção (por 100 mil hab.)', unid: 'por 100 mil', demog: true, anos: 'pimc', decimais: 1, k: 1e5 },
    { id: 'tardio', grupo: G_PIMC, rotulo: 'Diagnóstico tardio: % com CD4 < 200', unid: '%', demog: true, anos: 'pimc', decimais: 1, k: 100, minDen: 10 },
    { id: 'tarv30', grupo: G_PIMC, rotulo: '% que iniciou a Tarv em até 30 dias', unid: '%', demog: true, anos: 'pimc', decimais: 1, k: 100, minDen: 10 },
    { id: 'emtarv', grupo: G_CUIDADO, rotulo: '% em Tarv no fim do ano', unid: '%', demog: true, anos: 'pimc', decimais: 1, k: 100, minDen: 20 },
    { id: 'interrup', grupo: G_CUIDADO, rotulo: '% em interrupção de Tarv (> 60 dias de atraso)', unid: '%', demog: true, anos: 'pimc', decimais: 1, k: 100, minDen: 20 },
    { id: 'cv', grupo: G_CUIDADO, rotulo: '% com carga viral suprimida (< 1.000 cópias)', unid: '%', demog: true, anos: 'pimc', decimais: 1, k: 100, minDen: 20 },
    { id: 'pvha', grupo: G_RES, rotulo: 'Pessoas vivendo com HIV/aids identificadas', unid: 'pessoas', demog: false, anos: 'cascata', decimais: 0 },
    { id: 'pvhaTx', grupo: G_RES, rotulo: 'Pessoas identificadas por 100 mil hab.', unid: 'por 100 mil', demog: false, anos: 'cascata', decimais: 0, k: 1e5 },
    { id: 'tarvRes', grupo: G_RES, rotulo: '% das identificadas em Tarv', unid: '%', demog: false, anos: 'cascata', decimais: 1, k: 100, minDen: 20 },
    { id: 'cvRes', grupo: G_RES, rotulo: '% em Tarv com carga viral suprimida', unid: '%', demog: false, anos: 'cascata', decimais: 1, k: 100, minDen: 20 },
    { id: 'pqavs', grupo: G_RES, rotulo: 'PQAVS 12: % do 1º CD4 < 200 (residência)', unid: '%', demog: false, anos: 'pqavs', decimais: 1, k: 100, minDen: 10 },
    { id: 'prep', grupo: G_PREV, rotulo: 'Usuários em PrEP em 31/12', unid: 'pessoas', demog: false, anos: 'prep', decimais: 0 },
    { id: 'prepTx', grupo: G_PREV, rotulo: 'Usuários em PrEP por 100 mil hab.', unid: 'por 100 mil', demog: false, anos: 'prep', decimais: 1, k: 1e5 },
    { id: 'pep', grupo: G_PREV, rotulo: 'Dispensações de PEP (UDM + URE)', unid: 'dispensações', demog: false, anos: 'pep', decimais: 0 }
  ];
  function camada(id) { return CAMADAS.filter(function (c) { return c.id === id; })[0]; }
  function anosDe(c) {
    if (c.anos === 'pimc') return D.meta.anos.slice();
    return D[c.anos].anos.slice();
  }
  function fatiaAno(bloco, campo, ano) { return bloco[String(ano)] ? bloco[String(ano)][campo] : null; }
  function popAno(ano, f) {                                   // anos fora da janela (2026 do BI) usam a população do último ano
    var P = populacao(f || filtroDemo()), a = Math.min(Math.max(ano - ANO0, 0), NA - 1);
    return P ? P.subarray(a * FM, (a + 1) * FM) : null;
  }
  function porMunicipio(c, f, ano) {
    var num = new Float64Array(FM), den = null, a = ano - ANO0, M, i, v;
    var fa = function (campo) { return fatiaAno(D[c.anos], campo, ano); };
    function copiar(arr) { var o = new Float64Array(FM); if (arr) for (var m = 0; m < NM; m++) o[m] = arr[m]; return o; }
    if (c.anos === 'pimc') {
      if (a < 0 || a >= NA) return null;
      var prim = c.id === 'casos' || c.id === 'taxa' || c.id === 'tardio' || c.id === 'tarv30';
      M = matriz(prim ? 'prim' : 'ano', f);
      var F = M.F, at = function (campo, m) { return M.v[(a * FM + m) * F + (prim ? FP : FA).indexOf(campo)]; };
      for (var m = 0; m <= NM; m++) {
        if (c.id === 'casos' || c.id === 'taxa') num[m] = at('n', m);
        else if (c.id === 'tardio') { num[m] = at('lt200', m); (den = den || new Float64Array(FM))[m] = at('c', m); }
        else if (c.id === 'tarv30') { num[m] = at('t0', m) + at('t1', m) + at('t2', m); (den = den || new Float64Array(FM))[m] = at('n', m); }
        else if (c.id === 'emtarv') { num[m] = at('tarv', m); (den = den || new Float64Array(FM))[m] = at('tarv', m) + at('int', m) + at('gt', m) + at('gv', m); }
        else if (c.id === 'interrup') { num[m] = at('int', m); (den = den || new Float64Array(FM))[m] = at('tarv', m) + at('int', m) + at('gt', m) + at('gv', m); }
        else if (c.id === 'cv') { num[m] = at('cvS', m); (den = den || new Float64Array(FM))[m] = at('cvS', m) + at('cvN', m); }
      }
      if (c.id === 'taxa') { den = popAno(ano, f); if (!den) return null; den = Float64Array.from(den); }
      return { num: num, den: den };
    }
    if (c.id === 'pvha') return { num: copiar(fa('ident')), den: null };
    if (c.id === 'pvhaTx') return { num: copiar(fa('ident')), den: Float64Array.from(popAno(ano)) };
    if (c.id === 'tarvRes') return { num: copiar(fa('tarv')), den: copiar(fa('ident')) };
    if (c.id === 'cvRes') return { num: copiar(fa('cvs')), den: copiar(fa('tarv')) };
    if (c.id === 'pqavs') return { num: copiar(fa('lt')), den: copiar(fa('tot')) };
    if (c.id === 'prep') return { num: copiar(fa('em')), den: null };
    if (c.id === 'prepTx') return { num: copiar(fa('em')), den: Float64Array.from(popAno(ano)) };
    if (c.id === 'pep') return { num: copiar(fa('disp')), den: null };
    return null;
  }
  /* valor da camada por unidade da divisão (NaN = sem dado: denominador pequeno demais ou camada indisponível com o filtro) */
  function valoresCamada(c, f, nivel, ano) {
    f = filtroDemo(f);
    var un = unidades(nivel), pm = porMunicipio(c, c.demog ? f : filtroDemo(), ano), out = new Float64Array(un.n).fill(NaN);
    if (!pm) return { un: un, v: out, num: null, den: null };
    var num = agregarUnidades(pm.num, un), den = pm.den ? agregarUnidades(pm.den, un) : null, k = c.k || 1;
    for (var i = 0; i < un.n; i++) {
      if (!den) { out[i] = num[i]; continue; }
      if (den[i] <= 0 || (c.minDen && den[i] < c.minDen)) continue;
      out[i] = num[i] / den[i] * k;
    }
    return { un: un, v: out, num: num, den: den };
  }
  function indisponivel(c, f) { f = filtroDemo(f); return c.id === 'taxa' && !!c.demog && populacao(f) === null; }

  /* cortes em classes por quantis (mesmos cortes em todos os anos da camada, para comparar o swipe de anos) */
  function quebras(c, f, nivel, nClasses) {
    nClasses = nClasses || 10; f = filtroDemo(f);
    var chave = ['q', c.id, nivel, chaveDemo(c.demog ? f : filtroDemo()), nClasses].join('#');
    if (memo[chave]) return memo[chave];
    var vals = [];
    anosDe(c).forEach(function (ano) { var r = valoresCamada(c, f, nivel, ano).v; for (var i = 0; i < r.length; i++) if (isFinite(r[i]) && r[i] > 0) vals.push(r[i]); });
    vals.sort(function (a, b) { return a - b; });
    var cortes = [];
    if (vals.length) for (var q = 1; q < nClasses; q++) {
      var x = vals[Math.min(vals.length - 1, Math.floor(vals.length * q / nClasses))];
      if (!cortes.length || x > cortes[cortes.length - 1]) cortes.push(x);
    }
    return (memo[chave] = { cortes: cortes, max: vals.length ? vals[vals.length - 1] : 0, min: vals.length ? vals[0] : 0 });
  }

  // ------------------------------------------------------------------ indicadores do painel (território + filtros)
  function soma(sel, v, F, a, j) { var s = 0, b = a * FM * F; for (var m = 0; m <= NM; m++) if (sel[m]) s += v[b + m * F + j]; return s; }
  function popSel(sel, f, a) { var P = populacao(f); if (!P) return null; var s = 0; for (var m = 0; m < NM; m++) if (sel[m]) s += P[a * FM + m]; return s; }
  function razao(n, d, k, min) { return d > (min || 0) ? n / d * (k || 100) : null; }

  /* séries anuais do território/filtros: um objeto por ano */
  function serieAnual(t, f) {
    f = filtroDemo(f);
    var sel = selecaoMun(t), P = matriz('prim', f), A = matriz('ano', f), out = [];
    for (var a = 0; a < NA; a++) {
      var p = function (j) { return soma(sel, P.v, P.F, a, FP.indexOf(j)); }, s = function (j) { return soma(sel, A.v, A.F, a, FA.indexOf(j)); };
      var n = p('n'), c = p('c'), tem = [p('t0'), p('t1'), p('t2'), p('t3'), p('t4'), p('t5')];
      var tarv = s('tarv'), it = s('int'), gt = s('gt'), gv = s('gv'), pessoas = tarv + it + gt + gv, pop = popSel(sel, f, a);
      out.push({
        ano: ANO0 + a, n: n, pop: pop, taxa: pop ? n / pop * 1e5 : null,
        cd4: c, lt200: p('lt200'), ge350: p('ge350'), tardio: razao(p('lt200'), c, 100, 4), oportuno: razao(p('ge350'), c, 100, 4),
        tempo: tem, tarv30: razao(tem[0] + tem[1] + tem[2], n, 100, 4), naoIniciou: razao(tem[5], n, 100, 4),
        pessoas: pessoas, tarv: tarv, int: it, gt: gt, gv: gv,
        pTarv: razao(tarv, pessoas, 100, 4), pInt: razao(it, pessoas, 100, 4), pGT: razao(gt, pessoas, 100, 4), pGV: razao(gv, pessoas, 100, 4),
        cvS: s('cvS'), cvN: s('cvN'), pCV: razao(s('cvS'), s('cvS') + s('cvN'), 100, 4), c50S: s('c50S'), c50N: s('c50N'), pCV50: razao(s('c50S'), s('c50S') + s('c50N'), 100, 4),
        comCV: s('cvS') + s('cvN'), pComCV: razao(s('cvS') + s('cvN'), tarv, 100, 4)
      });
    }
    return out;
  }
  /* diagnósticos por mês (120 pontos: 2016-01 a 2025-12) */
  function serieMensal(t, f) {
    f = filtroDemo(f);
    var sel = selecaoMun(t), M = matrizMes(f), out = new Float64Array(NA * 12);
    for (var i = 0; i < out.length; i++) { var s = 0; for (var m = 0; m <= NM; m++) if (sel[m]) s += M[i * FM + m]; out[i] = s; }
    return out;
  }
  /* perfil dos diagnósticos do ano por uma dimensão (aplica todos os filtros menos o da própria dimensão): sexo, idade, raca, esc */
  function perfil(dim, t, f, ano) {
    f = filtroDemo(f);
    var sel = selecaoMun(t), c = D.prim, k = mascaraK(f, dim), col = { sexo: D.kS, idade: D.kI, raca: D.kR, esc: D.kE }[dim], out = new Array(D.dims[dim].length).fill(0), a = ano - ANO0;
    for (var i = 0; i < c.len; i++) if (c.a[i] === a && sel[c.m[i]] && k[c.k[i]]) out[col[c.k[i]]] += c.n[i];
    return out;
  }
  /* valores por unidade da divisão ao longo dos anos (bolhas): medida 'casos' | 'taxa' */
  function valoresUnidades(nivel, f, medida) {
    f = filtroDemo(f);
    var c = camada(medida), un = unidades(nivel), anos = D.meta.anos, out = [];
    anos.forEach(function (ano) { out.push(valoresCamada(c, f, nivel, ano).v); });
    return { un: un, anos: anos, v: out, estado: serieAnual({}, f).map(function (s) { return medida === 'taxa' ? s.taxa : s.n; }) };
  }
  /* PrEP e PEP do território (só filtro territorial) */
  function serieMunicipal(bloco, campo, t, divPop) {
    var sel = selecaoMun(t), anos = D[bloco].anos, f0 = filtroDemo();
    return anos.map(function (ano) {
      var v = D[bloco][String(ano)][campo], s = 0, p = 0, P = divPop ? popAno(ano, f0) : null;
      for (var m = 0; m < NM; m++) if (sel[m]) { s += v[m]; if (P) p += P[m]; }
      return { ano: ano, v: s, taxa: divPop && p ? s / p * 1e5 : null };
    });
  }
  function tabelaSinan(rotuloLinha, indice) {
    var achadas = D.sinan.filter(function (t) { return t.linhas[rotuloLinha]; });
    var t = achadas[indice || 0];
    return t ? { colunas: t.colunas, valores: t.linhas[rotuloLinha] } : null;
  }

  function nomeUnidade(nivel, id) { var un = unidades(nivel); return un.nomes[id] || id; }
  function opcoesTerritorio(t) {   // listas de opções (id, nome) já filtradas pelos outros níveis
    t = t || {};
    var res = { drs: {}, rras: {}, rs: {}, mun: [] };
    for (var m = 0; m < NM; m++) {
      var G = D.geo;
      if ((!t.rras || G.rras[m] === t.rras) && (!t.rs || G.rs[m] === t.rs) && (!t.mun || G.cods[m] === t.mun)) res.drs[G.drs[m]] = 1;
      if ((!t.drs || G.drs[m] === t.drs) && (!t.rs || G.rs[m] === t.rs) && (!t.mun || G.cods[m] === t.mun)) res.rras[G.rras[m]] = 1;
      if ((!t.drs || G.drs[m] === t.drs) && (!t.rras || G.rras[m] === t.rras) && (!t.mun || G.cods[m] === t.mun)) res.rs[G.rs[m]] = 1;
      if ((!t.drs || G.drs[m] === t.drs) && (!t.rras || G.rras[m] === t.rras) && (!t.rs || G.rs[m] === t.rs)) res.mun.push([G.cods[m], D.nomes[m]]);
    }
    res.mun.sort(function (a, b) { return a[1].localeCompare(b[1], 'pt-BR'); });
    return res;
  }

  var API = {
    carregar: carregar, iniciar: iniciar, dados: function () { return D; }, NIVEIS: NIVEIS, CAMADAS: CAMADAS, camada: camada, anosDe: anosDe,
    filtroDemo: filtroDemo, selecaoMun: selecaoMun, unidades: unidades, valoresCamada: valoresCamada, quebras: quebras, indisponivel: indisponivel,
    serieAnual: serieAnual, serieMensal: serieMensal, perfil: perfil, valoresUnidades: valoresUnidades, serieMunicipal: serieMunicipal, tabelaSinan: tabelaSinan,
    nomeUnidade: nomeUnidade, opcoesTerritorio: opcoesTerritorio, populacao: populacao, NM: function () { return NM; }
  };
  raiz.DVD = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
