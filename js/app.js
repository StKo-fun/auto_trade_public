(function () {
  const state = {
    data: window.__AUTO_TRADE_DATA__ || null,
    activeSim: "layer1_walk_forward",
    activeSimSpan: "1w",
    activeLayer: "layer1",
    activeHpoBlockIdx: -1,
    tdnetFilter: "all",
    tdnetQuery: "",
    newsFilter: "all",
    newsQuery: "",
  };

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtYen(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "-";
    return "¥" + Math.round(Number(v)).toLocaleString("ja-JP");
  }

  function fmtSignedYen(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "-";
    const n = Math.round(Number(v));
    return (n >= 0 ? "+" : "-") + "¥" + Math.abs(n).toLocaleString("ja-JP");
  }

  function fmtPct(v, digits = 2, signed = true) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "-";
    const n = Number(v);
    const prefix = signed && n > 0 ? "+" : "";
    return `${prefix}${n.toFixed(digits)}%`;
  }

  function fmtNum(v, digits = 2) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "-";
    const n = Number(v);
    return n >= 999 ? "INF" : n.toFixed(digits);
  }

  function renderHeaderAndStatus(data) {
    const meta = data.meta || {};
    const sys = data.system_status || {};
    const usage = sys.agy_usage || {};

    document.getElementById("last-updated-text").textContent = meta.generated_at_jst || "-";
    document.getElementById("footer-commit").textContent = `auto_trade: ${meta.auto_trade_commit || "-"}`;
    if (meta.is_backtest_disclaimer) {
      document.getElementById("global-disclaimer").textContent = meta.is_backtest_disclaimer;
    }

    document.getElementById("sys-event-title").textContent = sys.event || "稼働監視・サイト同期中";
    document.getElementById("sys-event-detail").textContent = sys.detail || "-";

    const p5 = usage.five_hour_pct;
    const pw = usage.weekly_pct;
    document.getElementById("q-5h-fill").style.width = p5 != null ? `${Math.min(100, Math.max(0, p5))}%` : "0%";
    document.getElementById("q-5h-val").textContent = p5 != null ? `${p5.toFixed(0)}%` : "-";
    document.getElementById("q-wk-fill").style.width = pw != null ? `${Math.min(100, Math.max(0, pw))}%` : "0%";
    document.getElementById("q-wk-val").textContent = pw != null ? `${pw.toFixed(0)}%` : "-";
    document.getElementById("agy-usage-raw").textContent = usage.summary || "取得情報なし";
  }

  function renderHeroKPIs(data) {
    const l1 = data.models?.layer1 || {};
    const l1Top = l1.metrics?.top || {};
    const l1Port = l1.metrics?.port_top || {};
    const hold = data.models?.holdout || {};
    const hTop = hold.top || {};
    const hSim = data.simulations_300k?.layer1_holdout?.top || {};
    const l2 = data.models?.layer2 || {};
    const l2Top = l2.metrics?.top || {};

    const cards = [
      {
        label: `Layer 1 WF OOS (Iter ${l1.iteration || "-"})`,
        val: `PF ${fmtNum(l1Top.pf)}`,
        cls: "pos",
        sub: `N=${l1Top.n || 0} / 勝率 ${fmtPct(l1Top.win_rate, 1, false)} / 平均 ${fmtPct(l1Top.net_ret)} (Sharpe ${fmtNum(l1Port.sharpe)})`,
      },
      {
        label: `封印 Holdout (${hold.holdout_date_range || "-"})`,
        val: `PF ${fmtNum(hTop.pf)}`,
        cls: "cyan",
        sub: `N=${hTop.n || 0} / 勝率 ${fmtPct(hTop.win_rate, 1, false)} / 30万円勝週率 ${fmtPct(hSim.win_week_rate, 0, false)}`,
      },
      {
        label: `Layer 2 場中5分足 (Iter ${l2.iteration || "-"})`,
        val: `IC ${Number(l2.metrics?.pooled_rank_ic || 0) >= 0 ? "+" : ""}${fmtNum(l2.metrics?.pooled_rank_ic, 4)}`,
        cls: "cyan",
        sub: `対日経超過 ${fmtPct(l2Top.mean_ex_n225_pct)} / 単調性 ${l2.metrics?.monotonic ? "PASS" : "-"}`,
      },
      {
        label: "リアルタイム巡回ログ (Web一本化)",
        val: `${(data.tdnet_feed || []).length} / ${(data.news_feed || []).length}`,
        cls: "",
        sub: "TDnet適時開示 / 広域テーマニュース（Discord終了済み）",
      },
    ];

    document.getElementById("kpi-grid").innerHTML = cards
      .map(
        (c) => `
      <div class="glass-card kpi-card">
        <div class="kpi-label">${esc(c.label)}</div>
        <div class="kpi-val ${c.cls}">${esc(c.val)}</div>
        <div class="kpi-sub">${esc(c.sub)}</div>
      </div>`
      )
      .join("");

    const dl = data.data_lake || {};
    const dlItems = [
      ["J-Quants決算", `${Number(dl.jquants_events || 0).toLocaleString()}件 (${dl.jquants_days || 0}日)`],
      ["TDnet 31日", `${Number(dl.tdnet_31d_index || 0).toLocaleString()}件 (採点${Number(dl.tdnet_31d_scored || 0).toLocaleString()})`],
      ["過去ニュース", `${Number(dl.macro_news_raw || 0).toLocaleString()}件 (採点${dl.macro_news_scored || 0})`],
      ["日足銘柄", `${Number(dl.daily_stocks || 0).toLocaleString()}銘柄`],
      ["5分足データ", `${Number(dl.intraday_5m_stocks || 0).toLocaleString()}銘柄 / 233万本`],
    ];
    document.getElementById("datalake-strip").innerHTML = dlItems
      .map(
        ([k, v]) => `
      <div class="dl-item">
        <span class="dl-label">${esc(k)}</span>
        <span class="dl-val">${esc(v)}</span>
      </div>`
      )
      .join("");
  }

  function renderSim300k(data) {
    const sims = data.simulations_300k || {};
    const is1m = state.activeSimSpan === "1m";
    const simKey = is1m ? `${state.activeSim}_1m` : state.activeSim;
    const bundle = sims[simKey] || sims[state.activeSim] || sims.layer1_walk_forward || {};
    const top = bundle.top || {};
    const base = bundle.base || {};

    const meanCap = Number(top.mean_end_capital || 300000);
    const medCap = Number(top.median_end_capital || 300000);
    const worstCap = Number((is1m ? top.worst_month : top.worst_week) ?? top.worst_week ?? 300000);
    const bestCap = Number((is1m ? top.best_month : top.best_week) ?? top.best_week ?? 300000);
    const baseMean = Number(base.mean_end_capital || 300000);
    const diffBase = meanCap - baseMean;
    const winRate = is1m ? (top.win_month_rate ?? top.win_week_rate) : top.win_week_rate;
    const unitLabel = is1m ? "か月" : "週";
    const winUnitLabel = is1m ? "窓" : "週";
    const maxIntraDD = top.max_intra_month_dd_pct;

    const span = Math.max(bestCap - worstCap, 1);
    const meanPos = Math.min(98, Math.max(2, ((meanCap - worstCap) / span) * 100));
    const medPos = Math.min(98, Math.max(2, ((medCap - worstCap) / span) * 100));
    const noWkndBadge = sims.no_weekend_carry
      ? `<span class="badge-nowknd">土日持ち越しなし</span>`
      : "";

    document.getElementById("sim-summary-card").innerHTML = `
      <div class="card-title">${esc(bundle.label || "30万円仮想取引")} — 仮想終了資金サマリー ${noWkndBadge}</div>
      <div class="sim-metrics-grid">
        <div class="mini-box">
          <div class="lbl">Top選定 平均終了資金</div>
          <div class="val ${meanCap >= 300000 ? "pos" : "neg"}">${fmtYen(meanCap)} <span class="val-sub">(${fmtPct((meanCap / 300000 - 1) * 100)})</span></div>
        </div>
        <div class="mini-box">
          <div class="lbl">Top選定 中央値</div>
          <div class="val ${medCap >= 300000 ? "pos" : "neg"}">${fmtYen(medCap)} <span class="val-sub">(${fmtPct((medCap / 300000 - 1) * 100)})</span></div>
        </div>
        <div class="mini-box">
          <div class="lbl">${is1m ? "月間最大DD（複利）" : "無選別Base平均との差"}</div>
          <div class="val ${is1m ? (Number(maxIntraDD || 0) >= -3 ? "pos" : "neg") : (diffBase >= 0 ? "pos" : "neg")}">
            ${is1m ? fmtPct(maxIntraDD ?? 0, 2) : `${fmtSignedYen(diffBase)} / ${unitLabel}`}
          </div>
        </div>
        <div class="mini-box">
          <div class="lbl">稼働${winUnitLabel} / 勝${is1m ? "月" : "週"}率</div>
          <div class="val">${top.n_active_windows || 0}/${top.n_windows || 0}${winUnitLabel} (${fmtPct(winRate, 1, false)})</div>
        </div>
      </div>
      <div class="range-bar-wrap">
        <div style="font-size:0.74rem;color:var(--text-dim);">最悪${is1m ? "月" : "週"}〜最良${is1m ? "月" : "週"}レンジ（白線: 平均 / 中央値）</div>
        <div class="range-bar-track">
          <div class="range-marker" style="left:${medPos.toFixed(1)}%;opacity:0.55" title="中央値 ${fmtYen(medCap)}"></div>
          <div class="range-marker" style="left:${meanPos.toFixed(1)}%" title="平均 ${fmtYen(meanCap)}"></div>
        </div>
        <div class="range-labels">
          <span>最悪: ${fmtYen(worstCap)}</span>
          <span>Base: ${fmtYen(baseMean)}</span>
          <span>最良: ${fmtYen(bestCap)}</span>
        </div>
      </div>
    `;

    const winners = top.top_winners || [];
    const losers = top.top_losers || [];
    const renderStockRows = (arr, isWin) =>
      arr.length
        ? arr
            .map(
              (s) => `
          <div class="stock-item">
            <div class="stock-left">
              <span class="stock-code">${esc(s.code)}</span>
              <span class="stock-name" title="${esc(s.name || "")}">${esc(s.name || "")}</span>
            </div>
            <div class="stock-bottom">
              <span class="stock-cnt">${s.count || 1}回</span>
              <span class="mono stock-right ${isWin ? "pos" : "neg"}">${fmtSignedYen(s.pnl_yen)} (${fmtPct(s.ret_pct, 1)})</span>
            </div>
          </div>`
            )
            .join("")
        : `<div style="color:var(--text-muted);font-size:0.78rem;">該当なし</div>`;

    document.getElementById("sim-stocks-card").innerHTML = `
      <div class="card-title">銘柄別 仮想損益（対象 ${top.unique_stocks_traded || 0}銘柄 / 延べ ${top.unique_trades_count || 0}回）</div>
      <div class="stock-split">
        <div>
          <div class="stock-list-title" style="color:var(--emerald)">▲ 利益貢献トップ</div>
          ${renderStockRows(winners, true)}
        </div>
        <div>
          <div class="stock-list-title" style="color:var(--coral)">▼ 損失上位</div>
          ${renderStockRows(losers, false)}
        </div>
      </div>
    `;

    const latest = (is1m ? top.latest_month_summary : top.latest_week_summary) || top.latest_week_summary || top.latest_month_summary || {};
    const trades = latest.trades || [];
    const tableHtml = trades.length
      ? `<div class="table-scroll">
          <table class="hud-table">
            <thead>
              <tr>
                <th>エントリー日時</th><th>コード</th><th>企業名</th>
                <th class="num">株数</th><th class="num">投資額</th><th class="num">仮想損益</th><th class="num">騰落率</th>
              </tr>
            </thead>
            <tbody>
              ${trades
                .map(
                  (t) => `
                <tr>
                  <td class="mono">${esc(t.entry_date)}</td>
                  <td class="mono" style="color:var(--cyan);font-weight:700">${esc(t.code)}</td>
                  <td>${esc(t.name || "-")}</td>
                  <td class="num">${Number(t.shares || 100).toLocaleString()}株</td>
                  <td class="num">${fmtYen(t.invested)}</td>
                  <td class="num ${Number(t.pnl_yen) >= 0 ? "pos" : "neg"}">${fmtSignedYen(t.pnl_yen)}</td>
                  <td class="num ${Number(t.ret_pct) >= 0 ? "pos" : "neg"}">${fmtPct(t.ret_pct, 2)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
        <div class="mobile-ledger-list">
          ${trades
            .map(
              (t) => `
            <div class="mobile-ledger-item">
              <div class="ml-head">
                <span class="stock-code">${esc(t.code)}</span>
                <span class="ml-name">${esc(t.name || "-")}</span>
              </div>
              <div class="ml-meta">
                <span>${esc(t.entry_date)} ｜ ${Number(t.shares || 100).toLocaleString()}株 / ${fmtYen(t.invested)}</span>
                <span class="mono stock-right ${Number(t.pnl_yen) >= 0 ? "pos" : "neg"}">${fmtSignedYen(t.pnl_yen)} (${fmtPct(t.ret_pct, 1)})</span>
              </div>
            </div>`
            )
            .join("")}
        </div>`
      : `<div style="color:var(--text-muted);font-size:0.82rem;">直近稼働週の明細がありません。</div>`;

    document.getElementById("sim-ledger-card").innerHTML = `
      <div class="card-title">
        直近稼働${is1m ? "月（20営業日複利）" : "週（月〜金完結）"}の仮想売買明細（学習テスト）:
        <span class="mono" style="color:var(--cyan)">${esc(latest.period || "-")}</span>
        ｜ 終了 <span class="mono">${fmtYen(latest.end_capital)}</span>
        (<span class="mono ${Number(latest.pnl_yen || 0) >= 0 ? "pos" : "neg"}">${fmtSignedYen(latest.pnl_yen)}</span>)
      </div>
      ${tableHtml}
    `;
  }

  function renderHpoPanel(data) {
    const hpoBlocks = (data.hpo_grid && data.hpo_grid.blocks) || [];
    const el = document.getElementById("hpo-card");
    if (!hpoBlocks.length) {
      el.innerHTML = `
        <div class="card-title">LightGBM ハイパーパラメータ・グリッドサーチ（Phase 2 Ready）</div>
        <div style="font-size:0.82rem;color:var(--text-dim);">
          段階的グリッドサーチを実行すると <code>logs/hpo_grid_results.json</code> の探索結果が自動表示されます。
        </div>`;
      return;
    }

    if (state.activeHpoBlockIdx < 0 || state.activeHpoBlockIdx >= hpoBlocks.length) {
      state.activeHpoBlockIdx = hpoBlocks.length - 1;
    }
    const blk = hpoBlocks[state.activeHpoBlockIdx];
    const trials = (blk.trials || []).slice().sort((a, b) => {
      if (a.is_selected && !b.is_selected) return -1;
      if (!a.is_selected && b.is_selected) return 1;
      return (Number(b.top_pf) || 0) - (Number(a.top_pf) || 0);
    }).slice(0, 12);

    const tabsHtml = hpoBlocks
      .map(
        (b, idx) =>
          `<button class="pill ${idx === state.activeHpoBlockIdx ? "active" : ""}" data-hpo-idx="${idx}">${esc(
            String(b.block_name || `Block ${idx + 1}`).split(":")[0]
          )} (${(b.trials || []).length})</button>`
      )
      .join("");

    const formatParamChips = (p) =>
      Object.entries(p || {})
        .map(([k, v]) => `<span class="hpo-chip">${esc(k)}=${esc(v)}</span>`)
        .join("");

    const mobileHpoCards = trials
      .slice(0, 8)
      .map(
        (t) => `
        <div class="mobile-hpo-item ${t.is_selected ? "selected-row" : ""}">
          <div class="mhpo-top">
            <span class="mono" style="font-weight:700">PF ${fmtNum(t.top_pf)} <span style="color:var(--text-dim);font-weight:400">/ IC ${fmtNum(t.pooled_rank_ic, 4)}</span></span>
            <span>${t.is_selected ? '<span class="pos" style="font-weight:700">★ ADOPTED</span>' : t.monotonic ? '<span class="pos">PASS</span>' : '<span class="neg">FAIL</span>'}</span>
          </div>
          <div class="mhpo-metrics mono">
            <span class="${Number(t.top_net_ret) >= 0 ? "pos" : "neg"}">Net ${fmtPct(t.top_net_ret)}</span>
            <span class="${Number(t.top_ex_n225) >= 0 ? "pos" : "neg"}">Ex ${fmtPct(t.top_ex_n225)}</span>
            <span>30万 ${fmtYen(t.sim_300k_mean)}</span>
          </div>
          <div class="mhpo-params">${formatParamChips(t.params)}</div>
        </div>`
      )
      .join("");

    el.innerHTML = `
      <div class="card-title">LightGBM グリッドサーチ結果 — ${esc(blk.block_name || "")}</div>
      <div class="hpo-tabs" id="hpo-tabs">${tabsHtml}</div>
      <div class="table-scroll">
        <table class="hud-table">
          <thead>
            <tr>
              <th>パラメータ組み合わせ</th><th class="num">RankIC</th><th class="num">Top PF</th>
              <th class="num">平均Net</th><th class="num">対日経超過</th><th class="num">30万円平均</th><th>単調性</th><th>判定</th>
            </tr>
          </thead>
          <tbody>
            ${trials
              .map(
                (t) => `
              <tr class="${t.is_selected ? "selected-row" : ""}">
                <td class="hpo-param-cell">${formatParamChips(t.params)}</td>
                <td class="num">${fmtNum(t.pooled_rank_ic, 4)}</td>
                <td class="num" style="font-weight:700">${fmtNum(t.top_pf)}</td>
                <td class="num ${Number(t.top_net_ret) >= 0 ? "pos" : "neg"}">${fmtPct(t.top_net_ret)}</td>
                <td class="num ${Number(t.top_ex_n225) >= 0 ? "pos" : "neg"}">${fmtPct(t.top_ex_n225)}</td>
                <td class="num">${fmtYen(t.sim_300k_mean)}</td>
                <td>${t.monotonic ? '<span class="pos">PASS</span>' : '<span class="neg">FAIL</span>'}</td>
                <td>${t.is_selected ? '<span class="pos" style="font-weight:700">★ ADOPTED</span>' : "-"}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
      <div class="mobile-hpo-list">${mobileHpoCards}</div>
    `;

    el.querySelector("#hpo-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-hpo-idx]");
      if (!btn) return;
      state.activeHpoBlockIdx = Number(btn.dataset.hpoIdx);
      renderHpoPanel(state.data);
    });
  }

  function renderModelAndHPO(data) {
    const isL1 = state.activeLayer === "layer1";
    const m = (data.models && data.models[state.activeLayer]) || {};
    const params = m.lgb_params || {};
    const th = m.thresholds || {};
    const metrics = m.metrics || {};

    const chips = [
      `Strategy: ${m.strategy_name || "-"}`,
      `Iter: ${m.iteration || "-"}`,
      `Features: ${m.feature_count || 0}`,
      `Train: ${Number(m.train_rows || 0).toLocaleString()}件`,
      `trees: ${params.n_estimators ?? "-"}`,
      `lr: ${params.learning_rate ?? "-"}`,
      `depth/leaves: ${params.max_depth ?? "-"}/${params.num_leaves ?? "-"}`,
      `min_child: ${params.min_child_samples ?? "-"}`,
      `L1/L2: ${params.reg_alpha ?? "-"}/${params.reg_lambda ?? "-"}`,
    ];
    if (isL1) {
      chips.push(`loss: ${m.objective || "-"}`, `catW: ${th.catalyst_sample_weight ?? "-"}`, `SL: ${th.sl_atr_mult ?? "-"}x ATR`);
    } else {
      chips.push(
        `N225 Gate: ≥ ${m.execution_gate?.min_intraday_n225_ret != null ? (m.execution_gate.min_intraday_n225_ret * 100).toFixed(2) + "%" : "-"}`,
        `Orderbook: ${m.orderbook_target || "kabu STATION API"} (準備済)`
      );
    }

    document.getElementById("model-spec-card").innerHTML = `
      <div class="card-title">${isL1 ? "Layer 1: 日足 × 決算サプライズ × マクロ追い風" : "Layer 2: 場中5分足 初動スパイク→押し目反転 × 将来板API"}</div>
      <div style="font-size:0.81rem;color:var(--text-dim);">
        ${
          isL1
            ? "J-Quants業績修正・進捗超過・増配・日足テクニカル・業種別マクロ追い風（28特徴量）から、5営業日超過リターン上位を厳選。"
            : "開示直後の「初動 +0.5%以上 → 押し目 -1.0%以上 → 陽線反転（出来高1.25倍）」を確定足の次足始値で狙い、日経急落日は自動遮断。"
        }
      </div>
      <div class="param-chips">${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}</div>
    `;

    // Monotonicity Chart
    const top = metrics.top || {};
    const base = metrics.base || {};
    const bot = metrics.bot || {};
    const rowsMono = isL1
      ? [
          ["Top 選定", top.net_ret, top.net_ex_n225, top.pf, top.n],
          ["Base 全体", base.net_ret, base.net_ex_n225, base.pf, base.n],
          ["Bot 回避", bot.net_ret, bot.net_ex_n225, bot.pf, bot.n],
        ]
      : [
          ["Top 選定", top.mean_net_pct, top.mean_ex_n225_pct, top.pf, top.n],
          ["Base ゲート通過", base.mean_net_pct, base.mean_ex_n225_pct, base.pf, base.n],
          ["Bot 回避", bot.mean_net_pct, bot.mean_ex_n225_pct, bot.pf, bot.n],
        ];
    const maxAbsRet = Math.max(1.5, ...rowsMono.map((r) => Math.max(Math.abs(Number(r[1] || 0)), Math.abs(Number(r[2] || 0)))));
    document.getElementById("monotonic-chart").innerHTML = rowsMono
      .map(([lbl, net, ex, pf, n]) => {
        const netV = Number(net || 0);
        const exV = Number(ex || 0);
        const wNet = Math.min(100, (Math.abs(netV) / maxAbsRet) * 100);
        const wEx = Math.min(100, (Math.abs(exV) / maxAbsRet) * 100);
        return `
        <div class="bar-item">
          <div class="bar-head">
            <span><strong>${esc(lbl)}</strong> <span class="mono" style="color:var(--text-muted)">(N=${n || 0}, PF=${fmtNum(pf)})</span></span>
            <span class="bar-val ${exV >= 0 ? "pos" : "neg"}">Net ${fmtPct(netV)} / Ex ${fmtPct(exV)}</span>
          </div>
          <div class="bar-track" style="margin-bottom:4px;"><div class="bar-fill ${netV >= 0 ? "pos" : "neg"}" style="width:${wNet.toFixed(1)}%"></div></div>
          <div class="bar-track"><div class="bar-fill ${exV >= 0 ? "" : "neg"}" style="width:${wEx.toFixed(1)}%"></div></div>
        </div>`;
      })
      .join("");

    // Fold-by-Fold Chart (2-row layout for crisp mobile & desktop readability)
    const folds = metrics.folds || [];
    const maxFoldAbs = Math.max(2.0, ...folds.map((f) => Math.abs(Number(isL1 ? f.top?.net_ret : f.top?.mean_net_pct) || 0)));
    document.getElementById("folds-chart").innerHTML = folds
      .map((f) => {
        const net = Number(isL1 ? f.top?.net_ret : f.top?.mean_net_pct) || 0;
        const ic = Number(isL1 ? f.rank_ic : f.ic) || 0;
        const period = isL1 ? f.period : f.val_range;
        const w = Math.min(100, (Math.abs(net) / maxFoldAbs) * 100);
        return `
        <div class="bar-item">
          <div class="bar-head">
            <span class="bar-label">Fold ${esc(String(f.fold).replace("Fold", ""))} (${esc(String(period || ""))})</span>
            <span class="bar-val ${net >= 0 ? "pos" : "neg"}">${fmtPct(net, 2)} <span style="color:var(--text-muted)">IC ${ic >= 0 ? "+" : ""}${ic.toFixed(2)}</span></span>
          </div>
          <div class="bar-track"><div class="bar-fill ${net >= 0 ? "pos" : "neg"}" style="width:${w.toFixed(1)}%"></div></div>
        </div>`;
      })
      .join("");

    // Feature Importances
    const impEntries = Object.entries(metrics.top_importances || {}).slice(0, 8);
    const maxImp = Math.max(1, ...impEntries.map(([, v]) => Number(v || 0)));
    document.getElementById("importance-chart").innerHTML = impEntries
      .map(([k, v]) => {
        const val = Number(v || 0);
        const w = (val / maxImp) * 100;
        return `
        <div class="bar-item">
          <div class="bar-head">
            <span class="bar-label" title="${esc(k)}">${esc(k)}</span>
            <span class="bar-val" style="color:var(--cyan)">${val.toFixed(1)}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${w.toFixed(1)}%"></div></div>
        </div>`;
      })
      .join("");

    renderHpoPanel(data);
  }

  function renderPatrolFeeds(data) {
    // TDnet
    const tdAll = data.tdnet_feed || [];
    const tq = state.tdnetQuery.trim().toLowerCase();
    const tdFiltered = tdAll.filter((it) => {
      const sc = Number(it.impact_score || 0);
      if (state.tdnetFilter === "high" && Math.abs(sc) < 3) return false;
      if (state.tdnetFilter === "pos" && sc <= 0) return false;
      if (state.tdnetFilter === "neg" && sc >= 0) return false;
      if (tq) {
        const hay = `${it.code} ${it.company} ${it.title} ${it.summary}`.toLowerCase();
        if (!hay.includes(tq)) return false;
      }
      return true;
    });
    document.getElementById("tdnet-count-label").textContent = `${tdFiltered.length} / ${tdAll.length} 件`;
    document.getElementById("tdnet-list").innerHTML = tdFiltered.length
      ? tdFiltered
          .map((it) => {
            const sc = Number(it.impact_score || 0);
            const cls = sc > 0 ? "pos" : sc < 0 ? "neg" : "neu";
            const badges = [];
            if (it.pdf_rev_pct) badges.push(`修正 ${fmtPct(it.pdf_rev_pct, 1)}`);
            if (it.pdf_buyback_pct) badges.push(`自社株 ${Number(it.pdf_buyback_pct).toFixed(1)}%`);
            if (it.lgbm_score != null) badges.push(`L1 ${Number(it.lgbm_score) >= 0 ? "+" : ""}${Number(it.lgbm_score).toFixed(4)} (${it.signal_tier || "-"})`);
            return `
            <div class="feed-item ${cls}">
              <div class="feed-item-top">
                <div style="min-width:0">
                  <span class="stock-code">${esc(it.code)}</span>
                  <strong>${esc(it.company)}</strong>
                  <div class="mono" style="color:var(--text-muted);font-size:0.7rem;margin-top:2px">${esc(it.pub_time || "")} ・ ${esc(String(it.logged_at || "").slice(5, 16).replace("T", " "))}</div>
                </div>
                <span class="score-badge ${cls}">${sc > 0 ? "+" : ""}${sc}</span>
              </div>
              <div class="feed-title"><a href="${esc(it.pdf_url)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a></div>
              <div class="feed-summary">AI要点: ${esc(it.summary)}</div>
              <div class="feed-meta">
                <span class="ticker-chip">${esc(it.category || "other")}</span>
                ${badges.map((b) => `<span class="ticker-chip">${esc(b)}</span>`).join("")}
              </div>
            </div>`;
          })
          .join("")
      : `<div style="color:var(--text-muted);padding:14px;">条件に一致する適時開示がありません。</div>`;

    // News
    const nwAll = data.news_feed || [];
    const nq = state.newsQuery.trim().toLowerCase();
    const nwFiltered = nwAll.filter((it) => {
      if (state.newsFilter !== "all" && it.feed_tag !== state.newsFilter) return false;
      if (nq) {
        const hay = `${it.theme} ${it.title} ${it.summary} ${(it.related_tickers || []).join(" ")} ${(it.positive_sectors || []).join(" ")}`.toLowerCase();
        if (!hay.includes(nq)) return false;
      }
      return true;
    });
    document.getElementById("news-count-label").textContent = `${nwFiltered.length} / ${nwAll.length} 件`;
    document.getElementById("news-list").innerHTML = nwFiltered.length
      ? nwFiltered
          .map((it) => {
            const sc = Number(it.impact_score || 0);
            const cls = sc > 0 ? "pos" : sc < 0 ? "neg" : "neu";
            const tickers = (it.related_tickers || []).slice(0, 5);
            const posSec = (it.positive_sectors || []).join("・");
            const negSec = (it.negative_sectors || []).join("・");
            return `
            <div class="feed-item ${cls}">
              <div class="feed-item-top">
                <div style="min-width:0">
                  <span class="ticker-chip">${esc(it.theme || "ニュース")}</span>
                  <span class="mono" style="color:var(--text-muted);font-size:0.7rem;margin-left:5px">${esc(it.actor)} / ${esc(it.stance)}</span>
                  <div class="mono" style="color:var(--text-muted);font-size:0.68rem;margin-top:2px">${esc(String(it.logged_at || "").slice(5, 16).replace("T", " "))}</div>
                </div>
                <span class="score-badge ${cls}">${sc > 0 ? "+" : ""}${sc}</span>
              </div>
              <div class="feed-title"><a href="${esc(it.link || "#")}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a></div>
              <div class="feed-summary">${esc(it.summary)}</div>
              <div class="feed-meta">
                ${posSec ? `<span>恩恵: <strong class="pos">${esc(posSec)}</strong></span>` : ""}
                ${negSec ? `<span>逆風: <strong class="neg">${esc(negSec)}</strong></span>` : ""}
                ${tickers.map((t) => `<span class="ticker-chip">${esc(t)}</span>`).join("")}
              </div>
            </div>`;
          })
          .join("")
      : `<div style="color:var(--text-muted);padding:14px;">条件に一致するニュースがありません。</div>`;
  }

  function renderIterations(data) {
    const list = (data.iterations || []).slice().reverse();
    document.getElementById("iterations-timeline").innerHTML = list
      .map(
        (it) => `
      <div class="glass-card tl-card">
        <div class="tl-head">
          <div>
            <span class="mono" style="color:var(--cyan);font-size:0.76rem">ITERATION ${it.iteration}</span>
            <span style="color:var(--text-muted);font-size:0.72rem;margin-left:8px">${esc(it.date)}</span>
          </div>
          <span class="tl-badge ${it.adopted ? "adopted" : "rejected"}">${it.adopted ? "ADOPTED" : "REJECTED"}</span>
        </div>
        <div style="font-weight:700;font-size:0.88rem;margin-bottom:6px;">${esc(it.title)}</div>
        <div style="font-size:0.78rem;color:var(--text-dim);margin-bottom:8px;">${esc(it.hypothesis || "-")}</div>
        <div style="font-size:0.73rem;color:var(--text-muted);" class="mono">
          監査: ${esc(it.leak_audit || "PASSED")}
          ${it.pf != null ? ` ｜ PF ${fmtNum(it.pf)}` : ""}
          ${it.sim_300k_mean != null ? ` ｜ 30万円平均 ${fmtYen(it.sim_300k_mean)}` : ""}
        </div>
      </div>`
      )
      .join("");
  }

  function renderAll(data) {
    if (!data) return;
    state.data = data;
    renderHeaderAndStatus(data);
    renderHeroKPIs(data);
    renderSim300k(data);
    renderModelAndHPO(data);
    renderPatrolFeeds(data);
    renderIterations(data);
    window.dispatchEvent(new CustomEvent("autotrade-data-updated"));
  }

  function bindEvents() {
    document.getElementById("sim-span-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-span]");
      if (!btn) return;
      state.activeSimSpan = btn.dataset.span;
      document.querySelectorAll("#sim-span-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderSim300k(state.data);
    });

    document.getElementById("sim-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-sim]");
      if (!btn) return;
      state.activeSim = btn.dataset.sim;
      document.querySelectorAll("#sim-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderSim300k(state.data);
    });

    document.getElementById("model-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-layer]");
      if (!btn) return;
      state.activeLayer = btn.dataset.layer;
      document.querySelectorAll("#model-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderModelAndHPO(state.data);
    });

    document.getElementById("mobile-feed-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-feed-pane]");
      if (!btn) return;
      const pane = btn.dataset.feedPane;
      document.querySelectorAll("#mobile-feed-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      const grid = document.getElementById("patrol-grid");
      if (grid) grid.dataset.mobilePane = pane;
    });

    document.getElementById("tdnet-filters")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      state.tdnetFilter = btn.dataset.filter;
      document.querySelectorAll("#tdnet-filters .pill").forEach((b) => b.classList.toggle("active", b === btn));
      renderPatrolFeeds(state.data);
    });

    document.getElementById("tdnet-search")?.addEventListener("input", (e) => {
      state.tdnetQuery = e.target.value || "";
      renderPatrolFeeds(state.data);
    });

    document.getElementById("news-filters")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      state.newsFilter = btn.dataset.filter;
      document.querySelectorAll("#news-filters .pill").forEach((b) => b.classList.toggle("active", b === btn));
      renderPatrolFeeds(state.data);
    });

    document.getElementById("news-search")?.addEventListener("input", (e) => {
      state.newsQuery = e.target.value || "";
      renderPatrolFeeds(state.data);
    });
  }

  async function pollJson() {
    try {
      const res = await fetch(`./data/site_data.json?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const fresh = await res.json();
        window.__AUTO_TRADE_DATA__ = fresh;
        renderAll(fresh);
      }
    } catch (_) {
      // file:// mode safely keeps preloaded window.__AUTO_TRADE_DATA__
    }
  }

  bindEvents();
  if (state.data) renderAll(state.data);
  if (location.protocol.startsWith("http")) {
    pollJson();
    setInterval(pollJson, 60000);
  }
})();
