#!/usr/bin/env python3
"""
驗證 Lab 04（Shared Memory Tiling）互動區用的公式是否正確（AGENTS.md §7 正確性優先）

做法：用 Python 逐個 block、逐個 phase、逐個 thread「模擬」tiled kernel，
實際數出 global 讀取次數，並把算出來的 C 和直接相乘的結果比對。
互動區（lab.js）用的是公式；這裡用暴力模擬，兩者要一致。

用法：python3 scripts/verify_lab04_model.py   （只用標準函式庫）
"""
import random
import sys


def naive(A, B, N):
    reads = 0
    C = [[0.0] * N for _ in range(N)]
    for row in range(N):
        for col in range(N):
            s = 0.0
            for k in range(N):
                s += A[row][k] * B[k][col]
                reads += 2
            C[row][col] = s
    return C, reads


def tiled(A, B, N, TILE):
    """照 lab 04 的 kernel 一行一行模擬：As/Bs 是 shared memory。"""
    reads = 0
    block_reads = {}
    C = [[0.0] * N for _ in range(N)]
    P = N // TILE
    for by in range(P):
        for bx in range(P):
            sums = [[0.0] * TILE for _ in range(TILE)]
            before = reads
            for p in range(P):
                As = [[None] * TILE for _ in range(TILE)]
                Bs = [[None] * TILE for _ in range(TILE)]
                for ty in range(TILE):            # 每個 thread 搬 1 個 A、1 個 B
                    for tx in range(TILE):
                        row, col = by * TILE + ty, bx * TILE + tx
                        As[ty][tx] = A[row][p * TILE + tx]
                        Bs[ty][tx] = B[p * TILE + ty][col]
                        reads += 2
                # __syncthreads()
                for ty in range(TILE):            # 只從 shared memory 讀
                    for tx in range(TILE):
                        for k in range(TILE):
                            sums[ty][tx] += As[ty][k] * Bs[k][tx]
                # __syncthreads()
            block_reads[(by, bx)] = reads - before
            for ty in range(TILE):
                for tx in range(TILE):
                    C[by * TILE + ty][bx * TILE + tx] = sums[ty][tx]
    return C, reads, block_reads


def main():
    random.seed(0)
    fails = 0
    for N in (8, 16):
        A = [[random.uniform(-1, 1) for _ in range(N)] for _ in range(N)]
        B = [[random.uniform(-1, 1) for _ in range(N)] for _ in range(N)]
        Cn, rn = naive(A, B, N)
        assert rn == 2 * N ** 3
        for TILE in (1, 2, 4, 8):
            Ct, rt, per_block = tiled(A, B, N, TILE)
            ok_c = all(abs(Ct[i][j] - Cn[i][j]) < 1e-9 for i in range(N) for j in range(N))
            ok_total = rt == 2 * N ** 3 // TILE                     # lab.js：global 讀取量 = 1/TILE
            ok_block = set(per_block.values()) == {2 * N * TILE}    # lab.js：blockTiled = 2·N·TILE
            ok = ok_c and ok_total and ok_block
            fails += not ok
            print(f"{'✅' if ok else '❌'} N={N:2d} TILE={TILE}: 結果正確={ok_c}  "
                  f"global 讀取 {rt}（naive {rn}，{rt / rn:.1%}）  每個 block {2 * N * TILE}")
    if fails:
        sys.exit(f"❌ {fails} 個組合和 lab.js 的公式不一致")
    print("✅ 互動區的公式和暴力模擬一致")


if __name__ == "__main__":
    main()
