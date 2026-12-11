(function () {
  const state = {
    data: window.__AUTO_TRADE_DATA__ || null,
    activeSim: "layer1_walk_forward",
    activeLayer: "layer1",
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
        label: `Layer 1 Walk-Forward OOS (Iter ${l1.iteration || "-"})`,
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
        label: `Layer 2 場中5分足押し目反転 (Iter ${l2.iteration || "-"})`,
        val: `IC ${Number(l2.metrics?.pooled_rank_ic || 0) >= 0 ? "+" : ""}${fmtNum(l2.metrics?.pooled_rank_ic, 4)}`,
        cls: "cyan",
        sub: `対日経超過 ${fmtPct(l2Top.mean_ex_n225_pct)} / 単調性 ${l2.metrics?.monotonic ? "PASS" : "-"} / 日経ゲート ≥ -0.50%`,
      },
      {
        label: "巡回インテリジェンス (Discord終了→Web一本化)",
        val: `${(data.tdnet_feed || []).length} / ${(data.news_feed || []).length}`,
        cls: "",
        sub: "TDnet適時開示ログ / 広域ニュース分析ログ表示中",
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
      ["J-Quants V2 決算イベント", `${Number(dl.jquants_events || 0).toLocaleString()} 件 (${dl.jquants_days || 0}日)`],
      ["TDnet 31日インデックス", `${Number(dl.tdnet_31d_index || 0).toLocaleString()} 件 (採点 ${Number(dl.tdnet_31d_scored || 0).toLocaleString()}件)`],
      ["過去マクロニュース", `${Number(dl.macro_news_raw || 0).toLocaleString()} 件 (採点 ${dl.macro_news_scored || 0}件)`],
      ["日足キャッシュ", `${Number(dl.daily_stocks || 0).toLocaleString()} 銘柄`],
      ["5分足キャッシュ", `${Number(dl.intraday_5m_stocks || 0).toLocaleString()} 銘柄 / ${Number(dl.intraday_5m_bars || 0).toLocaleString()} 本`],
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
    const bundle = sims[state.activeSim] || sims.layer1_walk_forward || {};
    const top = bundle.top || {};
    const base = bundle.base || {};

    const meanCap = Number(top.mean_end_capital || 300000);
    const medCap = Number(top.median_end_capital || 300000);
    const worstCap = Number(top.worst_week || 300000);
    const bestCap = Number(top.best_week || 300000);
    const baseMean = Number(base.mean_end_capital || 300000);
    const diffBase = meanCap - baseMean;

    const span = Math.max(bestCap - worstCap, 1);
    const meanPos = Math.min(98, Math.max(2, ((meanCap - worstCap) / span) * 100));
    const medPos = Math.min(98, Math.max(2, ((medCap - worstCap) / span) * 100));

    document.getElementById("sim-summary-card").innerHTML = `
      <div class="card-title">${esc(bundle.label || "30万円×1週間")} — 仮想終了資金サマリー（学習テスト）</div>
      <div class="sim-metrics-grid">
        <div class="mini-box">
          <div class="lbl">Top選定 平均終了資金</div>
          <div class="val ${meanCap >= 300000 ? "pos" : "neg"}">${fmtYen(meanCap)} <span style="font-size:0.78rem">(${fmtPct((meanCap / 300000 - 1) * 100)})</span></div>
        </div>
        <div class="mini-box">
          <div class="lbl">Top選定 中央値</div>
          <div class="val ${medCap >= 300000 ? "pos" : "neg"}">${fmtYen(medCap)} <span style="font-size:0.78rem">(${fmtPct((medCap / 300000 - 1) * 100)})</span></div>
        </div>
        <div class="mini-box">
          <div class="lbl">無選別Base平均との差</div>
          <div class="val ${diffBase >= 0 ? "pos" : "neg"}">${fmtSignedYen(diffBase)} / 週</div>
        </div>
        <div class="mini-box">
          <div class="lbl">稼働週 / 勝週率 / 週平均回数</div>
          <div class="val">${top.n_active_windows || 0}/${top.n_windows || 0}週 (${fmtPct(top.win_week_rate, 1, false)})</div>
        </div>
      </div>
      <div class="range-bar-wrap">
        <div style="font-size:0.75rem;color:var(--text-dim);">最悪週〜最良週レンジ（白線: 平均 / 中央値）</div>
        <div class="range-bar-track">
          <div class="range-marker" style="left:${medPos.toFixed(1)}%;opacity:0.6" title="中央値 ${fmtYen(medCap)}"></div>
          <div class="range-marker" style="left:${meanPos.toFixed(1)}%" title="平均 ${fmtYen(meanCap)}"></div>
        </div>
        <div class="range-labels">
          <span>最悪: ${fmtYen(worstCap)}</span>
          <span>Base平均: ${fmtYen(baseMean)}</span>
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
            <div><span class="stock-code">${esc(s.code)}</span>${esc(s.name || "")} <span style="color:var(--text-muted);font-size:0.72rem">(${s.count || 1}回)</span></div>
            <div class="mono ${isWin ? "pos" : "neg"}" style="font-weight:700">${fmtSignedYen(s.pnl_yen)} (${fmtPct(s.ret_pct, 1)})</div>
          </div>`
            )
            .join("")
        : `<div style="color:var(--text-muted);font-size:0.78rem;">該当なし</div>`;

    document.getElementById("sim-stocks-card").innerHTML = `
      <div class="card-title">銘柄別 仮想損益ハイライト（対象 ${top.unique_stocks_traded || 0}銘柄 / 延べ ${top.unique_trades_count || 0}回）</div>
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

    const latest = top.latest_week_summary || {};
    const trades = latest.trades || [];
    document.getElementById("sim-ledger-card").innerHTML = `
      <div class="card-title">
        直近稼働週の個別仮想売買明細（学習テスト）:
        <span class="mono" style="color:var(--cyan)">${esc(latest.period || "-")}</span>
        ｜ 終了資金 <span class="mono">${fmtYen(latest.end_capital)}</span>
        (<span class="mono ${Number(latest.pnl_yen || 0) >= 0 ? "pos" : "neg"}">${fmtSignedYen(latest.pnl_yen)}</span>)
      </div>
      ${
        trades.length
          ? `<table class="hud-table">
              <thead>
                <tr>
                  <th>エントリー日時</th><th>銘柄コード</th><th>企業名</th>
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
            </table>`
          : `<div style="color:var(--text-muted);font-size:0.82rem;">直近稼働週の明細がありません。</div>`
      }
    `;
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
      `Train Rows: ${Number(m.train_rows || 0).toLocaleString()}`,
      `n_estimators: ${params.n_estimators ?? "-"}`,
      `lr: ${params.learning_rate ?? "-"}`,
      `max_depth: ${params.max_depth ?? "-"}`,
      `num_leaves: ${params.num_leaves ?? "-"}`,
      `min_child: ${params.min_child_samples ?? "-"}`,
      `reg_alpha/lambda: ${params.reg_alpha ?? "-"} / ${params.reg_lambda ?? "-"}`,
      `Q_hi: ${th.q_hi != null ? Number(th.q_hi).toFixed(4) : "-"}`,
    ];
    if (isL1) {
      chips.push(`objective: ${m.objective || "-"}`, `cat_weight: ${th.catalyst_sample_weight ?? "-"}`, `SL: ${th.sl_atr_mult ?? "-"}x ATR`);
    } else {
      chips.push(
        `N225 Gate: ≥ ${m.execution_gate?.min_intraday_n225_ret != null ? (m.execution_gate.min_intraday_n225_ret * 100).toFixed(2) + "%" : "-"}`,
        `Orderbook API: ${m.orderbook_target || "Pending"} (has_orderbook=0)`
      );
    }

    document.getElementById("model-spec-card").innerHTML = `
      <div class="card-title">${isL1 ? "Layer 1: 日足 × 決算サプライズ × マクロ追い風" : "Layer 2: 場中5分足 初動スパイク→押し目反転 × 将来板APIスキーマ"}</div>
      <div style="font-size:0.82rem;color:var(--text-dim);">
        ${
          isL1
            ? "J-Quants業績修正・進捗超過・増配・日足テクニカル・業種別マクロ追い風（28特徴量）から、5営業日超過リターン上位10%を抽出。"
            : "開示直後の「初動 +0.5%以上 → 押し目 -1.0%以上 → 陽線反転（出来高1.25倍）」を確定足の次足始値で狙い、日経急落日は自動遮断。板情報5列のスキーマ組込済み。"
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
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:4px;">
            <span><strong>${esc(lbl)}</strong> <span class="mono" style="color:var(--text-muted)">(N=${n || 0}, PF=${fmtNum(pf)})</span></span>
            <span class="mono ${exV >= 0 ? "pos" : "neg"}">Net ${fmtPct(netV)} / Ex ${fmtPct(exV)}</span>
          </div>
          <div class="bar-track" style="margin-bottom:4px;"><div class="bar-fill ${netV >= 0 ? "pos" : "neg"}" style="width:${wNet.toFixed(1)}%"></div></div>
          <div class="bar-track"><div class="bar-fill ${exV >= 0 ? "" : "neg"}" style="width:${wEx.toFixed(1)}%"></div></div>
        </div>`;
      })
      .join("");

    // Fold-by-Fold Chart
    const folds = metrics.folds || [];
    const maxFoldAbs = Math.max(2.0, ...folds.map((f) => Math.abs(Number(isL1 ? f.top?.net_ret : f.top?.mean_net_pct) || 0)));
    document.getElementById("folds-chart").innerHTML = folds
      .map((f) => {
        const net = Number(isL1 ? f.top?.net_ret : f.top?.mean_net_pct) || 0;
        const ex = Number(isL1 ? f.top?.net_ex_n225 : f.top?.mean_ex_n225_pct) || 0;
        const ic = Number(isL1 ? f.rank_ic : f.ic) || 0;
        const period = isL1 ? f.period : f.val_range;
        const w = Math.min(100, (Math.abs(net) / maxFoldAbs) * 100);
        return `
        <div class="bar-row" style="grid-template-columns:110px 1fr 78px;">
          <span class="bar-label" title="${esc(period)}">F${esc(String(f.fold).replace("Fold", ""))} ${esc(String(period || "").slice(5, 10))}</span>
          <div class="bar-track"><div class="bar-fill ${net >= 0 ? "pos" : "neg"}" style="width:${w.toFixed(1)}%"></div></div>
          <span class="mono ${net >= 0 ? "pos" : "neg"}" style="text-align:right">${fmtPct(net, 1)} <span style="color:var(--text-muted);font-size:0.68rem">IC${ic >= 0 ? "+" : ""}${ic.toFixed(2)}</span></span>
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
        <div class="bar-row">
          <span class="bar-label" title="${esc(k)}">${esc(k)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${w.toFixed(1)}%"></div></div>
          <span class="mono" style="text-align:right;color:var(--cyan)">${val.toFixed(1)}</span>
        </div>`;
      })
      .join("");

    // HPO Grid Search Panel
    const hpoBlocks = (data.hpo_grid && data.hpo_grid.blocks) || [];
    if (hpoBlocks.length > 0) {
      const lastBlock = hpoBlocks[hpoBlocks.length - 1];
      const trials = (lastBlock.trials || []).slice(0, 12);
      document.getElementById("hpo-card").innerHTML = `
        <div class="card-title">LightGBM 段階的グリッドサーチ結果（${esc(lastBlock.block_name || "Grid HPO")}）</div>
        <table class="hud-table">
          <thead>
            <tr>
              <th>パラメータ</th><th class="num">RankIC</th><th class="num">Top PF</th><th class="num">平均Net</th>
              <th class="num">対日経超過</th><th class="num">30万円平均</th><th>単調性</th><th>採否</th>
            </tr>
          </thead>
          <tbody>
            ${trials
              .map(
                (t) => `
              <tr>
                <td class="mono" style="font-size:0.74rem">${esc(JSON.stringify(t.params || {}))}</td>
                <td class="num">${fmtNum(t.pooled_rank_ic, 4)}</td>
                <td class="num">${fmtNum(t.top_pf)}</td>
                <td class="num">${fmtPct(t.top_net_ret)}</td>
                <td class="num">${fmtPct(t.top_ex_n225)}</td>
                <td class="num">${fmtYen(t.sim_300k_mean)}</td>
                <td>${t.monotonic ? "PASS" : "FAIL"}</td>
                <td>${t.is_selected ? '<span style="color:var(--emerald);font-weight:700">SELECTED</span>' : "-"}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } else {
      document.getElementById("hpo-card").innerHTML = `
        <div class="card-title">LightGBM ハイパーパラメータ・グリッドサーチ仕様（Phase 2 Ready）</div>
        <div style="font-size:0.82rem;color:var(--text-dim);">
          <code>AUTO_TRAIN_SPEC.md</code> に段階的グリッドサーチ（Tree容量 × 正則化/サンプリング × 学習率/Huber-alpha × Layer 2 5分足グリッド + 近傍安定性監査）を組み込み済みです。
          次回 <code>auto_resume_agy.py</code> の Iteration 7 以降を実行すると、<code>logs/hpo_grid_results.json</code> の全グリッド探索結果がここに自動表示されます。
        </div>`;
    }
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
                <div>
                  <span class="stock-code">${esc(it.code)}</span>
                  <strong>${esc(it.company)}</strong>
                  <span class="mono" style="color:var(--text-muted);font-size:0.72rem;margin-left:6px">${esc(it.pub_time || "")} (${esc(String(it.logged_at || "").slice(5, 16).replace("T", " "))})</span>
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
                <div>
                  <span class="ticker-chip">${esc(it.theme || "ニュース")}</span>
                  <span class="mono" style="color:var(--text-muted);font-size:0.72rem;margin-left:6px">${esc(it.actor)} / ${esc(it.stance)}</span>
                </div>
                <span class="score-badge ${cls}">${sc > 0 ? "+" : ""}${sc}</span>
              </div>
              <div class="feed-title"><a href="${esc(it.link || "#")}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a></div>
              <div class="feed-summary">${esc(it.summary)}</div>
              <div class="feed-meta">
                ${posSec ? `<span>恩恵: <strong style="color:var(--emerald)">${esc(posSec)}</strong></span>` : ""}
                ${negSec ? `<span>逆風: <strong style="color:var(--coral)">${esc(negSec)}</strong></span>` : ""}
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
            <span style="color:var(--text-muted);font-size:0.74rem;margin-left:8px">${esc(it.date)}</span>
          </div>
          <span class="tl-badge ${it.adopted ? "adopted" : "rejected"}">${it.adopted ? "ADOPTED" : "REJECTED"}</span>
        </div>
        <div style="font-weight:700;font-size:0.9rem;margin-bottom:6px;">${esc(it.title)}</div>
        <div style="font-size:0.79rem;color:var(--text-dim);margin-bottom:8px;">${esc(it.hypothesis || "-")}</div>
        <div style="font-size:0.74rem;color:var(--text-muted);" class="mono">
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
