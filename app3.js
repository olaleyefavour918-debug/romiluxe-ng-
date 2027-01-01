async function saveOrderToSupabase(order){
  const res=await fetch(`${SUPABASE_URL}/rest/v1/orders`,{
    method:"POST",
    headers:{
      "apikey":SUPABASE_ANON_KEY,
      "Authorization":"Bearer "+SUPABASE_ANON_KEY,
      "Content-Type":"application/json",
      "Prefer":"return=minimal"
    },
    body:JSON.stringify(order)
  });
  if(!res.ok){const t=await res.text().catch(()=>"");throw new Error("Supabase save failed: "+res.status+" "+t)}
}
async function submitOrder(){
  const name=document.getElementById("customerName").value.trim();
  const phone=document.getElementById("customerPhone").value.trim();
  const email=document.getElementById("customerEmail").value.trim();
  const city=document.getElementById("customerCity").value.trim();
  const address=document.getElementById("customerAddress").value.trim();
  const proofInput=document.getElementById("paymentProof");
  const proofFile=proofInput.files[0];
  const msg=document.getElementById("checkoutMsg");

  if(!name||!phone||!email||!city||!address||!proofFile){
    msg.textContent="Please complete all required fields and upload your proof of payment.";return;
  }
  const digits=phone.replace(/\D/g,"");
  if(digits.length<10||digits.length>11){
    msg.textContent="Please enter a valid phone number (10 or 11 digits e.g. 08012345678).";
    document.getElementById("customerPhone").focus();return;
  }
  if(!["image/png","image/jpeg","image/webp"].includes(proofFile.type)){
    msg.textContent="Please upload a PNG, JPG or WEBP screenshot.";return;
  }
  if(proofFile.size>5*1024*1024){msg.textContent="Please choose an image smaller than 5 MB.";return}
  if(!cart.length){msg.textContent="Your cart is empty.";return}

  const btn=document.getElementById("submitOrderBtn");
  btn.disabled=true;btn.textContent="Uploading proof…";
  msg.textContent="Uploading your payment screenshot…";

  const orderId=makeOrderId();
  // Keep product images with the order so the admin can see exactly what was ordered.
  // The image line is parsed by the admin and hidden from the customer's order summary.
  const itemsList=cart.map(x=>`• [${x.isPackage?"Package":(TYPE_LABELS[x.typ]||"Retail")}] ${x.name} — ${x.qty} ${x.unit} — ${money(x.price*x.qty)}${x.isPackage&&x.pkgItems&&x.pkgItems.length?`\n  Package contains: ${x.pkgItems.join("; ")}`:""}\n  [Product image: ${x.image||""}]`).join("\n");
  const imageUrls=cart.map(x=>x.image).filter(Boolean).join("\n");
  const orderDate=new Date().toLocaleString("en-NG",{dateStyle:"full",timeStyle:"short"});

  try{
    const proofImageUrl=await uploadImage(proofFile,"proofs");
    btn.textContent="Saving order…";msg.textContent="Saving your order…";
    // Save to Supabase FIRST — this is the source of truth for the order and must succeed.
    // Sending the notification email is done afterwards as a best-effort step: if the
    // seller's email quota is used up or EmailJS is briefly down, the order itself is
    // still safely recorded and visible in the admin Orders tab either way.
    await saveOrderToSupabase({
      order_id:orderId,customer_name:name,phone:digits,email:email,
      address:address,city:city,products:itemsList,total:money(cartTotal()),
      shipping_fee:"To be confirmed by seller",proof_of_payment:proofImageUrl
    });
    try{
      // Try EmailJS first (the original, already-set-up sender). Only if it fails —
      // most commonly because its 200/month free limit has been used up for the month —
      // do we fall back to the Resend-powered function (3,000/month) as a second attempt.
      // Either way, the order itself is already safely saved above, so this never blocks
      // order completion even if both attempts fail.
      btn.textContent="Sending order…";msg.textContent="Sending your order…";
      try{
        emailjs.init(EMAILJS_PUBLIC_KEY);
        await emailjs.send(EMAILJS_SERVICE_ID,EMAILJS_TEMPLATE_ID,{
          to_email:"midelawal1701@gmail.com",
          order_id:orderId,order_date:orderDate,
          customer_name:name,customer_phone:phone,
          customer_email:email,customer_address:address,customer_city:city,
          order_items:itemsList,order_total:money(cartTotal()),
          product_images:imageUrls,
          payment_bank:PAYMENT.bankName,payment_account:PAYMENT.accountNumber,payment_name:PAYMENT.accountName,
          proof_of_payment:proofImageUrl
        });
      }catch(emailJsErr){
        console.error("EmailJS failed (likely monthly limit reached) — falling back to server sender:",emailJsErr);
        // SECURITY: the browser must NOT send any webhook secret (the old secret was visible
        // in app.js and is being retired). This calls the Supabase Edge Function with the
        // public anon key only; the function checks the order exists server-side and holds
        // the real secret + Resend key in Supabase secrets. A failed HTTP response is an error.
        const fnRes=await fetch("https://crrtunosemhnmiaquevn.supabase.co/functions/v1/send-order-email",{
          method:"POST",
          headers:{
            "Content-Type":"application/json",
            "apikey":SUPABASE_ANON_KEY,
            "Authorization":"Bearer "+SUPABASE_ANON_KEY
          },
          body:JSON.stringify({
            order_id:orderId,order_date:orderDate,
            customer_name:name,customer_phone:phone,
            customer_email:email,customer_address:address,customer_city:city,
            order_items:itemsList,order_total:money(cartTotal()),
            payment_bank:PAYMENT.bankName,payment_account:PAYMENT.accountNumber,payment_name:PAYMENT.accountName,
            proof_of_payment:proofImageUrl
          })
        });
        if(!fnRes.ok)throw new Error("Server email failed: "+fnRes.status+" "+(await fnRes.text().catch(()=>"")).slice(0,300));
      }
    }catch(emailErr){
      // The order is already safely saved to Supabase, so the customer's order is not lost —
      // just log this so it's visible in browser console for debugging.
      console.error("Order saved successfully but both email attempts failed to send:",emailErr);
    }
    rememberOrderLocally(orderId);
    cart=[];updateCartUI();closeCheckout();
    document.getElementById("successRef").textContent="Order Ref: "+orderId;
    document.getElementById("successModal").classList.add("open");
    ["customerName","customerPhone","customerEmail","customerCity","customerAddress"].forEach(id=>document.getElementById(id).value="");
    proofInput.value="";
  }catch(err){
    console.error(err);
    const errText=String(err&&err.message||err);
    if(/photo|image|upload|storage|screenshot/i.test(errText)&&!/Supabase save/i.test(errText)){
      msg.textContent="We couldn't upload your payment screenshot. "+errText.replace(/Please run storage_setup\.sql.*$/i,"Please try again or send it on WhatsApp.");
    }else if(navigator.onLine===false){
      msg.textContent="You appear to be offline. Please check your connection and try again.";
    }else{
      msg.textContent="Something went wrong sending your order. Please try again in a moment.";
    }
  }finally{
    btn.disabled=false;btn.textContent="Submit Order →";
  }
}
function closeSuccess(){document.getElementById("successModal").classList.remove("open")}

