import{aj as D,ad as N,r,j as e,L as k}from"./index-D-R07P8a.js";const l=[{id:"sample-1",slug:"happy-sun",title:"Draw a Happy Sun!",icon:"☀️",introAudio:"/audio/sun-drawing-intro.mp3",description:"Start with a big circle and a smile!"},{id:"sample-2",slug:"favorite-animal",title:"Draw Your Favorite Animal!",icon:"🦁",introAudio:"/audio/animal-drawing-intro.mp3",description:"What animal do you love the most?"},{id:"sample-3",slug:"rainbow",title:"Draw a Rainbow!",icon:"🌈",introAudio:"/audio/rainbow-drawing-intro.mp3",description:"Red, orange, yellow, green, blue, indigo, violet!"},{id:"sample-4",slug:"free-draw",title:"Free Draw!",icon:"🖍️",introAudio:"/audio/free-draw-intro.mp3",description:"Draw anything your imagination can dream up!"}];function I(){const w=D(),d=N(),i=Array.isArray(d.slug)?d.slug[0]:d.slug||"",n=r.useRef(null),[y,o]=r.useState(l),[h,p]=r.useState(!0),[g,b]=r.useState(null);r.useEffect(()=>{(async()=>{var s;p(!0),b(null);try{const c=await fetch(`/api/admin/activities?companySlug=${encodeURIComponent(i)}&type=drawing`);if(c.ok){const m=await c.json(),u=((s=m==null?void 0:m.data)==null?void 0:s.activities)||[];if(Array.isArray(u)&&u.length>0){const v=u.map(t=>{var f,x;return{id:t.id,slug:t.id,title:t.title,icon:((f=t.activityType)==null?void 0:f.icon)||"🎨",introAudio:((x=t.mediaAsset)==null?void 0:x.url)||null,description:t.description||t.instructions||"Express your imagination with colors!"}});o(v)}else o(l)}else o(l)}catch{o(l)}finally{p(!1)}})()},[i]);const j=a=>{n.current&&(n.current.src=a.introAudio||"/audio/drawing-click.mp3",n.current.play().catch(s=>console.error("Error playing drawing sound:",s))),w.push(`/admin/${i}/play/drawing/${a.slug||a.id}`)};return e.jsxs("div",{className:"min-h-screen bg-gradient-to-br from-blue-200 to-cyan-300 p-6 flex flex-col items-center justify-center relative overflow-hidden",children:[e.jsx("div",{className:"absolute top-10 left-10 w-32 h-32 bg-pink-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow"}),e.jsx("div",{className:"absolute bottom-10 right-10 w-40 h-40 bg-purple-300 rounded-full mix-blend-multiply filter blur-xl opacity-60 animate-blob-slow animation-delay-1000"}),e.jsx(k,{href:i?`/admin/${i}/play`:"/play",className:"absolute top-6 left-6 text-6xl animate-bounce z-20","aria-label":"Go back home",children:"🏡"}),e.jsx("h1",{className:"text-6xl font-extrabold text-white mb-8 drop-shadow-lg animate-fadeInDown text-center px-4",children:"🎨 Time to Draw and Create! 🎨"}),h?e.jsx("div",{className:"text-white text-4xl font-bold animate-pulse",children:"Loading drawing ideas..."}):g?e.jsx("div",{className:"text-red-700 text-3xl font-bold mb-4",children:g}):e.jsx("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 max-w-6xl w-full relative z-10",children:y.map(a=>e.jsxs("button",{onClick:()=>j(a),className:"rounded-3xl p-5 bg-white shadow-xl transform hover:scale-105 active:scale-95 transition-all duration-300 ease-out flex flex-col items-center justify-between border-4 border-white border-opacity-50 group",children:[e.jsx("div",{className:"text-7xl mb-4 group-hover:animate-jiggle-strong animate-pop",children:a.icon}),e.jsx("p",{className:"text-3xl font-bold text-blue-800 text-center leading-tight group-hover:text-blue-600 transition-colors px-2",children:a.title}),a.description&&e.jsx("p",{className:"text-xl text-gray-500 mt-2 px-2 text-center",children:a.description})]},a.id))}),e.jsx("audio",{ref:n,className:"hidden"}),e.jsx("p",{className:"mt-12 text-2xl text-white opacity-90 animate-fadeInUp text-center px-4",children:"Pick an idea or draw anything you like! 🖌️"}),e.jsx("style",{jsx:!0,children:`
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

        @keyframes jiggle-strong {
          0%, 100% { transform: rotate(-3deg); }
          25% { transform: rotate(3deg); }
          50% { transform: rotate(-3deg); }
          75% { transform: rotate(3deg); }
        }
        .animate-jiggle-strong {
          animation: jiggle-strong 0.2s infinite alternate;
        }

        @keyframes pop {
          0% { transform: scale(0.8); opacity: 0; }
          70% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-pop {
          animation: pop 0.5s ease-out;
        }
      `})]})}export{I as default};
