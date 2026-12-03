/* Dezembro Vermelho (HIV/aids): gráficos do painel em SVG puro (sem bibliotecas). Cada função devolve uma string SVG/HTML.
   Elementos interativos levam data-tip (texto do balão) e data-clique (valor devolvido ao painel ao clicar). */
(function (raiz) {
  'use strict';
  var PAL = ['#FFEC9D', '#FAC881', '#F4A464', '#E87444', '#D9402A', '#BF2729', '#912534', '#64243E', '#3D1B28', '#161212'];
  var TXT = 'rgba(255,255,255,.9)', MUT = 'rgba(255,255,255,.58)', GRADE = 'rgba(255,255,255,.13)';
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function nf(v, dec) { return v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 }); }
  function pct(v, dec) { return v == null || !isFinite(v) ? '–' : nf(v, dec == null ? 1 : dec) + '%'; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function corRampa(t, maxIdx) {   // t em [0,1] -> cor da paleta vermelha (do amarelo ao vinho; o preto final não é usado em gráficos sobre fundo escuro)
    var n = maxIdx == null ? 7 : maxIdx; return PAL[Math.max(0, Math.min(n - 1, Math.floor(t * n)))];
  }
  function tip(s) { return ' data-tip="' + esc(s) + '"'; }
  function svg(w, h, corpo, cls) { return '<svg class="dvsvg ' + (cls || '') + '" viewBox="0 0 ' + w + ' ' + h + '" width="100%" role="img" preserveAspectRatio="xMidYMid meet">' + corpo + '</svg>'; }
  function texto(x, y, s, o) {
    o = o || {};
    return '<text x="' + r1(x) + '" y="' + r1(y) + '" font-size="' + (o.t || 10) + '" fill="' + (o.cor || MUT) + '" text-anchor="' + (o.a || 'start') + '"' + (o.peso ? ' font-weight="' + o.peso + '"' : '') +
      (o.halo ? ' stroke="rgba(14,6,8,.85)" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round"' : '') + (o.rot ? ' transform="rotate(' + o.rot + ' ' + r1(x) + ' ' + r1(y) + ')"' : '') + '>' + esc(s) + '</text>';
  }

  /* ---------------------------------------------------------------- streamgraph em espiral (ano a ano, janeiro no topo, sentido horário) */
  function espiral(serie, anos, taxas, o) {
    o = o || {};
    var W = 440, H = 440, cx = W / 2, cy = H / 2 + 4, n = serie.length, voltas = n / 12, r0 = 24, R = 190, gap = (R - r0) / voltas, sub = 4;
    var sm = new Float64Array(n + 1), i, j, mx = 0;                  // espessura nos limites entre meses (média dos vizinhos = suaviza sem inventar dado)
    for (j = 0; j <= n; j++) { sm[j] = j === 0 ? serie[0] : (j === n ? serie[n - 1] : (serie[j - 1] + serie[j]) / 2); if (sm[j] > mx) mx = sm[j]; }
    var esp = mx > 0 ? gap * 0.7 / mx : 0;                       // faixa mais fina que a distância entre voltas: cada ano continua legível
    function pt(t, dr) { var ang = 2 * Math.PI * ((t % 12) / 12), r = r0 + gap * (t / 12) + dr; return [cx + r * Math.sin(ang), cy - r * Math.cos(ang)]; }
    function esp_t(t) { var j0 = Math.floor(t), f = t - j0; return sm[Math.min(n, j0)] * (1 - f) + sm[Math.min(n, j0 + 1)] * f; }
    var s = '', k;
    for (k = 0; k < 12; k++) {       // eixos radiais dos meses
      var a = 2 * Math.PI * k / 12, p2 = [cx + (R + 10) * Math.sin(a), cy - (R + 10) * Math.cos(a)];
      s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + r1(p2[0]) + '" y2="' + r1(p2[1]) + '" stroke="' + GRADE + '" stroke-dasharray="3 3"/>';
    }
    s += texto(cx, 11, 'Jan', { a: 'middle', cor: TXT, t: 11 }) + texto(W - 6, cy + 4, 'Abr', { a: 'end', cor: TXT, t: 11 }) + texto(cx, H - 3, 'Jul', { a: 'middle', cor: TXT, t: 11 }) + texto(6, cy + 4, 'Out', { cor: TXT, t: 11 });
    var cor0 = o.cor || null;
    for (i = 0; i < n; i++) {        // um polígono por mês (permite o balão ao passar o mouse)
      var ext = [], inn = [], q;
      for (q = 0; q <= sub; q++) { var t = i + q / sub, e = esp_t(t) * esp / 2; ext.push(pt(t, e)); inn.push(pt(t, -e)); }
      var d = 'M' + ext.map(function (p) { return r1(p[0]) + ' ' + r1(p[1]); }).join('L') + 'L' + inn.reverse().map(function (p) { return r1(p[0]) + ' ' + r1(p[1]); }).join('L') + 'Z';
      var cor = cor0 || corRampa(mx > 0 ? serie[i] / mx : 0, 7);
      var ano = anos[Math.floor(i / 12)];
      s += '<path class="seg" d="' + d + '" fill="' + cor + '" fill-opacity=".92" stroke="' + cor + '" stroke-width=".5"' +
        tip(MESES[i % 12] + '/' + ano + ': ' + nf(serie[i]) + (o.rotuloValor || ' diagnósticos') + (taxas && taxas[Math.floor(i / 12)] != null ? ' · taxa do ano: ' + nf(taxas[Math.floor(i / 12)], 1) + ' por 100 mil' : '')) + ' data-clique="' + ano + '"/>';
    }
    var linha = [];
    for (i = 0; i <= n * 4; i++) { var p = pt(i / 4, 0); linha.push(r1(p[0]) + ' ' + r1(p[1])); }
    s += '<path d="M' + linha.join('L') + '" fill="none" stroke="#FFEC9D" stroke-opacity=".5" stroke-width=".7" pointer-events="none"/>';
    anos.forEach(function (ano, yi) {   // rótulo de cada volta, à direita do eixo de janeiro
      var p = pt(12 * yi, 0);
      s += texto(p[0] + 4, p[1] + 3, ano + '→', { t: 8.5, cor: '#fff', halo: true, peso: 600 });
    });
    return svg(W, H, s, 'espiral');
  }

  /* ---------------------------------------------------------------- colunas anuais (casos) + pontos (taxa) */
  function colunasAnuais(serie, o) {
    o = o || {};
    var W = 440, H = 128, ml = 34, mr = 36, mt = 14, mb = 18, n = serie.length, cw = (W - ml - mr) / n, mxN = 0, mxT = 0, i;
    serie.forEach(function (d) { if (d.n > mxN) mxN = d.n; if (d.taxa != null && d.taxa > mxT) mxT = d.taxa; });
    var yN = function (v) { return mt + (H - mt - mb) * (1 - v / (mxN || 1)); }, yT = function (v) { return mt + (H - mt - mb) * (1 - v / (mxT || 1)); };
    var s = '', pts = [];
    [0, .5, 1].forEach(function (f) { var y = mt + (H - mt - mb) * (1 - f); s += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + y + '" y2="' + y + '" stroke="' + GRADE + '"/>' + texto(ml - 4, y + 3, nf(mxN * f), { a: 'end', t: 8.5 }) + (mxT ? texto(W - mr + 4, y + 3, nf(mxT * f, 0), { t: 8.5, cor: '#F4A464' }) : ''); });
    for (i = 0; i < n; i++) {
      var d = serie[i], x = ml + i * cw, y = yN(d.n), sel = d.ano === o.ano;
      s += '<rect x="' + r1(x + cw * .16) + '" y="' + r1(y) + '" width="' + r1(cw * .68) + '" height="' + r1(H - mb - y) + '" rx="2" fill="' + (sel ? '#E87444' : '#912534') + '"' + (d.ano === o.parcial ? ' fill-opacity=".6" stroke="#F4A464" stroke-dasharray="2 2"' : '') +
        tip(d.ano + ': ' + nf(d.n) + ' diagnósticos' + (d.taxa != null ? ' · ' + nf(d.taxa, 1) + ' por 100 mil' : '') + (d.ano === o.parcial ? ' (ano em consolidação)' : '')) + ' data-clique="' + d.ano + '"/>';
      s += texto(x + cw / 2, H - 5, String(d.ano).slice(2), { a: 'middle', t: 8.5, cor: sel ? '#fff' : MUT, peso: sel ? 700 : 400 });
      if (d.taxa != null) pts.push([x + cw / 2, yT(d.taxa)]);
    }
    if (pts.length) {
      s += '<path d="M' + pts.map(function (p) { return r1(p[0]) + ' ' + r1(p[1]); }).join('L') + '" fill="none" stroke="#FFEC9D" stroke-width="1.6"/>';
      pts.forEach(function (p, k) { s += '<circle cx="' + r1(p[0]) + '" cy="' + r1(p[1]) + '" r="2.8" fill="#FFEC9D" stroke="#3D1B28"' + tip(serie[k].ano + ': taxa de detecção ' + nf(serie[k].taxa, 1) + ' por 100 mil') + '/>'; });
    }
    s += texto(ml, 9, 'colunas: casos', { t: 8.5, cor: '#E87444' }) + (mxT ? texto(W - mr, 9, 'linha: taxa/100 mil', { t: 8.5, cor: '#FFEC9D', a: 'end' }) : '');
    return svg(W, H, s);
  }

  /* ---------------------------------------------------------------- dispersão por região ao longo dos anos (modelo "dot plot" do exemplo da Eslovênia) */
  function bolhas(res, o) {
    o = o || {};
    var W = 440, H = 300, ml = 40, mr = 12, mt = 16, mb = 22, anos = res.anos, n = anos.length, cw = (W - ml - mr) / n, un = res.un;
    var raio = un.n > 200 ? 1.9 : (un.n > 40 ? 3 : 4.6), mx = 0, i, j, v;
    res.v.forEach(function (arr) { for (j = 0; j < arr.length; j++) if (isFinite(arr[j]) && arr[j] > mx) mx = arr[j]; });
    var raiz2 = un.n > 100;     // com muitas regiões (municípios) a capital esmaga o resto: escala de raiz quadrada
    var f = function (x) { return raiz2 ? Math.sqrt(x) : x; }, topo = f(mx) || 1;
    var Y = function (x) { return mt + (H - mt - mb) * (1 - f(x) / topo); };
    var s = '', fr = [0, .25, .5, .75, 1];
    fr.forEach(function (q) { var tv = (raiz2 ? q * q : q) * mx, y = Y(tv); s += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + r1(y) + '" y2="' + r1(y) + '" stroke="' + GRADE + '"/>' + texto(ml - 5, y + 3, nf(tv, mx < 20 ? 1 : 0), { a: 'end', t: 8.5 }); });
    var mediaPts = [], selIdx = {};
    (o.sel || []).forEach(function (id) { selIdx[id] = 1; });
    var marcados = [], sels = [];
    for (i = 0; i < n; i++) {
      var cxk = ml + (i + .5) * cw, arr = res.v[i], pts = [], soma = 0, cnt = 0;
      for (j = 0; j < arr.length; j++) if (isFinite(arr[j])) { pts.push({ j: j, v: arr[j] }); soma += arr[j]; cnt++; }
      pts.sort(function (a, b) { return a.v - b.v; });
      var colocados = [], passo = raio * 2.05;
      pts.forEach(function (p) {
        var y = Y(p.v), dx = 0, k = 0, ok = false;
        while (!ok && k < 60) {
          var cand = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * passo * .62;
          ok = true;
          for (var q = colocados.length - 1; q >= 0 && ok; q--) {      // os valores chegam em ordem crescente: y só diminui, então basta olhar os vizinhos próximos
            var c = colocados[q], ddy = c.y - y; if (ddy > passo * 1.2) break;
            var ddx = c.x - cand; if (ddx * ddx + ddy * ddy < passo * passo) ok = false;
          }
          if (ok) dx = cand; k++;
        }
        var lim = cw / 2 - raio; dx = Math.max(-lim, Math.min(lim, dx));
        colocados.push({ x: dx, y: y });
        p.x = cxk + dx; p.y = y;
      });
      if (cnt) mediaPts.push([cxk, Y(soma / cnt), soma / cnt]);
      var maxP = pts[pts.length - 1], minP = pts[0];
      pts.forEach(function (p) {
        var id = un.ids[p.j], nome = un.nomes[id], eSel = selIdx[id];
        var extremo = anos[i] === o.ano && (p === maxP || p === minP);
        if (eSel) { sels.push({ p: p, i: i, nome: nome, id: id }); return; }
        if (extremo) { marcados.push({ p: p, nome: nome, id: id, i: i }); return; }
        s += '<circle cx="' + r1(p.x) + '" cy="' + r1(p.y) + '" r="' + raio + '" fill="#E87444" fill-opacity=".38" stroke="#F4A464" stroke-opacity=".7" stroke-width=".6" data-id="' + esc(id) + '"' + tip(nome + ' · ' + anos[i] + ': ' + nf(p.v, o.dec || 0) + (o.unid ? ' ' + o.unid : '')) + ' data-clique="' + esc(id) + '"/>';
      });
      s += texto(cxk, H - 6, String(anos[i]).slice(2), { a: 'middle', t: 8.5, cor: anos[i] === o.ano ? '#fff' : MUT, peso: anos[i] === o.ano ? 700 : 400 });
    }
    if (mediaPts.length) {   // média das regiões (linha pontilhada, como a média do exemplo)
      s += '<path d="M' + mediaPts.map(function (p) { return r1(p[0]) + ' ' + r1(p[1]); }).join('L') + '" fill="none" stroke="#FFEC9D" stroke-width="1" stroke-dasharray="2 3" opacity=".9"/>';
      var u = mediaPts[mediaPts.length - 1]; s += texto(W - mr, u[1] - 4, 'média', { a: 'end', t: 8.5, cor: '#FFEC9D' });
    }
    var linhaSel = sels.map(function (q) { return [ml + (q.i + .5) * cw, q.p.y]; });
    if (linhaSel.length > 1) s += '<path d="M' + linhaSel.map(function (p) { return r1(p[0]) + ' ' + r1(p[1]); }).join('L') + '" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>';
    marcados.forEach(function (q) {
      var cor = q.p.v === mx ? '#D9402A' : '#F4A464';
      s += '<circle cx="' + r1(q.p.x) + '" cy="' + r1(q.p.y) + '" r="' + (raio + 2.4) + '" fill="' + cor + '" stroke="#fff" stroke-width="1" data-id="' + esc(q.id) + '"' + tip(q.nome + ' · ' + anos[q.i] + ': ' + nf(q.p.v, o.dec || 0)) + ' data-clique="' + esc(q.id) + '"/>';
      var dir = q.p.x > W * .6;
      s += texto(q.p.x + (dir ? -(raio + 6) : raio + 6), q.p.y + 3, nf(q.p.v, o.dec || 0) + ' · ' + q.nome.replace(/^DRS \d+ – /, ''), { t: 9, cor: '#fff', halo: true, a: dir ? 'end' : 'start', peso: 600 });
    });
    sels.forEach(function (q) {
      s += '<circle cx="' + r1(q.p.x) + '" cy="' + r1(q.p.y) + '" r="' + (raio + 2.6) + '" fill="#FFEC9D" stroke="#fff" stroke-width="1.2" data-id="' + esc(q.id) + '"' + tip(q.nome + ' · ' + anos[q.i] + ': ' + nf(q.p.v, o.dec || 0) + (o.unid ? ' ' + o.unid : '')) + ' data-clique="' + esc(q.id) + '"/>';
    });
    if (sels.length) { var u2 = sels[sels.length - 1]; s += texto(Math.min(u2.p.x, W - 70), u2.p.y - raio - 6, u2.nome.replace(/^DRS \d+ – /, ''), { t: 9.5, cor: '#FFEC9D', halo: true, peso: 700, a: u2.p.x > W - 80 ? 'end' : 'start' }); }
    return svg(W, H, s, 'bolhas');
  }

  /* ---------------------------------------------------------------- barras horizontais clicáveis (perfil dos diagnósticos) */
  function barrasH(itens, o) {
    o = o || {};
    var tot = 0, mx = 0; itens.forEach(function (it) { tot += it.v; if (it.v > mx) mx = it.v; });
    var h = '<div class="dvbh">';
    itens.forEach(function (it, k) {
      var p = tot ? it.v / tot * 100 : 0, w = mx ? it.v / mx * 100 : 0, sel = o.sel === k;
      h += '<button type="button" class="dvbh-l' + (sel ? ' on' : '') + '" data-dim="' + o.dim + '" data-v="' + k + '"' + tip(it.rot + ': ' + nf(it.v) + ' (' + nf(p, 1) + '%) — clique para filtrar') + '>' +
        '<span class="rot">' + esc(it.rot) + '</span><span class="bar"><i style="width:' + r1(w) + '%;background:' + corRampa(.2 + .55 * (k / Math.max(1, itens.length - 1)), 8) + '"></i></span><span class="val">' + nf(p, 1) + '%</span></button>';
    });
    return h + '</div>';
  }

  /* ---------------------------------------------------------------- linhas por ano (um ou mais indicadores em %) */
  function linhas(series, anos, o) {
    o = o || {};
    var W = 440, H = o.h || 150, ml = 34, mr = 52, mt = 12, mb = 20, n = anos.length, dx = (W - ml - mr) / Math.max(1, n - 1), mn = o.min == null ? 0 : o.min, mx = o.max == null ? 100 : o.max;
    var Y = function (v) { return mt + (H - mt - mb) * (1 - (v - mn) / (mx - mn)); };
    var s = '', k, i;
    for (k = 0; k <= 4; k++) { var v = mn + (mx - mn) * k / 4, y = Y(v); s += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + r1(y) + '" y2="' + r1(y) + '" stroke="' + GRADE + '"/>' + texto(ml - 5, y + 3, nf(v, 0) + (o.sufixo || ''), { a: 'end', t: 8.5 }); }
    (o.ref || []).forEach(function (r) {
      var y = Y(r.v); s += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + r1(y) + '" y2="' + r1(y) + '" stroke="' + (r.cor || '#FFEC9D') + '" stroke-dasharray="4 3" opacity=".8"/>' + texto(W - mr + 3, y + 3, r.rot, { t: 8.5, cor: r.cor || '#FFEC9D' });
    });
    for (i = 0; i < n; i++) if (n < 12 || i % 2 === 0 || i === n - 1) s += texto(ml + i * dx, H - 6, String(anos[i]).slice(2), { a: 'middle', t: 8.5 });
    series.forEach(function (sr) {
      var seg = [], cor = sr.cor, ult = null;
      for (i = 0; i < n; i++) {
        var val = sr.v[i];
        if (val == null || !isFinite(val)) { if (seg.length) { s += '<path d="M' + seg.join('L') + '" fill="none" stroke="' + cor + '" stroke-width="1.8"/>'; seg = []; } continue; }
        seg.push(r1(ml + i * dx) + ' ' + r1(Y(val))); ult = [ml + i * dx, Y(val), val, i];
      }
      if (seg.length) s += '<path d="M' + seg.join('L') + '" fill="none" stroke="' + cor + '" stroke-width="1.8"/>';
      for (i = 0; i < n; i++) { var vv = sr.v[i]; if (vv != null && isFinite(vv)) s += '<circle cx="' + r1(ml + i * dx) + '" cy="' + r1(Y(vv)) + '" r="2.4" fill="' + cor + '" stroke="#1a0b10" stroke-width=".8"' + tip(sr.nome + ' · ' + anos[i] + ': ' + nf(vv, 1) + (o.sufixo || '')) + '/>'; }
      if (ult) s += texto(Math.min(ult[0] + 5, W - mr + 4), ult[1] + 3, nf(ult[2], 1) + (o.sufixo || ''), { t: 9, cor: cor, peso: 700, halo: true });
    });
    if (o.ano != null) { var ia = anos.indexOf(o.ano); if (ia >= 0) s += '<line x1="' + r1(ml + ia * dx) + '" x2="' + r1(ml + ia * dx) + '" y1="' + mt + '" y2="' + (H - mb) + '" stroke="#fff" stroke-opacity=".35" stroke-dasharray="2 2"/>'; }
    return svg(W, H, s);
  }

  /* ---------------------------------------------------------------- colunas empilhadas 100% por ano */
  function empilhado(linhasAno, chaves, anos, o) {
    o = o || {};
    var W = 440, H = o.h || 150, ml = 30, mr = 6, mt = 8, mb = 20, n = anos.length, cw = (W - ml - mr) / n, s = '', i, k;
    [0, 50, 100].forEach(function (p) { var y = mt + (H - mt - mb) * (1 - p / 100); s += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + y + '" y2="' + y + '" stroke="' + GRADE + '"/>' + texto(ml - 4, y + 3, p + '%', { a: 'end', t: 8.5 }); });
    for (i = 0; i < n; i++) {
      var tot = 0, acc = 0, x = ml + i * cw; chaves.forEach(function (c) { tot += linhasAno[i][c.k] || 0; });
      if (tot > 0) chaves.forEach(function (c) {
        var v = linhasAno[i][c.k] || 0, hh = (H - mt - mb) * v / tot, y = mt + (H - mt - mb) - acc - hh; acc += hh;
        if (hh > 0) s += '<rect x="' + r1(x + cw * .12) + '" y="' + r1(y) + '" width="' + r1(cw * .76) + '" height="' + r1(hh) + '" fill="' + c.cor + '"' + tip(anos[i] + ' · ' + c.rot + ': ' + nf(v) + ' (' + nf(v / tot * 100, 1) + '%)') + '/>';
      });
      s += texto(x + cw / 2, H - 6, String(anos[i]).slice(2), { a: 'middle', t: 8.5, cor: anos[i] === o.ano ? '#fff' : MUT, peso: anos[i] === o.ano ? 700 : 400 });
    }
    return svg(W, H, s) + '<div class="dvleg">' + chaves.map(function (c) { return '<span><i style="background:' + c.cor + '"></i>' + esc(c.rot) + '</span>'; }).join('') + '</div>';
  }

  /* ---------------------------------------------------------------- cascata de cuidado (95-95-95): barras de funil com a meta e a referência do Brasil */
  function cascata(etapas) {
    var h = '<div class="dvcasc">';
    etapas.forEach(function (e) {
      var w = e.pct == null ? 0 : Math.max(2, Math.min(100, e.pct));
      h += '<div class="dvcasc-l"><div class="rot">' + esc(e.rot) + '<small>' + esc(e.sub || '') + '</small></div>' +
        '<div class="bar"' + tip(e.rot + ': ' + pct(e.pct) + (e.n != null ? ' (' + nf(e.n) + ' pessoas)' : '') + (e.br != null ? ' · Brasil: ' + e.br + '%' : '')) + '>' +
        '<i style="width:' + r1(w) + '%;background:' + e.cor + '"></i><b class="meta" style="left:95%"></b>' + (e.br != null ? '<b class="br" style="left:' + e.br + '%"></b>' : '') + '</div>' +
        '<div class="val">' + pct(e.pct) + '</div></div>';
    });
    return h + '</div><div class="dvleg"><span><i class="m"></i>meta de 95%</span><span><i class="b"></i>Brasil (referência)</span></div>';
  }

  raiz.DVG = { PAL: PAL, esc: esc, nf: nf, pct: pct, espiral: espiral, colunasAnuais: colunasAnuais, bolhas: bolhas, barrasH: barrasH, linhas: linhas, empilhado: empilhado, cascata: cascata, corRampa: corRampa };
  if (typeof module !== 'undefined') module.exports = raiz.DVG;
})(typeof window !== 'undefined' ? window : globalThis);