// TRACK ORDER
function rememberOrderLocally(orderId){
  try{
    const list=JSON.parse(localStorage.getItem("romiluxe-my-orders")||"[]");
    if(!list.includes(orderId)){
      list.unshift(orderId);
      localStorage.setItem("romiluxe-my-orders",JSON.stringify(list.slice(0,50)));
    }
  }catch(e){}
}
function getLocalOrderIds(){
  try{return JSON.parse(localStorage.getItem("romiluxe-my-orders")||"[]")}catch(e){return []}
}
function openTrackOrder(){
  document.getElementById("trackModal").classList.add("open");
  loadMyOrders();
}
function closeTrackOrder(){document.getElementById("trackModal").classList.remove("open")}
const STATUS_STYLE={
  "Pending":{icon:"🟡",label:"Pending Confirmation",desc:"We've received your order and are confirming your payment."},
  "Approved":{icon:"🟢",label:"Approved",desc:"Your payment has been confirmed. We're preparing your order."},
  "Shipped":{icon:"🚚",label:"Shipped",desc:"Your order is on its way to you."},
  "Delivered":{icon:"✅",label:"Delivered",desc:"Your order has been delivered. Thank you for shopping with us!"}
};
async function loadMyOrders(){
  const result=document.getElementById("trackResult");
  const ids=getLocalOrderIds();
  if(!ids.length){
    result.innerHTML=`
      <p class="checkout-msg" style="text-align:left">You haven't placed any orders from this device yet. Once you check out, your orders will appear here automatically.</p>
      ${phoneFallbackHtml()}`;
    wirePhoneFallback();
    return;
  }
  result.innerHTML=`<p style="font-size:13px;color:var(--muted)">Loading your orders…</p>`;
  try{
    const orFilter=ids.map(id=>`order_id.eq.${encodeURIComponent(id)}`).join(",");
    const res=await fetch(`${SUPABASE_URL}/rest/v1/orders?or=(${orFilter})&select=order_id,status,city,address,products,total,created_at&order=created_at.desc`,{
      headers:{"apikey":SUPABASE_ANON_KEY,"Authorization":"Bearer "+SUPABASE_ANON_KEY}
    });
    if(!res.ok)throw new Error("Supabase fetch failed: "+res.status);
    const rows=await res.json();
    if(!Array.isArray(rows)||!rows.length){
      // A genuinely empty result is not an error — say so plainly, and offer the phone lookup
      // in case the order exists under a different local record (e.g. placed on another visit).
      result.innerHTML=`
        <p class="checkout-msg" style="text-align:left">No orders found on this device right now.</p>
        ${phoneFallbackHtml()}`;
      wirePhoneFallback();
      return;
    }
    result.innerHTML=rows.map(o=>orderCardHtml(o)).join("")+phoneFallbackHtml();
    wirePhoneFallback();
  }catch(e){
    console.error(e);
    result.innerHTML=`
      <p class="checkout-msg" style="text-align:left">${navigator.onLine===false?"You appear to be offline. Please check your connection and try again.":"Something went wrong loading your orders. Please try again."}</p>
      ${phoneFallbackHtml()}`;
    wirePhoneFallback();
  }
}
function orderCardHtml(o){
  const s=STATUS_STYLE[o.status]||STATUS_STYLE["Pending"];
  return `
  <div class="payment-box" style="margin-bottom:14px">
    <div class="payment-box-title">${s.icon} ${s.label}</div>
    <p style="font-size:14px;color:var(--muted);margin-bottom:14px">${s.desc}</p>
    <div class="payment-line"><b>Order Ref:</b> <span>${esc(o.order_id)}</span></div>
    <div class="payment-line"><b>Delivering to:</b> <span>${esc(o.address)}, ${esc(o.city)}</span></div>
    <div class="payment-line"><b>Total:</b> <span>${esc(o.total)}</span></div>
  </div>`;
}
function phoneFallbackHtml(){
  return `
    <div id="phoneFallbackWrap" style="margin-top:10px">
      <a href="javascript:void(0)" id="phoneFallbackLink" style="font-size:13px;color:var(--gold);text-decoration:underline">Don't see your order? Look it up with your phone number</a>
    </div>`;
}
function wirePhoneFallback(){
  const link=document.getElementById("phoneFallbackLink");
  if(!link)return;
  link.onclick=()=>{
    const wrap=document.getElementById("phoneFallbackWrap");
    wrap.innerHTML=`
      <div class="form-grid" style="margin-top:6px">
        <div class="field full"><label>Phone Number used at checkout</label><input id="fallbackPhone" type="tel" placeholder="e.g. 08012345678"></div>
      </div>
      <button class="btn-primary" id="fallbackBtn" style="margin-top:8px" onclick="lookupByPhone()">Find My Orders →</button>
      <div id="fallbackResult" style="margin-top:14px"></div>`;
  };
}
async function lookupByPhone(){
  const raw=document.getElementById("fallbackPhone").value.trim();
  const digits=raw.replace(/\D/g,"");
  const out=document.getElementById("fallbackResult");
  const btn=document.getElementById("fallbackBtn");
  if(!digits||digits.length<10){out.innerHTML=`<p class="checkout-msg" style="text-align:left">Please enter the phone number you used at checkout.</p>`;return}
  btn.disabled=true;btn.textContent="Checking…";
  out.innerHTML="";
  try{
    const res=await fetch(`${SUPABASE_URL}/rest/v1/orders?phone=eq.${encodeURIComponent(digits)}&select=order_id,status,city,address,products,total,created_at&order=created_at.desc`,{
      headers:{"apikey":SUPABASE_ANON_KEY,"Authorization":"Bearer "+SUPABASE_ANON_KEY}
    });
    if(!res.ok)throw new Error("Supabase fetch failed: "+res.status);
    const rows=await res.json();
    if(!Array.isArray(rows)||!rows.length){
      out.innerHTML=`<p class="checkout-msg" style="text-align:left">No orders found with that phone number.</p>`;
    }else{
      rows.forEach(id=>rememberOrderLocally(id.order_id)); // remember for next time on this device
      out.innerHTML=rows.map(o=>orderCardHtml(o)).join("");
    }
  }catch(e){
    console.error(e);
    out.innerHTML=`<p class="checkout-msg" style="text-align:left">${navigator.onLine===false?"You appear to be offline. Please check your connection and try again.":"Something went wrong. Please try again."}</p>`;
  }finally{
    btn.disabled=false;btn.textContent="Find My Orders →";
  }
}

