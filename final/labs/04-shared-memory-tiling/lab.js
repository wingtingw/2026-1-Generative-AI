/* =========================================================
   Lab 04 — Shared Memory Tiling 互動區
   state → controls → render()
   概念模型：C = A × B（N×N），一個 block = TILE×TILE 個 thread，
   負責 C 的一個 TILE×TILE tile；k 方向切成 N / TILE 個 phase。
   ========================================================= */
(function () {
  const TILES = [1, 2, 4, 8];
  const state = { n: 8, tile: 4, by: 0, bx: 0, phase: 0 };

  const controls = document.getElementById("controls");
  controls.innerHTML = `
    <label class="control">矩陣大小 N
      <select id="n">${[8, 16].map((v) => `<option ${v === state.n ? "selected" : ""}>${v}</option>`).join("")}</select>
    </label>
    <label class="control">TILE（block 為 TILE × TILE 個 thread）
      <select id="tile">${TILES.map((v) => `<option ${v === state.tile ? "selected" : ""}>${v}</option>`).join("")}</select>
    </label>
    <label class="control">phase p <output id="p-out"></output>
      <input id="phase" type="range" min="0" max="1" value="0">
    </label>
    <div class="control">切換 phase
      <span><button class="btn ghost" id="prev" type="button">◀ 上一步</button>
            <button class="btn" id="next" type="button">下一步 ▶</button></span>
    </div>
    <div class="control">目前的 block（點 C 的任一格切換）<output id="blk-out"></output></div>`;

  const $ = (id) => document.getElementById(id);
  const phases = () => state.n / state.tile;
  const clamp = () => {
    const P = phases();
    state.by = Math.min(state.by, P - 1);
    state.bx = Math.min(state.bx, P - 1);
    state.phase = Math.min(state.phase, P - 1);
  };
  $("n").onchange = (e) => { state.n = +e.target.value; clamp(); render(); };
  $("tile").onchange = (e) => { state.tile = +e.target.value; clamp(); render(); };
  $("phase").oninput = (e) => { state.phase = +e.target.value; render(); };
  $("prev").onclick = () => { state.phase = Math.max(0, state.phase - 1); render(); };
  $("next").onclick = () => { state.phase = Math.min(phases() - 1, state.phase + 1); render(); };

  // 一個矩陣：cls(r, c) 決定格子狀態；tile 邊界多留空隙
  function matrix(name, rows, cols, T, small, cls) {
    let h = `<div class="matrix">`;
    for (let r = 0; r < rows; r++) {
      const edgeB = T > 1 && r % T === T - 1 && r !== rows - 1;
      h += `<div class="mrow${edgeB ? " tile-b" : ""}">`;
      for (let c = 0; c < cols; c++) {
        const edgeR = T > 1 && c % T === T - 1 && c !== cols - 1;
        h += `<div class="cell${small ? " sm" : ""} ${cls(r, c)}${edgeR ? " tile-r" : ""}" data-m="${name}" data-r="${r}" data-c="${c}"></div>`;
      }
      h += `</div>`;
    }
    return h + `</div>`;
  }

  function render() {
    const { n: N, tile: T, by, bx, phase: p } = state;
    const P = N / T;
    const small = N === 16;

    $("phase").max = P - 1;
    $("phase").value = p;
    $("p-out").textContent = `${p}（共 ${P} 個：0 ～ ${P - 1}）`;
    $("blk-out").textContent = `(by, bx) = (${by}, ${bx})`;
    $("prev").disabled = p === 0;
    $("next").disabled = p === P - 1;

    // 狀態：目前 phase 正在搬的 tile → 實色；之前 phase 用過的 → 淡色；其他 → 閒置
    const stage = (t) => (t === p ? "" : t < p ? " dim" : null);
    const clsA = (r, c) => {
      if (Math.floor(r / T) !== by) return "";
      const s = stage(Math.floor(c / T));
      return s === null ? "" : "x" + s;
    };
    const clsB = (r, c) => {
      if (Math.floor(c / T) !== bx) return "";
      const s = stage(Math.floor(r / T));
      return s === null ? "" : "y" + s;
    };
    const clsC = (r, c) => (Math.floor(r / T) === by && Math.floor(c / T) === bx ? "on" : "");

    let html = `<div class="scroll-x"><div class="gemm-layout">
        <div class="spacer"></div>
        <div><div class="row-label">B · 第 ${bx} 個 tile 欄</div>${matrix("B", N, N, T, small, clsB)}</div>
        <div><div class="row-label">A · 第 ${by} 個 tile 列</div>${matrix("A", N, N, T, small, clsA)}</div>
        <div><div class="row-label">C = A × B</div>${matrix("C", N, N, T, small, clsC)}</div>
      </div></div>
      <div class="row-label">phase ${p}：${T * T} 個 thread 各搬 1 個 A、1 個 B 進 shared memory → __syncthreads() → 每個 thread 做 ${T} 次乘加 → __syncthreads()</div>
      <div class="smem-row">
        <div class="group"><div class="group-label">__shared__ As[${T}][${T}]</div>${matrix("As", T, T, 1, small, () => "x")}</div>
        <div class="group"><div class="group-label">__shared__ Bs[${T}][${T}]</div>${matrix("Bs", T, T, 1, small, () => "y")}</div>
      </div>
      <div class="legend">
        <span style="--sw:var(--x)">A：這個 phase 搬進 shared memory 的 tile（淡色 = 之前的 phase 用過）</span>
        <span style="--sw:var(--y)">B：這個 phase 搬進 shared memory 的 tile（由上往下）</span>
        <span style="--sw:var(--accent)">C：這個 block 計算的 tile</span>
        <span style="--sw:var(--idle)">這個 block 目前沒用到</span>
      </div>`;
    const viz = $("viz");
    viz.innerHTML = html;

    const cell = (m, r, c) => viz.querySelector(`[data-m="${m}"][data-r="${r}"][data-c="${c}"]`);
    const clearFocus = () => viz.querySelectorAll(".focus").forEach((x) => x.classList.remove("focus"));
    const focus = (...cells) => cells.forEach((x) => x && x.classList.add("focus"));
    const say = (t) => { $("readout").textContent = t; };

    viz.querySelectorAll(".cell").forEach((el) => {
      const m = el.dataset.m, r = +el.dataset.r, c = +el.dataset.c;
      el.onmouseenter = () => {
        clearFocus();
        focus(el);
        if (m === "A") {
          const inTile = Math.floor(r / T) === by && Math.floor(c / T) === p;
          if (inTile) focus(cell("As", r % T, c % T));
          say(`A[${r}][${c}]：C 第 ${r} 列的 ${N} 個元素都要用到它。naive 從 global 讀它 ${N} 次；tiling 後只有第 ${Math.floor(r / T)} 列的 ${P} 個 block 在 phase ${Math.floor(c / T)} 各讀 1 次，共 ${P} 次。` +
            (inTile ? `現在由 thread (ty=${r % T}, tx=${c % T}) 搬進 As[${r % T}][${c % T}]。` : ""));
        } else if (m === "B") {
          const inTile = Math.floor(c / T) === bx && Math.floor(r / T) === p;
          if (inTile) focus(cell("Bs", r % T, c % T));
          say(`B[${r}][${c}]：C 第 ${c} 欄的 ${N} 個元素都要用到它。naive 從 global 讀它 ${N} 次；tiling 後只有第 ${Math.floor(c / T)} 欄的 ${P} 個 block 在 phase ${Math.floor(r / T)} 各讀 1 次，共 ${P} 次。` +
            (inTile ? `現在由 thread (ty=${r % T}, tx=${c % T}) 搬進 Bs[${r % T}][${c % T}]。` : ""));
        } else if (m === "C") {
          const mine = Math.floor(r / T) === by && Math.floor(c / T) === bx;
          if (mine) {
            const ty = r % T, tx = c % T;
            for (let k = 0; k < T; k++) focus(cell("As", ty, k), cell("Bs", k, tx));
            say(`C[${r}][${c}] 由 thread (ty=${ty}, tx=${tx}) 計算：phase ${p} 讀 As[${ty}][0～${T - 1}] 和 Bs[0～${T - 1}][${tx}]，做 ${T} 次乘加。做完 phase 0～${p} 後，sum 已累加 ${(p + 1) * T} / ${N} 項。`);
          } else {
            say(`C[${r}][${c}] 屬於 block (by, bx) = (${Math.floor(r / T)}, ${Math.floor(c / T)})，點一下切換到這個 block。`);
          }
        } else if (m === "As") {
          const gr = by * T + r, gc = p * T + c;
          focus(cell("A", gr, gc));
          for (let k = 0; k < T; k++) focus(cell("C", by * T + r, bx * T + k));
          say(`As[${r}][${c}] = A[${by} × ${T} + ${r}][${p} × ${T} + ${c}] = A[${gr}][${gc}]，由 thread (ty=${r}, tx=${c}) 從 global 搬進來 1 次，之後被第 ${r} 列的 ${T} 個 thread 各讀 1 次（重用 ${T} 次）。`);
        } else if (m === "Bs") {
          const gr = p * T + r, gc = bx * T + c;
          focus(cell("B", gr, gc));
          for (let k = 0; k < T; k++) focus(cell("C", by * T + k, bx * T + c));
          say(`Bs[${r}][${c}] = B[${p} × ${T} + ${r}][${bx} × ${T} + ${c}] = B[${gr}][${gc}]，由 thread (ty=${r}, tx=${c}) 從 global 搬進來 1 次，之後被第 ${c} 欄的 ${T} 個 thread 各讀 1 次（重用 ${T} 次）。`);
        }
      };
      if (m === "C") {
        el.onclick = () => {
          state.by = Math.floor(r / T);
          state.bx = Math.floor(c / T);
          render();
        };
      }
    });

    // 數字：以「從 global 讀取的元素個數」計算
    const blockTiled = 2 * N * T;          // P 個 phase × (T² 個 A + T² 個 B)
    const blockNaive = 2 * N * T * T;      // T² 個 thread × (N 個 A + N 個 B)
    const smemBytes = 2 * T * T * 4;       // As + Bs，float = 4 bytes
    const ratio = 1 / T;
    $("stats").innerHTML = `
      <div class="stat"><div class="label">每個 block 的 phase 數</div><div class="value">${P}</div></div>
      <div class="stat"><div class="label">每個 block 的 shared memory</div><div class="value">${smemBytes} B</div></div>
      <div class="stat"><div class="label">每個 block 從 global 讀（naive：${blockNaive}）</div><div class="value">${blockTiled} 個</div></div>
      <div class="stat"><div class="label">global 讀取量（相對 naive）</div><div class="value ${T >= 4 ? "good" : T === 1 ? "bad" : ""}">${(ratio * 100).toFixed(1)}%</div></div>`;
  }
  render();
})();
