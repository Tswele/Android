import { useState, useEffect } from "react";

const BASE_PRICES = {
  "BTC/USDT":84000,"ETH/USDT":1900,"SOL/USDT":135,"BNB/USDT":580,
  "XRP/USDT":0.55,"DOGE/USDT":0.16,"EUR/USD":1.0842,"GBP/USD":1.2634,
  "USD/JPY":149.82,"AUD/USD":0.6412,"AAPL":211.4,"TSLA":248.5,
  "NVDA":875.3,"MSFT":415.2,"XAU/USD":3120.5,"XAG/USD":34.21
};
const VOLS = {
  "BTC/USDT":0.018,"ETH/USDT":0.022,"SOL/USDT":0.03,"BNB/USDT":0.02,
  "XRP/USDT":0.025,"DOGE/USDT":0.035,"EUR/USD":0.004,"GBP/USD":0.005,
  "USD/JPY":0.004,"AUD/USD":0.005,"AAPL":0.012,"TSLA":0.025,
  "NVDA":0.022,"MSFT":0.011,"XAU/USD":0.007,"XAG/USD":0.012
};
const MARKETS = {
  "Crypto":["BTC/USDT","ETH/USDT","SOL/USDT","BNB/USDT","XRP/USDT","DOGE/USDT"],
  "Forex":["EUR/USD","GBP/USD","USD/JPY","AUD/USD"],
  "Stocks":["AAPL","TSLA","NVDA","MSFT"],
  "Gold":["XAU/USD","XAG/USD"]
};
const MICONS = {"Crypto":"₿","Forex":"💱","Stocks":"📈","Gold":"🥇"};
const MCOLORS = {"Crypto":"#f59e0b","Forex":"#3b82f6","Stocks":"#22c55e","Gold":"#fbbf24"};

function fmt(p){
  if(p>=1000) return p.toLocaleString("en",{minimumFractionDigits:2,maximumFractionDigits:2});
  if(p>=10) return p.toFixed(2);
  if(p>=1) return p.toFixed(4);
  return p.toFixed(5);
}

function makeCandles(pair,count=120){
  const base=BASE_PRICES[pair]||100, vol=VOLS[pair]||0.01;
  let seed=pair.split("").reduce((a,c)=>a+c.charCodeAt(0),0)*9973;
  const rand=()=>{seed=(seed*1664525+1013904223)&0x7fffffff;return seed/0x7fffffff;};
  let price=base,trend=0;
  const out=[];
  for(let i=0;i<count;i++){
    trend+=(rand()-0.49)*0.1;
    trend=Math.max(-0.2,Math.min(0.2,trend));
    const chg=(rand()-0.5+trend*0.3)*vol;
    const open=price,close=price*(1+chg);
    const high=Math.max(open,close)*(1+rand()*vol*0.4);
    const low=Math.min(open,close)*(1-rand()*vol*0.4);
    out.push({open,high,low,close});
    price=close;
  }
  return out;
}

function calcEMA(arr,n){
  const k=2/(n+1);const r=[arr[0]];
  for(let i=1;i<arr.length;i++) r.push(arr[i]*k+r[i-1]*(1-k));
  return r;
}
function calcRSI(closes,n=14){
  let ag=0,al=0;
  for(let i=1;i<=n;i++){const d=closes[i]-closes[i-1];if(d>0)ag+=d;else al-=d;}
  ag/=n;al/=n;
  const out=new Array(n).fill(null);
  out.push(al===0?100:100-100/(1+ag/al));
  for(let i=n+1;i<closes.length;i++){
    const d=closes[i]-closes[i-1];
    ag=(ag*(n-1)+Math.max(d,0))/n;al=(al*(n-1)+Math.max(-d,0))/n;
    out.push(al===0?100:100-100/(1+ag/al));
  }
  return out;
}
function calcATR(candles,n=14){
  const tr=candles.map((c,i)=>i===0?c.high-c.low:
    Math.max(c.high-c.low,Math.abs(c.high-candles[i-1].close),Math.abs(c.low-candles[i-1].close)));
  let s=tr.slice(0,n).reduce((a,b)=>a+b,0)/n;
  const out=new Array(n-1).fill(null);out.push(s);
  for(let i=n;i<tr.length;i++){s=(s*(n-1)+tr[i])/n;out.push(s);}
  return out;
}

