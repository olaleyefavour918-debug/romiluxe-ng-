let D={retail:[],wholesale:[],perfume:[],cosmetics:[]}; // populated live from Supabase — see loadDbProducts()
const PRODUCT_TYPES=["retail","wholesale","perfume","cosmetics"];
const TYPE_LABELS={retail:"Retail",wholesale:"Wholesale",perfume:"Perfume",cosmetics:"Cosmetics"};

const WA="2349152313648";
const EMAILJS_SERVICE_ID="service_romiluxe";
const EMAILJS_TEMPLATE_ID="template_romiluxe";
const EMAILJS_PUBLIC_KEY="o5kr9qZdypx6GCieC";
const PAYMENT={bankName:"Palmpay",accountName:"Moromoke Ayomide Lawal",accountNumber:"9152313648"};
const SUPABASE_URL="https://crrtunosemhnmiaquevn.supabase.co";
const SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNycnR1bm9zZW1obm1pYXF1ZXZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc1OTA4MjUsImV4cCI6MjEwMzE2NjgyNX0.H22GBlIwpMM9k-3X1K_ufZ91k4DOA9LArmG8c4b_LE8";

let cur,typ,q,cart=[],selectedColor=null,selectedDesign=null,selectedSize=null,productsLoadedOnce=false;
const money=n=>"₦"+Number(n).toLocaleString("en-NG");
const PAGE_URLS={retail:"retail.html",wholesale:"wholesale.html",perfumes:"perfumes.html",perfume:"perfumes.html",cosmetics:"cosmetics.html",services:"index.html#services",home:"index.html"};
const go=id=>{if(PAGE_URLS[id]){location.href=PAGE_URLS[id];return}document.getElementById(id)?.scrollIntoView({behavior:"smooth"})};
const cat=p=>(p.mixType&&typeof MIX_KINDS!=="undefined"&&MIX_KINDS[p.mixType]&&p.mixType!=="other")?p.mixType:mixDetect(p.name);
const wa=t=>"https://wa.me/"+WA+"?text="+encodeURIComponent(t);
const esc=v=>String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]));
// Product photo tag: small thumbnail for lists (falls back to the full photo if the thumbnail is missing).
const WM={enabled:false,map:{}};      // watermark settings + {originalUrl:{w:watermarkedUrl,x:excluded}}
const WM_REV={};                      // watermarkedUrl -> originalUrl (used if a watermarked copy fails to load)
const wmu=u=>{
  if(!u||!WM.enabled)return u;
  const r=WM.map[u];
  if(r&&r.w&&!r.x){WM_REV[r.w]=u;return r.w}
  return u;
};
const imgTag=(url,alt,extra="")=>`<img src="${esc(thumbUrl(url))}" data-full="${esc(url)}" data-orig="${esc(WM_REV[url]||"")}" alt="${esc(alt)}" loading="lazy" decoding="async" onerror="imgFallback(this)" ${extra}>`;
const IMG_PLACEHOLDER="data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 120 120%27%3E%3Crect width=%27120%27 height=%27120%27 fill=%27%23eee%27/%3E%3Ctext x=%2760%27 y=%2766%27 font-size=%2711%27 text-anchor=%27middle%27 fill=%27%23999%27 font-family=%27sans-serif%27%3EPhoto unavailable%3C/text%3E%3C/svg%3E";
function imgFallback(img){
  const full=img.getAttribute("data-full"),orig=img.getAttribute("data-orig");
  const stage=Number(img.dataset.stage||0);
  img.dataset.stage=stage+1;
  if(stage===0&&full&&img.src!==full){img.src=full;return}
  if(stage<=1&&orig){img.dataset.stage=2;img.src=orig;return}
  img.onerror=null;img.src=IMG_PLACEHOLDER;
}
function setDetailImg(url){
  const di=document.getElementById("di");
  di.dataset.stage="0";di.dataset.full=url||"";di.dataset.orig=WM_REV[url]||"";
  di.onerror=function(){imgFallback(di)};
  di.src=url;
}

