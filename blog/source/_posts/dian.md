---
title: 自创题
date: 2026-12-10 15:04:00
categories:
  - 学习笔记
published: false
---
设生成函数 $q=1+y$，其中 $y$ 是选择的边的边数，为方便，定义以下符号：

- $f_n=q^{n(n-1)}$，即 $n$ 个点任意连边的总权。
- $S_n$ 表示 $n$ 个点强连通的总权。
- $T_{n,m}$ 表示 $n$ 个点分成 $m$ 个独立强联通块的方案数。
- $U_n=\sum_m T_{n,m} \times (-1)^{(m+1)}$，即带上容斥系数的答案。

考虑如何求 $U$，先考虑 $f$ 与 $U$ 的光系，考虑拿 $x$ 个点构成连通块，则有：
$$
f_n=\sum_{x=1}^n \binom{n}{x}U_xq^{(a)(n-a)}f_{n-a}
$$
把 $f_{n-a}$ 拆开，有：
$$
\begin{aligned}
f_n&=\sum_{x=1}^n \binom{n}{x}U_xq^{(a)(n-a)}q^{(n-a)(n-a-1)}\\
&= \sum_{x=1}^n \binom{n}{x}U_xq^{(n-1)(n-a)}
\end{aligned}
$$
把 $U_n$ 移出来：
$$
U_n=f_n-\sum_{x=1}^{n-1} \binom{n}{x}U_xq^{(n-x)(n-1)}
$$