function analyze(pair){
  const candles=makeCandles(pair,120);
  const closes=candles.map(c=>c.close);
  const e9=calcEMA(closes,9),e21=calcEMA(closes,21),e50=calcEMA(closes,50);
  const r=calcRSI(closes),a=calcATR(candles);
  const i=candles.length-1;
  const rsiV=r[i],rsiP=r[i-1],atrV=a[i]||closes[i]*0.01;
  const mFast=calcEMA(closes,12),mSlow=calcEMA(closes,26);
  const mLine=mFast.map((v,j)=>v-mSlow[j]);
  const emaBull=e9[i]>e21[i]&&e9[i-1]<=e21[i-1];
  const emaBear=e9[i]<e21[i]&&e9[i-1]>=e21[i-1];
  const above50=closes[i]>e50[i],below50=closes[i]<e50[i];
  const rsiBull=rsiV>30&&rsiV<60&&rsiV>rsiP;
  const rsiBear=rsiV>55&&rsiV<82&&rsiV<rsiP;
  const macdBull=mLine[i]>0&&mLine[i-1]<=0;
  const macdBear=mLine[i]<0&&mLine[i-1]>=0;
  const bScore=(emaBull?3:0)+(above50?1:0)+(rsiBull?2:0)+(macdBull?2:0);
  const sScore=(emaBear?3:0)+(below50?1:0)+(rsiBear?2:0)+(macdBear?2:0);
  let signal=null;
  if(bScore>=4) signal={type:"BUY",price:closes[i],tp:closes[i]+atrV*2.5,sl:closes[i]-atrV*1.2,score:Math.min(bScore,8),rsi:rsiV,reasons:[emaBull&&"EMA Cross",above50&&"Above EMA50",rsiBull&&"RSI↑",macdBull&&"MACD"].filter(Boolean)};
  else if(sScore>=4) signal={type:"SELL",price:closes[i],tp:closes[i]-atrV*2.5,sl:closes[i]+atrV*1.2,score:Math.min(sScore,8),rsi:rsiV,reasons:[emaBear&&"EMA Cross",below50&&"Below EMA50",rsiBear&&"RSI↓",macdBear&&"MACD"].filter(Boolean)};
  const prev=closes[i-1];
  return{signal,rsi:rsiV,trend:e9[i]>e21[i]?"BULLISH":"BEARISH",price:closes[i],changePct:((closes[i]-prev)/prev)*100,closes};
}

function Sparkline({closes,color}){
  const pts=closes.slice(-25);
  const mn=Math.min(...pts),mx=Math.max(...pts),rng=mx-mn||1;
  const W=100,H=36;
  const points=pts.map((v,i)=>`${(i/(pts.length-1))*W},${H-((v-mn)/rng)*(H-4)+2}`).join(" ");
  return(
    <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:36,display:"block"}}>
      <defs>
        <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3"/>
          <stop offset="100%" stopColor={color} stopOpacity="0.02"/>
        </linearGradient>
      </defs>
      <polygon points={`0,${H} ${points} ${W},${H}`} fill="url(#sg)"/>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>
  );
}

