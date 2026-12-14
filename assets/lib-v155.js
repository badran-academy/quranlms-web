import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{i as t,t as n}from"./vendor-react-D0RUMPTR.js";import{i as r}from"./supabase-core.js";var i=e(t(),1),a=n(),o=(0,i.createContext)(null),s=()=>(0,i.useContext)(o);function c(e,t){let[n,r]=(0,i.useState)(null),[a,o]=(0,i.useState)(``),[s,c]=(0,i.useState)(0);return(0,i.useEffect)(()=>{let t=!0;return Promise.resolve(e()).then(e=>{t&&(e&&e.error?o(e.error.message):(o(``),r(e.data??e)))}),()=>{t=!1}},[...t,s]),[n,a,()=>c(e=>e+1)]}var l=[[`replacement class already has attendance`,`الحصة دي اتسجّل فيها حضور أو غياب أو اتعلّمت تمت، فمينفعش تتنقل تاني.`],[`class is already done`,`الحصة دي تمت. افتحها الأول.`],[`pick today or a later day`,`اختار النهارده أو يوم بعده.`],[`pick a later day`,`اختار يوم بعده.`],[`pick a different day or time`,`اختار يوم أو ميعاد مختلف.`],[`that day is a holiday`,`اليوم ده إجازة.`],[`the teacher has another class`,`المعلم عنده حصة تانية في الوقت ده.`],[`pick a time`,`اختار الميعاد.`],[`bad action`,`العملية غير صحيحة.`],[`bad `,`البيانات غير صحيحة.`],[`call is no longer`,`المكالمة خلصت.`],[`call is not active`,`المكالمة خلصت.`],[`cannot edit this message`,`مينفعش تعدّل الرسالة دي.`],[`cannot delete this message`,`مينفعش تمسح الرسالة دي.`],[`too big`,`الحجم كبير أوي.`],[`phone_in_use`,`الرقم ده مستخدم قبل كده.`],[`already_linked`,`الحساب ده مربوط بطالب تاني.`],[`contact_blocked`,`ممنوع كتابة أرقام أو لينكات في المحادثة.`],[`not a staff member`,`الشخص ده مش من فريق الأكاديمية.`],[`student not found`,`مش لاقي الطالب ده.`],[`user is banned`,`حسابك موقوف. كلم إدارة الأكاديمية.`],[`login`,`لازم تسجّل دخول تاني.`],[`JWT`,`الجلسة انتهت. سجّل دخول تاني.`],[`Invalid login`,`الرقم أو كلمة السر غلط.`],[`NetworkError`,`مفيش اتصال بالإنترنت. جرّب تاني.`],[`owner only`,`ده للمالك فقط.`],[`bad phone`,`رقم التليفون غير صحيح. اكتبه 11 رقم يبدأ بـ 01.`],[`admin only`,`ده للمدير فقط.`],[`not allowed to reassign`,`مش مسموح لك تغيّر ده.`],[`not allowed`,`مش مسموح لك بالعملية دي.`],[`password too short`,`كلمة السر لازم تكون 8 حروف أو أرقام على الأقل.`],[`bad role`,`الوظيفة غير صحيحة.`],[`bad status`,`الحالة غير صحيحة.`],[`not found`,`مش لاقي السجل ده.`],[`not your teacher`,`ده مش من معلميك.`],[`not a supervisor`,`الشخص ده مش مشرف.`],[`teacher not in academy`,`المعلم ده مش في الأكاديمية.`],[`student not allowed`,`الطالب ده مش متاح لك.`],[`track required`,`اختار نوع المتابعة.`],[`invalid or archived track`,`نوع المتابعة غير صالح أو مؤرشف.`],[`session is full`,`الحصة مكتملة العدد.`],[`edit conflict`,`حد غيّر السجل ده قبل منك. حدّث الصفحة وجرّب تاني.`],[`substitute must be`,`المدرس البديل لازم يكون معلم أو مساعد نشط في الأكاديمية.`],[`enroll an authenticator`,`فعّل تطبيق المصادقة الأول.`],[`verify first`,`لازم تتحقق بالكود الأول.`],[`row-level security`,`مش مسموح لك بالعملية دي.`],[`duplicate key`,`الاسم أو الرقم ده موجود قبل كده.`],[`Failed to fetch`,`مفيش اتصال بالإنترنت. جرّب تاني.`],[`already registered`,`الرقم ده مسجل قبل كده.`],[`violates`,`البيانات غير مكتملة أو غير صحيحة.`],[`no academy`,`مفيش أكاديمية مرتبطة بحسابك.`]],u=e=>{let t=String(e||``);if(/[\u0600-\u06FF]/.test(t))return t;let n=l.find(([e])=>t.toLowerCase().includes(e.toLowerCase()));return n?n[1]:`حصلت مشكلة. جرّب تاني، ولو اتكررت قول للمدير.`};typeof window<`u`&&(window.arErr=u);var d=({e})=>e?(0,a.jsx)(`div`,{className:`err`,children:u(e)}):null,f=(e=new Date)=>new Date(e.getTime()-e.getTimezoneOffset()*6e4).toISOString().slice(0,10);function p({lang:e=`ar`}){let[t,n]=(0,i.useState)(null),[r]=(0,i.useState)(()=>window.matchMedia&&window.matchMedia(`(display-mode: standalone)`).matches||window.navigator.standalone===!0);if((0,i.useEffect)(()=>{let e=e=>{e.preventDefault(),n(e)};return window.addEventListener(`beforeinstallprompt`,e),()=>window.removeEventListener(`beforeinstallprompt`,e)},[]),r)return null;let o=/iphone|ipad|ipod/i.test(navigator.userAgent);return(0,a.jsxs)(`div`,{className:`card login`,style:{textAlign:`center`},children:[(0,a.jsx)(`b`,{children:m(e,`ثبّت الأكاديمية على موبايلك 📲`,`Add the academy to your phone 📲`)}),t?(0,a.jsx)(`button`,{className:`pri`,style:{width:`100%`,marginTop:8},onClick:async()=>{try{t.prompt(),await t.userChoice}catch{}n(null)},children:m(e,`تثبيت التطبيق`,`Install the app`)}):(0,a.jsx)(`div`,{className:`muted`,style:{marginTop:6},children:o?m(e,`من زر المشاركة في سفاري اختار «إضافة إلى الشاشة الرئيسية».`,`In Safari, tap the share button then "Add to Home Screen".`):m(e,`من قائمة ⋮ في كروم اختار «إضافة إلى الشاشة الرئيسية».`,`In Chrome, open the ⋮ menu then "Add to Home screen".`)})]})}var m=(e,t,n)=>e===`ar`?t:n;async function h({student_id:e,day:t,session_id:n,status:i,by:a}){let o=r.from(`attendance`).select(`id`).eq(`student_id`,e).eq(`day`,t);o=n?o.eq(`session_id`,n):o.is(`session_id`,null);let{data:s,error:c}=await o.maybeSingle();return c?{error:c}:s?r.from(`attendance`).update({status:i,marked_by:a}).eq(`id`,s.id):r.from(`attendance`).insert({student_id:e,day:t,session_id:n||null,status:i,marked_by:a})}export{h as a,f as i,o as n,s as o,d as r,c as s,p as t};
/* «رسائل النهارده» — a link for the supervisor (and the admin) into the daily-messages page.
   Additive only: it clones the menu row that already exists, changes its label, and points it at
   /daily-messages.html. Nothing else on the screen is touched. */
