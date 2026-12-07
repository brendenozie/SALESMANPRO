import{aj as A,ad as k,r as i,j as e,L as N}from"./index-D-R07P8a.js";const l=[{id:"learn-sharing",slug:"learn-sharing",title:"Learn About Sharing",icon:"🍎",introAudio:"/audio/sharing-intro.mp3"},{id:"practice-hello",slug:"practice-hello",title:"Practice Saying Hello",icon:"👋",introAudio:"/audio/hello-intro.mp3"},{id:"play-together",slug:"play-together",title:"Play a Game Together",icon:"🎲",introAudio:"/audio/game-intro.mp3"}];function L(){const b=A(),c=k(),s=Array.isArray(c.slug)?c.slug[0]:c.slug||"",r=i.useRef(null),[g,n]=i.useState(l),[y,p]=i.useState(!0),[f,w]=i.useState(null);i.useEffect(()=>{(async()=>{var o;p(!0),w(null);try{const d=await fetch(`/api/admin/activities?companySlug=${s}&type=make-friends`);if(d.ok){const m=await d.json(),u=((o=m==null?void 0:m.data)==null?void 0:o.activities)||[];if(u.length>0){const v=u.map(a=>{var x,h;return{id:a.id,slug:a.id,title:a.title,icon:((x=a.activityType)==null?void 0:x.icon)||"🤝",introAudio:((h=a.mediaAsset)==null?void 0:h.url)||null,description:a.description}});n(v)}else n(l)}else n(l)}catch{n(l)}finally{p(!1)}})()},[s]);const j=t=>{r.current&&t.introAudio&&(r.current.src=t.introAudio,r.current.play().catch(o=>console.error("Error playing activity sound:",o))),b.push(`/admin/${s}/play/make-friends/${t.slug||t.id}`)};return e.jsxs("div",{className:"min-h-screen bg-gradient-to-br from-pink-200 to-red-300 p-6 flex flex-col items-center justify-center relative overflow-hidden",children:[e.jsx("div",{className:"absolute top-10 left-10 w-28 h-28 bg-yellow-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow"}),e.jsx("div",{className:"absolute bottom-10 right-10 w-36 h-36 bg-blue-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow animation-delay-1000"}),e.jsx(N,{href:`/admin/${s}/play`,className:"absolute top-6 left-6 text-6xl animate-bounce z-20","aria-label":"Go back home",children:"🏡"}),e.jsx("h1",{className:"text-6xl font-extrabold text-white mb-8 drop-shadow-lg animate-fadeInDown text-center px-4",children:"💖 Let's Be Friends! 💖"}),y?e.jsx("div",{className:"text-white text-4xl font-bold animate-pulse",children:"Loading friendship activities..."}):f?e.jsx("div",{className:"text-red-700 text-3xl font-bold mb-4",children:f}):e.jsx("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl w-full relative z-10",children:g.map(t=>e.jsxs("button",{onClick:()=>j(t),className:"rounded-3xl p-5 bg-white shadow-xl transform hover:scale-105 active:scale-95 transition-all duration-300 ease-out flex flex-col items-center justify-between border-4 border-white border-opacity-50 group",children:[e.jsx("div",{className:"text-7xl mb-4 group-hover:animate-heartbeat animate-pop",children:t.icon}),e.jsx("p",{className:"text-3xl font-bold text-red-800 text-center leading-tight group-hover:text-red-600 transition-colors px-2",children:t.title})]},t.id))}),e.jsx("audio",{ref:r,className:"hidden"}),e.jsx("p",{className:"mt-12 text-2xl text-white opacity-90 animate-fadeInUp text-center px-4",children:"Explore ways to be a great friend! 🤗"}),e.jsx("style",{jsx:!0,children:`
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

        @keyframes heartbeat {
          0%, 100% { transform: scale(1); }
          15% { transform: scale(1.05); }
          30% { transform: scale(1); }
          45% { transform: scale(1.05); }
          60% { transform: scale(1); }
        }
        .animate-heartbeat {
          animation: heartbeat 1.5s ease-in-out infinite;
        }

        @keyframes pop {
          0% { transform: scale(0.8); opacity: 0; }
          70% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-pop {
          animation: pop 0.5s ease-out;
        }
      `})]})}export{L as default};
