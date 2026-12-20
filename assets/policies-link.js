/* v214 — adds «السياسات» to the app menu and to the public registration page.
   Nothing else is touched; it only inserts one link in each place, and only when that place is on screen. */
(function(){
  function link(id,text,style){
    var a=document.createElement('a');
    a.id=id; a.href='./policies.html'; a.textContent=text; a.setAttribute('data-pol','1');
    a.style.cssText=style;
    return a;
  }
  var MENU='display:block;width:100%;text-align:right;padding:10px 12px;margin:6px 0 0;border-radius:10px;background:#fffdf5;border:1px solid rgba(107,78,18,.3);color:#1b5e20;text-decoration:none;font:inherit;font-weight:800;box-sizing:border-box';
  var REG='display:inline-block;margin:6px 0 2px;color:#15803d;font-weight:800;text-decoration:underline';
  function menu(){
    if(document.getElementById('pol-menu')) return;
    var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){
      return /^(تسجيل الخروج|خروج من كل الأجهزة|Log out|Sign out everywhere)$/.test((x.textContent||'').trim());
    })[0];
    if(!b||!b.parentNode) return;
    b.parentNode.insertBefore(link('pol-menu','📜 السياسات',MENU),b);
  }
  function reg(){
    if(document.getElementById('pol-reg')) return;
    var t=document.body.innerText||'';
    if(t.indexOf('أوافق على')<0&&t.indexOf('I agree')<0) return;
    var el=[].slice.call(document.querySelectorAll('label,span,div')).filter(function(e){
      return e.children.length<3 && /أوافق على|I agree/.test(e.textContent||'');
    })[0];
    if(!el||!el.parentNode) return;
    el.parentNode.insertBefore(link('pol-reg','السياسات',REG),el.nextSibling);
  }
  function tick(){ try{menu();reg();}catch(e){} }
  tick(); setInterval(tick,1500);
})();