// RENDER PRODUCTS
function updateProductCounts(){
  const r=D.retail.length,w=D.wholesale.length,p=D.perfume.length,c=D.cosmetics.length;
  ["heroRetailCount","chooserRetailCount","sectionRetailCount"].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=r});
  ["heroWholesaleCount","chooserWholesaleCount","sectionWholesaleCount"].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=w});
  ["chooserPerfumeCount","sectionPerfumeCount"].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=p});
  ["chooserCosmeticsCount","sectionCosmeticsCount"].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=c});
}
const PRODUCT_CACHE_KEY="romiluxe-products-v3";
let productsLoadFailed=false;
async function sbGetJson(path,timeoutMs){
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeoutMs||20000);
  try{
    const res=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{headers:{"apikey":SUPABASE_ANON_KEY,"Authorization":"Bearer "+SUPABASE_ANON_KEY},signal:ctrl.signal});
    if(!res.ok)throw new Error("Fetch failed: "+res.status);
    return await res.json();
  }finally{clearTimeout(timer)}
}
async function fetchProductRows(){
  let lastErr;
  for(let i=0;i<3;i++){
    try{
      const rows=await sbGetJson("products?is_deleted=eq.false&select=*&order=created_at.desc");
      if(!Array.isArray(rows))throw new Error("Unexpected response");
      return rows;
    }catch(e){lastErr=e;if(i<2)await new Promise(r=>setTimeout(r,1200*(i+1)))}
  }
  throw lastErr;
}
// Watermark: settings (on/off) + which photos have a watermarked copy. If this ever fails, the shop
// simply shows the original photos — it never blocks products from loading.
async function fetchWatermarkData(){
  try{
    const [st,recs]=await Promise.all([
      sbGetJson("watermark_settings?id=eq.1&select=enabled",10000),
      sbGetJson("image_watermarks?select=original_url,watermarked_url,excluded&limit=5000",15000)
    ]);
    const map={};
    (Array.isArray(recs)?recs:[]).forEach(r=>{if(r.original_url)map[r.original_url]={w:r.watermarked_url||"",x:!!r.excluded}});
    return{enabled:!!(Array.isArray(st)&&st[0]&&st[0].enabled),map};
  }catch(e){console.warn("Watermark data unavailable",e);return null}
}
function setWatermarkData(w){
  WM.enabled=!!(w&&w.enabled);WM.map=(w&&w.map)||{};
}
// Loads from Supabase. The last good copy is also kept on the device so the shop appears instantly
// (and still shows products if the connection is slow); it is refreshed on every visit.
async function loadDbProducts(){
  try{
    const [rows,wm]=await Promise.all([fetchProductRows(),fetchWatermarkData()]);
    if(wm)setWatermarkData(wm);
    applyProductRows(rows);
    try{localStorage.setItem(PRODUCT_CACHE_KEY,JSON.stringify({rows,wm:wm||{enabled:WM.enabled,map:WM.map}}))}catch(e){}
    productsLoadFailed=false;
    return true;
  }catch(e){
    console.error("Could not load products",e);
    productsLoadFailed=true;
    return false;
  }
}
function loadCachedProducts(){
  try{
    const c=JSON.parse(localStorage.getItem(PRODUCT_CACHE_KEY)||"null");
    if(c&&Array.isArray(c.rows)&&c.rows.length){setWatermarkData(c.wm);applyProductRows(c.rows);return true}
  }catch(e){}
  return false;
}
function applyProductRows(rows){
    D.retail=[];D.wholesale=[];D.perfume=[];D.cosmetics=[];
    rows.forEach(r=>{
      const cat=PRODUCT_TYPES.includes(r.category)?r.category:"retail";
      let colorVariants=[],mixMatch=false,mixType="",packMeta=0,isPackage=false,packageItems=[],packageMin=1;
      const isFakePiercingSticker=/fake\s*piercing\s*sticker/i.test(String(r.name||''));
      // All wholesale products support Mix & Match by default, except the fake piercing sticker.
      if(cat==="wholesale" && !isFakePiercingSticker) mixMatch=true;
      if(r.color_variants){
        try{
          const parsed=typeof r.color_variants==="string"?JSON.parse(r.color_variants):r.color_variants;
          mixType=String(parsed?.meta?.mixType||"");packMeta=Number(parsed?.meta?.packSize)||0;
          // Packages: meta.bundle = true; meta.items = [{name, qty, images:[...]}]. The customer buys
          // the WHOLE package as one item — never one piece/design from inside it, and no Mix & Match.
          if(parsed?.meta?.bundle){
            isPackage=true;mixMatch=false;
            packageMin=Math.max(1,Math.floor(Number(parsed.meta.minPackages))||1);
            packageItems=(Array.isArray(parsed.meta.items)?parsed.meta.items:[]).map(it=>({
              name:String(it?.name||"Item"),
              qty:String(it?.qty||"1"),
              images:(Array.isArray(it?.images)?it.images:(it?.image?[it.image]:[])).filter(Boolean).map(u=>wmu(u))
            }));
            // Legacy converted products stored their contents as "design" variants: keep them as package items.
            if(!packageItems.length){
              const des=(Array.isArray(parsed)?parsed:(Array.isArray(parsed?.variants)?parsed.variants:[])).filter(v=>v&&v.type==="design"&&v.image);
              packageItems=des.map(v=>({name:String(v.design||"Item"),qty:"included",images:[wmu(v.image)]}));
            }
          }
          colorVariants=(Array.isArray(parsed)?parsed:(Array.isArray(parsed?.variants)?parsed.variants:[])).filter(v=>v&&v.image).map(v=>({...v,image:wmu(v.image)}));
          // Several photos can share a name (e.g. five "Silver" bracelets). Number the repeats so each
          // one can be picked on its own and always shows its own photo.
          const seen={};
          colorVariants.forEach(v=>{const k=v.type==="design"?"design":"color";const nm=String(v[k]||"").trim();if(!nm)return;const id=k+"|"+nm.toLowerCase();seen[id]=(seen[id]||0)+1;if(seen[id]>1)v[k]=nm+" "+seen[id]});
          if(cat==="wholesale" && !isFakePiercingSticker){ mixMatch=true; }
          else if(cat==="wholesale" && isFakePiercingSticker){ mixMatch=false; }
          else { mixMatch=false; }
        }catch(e){console.warn("Invalid product variants for",r.id,e);colorVariants=[];mixMatch=false}
      }
      const item={
        id:Number(r.id),
        name:r.name,price:Number(r.price)||0,
        unit:cat==="wholesale"?"piece":(r.unit||"piece"),
        packSize:1,
        image:wmu(r.image_url),
        description:r.description||"",
        moq:cat==="wholesale"?(Math.max(1,Math.floor(Number(r.moq))||6)):undefined,
        contents:cat==="wholesale"?(r.contents||""):undefined,
        colors:colorVariants.filter(v=>v.type!=="design").map(v=>v.color).filter(Boolean).length?colorVariants.filter(v=>v.type!=="design").map(v=>v.color).filter(Boolean):(r.colors?String(r.colors).split(",").map(s=>s.trim()).filter(Boolean):[]),
        colorVariants,
        isPackage,packageItems,packageMin,pkgItems:packageItems.map(it=>`${it.name} × ${it.qty}`),
        mixMatch: isPackage?false:mixMatch,mixType:(isPackage?"package":mixType),
        sizes:r.sizes?String(r.sizes).split(",").map(s=>s.trim()).filter(Boolean):[]
      };
      D[cat].push(item);
    });
}
function renderGrid(type,filter){
  const g=document.getElementById(type[0]+"g");
  if(!g)return; // this page does not show that collection
  const items=D[type].filter(p=>filter==="all"||cat(p)===filter);
  if(!items.length&&!productsLoadedOnce){
    g.innerHTML="<p style='color:var(--muted);padding:20px'>Loading products…</p>";
    return;
  }
  if(!items.length&&productsLoadFailed&&filter==="all"){
    g.innerHTML="<p style='color:var(--muted);padding:20px'>We couldn't load products right now. <a href='javascript:void(0)' onclick='retryProducts()' style='color:var(--gold);text-decoration:underline'>Tap to try again</a>.</p>";
    return;
  }
  g.innerHTML=items.map(p=>`
    <article class="product-card" onclick="openP('${type}',${p.id})">
      <div class="product-img">${imgTag(p.image,p.name)}${p.isPackage?`<span class="fresh-tag" style="background:var(--gold);color:#fff">Package</span>`:""}</div>
      <div class="product-body">
        <div class="product-type">${p.isPackage?"Package":(TYPE_LABELS[type]||type)}</div>
        <div class="product-name">${esc(p.name)}</div>
        <div class="product-price">${money(p.price)}<span style="font-size:13px;font-weight:400;color:var(--muted)">${p.isPackage?" / whole package":"/"+p.unit}</span></div>
        <div class="product-meta">${p.isPackage?`Contains ${p.packageItems.length} item${p.packageItems.length!==1?"s":""} — buy the whole package`:type==="wholesale"?esc(p.contents||"Mix & match wholesale pieces") :`Individual ${(TYPE_LABELS[type]||"retail").toLowerCase()} item`}${!p.isPackage&&p.colorVariants&&p.colorVariants.length?` · ${p.colorVariants.length} ${p.colorVariants.some(v=>v.type==="design")?"designs":"variants"}`:""}</div>
        <button class="product-cta">${p.isPackage?"View Package":"Add to Cart"}</button>
      </div>
    </article>`).join("")||"<p style='color:var(--muted);padding:20px'>No products found.</p>";
  initReveal(g);
}

