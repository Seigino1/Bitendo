// Reused by the standalone showcase and the catalog viewer.
const WorkActivity = (() => {
  const cache = new Map();
  const watched = new Map();
  function read(key) {
    let value = cache.get(key);
    try { value = JSON.parse(localStorage.getItem(key)) || value; } catch {}
    return value || { views: 0, shares: 0, downloads: 0, liked: false };
  }
  function record(id, event) {
    const key = 'bitendo:activity:' + id;
    const value = read(key);
    if (event === 'like') value.liked = !value.liked;
    else value[event] = (value[event] || 0) + 1;
    cache.set(key, value);
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    watched.get(key)?.(value);
  }
  function bind(card, id) {
    const key = 'bitendo:activity:' + id;
    watched.clear();
    watched.set(key, value => {
      for (const count of card.querySelectorAll('[data-count]')) {
        const name = count.dataset.count;
        count.textContent = name === 'like' ? Number(value.liked) : value[name] || 0;
      }
      card.querySelector('[data-like]').setAttribute('aria-pressed', String(value.liked));
    });
    card.querySelector('[data-like]').onclick = () => record(id, 'like');
    record(id, 'views');
  }
  window.addEventListener('storage', e => { if (watched.has(e.key)) watched.get(e.key)(read(e.key)); });
  return { bind, record };
})();
async function shareWork({ title, text, url, onShared, openFallback }) {
  if (url && navigator.share) {
    try { await navigator.share({ title, text, url }); onShared(); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  openFallback();
}
async function copyShareText(field) {
  if (location.protocol === 'file:') {
    field.focus(); field.select();
    if (document.execCommand('copy')) return true;
  }
  try { await navigator.clipboard.writeText(field.value); return true; }
  catch {
    field.focus(); field.select();
    return document.execCommand('copy');
  }
}

// Read only inert JSON from the game bytes. Do not parse user HTML in the site DOM.
function readGameDetails(bytes) {
  const marker='<script type="application/json" id="bitendo-showcase">';
  const html=new TextDecoder().decode(bytes);
  const start=html.indexOf(marker);
  if(start<0)return {};
  const end=html.indexOf('</script>',start+marker.length);
  if(end<0)return {};
  let data;
  try { data=JSON.parse(html.slice(start+marker.length,end)); } catch { return {}; }
  if(!data || data.version!==1)return {};
  const text=(value,limit)=>typeof value==='string'?value.trim().slice(0,limit):'';
  const png=value=>typeof value==='string' && /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(value)?value:'';
  const result={};
  if(png(data.icon))result.icon=data.icon;
  if(png(data.authorAvatar))result.authorAvatar=data.authorAvatar;
  if(text(data.author,64))result.author=text(data.author,64);
  if(Array.isArray(data.tags))result.tags=data.tags.slice(0,10).map(t=>text(t,24)).filter(Boolean);
  if(data.controls && typeof data.controls==='object' && !Array.isArray(data.controls)){
    result.controls=Object.fromEntries(Object.entries(data.controls).slice(0,16)
      .map(([key,value])=>[text(key,32),text(value,180)]).filter(([k,v])=>k && v));
  }
  if(Array.isArray(data.screenshots))result.screenshots=data.screenshots.slice(0,12)
    .map(shot=>({src:png(shot?.src),label:text(shot?.label,64),description:text(shot?.description,600)}))
    .filter(shot=>shot.src && shot.label);
  return result;
}