function PriceBar({sig}){
  if(!sig) return null;
  const isBuy=sig.type==="BUY";
  const mn=Math.min(sig.sl,sig.tp),mx=Math.max(sig.sl,sig.tp),rng=mx-mn||1;
  const pct=v=>Math.max(2,Math.min(98,((v-mn)/rng)*100));
  return(
    <div style={{marginTop:10}}>
      <div style={{fontSize:9,color:"#475569",letterSpacing:1,marginBottom:5}}>PRICE LEVELS</div>
      <div style={{position:"relative",height:28,borderRadius:8,overflow:"visible",background:"#0d1117",border:"1px solid #1a2030"}}>
        <div style={{position:"absolute",left:0,width:`${isBuy?pct(sig.sl):100-pct(sig.sl)}%`,top:0,bottom:0,background:"rgba(239,68,68,0.2)",borderRadius:"8px 0 0 8px"}}/>
        <div style={{position:"absolute",right:0,width:`${isBuy?100-pct(sig.tp):pct(sig.tp)}%`,top:0,bottom:0,background:"rgba(34,197,94,0.2)",borderRadius:"0 8px 8px 0"}}/>
        <div style={{position:"absolute",left:`${pct(sig.price)}%`,top:-4,bottom:-4,width:4,borderRadius:2,
          background:isBuy?"#22c55e":"#ef4444",transform:"translateX(-50%)",
          boxShadow:`0 0 10px ${isBuy?"#22c55e":"#ef4444"}`}}/>
        <div style={{position:"absolute",left:6,top:"50%",transform:"translateY(-50%)",fontSize:9,color:"#ef4444",fontWeight:"bold"}}>SL</div>
        <div style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",fontSize:9,color:"#22c55e",fontWeight:"bold"}}>TP</div>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",marginTop:5,fontSize:10}}>
        <span style={{color:"#ef4444"}}>🛑 ${fmt(sig.sl)}</span>
        <span style={{color:isBuy?"#22c55e":"#ef4444",fontWeight:"bold"}}>Entry ${fmt(sig.price)}</span>
        <span style={{color:"#22c55e"}}>🎯 ${fmt(sig.tp)}</span>
      </div>
    </div>
  );
}

