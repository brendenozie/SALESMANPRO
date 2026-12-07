import{r as h,j as e,T as u,aL as j,aS as o,aQ as g,i as N}from"./index-D-R07P8a.js";function y({isOpen:c,onClose:r,data:t}){const i=h.useRef(null);if(!c)return null;const d=t.schoolName||"Mount Moriah International School",a=t.certificateNumber||`CERT-${new Date().getFullYear()}-${Math.floor(1e4+Math.random()*9e4)}`,x=t.date||new Date().toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"}),l=()=>{window.print()},m=()=>{if(!i.current)return;const p=i.current.innerHTML,f=`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Certificate_${a}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 10mm;
    }
    body {
      font-family: 'Times New Roman', Times, Georgia, serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  </style>
</head>
<body>
  ${p}
</body>
</html>`,b=new Blob([f],{type:"text/html"}),n=URL.createObjectURL(b),s=document.createElement("a");s.href=n,s.download=`Certificate_${a}.html`,document.body.appendChild(s),s.click(),document.body.removeChild(s),URL.revokeObjectURL(n)};return e.jsxs("div",{className:"fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto",children:[e.jsx("style",{jsx:!0,global:!0,children:`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #active-printable-certificate,
          #active-printable-certificate * {
            visibility: visible !important;
          }
          #active-printable-certificate {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 12mm 16mm !important;
            background: #ffffff !important;
            box-shadow: none !important;
            border: 4px double #1e293b !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: A4 landscape;
            margin: 8mm;
          }
        }
      `}),e.jsxs("div",{className:"relative w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-4",children:[e.jsxs("div",{className:"flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50 shrink-0",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("span",{className:"p-1.5 rounded-lg bg-slate-200 text-slate-800",children:e.jsx(u,{className:"w-4 h-4"})}),e.jsxs("div",{children:[e.jsx("h3",{className:"text-xs font-bold text-slate-900 uppercase tracking-wider",children:"Official Academic Certificate"}),e.jsxs("p",{className:"text-[11px] font-mono text-slate-500",children:["#",a]})]})]}),e.jsxs("div",{className:"flex items-center gap-2",children:[t.studentId&&t.companySlug&&e.jsxs("button",{onClick:()=>{window.location.href=`/admin/${t.companySlug}/pdf-editor?sourceType=CERTIFICATE&sourceId=${encodeURIComponent(t.studentId)}`},className:"inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition",children:[e.jsx(j,{className:"w-4 h-4"}),e.jsx("span",{children:"Edit PDF"})]}),e.jsxs("button",{onClick:l,className:"inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition",children:[e.jsx(o,{className:"w-4 h-4"}),e.jsx("span",{children:"Print Certificate"})]}),e.jsxs("button",{onClick:m,className:"inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition",children:[e.jsx(g,{className:"w-4 h-4"}),e.jsx("span",{children:"Export HTML"})]}),e.jsx("button",{onClick:r,className:"p-1.5 text-slate-400 hover:text-slate-800 rounded-lg transition ml-1",title:"Close",children:e.jsx(N,{className:"w-4 h-4"})})]})]}),e.jsx("div",{className:"overflow-x-auto p-4 sm:p-8 bg-slate-100/70 flex justify-center",children:e.jsxs("div",{id:"active-printable-certificate",ref:i,className:"w-full max-w-[840px] bg-white p-10 sm:p-14 border-4 border-double border-slate-800 text-slate-900 shadow-sm relative flex flex-col justify-between",style:{minHeight:"560px"},children:[e.jsxs("div",{className:"text-center space-y-1.5",children:[e.jsx("div",{className:"text-[10px] font-sans font-bold uppercase tracking-widest text-slate-500",children:"Department of Academic Affairs & Early Childhood Development"}),e.jsx("h1",{className:"text-2xl sm:text-3xl font-serif font-black uppercase tracking-wider text-slate-900",children:d}),e.jsxs("div",{className:"flex items-center justify-center gap-3 py-1",children:[e.jsx("span",{className:"h-px w-20 bg-slate-400"}),e.jsx("span",{className:"text-[11px] font-serif uppercase tracking-widest text-slate-600 font-semibold",children:"Excellence • Integrity • Discovery"}),e.jsx("span",{className:"h-px w-20 bg-slate-400"})]})]}),e.jsxs("div",{className:"text-center my-4 space-y-1",children:[e.jsx("h2",{className:"text-2xl sm:text-3xl font-serif italic text-slate-800 font-bold",children:"Certificate of Merit & Achievement"}),e.jsx("p",{className:"text-xs font-sans text-slate-500 uppercase tracking-widest",children:"This official testimonial is conferred upon"})]}),e.jsx("div",{className:"text-center my-3",children:e.jsx("div",{className:"inline-block border-b-2 border-slate-900 pb-1 px-12",children:e.jsx("h3",{className:"text-3xl sm:text-4xl font-serif font-bold text-slate-950 tracking-tight",children:t.studentName||"Distinguished Scholar"})})}),e.jsxs("div",{className:"text-center my-3 max-w-xl mx-auto space-y-2",children:[e.jsx("p",{className:"text-xs sm:text-sm font-sans text-slate-700 leading-relaxed",children:"in recognition of outstanding participation, demonstrated competency, and successful completion of the curricular assessment program:"}),e.jsx("div",{className:"inline-block px-4 py-1.5 bg-slate-50 border border-slate-300 rounded font-serif font-bold text-sm sm:text-base text-slate-900",children:t.activityTitle})]}),t.artworkDataUrl&&e.jsx("div",{className:"my-2 flex justify-center",children:e.jsx("img",{src:t.artworkDataUrl,alt:"Portfolio Work",className:"max-h-20 border border-slate-300 p-1 rounded"})}),e.jsxs("div",{className:"pt-8 mt-4 border-t border-slate-300 grid grid-cols-3 gap-8 text-center text-xs",children:[e.jsxs("div",{children:[e.jsx("div",{className:"border-b border-slate-400 pb-8 mb-1"}),e.jsx("span",{className:"font-serif font-bold text-slate-900 block",children:"Class Teacher / Mentor"}),e.jsx("span",{className:"text-[10px] font-sans text-slate-500",children:"Instructor Signature"})]}),e.jsxs("div",{className:"flex flex-col items-center justify-end",children:[e.jsx("div",{className:"w-16 h-16 rounded-full border-2 border-double border-slate-700 flex flex-col items-center justify-center p-1 mb-1",children:e.jsxs("span",{className:"text-[7px] font-bold uppercase tracking-wider text-slate-700 text-center leading-tight",children:["OFFICIAL",e.jsx("br",{}),"ACADEMY",e.jsx("br",{}),"SEAL"]})}),e.jsxs("span",{className:"text-[9px] font-mono text-slate-500",children:["NO: ",a]})]}),e.jsxs("div",{children:[e.jsx("div",{className:"border-b border-slate-400 pb-8 mb-1"}),e.jsx("span",{className:"font-serif font-bold text-slate-900 block",children:"Head of School / Director"}),e.jsxs("span",{className:"text-[10px] font-sans text-slate-500",children:["Date: ",x]})]})]})]})}),e.jsxs("div",{className:"p-4 border-t border-slate-200 bg-white flex justify-between items-center shrink-0",children:[e.jsx("button",{onClick:r,className:"px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition",children:"Close"}),e.jsxs("button",{onClick:l,className:"inline-flex items-center gap-1.5 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition shadow-sm",children:[e.jsx(o,{className:"w-4 h-4"}),e.jsx("span",{children:"Print Official Certificate"})]})]})]})]})}export{y as P};
