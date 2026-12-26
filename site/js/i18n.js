// interface text is keyed by its Chinese form; place cards are written in English with a Chinese version beside them
const EN = {
  '弗里蒙特三维': 'Fremont in 3D', '弗里蒙特': 'Fremont', '硅谷边上的湾区城市，背靠使命峰。按真实地图搭建，想怎么逛？': 'A Bay Area city at the foot of Mission Peak, rebuilt from the real map. How do you want to see it?',
  '骑行': 'Ride', '骑车穿街走巷': 'Cycle through the streets', '飞行': 'Fly', '从屋顶上看全城': 'See the city from above the roofs', '坐 BART': 'BART', '从高架上看全城': 'Watch the city go by from the train', '导览': 'Tour', '坐着看，听介绍': 'Sit back and be shown around',
  '白天': 'Day', '黄昏': 'Dusk', '夜晚': 'Night', '晴': 'Clear', '雨': 'Rain', '雪': 'Snow', '烟花': 'Fireworks', '声音': 'Sound', '地点': 'Places', '说明': 'About', '市中心': 'Central Fremont', '全城': 'Whole city',
  '左': 'Left', '右': 'Right', '刹车': 'Brake', '蹬车': 'Pedal', '前飞': 'Go', '后退': 'Back', '上升': 'Up', '下降': 'Down', '转向': 'steer', '快骑': 'faster', '铃铛': 'bell', '前进': 'forward', '升降': 'up, down', '加速': 'faster', '看窗外': 'look around', '下一处': 'next place', '拖动': 'Drag', '空格': 'Space',
  '地图数据 ©': 'Map data ©', '公里/时': 'mph', '去哪儿？点地图也行': 'Where to? You can click the map too', '说明与资料来源': 'About and sources', '资料来源': 'Sources', '注：': 'Note: ', '关闭': 'Close', '打开地图': 'Open the map', '控制': 'Controls', '弗里蒙特三维场景': '3D scene of Fremont',
  '山野': 'Open country', '正在加载地图': 'Loading the map', '造地标': 'Building the landmarks', '种树、点灯、开 BART': 'Planting trees, lighting lamps, starting BART', '马上就好': 'Almost there',
  '加载出错了，请刷新页面再试。': 'Something went wrong while loading. Refresh the page to try again.', '这个浏览器打不开三维画面（WebGL 不可用），请换一个浏览器或打开硬件加速。': 'This browser cannot show 3D (WebGL is unavailable). Try another browser or turn on hardware acceleration.',
};
const ZH = { 'Laying out the valley floor': '平整土地', 'Paving streets, painting lane lines': '铺路画线', 'Raising the freeways and BART': '架起高速路和 BART', 'Painting stucco': '粉刷外墙', 'Building 82,000 houses, shops and factories': '盖八万两千栋房子', 'Open country': '山野' };
let saved = null; try { saved = localStorage.getItem('fremont-lang'); } catch { }
export const i18n = { lang: saved === 'en' || saved === 'zh' ? saved : (navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en', names: {} };
const en = () => i18n.lang === 'en';
export const t = s => en() ? EN[s] ?? s : ZH[s] ?? s;
export const mapName = s => en() ? i18n.names[s] || EN[s] || s : s;
export const placeText = p => en() || !p.zh ? p : { n: p.zh[0], t: p.zh[1], approx: p.approx && p.zh[2] };
export const sourceText = s => s;
export const loadingKB = n => en() ? `Loading the map, ${n} KB received` : `正在加载地图，已收到 ${n} KB`;
export function applyStatic() {
  document.documentElement.lang = en() ? 'en' : 'zh-CN'; document.title = t('弗里蒙特三维');
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll('[data-a]')) e.setAttribute('aria-label', t(e.dataset.a));
  for (const e of document.querySelectorAll('[data-only]')) e.hidden = e.dataset.only !== i18n.lang;
  for (const e of document.querySelectorAll('.lang')) { e.textContent = en() ? '中文' : 'English'; e.lang = en() ? 'zh-CN' : 'en'; }
}
export function toggleLang() { i18n.lang = en() ? 'zh' : 'en'; try { localStorage.setItem('fremont-lang', i18n.lang); } catch { } applyStatic(); }
