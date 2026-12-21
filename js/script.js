function VIS(){ return PRODUCTS.filter(function(p){ return !p.hidden; }); }
// ── CONFIG ──
var WA_NUMBER = '447536684838';
var SHOP_EMAIL = 'smartcoolinghq@gmail.com';
var FREE_DELIVERY_OVER = 299;                         // keep in step with api/checkout.js
var CHECKOUT_ENDPOINT = '/api/checkout';

// ── ANALYTICS EVENTS (cookieless; does nothing unless an analytics provider is set in build/site_config.py) ──
function track(name, props){
  try{
    props = props || {};
    if(typeof window.plausible === 'function'){ window.plausible(name, {props: props}); return; }
    if(window.goatcounter && typeof window.goatcounter.count === 'function'){
      window.goatcounter.count({path: 'event/' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: name, event: true});
    }
  }catch(e){}
}
function cartSummary(){ return {items: cart.reduce(function(n,i){ return n + i.q; }, 0), value_eur: Math.round(cartTotal())}; }

window.onload = function(){
  var I = IMG;
  function si(id, slug){ if(I[slug] && document.getElementById(id)) document.getElementById(id).src = I[slug]; }
  si('hero-bg','hero-lifestyle-bg');
  si('hp1','lg-dualcool-lifestyle');
  si('hp2','mitsubishi-msz-ln-white');
  si('hp3','delonghi-pinguino-care4me');
  si('blog1','vevor-portable');
  si('blog2','lg-dualcool-angle');
  loadState();
  if(document.getElementById('feat-grid')) renderFeatured();
  if(document.getElementById('new-list')) buildMiniLists();
  if(document.getElementById('sb-cats')) buildSidebar();
  renderProducts();
  updateCartUI();
  updateWishUI();
  confirmOrder();
  route();
};
window.addEventListener('hashchange', route);

// Opens the right view for links such as /#cart, /#payments or /?q=daikin#shop
function route(){
  if(!document.getElementById('view-home')) return;
  var h = location.hash.replace('#','');
  var qs = new URLSearchParams(location.search), q = qs.get('q'), cat = qs.get('cat');
  if(h === 'shop' && (q || cat)){
    var sq = document.getElementById('shop-q'); if(sq) sq.value = q || '';
    var hq = document.getElementById('hdr-q'); if(hq) hq.value = q || '';
    activeType = TL[cat] ? cat : 'all';
    setView('shop'); markNav(activeType); buildSidebar(); renderProducts();
  }
  else if(h === 'payments') showPayments();
  else if(document.getElementById('view-'+h)) setView(h);
}
var CAT_SLUG = {portableAC:'portable-air-conditioners', splitAC:'split-air-conditioners', premiumSplitAC:'premium-split-air-conditioners', centralAC:'central-air-conditioning', windowAC:'window-air-conditioners', commercialAC:'commercial-air-conditioning', portableSplitAC:'portable-split-air-conditioners'};
function slugify(s){ return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }
function purl(p){ return '/product/' + slugify(p.brand+' '+p.series) + '/'; }

// Enter / Space activates anything marked role="button"
document.addEventListener('keydown', function(e){
  if((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON'){
    e.preventDefault(); e.target.click();
  }
});

// ── HELPERS ──
function esc(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function money(n){
  return '€' + Number(n).toLocaleString('en-GB', {minimumFractionDigits:2, maximumFractionDigits:2});
}
function baseSize(p){ var m = /[\d,]+/.exec(p.btu||''); return m ? m[0] : ''; }
function sizeLabel(p){ var b = baseSize(p); return b ? (p.single ? b + ' BTU' : b + ' BTU size') : 'Capacity confirmed before you order'; }
function pkey(p){ return p.brand + '|' + p.series; }
function findProduct(key){
  for(var i=0;i<PRODUCTS.length;i++) if(pkey(PRODUCTS[i]) === key) return PRODUCTS[i];
  return null;
}
function imgTag(p, alt){
  var src = p.img && IMG[p.img] ? IMG[p.img] : '';
  return src ? '<img src="'+src+'" alt="'+esc(alt)+'" loading="lazy">' : '';
}

// ── VIEWS ──
function setView(n){
  var target = document.getElementById('view-'+n);
  if(!target){ location.href = '/#'+n; return; }
  document.querySelectorAll('.view').forEach(function(v){v.classList.remove('active')});
  target.classList.add('active');
  if(n !== 'shop') document.querySelectorAll('.cni').forEach(function(c){c.classList.remove('active')});
  if(n === 'cart') renderCart();
  if(n === 'wishlist') renderWishlist();
  window.scrollTo(0,0);
}
function navCat(el,t){ shopByType(t); }
function markNav(t){
  document.querySelectorAll('.cni').forEach(function(c){
    c.classList.toggle('active', c.getAttribute('data-t') === t);
  });
}
function doSearch(){
  var q = (document.getElementById('hdr-q')||{}).value || '';
  var cat = (document.getElementById('hdr-cat')||{}).value || 'all';
  if(!document.getElementById('view-shop')){ location.href = '/?q='+encodeURIComponent(q)+'&cat='+encodeURIComponent(cat)+'#shop'; return; }
  var sq = document.getElementById('shop-q');
  if(sq) sq.value = q;
  activeType = cat; activeBrand = 'all'; activeRating = ''; priceMin = 0; priceMax = Infinity;
  setView('shop'); markNav(cat); buildSidebar(); renderProducts();
}
function searchShop(q){
  if(!document.getElementById('view-shop')){ location.href = '/?q='+encodeURIComponent(q)+'#shop'; return; }
  var sq = document.getElementById('shop-q');
  if(sq) sq.value = q;
  activeType = 'all'; activeBrand = 'all'; activeRating = ''; priceMin = 0; priceMax = Infinity;
  setView('shop'); buildSidebar(); renderProducts();
}
function goCheckout(){
  if(!document.getElementById('checkout-body')) location.href = '/checkout/';
}
function showPayments(){
  renderOrderBox();
  var sec = document.getElementById('payments');
  if(!sec){ location.href = '/#payments'; return; }
  if(sec) sec.scrollIntoView({behavior:'smooth', block:'start'});
}

// ── CLIPBOARD ──
function copyAddr(id,btn){
  var t=document.getElementById(id).textContent.trim();
  var done=function(){var o=btn.textContent;btn.textContent='Copied!';setTimeout(function(){btn.textContent=o},1500)};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(done,function(){fallback()})}else{fallback()}
  function fallback(){var r=document.createRange();r.selectNode(document.getElementById(id));var sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);try{document.execCommand('copy');done()}catch(e){}}
}