// INIT
const helpMsg=wa("Hello Romiluxe Ng, I need help finding a jewellery product. Please let me know what is currently available.");
["topwa","seller","servicewa"].forEach(id=>{const el=document.getElementById(id);if(el)el.href=helpMsg});

// HOME PAGE: hero photos, new arrivals, collection tiles (only runs where those elements exist)
function renderHome(){
  if(!document.getElementById("hxA1")&&!document.getElementById("freshRow")&&!document.getElementById("tileRetail"))return;
  const all=[];["retail","wholesale"].forEach(t=>D[t].forEach(p=>all.push({t,p})));
  const withImg=all.filter(x=>x.p.image);
  // hero arches: three different products, retail first
  const pick=withImg.filter(x=>x.t==="retail").concat(withImg.filter(x=>x.t==="wholesale")).slice(0,3);
  ["hxA1","hxA2","hxA3"].forEach((id,i)=>{
    const el=document.getElementById(id),x=pick[i];if(!el||!x)return;
    if(el.dataset.pid===x.t+x.p.id)return;el.dataset.pid=x.t+x.p.id;
    el.querySelector("img")?.remove();el.insertAdjacentHTML("afterbegin",imgTag(x.p.image,x.p.name,i===0?'fetchpriority="high"':""));el.classList.add("has-img");
  });
  // Hero photos are decoration only: no "Just in" chip and no tap-to-open.
  const chip=document.getElementById("hxChip");
  if(chip){chip.hidden=true;chip.onclick=null}
  [["tileRetail","retail"],["tileWholesale","wholesale"],["tilePerfume","perfume"],["tileCosmetics","cosmetics"]].forEach(([id,t])=>{
    const el=document.getElementById(id);if(!el)return;
    const first=D[t].find(p=>p.image);
    if(first)el.style.backgroundImage=`url("${thumbUrl(first.image).replace(/"/g,"%22")}")`;
    el.classList.toggle("soon",!D[t].length);
  });
}
function renderAllGrids(){
  ["retail","wholesale","perfume","cosmetics"].forEach(t=>renderGrid(t,"all"));
  updateProductCounts();
  renderHome();
}
function refreshProducts(){
  return loadDbProducts().then(()=>{productsLoadedOnce=true;renderAllGrids()});
}
function retryProducts(){productsLoadedOnce=false;renderAllGrids();refreshProducts()}
if(loadCachedProducts())productsLoadedOnce=true;
renderAllGrids();
loadSavedCart();
updateCartUI();
// All product data lives in Supabase (single source of truth, edited via the admin page).
refreshProducts();

