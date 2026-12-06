---
title: P18193 Back on Track
date: 2026-12-06 15:38:00
categories:
  - 题解
tags:
  - 线段树
  - 数据结构
  - 双指针
  - 扫描线
---
先考虑子任务 4 的统计方法。

如果这个子图是一条链，那么当且仅当它满足两个条件：

- 它是联通的
- 每个点的度数最多为 $2$。

考虑分别维护这两个东西。

先考虑每个点的度数为 $2$，注意到如果区间 $[l,r]$ 合法，那么区间 $[l+1,r]$ 和 $[l,r-1]$ 也一定合法。考虑固定右端点 $r$，前者启发我们固定 $r$ 后合法的区间 $[l,r]$ 有 $l\in[pos_r,r]$，其中 $pos_r$ 是 $l$ 所能达到的最小值，而后者启发我们 $pos_r$ 是单调递增的。

于是可以考虑用双指针维护 $pos_r$，维护时统计度大于等于 $3$ 的点的个数 $cnt$，如果 $cnt>0$ 则收缩左端点直到 $cnt=0$

接下来考虑联通块，同样的，固定 $r$ 为 $i$，定义 $f_l=V-E$，其中 $V$ 是区间 $[l,i]$ 的诱导子图点的个数，$E$ 是区间 $[l,i]$ 的诱导子图边的个数，注意到当且仅当 $f_l=1$ 时，这个子图才是联通的。

考虑从 $i$ 变为 $i+1$ 时有什么贡献，此时每一个子图的点数加 $1$，有变化 $V'=V+1,f_l'=f_l+1$。同时 $i+1$ 加入了一些边，设一条边为 $(i,u)$ 且 $u\le i$，那么对于 $l\in[1,u]$ 的诱导子图 $[l,i]$ 边数加 $1$，有变化 $E'=E+1,f_l'=f_l-1$。

注意到这是区间修改，可以考虑用线段树维护，维护 $f_l$ 的最小值和最小值的出现次数 $t$，查询时访问区间的最小值是否为 $1$，如果是，那么联通块的个数为 $t$。

统计答案时对于每一个 $i$ 查询区间 $[pos_i,i]$ 的合法个数，总和即为答案。

现在考虑正解，受到子任务 4 的启发，可以扫描线，枚举区间右端点 $r\in[L,R]$（这里用 $L,R$ 表示询问区间），同理左端点也有 $l\in[L,R]$。实际上 $r\in[L,R]$ 等价于 $r\in[1,R]$，于是考虑对于每一个 $i$，再维护一个答案的前缀和，即维护右端点 $r\in[1,i]$ 中的所有联通块。同时要维护 $l\in [pos_i,i]$ 时每个点的度数为 $2$ 的合法性，可以考虑在操作后，将 $[pos_{i-1},pos_i)$ 的 $f_l$ 设为 $+\infty$，以防止后续统计不合法的区间，此时对于一个询问 $L,R$，对 $R$ 进行扫描线，当 $R=i$ 时，要查询左端点 $l\in[L,R]$，右端点 $r\in[1,R]$ 的合法区间，刚好符合我们维护的内容。

