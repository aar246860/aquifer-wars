#!/bin/sh
# Several batches of matches at once, summed up: sh scripts/corridor/arenas.sh <matches each> <seed> <seed> ...
n=$1; shift; d=artifacts/corridor/arena; mkdir -p $d; rm -f $d/*.json
for s in "$@"; do node scripts/corridor/arena.mjs $n $s $d/$s.json > /dev/null & done; wait
node -e '
const fs=require("fs"),d=process.argv[1],r=fs.readdirSync(d).map(f=>JSON.parse(fs.readFileSync(d+"/"+f))),rows=r.flatMap(x=>x.rows),m=f=>rows.reduce((a,x)=>a+f(x),0)/rows.length,t=rows.map(x=>x.seconds).sort((a,b)=>a-b);
const fell=(i)=>{const v=rows.map(x=>Math.min(...[x.ruins[i],x.ruins[i+3]].filter(Boolean),9999)).filter(x=>x<9999);return Math.round(v.reduce((a,b)=>a+b,0)/v.length)};
console.log(`n ${rows.length} min ${(m(x=>x.seconds)/60).toFixed(2)} [${(t[0]/60).toFixed(1)} ${(t[t.length*.1|0]/60).toFixed(1)} ${(t[t.length>>1]/60).toFixed(1)} ${(t[t.length*.9|0]/60).toFixed(1)} ${(t.at(-1)/60).toFixed(1)}] 5-8: ${rows.filter(x=>x.seconds>=300&&x.seconds<=480).length} outer ${fell(2)} inner ${fell(1)} west ${rows.filter(x=>x.winner===0).length} sunk ${rows.filter(x=>x.seconds>420).length} undecided ${rows.filter(x=>x.winner<0||x.bad).length} kills ${m(x=>x.score[0]+x.score[1]).toFixed(1)} underTower ${m(x=>x.dives).toFixed(1)} drinks ${m(x=>x.drinks).toFixed(1)} sinks ${m(x=>x.sinks).toFixed(1)} stuck ${m(x=>x.stuck).toFixed(1)}`);
const h={};for(const x of r)for(const [k,v] of Object.entries(x.heroes)){const q=h[k]??={g:0,w:0,k:0,d:0,a:0,dealt:0,taken:0,healed:0};q.g+=v.games;q.w+=v.games*v.winRate;for(const z of ["k","d","a","dealt","taken","healed"])q[z]+=v.games*v[z]}
for(const [k,q] of Object.entries(h))console.log(k.padEnd(7),String(q.g).padStart(4),(q.w/q.g).toFixed(1).padStart(6)+"%",...["k","d","a"].map(z=>(q[z]/q.g).toFixed(1).padStart(5)),...["dealt","taken","healed"].map(z=>String(Math.round(q[z]/q.g)).padStart(7)));
' $d