function initReveal(container){
  const cards=container.querySelectorAll(".product-card");
  cards.forEach((c,i)=>{
    c.classList.add("reveal");
    c.style.transitionDelay=((i%4)*0.07).toFixed(2)+"s";
  });
  if(!("IntersectionObserver" in window)){
    cards.forEach(c=>c.classList.add("shown"));
    return;
  }
  const io=new IntersectionObserver((entries)=>{
    entries.forEach(en=>{
      if(en.isIntersecting){
        en.target.classList.add("shown");
        io.unobserve(en.target);
      }
    });
  },{threshold:0.15,rootMargin:"0px 0px -40px 0px"});
  cards.forEach(c=>io.observe(c));
}

function filterRetail(f,btn){
  document.querySelectorAll(".filter-row .filter-btn").forEach(b=>{if(b.closest("section")===btn.closest("section"))b.classList.remove("active")});
  btn.classList.add("active");
  renderGrid("retail",f);
}
function filterWholesale(f,btn){
  document.querySelectorAll(".wholesale .filter-btn").forEach(b=>b.classList.remove("active"));
  btn.classList.add("active");
  renderGrid("wholesale",f);
}

// PRODUCT MODAL
function openP(t,id){
  typ=t;cur=D[t].find(p=>p.id==id);
  if(!cur)return;
  q=cur.isPackage?(cur.packageMin||1):(t==="wholesale"?moqOf(cur):1);
  selectedColor=null;selectedDesign=null;selectedSize=null;
  document.getElementById("q").value=q;
  setDetailImg(cur.image);
  document.getElementById("dn").textContent=cur.name;
  document.getElementById("dt").textContent=cur.isPackage?"Package":t+" product";
  document.getElementById("dm").textContent=cur.isPackage
    ?`Whole package · Minimum order: ${cur.packageMin||1} package${(cur.packageMin||1)!==1?"s":""}`
    :t==="wholesale"
    ?(cur.contents||"Wholesale pricing")+" · "+packNote(cur).replace(/^./,c=>c.toUpperCase())+(packOf(cur)>1?" · "+money(Number(cur.price)/packOf(cur))+" per piece":"")+" · Minimum order: "+moqOf(cur)+" pieces"
    :(TYPE_LABELS[t]||"Retail")+" · Individual item";
  document.getElementById("dp").textContent=money(cur.price);
  document.getElementById("du").textContent=cur.isPackage?"/ whole package":t==="wholesale"?"/"+unitOf(cur):"/"+cur.unit;
  const detailMixBtn=document.getElementById("detailMixBtn");
  if(detailMixBtn)detailMixBtn.style.display=t==="wholesale"&&cur.mixMatch&&!cur.isPackage?"block":"none";
  const addBtn=document.querySelector("#modal .add-cart-btn");if(addBtn)addBtn.textContent=cur.isPackage?"Add package to cart":"Add to Cart";
  renderDescription();
  renderVariantPickers();
  updateDetail();
  const same=D[t].filter(p=>p.id!=id&&cat(p)==cat(cur));
  const shown=[...same,...D[t].filter(p=>p.id!=id&&!same.includes(p))].slice(0,4);
  document.getElementById("sg").innerHTML=shown.map(p=>`
    <div class="sim-card" onclick="openP('${t}',${p.id})">
      ${imgTag(p.image,p.name)}
      <div class="sim-card-name">${esc(p.name)}</div>
    </div>`).join("");
  document.getElementById("modal").classList.add("open");
}
function renderDescription(){
  const el=document.getElementById("descWrap");
  if(cur.description&&cur.description.trim()){
    el.innerHTML=`<p style="font-size:14px;color:var(--muted);line-height:1.6;margin:8px 0 16px">${esc(cur.description).replace(/\n/g,"<br>")}</p>`;
  }else{
    el.innerHTML="";
  }
}
function renderVariantPickers(){
  const wrap=document.getElementById("variantWrap");
  if(cur.isPackage){
    // A package is bought whole: show EVERYTHING inside it. No picking one design, no Mix & Match.
    wrap.innerHTML=`<div class="variant-group"><div class="variant-label">What's inside this package <span class="variant-count">(${cur.packageItems.length} items)</span></div>
      <div class="package-items">${cur.packageItems.map(it=>`<div class="package-item">${(it.images||[]).map(u=>imgTag(u,it.name)).join("")}<div><b>${esc(it.name)}</b><span>Quantity: ${esc(it.qty)}</span></div></div>`).join("")}</div>
      <p class="checkout-sub" style="margin:8px 0 4px">One package = everything listed above. The price is for the whole package.</p></div>`;
    return;
  }
  let html="";
  const designs=(cur.colorVariants||[]).filter(v=>v.type==="design"&&v.image);
  const colors=(cur.colorVariants||[]).filter(v=>v.type!=="design"&&v.color);
  if(designs.length){
    html+=`<div class="variant-group"><div class="variant-label">Choose a design <span class="variant-count">(${designs.length} available)</span></div><p class="checkout-sub" style="margin:4px 0 10px">Tap one design to see its photo, then add it to your cart.</p><div class="variant-design-grid">
      ${designs.map((v,i)=>`
        <button type="button" class="variant-design-card" data-name="${esc(v.design||('Design '+(i+1)))}" data-img="${esc(v.image)}" onclick="selectDesignVariant(this.dataset.name,this.dataset.img,this)">
          ${imgTag(v.image,v.design||('Design '+(i+1)))}
          <span>${esc(v.design||('Design '+(i+1)))}</span>
        </button>`).join("")}
    </div></div>`;
  }
  if(colors.length){
    html+=`<div class="variant-group"><div class="variant-label">Choose a colour <span class="variant-count">(${colors.length} available)</span></div><p class="checkout-sub" style="margin:4px 0 10px">Tap one colour to see its photo.</p><div class="variant-options">
      ${colors.map(v=>`
        <button type="button" class="variant-swatch" data-name="${esc(v.color)}" data-img="${esc(v.image)}" onclick="selectColorVariant(this.dataset.name,this.dataset.img,this)">
          ${imgTag(v.image,v.color)}
          <span>${esc(v.color)}</span>
        </button>`).join("")}
    </div></div>`;
  }
  if(cur.sizes&&cur.sizes.length){
    html+=`<div class="variant-group"><div class="variant-label">Size</div><div class="variant-options">
      ${cur.sizes.map(s=>`<button type="button" class="variant-chip" data-name="${esc(s)}" onclick="selectVariant('size',this.dataset.name,this)">${esc(s)}</button>`).join("")}
    </div></div>`;
  }
  wrap.innerHTML=html;
}
function selectDesignVariant(design,image,btn){
  const alreadySelected=btn.classList.contains("selected");
  if(alreadySelected){
    selectedDesign=null;
    setDetailImg(cur.image);
    btn.classList.remove("selected");
  }else{
    selectedDesign=design;
    setDetailImg(image);
    btn.parentElement.querySelectorAll(".variant-design-card").forEach(c=>c.classList.remove("selected"));
    btn.classList.add("selected");
  }
}
function selectColorVariant(color,image,btn){
  const alreadySelected=btn.classList.contains("selected");
  if(alreadySelected){
    // Tapping the same colour again deselects it and returns to the default cover photo.
    selectedColor=null;
    setDetailImg(cur.image);
    btn.classList.remove("selected");
  }else{
    selectedColor=color;
    setDetailImg(image);
    btn.parentElement.querySelectorAll(".variant-swatch").forEach(c=>c.classList.remove("selected"));
    btn.classList.add("selected");
  }
}
function selectVariant(kind,value,btn){
  if(kind==="color")selectedColor=value;else selectedSize=value;
  btn.parentElement.querySelectorAll(".variant-chip").forEach(c=>c.classList.remove("selected"));
  btn.classList.add("selected");
}
function closeM(){document.getElementById("modal").classList.remove("open")}
function setQ(v){const min=cur&&cur.isPackage?(cur.packageMin||1):(typ==="wholesale"?moqOf(cur):1);q=Math.max(min,Math.floor(Number(v)||1));document.getElementById("q").value=q;updateDetail()}
function chg(n){setQ(q+n)}
function updateDetail(){
  const total=cur&&cur.isPackage?Number(cur.price)*q:(typ==="wholesale"?(Number(cur.price)/packOf(cur))*q:Number(cur.price)*q);
  document.getElementById("tot").textContent="Total: "+money(total)+(cur&&cur.isPackage?` · ${q} package${q!==1?"s":""}`:"");
}

// WHOLESALE MIX & MATCH
