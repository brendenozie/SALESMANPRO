import{r as l,bt as ie,j as e,ag as ne,c as le,w as G,aS as de,X as oe,an as ce,s as O,f as I,o as xe,t as he,b1 as me,b3 as pe,aG as be,d as ge,aV as fe}from"./index-D-R07P8a.js";import{F as ue}from"./FunnelIcon-BtwvvJvr.js";const P=[{id:"shelf-58x40",name:"Standard Shelf Edge",dimensions:"58 × 40 mm",widthMm:58,heightMm:40,description:"Retail shelf talker with large bold price, physical barcode and optional Ghuba QR"},{id:"compact-40x28",name:"Compact Product Sticker",dimensions:"40 × 28 mm",widthMm:40,heightMm:28,description:"Compact adhesive label for cosmetics, jewelry, accessories"},{id:"warehouse-80x50",name:"Warehouse Bin / Pallet Tag",dimensions:"80 × 50 mm",widthMm:80,heightMm:50,description:"Large format for inventory bins, apparel hangtags and electronics"},{id:"a4-sheet",name:"A4 Sticker Sheet (24-up)",dimensions:"A4 Sheet (3×8 grid)",widthMm:70,heightMm:37,description:"Standard laser/inkjet A4 label sheets (3 columns × 8 rows)",isSheet:!0}];function K(v,c=180,$=40){const m=(v||"000000").replace(/[^a-zA-Z0-9_-]/g,"");let b="11010010000";for(let h=0;h<m.length;h++){const u=((m.charCodeAt(h)*17+11)%64).toString(2).padStart(6,"0");b+=u.split("").map(j=>j==="1"?"11":"0").join("")}b+="1100011101011";const C=c/b.length;let L="";for(let h=0;h<b.length;h++)b[h]==="1"&&(L+=`<rect x="${(h*C).toFixed(1)}" y="0" width="${Math.max(1,C*.95).toFixed(1)}" height="${$}" fill="#000" />`);return`<svg xmlns="http://www.w3.org/2000/svg" width="${c}" height="${$}" viewBox="0 0 ${c} ${$}" style="display:block;margin:0 auto;">${L}</svg>`}function ve({companyId:v,companyName:c,slug:$,currency:m="KES"}){var U,Q;const[b,C]=l.useState([]),[L,h]=l.useState(!0),[R,E]=l.useState(""),[u,j]=l.useState("all"),[d,k]=l.useState([]),[p,V]=l.useState("shelf-58x40"),[y,W]=l.useState(!0),[w,_]=l.useState(!0),[N,H]=l.useState(!0),[g,Y]=l.useState(!1),[f,X]=l.useState(""),[A,M]=l.useState(!1),[Z,F]=l.useState(!1),[z,J]=l.useState({});l.useEffect(()=>{async function t(){var a;h(!0);try{const n=await(await fetch(`/api/admin/inventory/label-products?companyId=${v}&source=${u}&limit=250`)).json();(a=n.data)!=null&&a.results&&C(n.data.results)}catch(s){console.error("Failed to load inventory label products:",s)}finally{h(!1)}}t()},[v,u]),l.useEffect(()=>{g&&d.forEach(async({product:t})=>{const a=t.marketplaceUrl||`https://ghuba.store/p/${t.id}`;if(!z[t.id])try{const s=await ie.toDataURL(a,{width:100,margin:1});J(n=>({...n,[t.id]:s}))}catch(s){console.warn("Failed generating QR code for product:",t.id,s)}})},[d,g,z]);const S=l.useMemo(()=>{const t=R.toLowerCase().trim();return t?b.filter(a=>a.name.toLowerCase().includes(t)||a.sku&&a.sku.toLowerCase().includes(t)||a.barcode&&a.barcode.toLowerCase().includes(t)||a.category&&a.category.toLowerCase().includes(t)):b},[b,R]),ee=t=>{k(a=>{const s=a.findIndex(n=>n.product.id===t.id);if(s>=0){const n=[...a];return n[s].quantity+=1,n}return[...a,{product:t,quantity:1}]})},te=()=>{const t=S.filter(a=>(a.quantity??0)>0).map(a=>({product:a,quantity:Math.max(1,Math.min(a.quantity||1,100))}));if(t.length===0){const a=S.map(s=>({product:s,quantity:1}));k(a);return}k(t)},T=(t,a)=>{k(s=>s.map(n=>{if(n.product.id===t){const x=n.quantity+a;return x>0?{...n,quantity:x}:null}return n}).filter(Boolean))},ae=t=>{k(a=>a.filter(s=>s.product.id!==t))},D=l.useMemo(()=>d.reduce((t,a)=>t+a.quantity,0),[d]),se=l.useCallback(()=>{const t=P.find(s=>s.id===p)||P[0],a=d.flatMap(({product:s,quantity:n})=>{const x=s.barcode||s.sku||`SKU-${s.id.slice(-8).toUpperCase()}`,r=K(x,160,34),o=z[s.id]||"";return Array.from({length:n},()=>p==="compact-40x28"?`
              <div class="label-card compact">
                <div class="label-header">${y?c:""}</div>
                <div class="product-title">${s.name}</div>
                <div class="barcode-wrap">${r}</div>
                <div class="code-and-price">
                  <span class="code">${N?x:""}</span>
                  ${w?`<span class="price">${m} ${(s.price||0).toLocaleString()}</span>`:""}
                </div>
              </div>
            `:p==="warehouse-80x50"?`
              <div class="label-card warehouse">
                <div class="wh-header">
                  <span class="store-name">${c}</span>
                  <span class="category-badge">${s.category||"INVENTORY"}</span>
                </div>
                <div class="wh-body">
                  <div class="wh-left">
                    <div class="product-title-large">${s.name}</div>
                    <div class="wh-sku">SKU: <strong>${s.sku||x}</strong></div>
                    ${f?`<div class="promo-text">${f}</div>`:""}
                    ${w?`<div class="wh-price">${m} ${(s.price||0).toLocaleString()}</div>`:""}
                  </div>
                  ${g&&o?`
                    <div class="wh-qr">
                      <img src="${o}" width="56" height="56" />
                      <span class="qr-label">Ghuba Link</span>
                    </div>`:""}
                </div>
                <div class="barcode-wrap-large">${r}</div>
                <div class="barcode-text">${x}</div>
              </div>
            `:`
            <div class="label-card shelf ${g&&o?"has-qr":""}">
              <div class="label-header">
                <span class="store-name">${y?c:""}</span>
                ${f?`<span class="promo-badge">${f}</span>`:""}
              </div>
              <div class="product-title">${s.name}</div>
              
              <div class="shelf-main-content">
                <div class="shelf-price-and-barcode">
                  <div class="price-row">
                    ${w?`<span class="currency">${m}</span><span class="big-price">${(s.price||0).toLocaleString()}</span>`:""}
                    <span class="vat-tag">VAT INCL</span>
                  </div>
                  <div class="barcode-wrap">${r}</div>
                  <div class="code-row">
                    <span class="barcode-number">${N?x:""}</span>
                    ${s.category?`<span class="cat-pill">${s.category}</span>`:""}
                  </div>
                </div>

                ${g&&o?`
                  <div class="shelf-qr-box">
                    <img src="${o}" width="42" height="42" />
                    <span class="qr-caption">Ghuba Store</span>
                  </div>`:""}
              </div>
            </div>
          `)}).join("");return`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Labels - ${c}</title>
          <style>
            @page {
              size: ${t.isSheet?"A4 portrait":`${t.widthMm}mm ${t.heightMm}mm`};
              margin: ${t.isSheet?"8mm":"0"};
            }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              color: #000;
              background: #fff;
            }
            .labels-container {
              display: ${t.isSheet?"grid":"block"};
              grid-template-columns: ${t.isSheet?"repeat(3, 1fr)":"none"};
              gap: ${t.isSheet?"4mm":"0"};
              padding: ${t.isSheet?"4mm":"0"};
            }
            .label-card {
              page-break-after: ${t.isSheet?"auto":"always"};
              width: ${t.isSheet?"100%":`${t.widthMm}mm`};
              height: ${t.isSheet?"35mm":`${t.heightMm}mm`};
              padding: 2.2mm;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              border: ${t.isSheet?"1px dashed #ccc":"none"};
              overflow: hidden;
            }
            .label-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 7.5pt;
              font-weight: 700;
              text-transform: uppercase;
              color: #444;
              line-height: 1;
            }
            .product-title {
              font-size: 8.5pt;
              font-weight: 700;
              line-height: 1.15;
              max-height: 2.3em;
              overflow: hidden;
              margin: 0.8mm 0;
            }
            .shelf-main-content {
              display: flex;
              align-items: flex-end;
              justify-content: space-between;
              gap: 2mm;
            }
            .shelf-price-and-barcode {
              flex: 1;
            }
            .shelf-qr-box {
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              border-left: 1px dashed #bbb;
              padding-left: 1.5mm;
            }
            .shelf-qr-box img {
              display: block;
            }
            .qr-caption {
              font-size: 5pt;
              font-weight: bold;
              text-transform: uppercase;
              color: #555;
              margin-top: 1px;
            }
            .price-row {
              display: flex;
              align-items: baseline;
              gap: 2px;
              margin: 0.2mm 0;
            }
            .currency { font-size: 8pt; font-weight: 700; color: #111; }
            .big-price { font-size: 13.5pt; font-weight: 900; letter-spacing: -0.5px; }
            .vat-tag { font-size: 5.5pt; font-weight: 600; color: #666; margin-left: auto; align-self: flex-end; }
            .barcode-wrap { text-align: center; margin: 0.4mm 0; }
            .barcode-wrap svg { max-width: 98%; height: 20px; margin: 0 auto; }
            .code-row {
              display: flex;
              justify-content: space-between;
              font-size: 6.5pt;
              font-family: monospace;
              color: #333;
            }
            .cat-pill { font-size: 5.5pt; text-transform: uppercase; background: #eee; padding: 1px 3px; border-radius: 2px; }
            .promo-badge { font-size: 6pt; background: #000; color: #fff; padding: 1px 4px; border-radius: 2px; }

            .label-card.compact { padding: 1.5mm; }
            .label-card.compact .product-title { font-size: 7pt; max-height: 1.2em; white-space: nowrap; }
            .label-card.compact .barcode-wrap svg { height: 17px; }
            .label-card.compact .code-and-price { display: flex; justify-content: space-between; align-items: baseline; font-size: 6pt; font-family: monospace; }
            .label-card.compact .price { font-size: 7.5pt; font-weight: 800; font-family: sans-serif; }

            .label-card.warehouse { padding: 3mm; }
            .wh-header { display: flex; justify-content: space-between; font-size: 8pt; font-weight: bold; border-bottom: 1px solid #000; padding-bottom: 1mm; margin-bottom: 1.5mm; }
            .wh-body { display: flex; justify-content: space-between; gap: 2mm; flex: 1; }
            .wh-left { flex: 1; }
            .product-title-large { font-size: 10.5pt; font-weight: 800; line-height: 1.1; margin-bottom: 1mm; }
            .wh-sku { font-size: 8pt; font-family: monospace; }
            .wh-price { font-size: 15pt; font-weight: 900; margin-top: 1.5mm; }
            .wh-qr { text-align: center; }
            .wh-qr img { border: 1px solid #eee; display: block; }
            .wh-qr .qr-label { font-size: 6pt; font-weight: bold; text-transform: uppercase; display: block; margin-top: 2px; color: #444; }
            .barcode-wrap-large svg { max-width: 95%; height: 26px; margin: 1mm auto 0; }
            .barcode-text { text-align: center; font-size: 7pt; font-family: monospace; }
          </style>
        </head>
        <body>
          <div class="labels-container">
            ${a}
          </div>
        </body>
      </html>
    `},[d,p,y,c,w,m,N,f,g,z]),re=async()=>{var a,s,n;if(d.length===0)return;M(!0),F(!1);const t=se();try{const x={protocolVersion:1,jobId:`LBL-${Date.now()}`,actionKey:"BARCODE_LABEL",documentType:"BARCODE_LABEL",documentId:`BATCH-${Date.now()}`,companyId:v,createdAt:new Date().toISOString(),document:{number:`LBL-${Date.now()}`,date:new Date().toISOString(),cashierName:"Inventory Manager",orderType:"PRODUCT_LABEL",items:d.map(({product:r,quantity:o})=>({name:r.name,sku:r.sku||r.barcode||r.id,quantity:o,price:Number(r.price||0),total:Number(r.price||0)*o})),totals:{subtotal:0,total:0,currency:m},footer:`${c} • Product Labels`}};await fe(x,t),F(!0),setTimeout(()=>F(!1),3e3)}catch(x){console.error("Print labels failed:",x);const r=document.createElement("iframe");r.style.position="fixed",r.style.right="0",r.style.bottom="0",r.style.width="0",r.style.height="0",r.style.border="0",document.body.appendChild(r);const o=(a=r.contentWindow)==null?void 0:a.document;o&&(o.open(),o.write(t),o.close(),(s=r.contentWindow)==null||s.focus(),(n=r.contentWindow)==null||n.print(),setTimeout(()=>document.body.removeChild(r),2e3))}finally{M(!1)}},i=(U=d[0])==null?void 0:U.product,B=(i==null?void 0:i.barcode)||(i==null?void 0:i.sku)||(i!=null&&i.id?`SKU-${i.id.slice(-8).toUpperCase()}`:"12345678"),q=i?z[i.id]:"";return e.jsx("div",{className:"min-h-screen font-sans select-none transition-colors duration-200",children:e.jsxs("div",{className:"min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-800 dark:text-zinc-100 p-4 md:p-6 space-y-6",children:[e.jsxs("div",{className:"flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-zinc-800",children:[e.jsx("div",{children:e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"w-10 h-10 rounded-2xl bg-indigo-600/10 dark:bg-indigo-600/20 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-sm",children:e.jsx(ne,{className:"w-5 h-5"})}),e.jsxs("div",{children:[e.jsx("h1",{className:"text-xl md:text-2xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2",children:"Barcode & Shelf Label Studio"}),e.jsxs("p",{className:"text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-0.5",children:["Generate and dispatch thermal barcode labels and shelf talkers for ",e.jsx("span",{className:"text-slate-900 dark:text-zinc-200 font-semibold",children:c})]})]})]})}),e.jsxs("div",{className:"flex items-center gap-3",children:[Z&&e.jsxs("div",{className:"flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 animate-in fade-in shadow-sm",children:[e.jsx(le,{className:"w-4 h-4"})," Dispatched to Printer!"]}),e.jsx("button",{onClick:re,disabled:d.length===0||A,className:`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg transition-all ${d.length>0&&!A?"bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/25 active:scale-95":"bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 cursor-not-allowed"}`,children:A?e.jsxs(e.Fragment,{children:[e.jsx(G,{className:"w-4 h-4 animate-spin"}),"Dispatching…"]}):e.jsxs(e.Fragment,{children:[e.jsx(de,{className:"w-4 h-4"}),"Print ",D>0?`${D} Labels`:"Labels"]})})]})]}),e.jsxs("div",{className:"grid grid-cols-1 lg:grid-cols-12 gap-6",children:[e.jsxs("div",{className:"lg:col-span-4 bg-white dark:bg-zinc-900/60 rounded-2xl border border-slate-200 dark:border-zinc-800/80 p-4 flex flex-col h-[750px] shadow-sm backdrop-blur-xl",children:[e.jsxs("div",{className:"flex items-center justify-between pb-3 border-b border-slate-200 dark:border-zinc-800",children:[e.jsxs("h2",{className:"text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2",children:[e.jsx(oe,{className:"w-4 h-4 text-indigo-600 dark:text-indigo-400"})," Catalog Products"]}),e.jsx("button",{onClick:te,className:"text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 font-semibold",title:"Add all matching products with their current physical warehouse stock",children:"Add In-Stock"})]}),e.jsxs("div",{className:"mt-3",children:[e.jsxs("div",{className:"flex items-center justify-between mb-1.5",children:[e.jsxs("span",{className:"text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1",children:[e.jsx(ue,{className:"w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400"})," Filter Source:"]}),e.jsxs("span",{className:"text-[11px] text-slate-400 dark:text-zinc-500 font-mono",children:[S.length," items"]})]}),e.jsxs("div",{className:"grid grid-cols-3 gap-1 bg-slate-100 dark:bg-zinc-950 p-1 rounded-xl border border-slate-200 dark:border-zinc-800",children:[e.jsx("button",{type:"button",onClick:()=>j("all"),className:`py-1.5 px-2 text-[11px] font-bold rounded-lg transition text-center truncate ${u==="all"?"bg-indigo-600 text-white shadow":"text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-zinc-900"}`,title:"All Inventory Products (Default)",children:"All Products"}),e.jsx("button",{type:"button",onClick:()=>j("marketplace"),className:`py-1.5 px-2 text-[11px] font-bold rounded-lg transition text-center truncate ${u==="marketplace"?"bg-indigo-600 text-white shadow":"text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-zinc-900"}`,title:"Published on Ghuba Marketplace",children:"Ghuba Live"}),e.jsx("button",{type:"button",onClick:()=>j("inStock"),className:`py-1.5 px-2 text-[11px] font-bold rounded-lg transition text-center truncate ${u==="inStock"?"bg-indigo-600 text-white shadow":"text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-zinc-900"}`,title:"In-Stock Physical Inventory Only",children:"In-Stock"})]})]}),e.jsxs("div",{className:"relative my-3",children:[e.jsx(ce,{className:"w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500"}),e.jsx("input",{type:"text",placeholder:"Search by name, SKU, or barcode…",value:R,onChange:t=>E(t.target.value),className:"w-full bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-zinc-800 rounded-xl pl-10 pr-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all"})]}),e.jsx("div",{className:"flex-1 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar",children:L?e.jsxs("div",{className:"text-center py-16 text-slate-400 dark:text-zinc-500 text-xs flex items-center justify-center gap-2",children:[e.jsx(G,{className:"w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400"}),"Loading inventory catalog…"]}):S.length===0?e.jsx("div",{className:"text-center py-16 text-slate-400 dark:text-zinc-500 text-xs",children:"No matching inventory products found."}):S.map(t=>{const a=d.some(n=>n.product.id===t.id),s=(t.quantity??0)>0;return e.jsxs("div",{onClick:()=>ee(t),className:`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${a?"bg-indigo-50 dark:bg-indigo-950/20 border-indigo-500/50 shadow-sm":"bg-slate-50 dark:bg-zinc-950/40 border-slate-200/80 dark:border-zinc-800/60 hover:border-slate-300 dark:hover:border-zinc-700"}`,children:[e.jsxs("div",{className:"flex-1 min-w-0",children:[e.jsxs("div",{className:"flex items-center gap-1.5 flex-wrap",children:[e.jsx("p",{className:"text-xs font-bold text-slate-900 dark:text-white truncate",children:t.name}),t.isPublishedOnGhuba&&e.jsx("span",{className:"text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60",children:"Ghuba Live"})]}),e.jsxs("div",{className:"flex items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-zinc-400",children:[e.jsx("span",{className:"font-mono text-slate-400 dark:text-zinc-500 text-[10px]",children:t.barcode||t.sku}),e.jsx("span",{children:"•"}),e.jsxs("span",{className:"text-emerald-600 dark:text-emerald-400 font-semibold",children:[m," ",(t.price||0).toLocaleString()]}),e.jsx("span",{children:"•"}),e.jsxs("span",{className:`font-semibold text-[10px] ${s?"text-emerald-600 dark:text-emerald-400":"text-slate-400 dark:text-zinc-500"}`,children:["Stock: ",t.quantity??0]})]})]}),e.jsx("button",{type:"button",className:`p-1.5 rounded-lg border text-xs transition ${a?"bg-indigo-600 text-white border-indigo-500 shadow-sm":"bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-700"}`,children:e.jsx(O,{className:"w-3.5 h-3.5 stroke-[2.5]"})})]},t.id)})})]}),e.jsxs("div",{className:"lg:col-span-4 bg-white dark:bg-zinc-900/60 rounded-2xl border border-slate-200 dark:border-zinc-800/80 p-4 flex flex-col h-[750px] shadow-sm backdrop-blur-xl",children:[e.jsxs("div",{className:"flex items-center justify-between pb-3 border-b border-slate-200 dark:border-zinc-800",children:[e.jsxs("h2",{className:"text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2",children:[e.jsx(I,{className:"w-4 h-4 text-amber-500 dark:text-amber-400"})," Print Queue (",d.length," items)"]}),d.length>0&&e.jsx("button",{onClick:()=>k([]),className:"text-xs text-rose-600 dark:text-rose-400 hover:text-rose-500 dark:hover:text-rose-300 font-semibold",children:"Clear All"})]}),e.jsx("div",{className:"flex-1 overflow-y-auto space-y-2.5 py-3 pr-1 custom-scrollbar",children:d.length===0?e.jsxs("div",{className:"text-center py-20 text-slate-400 dark:text-zinc-500 text-xs",children:[e.jsx(I,{className:"w-8 h-8 mx-auto mb-2 opacity-40"}),"Click items in the catalog to add them to your label print batch."]}):d.map(({product:t,quantity:a})=>e.jsxs("div",{className:"p-3 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 shadow-sm",children:[e.jsxs("div",{className:"flex-1 min-w-0",children:[e.jsx("p",{className:"text-xs font-bold text-slate-900 dark:text-white truncate",children:t.name}),e.jsx("p",{className:"text-[11px] font-mono text-slate-500 dark:text-zinc-400",children:t.barcode||t.sku})]}),e.jsxs("div",{className:"flex items-center gap-1.5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-0.5 shadow-sm",children:[e.jsx("button",{onClick:()=>T(t.id,-1),className:"p-1 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition",children:e.jsx(xe,{className:"w-3 h-3"})}),e.jsx("span",{className:"text-xs font-bold text-slate-900 dark:text-white w-6 text-center",children:a}),e.jsx("button",{onClick:()=>T(t.id,1),className:"p-1 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition",children:e.jsx(O,{className:"w-3 h-3"})})]}),e.jsx("button",{onClick:()=>ae(t.id),className:"p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition",children:e.jsx(he,{className:"w-3.5 h-3.5"})})]},t.id))}),e.jsxs("div",{className:"pt-3 border-t border-slate-200 dark:border-zinc-800 space-y-3",children:[e.jsxs("h3",{className:"text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5",children:[e.jsx(me,{className:"w-4 h-4 text-indigo-600 dark:text-indigo-400"})," Label Layout & Elements"]}),e.jsx("div",{className:"grid grid-cols-2 gap-2",children:P.map(t=>e.jsxs("button",{onClick:()=>V(t.id),className:`p-2.5 rounded-xl border text-left transition ${p===t.id?"bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 text-slate-900 dark:text-white shadow-sm":"bg-slate-50 dark:bg-zinc-950/40 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-zinc-700"}`,children:[e.jsx("p",{className:"text-xs font-bold leading-tight",children:t.name}),e.jsx("p",{className:"text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5",children:t.dimensions})]},t.id))}),e.jsxs("div",{className:"grid grid-cols-2 gap-2 text-xs",children:[e.jsxs("label",{className:"flex items-center gap-2 text-slate-700 dark:text-zinc-300 cursor-pointer font-medium",children:[e.jsx("input",{type:"checkbox",checked:y,onChange:t=>W(t.target.checked),className:"rounded border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-indigo-600 focus:ring-0"}),"Store Header"]}),e.jsxs("label",{className:"flex items-center gap-2 text-slate-700 dark:text-zinc-300 cursor-pointer font-medium",children:[e.jsx("input",{type:"checkbox",checked:w,onChange:t=>_(t.target.checked),className:"rounded border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-indigo-600 focus:ring-0"}),"Retail Price"]}),e.jsxs("label",{className:"flex items-center gap-2 text-slate-700 dark:text-zinc-300 cursor-pointer font-medium",children:[e.jsx("input",{type:"checkbox",checked:N,onChange:t=>H(t.target.checked),className:"rounded border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-indigo-600 focus:ring-0"}),"SKU / Barcode Text"]}),e.jsxs("label",{className:"flex items-center gap-2 text-slate-700 dark:text-zinc-300 cursor-pointer font-medium",title:"Encode public Ghuba Marketplace product link in QR",children:[e.jsx("input",{type:"checkbox",checked:g,onChange:t=>Y(t.target.checked),className:"rounded border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-indigo-600 focus:ring-0"}),e.jsxs("span",{className:"flex items-center gap-1",children:["Ghuba QR Code",e.jsx(pe,{className:"w-3 h-3 text-purple-600 dark:text-purple-400"})]})]})]}),e.jsx("div",{children:e.jsx("input",{type:"text",placeholder:"Promo badge (e.g. SPECIAL OFFER, SALE, NEW)…",value:f,onChange:t=>X(t.target.value.toUpperCase()),maxLength:20,className:"w-full bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all"})})]})]}),e.jsxs("div",{className:"lg:col-span-4 bg-white dark:bg-zinc-900/60 rounded-2xl border border-slate-200 dark:border-zinc-800/80 p-4 flex flex-col h-[750px] shadow-sm backdrop-blur-xl",children:[e.jsxs("div",{className:"flex items-center justify-between pb-3 border-b border-slate-200 dark:border-zinc-800",children:[e.jsxs("h2",{className:"text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2",children:[e.jsx(be,{className:"w-4 h-4 text-emerald-600 dark:text-emerald-400"})," Live Thermal Preview"]}),e.jsx("span",{className:"text-xs text-slate-500 dark:text-zinc-400 font-mono",children:(Q=P.find(t=>t.id===p))==null?void 0:Q.dimensions})]}),e.jsx("div",{className:"flex-1 overflow-y-auto flex items-center justify-center p-4 bg-slate-50 dark:bg-zinc-950/60 rounded-xl my-3 border border-slate-200 dark:border-zinc-800/50",children:d.length===0?e.jsx("div",{className:"text-center text-slate-400 dark:text-zinc-500 text-xs px-4",children:"Select products from the catalog to see a pixel-perfect preview of your physical label."}):e.jsxs("div",{className:"bg-white text-black rounded-lg shadow-xl p-4 transition-all duration-200 select-none border border-zinc-300 flex flex-col justify-between",style:{width:p==="compact-40x28"?"220px":p==="warehouse-80x50"?"320px":"280px",minHeight:p==="compact-40x28"?"150px":p==="warehouse-80x50"?"200px":"180px"},children:[e.jsxs("div",{className:"flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-700",children:[e.jsx("span",{children:y?c:""}),f&&e.jsx("span",{className:"bg-black text-white px-1.5 py-0.5 rounded text-[9px] font-black",children:f})]}),e.jsx("div",{className:"my-1",children:e.jsx("p",{className:"font-extrabold text-xs leading-snug line-clamp-2 text-zinc-900",children:i==null?void 0:i.name})}),w&&e.jsxs("div",{className:"flex items-baseline justify-between my-0.5",children:[e.jsxs("div",{className:"flex items-baseline gap-1",children:[e.jsx("span",{className:"text-[10px] font-bold text-zinc-800",children:m}),e.jsx("span",{className:"text-xl font-black tracking-tight text-black",children:((i==null?void 0:i.price)||0).toLocaleString()})]}),e.jsx("span",{className:"text-[9px] font-bold text-zinc-500 uppercase",children:"VAT INCL"})]}),e.jsxs("div",{className:"flex items-center justify-between gap-2 my-1",children:[e.jsx("div",{className:"flex-1 text-center",dangerouslySetInnerHTML:{__html:K(B,g&&q?150:200,30)}}),g&&q&&e.jsxs("div",{className:"border-l border-zinc-300 pl-2 text-center flex flex-col items-center",children:[e.jsx("img",{src:q,alt:"Ghuba QR",className:"w-10 h-10"}),e.jsx("span",{className:"text-[7px] font-bold text-zinc-600 uppercase tracking-tighter",children:"Ghuba App"})]})]}),e.jsxs("div",{className:"flex items-center justify-between text-[9px] font-mono text-zinc-600",children:[e.jsx("span",{children:N?B:""}),e.jsx("span",{className:"bg-zinc-100 text-zinc-700 font-sans uppercase px-1 py-0.5 rounded text-[8px] font-semibold",children:(i==null?void 0:i.category)||"GENERAL"})]})]})}),e.jsxs("div",{className:"p-3.5 bg-slate-50 dark:bg-zinc-950/80 rounded-xl border border-slate-200 dark:border-zinc-800/80 text-[11px] text-slate-600 dark:text-zinc-400 space-y-1.5 shadow-sm",children:[e.jsxs("p",{className:"font-semibold text-slate-800 dark:text-zinc-300 flex items-center gap-1.5",children:[e.jsx(ge,{className:"w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400"}),"Smart Dual Identifier Ready"]}),e.jsxs("p",{className:"text-[10px] text-slate-500 dark:text-zinc-400 leading-relaxed",children:["• ",e.jsx("strong",{children:"1D Barcode:"})," Scanned by POS handheld scanners & physical audit tools.",e.jsx("br",{}),"• ",e.jsx("strong",{children:"2D QR Code:"})," Resolves to ",e.jsx("span",{className:"text-indigo-600 dark:text-indigo-400",children:"https://ghuba.store/p/…"})," for shoppers to view live product reviews and specs."]})]})]})]})]})})}export{ve as default};
