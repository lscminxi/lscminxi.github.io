---
title: trick
date: 2026-12-16 18:10:00
categories:
  - 总结
sticky: 1
---
## 数据结构

:::info[树状数组维护区间求和和区间查询]
维护两个数组 $tr$ 和 $c$

先对区间插入差分。

插入 $[1,x]$ 时对于每一位 $i$ 使得 $tr_i + val \to tr_i,c_i+val \times x \to c_i$

询问时设答案为 $ans$，每次对这一位累加 $tr_i \times (x+1)- c_i$

:::success[原理]
考虑设差分数组 $d_i=a_i-a_{i-1}$，那么有 $a_i=\sum_{j=1}^{i} d_j$。

现在要用前缀和维护 $\sum_{i=1}^n a_i=\sum_{i=1}^n \sum_{j=1}^i d_j$，将求和前后交换得：

$$
\begin{aligned}
\sum_{i=1}^n \sum_{j=1}^i d_j
&= \sum_{i=1}^n d_i \times (n-i+1) \\
&= \sum_{i=1}^n d_i \times (n+1)-\sum_{i=1}^n d_i \times i
\end{aligned}
$$

用树状数组分别维护 $d_i$ 和 $d_i \times i$（即文中的 $tr$ 和 $c$）。
:::

:::info[关于子区间左右端点与区间中的不等式贡献]
一般是诸如 $a_l \le (\ge) \max(\min) a_{[l+1,r-1]} \le (\ge) a_r$

可以考虑设 $l_i$ 为 $a_{l_i} \le(\ge) a_i$ 且 $i>l_i$ 的最大值，$r_i$ 相似，然后计算 $i,l_i,r_i$ 三者间的贡献。

也可以考虑单调栈加线段树扫描线维护，线段树同时维护一个前缀和即可。

例题：[P3722](https://www.luogu.com.cn/problem/P3722)
:::

