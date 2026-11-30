// Token Launch Radar — dashboard logic (no network: data comes from data.dat
// beside this page, written by main.ts from the frozen snapshot).
//
// The value model, repeated here so the page explains itself:
//   implied = TVL x peerMultiple x growth x age x chains
//   peerMultiple = median mcap/TVL of token-bearing protocols in the same
//     category (>= 3 peers, else the global median). growth = 1 + clamped
//     7-day TVL change. age = 1 + 5% per year the protocol has run with no
//     token recorded (capped at 4 years). chains = 1 + 2% per extra chain.
(function () {
  'use strict';

  var state = { data: null, q: '', cat: '', chain: '', minTvl: 0, sort: 'implied', watchOnly: false };

  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function pct(g) {
    if (g === null || g === undefined) return '<span class="pill">n/a</span>';
    var cls = g >= 0 ? 'up' : 'down';
    return '<span class="' + cls + '">' + (g >= 0 ? '+' : '') + g.toFixed(1) + '%</span>';
  }

  function $(id) { return document.getElementById(id); }

  function filteredRows() {
    var rows = state.data.rows.filter(function (r) {
      if (state.watchOnly && !r.w) return false;
      if (state.cat && r.c !== state.cat) return false;
      if (state.chain && r.ch.indexOf(state.chain) === -1) return false;
      if (r.t < state.minTvl) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.n.toLowerCase().indexOf(q) === -1 && r.s.toLowerCase().indexOf(q) === -1) return false;
      }
      return true;
    });
    var by = {
      implied: function (a, b) { return b.v - a.v; },
      tvl: function (a, b) { return b.t - a.t; },
      growth: function (a, b) { return (b.g === null ? -999 : b.g) - (a.g === null ? -999 : a.g); },
      age: function (a, b) { return b.a - a.a; }
    }[state.sort];
    return rows.sort(by);
  }

  function renderBoard() {
    var rows = filteredRows();
    var html = '';
    rows.forEach(function (r, i) {
      var rankCls = r.r <= 3 ? 'rank' + r.r : '';
      html += '<tr data-slug="' + esc(r.s) + '"><td class="num ' + rankCls + '">' + (state.sort === 'implied' ? r.r : (i + 1)) + '</td>'
        + '<td><strong>' + esc(r.n) + '</strong>' + (r.w ? '<span class="wl">WATCHLIST</span>' : '') + '<br><span class="note">' + esc(r.s) + '</span></td>'
        + '<td>' + esc(r.c || '—') + '</td>'
        + '<td><span class="pill">' + esc(r.ch.slice(0, 2).join(', ')) + (r.ch.length > 2 ? ' +' + (r.ch.length - 2) : '') + '</span></td>'
        + '<td class="num">' + money(r.t) + '</td>'
        + '<td class="num">' + pct(r.g) + '</td>'
        + '<td class="num">' + (r.a ? r.a.toFixed(1) + 'y' : '—') + '</td>'
        + '<td class="num"><strong>' + money(r.v) + '</strong></td>'
        + '<td class="num">' + r.m.toFixed(3) + '×</td>'
        + '<td><button type="button" data-farm="' + esc(r.s) + '">Farm plan</button></td></tr>';
    });
    $('rows').innerHTML = html || '<tr><td colspan="10">No protocol matches these filters. Reset them to see the full board.</td></tr>';
    $('count').textContent = rows.length + ' of ' + state.data.rows.length + ' protocols shown — ranked by ' +
      ({ implied: 'implied value', tvl: 'TVL', growth: '7-day growth', age: 'age without token' }[state.sort]) + '.';
    document.querySelectorAll('#rows tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function (ev) {
        if (ev.target.tagName === 'BUTTON') return;
        showDetail(tr.getAttribute('data-slug'));
      });
    });
    document.querySelectorAll('#rows button[data-farm]').forEach(function (b) {
      b.addEventListener('click', function () { showDetail(b.getAttribute('data-farm')); });
    });
  }

  function showDetail(slug) {
    var r = null;
    state.data.rows.forEach(function (x) { if (x.s === slug) r = x; });
    if (!r) return;
    var growthF = r.g === null ? 1 : 1 + Math.min(60, Math.max(-30, r.g)) / 100;
    var ageF = 1 + Math.min(r.a || 0, 4) * 0.05;
    var chainF = 1 + Math.min(Math.max(r.ch.length - 1, 0), 5) * 0.02;
    var base = r.t * r.m;
    $('dName').textContent = '#' + r.r + ' — ' + r.n + (r.w ? '  ·  on the snapshot watchlist' : '');
    $('dMeta').textContent = (r.c || 'Uncategorised') + ' · ' + r.ch.join(', ') + ' · TVL ' + money(r.t) +
      ' · 7-day ' + (r.g === null ? 'not reported' : (r.g >= 0 ? '+' : '') + r.g.toFixed(1) + '%') +
      ' · tracked since ' + (r.a ? r.a.toFixed(1) + ' years with no token recorded' : 'date not reported') + '.';
    $('dBreak').innerHTML =
      '<div><span>Peer multiple</span><b>' + r.m.toFixed(3) + '×</b></div>' +
      '<div><span>Base (TVL × peer)</span><b>' + money(base) + '</b></div>' +
      '<div><span>Growth factor</span><b>×' + growthF.toFixed(2) + '</b></div>' +
      '<div><span>Age factor</span><b>×' + ageF.toFixed(2) + '</b></div>' +
      '<div><span>Chain factor</span><b>×' + chainF.toFixed(2) + '</b></div>' +
      '<div><span>Implied value</span><b>' + money(r.v) + '</b></div>';
    $('dSteps').innerHTML = r.f.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    $('detail').hidden = false;
    if (location.hash !== '#' + r.s) history.replaceState(null, '', '#' + r.s);
    // Detail becomes the page: hide the long board so the detail sits at the
    // top with no scrolling needed (headless screenshots capture the top).
    document.body.classList.add('detail-open');
    window.scrollTo(0, 0);
  }

  function closeDetail() {
    $('detail').hidden = true;
    document.body.classList.remove('detail-open');
    history.replaceState(null, '', location.pathname + location.search);
  }

  function fillSelects() {
    var cats = {}, chains = {};
    state.data.rows.forEach(function (r) {
      if (r.c) cats[r.c] = true;
      r.ch.forEach(function (c) { chains[c] = true; });
    });
    Object.keys(cats).sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; $('cat').appendChild(o);
    });
    Object.keys(chains).sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; $('chain').appendChild(o);
    });
    var peers = state.data.peers.map(function (p) {
      return '<tr><td>' + esc(p.category) + '</td><td class="num">' + p.n + '</td><td class="num">' + p.median.toFixed(3) + '×</td></tr>';
    }).join('');
    $('peerRows').innerHTML = peers;
  }

  function bind() {
    $('q').addEventListener('input', function () { state.q = $('q').value.trim(); renderBoard(); });
    $('cat').addEventListener('change', function () { state.cat = $('cat').value; renderBoard(); });
    $('chain').addEventListener('change', function () { state.chain = $('chain').value; renderBoard(); });
    $('minTvl').addEventListener('change', function () { state.minTvl = Number($('minTvl').value); renderBoard(); });
    $('sort').addEventListener('change', function () { state.sort = $('sort').value; renderBoard(); });
    $('watchOnly').addEventListener('change', function () { state.watchOnly = $('watchOnly').checked; renderBoard(); });
    $('reset').addEventListener('click', function () {
      state.q = ''; state.cat = ''; state.chain = ''; state.minTvl = 0; state.sort = 'implied'; state.watchOnly = false;
      $('q').value = ''; $('cat').value = ''; $('chain').value = ''; $('minTvl').value = '0';
      $('sort').value = 'implied'; $('watchOnly').checked = false;
      closeDetail(); renderBoard();
    });
    $('closeDetail').addEventListener('click', closeDetail);
    window.addEventListener('hashchange', function () {
      var slug = location.hash.slice(1);
      if (slug) showDetail(slug); else closeDetail();
    });
  }

  function boot(data) {
    state.data = data;
    $('asof').textContent = data.asOf;
    $('meta').innerHTML = '<b>' + data.rows.length + '</b> pre-token protocols<br>' + data.watchlistCount +
      ' on the watchlist · snapshot ' + esc(data.asOf);
    fillSelects();
    bind();
    // Preset filters from the address bar, e.g. ?category=Risk%20Curators.
    var params = new URLSearchParams(location.search);
    var preset = params.get('category');
    if (preset) { state.cat = preset; $('cat').value = preset; }
    var chainPreset = params.get('chain');
    if (chainPreset) { state.chain = chainPreset; $('chain').value = chainPreset; }
    renderBoard();
    var slug = location.hash.slice(1);
    if (slug) showDetail(slug);
  }

  fetch('data.dat').then(function (res) {
    if (!res.ok) throw new Error('data.dat missing');
    return res.json();
  }).then(boot).catch(function () {
    $('meta').textContent = 'Could not load data.dat — serve this folder over local HTTP (for example, python3 -m http.server in the output folder) and reload.';
    $('count').textContent = 'The board needs its data file. Serve the output folder over local HTTP and reload.';
  });
})();
