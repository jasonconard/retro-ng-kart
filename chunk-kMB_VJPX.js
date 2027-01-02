function I0(u,t){return(o,h)=>{let e=o.vertexCount;u(o,h),o.resize(e,t)}}var H={squirrel:.42,monkey:.4,owl:.4,parrot:.46,frog:.42};var $=1.65;var a=0;var x=1;var B=2;var _=3;var f=6.2831;var g=u=>u-Math.floor(u);var w=u=>Math.max(0,Math.min(1,u));var T=(u,t,o)=>{let h=w((o-u)/(t-u));return h*h*(3-2*h)};var E=(u,t)=>{let o=Math.cos(t),h=Math.sin(t);return u.set(u.x*o-u.y*h,u.x*h+u.y*o,u.z)};var O=`#d9d2c6`;var C=`#8f857a`;var P=`#f6f1e8`;var M=`#2f2a28`;var B0=`#cdbf9f`;var du=`#7d9a5a`;var F0=`#5c7644`;var io=`#d9d6a8`;var ao=`#f4f1e4`;var G=`#e6dcc6`;var o0=`#a89c84`;var E0=`#f6a3b4`;var N0=`#e0718c`;var T0=`#e8a33a`;var K=`#eeeae2`;var Y=`#b9b2a6`;var A0=`#ffd84a`;var fo=`#5a5360`;var xu=`#463f4c`;var lo=`#6b5a66`;var mo=`#ffd75e`;var R0=`#2c3440`;function au(u,t,o,h=!1){u.tri(t[0],t[1],t[2],o,!0,h),u.tri(t[0],t[2],t[3],o,!0,h)}var N=(1+Math.sqrt(5))/2;var s0=Math.hypot(1,N);var r0=[[-1,N,0],[1,N,0],[-1,-N,0],[1,-N,0],[0,-1,N],[0,1,N],[0,-1,-N],[0,1,-N],[N,0,-1],[N,0,1],[-N,0,-1],[-N,0,1]];var xo=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];function b(u,t,o,h,e,n,s=n,i=!1){let l=r0.map(([d,c,y])=>[t[0]+d/s0*o,t[1]+c/s0*h,t[2]+y/s0*e]);for(let[d,c,y]of xo){let m=(r0[d][2]+r0[c][2]+r0[y][2])/3;u.tri(l[d],l[c],l[y],m>.6*s0?s:n,!1,i)}}function L(u,t,o,h,e,n,s=`x`,i=n){let c=(m,A)=>{let p=m/4*Math.PI,v=A/8*f,I=Math.cos(p),S=Math.sin(p);return s===`x`?[t[0]+I*o,t[1]+Math.cos(v)*S*h,t[2]+Math.sin(v)*S*e]:[t[0]+Math.cos(v)*S*o,t[1]+Math.sin(v)*S*h,t[2]+I*e]},y=(m,A,p)=>{let v=[A[0]-m[0],A[1]-m[1],A[2]-m[2]],I=[p[0]-m[0],p[1]-m[1],p[2]-m[2]],S=[v[1]*I[2]-v[2]*I[1],v[2]*I[0]-v[0]*I[2],v[0]*I[1]-v[1]*I[0]],U=[0,1,2].map(q=>(m[q]+A[q]+p[q])/3-t[q]),z=U[2]>e*.55?i:n;S[0]*U[0]+S[1]*U[1]+S[2]*U[2]>=0?u.tri(m,A,p,z):u.tri(m,p,A,z)};for(let m=0;m<8;m++){let A=(m+1)%8;y(c(0,0),c(1,m),c(1,A)),y(c(4,0),c(3,A),c(3,m));for(let p=1;p+1<4;p++)y(c(p,m),c(p+1,m),c(p+1,A)),y(c(p,m),c(p+1,A),c(p,A))}}function Bo(u,t,o,h,e){let n=o[0]-t[0],s=o[1]-t[1],i=o[2]-t[2],l=Math.hypot(n,s,i)||1,d=[n/l,s/l,i/l],c=[-d[1],d[0],0],y=Math.hypot(c[0],c[1]);c=y<.001?[1,0,0]:[c[0]/y,c[1]/y,0];let m=[d[1]*c[2]-d[2]*c[1],d[2]*c[0]-d[0]*c[2],d[0]*c[1]-d[1]*c[0]];return Array.from({length:e},(A,p)=>{let v=(p+.5)/e*f,I=Math.cos(v)*h,S=Math.sin(v)*h;return[u[0]+c[0]*I+m[0]*S,u[1]+c[1]*I+m[1]*S,u[2]+c[2]*I+m[2]*S]})}var To=8;function r(u,t,o,h,e=To){let n=t.map((s,i)=>Bo(s,t[Math.max(0,i-1)],t[Math.min(t.length-1,i+1)],o[i],e));for(let s=0;s+1<t.length;s++){let i=typeof h==`string`?h:h[s];for(let l=0;l<e;l++){let d=(l+1)%e;if(o[s+1]===0){u.tri(n[s][l],n[s][d],t[s+1],i);continue}u.tri(n[s][l],n[s][d],n[s+1][d],i),u.tri(n[s][l],n[s+1][d],n[s+1][l],i)}}}function Ao(u,t){t(0,a,()=>{L(u,[0,0,.68],1.25,.56,.55,O),b(u,[1.6,0,.98],.58,.48,.47,O),r(u,[[2.02,0,.9],[2.32,0,.84]],[.2,0],M,6);for(let o of[-.35,.35])u.tri([1.2,o,1.3],[1.7,o,1.3],[1.4,o*1.3,2],C,!0);for(let o of[-.8,.9])for(let h of[-1,1])r(u,[[o,.25*h,.5],[o+.1,.7*h,.06]],[.17,.12],C,6)}),t(0,_,()=>{r(u,[[-1,0,.75],[-1.9,0,2.2],[-1.65,0,2.85],[-1.3,0,3.3]],[.4,.75,.6,0],[O,P,P])})}var po=u=>(2.4-.05*u)*.92;var So=(u,t)=>{let o=g(t*.05+u),e=1.5+9*(T(0,.35,o)-T(.5,.85,o));return{cycle:o,z:e,angle:u*f+e*.5}};function Bu(u,t,o){t(o,a,()=>{for(let h of[-1,1])u.prism([-.9,.55*h,0],[.2,.85*h,-2.3],.24,.3,4,O),u.prism([.2,.5*h,-4.7],[-.6,.9*h,-6.3],.34,.24,4,O);u.blob([.15,0,-1.9],.9,.9,O,.08),u.box([-.5,0,-2.4],.5,1,.8,0,P),u.box([.2,0,-4.8],1.3,1.5,2.5,0,O),u.box([-.45,0,-4.5],.3,1,1.6,0,P)}),t(o,_,()=>{u.prism([.8,0,-4.6],[1.7,0,-6.8],.24,.18,4,C),u.prism([1.7,0,-6.8],[1.1,0,-7.7],.18,.12,4,C)})}var O0=[7,3,21];var yo=1.2;var w0=3.6*H.monkey/$;var Po=(u,t)=>{let o=g(t*.04+u),e=9+9*(T(.05,.4,o)-T(.55,.9,o));return{z:e,angle:u*f+2,radius:3.4-e/26}};function go(u,t){t(0,a,()=>{L(u,[-1,0,-.1],3.6,1.3,.8,du),b(u,[-1.1,0,.42],2.9,.62,.32,F0),b(u,[4.2,0,-.2],2.1,.9,.45,io)}),t(0,B,()=>{b(u,[4.4,0,.55],1.95,.85,.38,du);for(let o of[-.6,.6]){b(u,[2.9,o,1],.32,.26,.24,F0);for(let h of[3.6,4.6,5.6])u.tri([h,o*1.3,.25],[h+.5,o*1.3,.25],[h+.25,o*1.3,-.2],ao,!0)}}),t(0,_,()=>{r(u,[[-4.2,0,-.1],[-6.8,0,-.15],[-9.6,0,-.2]],[1,.55,0],F0)})}function Mo(u,t){t(0,a,()=>{L(u,[0,0,.9],1.45,.78,.4,G);for(let o of[-1,1])r(u,[[1.1,.5*o,.9],[2.7,1.55*o,.8]],[.24,.2],G,6),b(u,[3.2,1.6*o,.78],.72,.42,.33,o0)}),t(0,x,()=>{for(let o of[-1,1])for(let h of[-.9,0,.9])r(u,[[h,.55*o,.9],[h*1.3,2.1*o,0]],[.15,.1],o0,6)}),t(0,B,()=>{r(u,[[-1.2,0,.9],[-2.6,0,1.9],[-2.4,0,3.3],[-1.2,0,3.8],[-.5,0,3.2]],[.36,.32,.27,.22,0],[G,G,G,o0],6)})}var _o=(u,t)=>T(-.6,.6,Math.sin(t*.4+u*f))*6-3;function Lo(u,t,o){t(o,a,()=>{for(let h of[-2.2,2.2])for(let e of[-.7,.7])r(u,[[h,e,4],[h,e,-1.3]],[.3,.22],C);L(u,[0,0,4.55],3.3,1.25,1.35,O),b(u,[2.6,0,4.4],.95,1.05,1.3,P),b(u,[-3.25,0,5.1],.45,.45,.55,P)}),t(o,B,()=>{r(u,[[2.8,0,5],[4.4,0,7.4]],[.85,.6],P),b(u,[5,0,7.4],1.15,.65,.65,O),b(u,[6.15,0,7.3],.32,.42,.36,M);for(let h of[-1,1])r(u,[[4.6,.4*h,7.8],[4,1.6*h,10.6],[3.1,2.2*h,12]],[.2,.15,0],B0,4),r(u,[[4.15,1.4*h,9.9],[5.3,1.8*h,11.2]],[.13,0],B0,4)})}var vo=(u,t)=>({x:(u-1)*6,y:(u===1?2.6:-1.9)+Math.sin(t*40+u)*.4,heading:(g(t*7.3+u*.37)>.5?0:Math.PI)+(g(t*13.1+u*.71)-.5)*.7});var Io={coat:`#e0843a`,pale:P,dark:M,brush:`#d6742e`};function Fo(u,t,o=Io){t(0,a,()=>{L(u,[0,0,2.15],2.3,.75,.75,o.coat),b(u,[2,0,2.1],.6,.62,.75,o.pale),b(u,[2.9,0,2.85],.78,.74,.66,o.coat),r(u,[[3.35,0,2.75],[4.3,0,2.58],[4.85,0,2.5]],[.42,.2,0],[o.pale,o.dark]);for(let h of[-.45,.45])u.tri([2.5,h,3.4],[3.1,h,3.4],[2.8,h*1.2,4.5],o.dark,!0)}),t(0,x,()=>{for(let h of[-1.5,1.5])for(let e of[-.36,.36])r(u,[[h,e,1.9],[h,e,-.3]],[.24,.19],o.dark)}),t(0,_,()=>{r(u,[[-1.9,0,2.2],[-3.2,0,2.6],[-4.3,0,2.8],[-4.9,0,2.95],[-5.35,0,3]],[.35,.8,.66,.42,0],[o.brush,o.brush,o.pale,o.pale])})}var Tu=(u,t)=>{let o=u>.5?1:-1,h=t*.28+u*f;return o*(h+.85*Math.sin(h))};var Eo=27.4;function No(u,t){t(0,a,()=>{u.blob([0,0,1.5],1.15,1.5,K,.08),u.tri([-.6,-.5,.6],[-.6,.5,.6],[-1.7,0,-.3],Y,!0)}),t(0,B,()=>{u.blob([.1,0,3.2],1.05,.9,K,.06);for(let o of[-1,1])u.tri([1.02,.12*o,3.3],[1.02,.72*o,3.3],[.95,.42*o,3.75],A0,!0,!0),u.tri([1.02,.12*o,3.3],[1.02,.72*o,3.3],[.95,.42*o,2.9],A0,!0,!0),u.tri([.2,.5*o,3.9],[.5,.95*o,3.8],[.3,.9*o,4.6],Y,!0);u.tri([1.1,-.15,3.1],[1.1,.15,3.1],[1.35,0,2.75],T0,!0)}),t(0,x,()=>{for(let o of[-1,1])u.tri([.7,.9*o,2.7],[-.8,.9*o,2.6],[0,2.1*o,2.65],Y,!0),u.tri([0,2.1*o,2.65],[-.8,.9*o,2.6],[-.7,2.9*o,2.6],K,!0)})}var Ro=(u,t)=>{let o=g(t*.05+u*7);return T(.78,.82,o)*(1-T(.95,.99,o))};function Oo(u,t){t(0,a,()=>{b(u,[0,0,.7],1.05,1,.7,`#8fc04a`),b(u,[.85,0,.85],.55,.62,.32,`#8fc04a`);for(let o of[-.45,.45])b(u,[.95,o,1.28],.21,.2,.21,P),u.tri([1.17,o-.08,1.24],[1.17,o+.08,1.24],[1.17,o,1.4],M,!0)}),t(0,x,()=>{for(let o of[-1,1])r(u,[[-.5,.6*o,.65],[.4,1.35*o,.05]],[.3,.2],`#6f9c38`)})}var wo=(u,t)=>w(g(t*.13+u*5)/.1);function Do(u,t,o){t(o,a,()=>{r(u,[[0,-.35,3.9],[0,-.35,-1.6]],[.14,.12],N0),L(u,[-.2,0,4],1.5,1,1,E0),u.tri([-1.2,-.5,4.4],[-1.2,.5,4.4],[-2.6,0,3.6],N0,!0)}),t(o,x,()=>{r(u,[[0,.35,3.9],[0,.35,-1.6]],[.14,.12],N0)}),t(o,B,()=>{r(u,[[.9,0,4.2],[1.9,0,6.6],[1.75,0,7.9]],[.34,.24,.24],E0),b(u,[2,0,8.05],.55,.34,.36,E0),r(u,[[2.35,0,8.15],[2.75,0,7.95],[3.2,0,7.45]],[.22,.15,0],P,4)})}var Au=(u,t)=>{let o=u*2.094+t*f;return{x:Math.cos(o)*4.5,y:Math.sin(o)*4.5,heading:t*12+u*2.3}};function Ko(u,t){t(0,a,()=>{b(u,[0,0,.42],1.95,1.55,.45,`#d8cfa4`),L(u,[0,0,.85],2.1,1.7,.85,`#7fa35c`),r(u,[[-1.7,0,.45],[-2.7,0,.3]],[.25,0],`#a9b584`,6)}),t(0,B,()=>{b(u,[2.45,0,.9],.72,.45,.4,`#a9b584`)}),t(0,x,()=>{for(let o of[-1,1])u.tri([1.2,1.3*o,.45],[2.6,2.9*o,.15],[.9,2.4*o,.15],`#a9b584`,!0),u.tri([-1.3,1.2*o,.45],[-2.4,2.2*o,.15],[-1.6,.8*o,.3],`#a9b584`,!0)})}function Co(u,t){t(0,a,()=>{L(u,[0,0,.55],1.4,.45,.3,G),b(u,[1.75,0,.6],.6,.38,.27,G),b(u,[-.1,0,.76],1.1,.2,.12,o0)}),t(0,x,()=>{for(let o of[-.9,.9])for(let h of[-1,1])r(u,[[o,.25*h,.5],[o+.3,1.35*h,0]],[.15,.1],o0,6)}),t(0,_,()=>{r(u,[[-1.2,0,.55],[-2.6,0,.4],[-4.3,0,.2]],[.3,.18,0],o0)})}var ko=(u,t)=>{let o=t*.15+u*4,h=Math.floor(o);return{from:Math.sin((h-1)*2.4+u*f)*4.5,to:Math.sin(h*2.4+u*f)*4.5,along:T(0,.07,o-h)}};function Uo(u,t){t(0,a,()=>{for(let o of[-1.5,1.5])for(let h of[-.42,.42])r(u,[[o,h,3.1],[o,h,-1.2]],[.32,.22],C);L(u,[0,0,3.45],2.45,.95,1.05,O),b(u,[-2.4,0,4.15],.32,.3,.4,C)}),t(0,B,()=>{r(u,[[2,0,4],[3,0,5.8]],[.62,.48],O),b(u,[3.5,0,6],.9,.5,.52,O),u.tri([3.7,0,5.6],[4.2,0,5.6],[3.9,0,4.5],C,!0);for(let o of[-1,1])r(u,[[3.2,.3*o,6.3],[2.4,.6*o,8.5],[.9,.8*o,9]],[.24,.19,0],B0,6)})}var pu=(u,t)=>{let o=t*.09+u*3,h=w(g(o)/.12);return{hop:h<1?Math.abs(Math.sin(h*f)):0,heading:(Math.floor(o)+T(0,1,h))*Math.PI}};function zo(u,t){t(0,a,()=>{L(u,[-.1,0,1.15],1.4,.66,.62,K),b(u,[-.7,0,1.3],.72,.72,.7,K),b(u,[1.5,0,1.68],.6,.47,.46,K),b(u,[-1.5,0,1.4],.3,.3,.3,P);for(let o of[-.24,.24])r(u,[[1.25,o,1.9],[1.25,o*1.1,3.4],[1.25,o*1.15,3.95]],[.15,.15,0],[K,M],6)}),t(0,x,()=>{for(let o of[-.45,.45])b(u,[-.8,o,.3],.75,.22,.3,Y),r(u,[[1.1,o*.8,1],[1.1,o,0]],[.17,.14],Y)})}var Ho=(u,t)=>{let o=t*.07+u*3,h=g(o),e=Math.floor(o)%2===0?1:-1,n=w(h/.45);return{x:e*6*(2*T(0,1,n)-1),hop:Math.abs(Math.sin(t*6))*Math.sin(n*Math.PI)}};var $o=36;function Go(u,t){t(0,a,()=>{u.blob([-.2,0,1.3],.85,1.2,K,.06),u.blob([.3,0,2.7],.72,.66,K,.05),u.box([.85,0,2.55],.25,.6,.5,0,P),u.prism([.85,0,2.75],[1.6,0,2.2],.34,.04,3,M);for(let o of[-.3,.3])u.tri([-.5,0,1],[-.7,o*2,.6],[-3.4,o,-.4],Y,!0)}),t(0,x,()=>{for(let o of[-1,1])u.tri([.6,.7*o,2.1],[-1,.7*o,1.9],[-.2,2*o,2],Y,!0),u.tri([-.2,2*o,2],[-1,.7*o,1.9],[-.9,2.8*o,1.95],`#f4e7a0`,!0)})}var Vo=(u,t)=>{let o=w(g(t*.06+u*3)/.3);return{u:o,angle:f*T(0,1,o)}};var Wo=[.75,1.2,0];var D0=[[.15,2.6,0],[-.05,2,0],[-.6,1.75,0],[-.25,1.2,0],[-.85,.95,0],[-.4,.55,0],[-.55,.2,0],[.55,.2,0]];function Yo(u,t,o){t(o,a,()=>{b(u,[-.05,0,0],.7,.36,.36,fo),b(u,[.68,0,.14],.38,.36,.34,lo);for(let h of[-1,1])u.tri([.72,.06*h,.4],[.6,.34*h,.3],[.62,.36*h,.98],xu,!0),u.tri([1.03,.07*h,.2],[.96,.24*h,.2],[.98,.17*h,.36],mo,!0,!0)}),t(o,x,()=>{for(let h of[-1,1]){let e=([n,s])=>[n,s*h,0];for(let n=0;n+1<D0.length;n++)u.tri(e(Wo),e(D0[n]),e(D0[n+1]),xu,!0)}})}var M0=2;var D=[{roof:33,box:[22,14],low:11,high:27,hall:{along:[-64,12],across:24,z:[8,26]}},{roof:45,box:[16,26],low:12,high:37,hall:{along:[-22,22],across:40,z:[10,36]}}];var jo=9;var p0=7;var S0=[[-6.5,-2.5],[-1.5,3],[3,-3.5],[7,2]];var Xo=4;var dh=(u,t)=>u===`bat`&&(t??0)>=2;var F=u=>u.toFixed(3);var Zo=u=>D[Math.min(D.length-1,Math.max(0,u-2))];function xh(u,t,o){let{roof:h,box:e,low:n,high:s,hall:i}=Zo(u),l=t||1,d=(c,y,m)=>{let A=Math.max(0,Math.min(1,(m-c)/(y-c)));return A*A*(3-2*A)};return{members:4,radius:2.4,cloud:jo,hall:i,at:(c,y,m,A,p)=>{let[v,I]=S0[c%S0.length],S=[v,I,h-.7*l],U=o?.()??null;if(!U)return p.set(S[0]/l,S[1]/l,S[2]/l),!0;let[z,q]=U,mu=q-c*.18,_0=d(0,.6,mu)*(1-d(7-1.8,7,mu)),ro=z*2.3+c*1.9+y*6.2831,co=z*1.7+c*2.7+y*3.1,L0=z*5.3+c*4.1,v0=[(.78*Math.sin(ro)+.22*Math.sin(L0))*e[0],(.78*Math.cos(co)+.22*Math.cos(L0*1.3))*e[1],n+(s-n)*(.5+.5*(.7*Math.sin(z*1.9+c*1.3)+.3*Math.sin(L0*1.7)))];return p.set((S[0]+(v0[0]-S[0])*_0)/l,(S[1]+(v0[1]-S[1])*_0)/l,(S[2]+(v0[2]-S[2])*_0)/l),!0}}}var qo=`
      float hubPx = max(length(hubModel[0].xyz), 1e-3);
      float hubRoom = step(${F(2+.5)}, hubHue);
      float hubRoof = mix(${F(D[0].roof)}, ${F(D[1].roof)}, hubRoom);
      vec2 hubBox = mix(vec2(${D[0].box.map(F).join(`, `)}),
        vec2(${D[1].box.map(F).join(`, `)}), hubRoom);
      vec2 hubSpan = mix(vec2(${F(D[0].low)}, ${F(D[0].high)}),
        vec2(${F(D[1].low)}, ${F(D[1].high)}), hubRoom);
      int hubI = int(hubK + 0.5);
      vec2 hubRoost = vec2(
        vec4(${S0.map(([u])=>F(u)).join(`, `)})[hubI],
        vec4(${S0.map(([,u])=>F(u)).join(`, `)})[hubI]);
      // (scared: how long since, its colony's slot found by its foot; none: hung)
      float hubE = 1.0e4;
      for (int i = 0; i < ${4}; i++) {
        vec4 hubC = uCaveBats[i];
        if (hubC.w > 0.5 && distance(hubC.xy, hubFoot.xy) < 1.5) {
          hubE = mod(uHubTime - hubC.z + 3600.0, 3600.0);
        }
      }
      hubE -= hubK * 0.18;
      float hubF = smoothstep(0.0, 0.6, hubE)
        * (1.0 - smoothstep(${F(7-1.8)}, ${F(7)}, hubE));
      // (its flight: fast wandering loops within the box, never out of it)
      float hubU = uHubTime * 2.3 + hubK * 1.9 + hubSeed * 6.2831;
      float hubV = uHubTime * 1.7 + hubK * 2.7 + hubSeed * 3.1;
      float hubW = uHubTime * 5.3 + hubK * 4.1;
      vec3 hubFly = vec3(
        (0.78 * sin(hubU) + 0.22 * sin(hubW)) * hubBox.x,
        (0.78 * cos(hubV) + 0.22 * cos(hubW * 1.3)) * hubBox.y,
        mix(hubSpan.x, hubSpan.y, 0.5 + 0.5 * (0.7 * sin(uHubTime * 1.9 + hubK * 1.3)
          + 0.3 * sin(hubW * 1.7))));
      vec2 hubGo = vec2(
        (1.79 * cos(hubU) + 1.17 * cos(hubW)) * hubBox.x,
        -(1.33 * sin(hubV) + 1.52 * sin(hubW * 1.3)) * hubBox.y);
      vec3 hubHang = vec3(hubRoost, hubRoof - 0.7 * hubPx);
      vec3 hubAt = mix(hubHang, hubFly, hubF) / hubPx;
      // (hung: its wings folded along it, head down, its feet at the roof)
      vec3 hubFolded = transformed;
      hubFolded.y *= mix(1.0, 0.4, hubIs(1.0));
      hubFolded = hubPitch(hubFolded, -1.5708);
      vec3 hubFlying = hubTurn(hubFlap(transformed, hubIs(1.0),
        0.2 + 0.9 * sin(uHubTime * 22.0 + hubK * 2.0)), atan(hubGo.y, hubGo.x));
      hubP = hubAt + mix(hubFolded, hubFlying, smoothstep(0.05, 0.4, hubF));`;var Jo=(u,t,o,h)=>{let e=o*1.1+u*2.1+t*f,n=o*.8+u*1.3+t*3.7,s=o*2.9+u*4.1;return h.set(Math.sin(e)*13+Math.sin(s)*3,Math.cos(n)*13+Math.cos(s*1.3)*3,14+4*Math.sin(o*1.3+u*.9)+1.5*Math.sin(s*1.7))};function Qo(u,t,o){t(o,a,()=>{L(u,[0,0,1.95],1.2,1.2,1.9,R0,`z`),b(u,[.4,0,1.75],.95,.95,1.5,P),b(u,[.05,0,3.95],.72,.66,.66,R0),r(u,[[.55,0,4.05],[1.5,0,3.9]],[.26,0],T0,4);for(let h of[-.5,.5])u.box([.45,h,0],.9,.5,.2,0,T0)}),t(o,x,()=>{for(let h of[-1,1])au(u,[[.3,1.1*h,3.1],[-.5,1.1*h,3.1],[-.5,1.25*h,1.2],[.3,1.25*h,1.2]],R0)})}var ut=(u,t,o)=>(t>.5?1:-1)*(o*.1-u*.55)+t*f;var Su=`#a07a52`;var K0=`#6e5236`;var yu=`#dcc6a2`;var ot=`#7a5a3e`;var C0=`#4a3a30`;var tt=`#8c857a`;var Pu=`#c8743e`;var k0=`#7a4024`;var gu=`#f0dcb4`;function ht(u,t,o){t(o,a,()=>{L(u,[0,0,1.2],1.75,1.05,1.1,Su),b(u,[.55,0,.75],1.05,.8,.65,yu);for(let h of[-1.1,1.1])for(let e of[-.62,.62])r(u,[[h,e,.8],[h,e,-.05]],[.3,.25],K0)}),t(o,B,()=>{b(u,[2.1,0,1.7],.85,.75,.72,Su),b(u,[2.8,0,1.5],.36,.4,.3,yu),u.box([3.12,0,1.62],.16,.26,.2,0,M);for(let h of[-.45,.45])b(u,[1.95,h,2.3],.16,.12,.18,K0),u.box([2.55,h*.75,1.95],.12,.2,.2,0,M)}),t(o,_,()=>{r(u,[[-1.4,0,1.1],[-2.4,0,.6],[-2.75,0,.45]],[.38,.26,0],K0)})}function et(u,t){t(2,a,()=>{u.blob([0,0,-.7],2.6,1.2,ot,.3),u.box([.2,0,.45],1.6,1.6,.06,0,M)})}var Mu=u=>u.map(t=>t.toFixed(2)).join(`, `);var nt=[-1.4,0,.3];var su=[-2.4,2.6];var Zu=7;var bt=(u,t)=>{let o=g(t*.05+u*3),h=T(.42,.5,o)*(1-T(.88,.96,o)),e=T(.5,.54,o)*(1-T(.62,.68,o))*4.2+T(.62,.68,o)*(1-T(.8,.85,o))*1.6;return{c:o,x:Zu*(1-h),down:e,out:e<3}};function st(u,t){t(0,a,()=>{u.blob([0,0,1.3],1.15,.95,C0,.08),u.blob([1.15,0,1.95],.6,.55,C0,.06),u.box([.95,0,1.15],.5,.9,.9,0,P),u.prism([1.6,0,1.95],[2.2,0,1.85],.18,.03,3,M),u.box([1.45,.3,2.1],.12,.12,.12,0,P),u.box([1.45,-.3,2.1],.12,.12,.12,0,P),u.tri([-.9,0,1.5],[-1.9,-.35,1.9],[-1.9,.35,1.9],C0,!0);for(let o of[-.3,.3])u.prism([0,o,.6],[.1,o,-.1],.08,.08,3,M)}),t(0,x,()=>{for(let o of[-1,1])u.tri([.6,.5*o,1.6],[-.8,.5*o,1.5],[-.3,2.2*o,1.6],C,!0)}),t(1,a,()=>{u.blob([0,0,-.7],1.7,.75,tt,.25)})}var rt=(u,t)=>w((g(t*.07+u*5)-.7)/.18);function ct(u,t){t(0,a,()=>{u.prism([-1.8,0,0],[1.6,0,.1],.75,.6,5,Pu),u.blob([2,0,.3],.6,.55,k0,.06),u.prism([2.5,0,.25],[3,0,-.1],.2,.03,3,M),u.box([1.2,0,-.65],1.2,.8,.4,0,gu),u.box([2.3,.4,.45],.12,.12,.12,0,A0),u.box([2.3,-.4,.45],.12,.12,.12,0,A0)}),t(0,_,()=>{u.tri([-1.6,0,.1],[-4.4,-1.4,0],[-4.4,1.4,0],k0,!0)}),t(0,x,()=>{for(let o of[-1,1])u.tri([1,.5*o,.2],[-1,.5*o,.1],[.2,3.8*o,.4],Pu,!0),u.tri([.2,3.8*o,.4],[-1,.5*o,.1],[-1.6,4*o,.3],k0,!0),u.tri([.2,3.8*o,.4],[-1.6,4*o,.3],[-1.4,6.8*o,.5],gu,!0)})}var ru=.7;var t0={radius:46,z:70,speed:.34};var it=(u,t,o)=>{let e=(u>.5?1:-1)*t*t0.speed+u*f,n=t0.radius+6*Math.sin(t*.13+u*9);return o.set(Math.cos(e)*n,Math.sin(e)*n,t0.z+6*Math.sin(t*.21+u*4))};var U0=`#5a4434`;var c0=`#3b2c22`;var at=`#d9ccb6`;var z0=`#a3a3a8`;var H0=`#616066`;var _u=`#6e4c30`;var $0=`#43301f`;var ft=`#d0a456`;function lt(u,t,o){t(o,a,()=>{for(let h of[-2.1,2])for(let e of[-.8,.8])r(u,[[h,e,2.6],[h,e,-1.3]],[.45,.36],c0);L(u,[0,0,4.2],3.4,1.55,1.7,U0),b(u,[0,0,2.6],3.1,1.75,1.3,c0),b(u,[1.4,0,5.8],1.5,1.2,1,U0)}),t(o,B,()=>{b(u,[3.9,0,3.6],1.15,.9,1,U0),b(u,[4.85,0,3.25],.6,.65,.55,at);for(let h of[-1,1])r(u,[[3.8,.5*h,4.2],[3.6,1.8*h,4.9],[4,2.2*h,6.2]],[.28,.2,0],B0,4)}),t(o,_,()=>{r(u,[[-3,0,4.3],[-3.75,0,2.2]],[.22,.25],c0,4),b(u,[-3.8,0,1.8],.45,.45,.75,c0)})}var G0=(u,t)=>({x:(u-.5)*9,y:(u===1?2.2:-2.2)+Math.sin(t*31+u)*.5,heading:(g(t*5.1+u*.43)>.5?0:Math.PI)+(g(t*11.3+u*.67)-.5)*.6});function mt(u,t,o){t(o,a,()=>{L(u,[0,0,2],2.4,.8,.85,z0),b(u,[1.7,0,1.95],.9,.85,1.05,P),b(u,[-.4,0,2.5],1.8,.62,.4,H0)}),t(o,B,()=>{b(u,[3,0,3.1],.85,.68,.68,z0),r(u,[[3.4,0,3.05],[4.55,0,2.95],[4.95,0,2.9]],[.46,.24,0],P),b(u,[4.75,0,3],.22,.2,.17,M);for(let h of[-.4,.4])u.tri([2.6,h,3.6],[3.2,h,3.6],[2.8,h*1.2,4.6],H0,!0)}),t(o,x,()=>{for(let h of[-1.5,1.6])for(let e of[-.42,.42])r(u,[[h,e,2],[h,e,-.3]],[.24,.18],H0)}),t(o,_,()=>{r(u,[[-2,0,2.4],[-4,0,1.6],[-4.8,0,1.3]],[.35,.58,0],z0)})}var j={radius:10,speed:.16,gap:.5};var dt=(u,t,o)=>{let h=t>.5?1:-1,e=o*j.speed+t*f;return h*(e+.6*Math.sin(e)-u*j.gap)};function xt(u,t){t(0,a,()=>{u.prism([-2.4,0,0],[2,0,.1],1,.75,5,_u),u.blob([2.5,0,.35],.8,.7,ft,.06),u.prism([3.1,0,.3],[3.8,0,-.2],.28,.04,3,T0),u.box([2.9,.5,.55],.14,.14,.14,0,M),u.box([2.9,-.5,.55],.14,.14,.14,0,M)}),t(0,_,()=>{u.tri([-2.2,0,.1],[-5.6,-1.8,0],[-5.6,1.8,0],$0,!0)}),t(0,x,()=>{for(let o of[-1,1]){u.tri([1.4,.7*o,.2],[-1.6,.7*o,.1],[.6,5*o,.5],_u,!0),u.tri([.6,5*o,.5],[-1.6,.7*o,.1],[-2,5.4*o,.4],$0,!0);for(let[h,e]of[[.2,8.6],[-.8,9.4],[-1.8,9]])u.tri([h+.6,5*o,.5],[h-.5,5.2*o,.45],[h,e*o,.7],$0,!0)}})}var cu=.5;var h0={radius:60,z:95,speed:.2};var Bt=(u,t,o)=>{let e=(u>.5?1:-1)*t*h0.speed+u*f,n=h0.radius+8*Math.sin(t*.09+u*9);return o.set(Math.cos(e)*n,Math.sin(e)*n,h0.z+8*Math.sin(t*.15+u*4))};var Lu=`#e8e4dc`;var V0=`#6d737c`;var Tt=`#e2793a`;var At=`#2c3f74`;var pt=`#7ff4ff`;var St=`#ff6a3a`;var W0=`#e2bd8a`;var vu=`#f6e8cc`;var Y0=`#8a6a48`;function yt(u,t){t(0,a,()=>{u.box([0,0,.9],3.2,2,1.1,0,Lu),u.box([0,0,2],3.6,2.6,.2,0,At),u.box([1.65,0,1],.2,1.4,.7,0,Tt);for(let o of[-1.25,0,1.25])for(let h of[-1,1])u.prism([o,h*1.05,.55],[o,h*1.5,.55],.55,.55,6,V0)}),t(0,B,()=>{u.prism([1.1,0,2.1],[1.1,0,3.6],.18,.15,4,V0),u.box([1.25,0,3.6],1,1.4,.7,0,Lu);for(let o of[-1,1])u.tri([1.76,o*.15,3.75],[1.76,o*.55,3.75],[1.76,o*.35,4.15],pt,!0,!0)}),t(0,_,()=>{u.prism([-1.3,.7,2.2],[-1.6,.8,4.4],.06,.04,3,V0),u.blob([-1.6,.8,4.5],.16,.16,St,.05,!0)})}var Q=[10,5];var Pt=(u,t)=>{let o=u>.5?1:-1,h=t*.12+u*f;return o*(h+.95*Math.sin(h))};function gt(u,t){t(0,a,()=>{b(u,[0,0,1.5],.95,.95,.85,W0),b(u,[.35,0,1.15],.5,.55,.4,vu)}),t(0,B,()=>{b(u,[1,0,2.1],.55,.55,.5,W0),r(u,[[1.42,0,2.08],[1.66,0,2.05]],[.16,0],Y0,6);for(let o of[-1,1])u.tri([.85,o*.2,2.45],[.65,o*.45,2.4],[.65,o*.5,3.5],vu,!0),u.tri([1.38,o*.33,2.2],[1.38,o*.33,2.38],[1.42,o*.22,2.3],M,!0)}),t(0,x,()=>{for(let o of[-1,1])r(u,[[-.2,o*.4,1.3],[.05,o*.5,.1]],[.2,.1],W0,6),b(u,[.3,o*.5,.08],.42,.13,.09,Y0)}),t(0,_,()=>{r(u,[[-.7,0,1.3],[-2.1,0,1.55],[-3.4,0,1.7]],[.12,.08,.06],Y0,6),b(u,[-3.6,0,1.75],.35,.3,.3,P)})}var qu=8;var Mt=(u,t)=>{let o=g(t*.08+u*3),h=qu*T(0,.25,o)*(1-T(.5,.75,o)),e=(o<.25?1:0)+(o>.5&&o<.75?1:0);return{x:h,z:Math.abs(Math.sin(t*9))*1.2*e}};var j0=`#a8998a`;var _t=`#e98c86`;function Lt(u,t,o){t(o,a,()=>{L(u,[.2,0,1.5],1.3,1.15,1.45,j0,`z`)}),t(o,B,()=>{b(u,[.45,0,3.45],.9,.88,.78,j0),b(u,[1.1,0,3.4],.38,.55,.5,_t)}),t(o,x,()=>{for(let h of[-1,1])r(u,[[.5,.95*h,2.5],[1.5,.85*h,1.1],[1.6,.8*h,.8]],[.32,.27,0],j0)})}var fu=.8;var e0=.65;var Ju=10.5/fu;var Qu=3.05/fu;var uo=2.8/fu-3*e0;var vt=(u,t,o)=>u===0?{x:4,y:-2.5,z:uo+.15*Math.sin(o*1.1+t*5),heading:g(t*3.7)*f}:{x:Ju+(u===2?1.2:-.6),y:u===2?.3:0,z:Qu,heading:Math.PI};var It=`#9a7450`;var Iu=`#5e4630`;var Ft=`#3f6fc8`;var Et=`#e8a33a`;var Nt=`#e4c45a`;function Rt(u,t,o){let h=o===0?1:oo,e=o===0?It:Nt;t(o,a,()=>{if(u.blob([0,0,.55*h],1.75*h,.85*h,e,.08),u.tri([-1.3*h,-.5*h,.9*h],[-1.3*h,.5*h,.9*h],[-2.3*h,0,1.5*h],o===0?Iu:e,!0),o===0)for(let n of[-1,1])u.box([-.3,n*1.05,.75],1.4,.2,.45,0,Ft)}),t(o,B,()=>{u.prism([1.1*h,0,.9*h],[1.45*h,0,1.75*h],.42*h,.38*h,5,e),u.blob([1.55*h,0,2*h],.6*h,.52*h,o===0?Iu:e,.05),u.box([2.25*h,0,1.78*h],.9*h,.5*h,.25*h,0,Et);for(let n of[-.42,.42])u.box([1.75*h,n*h,2.1*h],.18,.12,.18,0,M)})}var oo=.55;var X={radius:7,speed:.12,gap:.32};var Ot=(u,t,o)=>(t>.5?1:-1)*(o*X.speed+t*f-u*X.gap);var R={pigeon:.6,salamander:.75,snail:.5,scorpion:1.6,lizard:1.3,crocodile:.65};var wt=`#b4b8c4`;var Fu=`#646a7a`;var Dt=`#8e94a2`;var Kt=`#d97a68`;var i0=`#2c2826`;var X0=`#f4b41e`;var a0=`#ff8a26`;var Z0=`#cfc4aa`;var Ct=`#8f846c`;var kt=`#ecc486`;var Ut=`#b07c44`;function zt(u,t,o){t(o,a,()=>{u.blob([0,0,.95],.85,.55,wt,.08),au(u,[[-.6,-.25,1.05],[-.6,.25,1.05],[-1.5,.42,.95],[-1.5,-.42,.95]],Fu);for(let h of[-.25,.25])u.tri([0,h,.5],[.3,h,.5],[.15,h,0],Kt,!0)}),t(o,B,()=>{u.box([.78,0,1.2],.48,.42,.55,0,Fu),u.tri([1.02,-.08,1.58],[1.02,.08,1.58],[1.32,0,1.48],P,!0)}),t(o,x,()=>{for(let h of[-1,1])u.tri([.45,h*.3,1.25],[-.75,h*.3,1.2],[-.3,h*1.5,1.25],Dt,!0)})}var to=.04;var V=.19;var W={ground:2.2,air:6,z:5};var q0=(u,t,o,h)=>{let e=g(o*to+t*3),n=T(0,.03,e)*(1-T(V-.04,V,e)),s=t>.5?1:-1,i=u*2.094+t*f+s*T(0,V,e)*f,l=W.ground+(W.air-W.ground)*n,d=T(0,V,e)*f;return h.set(Math.cos(i)*l+(1-n)*.5*Math.sin(o*.23+u*2+t*7),Math.sin(i)*l+(1-n)*.5*Math.cos(o*.19+u*3),1+R.pigeon+n*(W.z+Math.sin(d+u))),n};function Ht(u,t){let o={x:0,z:.36,rx:1.15,ry:.42,rz:.25},h=(e,n)=>o.z+o.rz*Math.sqrt(Math.max(0,1-(e/o.rx)**2-(n/o.ry)**2))+.02;t(0,a,()=>{L(u,[o.x,0,o.z],o.rx,o.ry,o.rz,i0),b(u,[0,0,.38],1.08,.44,.07,a0,a0,!0);for(let[e,n,s]of[[.7,.16,0],[.15,-.15,1],[-.55,.13,0],[.5,-.18,0],[-.1,.18,1],[-.75,-.13,1],[.9,-.02,1],[-.35,-.02,0]]){let i=h(e,n);u.tri([e-.24,n-.11,i],[e+.24,n-.1,i],[e,n+.14,i],s?a0:X0,!0,!0)}}),t(0,B,()=>{b(u,[1.5,0,.36],.48,.36,.2,i0);for(let e of[-1,1])u.tri([1.25,e*.1,.54],[1.5,e*.1,.55],[1.32,e*.27,.5],X0,!0,!0)}),t(0,x,()=>{for(let e of[-.65,.65])for(let n of[-1,1])r(u,[[e,.25*n,.35],[e+.25,1.05*n,0]],[.14,.1],i0,6)}),t(0,_,()=>{r(u,[[-1,0,.38],[-2.1,0,.27],[-3.2,0,.12]],[.27,.16,0],i0);for(let[e,n,s,i,l]of[[-1.3,-1.9,.63,.5,X0],[-2.15,-2.6,.44,.33,a0]])u.tri([e,-.12,s],[e,.12,s],[n,0,i],l,!0,!0)})}var u0=[5,3];var ho=.06;var $t=(u,t)=>{let o=t*ho+u*f;return(u>.5?1:-1)*(o+.9*Math.sin(o))};function Gt(u,t){t(0,a,()=>{L(u,[-.2,0,.32],1.8,.48,.3,Z0)}),t(0,_,()=>{b(u,[-.2,0,1.45],1.25,1.2,1.2,kt);for(let o of[-1,1])b(u,[-.25,o*.98,1.5],.62,.26,.62,Ut)}),t(0,B,()=>{r(u,[[1.1,0,.35],[1.6,0,.6],[1.95,0,.98]],[.38,.36,.3],Z0),b(u,[1.95,0,1],.32,.32,.25,Z0)}),t(0,x,()=>{for(let o of[-1,1])r(u,[[1.9,o*.12,.95],[2.3,o*.45,1.85]],[.08,.06],Ct,6),b(u,[2.3,o*.45,1.88],.15,.15,.15,M)})}var y0=3;var eo=.025;var f0=`#3e5257`;var n0=`#2c3b40`;var J0=`#5f8a4a`;var Eu=`#3f6436`;var Nu=`#e8e0cc`;var Ru=`#ff4fd8`;var Q0=`#2ee6d6`;var Vt=`#c8ff5a`;var Wt=4;function b0(u,t,o,h,e){let n=[t[0],t[1],t[2]+o];u.prism(t,n,h*.28,h*.22,4,Nu);let s=7,i=[n[0],n[1],n[2]+h*.75],l=[n[0],n[1],n[2]-h*.05];for(let d=0;d<s;d++){let c=d/s*f,y=(d+1)/s,m=[n[0]+Math.cos(c)*h,n[1]+Math.sin(c)*h,n[2]-h*.15],A=[n[0]+Math.cos(y*f)*h,n[1]+Math.sin(y*f)*h,n[2]-h*.15];u.tri(i,m,A,e,!0,!0),u.tri(l,A,m,Nu,!0,!0)}}function Yt(u,t){for(let[o,h]of[[1,x],[-1,Wt]])t(0,h,()=>{u.prism([0,o*1.3,5.6],[.2,o*1.5,2.2],1.05,.85,5,n0),u.prism([.2,o*1.5,2.2],[0,o*1.6,-.4],.85,1,5,f0);for(let[e,n]of[[2,1.9],[-1.4,2.4],[.6,3]])u.prism([0,o*1.6,.5],[e,o*n,-.5],.45,.12,3,n0)});t(0,a,()=>{u.prism([0,0,4.2],[0,0,9],2.3,2,7,f0),u.prism([0,0,9],[.2,0,13.4],2,1.6,7,n0),u.box([1.85,0,10.9],.6,2.8,.5,0,Eu),u.box([1.95,0,8.3],.4,1.4,.35,0,M),u.blob([1.6,0,7.2],1,1.3,J0);for(let o of[-.7,.7])au(u,[[2.15,o-.3,10.3],[2.15,o,10],[2.15,o+.3,10.3],[2.15,o,10.6]],Vt,!0);b0(u,[.2,1.9,12.3],.9,1.1,Q0),b0(u,[-.2,-1.8,12.2],.7,.9,Ru),b0(u,[.6,-1.6,12.1],.5,.6,Q0)}),t(0,B,()=>{u.blob([0,0,14.6],3.2,2.6,J0),u.blob([-.8,1.2,15.9],2.2,1.8,Eu),b0(u,[.3,-.5,16.2],2,2.2,Ru),b0(u,[-1.3,1.8,17.2],.8,1.2,Q0)}),t(0,_,()=>{for(let o of[1,-1]){let h=[.6,o*4.2,10.4],e=[1.4,o*5.2,7.6];u.prism([0,o*1.8,11.8],h,.6,.45,5,f0),u.prism(h,e,.45,.3,4,n0);for(let[n,s,i]of[[1.9,5.6,6.6],[2.2,5,6.8],[1.4,5.9,7]])u.prism(e,[n,o*s,i],.2,.06,3,n0);u.prism(h,[.2,o*5.4,13],.3,.08,3,f0),u.blob([.2,o*5.4,13.2],.8,.7,J0)}})}var Z=60;var P0=4;var g0=.11;var iu=75;var no=7;var bo=f*30/(4*Z);var lu=2*(iu+no);var k=iu/(iu+no);var so=(u,t)=>{let o=g(t/lu+u),h=o>=.5?1:0,e=g(o*2),n=w(e/k),s=w((e-k)/(1-k)),i=(2*h-1)*Z*Math.cos(Math.PI*n),l=i*g0+u*f;return{x:i,y:P0*Math.sin(l),heading:h*Math.PI+Math.atan(P0*g0*Math.cos(l))+Math.PI*T(0,1,s)}};var Ou=`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * 0.28 + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.85 * sin(hubU));
      float hubPace = 0.5 + 0.46 * cos(hubU);
      vec3 hubB = transformed;
      hubB.x += hubIs(1.0) * sin(hubT * 9.0 + transformed.y * 3.0 + transformed.x)
        * 0.45 * hubPace * (1.5 - transformed.z);
      hubB.y += hubIs(3.0) * sin(hubT * 2.2 + hubSeed * 7.0) * 0.22 * (-2.1 - hubB.x);
      hubB.z += abs(sin(hubT * 9.0)) * 0.14 * hubPace;
      hubP = hubTurn(hubB, atan(hubDir * 3.0 * cos(hubA), -hubDir * 8.0 * sin(hubA)))
        + vec3(cos(hubA) * 8.0, sin(hubA) * 3.0, 0.0);`;var wu=`
      float hubG = sin(hubT * 0.3 + hubK * 2.3 + hubSeed * 6.2831);
      float hubDown = smoothstep(0.1, 0.7, hubG);
      vec3 hubNeck = vec3(1.0, 0.0, 4.3);
      vec3 hubB = mix(transformed, hubPitch(transformed - hubNeck,
        -2.3 * hubDown + 0.05 * sin(hubT * 4.0 + hubK) * hubDown) + hubNeck, hubIs(2.0));
      float hubOne = hubIs(1.0) * (1.0 - step(0.5, abs(hubK - 1.0)));
      hubB.z = mix(hubB.z, max(hubB.z, 2.9), hubOne);
      float hubA = hubK * 2.094 + hubSeed * 6.2831;
      hubP = hubTurn(hubB, hubSeed * 12.0 + hubK * 2.3)
        + vec3(cos(hubA) * 4.5, sin(hubA) * 4.5, 0.0);`;var uu=`
      float hubG = sin(hubT * 0.18 + hubK * 2.6 + hubSeed * 6.2831);
      float hubDown = smoothstep(-0.3, 0.4, hubG);
      float hubLook = (1.0 - hubDown) * sin(hubT * 0.7 + hubK * 1.9) * 0.45;
      float hubNod = -0.75 * hubDown + 0.06 * sin(hubT * 2.6 + hubK) * hubDown;
      vec3 hubNeck = vec3(3.0, 0.0, 4.4);
      vec3 hubB = mix(transformed,
        hubTurn(hubPitch(transformed - hubNeck, hubNod), hubLook) + hubNeck, hubIs(2.0));
      hubB.y += hubIs(3.0) * sin(hubT * 1.7 + hubK * 3.0) * 0.3 * (4.0 - hubB.z);
      float hubHead = (fract(hubSeed * 5.1 + hubK * 0.43) > 0.5 ? 0.0 : 3.1416)
        + (fract(hubSeed * 11.3 + hubK * 0.67) - 0.5) * 0.6;
      hubP = hubTurn(hubB, hubHead) + vec3((hubK - 0.5) * 9.0,
        mix(-2.2, 2.2, step(0.5, hubK)) + sin(hubSeed * 31.0 + hubK) * 0.5, 0.0);`;var ou=`
      float hubC = fract(hubT * ${to.toFixed(2)} + hubSeed * 3.0);
      float hubFly = smoothstep(0.0, 0.03, hubC)
        * (1.0 - smoothstep(${(V-.04).toFixed(2)}, ${V.toFixed(2)}, hubC));
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubLoop = smoothstep(0.0, ${V.toFixed(2)}, hubC) * 6.2831;
      float hubA = hubK * 2.094 + hubSeed * 6.2831 + hubDir * hubLoop;
      float hubR = mix(${W.ground.toFixed(1)}, ${W.air.toFixed(1)}, hubFly);
      vec2 hubAt = vec2(cos(hubA), sin(hubA)) * hubR + (1.0 - hubFly) * 0.5
        * vec2(sin(hubT * 0.23 + hubK * 2.0 + hubSeed * 7.0), cos(hubT * 0.19 + hubK * 3.0));
      float hubHead = mix(hubK * 3.56 + hubSeed * 10.7 + 0.6 * sin(hubT * 0.17 + hubK * 2.3),
        hubA + hubDir * 1.5708, hubFly);
      float hubPeck = (1.0 - hubFly)
        * pow(max(0.0, sin(hubT * 2.6 + hubK * 2.1 + hubSeed * 9.0)), 6.0);
      vec3 hubB = transformed;
      vec3 hubNeck = vec3(0.6, 0.0, 1.1);
      hubB = mix(hubB, hubPitch(hubB - hubNeck, -1.1 * hubPeck) + hubNeck, hubIs(2.0));
      hubB.y *= mix(1.0, mix(0.28, 1.0, hubFly), hubIs(1.0));
      hubB = hubFlap(hubB - vec3(0.0, 0.0, 1.2), hubIs(1.0),
        hubFly * 0.9 * sin(hubT * 22.0 + hubK)) + vec3(0.0, 0.0, 1.2);
      hubP = hubTurn(hubB, hubHead) + vec3(hubAt,
        ${R.pigeon.toFixed(2)} + hubFly * (${W.z.toFixed(1)} + sin(hubLoop + hubK)));`;var l0=`#c95a2c`;var tu=`#43271c`;var Du=`#f3e9dc`;var hu=`#8f3b1d`;function jt(u,t){t(0,a,()=>{L(u,[0,0,2.2],2.05,.85,.8,l0),b(u,[.2,0,1.5],1.6,.86,.48,tu),b(u,[2.3,0,2.95],.8,.95,.72,l0),b(u,[2.95,0,2.4],.45,.62,.38,Du),r(u,[[3.32,0,2.38],[3.52,0,2.34]],[.16,0],tu,6);for(let o of[-1,1])u.tri([2.05,o*.9,2.9],[2.65,o*.9,2.9],[2.3,o*1.12,3.65],Du,!0)}),t(0,x,()=>{for(let o of[-1.3,1.3])for(let h of[-.38,.38])r(u,[[o,h,1.9],[o,h,-.3]],[.28,.22],tu)}),t(0,_,()=>{r(u,[[-1.6,0,2],[-2.75,0,2.06],[-3.6,0,2.22],[-4.45,0,2.38],[-5.2,0,2.5],[-5.6,0,2.55]],[.5,.66,.66,.62,.42,0],[l0,hu,l0,hu,hu],7)})}var Ku=`#f4f3ee`;var m0=`#2b2b30`;var Xt=`#d8302c`;var Cu=`#4a4a50`;var Zt=`#a8a47e`;function qt(u,t,o){t(o,a,()=>{u.prism([0,-.35,-1.6],[0,-.35,3.3],.12,.14,3,Cu),u.blob([-.2,0,4],1.5,1,Ku,.1),u.tri([-1.2,-.55,4.5],[-1.2,.55,4.5],[-2.8,0,3.5],m0,!0)}),t(o,x,()=>{u.prism([0,.35,-1.6],[0,.35,3.3],.12,.14,3,Cu)}),t(o,B,()=>{u.prism([1,0,4.3],[1.9,0,6.6],.3,.22,4,m0),u.prism([1.9,0,6.6],[1.7,0,8.1],.22,.2,4,m0),u.box([2.05,0,7.95],.95,.55,.6,0,Ku),u.box([1.95,0,8.28],.55,.4,.12,0,Xt),u.prism([2.5,0,7.95],[3.5,0,7.6],.14,.05,3,Zt,m0)})}var ku=`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * 0.045 + hubSeed * 6.2831;
      vec3 hubB = transformed;
      hubB.x += hubIs(1.0) * sin(hubT * 1.5 + sign(hubB.y) * 1.5708 + hubB.x) * 0.4
        + hubIs(2.0) * 0.35 * sin(hubT * 0.4 + hubSeed * 4.0);
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * 4.0, sin(hubA) * 4.0,
        abs(sin(hubT * 1.5)) * 0.08);`;var Uu=`
      float hubL = hubT * 0.09 + hubSeed * 3.0;
      float hubS = clamp(fract(hubL) / 0.12, 0.0, 1.0);
      float hubHop = abs(sin(hubS * 6.2831)) * step(hubS, 0.999);
      float hubLook = sin(hubT * 0.5 + hubSeed * 8.0);
      vec3 hubNeck = vec3(2.0, 0.0, 4.2);
      vec3 hubB = mix(transformed, hubTurn(hubPitch(transformed - hubNeck,
        -0.6 * smoothstep(0.3, 0.9, hubLook)), 0.5 * sin(hubT * 0.7 + hubSeed * 5.0)) + hubNeck,
        hubIs(2.0));
      hubP = hubTurn(hubPitch(hubB, hubHop * 0.18),
        (floor(hubL) + smoothstep(0.0, 1.0, hubS)) * 3.1416) + vec3(0.0, 0.0, hubHop * 2.2);`;var eu=`#e39a3a`;var zu=`#a86a2c`;var Jt=`#9fd3e6`;var Qt=`#3c2a20`;function uh(u,t,o){t(o,a,()=>{for(let h of[-1.3,1.5])for(let e of[-.6,.6])r(u,[[h,e,2.4],[h+.2,e,-.6]],[.42,.3],eu,5);b(u,[0,0,3.1],2.2,1.25,1.3,eu,zu)}),t(o,B,()=>{b(u,[3.1,0,4.4],1.05,1,1,eu),b(u,[3.85,0,4.25],.4,.62,.55,Jt),u.box([4.2,0,4.45],.2,.3,.18,0,Qt)}),t(o,_,()=>{r(u,[[-2,0,3.4],[-3.1,0,2.6],[-3.5,0,1],[-3.2,0,.2]],[.32,.28,.22,0],zu,4)})}var Hu=`#8a7a68`;var d0=`#5d5246`;var oh=`#d8cdb8`;var th=`#2c2622`;function hh(u,t){t(0,a,()=>{for(let o of[-1.5,1.5])for(let h of[-.6,.6])r(u,[[o,h,2.4],[o,h,-1.2]],[.38,.3],d0,5);b(u,[0,0,3.1],2.5,1.15,1.2,Hu,d0),b(u,[-2.4,0,3.6],.35,.3,.4,d0)}),t(0,B,()=>{b(u,[2.6,0,4.6],.9,.7,.95,Hu),b(u,[3.4,0,4.4],.55,.45,.45,oh);for(let o of[-1,1])u.prism([2.4,.3*o,5.4],[1.9,.35*o,6.6],.18,.04,3,th),u.tri([2.2,.6*o,5.3],[2.1,1.1*o,5.6],[2.4,.7*o,5.6],d0,!0)})}var J=`#26242a`;var eh=`#f3f1ea`;var nh=`#d9d6d0`;var $u=`#ec6a2a`;var bh=`#f2c23a`;function sh(u,t,o){t(o,a,()=>{b(u,[0,0,.95],.8,.6,.62,eh,J),b(u,[-.25,0,1.05],.75,.5,.5,J),u.tri([-.7,-.2,1.05],[-.7,.2,1.05],[-1.3,0,1],J,!0);for(let h of[-.22,.22])u.tri([0,h,.5],[.35,h,.5],[.15,h,0],$u,!0)}),t(o,B,()=>{b(u,[.72,0,1.45],.36,.32,.34,J,J),b(u,[.86,0,1.4],.24,.34,.22,nh),u.tri([1.02,-.1,1.56],[1.02,.1,1.56],[1.42,0,1.36],$u,!0),u.tri([1.02,-.1,1.24],[1.02,.1,1.24],[1.42,0,1.36],bh,!0)}),t(o,x,()=>{for(let h of[-1,1])u.tri([.4,h*.3,1.25],[-.7,h*.3,1.2],[-.3,h*1.4,1.25],J,!0)})}var Gu=`#7d828a`;var nu=`#5f646c`;var Vu=`#b9b8b0`;var bu=`#3d4046`;function rh(u,t){t(0,a,()=>{b(u,[-.2,0,.95],2.9,1.15,.95,Vu,nu),b(u,[-.4,0,1.25],2.4,.95,.7,Gu,nu);for(let o of[-1,1])u.tri([-2.8,.15*o,.7],[-4.1,.9*o,.35],[-3.9,.1*o,.25],bu,!0)}),t(0,B,()=>{b(u,[2.7,0,1.55],.85,.75,.72,Gu,nu),b(u,[3.45,0,1.4],.4,.4,.32,Vu),u.box([3.8,0,1.38],.16,.22,.16,0,bu)}),t(0,x,()=>{for(let o of[-1,1])u.tri([1.2,.9*o,.7],[1,2*o,.15],[.2,1.4*o,.2],bu,!0)})}var Wu=`#4a3a2e`;var Yu=`#2f241d`;var ju=`#b59e80`;var ch=`#d8cbb4`;var ih=`#e3d6bc`;function ah(u,t,o){t(o,a,()=>{for(let h of[-1.8,1.7])for(let e of[-.7,.7])r(u,[[h,e,1.6],[h,e,-1.2]],[.42,.36],ch,5);b(u,[0,0,3.5],3.2,1.6,1.6,Wu),b(u,[0,0,2.2],3,1.75,1.2,Yu),b(u,[.6,0,4.7],1.7,1.1,.7,ju)}),t(o,B,()=>{b(u,[3.7,0,3.2],1.1,.85,1,Wu),b(u,[4.6,0,2.8],.55,.6,.5,ju);for(let h of[-1,1])r(u,[[3.4,.2*h,4.15],[3.6,1*h,3.6],[3.9,1.35*h,2.8],[4.4,1.6*h,3.4]],[.42,.34,.22,0],ih,4)}),t(o,_,()=>{b(u,[-3.1,0,3.6],.45,.4,.6,Yu)})}var x0=`#f3f1ea`;var fh=`#9a7a54`;var lh=`#d8392e`;var Xu=`#3a3430`;function mh(u,t,o){t(o,a,()=>{b(u,[0,0,.95],.95,.65,.6,x0,fh),u.tri([-.7,-.25,1.05],[-.7,.25,1.05],[-1.4,0,1.15],Xu,!0);for(let h of[-.25,.25])u.tri([0,h,.5],[.3,h,.5],[.15,h,0],x0,!0)}),t(o,B,()=>{b(u,[.82,0,1.38],.34,.3,.32,x0),u.box([.9,0,1.6],.22,.42,.08,0,lh),u.tri([1.1,-.07,1.36],[1.1,.07,1.36],[1.3,0,1.3],Xu,!0)}),t(o,x,()=>{for(let h of[-1,1])u.tri([.45,h*.3,1.25],[-.75,h*.3,1.2],[-.3,h*1.5,1.25],x0,!0)})}var Bh=(u,t)=>{let o=g(t/lu+u),h=o>=.5?1:0,e=g(o*2),n=w(e/k),s=w((e-k)/(1-k)),{x:i,y:l}=so(u,t);return{x:i,y:l,phase:(h*2*Z+Z*(1-Math.cos(Math.PI*n)))*bo+f*s,moving:Math.max(w(Math.sin(Math.PI*n)*2.5),.6*Math.sin(Math.PI*s))}};var Th={squirrel:{reach:16,rides:`oak`,range:.35,build:Ao,motion:`
      float hubC = fract(hubT * 0.05 + hubSeed);
      float hubZ = 1.5 + 9.0 * (smoothstep(0.0, 0.35, hubC) - smoothstep(0.5, 0.85, hubC));
      float hubA = hubSeed * 6.2831 + hubZ * 0.5;
      float hubFlip = 3.1416 * (smoothstep(0.37, 0.47, hubC) - smoothstep(0.87, 0.97, hubC));
      float hubGo = step(hubC, 0.35) + step(0.5, hubC) * step(hubC, 0.85);
      vec3 hubB = transformed * hubSize;
      hubB.y += hubIs(3.0) * sin(hubT * 5.0 + hubSeed * 9.0) * 0.25 * hubB.z;
      hubB.x += hubGo * sin(hubT * 12.0) * 0.12;
      float hubCf = cos(hubFlip);
      float hubSf = sin(hubFlip);
      // (on the bark: its length along the trunk, its back out of it)
      hubP = hubTurn(vec3(hubB.z + (2.4 - 0.05 * hubZ) * 0.92,
        hubB.x * hubSf + hubB.y * hubCf, hubB.x * hubCf - hubB.y * hubSf), hubA)
        + vec3(0.0, 0.0, hubZ);`,tints:[[1,.55,.3],[.72,.72,.76],[.6,.38,.26]]},monkey:{reach:32,rides:`jungletree`,build:(u,t)=>{Bu(u,t,0),Bu(u,t,1)},motion:`
      float hubC = fract(hubT * 0.04 + hubSeed);
      float hubUp = smoothstep(0.05, 0.4, hubC) - smoothstep(0.55, 0.9, hubC);
      float hubZ = 9.0 + 9.0 * hubUp;
      float hubGo = step(0.05, hubC) * step(hubC, 0.4) + step(0.55, hubC) * step(hubC, 0.9);
      vec3 hubB = transformed;
      hubB.y += hubIs(3.0) * sin(hubT * 2.5 + hubK * 2.0) * 0.3 * (-hubB.z - 4.0);
      hubB *= hubSize;
      vec3 hubClimb = hubTurn(hubB + vec3(3.0 - hubZ / 26.0 + 0.95 * hubSize, 0.0, 0.0),
        hubSeed * 6.2831 + 2.0)
        + vec3(0.0, 0.0, hubZ + hubGo * abs(sin(hubT * 5.0)) * 0.35);
      float hubS = 0.55 * sin(hubT * 2.4 + hubSeed * 6.2831);
      vec3 hubSwing = hubTurn(hubPitch(hubB + vec3(0.9 * hubSize, 0.0, 0.0), hubS), 1.2)
        + vec3(7.0, 3.0, 21.0);
      hubP = mix(hubClimb, hubSwing, step(0.5, hubK));`,tints:[[.62,.42,.28],[.95,.7,.36],[.5,.5,.54]]},crocodile:{reach:16,build:go,motion:`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * 0.05 + hubSeed * 6.2831;
      float hubJ = fract(hubT * 0.06 + hubSeed * 3.0);
      float hubOpen = 0.6 * smoothstep(0.7, 0.8, hubJ) * (1.0 - smoothstep(0.93, 1.0, hubJ));
      vec3 hubB = mix(transformed,
        hubPitch(transformed - vec3(2.6, 0.0, 0.2), hubOpen) + vec3(2.6, 0.0, 0.2), hubIs(2.0));
      hubB.y += hubIs(3.0) * sin(hubT * 1.4 + hubB.x * 0.5) * 0.2 * (-4.4 - hubB.x);
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * 4.0, sin(hubA) * 4.0,
        ${R.crocodile.toFixed(2)} + sin(hubT * 0.7 + hubSeed * 5.0) * 0.1);`,tints:[[1,1,1],[.78,.8,.62]]},scorpion:{reach:9,range:.35,build:Mo,motion:`
      float hubStep = sin(hubT * 0.4 + hubSeed * 6.2831);
      float hubMoving = 1.0 - abs(hubStep);
      float hubJ = fract(hubT * 0.1 + hubSeed * 3.0);
      float hubStrike = smoothstep(0.9, 0.94, hubJ) * (1.0 - smoothstep(0.95, 1.0, hubJ));
      vec3 hubB = transformed * 0.7;
      hubB.z += hubIs(1.0) * max(0.0, sin(hubT * 10.0 + hubB.x * 3.0)) * 0.3 * hubMoving;
      hubB.x += hubIs(2.0) * (0.2 * sin(hubT * 1.3 + hubSeed * 9.0) + 0.9 * hubStrike)
        * max(0.0, hubB.z - 0.9);
      hubP = hubB + vec3(0.0, smoothstep(-0.6, 0.6, hubStep) * 6.0 - 3.0, ${R.scorpion.toFixed(2)});`,tints:[[.3,.27,.26],[.95,.78,.46],[.78,.4,.24]]},reindeer:{reach:18,build:(u,t)=>{for(let o=0;o<3;o++)Lo(u,t,o)},motion:`
      float hubG = sin(hubT * 0.22 + hubK * 2.1 + hubSeed * 6.2831);
      float hubDown = smoothstep(-0.2, 0.5, hubG);
      float hubLook = (1.0 - hubDown) * sin(hubT * 0.9 + hubK * 1.7) * 0.5;
      float hubNod = -1.55 * hubDown + 0.07 * sin(hubT * 3.0 + hubK) * hubDown;
      vec3 hubNeck = vec3(2.8, 0.0, 5.4);
      vec3 hubB = mix(transformed,
        hubTurn(hubPitch(transformed - hubNeck, hubNod), hubLook) + hubNeck, hubIs(2.0));
      float hubHead = (fract(hubSeed * 7.3 + hubK * 0.37) > 0.5 ? 0.0 : 3.1416)
        + (fract(hubSeed * 13.1 + hubK * 0.71) - 0.5) * 0.7;
      float hubMid = 1.0 - step(0.5, abs(hubK - 1.0));
      hubP = hubTurn(hubB, hubHead) + vec3((hubK - 1.0) * 6.0,
        mix(-1.9, 2.6, hubMid) + sin(hubSeed * 40.0 + hubK) * 0.4, 0.0);`,tints:[[.72,.62,.54],[.9,.86,.8]]},fox:{reach:15,build:Fo,motion:Ou,tints:[[1,1,1]]},owl:{reach:38,rides:`pine`,build:No,motion:`
      float hubShown = smoothstep(0.45, 0.75, uNight);
      // (a white one: on a snowed fir, SWAY's snowpine bending 3 for the pine's 4)
      #ifdef USE_INSTANCING_COLOR
        float hubSnowed = step(1.2, instanceColor.b);
      #else
        float hubSnowed = 0.0;
      #endif
      float hubC = fract(hubT * 0.05 + hubSeed * 7.0);
      float hubFly = smoothstep(0.78, 0.82, hubC) * (1.0 - smoothstep(0.95, 0.99, hubC));
      vec3 hubB = hubFlap(transformed, hubIs(1.0), mix(-1.3, sin(hubT * 9.0) * 0.7, hubFly));
      hubB *= hubSize;
      hubB = mix(hubB, hubTurn(transformed * hubSize, 1.3 * sin(hubT * 0.45 + hubSeed * 9.0)), hubIs(2.0));
      hubP = (hubTurn(hubB, hubSeed * 6.2831)
        + vec3(0.0, 0.0, 27.4 + 0.4 * hubSnowed + hubFly * (3.0 + 0.3 * sin(hubT * 9.0))))
        * hubShown;
      hubRide = mix(1.0, 0.75, hubSnowed);`,tints:[[1,.82,.62],[1,1,1.02],[1,1.12,1.3]]},frog:{reach:10,range:.35,build:Oo,motion:`
      float hubL = hubT * 0.13 + hubSeed * 5.0;
      float hubS = clamp(fract(hubL) / 0.1, 0.0, 1.0);
      float hubHead = (floor(hubL) + smoothstep(0.0, 1.0, hubS)) * 2.4 + hubSeed * 6.2831;
      vec3 hubB = transformed * hubSize;
      hubB.z *= 1.0 + 0.08 * sin(hubT * 3.0 + hubSeed * 6.0);
      hubB.z -= hubIs(1.0) * sin(3.1416 * hubS) * 0.7 * hubSize;
      hubP = hubTurn(hubB, hubHead) + vec3(-3.6, 3.4, 0.4 + 6.0 * hubS * (1.0 - hubS));`,tints:[[1,1,1],[.92,.7,.5]]},flamingo:{reach:12,build:(u,t)=>{for(let o=0;o<3;o++)Do(u,t,o)},motion:wu,tints:[[1,1,1],[1.05,1.12,1.1]]},redpanda:{reach:15,build:jt,motion:Ou,tints:[[1,1,1]]},crane:{reach:12,build:(u,t)=>{for(let o=0;o<3;o++)qt(u,t,o)},motion:wu,tints:[[1,1,1]]},muskox:{reach:15,build:(u,t)=>{for(let o=0;o<2;o++)ah(u,t,o)},motion:uu,tints:[[1,1,1],[1.25,1.1,.95]]},ptarmigan:{reach:10,range:.35,build:(u,t)=>{for(let o=0;o<3;o++)mh(u,t,o)},motion:ou,tints:[[1,1,1]]},puffin:{reach:10,range:.6,build:(u,t)=>{for(let o=0;o<3;o++)sh(u,t,o)},motion:ou,tints:[[1,1,1]]},seal:{reach:12,range:.6,build:rh,motion:ku,tints:[[1,1,1],[1.12,1,.86]]},goldmonkey:{reach:15,build:(u,t)=>{for(let o=0;o<2;o++)uh(u,t,o)},motion:uu,tints:[[1,1,1],[1.06,.9,.82]]},goral:{reach:13,build:hh,motion:Uu,tints:[[1,1,1],[.9,.95,1]]},turtle:{reach:9,range:.35,build:Ko,motion:ku,tints:[[1,1,1],[1.1,.82,.62]]},lizard:{reach:11,range:.35,build:Co,motion:`
      float hubL = hubT * 0.15 + hubSeed * 4.0;
      float hubN = floor(hubL);
      float hubF = hubL - hubN;
      float hubU = smoothstep(0.0, 0.07, hubF);
      float hubFrom = sin((hubN - 1.0) * 2.4 + hubSeed * 6.2831) * 4.5;
      float hubTo = sin(hubN * 2.4 + hubSeed * 6.2831) * 4.5;
      float hubDash = hubU * (1.0 - hubU) * 4.0;
      vec3 hubB = transformed;
      hubB.y += sin(hubT * 28.0 + hubB.x * 1.6) * 0.22 * hubDash
        + hubIs(3.0) * sin(hubT * 1.1 + hubSeed * 7.0) * 0.12 * (-1.3 - hubB.x);
      hubB.z += max(0.0, sin(hubT * 5.0)) * 0.3 * step(0.45, hubF) * step(hubF, 0.7)
        * (1.0 - hubIs(1.0)) * smoothstep(-1.3, 1.7, hubB.x);
      hubP = hubTurn(hubB, hubTo > hubFrom ? 0.0 : 3.1416)
        + vec3(mix(hubFrom, hubTo, hubU), 0.0, ${R.lizard.toFixed(2)});`,tints:[[.98,.86,.6],[.6,.88,.5],[.9,.5,.34]]},ibex:{reach:13,build:Uo,motion:Uu,tints:[[.74,.6,.46],[.8,.8,.8]]},hare:{reach:11,range:.35,build:zo,motion:`
      float hubL = hubT * 0.07 + hubSeed * 3.0;
      float hubF = fract(hubL);
      float hubWay = mod(floor(hubL), 2.0) < 0.5 ? 1.0 : -1.0;
      float hubRun = clamp(hubF / 0.45, 0.0, 1.0);
      float hubMove = sin(hubRun * 3.1416);
      float hubSit = smoothstep(0.5, 0.58, hubF) * (1.0 - smoothstep(0.8, 0.88, hubF));
      vec3 hubB = hubPitch(transformed + vec3(1.0, 0.0, 0.0),
        0.85 * hubSit + 0.25 * cos(hubT * 6.0) * hubMove) - vec3(1.0, 0.0, 0.0);
      hubP = hubTurn(hubB, (hubWay > 0.0 ? 0.0 : 3.1416) + 3.1416 * smoothstep(0.88, 1.0, hubF))
        + vec3(hubWay * 6.0 * (2.0 * smoothstep(0.0, 1.0, hubRun) - 1.0), 0.0,
          abs(sin(hubT * 6.0)) * hubMove * 1.5);`,tints:[[1,1,1]]},parrot:{reach:50,rides:`jungletree`,build:Go,motion:`
      float hubShown = 1.0 - smoothstep(0.4, 0.7, uNight);
      float hubU = clamp(fract(hubT * 0.06 + hubSeed * 3.0) / 0.3, 0.0, 1.0);
      float hubFly = smoothstep(0.0, 0.08, hubU) * (1.0 - smoothstep(0.92, 1.0, hubU));
      float hubTh = 6.2831 * smoothstep(0.0, 1.0, hubU);
      float hubBeta = hubSeed * 6.2831;
      vec3 hubB = hubSize * hubPitch(hubFlap(transformed, hubIs(1.0),
        mix(-1.3, sin(hubT * 13.0) * 0.8, hubFly)), -0.9 * hubFly);
      vec3 hubC = vec3(10.0 * (1.0 - cos(hubTh)), 10.0 * sin(hubTh),
        36.0 + 4.0 * sin(3.1416 * hubU));
      hubP = (hubTurn(hubB, hubBeta + hubTh + 1.5708) + hubTurn(hubC, hubBeta)) * hubShown;`,tints:[[1.1,.26,.2],[.26,.5,1.15],[.36,.95,.34]]},bat:{reach:72,build:(u,t)=>{for(let o=0;o<4;o++)Yo(u,t,o)},motion:`
      if (hubHue > ${F(2-.5)}) {
        ${qo}
      } else {
      float hubShown = smoothstep(0.45, 0.75, uNight);
      float hubU = hubT * 1.1 + hubK * 2.1 + hubSeed * 6.2831;
      float hubV = hubT * 0.8 + hubK * 1.3 + hubSeed * 3.7;
      float hubW = hubT * 2.9 + hubK * 4.1;
      vec3 hubC = vec3(sin(hubU) * 13.0 + sin(hubW) * 3.0,
        cos(hubV) * 13.0 + cos(hubW * 1.3) * 3.0,
        14.0 + 4.0 * sin(hubT * 1.3 + hubK * 0.9) + 1.5 * sin(hubW * 1.7));
      vec2 hubGo = vec2(cos(hubU) * 14.3 + cos(hubW) * 8.7,
        -sin(hubV) * 10.4 - sin(hubW * 1.3) * 11.3);
      hubP = (hubC + hubTurn(hubFlap(transformed, hubIs(1.0),
        0.2 + 0.9 * sin(hubT * 20.0 + hubK * 2.0)), atan(hubGo.y, hubGo.x))) * hubShown;
      }`,tints:[[1,1,1],[1.15,.9,.75]]},penguin:{reach:11,build:(u,t)=>{for(let o=0;o<3;o++)Qo(u,t,o)},motion:`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * (hubT * 0.1 - hubK * 0.55) + hubSeed * 6.2831;
      float hubRock = sin(hubT * 5.0 + hubK * 2.0);
      vec3 hubB = transformed;
      hubB.y += hubIs(1.0) * sign(hubB.y) * (0.3 + 0.25 * hubRock) * (3.1 - hubB.z) * 0.35;
      hubP = hubTurn(hubRoll(hubB, hubRock * 0.16), hubA + hubDir * 1.5708)
        + vec3(cos(hubA) * 6.0, sin(hubA) * 6.0, 0.0);`,tints:[[1,1,1]]},marmot:{reach:11,range:.4,build:(u,t)=>{for(let o=0;o<2;o++)ht(u,t,o);et(u,t)},motion:`
      vec3 hubB = transformed;
      vec3 hubNeck = vec3(1.6, 0.0, 1.6);
      if (hubK > 1.5) {
        hubP = hubB;
      } else if (hubK < 0.5) {
        float hubW = fract(hubT * 0.045 + hubSeed * 7.0);
        float hubUp = smoothstep(0.0, 0.08, hubW) * (1.0 - smoothstep(0.66, 0.74, hubW));
        float hubCall = step(0.88, fract(hubT * 0.5 + hubSeed)) * hubUp;
        hubB = mix(hubB, hubTurn(hubPitch(hubB - hubNeck, 0.4 * hubCall),
          0.9 * sin(hubT * 0.8 + hubSeed * 5.0) * hubUp) + hubNeck, hubIs(2.0));
        vec3 hubHip = vec3(${Mu(nt)});
        hubB = hubPitch(hubB - hubHip, 1.3 * hubUp) + hubHip;
        hubP = hubTurn(hubTurn(hubB, 2.0) + vec3(${Mu(su)}, 0.0),
          hubSeed * 6.2831);
      } else {
        float hubC = fract(hubT * 0.05 + hubSeed * 3.0);
        float hubHome = smoothstep(0.42, 0.5, hubC) * (1.0 - smoothstep(0.88, 0.96, hubC));
        float hubDown = smoothstep(0.5, 0.54, hubC) * (1.0 - smoothstep(0.62, 0.68, hubC)) * 4.2
          + smoothstep(0.62, 0.68, hubC) * (1.0 - smoothstep(0.8, 0.85, hubC)) * 1.6;
        float hubRun = smoothstep(0.42, 0.43, hubC) * (1.0 - smoothstep(0.49, 0.5, hubC))
          + smoothstep(0.88, 0.89, hubC) * (1.0 - smoothstep(0.95, 0.96, hubC));
        float hubGraze = 1.0 - smoothstep(0.38, 0.42, hubC) + smoothstep(0.96, 0.98, hubC);
        float hubBack = step(0.4, hubC) * step(hubC, 0.56);
        hubB = mix(hubB, hubPitch(hubB - hubNeck, -0.6 * hubGraze
          * (0.6 + 0.4 * sin(hubT * 3.0 + hubSeed * 4.0))) + hubNeck, hubIs(2.0));
        hubB.y += hubIs(3.0) * sin(hubT * 2.0) * 0.2;
        hubB.z += abs(sin(hubT * 14.0)) * 0.6 * hubRun;
        hubP = hubTurn(hubTurn(hubB, hubBack * 3.1416)
          + vec3(${Zu.toFixed(1)} * (1.0 - hubHome), 0.0, -hubDown),
          hubSeed * 6.2831);
      }`,tints:[[1,1,1],[.86,.86,.9]]},dipper:{reach:16,range:.4,build:st,motion:`
      vec3 hubB = transformed;
      if (hubK > 0.5) {
        hubP = hubB;
      } else {
        float hubF = clamp((fract(hubT * 0.07 + hubSeed * 5.0) - 0.7) / 0.18, 0.0, 1.0);
        float hubFly = smoothstep(0.0, 0.06, hubF) * (1.0 - smoothstep(0.94, 1.0, hubF));
        float hubBob = (1.0 - hubFly) * max(0.0, sin(hubT * 7.0))
          * step(0.3, sin(hubT * 0.9 + hubSeed * 6.0));
        hubB = hubFlap(hubB, hubIs(1.0), mix(-1.3, sin(hubT * 24.0) * 0.9, hubFly));
        hubB = hubPitch(hubB, -0.25 * hubBob);
        hubB.z -= hubBob * 0.3 * step(0.7, transformed.z);
        float hubOut = sin(3.1416 * hubF);
        hubP = hubTurn(hubB, step(0.5, hubF) * 3.1416)
          + vec3(13.0 * hubOut, 0.0, 2.4 * hubOut);
      }`,tints:[[1,1,1]]},falcon:{reach:96,range:.9,build:I0(ct,ru),motion:`
      float hubShown = 1.0 - smoothstep(0.55, 0.85, uNight);
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * ${t0.speed.toFixed(2)} + hubSeed * 6.2831;
      float hubR = ${t0.radius.toFixed(1)} + 6.0 * sin(hubT * 0.13 + hubSeed * 9.0);
      float hubBeat = smoothstep(0.75, 0.9, sin(hubT * 0.4 + hubSeed * 11.0));
      vec3 hubB = hubRoll(hubFlap(transformed, hubIs(1.0),
        mix(0.08 * sin(hubT * 1.3), sin(hubT * 11.0) * 0.6, hubBeat)), -hubDir * 0.42);
      hubB.y += hubIs(3.0) * sin(hubT * 2.0) * 0.12
        * (${(-1.6*ru).toFixed(2)} - hubB.x);
      hubP = (hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, ${t0.z.toFixed(1)} + 6.0 * sin(hubT * 0.21 + hubSeed * 4.0)))
        * hubShown;`,tints:[[1,1,1],[.84,.74,.66]]},marsbot:{reach:14,range:.45,build:yt,motion:`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * 0.12 + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.95 * sin(hubU));
      float hubPace = 1.0 + 0.95 * cos(hubU);
      vec3 hubB = transformed;
      vec3 hubNeck = vec3(1.1, 0.0, 2.1);
      hubB = mix(hubB, hubTurn(hubB - hubNeck, (1.0 - smoothstep(0.0, 0.6, hubPace))
        * 1.2 * sin(hubT * 1.4 + hubSeed * 5.0)) + hubNeck, hubIs(2.0));
      hubB.y += hubIs(3.0) * sin(hubT * 3.0 + hubSeed * 7.0) * 0.12 * hubB.z;
      hubB.z += abs(sin(hubT * 8.0 + hubSeed * 3.0)) * 0.08 * min(hubPace, 1.0);
      hubP = hubTurn(hubB, atan(hubDir * ${Q[1].toFixed(1)} * cos(hubA),
        -hubDir * ${Q[0].toFixed(1)} * sin(hubA)))
        + vec3(cos(hubA) * ${Q[0].toFixed(1)}, sin(hubA) * ${Q[1].toFixed(1)}, 0.0);`,tints:[[1,1,1],[1,.86,.72]]},jerboa:{reach:13,range:.35,build:gt,motion:`
      float hubC = fract(hubT * 0.08 + hubSeed * 3.0);
      float hubX = ${qu.toFixed(1)} * smoothstep(0.0, 0.25, hubC)
        * (1.0 - smoothstep(0.5, 0.75, hubC));
      float hubMoving = 1.0 - step(0.25, hubC) + step(0.5, hubC) * (1.0 - step(0.75, hubC));
      float hubHop = abs(sin(hubT * 9.0));
      vec3 hubB = transformed;
      vec3 hubHip = vec3(-0.2, 0.0, 1.0);
      float hubUp = (1.0 - hubMoving) * 0.55;
      hubB = mix(hubB, hubTurn(hubB - vec3(0.8, 0.0, 2.0), (1.0 - hubMoving)
        * 0.8 * sin(hubT * 1.1 + hubSeed * 4.0)) + vec3(0.8, 0.0, 2.0), hubIs(2.0));
      hubB.x += hubIs(1.0) * (hubHop - 0.5) * 0.5 * hubMoving * (1.2 - transformed.z);
      hubB.z += hubIs(3.0) * hubHop * 0.25 * hubMoving * (-0.8 - transformed.x) * 0.3;
      hubB = mix(hubB, hubPitch(hubB - hubHip, hubUp) + hubHip, 1.0 - hubIs(1.0));
      float hubBack = step(0.5, hubC);
      hubP = hubTurn(hubB, hubBack * 3.1416)
        + vec3(hubX, 0.0, hubHop * 1.2 * hubMoving);`,tints:[[1,1,1],[1.04,.84,.72]]},yak:{reach:16,build:(u,t)=>{for(let o=0;o<2;o++)lt(u,t,o)},motion:uu,tints:[[1,1,1],[1.45,1.38,1.3]]},wolf:{reach:16,build:(u,t)=>{for(let o=0;o<2;o++)mt(u,t,o)},motion:`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * ${j.speed.toFixed(2)} + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.6 * sin(hubU) - hubK * ${j.gap.toFixed(2)});
      float hubPace = 0.4 + 0.6 * (1.0 + 0.6 * cos(hubU)) / 1.6;
      float hubHowl = smoothstep(0.5, 0.8, uNight) * smoothstep(0.7, 0.95, -cos(hubU));
      vec3 hubNeck = vec3(2.4, 0.0, 3.0);
      vec3 hubB = mix(transformed, hubPitch(transformed - hubNeck, 0.8 * hubHowl) + hubNeck,
        hubIs(2.0));
      hubB.x += hubIs(1.0) * sin(hubT * 9.0 + transformed.y * 3.0 + transformed.x)
        * 0.5 * hubPace * (1.6 - transformed.z) * (1.0 - hubHowl);
      hubB.y += hubIs(3.0) * sin(hubT * 2.4 + hubK * 2.0) * 0.18 * (-2.1 - hubB.x);
      hubB.z += abs(sin(hubT * 9.0 + hubK)) * 0.16 * hubPace * (1.0 - hubHowl);
      float hubR = ${j.radius.toFixed(1)};
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, 0.0);`,tints:[[1,1,1],[1.3,1.3,1.32]]},eagle:{reach:132,range:.9,build:I0(xt,cu),motion:`
      float hubShown = 1.0 - smoothstep(0.55, 0.85, uNight);
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * ${h0.speed.toFixed(2)} + hubSeed * 6.2831;
      float hubR = ${h0.radius.toFixed(1)} + 8.0 * sin(hubT * 0.09 + hubSeed * 9.0);
      float hubBeat = smoothstep(0.8, 0.95, sin(hubT * 0.3 + hubSeed * 11.0));
      vec3 hubB = hubRoll(hubFlap(transformed, hubIs(1.0),
        mix(0.06 + 0.05 * sin(hubT * 0.9), sin(hubT * 6.0) * 0.5, hubBeat)), -hubDir * 0.35);
      hubB.y += hubIs(3.0) * sin(hubT * 1.5) * 0.1
        * (${(-2.2*cu).toFixed(2)} - hubB.x);
      hubP = (hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, ${h0.z.toFixed(1)} + 8.0 * sin(hubT * 0.15 + hubSeed * 4.0)))
        * hubShown;`,tints:[[1,1,1]]},macaque:{reach:26,build:(u,t)=>{for(let o=0;o<3;o++)I0((h,e)=>Lt(h,e,o),e0)(u,t)},motion:`
      float hubLook = sin(hubT * 0.45 + hubK * 2.1 + hubSeed * 6.2831) * 0.7;
      vec3 hubNeck = vec3(0.4, 0.0, 2.9) * ${e0.toFixed(2)};
      vec3 hubB = mix(transformed,
        hubTurn(transformed - hubNeck, hubLook) + hubNeck, hubIs(2.0));
      float hubGroom = step(1.5, hubK);
      vec3 hubShoulder = vec3(0.6, 0.0, 2.4) * ${e0.toFixed(2)};
      hubB = mix(hubB, hubPitch(hubB - hubShoulder,
        -0.6 * hubGroom * (0.5 + 0.5 * sin(hubT * 3.2 + hubSeed * 9.0))) + hubShoulder,
        hubIs(1.0));
      float hubBath = 1.0 - step(0.5, hubK);
      vec3 hubAt = mix(
        vec3(${(Ju-.6).toFixed(2)} + 1.8 * hubGroom, 0.3 * hubGroom,
          ${Qu.toFixed(2)}),
        vec3(4.0, -2.5, ${uo.toFixed(2)}
          + 0.15 * sin(hubT * 1.1 + hubSeed * 5.0)), hubBath);
      float hubHead = mix(3.1416, fract(hubSeed * 3.7) * 6.2831, hubBath);
      hubP = hubTurn(hubB, hubHead) + hubAt;`,tints:[[1,1,1],[1.08,1.06,1.04]]},duck:{reach:10,range:.4,build:(u,t)=>{for(let o=0;o<3;o++)Rt(u,t,o)},motion:`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * (hubT * ${X.speed.toFixed(2)} + hubSeed * 6.2831
        - hubK * ${X.gap.toFixed(2)});
      float hubS = mix(${oo.toFixed(2)}, 1.0, 1.0 - step(0.5, hubK));
      float hubDip = (1.0 - step(0.5, hubK))
        * smoothstep(0.75, 0.95, sin(hubT * 0.5 + hubSeed * 9.0));
      vec3 hubNeck = vec3(1.1, 0.0, 1.0) * hubS;
      vec3 hubB = mix(transformed, hubPitch(transformed - hubNeck, -1.5 * hubDip)
        + hubNeck, hubIs(2.0));
      hubB.z += 0.08 * sin(hubT * 2.0 + hubK * 1.7 + hubSeed * 5.0) - 0.25 * hubDip;
      hubB = hubRoll(hubB, 0.05 * sin(hubT * 1.6 + hubK));
      float hubR = ${X.radius.toFixed(1)};
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708) + vec3(cos(hubA) * hubR,
        sin(hubA) * hubR, 0.0);`,tints:[[1,1,1],[1.1,1.08,1.04]]},pigeon:{reach:10,range:.35,build:(u,t)=>{for(let o=0;o<3;o++)zt(u,t,o)},motion:ou,tints:[[1,1,1],[1.1,.98,.84],[.8,.8,.86]]},salamander:{reach:10,range:.35,build:Ht,motion:`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubU = hubT * ${ho.toFixed(2)} + hubSeed * 6.2831;
      float hubA = hubDir * (hubU + 0.9 * sin(hubU));
      float hubWalk = min(1.0, 1.0 + 0.9 * cos(hubU));
      vec3 hubB = transformed;
      hubB.y += sin(hubT * 4.0 - transformed.x * 1.2) * 0.18 * hubWalk * (1.0 - hubIs(1.0));
      hubB.x += hubIs(1.0) * sin(hubT * 4.0 + sign(transformed.x) * sign(transformed.y)
        * 1.5708) * 0.3 * hubWalk;
      hubB.y += hubIs(3.0) * sin(hubT * 1.3 + hubSeed * 5.0) * 0.15 * (-1.05 - transformed.x);
      vec3 hubNeck = vec3(1.1, 0.0, 0.3);
      hubB = mix(hubB, hubTurn(hubB - hubNeck, (1.0 - hubWalk) * 0.5
        * sin(hubT * 0.9 + hubSeed * 4.0)) + hubNeck, hubIs(2.0));
      hubP = hubTurn(hubB, atan(hubDir * ${u0[1].toFixed(1)} * cos(hubA),
        -hubDir * ${u0[0].toFixed(1)} * sin(hubA)))
        + vec3(cos(hubA) * ${u0[0].toFixed(1)}, sin(hubA) * ${u0[1].toFixed(1)},
          ${R.salamander.toFixed(2)});`,tints:[[1,1,1],[1.1,.72,.6]]},snail:{reach:6,range:.4,build:Gt,motion:`
      float hubDir = hubSeed > 0.5 ? 1.0 : -1.0;
      float hubA = hubDir * hubT * ${eo.toFixed(3)} + hubSeed * 6.2831;
      float hubS = 0.5 + 0.5 * sin(hubT * 0.7 + hubSeed * 5.0);
      vec3 hubB = transformed;
      float hubFront = hubIs(1.0) + hubIs(2.0);
      hubB.x += hubIs(0.0) * max(0.0, transformed.x) * 0.1 * hubS + hubFront * 0.2 * hubS;
      hubB.z += hubIs(3.0) * 0.07 * sin(hubT * 0.7 + hubSeed * 5.0 + 1.0);
      vec3 hubBase = vec3(1.95 + 0.2 * hubS, 0.0, 0.95);
      float hubSide = sign(transformed.y);
      hubB = mix(hubB, hubPitch(hubTurn(hubB - hubBase, 0.3 * sin(hubT * 1.3 + hubSide
        * 1.2 + hubSeed * 7.0)), 0.25 * sin(hubT * 0.9 + hubSide)) + hubBase, hubIs(1.0));
      hubP = hubTurn(hubB, hubA + hubDir * 1.5708)
        + vec3(cos(hubA) * ${y0.toFixed(1)}, sin(hubA) * ${y0.toFixed(1)}, ${R.snail.toFixed(2)});`,tints:[[1,1,1],[.72,.95,1.25],[1.15,.8,1.02]]},treant:{reach:72,range:1,build:Yt,motion:`
      float hubLap = fract(hubT / ${lu.toFixed(1)} + hubSeed);
      float hubBack = step(0.5, hubLap);
      float hubQ = fract(hubLap * 2.0);
      float hubU = clamp(hubQ / ${k.toFixed(4)}, 0.0, 1.0);
      float hubTurning = clamp((hubQ - ${k.toFixed(4)}) / ${(1-k).toFixed(4)}, 0.0, 1.0);
      float hubX = (2.0 * hubBack - 1.0) * ${Z.toFixed(1)} * cos(3.1416 * hubU);
      float hubWave = hubX * ${g0.toFixed(2)} + hubSeed * 6.2831;
      float hubHead = hubBack * 3.1416 + atan(${(P0*g0).toFixed(3)} * cos(hubWave), 1.0)
        + 3.1416 * smoothstep(0.0, 1.0, hubTurning);
      float hubM = max(clamp(sin(3.1416 * hubU) * 2.5, 0.0, 1.0), 0.6 * sin(3.1416 * hubTurning));
      float hubPh = (hubBack * ${(2*Z).toFixed(1)} + ${Z.toFixed(1)} * (1.0 - cos(3.1416 * hubU)))
        * ${bo.toFixed(4)} + 6.2831 * hubTurning;
      float hubSw = sin(hubPh);
      float hubSide = sign(transformed.y);
      vec3 hubHip = vec3(0.0, 0.0, 5.4);
      float hubLeg = hubIs(1.0) - hubIs(4.0);
      vec3 hubB = transformed;
      hubB = mix(hubB, hubPitch(transformed - hubHip, 0.38 * hubM * hubSw * hubLeg) + hubHip
        + vec3(0.0, 0.0, 0.9 * hubM * max(0.0, cos(hubPh) * hubLeg)), abs(hubLeg));
      vec3 hubShoulder = vec3(0.0, 0.0, 11.8);
      hubB = mix(hubB, hubPitch(transformed - hubShoulder, -0.25 * hubM * hubSw * hubSide
        + 0.07 * sin(hubT * 1.1 + hubSide + hubSeed * 5.0)) + hubShoulder, hubIs(3.0));
      vec3 hubNeck = vec3(0.0, 0.0, 13.2);
      hubB = mix(hubB, hubRoll(transformed - hubNeck, 0.06 * sin(hubT * 0.9 + hubSeed * 4.0))
        + hubNeck, hubIs(2.0));
      float hubUpper = 1.0 - abs(hubLeg);
      hubB = mix(hubB, hubRoll(hubPitch(hubB - hubHip, -0.06 * hubM), 0.07 * hubM * hubSw
        + 0.02 * sin(hubT * 0.5)) + hubHip + vec3(0.0, 0.0, 0.3 * hubM * abs(cos(hubPh))), hubUpper);
      hubP = hubTurn(hubB, hubHead) + vec3(hubX, ${P0.toFixed(1)} * sin(hubWave), 0.3);`,tints:[[1,1,1],[1.15,1.12,1.05]]}};var Ah={squirrel:{members:1,radius:1.9*H.squirrel/$+.5,at:(u,t,o,h,e)=>{let{z:n,angle:s}=So(t,o),i=po(n)+.25;return e.set(Math.cos(s)*i,Math.sin(s)*i,n),!0}},monkey:{members:2,radius:4.6*H.monkey/$,at:(u,t,o,h,e)=>{if(u===0){let{z:n,angle:s,radius:i}=Po(t,o);e.set(Math.cos(s)*i,Math.sin(s)*i,n-w0)}else{let n=.55*Math.sin(o*2.4+t*f);E(e.set(w0*Math.sin(n),0,-w0*Math.cos(n)),yo),e.x+=O0[0],e.y+=O0[1],e.z+=O0[2]}return!0}},crocodile:{members:1,radius:7.8,at:(u,t,o,h,e)=>{let n=(t>.5?1:-1)*o*.05+t*f;return e.set(Math.cos(n)*4,Math.sin(n)*4,.3+R.crocodile),!0}},scorpion:{members:1,radius:2.6,at:(u,t,o,h,e)=>(e.set(.4,_o(t,o),1.1+R.scorpion),!0)},reindeer:{members:3,radius:6.4,at:(u,t,o,h,e)=>{let n=vo(u,t);return E(e.set(1.2,0,5.2),n.heading),e.x+=n.x,e.y+=n.y,!0}},fox:{members:1,radius:4.6,at:(u,t,o,h,e)=>{let n=Tu(t,o);return e.set(Math.cos(n)*8,Math.sin(n)*3,2.2),!0}},owl:{members:1,radius:3.4*H.owl/$,at:(u,t,o,h,e)=>(e.set(0,0,Eo+2.4*H.owl/$+Ro(t,o)*3),h>.6)},frog:{members:1,radius:2.4*H.frog/$,at:(u,t,o,h,e)=>{let n=wo(t,o);return e.set(-3.6,3.4,.6+6*n*(1-n)),!0}},flamingo:{members:3,radius:5.2,at:(u,t,o,h,e)=>{let n=Au(u,t);return E(e.set(.6,0,4.6),n.heading),e.x+=n.x,e.y+=n.y,!0}},redpanda:{members:1,radius:4.4,at:(u,t,o,h,e)=>{let n=Tu(t,o);return e.set(Math.cos(n)*8,Math.sin(n)*3,2.3),!0}},crane:{members:3,radius:5.2,at:(u,t,o,h,e)=>{let n=Au(u,t);return E(e.set(.6,0,4.6),n.heading),e.x+=n.x,e.y+=n.y,!0}},muskox:{members:2,radius:5.4,at:(u,t,o,h,e)=>{let n=G0(u,t);return E(e.set(1,0,3.4),n.heading),e.x+=n.x,e.y+=n.y,!0}},ptarmigan:{members:3,radius:1.4,at:(u,t,o,h,e)=>(q0(u,t,o,e),!0)},puffin:{members:3,radius:1.4,at:(u,t,o,h,e)=>(q0(u,t,o,e),!0)},seal:{members:1,radius:4.4,at:(u,t,o,h,e)=>{let n=(t>.5?1:-1)*o*.045+t*f;return e.set(Math.cos(n)*4,Math.sin(n)*4,1.2),!0}},goldmonkey:{members:2,radius:4.4,at:(u,t,o,h,e)=>{let n=G0(u,t);return E(e.set(1,0,3.4),n.heading),e.x+=n.x,e.y+=n.y,!0}},goral:{members:1,radius:4.6,at:(u,t,o,h,e)=>{let{hop:n,heading:s}=pu(t,o);return E(e.set(.6,0,4.4+n*2.2),s),!0}},turtle:{members:1,radius:3.6,at:(u,t,o,h,e)=>{let n=(t>.5?1:-1)*o*.045+t*f;return e.set(Math.cos(n)*4,Math.sin(n)*4,.9),!0}},lizard:{members:1,radius:3.4,at:(u,t,o,h,e)=>{let{from:n,to:s,along:i}=ko(t,o);return e.set(n+(s-n)*i,0,.5+R.lizard),!0}},ibex:{members:1,radius:5.4,at:(u,t,o,h,e)=>{let{hop:n,heading:s}=pu(t,o);return E(e.set(.6,0,4.4+n*2.2),s),!0}},hare:{members:1,radius:3,at:(u,t,o,h,e)=>{let{x:n,hop:s}=Ho(t,o);return e.set(n,0,1.4+s*1.5),!0}},parrot:{members:1,radius:3.2*H.parrot/$,at:(u,t,o,h,e)=>{let{u:n,angle:s}=Vo(t,o);return E(e.set(10*(1-Math.cos(s)),10*Math.sin(s),$o+.7+4*Math.sin(Math.PI*n)),t*f),h<.5}},bat:{members:4,radius:2.4,at:(u,t,o,h,e)=>(Jo(u,t,o,e),h>.6)},penguin:{members:3,radius:3.2,at:(u,t,o,h,e)=>{let n=ut(u,t,o);return e.set(Math.cos(n)*6,Math.sin(n)*6,2.3),!0}},marmot:{members:2,radius:3,at:(u,t,o,h,e)=>{if(u===0)return e.set(su[0],su[1],2.2),E(e,t*f),!0;let n=bt(t,o);return E(e.set(n.x,0,1.2-n.down),t*f),n.out}},dipper:{members:1,radius:2.2,at:(u,t,o,h,e)=>{let n=Math.sin(Math.PI*rt(t,o));return e.set(13*n,0,1.3+2.4*n),!0}},falcon:{members:1,radius:7*ru,at:(u,t,o,h,e)=>(it(t,o,e),h<.6)},marsbot:{members:1,radius:2.6,at:(u,t,o,h,e)=>{let n=Pt(t,o);return e.set(Math.cos(n)*Q[0],Math.sin(n)*Q[1],1.6),!0}},jerboa:{members:1,radius:1.6,at:(u,t,o,h,e)=>{let{x:n,z:s}=Mt(t,o);return e.set(n,0,1.5+s),!0}},yak:{members:2,radius:6,at:(u,t,o,h,e)=>{let n=G0(u,t);return E(e.set(1,0,3.8),n.heading),e.x+=n.x,e.y+=n.y,!0}},wolf:{members:2,radius:4.4,at:(u,t,o,h,e)=>{let n=dt(u,t,o);return e.set(Math.cos(n)*j.radius,Math.sin(n)*j.radius,2.2),!0}},eagle:{members:1,radius:9*cu,at:(u,t,o,h,e)=>(Bt(t,o,e),h<.6)},macaque:{members:3,radius:2.2*e0,at:(u,t,o,h,e)=>{let n=vt(u,t,o);return E(e.set(.3,0,1.8).multiplyScalar(e0),n.heading),e.x+=n.x,e.y+=n.y,e.z+=n.z,!0}},duck:{members:3,radius:2,at:(u,t,o,h,e)=>{let n=Ot(u,t,o);return e.set(Math.cos(n)*X.radius,Math.sin(n)*X.radius,.6),!0}},pigeon:{members:3,radius:1.4,at:(u,t,o,h,e)=>(q0(u,t,o,e),!0)},salamander:{members:1,radius:2.4,at:(u,t,o,h,e)=>{let n=$t(t,o);return e.set(Math.cos(n)*u0[0],Math.sin(n)*u0[1],.4+R.salamander),!0}},snail:{members:1,radius:2.4,at:(u,t,o,h,e)=>{let n=(t>.5?1:-1)*o*eo+t*f;return e.set(Math.cos(n)*y0,Math.sin(n)*y0,1.2+R.snail),!0}},treant:{members:1,radius:9,at:(u,t,o,h,e)=>{let{x:n,y:s}=so(t,o);return e.set(n,s,9.5),!0}}};export{H as a,b as c,xh as d,Fo as i,dh as l,Bh as n,L as o,D as r,Th as s,Ah as t,r as u};