// ── SAVED STATE (cart + wish list stay after a page reload) ──
var cart = [];      // [{k:'Brand|Series', q:2}]
var wish = [];      // ['Brand|Series']
var orderRef = '';
var payMethod = 'bank';
var PAY_LABELS = {bank:'Bank Transfer', paypal:'PayPal', card:'Card or local payment method'};

function loadState(){
  try{
    var s = JSON.parse(localStorage.getItem('schq-state') || '{}');
    if(Array.isArray(s.cart)) cart = s.cart.filter(function(i){ return i && findProduct(i.k) && i.q > 0; });
    if(Array.isArray(s.wish)) wish = s.wish.filter(function(k){ return findProduct(k); });
    if(typeof s.orderRef === 'string') orderRef = s.orderRef;
    if(PAY_LABELS[s.payMethod]) payMethod = s.payMethod;
  }catch(e){}
  selectPay(payMethod);
}
function saveState(){
  try{ localStorage.setItem('schq-state', JSON.stringify({cart:cart, wish:wish, orderRef:orderRef, payMethod:payMethod})); }catch(e){}
}
function newOrderRef(){
  var d = new Date();
  function p2(n){ return (n<10?'0':'')+n; }
  return 'SC-' + String(d.getFullYear()).slice(2) + p2(d.getMonth()+1) + p2(d.getDate()) + '-' + Math.floor(1000 + Math.random()*9000);
}

// ── CART ──
function cartCount(){ return cart.reduce(function(n,i){ return n+i.q; }, 0); }
function cartTotal(){ return cart.reduce(function(n,i){ var p=findProduct(i.k); return n + (p ? p.low*i.q : 0); }, 0); }

function addToCart(e, idx){
  if(e) e.stopPropagation();
  var p = PRODUCTS[idx]; if(!p) return;
  var k = pkey(p), found = null;
  cart.forEach(function(i){ if(i.k === k) found = i; });
  if(found) found.q++; else cart.push({k:k, q:1});
  track('Add to cart', {product: p.brand + ' ' + p.series});
  if(!orderRef) orderRef = newOrderRef();
  saveState(); updateCartUI();
  var btn = e && e.currentTarget;
  if(btn && btn.classList && btn.classList.contains('btn-cart-sm')){
    var orig = btn.textContent;
    btn.textContent = '✓ ADDED'; btn.classList.add('added');
    setTimeout(function(){ btn.textContent = orig; btn.classList.remove('added'); }, 1600);
  }
}
function changeQty(key, d){
  cart.forEach(function(i){ if(i.k === key) i.q += d; });
  cart = cart.filter(function(i){ return i.q > 0; });
  if(!cart.length) orderRef = '';
  saveState(); updateCartUI();
}
function removeFromCart(key){
  cart = cart.filter(function(i){ return i.k !== key; });
  if(!cart.length) orderRef = '';
  saveState(); updateCartUI();
}
function clearCart(){ cart = []; orderRef = ''; saveState(); updateCartUI(); }

function updateCartUI(){
  var n = cartCount();
  var cc=document.getElementById('cart-count'), cb=document.getElementById('cart-badge'), ct=document.getElementById('cart-total');
  if(cc) cc.textContent = n;
  if(cb) cb.textContent = n;
  if(ct) ct.textContent = money(cartTotal());
  var ac = document.getElementById('acct-cart');
  if(ac) ac.textContent = n + (n===1?' item':' items');
  renderCart(); renderOrderBox(); renderCheckout();
}

