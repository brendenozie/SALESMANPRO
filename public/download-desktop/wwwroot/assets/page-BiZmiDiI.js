import{aj as v,ad as z,r as t,j as e,L as k}from"./index-D-R07P8a.js";const r=[{id:"shape-match",slug:"shape-match",type:"Shape Match",icon:"🔺"},{id:"animal-shadows",slug:"animal-shadows",type:"Animal Shadows",icon:"🦊"},{id:"number-order",slug:"number-order",type:"Number Order",icon:"🔢"}];function P(){const g=v(),c=z(),s=Array.isArray(c.slug)?c.slug[0]:c.slug||"",n=t.useRef(null),[y,o]=t.useState(r),[h,d]=t.useState(!0),[u,b]=t.useState(null);t.useEffect(()=>{(async()=>{var l;d(!0),b(null);try{const m=await fetch(`/api/admin/activities?companySlug=${s}&type=puzzle-play`);if(m.ok){const p=await m.json(),f=((l=p==null?void 0:p.data)==null?void 0:l.activities)||[];if(f.length>0){const j=f.map(i=>{var x;return{id:i.id,slug:i.id,type:i.title,icon:((x=i.activityType)==null?void 0:x.icon)||"🧩"}});o(j)}else o(r)}else o(r)}catch{o(r)}finally{d(!1)}})()},[s]);const w=a=>{n.current&&(n.current.src="/audio/puzzle-click.mp3",n.current.play().catch(l=>console.error("Error playing sound:",l))),g.push(`/admin/${s}/play/puzzle-play/${a}`)};return e.jsxs("div",{className:"min-h-screen bg-gradient-to-br from-blue-300 to-purple-400 p-6 flex flex-col items-center justify-center relative overflow-hidden",children:[e.jsx("div",{className:"absolute top-1/4 left-1/4 w-48 h-48 bg-yellow-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow"}),e.jsx("div",{className:"absolute bottom-1/4 right-1/4 w-56 h-56 bg-pink-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow animation-delay-1000"}),e.jsx("div",{className:"absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 bg-green-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow animation-delay-2000"}),e.jsx(k,{href:`/admin/${s}/play`,className:"absolute top-6 left-6 text-6xl animate-bounce z-20","aria-label":"Go back to play",children:"🏡"}),e.jsx("h1",{className:"text-7xl font-extrabold text-white mb-12 drop-shadow-lg animate-fadeInDown text-center px-4",children:"Pick a Puzzle! 🤔"}),h?e.jsx("div",{className:"text-white text-4xl font-bold animate-pulse",children:"Loading puzzles..."}):u?e.jsx("div",{className:"text-red-700 text-3xl font-bold mb-4",children:u}):e.jsx("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl w-full relative z-10",children:y.map(a=>e.jsxs("button",{onClick:()=>w(a.slug),className:"rounded-3xl p-5 bg-white shadow-xl transform hover:scale-105 active:scale-95 transition-all duration-300 ease-out flex flex-col items-center justify-between border-4 border-white border-opacity-50 group",children:[e.jsx("div",{className:"text-7xl mb-4 group-hover:animate-wiggle-strong animate-pop",children:a.icon}),e.jsx("p",{className:"text-3xl font-bold text-green-800 text-center leading-tight group-hover:text-green-600 transition-colors px-2",children:a.type})]},a.id))}),e.jsx("p",{className:"mt-16 text-3xl text-white opacity-90 animate-fadeInUp text-center px-4",children:"Choose an adventure and let's have fun! 🎉"}),e.jsx("audio",{ref:n,className:"hidden"}),e.jsx("style",{jsx:!0,children:`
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

        @keyframes pop-once {
          0% { transform: scale(1); }
          50% { transform: scale(1.15); }
          100% { transform: scale(1); }
        }
        .animate-pop-once {
          animation: pop-once 0.3s ease-out;
        }

        @keyframes bounce-slow {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        .animate-bounce-slow {
          animation: bounce-slow 2.5s infinite ease-in-out;
        }

        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 5s linear infinite;
        }

        @keyframes pulse-light {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.8; }
        }
        .animate-pulse-light {
          animation: pulse-light 2s infinite ease-in-out;
        }

        @keyframes wiggle-strong {
          0%, 100% { transform: rotate(-5deg); }
          50% { transform: rotate(5deg); }
        }
        .animate-wiggle-strong {
          animation: wiggle-strong 0.2s infinite alternate;
        }

        @keyframes pop { /* For initial pop of puzzle icons */
          0% { transform: scale(0.8); opacity: 0; }
          70% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-pop {
          animation: pop 0.5s ease-out;
        }
      `})]})}export{P as default};