:::success[Code]
```cpp line-numbers
#include <bits/stdc++.h>
using namespace std;

#define ll long long 
#define the_end return 0;

const int N=1e6;
const ll inf=1e9;

struct Node{
    int x,idx;
};

int n,q,deg[N+10];
vector<int> G[N+10];
int pos[N+10];
vector<Node> que[N+10];
ll Ans[N+10];

struct Segment_Tree{

	int lazy[N*4+10],sum[N*4+10],cnt[N*4+10];
    ll tag[N*4+10],cntl[N*4+10];//前缀答案数
	
	inline int ls(int x){return x<<1;}
	inline int rs(int x){return x<<1|1;}

	inline void push_up(int u){
		sum[u]=min(sum[ls(u)],sum[rs(u)]);
		cnt[u]=0;
		if(sum[u]==sum[ls(u)]) cnt[u]+=cnt[ls(u)];
		if(sum[u]==sum[rs(u)]) cnt[u]+=cnt[rs(u)];
	}

	inline void push_down(int u,int l,int r){
		if(lazy[u]){
			sum[ls(u)]=sum[ls(u)]+lazy[u];
			sum[rs(u)]=sum[rs(u)]+lazy[u];
			lazy[ls(u)]+=lazy[u];
			lazy[rs(u)]+=lazy[u];
			lazy[u]=0;
		}
		if(tag[u]){
			if(sum[ls(u)]==sum[u]){
				cntl[ls(u)]+=tag[u]*cnt[ls(u)];
				tag[ls(u)]+=tag[u];
			}
			if(sum[rs(u)]==sum[u]){
				cntl[rs(u)]+=tag[u]*cnt[rs(u)];
				tag[rs(u)]+=tag[u];
			}
			tag[u]=0;
		}
	}

	inline void build(int u=1,int l=1,int r=n){
		if(l==r){
			cnt[u]=1;
			sum[u]=inf;
			return ;
		}
		int Mid=(l+r)>>1;
		build(ls(u),l,Mid);
		build(rs(u),Mid+1,r);
		push_up(u);
	}

	inline void modify(int val,int L,int R,int l=1,int r=n,int u=1){
		if(L>R) return ;

		if(L<=l && r<=R){
			lazy[u]+=val;
			sum[u]+=val;
			return ;
		}

		push_down(u,l,r);
		int Mid=(l+r)>>1;
		if(L<=Mid) modify(val,L,R,l,Mid,ls(u));
		if(R>Mid) modify(val,L,R,Mid+1,r,rs(u));
		push_up(u);
	}

	inline void Set(int val,int x,int l=1,int r=n,int u=1){
		if(l==r){
			sum[u]=val;
			lazy[u]=0;
			tag[u]=0;
			return ;
		}

		push_down(u,l,r);
		int Mid=(l+r)>>1;
		if(x<=Mid) Set(val,x,l,Mid,ls(u));
		if(x>Mid) Set(val,x,Mid+1,r,rs(u));
		push_up(u);
	}

	inline ll query(int L,int R,int l=1,int r=n,int u=1){
		if(L>R) return 0;

		if(L<=l && r<=R){
			return cntl[u];
		}

		push_down(u,l,r);
		ll Mid=(l+r)>>1,ans=0;
		if(L<=Mid) ans+=query(L,R,l,Mid,ls(u));
		if(R>Mid) ans+=query(L,R,Mid+1,r,rs(u));
		return ans;
	}
};

Segment_Tree sgt;

int main(){

    ios::sync_with_stdio(false);
    cin.tie(0),cout.tie(0);

	cin>>n>>q;
	for(int i=1;i<n;i++){
		int u,v;
		cin>>u>>v;
		G[u].push_back(v);
		G[v].push_back(u);
	}

	int cnt=0;
	for(int l=1,r=1;r<=n;r++){
		int u=r;
		for(auto v:G[u]){
			if(l<=v && v<=r){
				deg[v]++;
				deg[u]++;
				if(deg[v]==3)cnt++;
				if(deg[u]==3)cnt++;
			}
		}

		while(cnt>0){
			int u=l;
			if(deg[u]>=3) cnt--;
			for(auto v:G[u]){
				if(l<=v && v<=r){
					if(deg[v]==3) cnt--;
					deg[v]--;
					deg[u]--;
				}
			}
			l++;
		}

		pos[r]=l;
	}

	sgt.build();

    for(int i=1;i<=q;i++){
        int l,r;
        cin>>l>>r;
        que[r].push_back({l,i});
    }

	pos[0]=1;
	for(int i=1;i<=n;i++){
		int u=i;
		sgt.Set(0,i);
		sgt.modify(1,1,i);
		for(auto v:G[u]){
			if(v<=i){
				sgt.modify(-1,1,v);
			}
		}

		for(int j=pos[i-1];j<pos[i];j++){
			sgt.Set(inf,j);
		}

		if(sgt.sum[1]==1){
			sgt.cntl[1]+=sgt.cnt[1];
            sgt.tag[1]++;
        }

        for(auto X:que[i]){
            Ans[X.idx]+=sgt.query(X.x,i);
        }
	}

	for(int i=1;i<=q;i++){
        cout<<Ans[i]<<endl;
    }

	the_end
}
```
:::