function cartRows(editable){
  return cart.map(function(i){
    var p = findProduct(i.k), k = esc(i.k).replace(/&#39;/g, '\\&#39;');
    var qty = editable
      ? '<div class="qty"><button type="button" aria-label="Decrease quantity" onclick="changeQty(\''+k+'\',-1)">−</button><span>'+i.q+'</span><button type="button" aria-label="Increase quantity" onclick="changeQty(\''+k+'\',1)">+</button></div>'
      : '<div class="qty-ro">× '+i.q+'</div>';
    return '<div class="crow">'
      + '<div class="crow-img">'+imgTag(p, p.brand+' '+p.series)+'</div>'
      + '<div class="crow-name"><span class="pbrand">'+esc(p.brand)+'</span><strong>'+esc(p.series)+'</strong><span class="crow-unit">'+sizeLabel(p)+' · '+money(p.low)+' each</span></div>'
      + qty
      + '<div class="crow-total">'+money(p.low*i.q)+'</div>'
      + (editable ? '<button type="button" class="crow-x" aria-label="Remove '+esc(p.brand+' '+p.series)+'" onclick="removeFromCart(\''+k+'\')">✕</button>' : '')
      + '</div>';
  }).join('');
}
function emptyBox(title, text){
  return '<div class="empty-box"><h2>'+title+'</h2><p>'+text+'</p>'
    + '<button type="button" class="btn-yel" onclick="setView(\'shop\')">Browse Products</button></div>';
}
function renderCart(){
  var el = document.getElementById('cart-body'); if(!el) return;
  if(!cart.length){ el.innerHTML = emptyBox('Your cart is empty','Add a product with the ADD TO CART button and it will show up here.'); return; }
  el.innerHTML = '<div class="cart-panel">' + cartRows(true)
    + '<div class="cart-foot">'
    + '<button type="button" class="btn-plain" onclick="clearCart()">Empty cart</button>'
    + '<div class="cart-sum"><span>Total ('+cartCount()+' item'+(cartCount()===1?'':'s')+')</span><strong>'+money(cartTotal())+'</strong></div>'
    + '</div>'
    + '<div class="cart-actions">'
    + '<button type="button" class="btn-plain" onclick="setView(\'shop\')">‹ Continue shopping</button>'
    + '<button type="button" class="btn-yel" onclick="goCheckout()">Proceed to checkout ›</button>'
    + '</div>'
    + '<p class="cart-note">Prices are for the size shown on each line. Delivery is free on orders of '+money(FREE_DELIVERY_OVER)+' or more.</p>'
    + '</div>';
}

// ── CHECKOUT / PAYMENT ──
function selectPay(m){
  if(!PAY_LABELS[m]) return;
  payMethod = m;
  Object.keys(PAY_LABELS).forEach(function(id){
    var tab = document.getElementById('paytab-'+id), panel = document.getElementById('paypanel-'+id);
    if(tab){ tab.classList.toggle('on', id===m); tab.setAttribute('aria-selected', id===m ? 'true' : 'false'); }
    if(panel) panel.classList.toggle('on', id===m);
  });
  saveState(); renderOrderBox();
}
function orderText(){
  var lines = ['Hello SmartCoolingHQ, I\'d like to place an order.', '', 'Order number: '+orderRef];
  cart.forEach(function(i){ var p=findProduct(i.k); lines.push('- '+i.q+' x '+p.brand+' '+p.series+(baseSize(p)?' '+baseSize(p)+' BTU':'')+' ('+money(p.low)+')'); });
  lines.push('Total: '+money(cartTotal()));
  lines.push('Payment method: '+PAY_LABELS[payMethod]);
  return lines.join('\n');
}
function renderOrderBox(){
  var refs = document.querySelectorAll('.order-ref');
  for(var r=0;r<refs.length;r++) refs[r].textContent = cart.length && orderRef ? '('+orderRef+')' : '';
  var el = document.getElementById('order-box'); if(!el) return;
  if(!cart.length){
    el.innerHTML = '<div class="ob-empty"><span>Your cart is empty. Add products first, then come back here to send your order.</span>'
      + '<button type="button" class="btn-yel" onclick="setView(\'shop\')">Browse Products</button></div>';
    return;
  }
  var txt = orderText();
  el.innerHTML = '<div class="ob-head"><h3>Your Order</h3><span class="ob-ref">Order number: <b>'+esc(orderRef)+'</b></span>'
    + '<button type="button" class="btn-plain" onclick="setView(\'cart\')">Edit cart</button></div>'
    + cartRows(false)
    + '<div class="ob-total"><span>Total</span><strong>'+money(cartTotal())+'</strong></div>'
    + '<div class="ob-pay">Paying by: <b>'+PAY_LABELS[payMethod]+'</b> — change it with the buttons below.</div>'
    + '<div class="ob-send">'
    + '<a class="wa-btn" target="_blank" rel="noopener" onclick="track(\'Order sent\', {method: \'whatsapp\'})" href="https://wa.me/'+WA_NUMBER+'?text='+encodeURIComponent(txt)+'">💬 Send order on WhatsApp</a>'
    + '<a class="mail-btn" onclick="track(\'Order sent\', {method: \'email\'})" href="mailto:'+SHOP_EMAIL+'?subject='+encodeURIComponent('Order '+orderRef)+'&body='+encodeURIComponent(txt)+'">✉ Send order by email</a>'
    + '</div>';
}

// ── CHECKOUT PAGE (card payment through Stripe, or send the order by WhatsApp / email) ──
function renderCheckout(msg){
  var el = document.getElementById('checkout-body'); if(!el) return;
  if(!cart.length){ el.innerHTML = emptyBox('Your cart is empty','Add a product before checking out.'); return; }
  var total = cartTotal(), txt = orderText(), below = total < FREE_DELIVERY_OVER;
  el.innerHTML = '<div class="order-box"><div class="ob-head"><h2>Your Order</h2><span class="ob-ref">Order number: <b>'+esc(orderRef)+'</b></span>'
    + '<button type="button" class="btn-plain" onclick="setView(\'cart\')">Edit cart</button></div>'
    + cartRows(false)
    + '<div class="ob-total"><span>Delivery</span><span>'+(below ? 'Quoted separately for orders under '+money(FREE_DELIVERY_OVER) : 'Free')+'</span></div>'
    + '<div class="ob-total"><span>Total</span><strong>'+money(total)+'</strong></div></div>'
    + '<div class="co-grid">'
    + '<section class="info-box"><h2>Pay by card or local payment method</h2>'
    + (below
        ? '<p>Card checkout is available for orders of '+money(FREE_DELIVERY_OVER)+' or more. For this order, send it to us and we will reply with the delivery cost.</p>'
        : '<p>You are taken to a secure Stripe payment page to enter your delivery address and pay by card, Apple Pay, Google Pay or a local method such as iDEAL | Wero, Bancontact, EPS, Przelewy24, BLIK, SEPA Direct Debit or Klarna. Only the methods available in your country are shown. We never see your card number or bank login.</p>'
          + '<button type="button" class="btn-yel" id="pay-btn" onclick="payByCard()">Pay '+money(total)+' securely</button>')
    + '<p class="co-msg" id="co-msg" role="alert">'+(msg ? esc(msg) : '')+'</p></section>'
    + '<section class="info-box"><h2>Or send us your order</h2><p>Prefer to talk first or pay another way? Send the order and we will confirm it with you.</p>'
    + '<div class="ob-send"><a class="wa-btn" target="_blank" rel="noopener" onclick="track(\'Order sent\', {method: \'whatsapp\'})" href="https://wa.me/'+WA_NUMBER+'?text='+encodeURIComponent(txt)+'">\uD83D\uDCAC Send order on WhatsApp</a>'
    + '<a class="mail-btn" onclick="track(\'Order sent\', {method: \'email\'})" href="mailto:'+SHOP_EMAIL+'?subject='+encodeURIComponent('Order '+orderRef)+'&body='+encodeURIComponent(txt)+'">\u2709 Send order by email</a></div>'
    + '<p><a href="/#payments">See all payment methods</a></p></section></div>'
    + payOtherBox();
  if(location.hash === '#pay-other'){ var b = document.getElementById('pay-other'); if(b) b.scrollIntoView(); }
}
// ── BANK TRANSFER / PAYPAL: the customer asks for the details, the Worker emails the shop ──
var PAY_REQUEST_ENDPOINT = '/api/payment-request';
function payOtherBox(){
  var m = (payMethod === 'paypal') ? 'paypal' : 'bank';
  return '<section class="info-box pay-other" id="pay-other"><h2>Pay by bank transfer or PayPal</h2>'
    + '<p>Tell us how you want to pay. We email you our bank or PayPal details for this order. Use your order number <b>'+esc(orderRef)+'</b> as the payment reference.</p>'
    + '<form id="pr-form" onsubmit="return sendPayRequest(event)" novalidate>'
    + '<fieldset class="pr-methods"><legend>Payment method</legend>'
    + '<label><input type="radio" name="method" value="bank"'+(m==='bank'?' checked':'')+'> Bank transfer</label>'
    + '<label><input type="radio" name="method" value="paypal"'+(m==='paypal'?' checked':'')+'> PayPal</label></fieldset>'
    + '<div class="pr-fields">'
    + '<label>Full name <span class="req">*</span><input name="name" required autocomplete="name" maxlength="100"></label>'
    + '<label>Email for the payment details <span class="req">*</span><input type="email" name="email" required autocomplete="email" maxlength="200"></label>'
    + '<label>Phone or WhatsApp <span class="opt">optional</span><input type="tel" name="phone" autocomplete="tel" maxlength="40"></label>'
    + '<label class="wide">Anything we should know <span class="opt">optional</span><textarea name="note" rows="2" maxlength="500"></textarea></label>'
    + '<label class="pr-hp" aria-hidden="true">Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label>'
    + '</div>'
    + '<button type="submit" class="btn-yel" id="pr-btn">Request payment details</button>'
    + '<p class="co-msg" id="pr-msg" role="alert"></p>'
    + '<p class="rp-small">We use your name and email only to send the payment details and handle this order. See our <a href="/privacy/">privacy policy</a>.</p>'
    + '</form></section>';
}
function sendPayRequest(e){
  if(e) e.preventDefault();
  var f = document.getElementById('pr-form'), msg = document.getElementById('pr-msg'), btn = document.getElementById('pr-btn');
  var d = new FormData(f), method = d.get('method'), name = String(d.get('name')||'').trim(), email = String(d.get('email')||'').trim();
  if(!method){ msg.textContent = 'Please choose bank transfer or PayPal.'; return false; }
  if(name.length < 2){ msg.textContent = 'Please enter your name.'; f.name.focus(); return false; }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){ msg.textContent = 'Please enter a valid email address.'; f.email.focus(); return false; }
  payMethod = method; saveState();
  btn.disabled = true; btn.textContent = 'Sending\u2026'; msg.textContent = '';
  var body = {ref: orderRef, items: cart, method: method, name: name, email: email, phone: d.get('phone'), note: d.get('note'), website: d.get('website')};
  fetch(PAY_REQUEST_ENDPOINT, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)})
    .then(function(r){ return r.json().then(function(x){ return {ok:r.ok, d:x}; }, function(){ return {ok:false, d:{}}; }); })
    .then(function(r){
      if(r.ok && r.d.ok){
        track('Payment details requested', {method: method});
        document.getElementById('pay-other').innerHTML = '<h2>Request sent</h2><p>Thank you, '+esc(name)+'. We have your request to pay by <b>'+PAY_LABELS[method]+'</b> for order <b>'+esc(orderRef)+'</b>.</p>'
          + '<p>We will email the payment details to <b>'+esc(email)+'</b>. When you pay, use <b>'+esc(orderRef)+'</b> as the reference. Your order is confirmed once we have confirmed it with you by email or WhatsApp.</p>'
          + '<p>Not received anything? Check your spam folder, or <a target="_blank" rel="noopener" href="https://wa.me/'+WA_NUMBER+'?text='+encodeURIComponent(orderText())+'">message us on WhatsApp</a>.</p>';
        return;
      }
      payFail(r.d.message, method);
    })
    .catch(function(){ payFail(null, method); });
  return false;
}
function payFail(message, method){
  var btn = document.getElementById('pr-btn'), msg = document.getElementById('pr-msg');
  btn.disabled = false; btn.textContent = 'Request payment details';
  var txt = orderText().replace(/Payment method: .*/, 'Payment method: '+PAY_LABELS[method]+' (please send me the details)');
  msg.innerHTML = esc(message || 'We could not send your request just now.')
    + (message ? '' : ' Please send it <a href="mailto:'+SHOP_EMAIL+'?subject='+encodeURIComponent('Payment details for order '+orderRef)+'&body='+encodeURIComponent(txt)+'">by email</a> or <a target="_blank" rel="noopener" href="https://wa.me/'+WA_NUMBER+'?text='+encodeURIComponent(txt)+'">on WhatsApp</a> instead.');
}
function payByCard(){
  track('Card payment started', cartSummary());
  var btn = document.getElementById('pay-btn'); if(btn){ btn.disabled = true; btn.textContent = 'Opening secure payment\u2026'; }
  fetch(CHECKOUT_ENDPOINT, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ref: orderRef, items: cart})})
    .then(function(r){ return r.json().then(function(d){ return {ok:r.ok, d:d}; }, function(){ return {ok:false, d:{}}; }); })
    .then(function(r){
      if(r.ok && r.d.url){ location.href = r.d.url; return; }
      renderCheckout(r.d.error === 'not_configured' ? 'Card payment is not switched on yet. Please send your order by WhatsApp or email instead.'
        : r.d.message || 'We could not start the card payment. Please try again, or send your order by WhatsApp or email.');
    })
    .catch(function(){ renderCheckout('We could not reach the payment service. Please try again, or send your order by WhatsApp or email.'); });
}
// Runs on /order-confirmed/ after Stripe sends the buyer back
function confirmOrder(){
  var ref = document.getElementById('confirm-ref'); if(!ref) return;
  var qs = new URLSearchParams(location.search);
  ref.textContent = qs.get('ref') || orderRef || '';
  if(qs.get('session_id')){ track('Purchase', {method: 'card'}); cart = []; orderRef = ''; saveState(); updateCartUI(); }
}

