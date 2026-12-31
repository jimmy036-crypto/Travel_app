import railway from './coastal-railway.webp';
import shore from './shore.svg';
import city from './evening-city.svg';
import pagoda from './sunset-pagoda.svg';

const prints = import.meta.glob('./art/*.svg', { eager: true, query: '?url', import: 'default' });
const classics = { railway, shore, 'evening-city': city, 'sunset-pagoda': pagoda };

// Place names, activities and seasons are matched locally, without sending diary text to a service.
export const coverArt = [
  ['railway', '海岸列車', /花蓮|台東|宜蘭|平溪|鐵道|瑞芳/, /火車|鐵路|列車|鐵道|海線|railway|train/i],
  ['shore', '燈塔夕照', /墾丁|澎湖|基隆|馬祖|綠島|北海岸|花蓮|宜蘭|釜山/, /燈塔|海岸|海邊|海景|看海|海線|coast/i, 'summer'],
  ['evening-city', '城市夜色', /東京|大阪|首爾|香港|紐約|新加坡|上海|tokyo|osaka|seoul/i, /夜景|都會|購物|跨年|城市|city/i],
  ['sunset-pagoda', '古都暮色', /京都|奈良|淺草|清水寺|五重塔|kyoto|nara/i, /古都|佛寺|寺院|寺廟|古塔|賞楓/, 'autumn'],
  ['torii', '水上鳥居', /廣島|宮島|嚴島|伏見稻荷|京都|箱根|日光|hiroshima/i, /神社|鳥居|參拜/],
  ['sakura', '櫻花小橋', /吉野|上野|弘前|武陵|京都|東京|kyoto|tokyo/i, /賞櫻|櫻花|櫻季|sakura/i, 'spring'],
  ['fuji', '富士晴空', /富士|河口湖|山梨|靜岡|山中湖|fuji/i, /富士|河口湖|fuji/i],
  ['night-market', '燈火夜市', /台南|台北|高雄|台中|曼谷/, /夜市|小吃|美食|宵夜|市集|market|food/i],
  ['teahills', '茶園晨霧', /阿里山|南投|嘉義|坪林|貓空|梅山|雲林|鹿谷/, /茶園|茶山|採茶|品茶|茶鄉/, 'spring'],
  ['coral', '椰林白沙', /沖繩|墾丁|澎湖|小琉球|蘭嶼|宿霧|峇里|普吉|馬爾地夫|夏威夷|okinawa|bali|hawaii/i, /沙灘|海灘|浮潛|潛水|離島|海島|衝浪|beach/i, 'summer'],
  ['old-street', '老街散策', /九份|鹿港|台南|大溪|淡水|彰化|安平|金門|金澤|會安|tainan/i, /老街|古蹟|巷弄|老城|古鎮/],
  ['hot-spring', '山間湯屋', /北投|礁溪|宜蘭|烏來|箱根|別府|由布院|草津|登別/, /溫泉|泡湯|湯屋|onsen/i, 'winter'],
  ['taipei', '台北天際線', /台北|信義區|象山|taipei/i, /台北101|台北一〇一/],
  ['cafe', '午後咖啡', /首爾|清邁|台中|巴黎|台南|神戶|台北/, /咖啡|甜點|喫茶|下午茶|早午餐|cafe|café/i],
  ['alpine', '雪峰湖畔', /瑞士|阿爾卑斯|奧地利|加拿大|紐西蘭|合歡山|swiss|switzerland/i, /登山|高山|山岳|湖畔|健行|hiking/i],
  ['canyon', '峽谷日出', /美國西部|亞利桑那|大峽谷|美西|約旦|撒哈拉|canyon/i, /峽谷|沙漠|戈壁|荒漠|desert/i],
  ['balloon', '熱氣球之晨', /台東|鹿野|土耳其|卡帕多奇亞|cappadocia/i, /熱氣球|飛行傘|balloon/i, 'summer'],
  ['camp', '星空露營', /苗栗|清境|武陵|山梨|南投/, /露營|野營|星空|觀星|營地|camp/i],
  ['snow', '雪國纜車', /北海道|札幌|長野|新潟|白川鄉|二世谷|東北地方|hokkaido|sapporo/i, /滑雪|雪季|雪景|賞雪|玩雪|skiing|snow/i, 'winter'],
  ['autumn', '楓谷瀑布', /日光|京都|奧入瀨|楓葉谷|加拿大|首爾/, /楓|紅葉|秋遊|秋日|瀑布|autumn/i, 'autumn'],
  ['harbor', '漁港帆影', /基隆|高雄|橫濱|神戶|長崎|釜山|淡水|香港|澳門|澎湖|悉尼|雪梨/, /港口|漁港|海港|港邊|郵輪|搭船|帆船|harbou?r/i, 'summer'],
  ['europe', '巴黎屋頂', /巴黎|法國|paris|france/i, /艾菲爾|艾菲爾鐵塔|羅浮宮|eiffel/i],
  ['road', '濱海公路', /屏東|加州|澳洲|紐西蘭|冰島/, /公路|環島|自駕|重機|單車|騎行|騎車|road trip/i],
  ['garden', '風車花田', /荷蘭|富良野|美瑛|北海道|新社|阿姆斯特丹|amsterdam/i, /花田|賞花|花海|花園|薰衣草|鬱金香|風車|garden/i, 'spring'],
].map(([id, name, place, theme, season]) => ({ id, name, place, theme, season, url: classics[id] || prints[`./art/${id}.svg`] }));

