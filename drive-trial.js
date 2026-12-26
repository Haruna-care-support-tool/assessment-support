/* Google Drive isolated assessment prototype: dummy data only. */
function recordFiles(button,status,input,identity){
 const scope='https://www.googleapis.com/auth/drive.file';
 const api='https://www.googleapis.com/drive/v3/files';
 const upload='https://www.googleapis.com/upload/drive/v3/files';
 const marker='assessmentDriveTrial20261226';
 const fields='id,name,version,headRevisionId,md5Checksum,modifiedTime,trashed,appProperties,parents,mimeType';
 const el=id=>document.getElementById(id);
 const auth=el('trialConnect'), disconnect=el('trialDisconnect'), authMsg=el('trialAuthStatus'), client=el('trialClient');
 let token='',expires=0,active=null,generation=0,locked=false,pending=null,folderId='';
 const original=button.textContent,show=s=>status.textContent=s;
 const isConnected=()=>!!token&&Date.now()<expires;
 const isTest=m=>m&&!m.trashed&&m.appProperties?.[marker]==='file'&&m.name.startsWith('TEST_assessment_')&&m.name.endsWith('.json');
 const isFolder=m=>m&&!m.trashed&&m.appProperties?.[marker]==='folder'&&m.mimeType==='application/vnd.google-apps.folder';
 // Drive version may advance on metadata-only changes. Compare the actual media revision/checksum.
 const same=(a,b)=>a.id===b.id&&a.name===b.name&&a.modifiedTime===b.modifiedTime&&
  (a.headRevisionId&&b.headRevisionId?a.headRevisionId===b.headRevisionId&&(!a.md5Checksum||!b.md5Checksum||a.md5Checksum===b.md5Checksum):
   a.md5Checksum&&b.md5Checksum?a.md5Checksum===b.md5Checksum:String(a.version)===String(b.version));
 // JSON whitespace is not data; compare parsed content without weakening the revision guard.
 function sameJson(a,b){if(a===b)return true;try{return JSON.stringify(JSON.parse(a))===JSON.stringify(JSON.parse(b));}catch(e){return false;}}
 function sync(){button.textContent=active&&active.key===identity()?'上書き保存':'テストデータを新規保存';}
 function reset(){generation++;active=null;pending=null;sync();}
 function use(handle,name,raw){generation++;active=handle&&isTest(handle.meta)?{meta:handle.meta,raw,key:identity()}:null;pending=null;sync();}
 function info(){return active?'同じテストファイルに上書きできます。':'新規テストファイルとして保存します。';}
 function busyState(on){locked=on;button.disabled=on;el('open').disabled=on;auth.disabled=on;disconnect.disabled=on;el('reset').disabled=on;}
 function stopSession(){token='';expires=0;folderId='';reset();authMsg.textContent='未接続（必要なら再接続してください）';}
 function errorText(e){return e?.message||'操作を完了できませんでした。';}
 function needAuth(){if(!isConnected())throw Error('Googleドライブに接続してください。入力内容は残っています。');}
 auth.onclick=()=>{
  if(locked)return;
  const id=client.value.trim();
  if(!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(id)){authMsg.textContent='Google CloudのOAuthクライアントIDを入力してください（パスワードや秘密鍵ではありません）。';return;}
  if(!window.google?.accounts?.oauth2){authMsg.textContent='Google認証の準備ができていません。通信を確認してから再度お試しください。';return;}
  token='';expires=0;folderId='';
  try{
   google.accounts.oauth2.initTokenClient({client_id:id,scope,callback:r=>{
    if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,scope)){token='';expires=0;authMsg.textContent='接続の許可を確認できませんでした。';return;}
    token=r.access_token;expires=Date.now()+Math.max(0,Number(r.expires_in||0)-45)*1000;
    authMsg.textContent=isConnected()?'接続済み｜試験用ファイルだけを操作します。':'接続期限を確認できませんでした。';
   },error_callback:()=>{token='';expires=0;authMsg.textContent='Googleの認証画面を開けませんでした。Safariで試してください。';}}).requestAccessToken({prompt:'select_account'});
   authMsg.textContent='Googleでアカウントとアクセス許可を確認してください。';
  }catch(e){token='';expires=0;authMsg.textContent='接続に失敗しました。設定をご確認ください。';}
 };
 disconnect.onclick=()=>{if(locked)return;const t=token;stopSession();if(t&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(t,()=>{});};
 async function req(url,options={}){
  needAuth();
  const res=await fetch(url,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+token}});
  if(!res.ok){
   if(res.status===401){token='';expires=0;authMsg.textContent='接続期限切れ。再接続してから保存をやり直してください。';}
   const e=Error('Googleドライブの操作を確認できませんでした（HTTP '+res.status+'）。');e.status=res.status;throw e;
  }
  return res;
 }
 const query=o=>'?'+new URLSearchParams(o).toString();
 async function meta(id){return (await req(api+'/'+encodeURIComponent(id)+query({fields}))).json();}
 async function content(id){return (await req(api+'/'+encodeURIComponent(id)+'?alt=media')).text();}
 async function list(kind,parent){
  const q="trashed = false and appProperties has { key='"+marker+"' and value='"+kind+"' }"+(parent?" and '"+parent+"' in parents":"");
  let all=[],pageToken='';
  do{
   const o={q,fields:'nextPageToken,files('+fields+')',pageSize:'100',orderBy:'modifiedTime desc'};
   if(pageToken)o.pageToken=pageToken;
   const r=await (await req(api+query(o))).json();all.push(...(r.files||[]));pageToken=r.nextPageToken||'';
  }while(pageToken);
  return all;
 }
 async function findFolder(create){
  if(folderId){const m=await meta(folderId);if(isFolder(m))return folderId;folderId='';}
  const folders=(await list('folder')).filter(isFolder);
  if(folders.length>1)throw Error('テスト専用フォルダが複数あります。安全のため作業を停止しました。');
  if(folders.length===1){folderId=folders[0].id;return folderId;}
  if(!create)return null;
  const m=await (await req(api+query({fields}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'アセスメント連携テスト（架空データ専用）',mimeType:'application/vnd.google-apps.folder',appProperties:{[marker]:'folder'}})})).json();
  if(!isFolder(m))throw Error('テストフォルダを確認できませんでした。');folderId=m.id;return folderId;
 }
 async function checkedMeta(id,folder){const m=await meta(id);if(!isTest(m)||!m.parents?.includes(folder))throw Error('この試験版で作成したテストファイルではありません。');return m;}
 function choose(files){
  return new Promise(resolve=>{
   const d=document.createElement('dialog');d.style.cssText='max-width:92vw;width:540px;border:1px solid #abc1b7;border-radius:12px;padding:18px';
   const h=document.createElement('h3');h.textContent='テストファイルを選択';d.append(h);
   const finish=v=>{d.close();d.remove();resolve(v)};
   for(const m of files){const b=document.createElement('button');b.type='button';b.style='display:block;width:100%;margin:6px 0;text-align:left';b.textContent=m.name+' ｜ '+new Date(m.modifiedTime).toLocaleString('ja-JP');b.onclick=()=>finish(m.id);d.append(b);}
   const cancel=document.createElement('button');cancel.textContent='キャンセル';cancel.onclick=()=>finish(null);d.append(cancel);d.oncancel=e=>{e.preventDefault();finish(null)};document.body.append(d);d.showModal();
  });
 }
 async function open(readFile){
  if(locked)return;busyState(true);
  try{
   needAuth();const folder=await findFolder(false);if(!folder){show('まだテストファイルがありません。TEST-で始まる管理番号で架空データを新規保存してください。');return;}
   const files=(await list('file',folder)).filter(isTest);if(!files.length){show('テストファイルがありません。');return;}
   const id=await choose(files);if(!id)return;
   const m=await checkedMeta(id,folder),raw=await content(id),after=await checkedMeta(id,folder);
   if(!same(m,after))throw Error('読み込み中にファイルが更新されました。読み込み直してください。');
   await readFile(new File([raw],m.name,{type:'application/json'}),{meta:m});
  }catch(e){show(errorText(e));}finally{busyState(false);}
 }
 async function verified(id,folder,raw){
  const m=await checkedMeta(id,folder),saved=await content(id),after=await checkedMeta(id,folder);
  if(!same(m,after))throw Error('保存確認中にファイルの内容の更新情報が変わりました。ファイルを開き直して確認してください。');
  if(!sameJson(saved,raw))throw Error('保存後のJSONデータが一致しません。ファイルを開き直して確認してください。');
  return {meta:after,raw:saved};
 }
 async function save(raw,suggestion,current,note=''){
  if(locked)return;
  const code=el('code').value.trim();
  if(!/^TEST-[A-Za-z0-9_-]+$/.test(code)){show('試験版では管理番号を TEST-01 など TEST- から始まる架空の番号にしてください。');return false;}
  if(!isConnected()){show('Googleドライブに接続してください。入力内容は残っています。');return false;}
  const session=generation,key=identity(),prev=active?.key===key?active:null;
  const sameInput=()=>session===generation&&key===identity()&&current();
  if(!confirm(prev?'同じテストファイルに上書きしますか？':'架空データ専用のGoogleドライブに新しいテストファイルを作成しますか？'))return false;
  busyState(true);
  try{
   const folder=await findFolder(!prev&&!pending);
   if(!folder)throw Error('元のテストフォルダを確認できません。接続したGoogleアカウントをご確認ください。');
   let id;
   if(prev){
    id=prev.meta.id;
    const before=await checkedMeta(id,folder),existing=await content(id),after=await checkedMeta(id,folder);
    if(!same(before,after)||!same(prev.meta,after)||!sameJson(existing,prev.raw)){show('他の端末で更新された可能性があります。上書きせずに停止しました。入力を残し、最新ファイルを確認してください。');return false;}
    if(!sameInput()){show('入力が変わったため保存を中止しました。もう一度保存してください。');return false;}
    await req(upload+'/'+encodeURIComponent(id)+query({uploadType:'media',fields}),{method:'PATCH',headers:{'Content-Type':'application/json'},body:raw});
   }else{
    if(!sameInput()){show('入力が変わったため保存を中止しました。');return false;}
    if(pending&&pending.key!==key){throw Error('前回の新規保存が未確認です。テストファイル一覧を確認してください。');}
    if(!pending){
     const r=await (await req(api+'/generateIds?count=1&space=drive')).json();
     if(!r.ids?.[0])throw Error('新規ファイルIDを取得できませんでした。');
     pending={id:r.ids[0],key};
    }
    id=pending.id;
    let existing=null;
    try{existing=await checkedMeta(id,folder);}catch(e){if(e.status!==404)throw e;}
    if(existing){
     const beforeRaw=await content(id);
     if(!sameJson(beforeRaw,raw))throw Error('前回の保存結果があります。二重作成を防ぐため、テストファイル一覧から開き直してください。');
    }else{
     const boundary='trial_'+crypto.randomUUID().replaceAll('-','');
     const m={id,name:'TEST_'+suggestion,mimeType:'application/json',parents:[folder],appProperties:{[marker]:'file'}};
     const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(m)+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+raw+'\r\n--'+boundary+'--';
     await req(upload+query({uploadType:'multipart',fields}),{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
    }
   }
   const saved=await verified(id,folder,raw);
   if(!sameInput()){show('ドライブには保存しましたが、保存後に入力が変わっています。画面の内容も改めて確認してください。');return false;}
   use({meta:saved.meta},saved.meta.name,saved.raw);
   show(note+'保存しました（読み戻し確認済み）｜ '+saved.meta.name+' ｜ '+new Date(saved.meta.modifiedTime).toLocaleString('ja-JP'));
   return true;
  }catch(e){show(errorText(e)+' 入力画面を閉じず、ファイル一覧で保存結果を確認してください。');return false;}
  finally{busyState(false);sync();}
 }
 sync();return {open,reset,use,save,sync,info};
}