// ── WISH LIST ──
function inWish(p){ return wish.indexOf(pkey(p)) > -1; }
function toggleWish(e, idx){
  if(e) e.stopPropagation();
  var p = PRODUCTS[idx]; if(!p) return;
  var k = pkey(p), at = wish.indexOf(k);
  if(at > -1) wish.splice(at,1); else { wish.push(k); track('Add to wishlist', {product: p.brand + ' ' + p.series}); }
  saveState(); updateWishUI();
}
function updateWishUI(){
  var wc = document.getElementById('wish-count'); if(wc) wc.textContent = wish.length;
  var aw = document.getElementById('acct-wish'); if(aw) aw.textContent = wish.length + ' saved';
  var btns = document.querySelectorAll('.btn-wish-sm');
  for(var i=0;i<btns.length;i++){
    var p = PRODUCTS[+btns[i].getAttribute('data-i')], on = p && inWish(p);
    btns[i].classList.toggle('on', !!on);
    btns[i].textContent = on ? '♥' : '♡';
    btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  renderWishlist();
}
function renderWishlist(){
  var el = document.getElementById('wish-body'); if(!el) return;
  var list = PRODUCTS.filter(inWish);
  if(!list.length){ el.innerHTML = emptyBox('Your wish list is empty','Tap the ♡ on any product to save it here.'); return; }
  el.innerHTML = '<div class="shop-grid">' + list.map(shopCard).join('') + '</div>';
  updateWishButtonsOnly();
}
function updateWishButtonsOnly(){
  var btns = document.querySelectorAll('#wish-body .btn-wish-sm');
  for(var i=0;i<btns.length;i++){ btns[i].classList.add('on'); btns[i].textContent='♥'; btns[i].setAttribute('aria-pressed','true'); }
}

// ── STAR RATING ──
function st(rv){
  if(!rv) return '';
  var s='';
  for(var i=0;i<5;i++) s += (i < Math.floor(rv)) ? '★' : '☆';
  return s;
}

// ── CARD BUILDERS ──
var ILL_FILE = {"portableAC":"portable","splitAC":"split","premiumSplitAC":"premium","centralAC":"central","windowAC":"window","commercialAC":"cassette","portableSplitAC":"portablesplit"};
function noImg(p){
  if(p) return '<span class="ill-wrap"><img src="/images/ill/'+(ILL_FILE[p.type]||'split')+'.svg" alt="Illustration of a '+esc((TL[p.type]||'air conditioner').toLowerCase())+'" loading="lazy" width="240" height="180"><span class="ill-tag">Illustration</span></span>';
  return '<div class="pcard-noimg"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#ddd" stroke-width="1.5" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="5" y1="5" x2="19" y2="19"/><line x1="5" y1="19" x2="19" y2="5"/></svg></div>';
}

function badgeHtml(b){
  if(!b) return '';
  var cls = b==='new'?'new' : b==='top'?'top' : 'sale';
  var lbl = b==='top'?'FEATURED' : b==='new'?'NEW ARRIVAL' : 'BUDGET PICK';
  return '<div class="pbadge '+cls+'">'+lbl+'</div>';
}
function actionsHtml(p){
  var i = PRODUCTS.indexOf(p), on = inWish(p);
  return '<div class="pactions">'
    + '<button type="button" class="btn-cart-sm" onclick="addToCart(event,'+i+')">ADD TO CART</button>'
    + '<button type="button" class="btn-wish-sm'+(on?' on':'')+'" data-i="'+i+'" aria-pressed="'+(on?'true':'false')+'" aria-label="Save '+esc(p.brand+' '+p.series)+' to wish list" onclick="toggleWish(event,'+i+')">'+(on?'♥':'♡')+'</button>'
    + '</div>';
}

function featCard(p){
  var imgH = imgTag(p, p.brand+' '+p.series) || noImg(p);
  return '<div class="pcard">'
    + badgeHtml(p.badge)
    + '<a class="pcard-img" href="'+purl(p)+'">'+imgH+'</a>'
    + '<div class="pbrand">'+esc(p.brand)+'</div>'
    + '<a class="pname" href="'+purl(p)+'">'+esc(p.series)+'</a>'
    + '<div class="pprice">'+money(p.low)+'</div>'
    + '<div class="prange">'+sizeLabel(p)+'</div>'
    + actionsHtml(p) + '</div>';
}

function miniCard(p){
  var imgH = imgTag(p, p.brand)
    || '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ccc" stroke-width="1.5"><circle cx="12" cy="12" r="9"/></svg>';
  return '<a class="mini-item" href="'+purl(p)+'">'
    + '<div class="mini-thumb">'+imgH+'</div>'
    + '<div><div class="mini-name">'+esc(p.brand+' '+p.series)+'</div>'
    + '<div class="mini-price">'+money(p.low)+'</div></div>'
    + '</a>';
}

function shopCard(p){
  var imgH = imgTag(p, p.brand+' '+p.series) || noImg(p);
  return '<div class="sc">'
    + badgeHtml(p.badge)
    + '<a class="pcard-img" href="'+purl(p)+'">'+imgH+'</a>'
    + '<div class="pbrand">'+esc(p.brand)+'</div>'
    + '<a class="pname" href="'+purl(p)+'">'+esc(p.series)+'</a>'
    + '<div class="pprice">'+money(p.low)+'</div>'
    + '<div class="prange">'+sizeLabel(p)+'</div>'
    + actionsHtml(p) + '</div>';
}

// ── FEATURED ──
var featTab='all', featOffset=0;
function setFeatTab(t, el){
  featTab=t; featOffset=0;
  document.querySelectorAll('.stab').forEach(function(b){b.classList.remove('on')});
  el.classList.add('on');
  renderFeatured();
}
function scrollFeat(d){
  var list = featTab==='all' ? VIS() : VIS().filter(function(p){return p.type===featTab;});
  var maxOff = Math.max(0, Math.ceil(list.length/5)-1);
  featOffset = Math.min(maxOff, Math.max(0, featOffset+d));
  renderFeatured();
}
function renderFeatured(){
  var list = featTab==='all' ? VIS() : VIS().filter(function(p){return p.type===featTab;});
  var slice = list.slice(featOffset*5, featOffset*5+5);
  if(!slice.length){ featOffset=0; slice=list.slice(0,5); }
  document.getElementById('feat-grid').innerHTML = slice.map(featCard).join('');
}

// ── 3-COLUMN MINI LISTS ──
function buildMiniLists(){
  var newP = VIS().filter(function(p){return p.badge==='new';}).slice(0,4);
  var saleP = VIS().filter(function(p){return !p.est;}).sort(function(a,b){return a.low-b.low;}).slice(0,4);
  var viewP = VIS().filter(function(p){return p.type==='premiumSplitAC' && !p.est;}).slice(0,4);
  document.getElementById('new-list').innerHTML = newP.map(miniCard).join('');
  document.getElementById('sale-list').innerHTML = saleP.map(miniCard).join('');
  document.getElementById('view-list').innerHTML = viewP.map(miniCard).join('');
}

// ── SIDEBAR ──
var TYPES = ['all','portableAC','splitAC','premiumSplitAC','centralAC','windowAC','commercialAC','portableSplitAC'];
var TL2 = Object.assign({all:'All Categories'}, TL);
var RATINGS = ['','A+++','A++','A+','A','High Efficiency'];
var PRICES = [
  {l:'All Prices', mn:0, mx:Infinity},
  {l:'Under €500', mn:0, mx:500},
  {l:'€500 – €999', mn:500, mx:1000},
  {l:'€1,000 – €1,999', mn:1000, mx:2000},
  {l:'€2,000 and over', mn:2000, mx:Infinity}
];
var activeType='all', activeBrand='all', activeRating='', priceMin=0, priceMax=Infinity;

function sbItem(on, attrs, label, n){
  return '<div class="sb-item'+(on?' on':'')+'" role="button" tabindex="0" '+attrs+'>'+label+'<span class="sb-count">'+n+'</span></div>';
}
function buildSidebar(){
  // Categories
  document.getElementById('sb-cats').innerHTML = TYPES.map(function(t){
    var n = t==='all' ? VIS().length : VIS().filter(function(p){return p.type===t;}).length;
    return sbItem(t===activeType, 'data-t="'+t+'" onclick="setCat(this)"', TL2[t], n);
  }).join('');

  // Brands
  var brnds = ['all'].concat([...new Set(VIS().map(function(p){return p.brand;}))].sort());
  document.getElementById('sb-brands').innerHTML = brnds.map(function(b){
    var n = b==='all' ? VIS().length : VIS().filter(function(p){return p.brand===b;}).length;
    return sbItem(b===activeBrand, 'data-b="'+esc(b)+'" onclick="setBrand(this)"', b==='all' ? 'All Brands' : esc(b), n);
  }).join('');

  // Energy rating (counts come from the product list)
  document.getElementById('sb-energy').innerHTML = RATINGS.map(function(r, i){
    var n = r==='' ? VIS().length : VIS().filter(function(p){return p.rating===r;}).length;
    return sbItem(r===activeRating, 'onclick="setRating('+i+')"', r==='' ? 'All Ratings' : r, n);
  }).join('');

  // Price range
  document.getElementById('sb-price').innerHTML = PRICES.map(function(r, i){
    var n = VIS().filter(function(p){return p.low>=r.mn && p.low<r.mx;}).length;
    return sbItem(r.mn===priceMin && r.mx===priceMax, 'onclick="setPrice('+i+')"', r.l, n);
  }).join('');
}

function setCat(el){ activeType = el.getAttribute('data-t'); markNav(activeType); buildSidebar(); renderProducts(); }
function setBrand(el){ activeBrand = el.getAttribute('data-b'); buildSidebar(); renderProducts(); }
function setRating(i){ activeRating = RATINGS[i]; buildSidebar(); renderProducts(); }
function setPrice(i){ priceMin = PRICES[i].mn; priceMax = PRICES[i].mx; buildSidebar(); renderProducts(); }

function shopByType(t){
  if(!document.getElementById('view-shop')){ location.href = CAT_SLUG[t] ? '/category/'+CAT_SLUG[t]+'/' : '/#shop'; return; }
  activeType=t; activeBrand='all'; activeRating=''; priceMin=0; priceMax=Infinity;
  var sq = document.getElementById('shop-q'); if(sq) sq.value = '';
  setView('shop'); markNav(t); buildSidebar(); renderProducts();
}

// ── SHOP RENDER ──
function renderProducts(){
  var q = '';
  var sq = document.getElementById('shop-q');
  if(sq) q = (sq.value||'').toLowerCase().trim();
  var sort = document.getElementById('sort-sel') ? document.getElementById('sort-sel').value : 'default';
  var list = VIS().filter(function(p){
    return (activeType==='all' || p.type===activeType)
      && (activeBrand==='all' || p.brand===activeBrand)
      && (!activeRating || p.rating===activeRating)
      && p.low >= priceMin && p.low < priceMax
      && (!q || (p.brand+' '+p.series+' '+(TL[p.type]||'')).toLowerCase().indexOf(q) > -1);
  });
  if(sort==='price-asc') list.sort(function(a,b){return a.low-b.low;});
  else if(sort==='price-desc') list.sort(function(a,b){return b.low-a.low;});
  else if(sort==='name') list.sort(function(a,b){return (a.brand+a.series).localeCompare(b.brand+b.series);});
  var grid = document.getElementById('all-grid');
  var note = document.getElementById('count-note');
  if(grid) grid.innerHTML = list.length ? list.map(shopCard).join('')
    : '<div class="no-results">No products match these filters. <button type="button" class="btn-plain" onclick="shopByType(\'all\')">Show all products</button></div>';
  if(note) note.textContent = 'Showing '+list.length+' of '+VIS().length+' products';
}

// ── 2026 redesign: category mega menu and product carousels ──
function toggleMega(force){
  var m = document.getElementById('mega'); if(!m) return;
  var open = (typeof force === 'boolean') ? force : m.hidden;
  m.hidden = !open;
  document.querySelectorAll('[aria-controls="mega"]').forEach(function(b){ b.setAttribute('aria-expanded', open ? 'true' : 'false'); });
  if(open){ var f = m.querySelector('a'); if(f) f.focus(); }
}
document.addEventListener('keydown', function(e){ if(e.key === 'Escape') toggleMega(false); });
document.addEventListener('click', function(e){
  var m = document.getElementById('mega');
  if(m && !m.hidden && !m.contains(e.target) && !e.target.closest('[aria-controls="mega"]')) toggleMega(false);
});
function carScroll(id, dir){
  var c = document.getElementById(id); if(!c) return;
  c.scrollBy({left: dir * Math.max(240, c.clientWidth * 0.85), behavior: 'smooth'});
}

// ── product photo gallery ──
function galShow(g, j){
  var t = g.querySelectorAll('.gal-t'); if(!t.length) return;
  j = (j + t.length) % t.length; g.dataset.cur = j;
  var big = g.querySelector('.gal-big'), src = t[j].querySelector('img').getAttribute('src');
  big.src = src; big.alt = big.alt.replace(/photo \d+ of/, 'photo ' + (j + 1) + ' of');
  t.forEach(function(b, k){ b.classList.toggle('on', k === j); });
}
function galGo(btn, j){ galShow(btn.closest('.gal'), j); }
function galStep(btn, d){ var g = btn.closest('.gal'); galShow(g, (parseInt(g.dataset.cur || '0', 10)) + d); }
(function(){
  var sx = null;
  document.addEventListener('touchstart', function(e){ if(e.target.closest('.gal-main')) sx = e.touches[0].clientX; }, {passive: true});
  document.addEventListener('touchend', function(e){
    var m = e.target.closest('.gal-main'); if(!m || sx === null) return;
    var dx = e.changedTouches[0].clientX - sx; sx = null;
    if(Math.abs(dx) > 40){ var g = m.closest('.gal'); galShow(g, parseInt(g.dataset.cur || '0', 10) + (dx < 0 ? 1 : -1)); }
  }, {passive: true});
})();

/* Hero brand slider: auto-advances, pauses on hover or focus, respects reduced motion */
(function(){
  var box = document.getElementById('heroSlider'); if (!box) return;
  var slides = box.querySelectorAll('.hs-slide'), dots = box.querySelectorAll('.hs-dot'), cur = 0, timer = null;
  if (slides.length < 2) return;
  window.heroGo = function(n){
    slides[cur].classList.remove('on'); dots[cur].classList.remove('on');
    slides[cur].setAttribute('aria-hidden','true'); slides[cur].tabIndex = -1;
    cur = (n + slides.length) % slides.length;
    slides[cur].classList.add('on'); dots[cur].classList.add('on');
    slides[cur].setAttribute('aria-hidden','false'); slides[cur].tabIndex = 0;
  };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function start(){ if (!reduce && !timer) timer = setInterval(function(){ heroGo(cur + 1); }, 3500); }
  function stop(){ clearInterval(timer); timer = null; }
  box.addEventListener('mouseenter', stop); box.addEventListener('mouseleave', start);
  box.addEventListener('focusin', stop); box.addEventListener('focusout', start);
  start();
})();