export const artById = Object.fromEntries(coverArt.map((art) => [art.id, art]));

const generic = new Set(['shore', 'evening-city', 'railway', 'road', 'cafe', 'camp', 'garden', 'harbor', 'old-street', 'alpine']);
const normalize = (text) => text.normalize('NFKC').replaceAll('臺', '台');

function rankArt(memory) {
  const places = normalize([memory.destination, ...Object.values(memory.cities || {}).flatMap((c) => [c.city, c.country])].join(' '));
  const title = normalize(memory.title || '');
  const visits = normalize(Object.values(memory.visits || {}).filter((v) => v.status === 'visited').map((v) => v.name).join(' '));
  const month = Number(memory.startDate?.slice(5, 7));
  const south = /澳洲|澳大利亞|紐西蘭|南非|阿根廷|澳州|雪梨|墨爾本|australia|new zealand/i.test(places);
  const season = month >= 1 && month <= 12 ? ['winter', 'spring', 'summer', 'autumn'][Math.floor(((month + (south ? 6 : 0)) % 12) / 3)] : '';
  const seed = Array.from(memory.roomId).reduce((n, c) => (31 * n + c.codePointAt(0)) >>> 0, 0);
  return coverArt.map((art, i) => {
    const destination = art.place.test(places) || art.place.test(title);
    const activity = art.theme.test(title) || art.theme.test(places);
    const sight = art.theme.test(visits);
    const score = (destination ? 8 : 0) + (activity ? 13 : 0) + (sight ? 3 : 0)
      + (art.season === season ? 4 : 0) + ((seed + i) % coverArt.length) / coverArt.length;
    return { art, score: destination || activity || sight || generic.has(art.id) || art.season === season ? score : -1 };
  }).sort((a, b) => b.score - a.score);
}

export function matchCoverArt(groups, covers = {}) {
  const entries = groups.flatMap((g) => g.memories);
  const recent = [];
  const suggestions = new Map();
  for (const [index, memory] of entries.entries()) {
    const next = covers[entries[index + 1]?.roomId];
    const { art } = rankArt(memory).find(({ art }) => !recent.includes(art.id) && art.id !== next?.artId);
    suggestions.set(memory.roomId, art);
    recent.push(covers[memory.roomId]?.artId || art.id);
    if (recent.length > 4) recent.shift();
  }
  return suggestions;
}