// 3D TILT ON PRODUCT CARDS (pointer devices only)
if(window.matchMedia&&window.matchMedia("(hover:hover) and (pointer:fine)").matches){
  document.addEventListener("mousemove",e=>{
    const card=e.target.closest(".product-card");
    if(!card)return;
    const r=card.getBoundingClientRect();
    const px=(e.clientX-r.left)/r.width-0.5;
    const py=(e.clientY-r.top)/r.height-0.5;
    card.style.transform=`translateY(-8px) rotateX(${(-py*10).toFixed(2)}deg) rotateY(${(px*10).toFixed(2)}deg)`;
  });
  document.addEventListener("mouseout",e=>{
    const card=e.target.closest(".product-card");
    if(card&&!card.contains(e.relatedTarget))card.style.transform="";
  });
}

// THEME TOGGLE (light by default; visitors can switch to dark and it is remembered)
function applyTheme(theme,remember){
  document.documentElement.setAttribute("data-theme",theme);
  const ic=document.getElementById("themeIcon");if(ic)ic.textContent=theme==="dark"?"☀️":"🌙";
  if(remember){try{localStorage.setItem("romiluxe-theme-v2",theme)}catch(e){}}
}
function toggleTheme(){
  const current=document.documentElement.getAttribute("data-theme")==="dark"?"dark":"light";
  applyTheme(current==="dark"?"light":"dark",true);
}
(function initTheme(){
  let saved="light";
  try{const v=localStorage.getItem("romiluxe-theme-v2");if(v==="dark"||v==="light")saved=v}catch(e){}
  applyTheme(saved,false);
})();

function toggleMenu(force){
  const m=document.getElementById("mobileMenu"),sc=document.getElementById("menuScrim"),b=document.getElementById("menuBtn");if(!m)return;
  const open=typeof force==="boolean"?force:m.hidden;
  m.hidden=!open;sc.hidden=!open;b.classList.toggle("open",open);b.setAttribute("aria-expanded",open?"true":"false");
}
document.addEventListener("keydown",e=>{if(e.key==="Escape")toggleMenu(false)});
window.addEventListener("resize",()=>{if(innerWidth>768)toggleMenu(false)});
