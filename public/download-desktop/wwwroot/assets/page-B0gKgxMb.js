import{aj as I,ad as U,r as l,j as e,L as T}from"./index-D-R07P8a.js";const r=[{id:"twinkle-twinkle",slug:"twinkle-twinkle",title:"Twinkle, Twinkle Little Star",icon:"🌟",audio:"/audio/twinkle.mp3"},{id:"wheels-on-the-bus",slug:"wheels-on-the-bus",title:"Wheels on the Bus",icon:"🚌",audio:"/audio/wheels.mp3"},{id:"old-macdonald",slug:"old-macdonald",title:"Old MacDonald Had a Farm",icon:"🐷",audio:"/audio/macdonald.mp3"}];function E(){const j=I(),d=U(),s=Array.isArray(d.slug)?d.slug[0]:d.slug||"",n=l.useRef(null),[v,i]=l.useState(r),[k,u]=l.useState(!0),[x,N]=l.useState(null);l.useEffect(()=>{(async()=>{var o;u(!0),N(null);try{const c=await fetch(`/api/admin/activities?companySlug=${s}&type=sing-along`);if(c.ok){const m=await c.json(),p=((o=m==null?void 0:m.data)==null?void 0:o.activities)||[];if(p.length>0){const L=p.map(a=>{var f,g,h,b,w,y;return{id:a.id,slug:((f=a.content)==null?void 0:f.slug)||a.id,title:a.title,icon:((g=a.activityType)==null?void 0:g.icon)||"🎵",audio:((h=a.content)==null?void 0:h.audioUrl)||((b=a.mediaAsset)==null?void 0:b.url)||null,videoUrl:((w=a.content)==null?void 0:w.videoUrl)||null,hasTimedLyrics:Array.isArray((y=a.content)==null?void 0:y.timedLyrics)&&a.content.timedLyrics.length>0}});i(L)}else i(r)}else i(r)}catch{i(r)}finally{u(!1)}})()},[s]);const S=t=>{n.current&&t.audio&&(n.current.src=t.audio,n.current.play().catch(o=>console.error("Error playing sound:",o))),j.push(`/admin/${s}/play/sing-along/${t.slug||t.id}`)};return e.jsxs("div",{className:"min-h-screen bg-gradient-to-br from-yellow-200 to-orange-300 p-6 flex flex-col items-center justify-center relative overflow-hidden",children:[e.jsx("div",{className:"absolute top-10 left-10 w-28 h-28 bg-purple-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow"}),e.jsx("div",{className:"absolute bottom-10 right-10 w-36 h-36 bg-blue-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow animation-delay-1000"}),e.jsx(T,{href:`/admin/${s}/play`,className:"absolute top-6 left-6 text-6xl animate-bounce z-20","aria-label":"Go back home",children:"🏡"}),e.jsx("h1",{className:"text-6xl font-extrabold text-white mb-8 drop-shadow-lg animate-fadeInDown text-center px-4",children:"🎶 Let's Sing Together! 🎶"}),k?e.jsx("div",{className:"text-white text-4xl font-bold animate-pulse",children:"Loading songs..."}):x?e.jsx("div",{className:"text-red-700 text-3xl font-bold mb-4",children:x}):e.jsx("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl w-full relative z-10",children:v.map(t=>e.jsxs("button",{onClick:()=>S(t),className:"rounded-3xl p-5 bg-white shadow-xl transform hover:scale-105 active:scale-95 transition-all duration-300 ease-out flex flex-col items-center justify-between border-4 border-white border-opacity-50 group",children:[e.jsx("div",{className:"text-7xl mb-4 group-hover:animate-wiggle-small",children:t.icon}),e.jsx("p",{className:"text-3xl font-bold text-orange-800 text-center leading-tight group-hover:text-orange-600 transition-colors px-2",children:t.title}),e.jsxs("div",{className:"flex items-center gap-2 mt-3",children:[t.videoUrl&&e.jsx("span",{className:"px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-700",children:"🎬 Video"}),t.hasTimedLyrics&&e.jsx("span",{className:"px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700",children:"✨ Karaoke"})]})]},t.id))}),e.jsx("audio",{ref:n,className:"hidden"}),e.jsx("p",{className:"mt-12 text-2xl text-white opacity-90 animate-fadeInUp text-center px-4",children:"Tap a song and let's make some music! 🎤"}),e.jsx("style",{jsx:!0,children:`
        @keyframes blob-slow {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(20px, -30px) scale(1.1); }
          50% { transform: translate(0, 20px) scale(0.9); }
          75% { transform: translate(-20px, -10px) scale(1.05); }
        }
        .animate-blob-slow {
          animation: blob-slow 10s infinite ease-in-out;
        }
        @keyframes fadeInDown {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeInDown {
          animation: fadeInDown 0.6s ease-out forwards;
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeInUp {
          animation: fadeInUp 0.6s ease-out forwards;
        }
        @keyframes wiggle-small {
          0%, 100% { transform: rotate(-2deg); }
          50% { transform: rotate(2deg); }
        }
        .animate-wiggle-small {
          animation: wiggle-small 0.3s infinite alternate;
        }
      `})]})}export{E as default};
