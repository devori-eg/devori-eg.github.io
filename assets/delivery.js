/* Working-day arrival windows shared by checkout and product pages. */
(function () {
  'use strict';
  /* one promise for the whole country: 1 to 5 working days, whatever the governorate. */
  var ranges = {"القاهرة":[1,5],"الجيزة":[1,5],"الإسكندرية":[1,5],"القليوبية":[1,5],"الدقهلية":[1,5],"الشرقية":[1,5],"الغربية":[1,5],"المنوفية":[1,5],"البحيرة":[1,5],"كفر الشيخ":[1,5],"دمياط":[1,5],"بورسعيد":[1,5],"الإسماعيلية":[1,5],"السويس":[1,5],"شمال سيناء":[1,5],"جنوب سيناء":[1,5],"الفيوم":[1,5],"بني سويف":[1,5],"المنيا":[1,5],"أسيوط":[1,5],"سوهاج":[1,5],"قنا":[1,5],"الأقصر":[1,5],"أسوان":[1,5],"البحر الأحمر":[1,5],"الوادي الجديد":[1,5],"مطروح":[1,5]};
  var areaKey = 'devori_delivery_area';
  function range(g) { return Object.prototype.hasOwnProperty.call(ranges, g) ? ranges[g] : [1,5]; }
  window.DVDelivery = { range: range };
  if (!document.body || !document.body.hasAttribute('data-pid')) return;
  function egyptDate() {
    var ymd = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    var parts = {}; ymd.forEach(function (x) { parts[x.type] = +x.value; });
    return new Date(Date.UTC(parts.year,parts.month-1,parts.day));
  }
  function addBusinessDays(base,n) {
    var d = new Date(base);
    while (n > 0) { d.setUTCDate(d.getUTCDate()+1); if (d.getUTCDay() !== 5) n--; }
    return d;
  }
  function mount() {
    var h1 = document.querySelector('main h1');
    if (!h1 || document.querySelector('.deliverystrip')) return;
    var old = document.getElementById('eta'); if (old) old.remove();
    var strip = document.createElement('section');
    var explicit = new URLSearchParams(location.search).get('lang');
    var en = explicit === 'en' || (explicit !== 'ar' && document.documentElement.getAttribute('data-lang') === 'en');
    if (!explicit && !en) { try { en=localStorage.getItem('devori_lang')==='en'; } catch(e) {} }
    strip.className = 'deliverystrip';
    strip.setAttribute('dir',en?'ltr':'rtl');
    strip.setAttribute('aria-label', en?'Delivery and payment':'التوصيل والدفع');
    var row = document.createElement('div'); row.className = 'deliverywhen';
    var dates = document.createElement('span'); dates.setAttribute('aria-live','polite');
    var select = document.createElement('select'); select.setAttribute('aria-label',en?'Delivery governorate':'محافظة التوصيل');
    select.setAttribute('translate','no'); select.add(new Option(en?'Choose governorate':'اختر المحافظة',''));
    var ge = ['Cairo','Giza','Alexandria','Qalyubia','Dakahlia','Sharqia','Gharbia','Monufia','Beheira','Kafr El Sheikh','Damietta','Port Said','Ismailia','Suez','North Sinai','South Sinai','Faiyum','Beni Suef','Minya','Asyut','Sohag','Qena','Luxor','Aswan','Red Sea','New Valley','Matrouh'];
    Object.keys(ranges).forEach(function (g,i) { select.add(new Option(en?ge[i]:g,g)); });
    try { var saved = localStorage.getItem(areaKey) || JSON.parse(localStorage.getItem('devori_form_v1') || '{}').gov; if (saved && ranges[saved]) select.value = saved; } catch (e) {}
    function dayMonth(d) {
      /* Arabic locale with Latin numbering: the dates are Arabic words, the digits are 2 and 6, not ٢ and ٦ */
      var loc = en?'en-GB':'ar-EG-u-nu-latn';
      return [new Intl.DateTimeFormat(loc,{day:'numeric',timeZone:'UTC'}).format(d),
              new Intl.DateTimeFormat(loc,{month:'long',timeZone:'UTC'}).format(d)];
    }
    function fmtRange(from,to) {
      var a=dayMonth(from), b=dayMonth(to);
      if (en) { return a[1]===b[1] ? 'Estimated arrival: '+a[0]+'\u2013'+b[0]+' '+b[1]
                                   : 'Estimated arrival: '+a[0]+' '+a[1]+' \u2013 '+b[0]+' '+b[1]; }
      return a[1]===b[1] ? 'التوصيل المتوقع: من '+a[0]+' إلى '+b[0]+' '+b[1]
                         : 'التوصيل المتوقع: من '+a[0]+' '+a[1]+' إلى '+b[0]+' '+b[1];
    }
    window.DVDelivery.fmtRange = fmtRange;
    function paint() {
      var r=range(select.value), base=egyptDate();
      dates.textContent=fmtRange(addBusinessDays(base,r[0]), addBusinessDays(base,r[1]));
    }
    select.addEventListener('change',function(){try { if (select.value) localStorage.setItem(areaKey,select.value); else localStorage.removeItem(areaKey); } catch(e) {} paint(); });
    row.append(dates,select); strip.appendChild(row);
    var tray=document.createElement('ul'); tray.className='deliveryterms';
    (en?['Cash on delivery','Final item price, no extra fees','Free shipping from 999 EGP']:['الدفع عند الاستلام','سعر المنتج نهائي، مفيش رسوم زيادة','شحن مجاني من 999 جنيه']).forEach(function(t){var li=document.createElement('li');li.textContent=t;tray.appendChild(li)});
    strip.appendChild(tray);
    /* the shipping note is only true for a basket under 999: above that the
       shipping is free, so printing it there tells the shopper about a charge
       she will never see. Product pages read the price off the buy button,
       which is the number the chip handler keeps current. */
    var note=document.createElement('a'); note.href=(/^\/p\//.test(location.pathname)?'../':'')+'shipping.html';
    note.textContent=en?'Shipping is added before you confirm the order.':'الشحن بيتحسب قبل تأكيد الطلب.';
    var pid=document.body.getAttribute('data-pid'), buyBtn=pid?document.querySelector('[data-add="'+pid+'"]'):null;
    var priceNow=buyBtn?parseInt(buyBtn.getAttribute('data-price'),10)||0:0;
    if (priceNow && priceNow<999) { strip.appendChild(note); }
    h1.after(strip);
    /* on pages with a size or colour picker the option row moves up under the title,
       so it is never the thing the sticky buy bar covers on a phone. */
    var pick = document.querySelector('.colourpick');
    if (pick && pick.parentNode === h1.parentNode) h1.after(pick);
    paint();
    window.addEventListener('pageshow',paint);
  }
  function start() { mount();
    if (!document.querySelector('.deliverystrip')) {
      var main=document.querySelector('main'); if (!main) return;
      var mo=new MutationObserver(function(){mount();if(document.querySelector('.deliverystrip'))mo.disconnect()});mo.observe(main,{childList:true,subtree:true});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start); else start();
})();
