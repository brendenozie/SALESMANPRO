import{aj as j,ad as U,r as s,j as e,L as S}from"./index-D-R07P8a.js";const n=[{id:"the-little-bear",slug:"the-little-bear",title:"The Little Bear Who Lost His Roar",imageUrl:"https://placehold.co/400x300/A78BFA/ffffff?text=Bear+Story",audioUrl:"/audio/bear-roar.mp3"},{id:"brave-princess-lily",slug:"brave-princess-lily",title:"Brave Princess Lily",imageUrl:"https://placehold.co/400x300/F472B6/ffffff?text=Princess+Story",audioUrl:"/audio/princess-lily.mp3"},{id:"the-giggle-monster",slug:"the-giggle-monster",title:"The Giggle Monster",imageUrl:"https://placehold.co/400x300/60A5FA/ffffff?text=Monster+Story",audioUrl:"/audio/giggle-monster.mp3"}];function k(){const h=j(),c=U(),l=Array.isArray(c.slug)?c.slug[0]:c.slug||"",o=s.useRef(null),[g,r]=s.useState(n),[b,f]=s.useState(!0),[p,y]=s.useState(null);s.useEffect(()=>{(async()=>{var i;f(!0),y(null);try{const d=await fetch(`/api/admin/activities?companySlug=${l}&type=story-time`);if(d.ok){const m=await d.json(),u=((i=m==null?void 0:m.data)==null?void 0:i.activities)||[];if(u.length>0){const v=u.map(a=>{var x;return{id:a.id,slug:a.id,title:a.title,imageUrl:((x=a.mediaAsset)==null?void 0:x.url)||`https://placehold.co/400x300/A78BFA/ffffff?text=${encodeURIComponent(a.title)}`,audioUrl:null}});r(v)}else r(n)}else r(n)}catch{r(n)}finally{f(!1)}})()},[l]);const w=t=>{o.current&&t.audioUrl&&(o.current.src=t.audioUrl,o.current.play().catch(i=>console.error("Error playing preview sound:",i))),h.push(`/admin/${l}/play/story-time/${t.slug||t.id}`)};return e.jsxs("div",{className:"min-h-screen bg-gradient-to-br from-purple-200 to-indigo-300 p-6 flex flex-col items-center justify-center relative overflow-hidden",children:[e.jsx("div",{className:"absolute top-10 left-10 w-24 h-24 bg-yellow-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow"}),e.jsx("div",{className:"absolute bottom-10 right-10 w-32 h-32 bg-pink-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow animation-delay-1000"}),e.jsx(S,{href:`/admin/${l}/play`,className:"absolute top-6 left-6 text-6xl animate-bounce z-20","aria-label":"Go back home",children:"🏡"}),e.jsx("h1",{className:"text-6xl font-extrabold text-white mb-8 drop-shadow-lg animate-fadeInDown text-center px-4",children:"📖 Story Time Adventures! 📖"}),b?e.jsx("div",{className:"text-white text-4xl font-bold animate-pulse",children:"Loading stories..."}):p?e.jsx("div",{className:"text-red-700 text-3xl font-bold mb-4",children:p}):e.jsx("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl w-full relative z-10",children:g.map(t=>e.jsxs("button",{onClick:()=>w(t),className:"relative rounded-3xl p-5 bg-white shadow-xl transform hover:scale-105 active:scale-95 transition-all duration-300 ease-out flex flex-col items-center justify-between border-4 border-white border-opacity-50",children:[e.jsx("img",{src:t.imageUrl,alt:t.title,className:"w-full h-auto max-h-64 object-cover rounded-2xl mb-4 shadow-lg group-hover:shadow-xl transition-shadow"}),e.jsx("p",{className:"text-3xl font-bold text-purple-800 text-center leading-tight group-hover:text-purple-600 transition-colors px-2",children:t.title})]},t.id))}),e.jsx("audio",{ref:o,className:"hidden"}),e.jsx("p",{className:"mt-12 text-2xl text-white opacity-90 animate-fadeInUp text-center px-4",children:"Tap a book to start a new adventure! ✨"}),e.jsx("style",{jsx:!0,children:`
        @keyframes blob-slow {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(20px, -30px) scale(1.1); }
          50% { transform: translate(0, 20px) scale(0.9); }
          75% { transform: translate(-20px, -10px) scale(1.05); }
        }
        .animate-blob-slow {
          animation: blob-slow 10s infinite ease-in-out;
        }

        @keyframes grow-bounce {
          0% { transform: scale(0.8); opacity: 0; }
          50% { transform: scale(1.2); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .animate-grow-bounce {
          animation: grow-bounce 0.6s ease-out;
        }

        @keyframes slideInUp {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        .animate-slideInUp {
          animation: slideInUp 0.7s ease-out forwards;
        }

        @keyframes pop {
          0% { transform: scale(0.8); opacity: 0; }
          70% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-pop {
          animation: pop 0.5s ease-out;
        }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out forwards;
        }
      `})]})}export{k as default};