(function () {
  try {
    var done = false;
    function roles() {
      try {
        var m = JSON.parse(localStorage.getItem('lastme') || 'null');
        if (!m) return [];
        var out = [];
        (m.mems || []).forEach(function (x) { if (x && x.role) out.push(x.role); });
        if (m.me && m.me.role) out.push(m.me.role);
        return out;
      } catch (e) { return []; }
    }
    function inject() {
      if (done || document.getElementById('qb-dailymsg')) return;
      var r = roles();
      if (!r.length) return;
      if (r.indexOf('supervisor') < 0 && r.indexOf('admin') < 0) return;
      var nodes = [].slice.call(document.querySelectorAll('a,button,div[role=button],li'));
      var anchor = null;
      for (var i = 0; i < nodes.length; i++) {
        var t = (nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
        if (t === 'الحصص' || t === 'الطلاب' || t === 'الحضور') { anchor = nodes[i]; break; }
      }
      if (!anchor) return;
      var row = anchor;
      for (var k = 0; k < 3 && row.parentElement; k++) {
        if (row.parentElement.children.length > 2) break;
        row = row.parentElement;
      }
      var clone = row.cloneNode(true);
      clone.id = 'qb-dailymsg';
      clone.removeAttribute('href');
      clone.style.cursor = 'pointer';
      var label = clone.querySelector('span') || clone;
      label.textContent = '📨 رسائل النهارده';
      clone.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        location.href = '/daily-messages.html';
      });
      row.parentElement.insertBefore(clone, row.nextSibling);
      done = true;
    }
    setInterval(inject, 800);
    setTimeout(inject, 1500);
  } catch (e) {}
})();