export default function App(){
  const [market,setMarket]=useState("Crypto");
  const [pair,setPair]=useState("BTC/USDT");
  const [result,setResult]=useState(null);
  const [scanData,setScanData]=useState({});
  const [tab,setTab]=useState("signal");
  const [log,setLog]=useState([]);
  const [tick,setTick]=useState(0);
  const [lastUpdated,setLastUpdated]=useState("");

  useEffect(()=>{const t=setInterval(()=>setTick(n=>n+1),15000);return()=>clearInterval(t);},[]);

  useEffect(()=>{
    const r=analyze(pair);
    setResult(r);
    setLastUpdated(new Date().toLocaleTimeString());
    if(r.signal){
      setLog(prev=>[{time:new Date().toLocaleTimeString(),pair,market,...r.signal},...prev].slice(0,40));
    }
  },[pair,market,tick]);

  useEffect(()=>{
    const d={};
    MARKETS[market].forEach(p=>{d[p]=analyze(p);});
    setScanData(d);
  },[market,tick]);

  const sig=result?.signal;
  const isBuy=sig?.type==="BUY";
  const rr=sig?(Math.abs(sig.tp-sig.price)/Math.abs(sig.sl-sig.price)).toFixed(1):null;
  const mc=MCOLORS[market];

  const S={
    wrap:{background:"#07090f",minHeight:"100vh",color:"#e2e8f0",fontFamily:"'SF Mono','Courier New',monospace",padding:12,boxSizing:"border-box"},
    card:{background:"#0b0e18",border:"1px solid #1a2030",borderRadius:12,padding:12,marginBottom:10},
    btn:(active,col)=>({padding:"7px 4px",borderRadius:8,cursor:"pointer",border:`1px solid ${active?col:"#1a2030"}`,background:active?`${col}22`:"rgba(255,255,255,0.02)",color:active?col:"#475569",fontWeight:active?"bold":"normal",fontSize:11,transition:"all .15s"}),
    tabBtn:(active)=>({flex:1,padding:"8px",borderRadius:8,cursor:"pointer",border:`1px solid ${active?"#6366f1":"#1a2030"}`,background:active?"rgba(99,102,241,0.18)":"rgba(255,255,255,0.02)",color:active?"#a78bfa":"#475569",fontSize:11}),
  };

  return(
    <div style={S.wrap}>

      {/* HEADER */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:9,padding:"6px 16px",fontWeight:"bold",fontSize:16,boxShadow:"0 0 24px rgba(99,102,241,0.45)",letterSpacing:1.5}}>
            ⚡ SIGNAL PRO
          </div>
          <span style={{fontSize:10,color:"#2d3748",border:"1px solid #1a2030",borderRadius:5,padding:"2px 8px"}}>1H · DAY TRADE</span>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{display:"flex",alignItems:"center",gap:5,justifyContent:"flex-end"}}>
            <div style={{width:7,height:7,borderRadius:"50%",background:"#22c55e",boxShadow:"0 0 8px #22c55e"}}/>
            <span style={{fontSize:10,color:"#22c55e",fontWeight:"bold"}}>LIVE</span>
          </div>
          <div style={{fontSize:9,color:"#1e293b",marginTop:2}}>{lastUpdated}</div>
        </div>
      </div>

      {/* MARKET TABS */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:5,marginBottom:10}}>
        {Object.keys(MARKETS).map(m=>(
          <button key={m} onClick={()=>{setMarket(m);setPair(MARKETS[m][0]);}} style={S.btn(market===m,MCOLORS[m])}>
            {MICONS[m]} {m}
          </button>
        ))}
      </div>

      {/* PAIR PILLS */}
      <div style={{display:"flex",gap:5,marginBottom:10,flexWrap:"wrap"}}>
        {MARKETS[market].map(p=>(
          <button key={p} onClick={()=>setPair(p)} style={S.btn(pair===p,mc)}>
            {p}
          </button>
        ))}
      </div>

      {/* VIEW TABS */}
      <div style={{display:"flex",gap:5,marginBottom:12}}>
        {[["signal","📊 Signal"],["scanner","🔍 Scanner"],["log","📋 Log"]].map(([id,label])=>(
          <button key={id} onClick={()=>setTab(id)} style={S.tabBtn(tab===id)}>{label}</button>
        ))}
      </div>

      {/* ═══ SIGNAL TAB ═══ */}
      {tab==="signal" && result &&(
        <>
          {/* Price card */}
          <div style={{...S.card,display:"flex",alignItems:"center",gap:10,padding:"12px 14px"}}>
            <div style={{flex:1}}>
              <div style={{fontSize:10,color:"#475569",marginBottom:2}}>{pair} <span style={{color:mc}}>{MICONS[market]}</span></div>
              <div style={{fontSize:24,fontWeight:"bold",letterSpacing:-0.5,color:"#f1f5f9"}}>${fmt(result.price)}</div>
              <div style={{fontSize:12,fontWeight:"bold",color:result.changePct>=0?"#22c55e":"#ef4444",marginTop:2}}>
                {result.changePct>=0?"▲":"▼"} {Math.abs(result.changePct).toFixed(3)}%
              </div>
            </div>
            <div style={{flex:1,padding:"0 4px"}}>
              <Sparkline closes={result.closes} color={sig?isBuy?"#22c55e":"#ef4444":"#6366f1"}/>
            </div>
            <div style={{textAlign:"center",minWidth:60}}>
              <div style={{fontSize:9,color:"#334155",marginBottom:4}}>RSI</div>
              <div style={{fontSize:22,fontWeight:"bold",color:result.rsi>70?"#ef4444":result.rsi<35?"#22c55e":"#a78bfa"}}>{result.rsi?.toFixed(0)}</div>
              <div style={{fontSize:10,fontWeight:"bold",marginTop:4,color:result.trend==="BULLISH"?"#22c55e":"#ef4444"}}>
                {result.trend==="BULLISH"?"▲":"▼"} {result.trend}
              </div>
            </div>
          </div>

          {/* SIGNAL CARD */}
          {sig?(
            <div style={{background:isBuy?"rgba(34,197,94,0.06)":"rgba(239,68,68,0.06)",border:`2px solid ${isBuy?"rgba(34,197,94,0.45)":"rgba(239,68,68,0.45)"}`,borderRadius:14,padding:14,marginBottom:10}}>

              {/* Top row */}
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:14}}>
                <div style={{background:isBuy?"linear-gradient(135deg,#15803d,#22c55e)":"linear-gradient(135deg,#b91c1c,#ef4444)",borderRadius:12,padding:"12px 28px",fontWeight:"bold",fontSize:24,color:"#fff",boxShadow:`0 0 32px ${isBuy?"rgba(34,197,94,0.55)":"rgba(239,68,68,0.55)"}`,letterSpacing:2,textAlign:"center"}}>
                  {isBuy?"🟢":"🔴"}<br/>{sig.type}
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:9,color:"#64748b",letterSpacing:1,marginBottom:3}}>ENTRY PRICE</div>
                  <div style={{fontSize:20,fontWeight:"bold",color:"#f1f5f9"}}>${fmt(sig.price)}</div>
                  <div style={{fontSize:10,color:"#64748b",marginTop:4}}>RSI: <span style={{color:sig.rsi>70?"#ef4444":sig.rsi<35?"#22c55e":"#a78bfa",fontWeight:"bold"}}>{sig.rsi?.toFixed(1)}</span></div>
                </div>
                <div>
                  <div style={{fontSize:9,color:"#334155",letterSpacing:1,marginBottom:5,textAlign:"center"}}>STRENGTH</div>
                  <div style={{display:"flex",gap:3}}>
                    {[...Array(8)].map((_,i)=>(
                      <div key={i} style={{width:7,height:22,borderRadius:3,background:i<sig.score?(isBuy?"#22c55e":"#ef4444"):"#151c28",boxShadow:i<sig.score?`0 0 6px ${isBuy?"rgba(34,197,94,0.5)":"rgba(239,68,68,0.5)"}`:""}}/>
                    ))}
                  </div>
                </div>
              </div>

              {/* TP / SL / RR */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:10}}>
                {[
                  {label:"🎯 Take Profit",val:fmt(sig.tp),col:"#22c55e",bg:"rgba(34,197,94,0.08)",bd:"rgba(34,197,94,0.28)"},
                  {label:"🛑 Stop Loss",val:fmt(sig.sl),col:"#ef4444",bg:"rgba(239,68,68,0.08)",bd:"rgba(239,68,68,0.28)"},
                  {label:"⚖️ Risk : Reward",val:`1 : ${rr}`,col:"#f59e0b",bg:"rgba(245,158,11,0.08)",bd:"rgba(245,158,11,0.28)"}
                ].map(({label,val,col,bg,bd})=>(
                  <div key={label} style={{background:bg,border:`1px solid ${bd}`,borderRadius:10,padding:"10px 6px",textAlign:"center"}}>
                    <div style={{fontSize:9,color:"#64748b",marginBottom:5}}>{label}</div>
                    <div style={{fontSize:14,fontWeight:"bold",color:col}}>${val}</div>
                  </div>
                ))}
              </div>

              {/* Visual bar */}
              <PriceBar sig={sig}/>

              {/* Confluence */}
              <div style={{display:"flex",gap:5,flexWrap:"wrap",marginTop:10}}>
                <span style={{fontSize:10,color:"#334155"}}>Confluence:</span>
                {sig.reasons.map(r=>(
                  <span key={r} style={{background:"rgba(99,102,241,0.13)",border:"1px solid rgba(99,102,241,0.3)",borderRadius:5,padding:"3px 9px",fontSize:10,color:"#a78bfa"}}>✓ {r}</span>
                ))}
              </div>
            </div>
          ):(
            <div style={{...S.card,textAlign:"center",padding:28}}>
              <div style={{fontSize:32,marginBottom:8}}>⏳</div>
              <div style={{color:"#334155",fontSize:14,marginBottom:6}}>No Signal Right Now</div>
              <div style={{color:"#1e293b",fontSize:11}}>RSI {result.rsi?.toFixed(1)} · {result.trend}</div>
              <div style={{color:"#172033",fontSize:11,marginTop:4}}>Waiting for EMA + RSI + MACD alignment</div>
            </div>
          )}
        </>
      )}

      {/* ═══ SCANNER TAB ═══ */}
      {tab==="scanner" &&(
        <div style={{...S.card,padding:0,overflow:"hidden"}}>
          <div style={{padding:"10px 14px",borderBottom:"1px solid #1a2030",fontSize:11,color:"#64748b",letterSpacing:1}}>
            🔍 {market.toUpperCase()} — ALL PAIRS
          </div>
          {MARKETS[market].map(p=>{
            const d=scanData[p];
            if(!d) return null;
            const s=d.signal;
            return(
              <div key={p} onClick={()=>{setPair(p);setTab("signal");}}
                style={{display:"flex",alignItems:"center",gap:10,padding:"12px 14px",borderBottom:"1px solid rgba(255,255,255,0.03)",cursor:"pointer",background:pair===p?"rgba(99,102,241,0.07)":"transparent"}}
                onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,0.04)"}
                onMouseLeave={e=>e.currentTarget.style.background=pair===p?"rgba(99,102,241,0.07)":"transparent"}>
                <div style={{width:90}}>
                  <div style={{fontSize:13,fontWeight:"bold",color:"#e2e8f0"}}>{p}</div>
                  <div style={{fontSize:11,color:d.changePct>=0?"#22c55e":"#ef4444"}}>{d.changePct>=0?"▲":"▼"} {Math.abs(d.changePct).toFixed(2)}%</div>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:12,color:"#94a3b8",fontWeight:"bold"}}>${fmt(d.price)}</div>
                  <div style={{fontSize:10,color:d.rsi>70?"#ef4444":d.rsi<35?"#22c55e":"#64748b"}}>RSI {d.rsi?.toFixed(0)}</div>
                </div>
                <div style={{width:70}}>
                  <Sparkline closes={d.closes} color={s?s.type==="BUY"?"#22c55e":"#ef4444":d.changePct>=0?"#334155":"#334155"}/>
                </div>
                <div style={{textAlign:"right",minWidth:75}}>
                  {s?(
                    <>
                      <div style={{background:s.type==="BUY"?"rgba(34,197,94,0.15)":"rgba(239,68,68,0.15)",border:`1px solid ${s.type==="BUY"?"rgba(34,197,94,0.4)":"rgba(239,68,68,0.4)"}`,borderRadius:7,padding:"4px 10px",fontWeight:"bold",fontSize:13,color:s.type==="BUY"?"#22c55e":"#ef4444",marginBottom:3,textAlign:"center"}}>
                        {s.type==="BUY"?"▲ BUY":"▼ SELL"}
                      </div>
                      <div style={{fontSize:10,color:"#22c55e"}}>TP ${fmt(s.tp)}</div>
                      <div style={{fontSize:10,color:"#ef4444"}}>SL ${fmt(s.sl)}</div>
                    </>
                  ):(
                    <div style={{background:"rgba(255,255,255,0.03)",border:"1px solid #1a2030",borderRadius:7,padding:"4px 8px",fontSize:11,color:"#1e293b",textAlign:"center"}}>— WAIT —</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ LOG TAB ═══ */}
      {tab==="log" &&(
        <div style={{...S.card,padding:0,overflow:"hidden"}}>
          <div style={{padding:"10px 14px",borderBottom:"1px solid #1a2030",fontSize:11,color:"#64748b",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span>📋 SIGNAL LOG ({log.length})</span>
            {log.length>0&&<button onClick={()=>setLog([])} style={{background:"none",border:"none",color:"#334155",cursor:"pointer",fontSize:11}}>Clear</button>}
          </div>
          {log.length===0?(
            <div style={{padding:40,textAlign:"center"}}>
              <div style={{fontSize:32,marginBottom:8}}>📭</div>
              <div style={{color:"#1e293b",fontSize:12}}>No signals yet — browse pairs to generate signals</div>
            </div>
          ):log.map((e,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"9px 14px",borderBottom:"1px solid rgba(255,255,255,0.02)",fontSize:11}}>
              <span style={{color:e.type==="BUY"?"#22c55e":"#ef4444",fontWeight:"bold",minWidth:44}}>{e.type==="BUY"?"▲":"▼"} {e.type}</span>
              <span style={{color:"#e2e8f0",fontWeight:"bold",minWidth:80}}>{e.pair}</span>
              <div style={{flex:1}}>
                <div style={{color:"#22c55e",fontSize:10}}>TP ${fmt(e.tp)}</div>
                <div style={{color:"#ef4444",fontSize:10}}>SL ${fmt(e.sl)}</div>
              </div>
              <span style={{color:"#1e293b",fontSize:10,whiteSpace:"nowrap"}}>{e.time}</span>
            </div>
          ))}
        </div>
      )}

      <div style={{textAlign:"center",marginTop:10,fontSize:9,color:"#111827"}}>
        ⚠ Educational only · Not financial advice · Always manage your risk
      </div>
    </div>
  );
}
