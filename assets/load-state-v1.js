import { r as interop } from './rolldown-runtime-BLXQ4ufn.js';
import { i as react, t as jsxRuntime } from './vendor-react-D0RUMPTR.js';
const {useState,useEffect} = interop(react(),1);
const {jsx,jsxs} = jsxRuntime();
const pending = {status:'loading',data:null};

export function useLoadState(load, key) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    let timeout;
    const finish = (status, data = null) => {
      if (!active) return;
      active = false;
      clearTimeout(timeout);
      setResult({key,attempt,status,data});
    };
    const start = () => {
      if (!active) return;
      timeout = setTimeout(() => finish('error'), 12000);
      Promise.resolve().then(load).then(({data,error}) => {
        if (error) finish('error');
        else finish('ready', data);
      }).catch(() => finish('error'));
    };
    // The API layer coalesces identical requests for 1.2 seconds, including failures.
    // Wait out that window on retry; do not abort a request another screen may share.
    const delay = attempt ? setTimeout(start, 1300) : (start(), null);
    return () => { active = false; clearTimeout(timeout); clearTimeout(delay); };
  }, [key,attempt]);
  return [result?.key === key && result.attempt === attempt ? result : pending, () => setAttempt(n => n+1)];
}

export function LoadNotice({state,lang,retry,subject,back}) {
  const ar = lang === 'ar';
  if (state.status === 'ready') return null;
  return jsxs('div', {className:state.status === 'error' ? 'err' : 'muted', role:state.status === 'error' ? 'alert' : 'status', children:[
    state.status === 'error' ? (ar ? `ماقدرناش نحمّل ${subject[0]}.` : `Couldn't load ${subject[1]}.`) : (ar ? 'جارٍ التحميل...' : 'Loading...'),
    state.status === 'error' && jsx('button',{type:'button',className:'sec',style:{marginInlineStart:8},onClick:retry,children:ar ? 'جرّب تاني' : 'Try again'}),
    back && jsx('button',{type:'button',className:'sec',style:{marginInlineStart:8},onClick:back,children:ar ? 'رجوع' : 'Back'})
  ]});
}
