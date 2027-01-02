const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');

const root = __dirname;
const src = path.join(root, 'src');
const html = fs.readFileSync(path.join(src, 'vndb_tool.html'), 'utf8');
const main = fs.readFileSync(path.join(src, 'main.js'), 'utf8');
const multiRef = fs.readFileSync(path.join(src, 'multi_mode.js'), 'utf8');
const releaseRef = fs.readFileSync(path.join(src, 'release_mode.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(src, 'package.json'), 'utf8'));

for (const [name, code] of [['main.js', main], ['multi_mode.js', multiRef], ['release_mode.js', releaseRef]]) {
  new vm.Script(code, { filename: name });
}

assert.equal(pkg.version, '1.52.0');
assert.equal(pkg.build.productName, 'VN Post Maker');
assert.equal(pkg.build.portable.artifactName, 'VN-Post-Maker-v1.52.exe');
assert.ok(main.indexOf('app.setPath("userData", previousProfile)') < main.indexOf('app.requestSingleInstanceLock()'));
assert.ok(main.includes('app.setPath("userData", previousProfile)'));
const lock = JSON.parse(fs.readFileSync(path.join(src, 'package-lock.json'), 'utf8'));
assert.equal(lock.version, pkg.version);
assert.equal(lock.packages[''].version, pkg.version);
assert.ok(main.includes('app.requestSingleInstanceLock()'));
assert.ok(main.includes('expressApp.get("/health"'));
assert.ok(main.includes('vndb_request_failed'));
assert.ok(main.includes('gemini_request_failed'));
assert.ok(main.includes('path.join(app.getPath("userData"), "logs")'));
assert.ok(main.includes('REDACTED_API_KEY'));
assert.ok(main.includes('입력 순서와 줄 수를 반드시 유지한다'));
assert.ok(html.includes('VN Post Maker v1.52</title>'));
assert.ok(html.includes('VN Post Maker <span>v1.52</span>'));
assert.ok(html.includes('`${LOCAL_SERVER}/health`'));
assert.ok(html.includes('openLogFolder()'));
assert.ok(html.includes('서버 확인 재시도 중'));
assert.ok(!html.includes('http://localhost:17373'));
assert.ok(html.includes('localStorage.getItem("img_save_path")'));
assert.ok(html.includes('localStorage.setItem("img_save_path", imgSavePath)'));
assert.ok(html.includes('localStorage.getItem("overview_open")'));
assert.ok(html.includes('localStorage.setItem("overview_open", overviewOpen ? "1" : "0")'));
assert.ok(html.includes('작품 소개 시작 상태'));
assert.ok(html.includes('펼침 (기본)'));
assert.ok(!html.includes('세션마다 초기화'));
assert.ok((html.match(/tags\.id/g) || []).length >= 3);
assert.ok(!html.includes('tagStr.split'));

const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const savedValues = new Map();
const elements = new Map();
function element(id) {
  if (!elements.has(id)) {
    elements.set(id, {
      addEventListener() {}, appendChild() {}, setAttribute() {}, replaceChildren(...children) { this.children=children; },
      classList: { add() {}, remove() {}, toggle() {} },
      value: '',
      textContent: ''
    });
  }
  return elements.get(id);
}
let initialize;
const ctx = vm.createContext({
  window: { addEventListener(name, fn) { if (name === "DOMContentLoaded") initialize = fn; } },
  console,
  URL, AbortSignal, AbortController, setTimeout, clearTimeout,
  Option: class { constructor(label, value) { this.value = value; this.label = label; } },
  Blob,
  localStorage: {
    getItem(key) { return savedValues.has(key) ? savedValues.get(key) : null; },
    setItem(key, value) { savedValues.set(key, String(value)); }
  },
  document: { getElementById(id) { return element(id); }, createElement() { return {}; }, querySelectorAll() { return []; } },
  navigator: { clipboard: { write: async () => {} } },
  ClipboardItem: class { constructor(data) { this.data = data; } }
});
vm.runInContext(script, ctx);

const rawTags = [
  { id: 'g123', name: 'Yamato Nadeshiko Heroine' },
  { id: 'g456', name: 'Adult Heroine' }
];
const tagHtml = ctx.buildTagHtml(rawTags, '야마토 나데시코 히로인\n성인 히로인');
assert.ok(tagHtml.includes('href="https://vndb.org/g123"'));
assert.ok(tagHtml.includes('Yamato Nadeshiko Heroine'));
assert.ok(tagHtml.includes('(야마토 나데시코 히로인)'));
assert.ok(tagHtml.includes('href="https://vndb.org/g456"'));
assert.ok(ctx.buildTagHtml(rawTags, '').includes('Yamato Nadeshiko Heroine'));

const single = ctx.buildHtml(
  'https://vndb.org/v1', 'Original', 'Developer', '[JP] Publisher', 'Alias',
  80, 10, 2, 120, '<p>Description</p>', '18+', tagHtml
);
assert.ok(single.includes('<details><summary>스포 주의'));
assert.ok(single.includes('<details open=""><summary><b>작품 소개(VNDB) — 펼치기/닫기</b>'));
assert.ok(!single.includes('[이미지]'));
assert.ok(single.startsWith('<p><br></p>\n<table>'));
assert.ok(!single.includes('<hr>\n\n＊한패출처'));
assert.ok(single.includes('</details>\n<hr>\n<b>📌 한패출처 :</b>'));
assert.ok(!single.includes('</details>\n<br>\n<hr>'));
assert.ok(!single.includes('</details>\n<p><br></p>\n<br>\n<hr>'));
assert.ok(single.endsWith('<b>🔗 링크 :</b>\n<hr>\n<br>'));
assert.ok(!single.includes('<hr>\n<p><br></p>\n<br>'));
assert.ok(!single.includes('＊한패출처'));
assert.ok(!single.includes('＊링크'));
assert.ok(!single.endsWith('<p><br></p>\n<p><br></p>'));

const closedSingle = ctx.applyOverviewState(single, false);
assert.ok(closedSingle.includes('<details><summary><b>작품 소개(VNDB) — 펼치기/닫기</b>'));
assert.ok(!closedSingle.includes('<details open=""><summary><b>작품 소개(VNDB) — 펼치기/닫기</b>'));
assert.ok(ctx.applyOverviewState(closedSingle, true).includes('<details open=""><summary><b>작품 소개(VNDB) — 펼치기/닫기</b>'));
ctx.setOverviewState(false);
assert.equal(savedValues.get('overview_open'), '0');
ctx.setOverviewState(true);
assert.equal(savedValues.get('overview_open'), '1');

const vn = { id: 'v1', title: 'VN', alttitle: 'Original', rating: 80, votecount: 10, tags: rawTags };
const release = {
  title: 'Release', alttitle: 'Release original', released: '2026-01-01', minage: 18,
  languages: [{ lang: 'ja' }], producers: [{ name: 'Publisher', publisher: true }], vns: [vn]
};
const releaseHtml = ctx.buildReleaseHtml('r1', release, 'Developer', '18+', tagHtml, '<p>Description</p>');
assert.ok(releaseHtml.includes('<details open=""><summary><b>작품 소개(VNDB) — 펼치기/닫기</b>'));
assert.ok(!releaseHtml.includes('[이미지]'));
assert.ok(releaseHtml.startsWith('<p><br></p>\n<table>'));
assert.ok(!releaseHtml.includes('<hr>\n\n＊한패출처'));
assert.ok(releaseHtml.includes('</details>\n<hr>\n<b>📌 한패출처 :</b>'));
assert.ok(!releaseHtml.includes('</details>\n<br>\n<hr>'));
assert.ok(!releaseHtml.includes('</details>\n<p><br></p>\n<br>\n<hr>'));
assert.ok(releaseHtml.endsWith('<b>🔗 링크 :</b>\n<hr>\n<br>'));
assert.ok(!releaseHtml.includes('<hr>\n<p><br></p>\n<br>'));
assert.ok(!releaseHtml.includes('＊한패출처'));
assert.ok(!releaseHtml.includes('＊링크'));
assert.ok(!releaseHtml.endsWith('<p><br></p>\n<p><br></p>'));

const multiHtml = ctx.buildMultiGameTable('v1', vn, tagHtml, 'https://vndb.org/v1') + '\n\n<b>🔗 링크 :</b>\n<hr>\n<br>';
assert.ok(multiHtml.includes('🔗 링크 :'));
assert.ok(!multiHtml.includes('＊ 링크 :'));
assert.ok(!html.includes('\\n<hr>\\n<p><br></p>\\n<br>'));

for (const refCode of [multiRef, releaseRef]) {
  const ref = vm.createContext({});
  vm.runInContext(refCode, ref);
  for (const name of Object.keys(ref)) {
    if (typeof ref[name] === 'function' && typeof ctx[name] === 'function') {
      assert.equal(ref[name].toString().replace(/\s+/g, ''), ctx[name].toString().replace(/\s+/g, ''), `${name} reference parity`);
    }
  }
}

console.log('PASS: v1.52 syntax, versions, local health check, diagnostics, reference parity and HTML output.');

const { parseTable, buildQuery, registerEgs } = require('./src/erogamescape');
const sample = { vnId: 'v12288', title: 'ナマイキデレーション', reviews: true };
const header = 'request_vn game_id vndb gamename brandname brand_url sellday model erogame median average2 count2 stdev max2 min2 total_play_time_median time_before_understanding_fun_median pov_list review_id review_user tokuten review_text_hex row_end'.split(' ');
const values = ['v12288','18830','v12288',sample.title,'まどそふと','https://madosoft.net/','2013-07-26','PC','t','67','66','253','11','100','20','15','1'];
const hex=raw=>Buffer.from(raw,'utf8').toString('hex');
values.push('57:'+hex('シナリオ')+',3:'+hex('期待はずれ'));
const high = [...values, '1770005', '6915', '95', hex('短い感想 <img> & 次'), 'ok'];
const low = [...values, '1319379', 'reader&name', '30', hex("一行目\n二行目"), 'ok'];
const tsv = (...rows) => rows.map(row => row.join('\t')).join('\r\n');
const sampleTable = tsv(header, high, low);
const vnExample = {id: sample.vnId, olang:'ja', title:'Namaiki Delation', titles:[{lang:'ja',main:true,title:sample.title,latin:'Namaiki Delation'}], released:values[6], developers:[{name:'Madosoft',original:values[4]}]};
const englishExample = {...vnExample,titles:[...vnExample.titles,{lang:'en',title:'Example & <English>',official:true}]};
const englishOnlyFallback = {...englishExample,title:sample.title,titles:[{lang:'ja',title:sample.title},englishExample.titles[1]]};
const sourceUrl = 'http://omochikaeri.wordpress.com/2013/07/19/july-2013-eroge-releases/';
const source = `[From [url=${sourceUrl}]Hau~ Omochikaeri![/url]]`;
const footer = '<hr>\n<b>📌 한패출처 :</b>\n<br>\n<br>\n<b>🔗 링크 :</b>\n<hr>\n<br>';
const query = buildQuery(sample);
assert.match(query, /^SELECT /);
assert.match(query, /NOT EXISTS/);
assert.match(query, /u.review_private=false/);
assert.match(query, /count\(\*\) FROM eligible WHERE tokuten NOT IN \(lowest,highest\)\) < 4/);
assert.match(query, /long_form DESC,tourokubi DESC NULLS LAST,id/);
assert.match(query, /THEN u.memo ELSE u.hitokoto END/);
assert.match(query, /sum\(t.count\).*votes/);
assert.doesNotMatch(query, /shoukai|netabare/);
assert.doesNotMatch(query, /tokuten\s*>/);
assert.doesNotMatch(buildQuery({...sample,reviews:false}), /userreview/);
assert.doesNotMatch(buildQuery({...sample,title:"A'B;--"}), /A'B/);
for (const bad of [{vnId:'v0'},{vnId:"v5'"},{vnId:'r1'},{title:'X'.repeat(301)},{sql:'SELECT 1'},{url:'https://example.org'}]) {
  assert.throws(()=>buildQuery({...sample,...bad}));
}
const parsed = table => parseTable({...sample,table});
const [game] = parsed('SQLの実行結果\n'+sampleTable+'\n批評空間用SQLAssistant');
assert.equal(game.game_id, '18830');
assert.deepEqual(game.reviews.map(r => r.score), [95,30]);
assert.deepEqual(parsed(tsv(...[header, low, high].map(row=>row.slice().reverse()))),[game]);
assert.deepEqual(parsed('SQLの実行結果\n批評空間用SQLAssistant'), []);
assert.throws(()=>parsed('ERROR: server'));
assert.throws(()=>parsed('Just a moment...'));
assert.throws(()=>parsed(sampleTable.replaceAll('18830','-1')));
assert.throws(()=>parsed(sampleTable.replace('v12288','v567')));
assert.throws(()=>parsed(sampleTable.slice(0,-2)));
assert.throws(()=>parsed('x'.repeat(262145)));
assert.throws(()=>parseTable({...sample, reviews:false, table:sampleTable}));
const noReview = parsed(tsv(header,[...values,'','','','','ok']))[0];
assert.equal(ctx.reviewHtml(noReview),'');
const one = parsed(tsv(header,high,high))[0];
assert.equal(one.reviews.length,1);
assert.match(ctx.reviewHtml(one),/<details><summary><b>에로스케이프 유저 리뷰 — 펼치기\/닫기 \(스포주의\)<\/b>/);
assert.doesNotMatch(ctx.reviewHtml(one),/<table|원문 보기|최고점|본문이 있는/);
assert.match(ctx.reviewHtml(one),/user_game\.php\?game=18830&amp;user=6915#soft-title">첫 번째 리뷰 \(95점\)<\/a><\/b><\/p>\n<p>短い感想/);
const fourRows=[high,low,[...values,'88','test','85',hex('本文'),'ok'],[...values,'99','other','40',hex('本文'),'ok']];
const four=parsed(tsv(header,...fourRows))[0];
assert.deepEqual(four.reviews.map(r=>r.score),[95,85,40,30]);
assert.equal(ctx.reviewHtml(four).match(/<a /g).length,4);
assert.match(ctx.reviewHtml(four),/user=reader%26name#soft-title">네 번째 리뷰 \(30점\)<\/a>/);
assert.throws(()=>parsed(tsv(header,...fourRows,[...values,'55','uid','10',hex('本文'),'ok'])));
const quoted=game;
assert.equal(quoted.reviews[1].text,"一行目\n二行目");
assert.match(ctx.reviewHtml(quoted),/短い感想 &lt;img&gt; &amp; 次/);
assert.match(ctx.reviewHtml(quoted),/一行目<br>二行目/);
assert.deepEqual(game.povs,[{id:'57',title:'シナリオ'},{id:'3',title:'期待はずれ'}]);
for(const bad of ['','0','ff','gg','0a20','12'.repeat(81921)])
  assert.throws(()=>parsed(tsv(header,[...high.slice(0,-2),bad,'ok'])));
for(const bad of ['-1:aa','1:aa','1:61,1:62','1:61,2:62,3:63,4:64,5:65,6:66'])
  assert.throws(()=>parsed(sampleTable.replaceAll(values.at(-1),bad)));
const zero = parsed(tsv(header, high,[...values,'44','reader','0',hex('原文'),'ok']))[0];
assert.equal(zero.reviews[1].score,0);
assert.ok(ctx.reviewHtml(zero).includes("두 번째 리뷰 (0점)"));
assert.deepEqual([...ctx.titleLines(vnExample)], [sample.title,'Namaiki Delation']);
assert.deepEqual([...ctx.titleLines({...vnExample,titles:[],alttitle:sample.title})], [sample.title,'Namaiki Delation']);
assert.deepEqual([...ctx.titleLines({titles:[{lang:'ja',title:'ＳＡＧＡ'},{lang:'en',title:'Saga'}]})],['ＳＡＧＡ']);
assert.equal(ctx.egsBrandName({developers:[{name:'Other'},{name:'AKABEiSOFT2',original:'あかべぇそふとつぅ'}]},'あかべぇそふとつぅ'),'AKABEiSOFT2 (あかべぇそふとつぅ)');
assert.equal(ctx.egsBrandName({developers:[{name:'SAGA PLANETS',original:null}]},'SAGA PLANETS'),'SAGA PLANETS');
assert.equal(ctx.egsBrandName({developers:[{name:'SAGA PLANETS',original:'Saga Planets'}]},'SAGA PLANETS'),'SAGA PLANETS');
assert.equal(ctx.egsBrandName(vnExample,'別のブランド'),'別のブランド');
assert.equal(ctx.egsBrandName(vnExample,'Madosoft'),'Madosoft (まどそふと)');
assert.ok(ctx.buildEgsHtml(vnExample,game,'').includes('ナマイキデレーション</a><br>Namaiki Delation'));
assert.deepEqual([...ctx.titleLines(englishExample)],[sample.title,'Namaiki Delation']);
assert.deepEqual([...ctx.titleLines(englishOnlyFallback)],[sample.title,'Example & <English>']);
assert.deepEqual([...ctx.titleLines({olang:'zh',titles:[{lang:'zh',title:'原名'},{lang:'en',title:'En'}]})],['原名','En']);
assert.deepEqual([...ctx.titleLines({titles:[{lang:'ja',title:'YES'},{lang:'en',title:'Yes'}]})],['YES']);
const full = ctx.buildEgsHtml(englishOnlyFallback,{...game,shoukai:'https://madosoft.net/namaiki/'},'<p>Introduction</p>');
const vnRow = '<tr><td style="width:150px;"><b>VNDB</b></td><td><a href="https://vndb.org/v12288">https://vndb.org/v12288</a></td></tr>';
assert.ok(full.includes('Madosoft (まどそふと)</a></td></tr>\n'+vnRow+'\n<tr><td style="width:150px;"><b>발매일</b>'));
assert.ok(ctx.buildEgsHtml(vnExample,{...game,brandname:'',vndb:''},'').includes(vnRow));
assert.doesNotMatch(full,/공식 사이트|madosoft\.net\/namaiki|원문 보기/);
for(const piece of ['game.php?game=18830','ナマイキデレーション</a><br>Example &amp; &lt;English&gt;', 'https://madosoft.net/', 'まどそふと','2013년 7월 26일','PC','성인 게임 여부','67점 / 66점','253건 / 11','100점 / 20점','15시간','1시간','povlist.php?pov_id=57','1시간</td></tr>\n<tr><td style="width:150px;"><b>게임 태그</b></td><td><details><summary>스포일러 주의','期待はずれ','<details><summary><b>에로스케이프 유저 리뷰','</details>\n'+footer]) assert.ok(full.includes(piece),piece);
assert.ok(full.includes('<b>재미가 붙은 시점</b>'));
assert.ok(full.includes('<b>플레이 시간</b>'));
assert.ok(full.includes('</table>\n<details'));
for (const playTime of ['', '15']) {
  for (const funTime of ['', '1']) {
    const output = ctx.buildEgsHtml(vnExample, {
      ...noReview, total_play_time_median: playTime, time_before_understanding_fun_median: funTime
    }, '');
    assert.doesNotMatch(output, /※ (두 )?시간은 이용자 응답의 중앙값입니다/);
    assert.equal(output.includes('<b>플레이 시간</b>'), Boolean(playTime));
    assert.equal(output.includes('<b>재미가 붙은 시점</b>'), Boolean(funTime));
    assert.ok(output.endsWith('</table>\n' + footer));
  }
}
assert.equal((ctx.applyOverviewState(full,false).match(/<details open/g)||[]).length,0);
assert.equal((ctx.applyOverviewState(full,true).match(/<details open/g)||[]).length,1);
assert.ok(!ctx.buildEgsHtml(vnExample,{...noReview,median:'',average2:'',count2:'0'},'').includes('작품 소개'));
assert.match(ctx.buildEgsHtml(vnExample,{...noReview,count2:'0'},''),/>0건</);
assert.doesNotMatch(ctx.buildEgsHtml(vnExample,{...noReview,model:'',shoukai:'file:///secret',brand_url:'javascript:x'},''),/file:|javascript:|플랫폼|Windows/);
assert.doesNotMatch(ctx.buildReleaseHtml('r1',release,'<dev>','18+',tagHtml,''),/작품 소개|설명 없음|<dev>/);
assert.ok(ctx.buildReleaseHtml('r1',{...release,vns:[englishExample]},'Dev','18+',tagHtml,'').includes('ナマイキデレーション<br>Namaiki Delation'));
const multiTable=ctx.buildMultiGameTable('v1',englishExample,tagHtml,'https://vndb.org/v1');
assert.ok(multiTable.includes('ナマイキデレーション<br>Namaiki Delation'));
assert.ok(multiTable.includes('<b>한패출처</b>'));
assert.ok(!multiTable.includes('📌'));
assert.equal(ctx.extractId('notvndb.org/v1'),null);
assert.equal(ctx.extractReleaseId('https://vndb.org/r63343'),'r63343');
assert.equal(ctx.extractId('https://vndb.org/v12288'),'v12288');
assert.equal(ctx.extractId('vndb12288'),'v12288');

let egsRoute;
registerEgs({post(route,cb){assert.equal(route,'/egs');egsRoute=cb;}});
const runEgsRoute = body => egsRoute({body},{json:data=>data,status(){return this;}});

async function verifyFlows() {
  assert.ok((await runEgsRoute(sample)).query);
  assert.equal((await runEgsRoute({...sample,table:sampleTable})).games.length,1);
  assert.equal((await runEgsRoute(sample)).cached,true);
  assert.ok((await runEgsRoute({...sample,reviews:false})).query);

  const options=['gemini-3.5-flash-lite','gemini-3.8-flash'];
  ctx.checkProxy=()=>{};
  element('modelSelect').options=options.map(value=>({value}));
  initialize();
  assert.equal(element('reviewToggle').checked,true);
  assert.equal(element('myMemoryToggle').checked,true);
  ctx.setOutputMode('egs');
  element('myMemoryToggle').checked=false;
  element('reviewToggle').checked=false;
  ctx.saveReviews();
  initialize();
  assert.equal(element('reviewToggle').checked,false);
  assert.equal(element('myMemoryToggle').checked,false);
  assert.equal(element('myMemoryToggle').disabled,true);
  assert.equal(vm.runInContext('outputMode',ctx),'egs');
  ctx.setOutputMode('vndb');
  assert.equal(element('modelSelect').value,options[0]);
  savedValues.set('gemini_model',options[1]);
  ctx.updateModelSelect(options);
  assert.equal(element('modelSelect').value,options[1]);
  ctx.updateModelSelect(['gemini-3.6-flash']);
  assert.equal(element('modelSelect').value,options[1]);
  assert.match(element('modelSelect').children.find(item=>item.value===options[1]).label,/목록 미확인/);
  assert.equal(element('modelSelect').children.length,3);
  ctx.updateModelSelect(options);
  assert.equal(element('modelSelect').children.length,2);
  const chosen=[];
  ctx.fetch=async (_endpoint,options)=>{
    const request=JSON.parse(options.body);
    chosen.push(request.model);
    return {ok:true,json:async()=>({translated:'번역',model:'gemini-3.5-flash-lite',fallback:chosen.length===1,fallbackReason:'SERVICE_UNAVAILABLE'})};
  };
  vm.runInContext('busy=true;currentModel=byId("modelSelect").value;',ctx);
  await ctx.translateWithGemini('test','fixture');
  await ctx.translateWithGemini('test2','fixture');
  assert.deepEqual(chosen,['gemini-3.8-flash','gemini-3.5-flash-lite']);
  assert.equal(savedValues.get('gemini_model'),options[1]);
  vm.runInContext('busy=false;currentModel=null;',ctx);
  let calls=0;
  const originalTranslate=ctx.translateWithGemini;
  ctx.translateWithGemini=async text=>{
    calls++;
    assert.ok(!text.includes('http'));
    return text.replace('Hau~ Omochikaeri!', '출처 & 번역').replace('Also','또한')+'<img>';
  };
  for (const text of [null,'  ','[spoiler]hidden[/spoiler]', '[b][/b]', '[url=https://example.org] [/url]','(설명 없음)']) {
    assert.equal(await ctx.descriptionHtml(text,'test'), '');
  }
  assert.equal(calls,0);
  const original = await ctx.descriptionHtml(source, '');
  assert.equal(calls,0);
  assert.ok(original.includes(`<a href="${sourceUrl}">Hau~ Omochikaeri!</a>`));
  const multi = await ctx.descriptionHtml(source+' Also [url=https://example.org/?v=1&w=2]text[/url]', 'test');
  assert.ok(multi.includes('출처 &amp; 번역</a>') && multi.includes('또한') && multi.includes('?v=1&amp;w=2') && multi.includes('&lt;img&gt;'));
  assert.equal((multi.match(/<a /g)||[]).length,2);
  const invalid = await ctx.descriptionHtml('[url=javascript:alert(1)]<tag>[/url] [url=file:///x]X[/url]', '');
  assert.equal(invalid,'<p>&lt;tag&gt; X</p>');
  const failures = [
    ['broken','링크 누락'], ['⟦L8⟧text⟦/L8⟧','잘못된 링크 번호'],
    ['⟦L0⟧ ⟦/L0⟧','링크 문구 비어 있음'], ['⟦L0⟧A⟦/L0⟧⟦L0⟧B⟦/L0⟧','링크 중복'],
    ['⟦L0⟧A⟦/L1⟧','시작·끝 번호 불일치'], ['⟦L0⟧A\nB⟦/L0⟧','링크 문구 내 줄바꿈'],
    ['⟦L0⟧A','끝 표식 누락'], ['A⟦/L0⟧','시작 표식 누락'],
    ['⟦X0⟧A','링크 표식 형식 변경'], ['[url]A[/url]','URL 태그 잔존']
  ];
  const logMessages = [];
  const originalLog = ctx.log;
  ctx.log = message => logMessages.push(message);
  for (const [broken, reason] of failures) {
    const requests = [];
    ctx.translateWithGemini = async (text, key, mode) => {
      requests.push([text, mode]);
      return mode === 'desc' ? broken : '한국어 <소개>';
    };
    const recovered = await ctx.descriptionHtml(source,'test');
    assert.deepEqual(requests, [[ctx.parseDescription(source).source,'desc'],['[From Hau~ Omochikaeri!]','descPlain']]);
    assert.ok(logMessages.at(-2).includes(reason));
    assert.equal(recovered,`<p>한국어 &lt;소개&gt;</p>\n<p><a href="${sourceUrl}">Hau~ Omochikaeri!</a></p>`);
  }
  const two = source+' [url=https://example.org/?a=1&b=2]B & C[/url]';
  ctx.translateWithGemini = async (text, key, mode) => mode === 'desc'
    ? '⟦L1⟧B⟦/L1⟧ ⟦L0⟧A⟦/L0⟧' : '본문';
  const restored = await ctx.descriptionHtml(two,'test');
  assert.ok(logMessages.at(-2).includes('링크 순서 변경'));
  assert.ok(restored.endsWith('Hau~ Omochikaeri!</a><br><a href="https://example.org/?a=1&amp;b=2">B &amp; C</a></p>'));
  for (const failure of ['CONTENT_BLOCKED','offline','⟦L0⟧']) {
    let attempts=0;
    ctx.translateWithGemini = async () => {
      if (++attempts === 1) return 'broken';
      if (failure === '⟦L0⟧') return failure;
      throw new Error(failure);
    };
    assert.equal(await ctx.descriptionHtml(source,'test'),original);
    assert.equal(attempts,2);
    assert.ok(logMessages.at(-1).includes('재번역 실패'));
  }
  ctx.log = originalLog;
  for (const reason of ['CONTENT_BLOCKED','offline']) {
    ctx.translateWithGemini=async()=>{throw new Error(reason);};
    assert.equal(await ctx.descriptionHtml(source,'test'),original);
  }
  ctx.translateWithGemini=originalTranslate;
  ctx.chooseItem=async(_title,_hint,items)=>items.at(-1);
  const other={...game,game_id:'44'};
  assert.equal((await ctx.matchGame(vnExample,[game,other])).game_id,'44');
  ctx.chooseItem=()=>assert.fail('saved choice must be restored');
  assert.equal((await ctx.matchGame(vnExample,[game,other])).game_id,'44');
  let finish;
  let copies=0;
  const runSingle=ctx.runSingle;
  ctx.runSingle=()=>new Promise(resolve=>{finish=resolve;});
  ctx.copyAsRichText=async html=>{copies++;assert.ok(html.includes('작품 소개'));};
  element('urlInput').value='v1';
  const pending=ctx.run();
  await ctx.run();
  ctx.setOutputMode('egs');
  assert.equal(vm.runInContext('outputMode',ctx),'vndb');
  finish(single);
  await pending;
  assert.equal(copies,1);
  ctx.setOverviewState(false);
  assert.equal(element('codeBox').textContent,closedSingle);
  ctx.setOutputMode('egs');
  assert.equal(element('codeBox').textContent,'');
  assert.ok(element('copyBtn').disabled && element('txtBtn').disabled);
  await ctx.copyCode();
  assert.equal(copies,1);
  element('urlInput').value='v1, r2';
  await ctx.run();
  assert.equal(copies,1);
  assert.equal(savedValues.get('output_mode'),'egs');
  assert.equal(savedValues.get('overview_open'),'0');
  ctx.setOutputMode('vndb');
  ctx.runSingle=async()=>{throw new Error('offline');};
  element('urlInput').value='v1';
  await ctx.run();
  assert.ok(!element('runBtn').disabled && element('copyBtn').disabled);
  assert.equal(copies,1);

  // Exercise the whole renderer flow with synthetic responses only.
  ctx.setOutputMode('egs');
  element('urlInput').value='https://vndb.org/'+sample.vnId;
  element('reviewToggle').checked=true;
  ctx.saveReviews();
  element('myMemoryToggle').checked=true;
  ctx.saveReviews();
  element('apiKeyInput').value='mock-key';
  const urls=[];
  const payloads=[];
  const clipboard=[];
  ctx.copyAsRichText=async html=>clipboard.push(html);
  ctx.fetch=async (url,options)=>{
    const path=new URL(url).pathname;
    urls.push(path);
    payloads.push(JSON.parse(options.body));
    const value = path==='/release' ? {results:[{vns:[{id:'v1'},vnExample]}]} :
      path==='/vn' ? {results:[{...vnExample,description:source}]} :
      path==='/egs' ? {games:[quoted]} : {translated:payloads.at(-1).text};
    return {ok:true,json:async()=>value};
  };
  await ctx.run();
  assert.deepEqual(urls,['/vn','/egs','/translate','/translate','/translate','/translate']);
  assert.deepEqual(payloads[1],sample);
  assert.equal(payloads[2].mode,'desc');
  assert.deepEqual(payloads.slice(2).map(item=>item.mode),['desc','tags','review','review']);
  assert.ok(!payloads[2].text.includes('短い感想'));
  assert.equal(clipboard.length,1);
  assert.equal(clipboard[0],element('codeBox').textContent);
  assert.ok(clipboard[0].includes('一行目<br>二行目') && clipboard[0].includes(sourceUrl));
  assert.ok(clipboard[0].endsWith(footer));
  assert.ok(clipboard[0].includes(vnRow));
  assert.ok(clipboard[0].includes('Madosoft (まどそふと)'));
  assert.ok(clipboard[0].includes('ナマイキデレーション</a><br>Namaiki Delation'));
  assert.ok(payloads[0].fields.includes('titles.latin'));
  ctx.chooseItem=async (_title,_hint,items)=>items[1];
  element('urlInput').value='https://vndb.org/r63343';
  await ctx.run();
  assert.ok(clipboard[1].includes(vnRow));
  assert.ok(!clipboard[1].includes('vndb.org/r63343'));
  const kinkoi={id:'v21852',olang:'ja',title:"Kin'iro Loveriche",titles:[
    {lang:'en',title:'Kinkoi: Golden Loveriche',official:true},
    {lang:'ja',title:'金色ラブリッチェ',latin:"Kin'iro Loveriche",main:true}
  ],developers:[{name:'SAGA PLANETS',original:null}]};
  ctx.fetch=async (url,options)=>{
    const request=JSON.parse(options.body);
    const isVn=url.endsWith('/vn');
    if(isVn) assert.ok(request.fields.includes('titles.latin'));
    return {ok:true,json:async()=>({results:isVn?[kinkoi]:[]})};
  };
  const singleOutput=await runSingle(kinkoi.id,'');
  assert.ok(singleOutput.includes('<b>원제</b></td><td>金色ラブリッチェ<br>Kin&#39;iro Loveriche</td>'));
  const egsOutput=ctx.buildEgsHtml(kinkoi,{...game,gamename:'金色ラブリッチェ',brandname:'SAGA PLANETS'},'');
  assert.ok(egsOutput.includes('金色ラブリッチェ</a><br>Kin&#39;iro Loveriche'));
  assert.ok(egsOutput.includes('>SAGA PLANETS</a>'));
  assert.ok(!egsOutput.includes('Kinkoi: Golden Loveriche'));
  assert.ok(ctx.buildMultiGameTable(kinkoi.id,kinkoi,tagHtml).includes('金色ラブリッチェ<br>Kin&#39;iro Loveriche'));
  assert.ok(ctx.buildReleaseHtml('r1',{...release,vns:[kinkoi]},'Dev','18+',tagHtml,'').includes('金色ラブリッチェ<br>Kin&#39;iro Loveriche'));
  assert.ok(element('cancelEgs').hidden);
  ctx.setOutputMode('vndb');
  assert.equal(element('myMemoryToggle').checked,true);
  assert.ok(element('copyBtn').disabled);
  const fallbackCalls=[];
  ctx.fetch=async (url,options)=>{
    fallbackCalls.push([new URL(url).pathname, JSON.parse(options.body)]);
    if (url.endsWith('/translate')) return {ok:false,json:async()=>({error:'SERVICE_UNAVAILABLE'})};
    assert.ok(!options.headers['x-goog-api-key']);
    return {ok:true,json:async()=>({translated:'한국어 번역'})};
  };
  const [translated]=await ctx.translateReviews(quoted.reviews.slice(0,1),'mock',true);
  assert.equal(translated.text,'한국어 번역');
  assert.deepEqual(fallbackCalls.map(call=>call[0]),['/translate','/review/mymemory']);
  assert.deepEqual(fallbackCalls[1][1],{text:quoted.reviews[0].text});
  fallbackCalls.length=0;
  await ctx.translateReviews(quoted.reviews.slice(0,1),'',true);
  assert.equal(fallbackCalls[0][0],'/review/mymemory');
  fallbackCalls.length=0;
  await ctx.translateReviews(quoted.reviews,'',false);
  await ctx.translatePovs(game.povs,'');
  await ctx.descriptionHtml(source,'');
  assert.equal(fallbackCalls.length,0);
  ctx.translateWithGemini=async()=>{throw new Error('CONTENT_BLOCKED');};
  assert.equal((await ctx.translateReviews(quoted.reviews,'mock',true))[0].text,quoted.reviews[0].text);
  assert.equal(fallbackCalls.length,0);
  ctx.translateWithGemini=originalTranslate;
  let memoryCalls=0;
  ctx.fetch=async()=>++memoryCalls===1
    ? {ok:true,json:async()=>({translated:'첫 리뷰 번역'})}
    : {ok:false,json:async()=>({error:'QUOTA_EXCEEDED'})};
  const fallback=await ctx.translateReviews(quoted.reviews,'',true);
  assert.equal(fallback[1].text,quoted.reviews[1].text);
  assert.equal(fallback[0].text,'첫 리뷰 번역');
  ctx.log=message=>logMessages.push(message);
  for (const [error,reason] of Object.entries({
    REVIEW_TIMEOUT:'리뷰 전체 시간 초과', REQUEST_TIMEOUT:'부분 번역 응답 시간 초과',
    QUOTA_EXCEEDED:'사용 한도 초과', NETWORK_ERROR:'네트워크 연결 실패',
    SERVICE_UNAVAILABLE:'서비스 일시 장애', HTTP_ERROR:'HTTP 요청 오류',
    INVALID_RESPONSE:'응답 형식 오류', EMPTY_RESPONSE:'번역 결과가 비어',
    REVIEW_TOO_LONG:'리뷰가 5,000자', TRANSLATION_FAILED:'번역 요청 처리 실패'
  })) {
    ctx.fetch=async()=>({ok:false,json:async()=>({error})});
    const [review]=await ctx.translateReviews([quoted.reviews[0]],'',true);
    assert.equal(review.text,quoted.reviews[0].text);
    assert.match(logMessages.at(-3),/리뷰 1 · MyMemory 번역 시도/);
    assert.ok(logMessages.at(-2).includes('MyMemory 번역 실패 · '+reason),error+' '+logMessages.at(-2));
    assert.equal(logMessages.at(-1),'리뷰 1 · 일본어 원문 사용');
  }
  ctx.log=originalLog;
}

verifyFlows().then(()=>console.log('PASS: v1.52 VNDB links, EGS import, POVs, review translation, mode lock, copy and recovery.'))
  .catch(error=>{console.error(error);process.exitCode=1;});

// 실제 키와 네트워크 없이 Electron 서버의 라우트, 재시도, 로그 보존을 검사한다.
async function verifyServer() {
  const routes = new Map();
  const files = new Map();
  const seen = [];
  const apiKey = 'mock-private-test-key', content = 'private-user-review', translated = 'private-translation';
  const disk = {
    existsSync(file){return file===path.join('private-directory','vndb-html-generator');},
    mkdirSync(){},
    readdirSync(){return [...files.keys()].map(file=>path.basename(file));},
    statSync(file){return {mtimeMs:files.get(file).mtimeMs};},
    writeFileSync(file,text){ files.set(file,{text,mtimeMs:Date.now()}); },
    appendFileSync(file,text){ files.get(file).text+=text; },
    unlinkSync(file){ files.delete(file); }
  };
  const dir=path.join('private-directory','logs');
  for(let i=0;i<7;i++)files.set(path.join(dir,'vndb-html-generator-'+i+'.log'),{text:'',mtimeMs:i});
  const mockApp = {
    use(){}, post(route,handler){routes.set(route,handler);}, get(route,handler){routes.set(route,handler);},
    listen(port,host,ready){assert.equal(host,'127.0.0.1');ready();return {once(){}};}
  };
  const express=Object.assign(()=>mockApp,{json:()=>()=>{}});
  let next;
  let profile;
  const context=vm.createContext({
    __dirname:src, console:{log(){},error:console.error}, URL, AbortSignal, AbortController, Buffer,
    require(name){
      if(name==='electron')return {app:{getPath:()=> 'private-directory',getVersion:()=>pkg.version,setPath(key,dir){assert.equal(key,'userData');profile=dir;}}};
      if(name==='fs')return disk;
      if(name==='express')return express;
      if(name==='cors')return ()=>()=>{};
      if(name==='./erogamescape')return require('./src/erogamescape');
      if(name==='./egs_lookup')return require('./src/egs_lookup');
      return require(name);
    },
    setTimeout(fn){fn();},
    async stubFetch(url,options) {
      if (url.hostname==='api.mymemory.translated.net') return next();
      assert.equal(options.headers['x-goog-api-key'],apiKey);
      assert.ok(!String(url).includes(apiKey));
      seen.push([String(url), options.body && JSON.parse(options.body)]);
      return next();
    }
  });
  vm.runInContext(main.split('const hasSingleInstanceLock')[0].replace(/const fetch\s+= .*?;\r?\n/, 'const fetch = stubFetch;\n'),context);
  assert.equal(profile,path.join('private-directory','vndb-html-generator'));
  await context.startServer();
  const invoke=async(route,body={},key=apiKey)=>{
    let code=200, result;
    await routes.get(route)({headers:{'x-goog-api-key':key},body},
      {status(n){code=n;return this;},json(data){result={code,data};}});
    return result;
  };
  const response=(status,data)=>({status,ok:status===200,json:async()=>data});
  const model=(id,method='generateContent')=>({name:'models/'+id,supportedGenerationMethods:[method]});
  const chunks=[];
  const japanese='あ'.repeat(160)+'。'+'い'.repeat(40)+'🌍\n\n次の行';
  const mockMemory=async url=>{
    assert.equal(url.origin,'https://api.mymemory.translated.net');
    assert.equal(url.searchParams.get('langpair'),'ja|ko');
    const text=url.searchParams.get('q');
    assert.ok(Buffer.byteLength(text)<=500);
    chunks.push(text);
    return response(200,{responseStatus:200,responseData:{translatedText:'번역'}});
  };
  assert.equal(await context.translateReviewWithMyMemory(japanese,mockMemory),'번역번역\n\n번역');
  assert.equal(chunks[0],'あ'.repeat(160)+'。');
  assert.equal(chunks.join(''),japanese.replaceAll('\n',''));
  let count=0;
  await assert.rejects(context.translateReviewWithMyMemory(japanese,async url=>
    ++count===2 ? response(200,{responseStatus:429,quotaFinished:true}) : mockMemory(url)),/QUOTA_EXCEEDED/);
  assert.equal(count,2);
  let active=0, peak=0;
  const ordered=await context.translateReviewWithMyMemory('一\n二\n\n三\n四',async url=>{
    active++;
    peak=Math.max(peak,active);
    const part=url.searchParams.get('q');
    if (part==='一') await new Promise(resolve=>setTimeout(resolve,10));
    active--;
    return response(200,{responseStatus:200,responseData:{translatedText:part+'번역'}});
  });
  assert.equal(peak,2);
  assert.equal(ordered,'一번역\n二번역\n\n三번역\n四번역');
  for (const [reason,fail] of [
    ['REQUEST_TIMEOUT',()=>{throw Object.assign(new Error('private'),{name:'AbortError'});}],
    ['NETWORK_ERROR',()=>{throw new Error('private');}],
    ['SERVICE_UNAVAILABLE',()=>response(503,{})]
  ]) {
    let attempts=0;
    const retry=async url=>++attempts===1 ? fail() : mockMemory(url);
    assert.equal(await context.translateReviewWithMyMemory('一',retry),'번역');
    assert.equal(attempts,2);
    await assert.rejects(context.translateReviewWithMyMemory('一',fail),{message:reason});
  }
  const expired=AbortSignal.abort();
  await assert.rejects(context.translateMemoryChunk('一',async()=>{throw new Error('ignored');},expired),/REVIEW_TIMEOUT/);
  await assert.rejects(context.translateReviewWithMyMemory('あ'.repeat(5001),mockMemory),/REVIEW_TOO_LONG/);
  const memoryHandler=routes.get('/review/mymemory');
  const headers={'x-vndb-app':'1'};
  const memoryRequest=body=>memoryHandler({headers,body},{status(){return this;},json(data){return data;}});
  assert.equal((await memoryRequest({text:japanese,mode:'desc'})).error,'INVALID_TRANSLATION');
  assert.equal((await memoryRequest({text:'あ'.repeat(5001)})).error,'REVIEW_TOO_LONG');
  for (const [error,reply] of [
    ['HTTP_ERROR',()=>response(403,{})],
    ['INVALID_RESPONSE',()=>response(200,{})],
    ['EMPTY_RESPONSE',()=>response(200,{responseStatus:200,responseData:{translatedText:''}})],
    ['QUOTA_EXCEEDED',()=>response(200,{responseStatus:200,responseData:{translatedText:'MYMEMORY WARNING'}})]
  ]) {
    let calls=0;
    next=()=>{calls++;return reply();};
    const result=await memoryRequest({text:content});
    assert.equal(result.error,error);
    if(error==='HTTP_ERROR') assert.equal(result.httpStatus,403);
    assert.equal(calls,1);
  }
  assert.equal(files.size,5);
  assert.equal((await invoke('/health')).data.version,'1.52.0');
  next=()=>response(200,{models:[model('gemini-3.6-flash'),model('gemini-4-neon'),model('gemini-3.1-pro-preview','embedContent'),model('gemini-3.1-flash-tts'),model('gemini-3.8-flash-image')]});
  assert.deepEqual([...(await invoke('/models')).data.models],['gemini-3.6-flash','gemini-4-neon']);
  next=()=>{throw new Error(content);};
  const builtin=(await invoke('/models')).data;
  assert.equal(builtin.live,false);
  assert.equal(builtin.models[0],'gemini-3.5-flash-lite');
  assert.ok(builtin.models.includes('gemini-3.8-flash'));
  assert.ok(builtin.models.every(id=>html.includes('value="'+id+'"')));
  const input={text:content,mode:'desc'};
  seen.length=0;
  assert.equal((await invoke('/translate',input,'')).data.error,'API_KEY_MISSING');
  assert.equal(seen.length,0);
  next=()=>response(200,{candidates:[{finishReason:'SAFETY'}]});
  assert.equal((await invoke('/translate',input)).data.error,'CONTENT_BLOCKED');
  assert.equal(seen.length,1);
  assert.ok(seen[0][0].endsWith('gemini-3.5-flash-lite:generateContent'));
  assert.ok(!JSON.stringify(seen[0][1].systemInstruction).includes(content));
  assert.equal(seen[0][1].contents[0].parts[0].text,content);
  assert.notEqual(context.buildTranslationPrompt('desc'),context.buildTranslationPrompt('review'));
  assert.doesNotMatch(context.buildTranslationPrompt('descPlain'),/⟦|⟧/);
  assert.equal((await invoke('/translate',{...input,mode:'descPlain'})).data.error,'CONTENT_BLOCKED');
  seen.length=0;
  next=()=>seen.length<3 ? response(429,{error:{status:'RESOURCE_EXHAUSTED'}}) :
    response(200,{candidates:[{content:{parts:[{text:translated}]},finishReason:'STOP'}]});
  const flash={...input,model:'gemini-3.8-flash'};
  const result=(await invoke('/translate',flash)).data;
  assert.ok(seen[0][0].endsWith('gemini-3.8-flash:generateContent'));
  assert.equal(result.fallbackReason,'QUOTA_EXCEEDED');
  assert.equal(seen.length,3);
  assert.equal(result.translated,translated);
  assert.equal(result.model,'gemini-3.5-flash-lite');
  assert.equal(result.fallback,true);
  for (const reason of ['SERVICE_UNAVAILABLE','REQUEST_TIMEOUT','MODEL_UNAVAILABLE']) {
    seen.length=0;
    next=()=>{
      if (seen.at(-1)[0].includes('3.5-flash-lite')) return response(200,{candidates:[{content:{parts:[{text:translated}]}}]});
      if (reason==='REQUEST_TIMEOUT') throw Object.assign(new Error('simulated'),{name:'AbortError'});
      return response(reason==='MODEL_UNAVAILABLE'?404:503,{});
    };
    const success=(await invoke('/translate',flash)).data;
    assert.equal(success.fallbackReason,reason);
    assert.equal(success.translated,translated);
    assert.equal(seen.length,reason==='SERVICE_UNAVAILABLE'?3:2);
  }
  seen.length=0;
  next=()=>response(403,{error:{message:apiKey}});
  assert.equal((await invoke('/translate',input)).data.error,'API_KEY_INVALID');
  assert.equal(seen.length,1);
  next=()=>{throw new Error('private-directory '+content);};
  assert.equal((await invoke('/translate',input)).data.error,'NETWORK_ERROR');
  assert.equal((await invoke('/vn',input)).code,502);
  assert.equal((await invoke('/egs',{...sample,sql:'test'})).code,400);
  const logs=[...files.values()].map(f=>f.text).join('');
  for(const value of [apiKey,content,translated,'private-directory'])assert.equal(logs.includes(value),false);
  assert.ok(logs.includes('gemini_content_blocked') && logs.includes('vndb_request_failed'));
}

verifyServer().then(()=>console.log('PASS: model list, Gemini retry, block, fallback, log privacy and five-log retention.'))
  .catch(error=>{console.error(error);process.exitCode=1;});

// Electron 런타임이나 인터넷 연결 없이 공식 화면의 탐색 순서를 재현한다.
async function verifyLookup() {
  const { EventEmitter } = require('node:events');
  const { FORM_URL } = require('./src/erogamescape');
  const { createLookup, isForm, readForm } = require('./src/egs_lookup');
  assert.ok(pkg.build.files.includes('egs_lookup.js') && pkg.build.files.includes('erogamescape.js'));
  assert.ok(isForm(FORM_URL));
  assert.ok(!isForm(FORM_URL.replace('erogamescape.org','example.org')) && !isForm(FORM_URL+'/elsewhere'));
  const elements = sampleTable.split('\r\n').map(line=>({cells:line.split('\t').map(textContent=>({textContent}))}));
  const mockPage = (tables, text, headings=[]) => vm.runInNewContext('('+readForm.toString()+')()', {
    document:{
      body:{innerText:text},
      querySelectorAll(selector){return selector==='table'?tables:headings;},
      querySelector(){return {form:{method:'post',action:FORM_URL}};}
    }
  });
  assert.equal(mockPage([], 'form').form,FORM_URL);
  assert.equal(mockPage([], 'ERROR: invalid').error,'SQL_ERROR');
  assert.equal(mockPage([], '',[{textContent:'SQLの実行結果'}]).table,'SQLの実行結果');
  assert.deepEqual(parsed(mockPage([{rows:elements}],'result').table),[game]);
  let page,win,headers,request;
  const session = Object.assign(new EventEmitter(), {
    setPermissionRequestHandler(){},setPermissionCheckHandler(){},
    webRequest:{
      onHeadersReceived(handler){headers=handler;},
      onBeforeRequest(handler){request=handler;}
    }
  });
  const parent = Object.assign(new EventEmitter(), {isDestroyed:()=>false});
  class MockWindow extends EventEmitter {
    constructor(options) {
      super();
      assert.ok(!options.show && options.webPreferences.sandbox && !options.webPreferences.nodeIntegration);
      this.visible=false;
      this.destroyed=false;
      win=this;
      this.webContents = page = Object.assign(new EventEmitter(),{
        id:1, loads:[], reads:0, result:{form:FORM_URL},
        setWindowOpenHandler(){}, getURL:()=>FORM_URL,
        async loadURL(url,opts){this.loads.push({url,opts});},
        async executeJavaScriptInIsolatedWorld(){this.reads++;return this.result;}
      });
    }
    show(){this.visible=true;}
    hide(){this.visible=false;}
    isVisible(){return this.visible;}
    isDestroyed(){return this.destroyed;}
    destroy(){this.destroyed=true;this.emit('closed');}
  }
  const lookup=createLookup({BrowserWindow:MockWindow,session:{fromPartition(id){
    assert.ok(!id.startsWith('persist:'));return session;
  }}},()=>parent);
  const navigate=async(status,extra={})=>{
    page.emit('did-start-navigation',{isSameDocument:false,isMainFrame:true});
    headers({resourceType:'mainFrame',webContentsId:1,statusCode:status,responseHeaders:extra},()=>{});
    page.emit('did-navigate',{},FORM_URL,status);
    page.emit('dom-ready');
    await Promise.resolve();
  };
  for(const challengeStatus of [null,403,200]) {
    const result=lookup(query,new AbortController().signal);
    assert.equal(page.loads.length,1);
    assert.equal(page.loads[0].url,FORM_URL);
    assert.equal(win.isVisible(),false);
    request({resourceType:'mainFrame',url:'http://127.0.0.1:17373'},decision=>assert.equal(decision.cancel,true));
    if(challengeStatus) {
      await navigate(challengeStatus,{'CF-Mitigated':['challenge']});
      assert.ok(win.isVisible());
      assert.equal(page.reads,0);
      assert.equal(page.loads.length,1);
    }
    await navigate(200);
    assert.ok(!win.isVisible());
    assert.equal(page.loads.length,2);
    const form=page.loads[1];
    assert.equal(form.url,FORM_URL);
    assert.equal(new URLSearchParams(form.opts.postData[0].bytes.toString()).get('sql'),query);
    page.result={table:sampleTable};
    await navigate(200);
    assert.equal(await result,sampleTable);
    assert.ok(win.isDestroyed());
    assert.equal(headers,null);
  }
  for(const [status,code] of [[403,'RESTRICTED'],[429,'RATE_LIMIT'],[503,'NETWORK']]){
    const result=lookup(query,new AbortController().signal);
    await navigate(status);
    await assert.rejects(result,{code});
    assert.equal(page.loads.length,1);
  }
  const afterCheck=lookup(query,new AbortController().signal);
  await navigate(200);
  page.result={table:sampleTable};
  await navigate(200,{'cf-mitigated':['challenge']});
  assert.ok(win.isVisible());
  assert.equal(page.reads,1);
  await navigate(403);
  await assert.rejects(afterCheck,{code:'RESTRICTED'});
  assert.equal(page.loads.length,2);
  const stop=new AbortController();
  const cancelled=lookup(query,stop.signal);
  stop.abort();
  await assert.rejects(cancelled,{code:'CLOSED'});
  assert.ok(win.isDestroyed());
  assert.equal(parent.listenerCount('closed'),0);

  let handler,done,count=0;
  const app={post(_route,fn){handler=fn;}};
  const requestData=async (input, trusted=true)=>{
    const response=Object.assign(new EventEmitter(),{
      code:200,sendStatus(code){return {code};},status(code){this.code=code;return this;},
      json(body){return {...body,code:this.code};}
    });
    return handler({headers:trusted?{'x-vndb-app':'1'}:{},body:input},response);
  };
  registerEgs(app,()=>{},async q=>{
    count++;
    assert.equal(q,query);
    return new Promise(resolve=>{done=resolve;});
  });
  assert.equal((await requestData(sample,false)).code,403);
  const first=requestData(sample);
  assert.equal((await requestData(sample)).code,429);
  done(sampleTable);
  assert.equal((await first).games[0].game_id,'18830');
  assert.ok((await requestData(sample)).cached);
  assert.equal(count,1);
  registerEgs(app,()=>{},async()=>{throw Object.assign(new Error('not exposed'),{code:'RESTRICTED'});});
  const manual=await requestData(sample);
  assert.equal(manual.query,query);
  assert.equal(manual.reason,'RESTRICTED');
  assert.deepEqual((await requestData({...sample,table:sampleTable})).games,[game]);
}

verifyLookup().then(()=>console.log('PASS: offline EGS form, challenge handoff, cancellation, limits, cache, manual fallback.'))
  .catch(error=>{console.error(error);process.exitCode=1;});
