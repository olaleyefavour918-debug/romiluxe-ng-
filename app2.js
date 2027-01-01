const WHOLESALE_MOQ=6; // default only; each wholesale product has its own minimum order quantity (set in the admin)
const moqOf=p=>Math.max(1,Math.floor(Number(p&&p.moq))||WHOLESALE_MOQ);
const groupMoq=g=>Math.max(1,Math.floor(Number(String(g||"").split("|")[2]))||WHOLESALE_MOQ);
const WHOLESALE_MIN_TOTAL=15000;
let mixGroup=null,mixSelections={};
// Mix & Match only combines pieces of the SAME KIND (necklace with necklace, bracelet with bracelet...)
// AND the same wholesale price. The kind is set in the admin; if not set it is read from the product name.
const MIX_KINDS={packaging:"Packaging materials",props:"Props",necklace:"Necklaces",bracelet:"Bracelets",bangle:"Bangles",nosering:"Nose rings",earring:"Earrings",legchain:"Leg chains",waistchain:"Waist chains",watch:"Wristwatches",beads:"Beads",costume:"Costumes",other:"Other items"};
function mixDetect(name){
  const s=String(name||"").toLowerCase();
  if(/packag|gift\s*box|jewell?ery\s*box|pouch|ribbon|bubble\s*wrap|\bbox(es)?\b|carton/.test(s))return"packaging";
  if(/\bprops?\b|display|\bstand\b|mannequin|\bbust\b|\btray\b|\bholder\b/.test(s))return"props";
  if(/necklace|choker|pendant/.test(s))return"necklace";
  if(/bangle/.test(s))return"bangle";
  if(/bracelet|cuff/.test(s))return"bracelet";
  if(/nose\s*-?(ring|pin|stud)/.test(s))return"nosering";
  if(/earring|hoop|stud/.test(s))return"earring";
  if(/leg\s*-?chain|anklet/.test(s))return"legchain";
  if(/waist\s*-?chain|belly\s*-?chain/.test(s))return"waistchain";
  if(/watch/.test(s))return"watch";
  if(/bead/.test(s))return"beads";
  if(/costume/.test(s))return"costume";
  return"other";
}
function mixKind(p){return cat(p)}
function wholesaleGroupKey(p){return `${mixKind(p)}|${Number(p.price).toFixed(2)}|${moqOf(p)}|${unitOf(p)}|${packOf(p)}`}
function packSizeOf(unit,meta){return 1}
const unitOf=p=>"piece";
const packOf=p=>1;
const groupUnit=g=>"piece";
const groupPack=g=>Math.max(1,Math.floor(Number(String(g||"").split("|")[4]))||12);
const packNote=p=>packOf(p)===1?"sold per piece":`sold per ${unitOf(p)} (${packOf(p)} pieces)`;
function wholesalePackPieces(p){return packOf(p)}
function wholesalePiecePrice(p){return Number(p.price)/wholesalePackPieces(p)}
function wholesaleVariants(p){
  const vs=(p.colorVariants||[]).filter(v=>v&&v.image);
  if(vs.length)return vs.map((v,i)=>({
    key:`${p.id}-${v.type||'color'}-${i}`,
    productId:p.id,productName:p.name,
    label:v.type==="design"?(v.design||`Design ${i+1}`):(v.color||`Colour ${i+1}`),
    image:v.image
  }));
  return [{key:`${p.id}-base`,productId:p.id,productName:p.name,label:"Main design",image:p.image}];
}
function openWholesaleMix(id){
  const selected=D.wholesale.find(p=>p.id==id);
  if(!selected)return;
  if(!selected.mixMatch){alert("Mix & Match is not available for this product.");return}
  mixGroup=wholesaleGroupKey(selected);
  mixSelections={};
  const group=D.wholesale.filter(p=>wholesaleGroupKey(p)===mixGroup&&p.mixMatch);
  const kindLabel=MIX_KINDS[mixKind(selected)]||"items",gMoq=moqOf(selected);
  document.getElementById("mixTitle").textContent=`Mix & Match ${kindLabel} · ${money(selected.price)} per ${unitOf(selected)} · min ${gMoq} pieces`;
  document.getElementById("mixIntro").textContent=`Choose any combination from the Mix & Match ${kindLabel.toLowerCase()} at ${money(selected.price)} per ${unitOf(selected)}${packOf(selected)>1?" ("+packOf(selected)+" pieces)":""}. You can mix designs and colours of the same kind of item, but not different kinds (e.g. necklaces with bracelets), different wholesale prices or different minimum order quantities. Minimum for this group: ${gMoq} pieces.`;
  const list=document.getElementById("mixGroupList");
  list.innerHTML=group.map(p=>{
    const variants=wholesaleVariants(p);
    return `<div class="mix-product"><div class="mix-product-head">${imgTag(p.image,p.name)}<div><div class="mix-product-name">${esc(p.name)}</div><div class="mix-product-price">${money(p.price)} per ${unitOf(p)}${packOf(p)>1?" ("+packOf(p)+" pieces)":""} · ${money(wholesalePiecePrice(p))} per piece</div></div></div><div class="mix-choices">${variants.map(v=>{mixSelections[v.key]=0;return `<div class="mix-choice">${imgTag(v.image,v.label)}<div><div class="mix-choice-name">${esc(v.label)}</div><div class="mix-choice-sub">Add pieces of this design</div></div><div class="mix-stepper"><button type="button" data-k="${esc(v.key)}" onclick="changeMixQty(this.dataset.k,-1)">−</button><span id="mixq-${cssKey(v.key)}">0</span><button type="button" data-k="${esc(v.key)}" onclick="changeMixQty(this.dataset.k,1)">+</button></div></div>`}).join("")}</div></div>`;
  }).join("");
  updateMixSummary();
  document.getElementById("wholesaleMixModal").classList.add("open");
}
function escAttr(s){return String(s).replace(/\\/g,"\\\\").replace(/'/g,"\\'")}
function cssKey(s){return String(s).replace(/[^a-zA-Z0-9_-]/g,"_")}
function changeMixQty(key,delta){
  if(!(key in mixSelections))return;
  mixSelections[key]=Math.max(0,(mixSelections[key]||0)+delta);
  const el=document.getElementById("mixq-"+cssKey(key));if(el)el.textContent=mixSelections[key];
  updateMixSummary();
}
function mixPieces(){return Object.values(mixSelections).reduce((a,b)=>a+b,0)}
function mixSubtotal(){
  if(!mixGroup)return 0;
  const price=Number(mixGroup.split("|")[1]);
  return mixPieces()*(price/groupPack(mixGroup));
}
function updateMixSummary(){
  const pieces=mixPieces(),subtotal=mixSubtotal();
  document.getElementById("mixPieces").textContent=pieces;
  document.getElementById("mixSubtotal").textContent=money(subtotal);
  const rule=document.getElementById("mixRule");
  const gm=groupMoq(mixGroup);
  if(pieces<gm){rule.textContent=`Choose ${gm} or more pieces to add this selection to your cart.`}
  else if(subtotal<WHOLESALE_MIN_TOTAL){rule.textContent=`✓ ${pieces} pieces selected. You can add this to your cart now. Checkout unlocks when your wholesale subtotal reaches ${money(WHOLESALE_MIN_TOTAL)}.`}
  else{rule.textContent=`✓ ${pieces} pieces selected. Your wholesale selection is ready for checkout.`}
}
function closeWholesaleMix(){document.getElementById("wholesaleMixModal").classList.remove("open")}
function addWholesaleMixToCart(){
  const pieces=mixPieces(),subtotal=mixSubtotal();
  // Customers may add a valid 6+ piece wholesale selection to the cart even
  // when its value is below ₦15,000. The ₦15,000 rule is a CHECKOUT rule.
  if(pieces<groupMoq(mixGroup)){alert(`Please select at least ${groupMoq(mixGroup)} pieces before adding to cart.`);return}
  // Only compare against other Mix & Match selections already in the cart — individually-added
  // wholesale products (different feature, different rule) shouldn't block a valid mix purchase.
  const existingWholesaleGroups=[...new Set(cart.filter(x=>x.typ==="wholesale"&&x.key.startsWith("wholesale-mix-")).map(x=>x.wholesaleGroup||"legacy"))];
  if(existingWholesaleGroups.length&&(!existingWholesaleGroups.includes(mixGroup)||existingWholesaleGroups.length>1)){
    alert("Your cart already has a different Mix & Match group (a different kind of item or price). Different kinds or prices cannot be mixed together in one Mix & Match order.");
    return;
  }
  const groupProducts=D.wholesale.filter(p=>wholesaleGroupKey(p)===mixGroup);
  const price=Number(mixGroup.split("|")[1]);
  Object.entries(mixSelections).forEach(([key,qty])=>{
    if(!qty)return;
    const productId=Number(key.split("-")[0]);
    const p=groupProducts.find(x=>x.id===productId);if(!p)return;
    const v=wholesaleVariants(p).find(x=>x.key===key);if(!v)return;
    const cartKey=`wholesale-mix-${mixGroup}-${key}`;
    const displayName=`${p.name} (${v.label})`;
    const ex=cart.find(x=>x.key===cartKey);
    if(ex)ex.qty+=qty;
    else cart.push({key:cartKey,typ:"wholesale",id:p.id,name:displayName,price:price/groupPack(mixGroup),unit:"piece",qty,image:v.image,wholesaleGroup:mixGroup});
  });
  updateCartUI();closeWholesaleMix();openCart();
}

// CART
function addCurrentToCart(){
  if(cur.isPackage){
    // Buy the whole package. Quantity = number of packages (minimum set by admin, default 1).
    if(q<(cur.packageMin||1)){alert(`Minimum order: ${cur.packageMin||1} package${(cur.packageMin||1)!==1?"s":""}.`);return}
    const key=typ+"-package-"+cur.id;
    const exP=cart.find(x=>x.key===key);
    if(exP)exP.qty+=q;
    else cart.push({key,typ,id:cur.id,name:cur.name+" (Package)",price:Number(cur.price),unit:"package",qty:q,image:cur.image,pkgItems:(cur.packageItems||[]).map(it=>`${it.name} × ${it.qty}`),isPackage:true,packageMin:cur.packageMin||1});
    updateCartUI();closeM();openCart();return;
  }
  const designVariants=(cur.colorVariants||[]).filter(v=>v.type==="design"&&v.image);
  const colorVariants=(cur.colorVariants||[]).filter(v=>v.type!=="design"&&v.color);
  const hasLegacyColors=!designVariants.length&&(cur.colors||[]).length>0&&!colorVariants.length;
  if(designVariants.length&&!selectedDesign){alert("Please select a design before adding to cart.");return}
  if((colorVariants.length||hasLegacyColors)&&!selectedColor){alert("Please select a colour before adding to cart.");return}
  if(cur.sizes&&cur.sizes.length&&!selectedSize){alert("Please select a size before adding to cart.");return}
  if(typ==="wholesale"&&q<moqOf(cur)){alert(`This product requires at least ${moqOf(cur)} pieces.`);return}
  const selectedVariant=selectedDesign||selectedColor;
  const variantSuffix=[selectedVariant,selectedSize].filter(Boolean).join("/");
  const key=typ+"-"+cur.id+(variantSuffix?"-"+variantSuffix:"");
  const displayName=cur.name+(variantSuffix?` (${[selectedVariant,selectedSize].filter(Boolean).join(", ")})`:"");
  const variantMatch=cur.colorVariants&&cur.colorVariants.find(v=>(v.type==="design"?v.design:v.color)===selectedVariant);
  const cartImage=variantMatch?variantMatch.image:cur.image;
  const cartPrice=typ==="wholesale"?Number(cur.price)/packOf(cur):Number(cur.price);
  const cartUnit=typ==="wholesale"?"piece":cur.unit;
  const wholesaleGroup=typ==="wholesale"?wholesaleGroupKey(cur):null;
  // Note: individually-added wholesale products (each already meeting its own MOQ on its
  // own product page) are free to mix different price groups in the same cart/order.
  // The "can't mix price groups" rule applies only within the Mix & Match tool itself,
  // where multiple products are pooled together under one shared averaged price.
  const ex=cart.find(x=>x.key===key);
  if(ex)ex.qty+=q;
  else cart.push({key,typ,id:cur.id,name:displayName,price:cartPrice,unit:cartUnit,qty:q,image:cartImage,wholesaleGroup});
  updateCartUI();closeM();openCart();
}
function removeFromCart(key){cart=cart.filter(x=>x.key!==key);updateCartUI();renderCart()}
function changeCartQty(key,delta){
  const item=cart.find(x=>x.key===key);if(!item)return;
  const prod=D[item.typ].find(p=>p.id===item.id);
  if(item.typ==="wholesale"&&item.wholesaleGroup){
    item.qty=Math.max(0,item.qty+delta);
    if(item.qty===0)cart=cart.filter(x=>x.key!==key);
  }else if(item.isPackage){
    item.qty=Math.max(item.packageMin||1,item.qty+delta);
  }else{
    item.qty=Math.max(item.typ==="wholesale"?moqOf(prod):1,item.qty+delta);
  }
  updateCartUI();renderCart();
}
// Each wholesale product has its own minimum order quantity. Direct-add lines are checked per product,
// Mix & Match lines per mix group (same kind + price + minimum), so nothing gets mixed up.
function wholesaleMoqProblems(){
  const out=[],single={},mix={};
  cart.filter(x=>x.typ==="wholesale"&&x.isPackage).forEach(x=>{const m=x.packageMin||1;if(x.qty<m)out.push(`${x.name}: minimum ${m} package${m!==1?"s":""} (you have ${x.qty})`)});
  cart.filter(x=>x.typ==="wholesale"&&!x.isPackage).forEach(x=>{
    if(x.key.startsWith("wholesale-mix-")){const g=x.wholesaleGroup||"legacy";mix[g]=(mix[g]||0)+x.qty}
    else{single[x.id]=(single[x.id]||0)+x.qty}
  });
  Object.entries(single).forEach(([id,n])=>{const p=D.wholesale.find(p=>p.id==id),m=moqOf(p);if(n<m)out.push(`${p?p.name:"A wholesale product"}: minimum ${m} pieces (you have ${n})`)});
  Object.entries(mix).forEach(([g,n])=>{const m=groupMoq(g),k=g.split("|")[0];if(n<m)out.push(`${MIX_KINDS[k]||"Mix & Match"} at ${money(Number(g.split("|")[1])||0)}: minimum ${m} pieces (you have ${n})`)});
  return out;
}
function cartTotal(){return cart.reduce((s,x)=>s+x.price*x.qty,0)}
function cartCount(){return cart.reduce((s,x)=>s+x.qty,0)}
const CART_KEY="romiluxe-cart-v1";
function saveCart(){try{localStorage.setItem(CART_KEY,JSON.stringify({t:Date.now(),cart}))}catch(e){}}
function loadSavedCart(){
  try{const o=JSON.parse(localStorage.getItem(CART_KEY)||"null");
    if(o&&Array.isArray(o.cart)&&Date.now()-o.t<7*864e5)cart=o.cart.filter(x=>x&&x.key&&x.qty>0&&Number.isFinite(Number(x.price)));
  }catch(e){}
}
function updateCartUI(){saveCart();
  const c=cartCount();
  document.getElementById("cartCount").textContent=c;
  document.getElementById("cartFabCount").textContent=c;
  const fab=document.getElementById("cartFab");
  fab.classList.remove("bump");
  void fab.offsetWidth;
  fab.classList.add("bump");
}
function renderCart(){
  const list=document.getElementById("cartList");
  const summary=document.getElementById("cartSummary");
  if(!cart.length){
    list.innerHTML=`<div class="empty-cart"><span class="empty-cart-icon">🛍️</span><p>Your cart is empty.<br>Add products from the collections above.</p></div>`;
    summary.innerHTML="";return;
  }
  list.innerHTML=cart.map(x=>`
    <div class="cart-item">
      ${imgTag(x.image,x.name)}
      <div>
        <div class="cart-item-name">${esc(x.name)}</div>
        <div class="cart-item-meta">${x.isPackage?"Package":(TYPE_LABELS[x.typ]||"Retail")} · ${x.qty} ${x.unit}${x.qty!==1?"s":""} × ${money(x.price)}${x.isPackage&&x.pkgItems&&x.pkgItems.length?`<br><span style="font-size:12px">Includes: ${esc(x.pkgItems.join("; "))}</span>`:""}</div>
        <button class="cart-remove" data-k="${esc(x.key)}" onclick="removeFromCart(this.dataset.k)">Remove</button>
      </div>
      <div>
        <div class="cart-item-price">${money(x.price*x.qty)}</div>
        <div class="cart-item-actions">
          <button class="cart-qty-btn" data-k="${esc(x.key)}" onclick="changeCartQty(this.dataset.k,-1)">−</button>
          <button class="cart-qty-btn" data-k="${esc(x.key)}" onclick="changeCartQty(this.dataset.k,1)">+</button>
        </div>
      </div>
    </div>`).join("");
  const wholesaleGroups={};
  cart.filter(x=>x.typ==="wholesale").forEach(x=>{const g=x.wholesaleGroup||"legacy";wholesaleGroups[g]=(wholesaleGroups[g]||0)+x.qty*x.price});
  const hasWholesale=Object.keys(wholesaleGroups).length>0;
  const groupCount=cart.filter(x=>x.typ==="wholesale").reduce((s,x)=>s+x.qty,0);
  const wholesaleSubtotal=cart.filter(x=>x.typ==="wholesale").reduce((s,x)=>s+x.qty*x.price,0);
  let note=hasWholesale?`<div style="font-size:12px;color:var(--muted);margin-bottom:10px">Wholesale: ${groupCount} pieces · ${money(wholesaleSubtotal)}. Each product has its own minimum quantity, and the wholesale subtotal must reach ${money(WHOLESALE_MIN_TOTAL)}. Retail items have no ₦15,000 minimum.</div>`:"";
  const checkoutReady=(!hasWholesale)||(()=>{
    const pieces=cart.filter(x=>x.typ==="wholesale").reduce((s,x)=>s+x.qty,0);
    const subtotal=cart.filter(x=>x.typ==="wholesale").reduce((s,x)=>s+x.qty*x.price,0);
    return wholesaleMoqProblems().length===0&&subtotal>=WHOLESALE_MIN_TOTAL;
  })();
  const checkoutButton=checkoutReady
    ? `<button class="btn-primary" onclick="startCheckout()">Proceed to Checkout →</button>`
    : hasWholesale
      ? `<button class="btn-primary" onclick="startCheckout()">Proceed to Checkout →</button><div style="font-size:12px;color:var(--muted);margin-top:8px;text-align:center">Wholesale checkout unlocks at ${money(WHOLESALE_MIN_TOTAL)}. Your selection is safely saved in your cart.</div>`
      : `<button class="btn-primary" onclick="startCheckout()">Proceed to Checkout →</button>`;
  summary.innerHTML=note+`<strong class="cart-total">Total: ${money(cartTotal())}</strong>`+checkoutButton;
}
function openCart(){renderCart();document.getElementById("cartModal").classList.add("open")}
function closeCart(){document.getElementById("cartModal").classList.remove("open")}

// CHECKOUT
function startCheckout(){
  if(!cart.length)return;
  const wholesaleItems=cart.filter(x=>x.typ==="wholesale");
  if(wholesaleItems.length){
    // Wholesale price groups can now be freely mixed all the way through checkout —
    // pieces and subtotal below are the combined total across every wholesale item
    // in the cart, regardless of which price group each one belongs to.
    const pieces=wholesaleItems.reduce((s,x)=>s+x.qty,0);
    const subtotal=wholesaleItems.reduce((s,x)=>s+x.qty*x.price,0);
    const moqIssues=wholesaleMoqProblems();
    if(moqIssues.length){alert("Minimum order quantity not met:\n• "+moqIssues.join("\n• "));return}
    if(subtotal<WHOLESALE_MIN_TOTAL){alert(`Wholesale checkout requires a minimum subtotal of ${money(WHOLESALE_MIN_TOTAL)}.`);return}
  }
  closeCart();
  document.getElementById("bankName").textContent=PAYMENT.bankName;
  document.getElementById("accountName").textContent=PAYMENT.accountName;
  document.getElementById("accountNumber").textContent=PAYMENT.accountNumber;
  document.getElementById("checkoutItems").innerHTML=
    `<div class="order-summary-title">Order Summary</div>`+
    cart.map(x=>`<div class="order-line"><span>${esc(x.name)} × ${x.qty} ${esc(x.unit)}${x.isPackage&&x.pkgItems&&x.pkgItems.length?`<br><small style="color:var(--muted)">Inside: ${esc(x.pkgItems.join("; "))}</small>`:""}</span><b>${money(x.price*x.qty)}</b></div>`).join("")+
    `<div class="order-total-line"><span>Total</span><span>${money(cartTotal())}</span></div>`;
  document.getElementById("checkoutMsg").textContent="";
  document.getElementById("checkoutModal").classList.add("open");
}
function closeCheckout(){document.getElementById("checkoutModal").classList.remove("open")}

// ORDER
function makeOrderId(){
  const n=new Date();
  const s=n.getFullYear().toString().slice(-2)+String(n.getMonth()+1).padStart(2,"0")+String(n.getDate()).padStart(2,"0");
  return "RN-"+s+"-"+Math.random().toString(36).slice(2,7).toUpperCase();
}
// ---- Image storage (Supabase Storage — public bucket "romiluxe") ----
// Photos are resized in the browser, converted to JPEG (white background, so transparent PNGs
// never turn black), uploaded with a 1-year cache header, and a small thumbnail copy is stored
// next to each product photo so the shop pages load fast and use very little data.
const STORAGE_BUCKET="romiluxe";
function storagePublicUrl(path){return `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${path}`}
function thumbUrl(url){
  const s=String(url||"");const q=s.indexOf("?");
  const base=q<0?s:s.slice(0,q),qs=q<0?"":s.slice(q);
  const pub=`/storage/v1/object/public/${STORAGE_BUCKET}/`;
  if((base.includes(pub+"products/")||base.includes(pub+"wm/"))&&/\.jpg$/i.test(base)&&!/_t\.jpg$/i.test(base))return base.replace(/\.jpg$/i,"_t.jpg")+qs;
  return s;
}
async function decodeImage(file){
  if(window.createImageBitmap){
    try{const bmp=await createImageBitmap(file);return{w:bmp.width,h:bmp.height,draw:(ctx,w,h)=>ctx.drawImage(bmp,0,0,w,h),close:()=>{try{bmp.close()}catch(e){}}}}catch(e){}
  }
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error("decode"));i.src=url});
    return{w:img.naturalWidth,h:img.naturalHeight,draw:(ctx,w,h)=>ctx.drawImage(img,0,0,w,h),close:()=>URL.revokeObjectURL(url)};
  }catch(e){
    URL.revokeObjectURL(url);
    throw new Error("This photo could not be opened. Please choose a normal JPG, PNG or WEBP photo (HEIC files are not supported).");
  }
}
async function renderJpeg(src,maxDim,quality){
  let w=src.w,h=src.h;
  if(!w||!h)throw new Error("This photo looks empty. Please choose another one.");
  const scale=Math.min(1,maxDim/Math.max(w,h));
  w=Math.max(1,Math.round(w*scale));h=Math.max(1,Math.round(h*scale));
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);
  src.draw(ctx,w,h);
  const blob=await new Promise(r=>canvas.toBlob(r,"image/jpeg",quality));
  canvas.width=canvas.height=0; // release memory right away
  if(!blob)throw new Error("Could not prepare this photo. Please try a different one.");
  return blob;
}
async function putToStorage(path,blob){
  let lastErr;
  for(let attempt=1;attempt<=3;attempt++){
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),60000);
    try{
      const res=await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${path}`,{
        method:"POST",signal:ctrl.signal,
        headers:{"apikey":SUPABASE_ANON_KEY,"Authorization":"Bearer "+SUPABASE_ANON_KEY,"Content-Type":"image/jpeg","cache-control":"max-age=31536000","x-upsert":"false"},
        body:blob
      });
      if(res.ok)return storagePublicUrl(path);
      const t=await res.text().catch(()=>"");
      if(res.status===404||/bucket not found/i.test(t))throw Object.assign(new Error("The photo storage has not been set up yet. Please run storage_setup.sql once in Supabase (SQL Editor)."),{fatal:true});
      if(res.status===401||res.status===403||/row-level security|policy/i.test(t))throw Object.assign(new Error("Photo uploads are not allowed yet. Please run storage_setup.sql once in Supabase (SQL Editor)."),{fatal:true});
      if(res.status===413)throw Object.assign(new Error("This photo is too large to upload."),{fatal:true});
      lastErr=new Error("Upload failed ("+res.status+"). "+t.slice(0,160));
    }catch(e){
      if(e.fatal)throw e;
      lastErr=e.name==="AbortError"?new Error("The upload took too long. Please check your connection and try again."):(e.message&&!/Failed to fetch|NetworkError|Load failed/i.test(e.message)?e:new Error("Could not connect to photo storage. Please check your internet connection and try again."));
    }finally{clearTimeout(timer)}
    if(attempt<3)await new Promise(r=>setTimeout(r,800*attempt));
  }
  throw lastErr;
}
// folder: "products" (also stores a thumbnail) or "proofs" (single file).
async function uploadImage(file,folder){
  if(!file)throw new Error("No image was selected.");
  if(file.size>25*1024*1024)throw new Error("The selected image is too large. Please choose an image under 25MB.");
  const src=await decodeImage(file);
  try{
    const id=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10);
    const main=await renderJpeg(src,folder==="products"?1280:1600,folder==="products"?0.82:0.8);
    const url=await putToStorage(`${folder}/${id}.jpg`,main);
    if(folder==="products"){
      try{const th=await renderJpeg(src,480,0.76);await putToStorage(`${folder}/${id}_t.jpg`,th)}
      catch(e){console.warn("Thumbnail upload skipped",e)} // shop falls back to the full photo automatically
    }
    return url;
  }finally{src.close()}
}

