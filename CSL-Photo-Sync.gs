// Add to the ORIGINAL CSL backup Apps Script project (not a public web app).
// Uses existing SUPABASE_URL and SUPABASE_SECRET_KEY script properties.
function syncCSLSeason11Photos() {
  const props=PropertiesService.getScriptProperties();
  const base=(props.getProperty('SUPABASE_URL')||'').replace(/\/$/,'');
  const key=props.getProperty('SUPABASE_SECRET_KEY');
  if(base!=='https://pvertclggxegpqsqigww.supabase.co'||!key) throw Error('CSL settings missing');
  const lock=LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const headers={apikey:key};
    function req(path,method,body,type,extra){
      const opt={method:method||'get',headers:Object.assign({},headers,extra||{}),muteHttpExceptions:true};
      if(body!==undefined){opt.payload=body;opt.contentType=type||'application/json';}
      const r=UrlFetchApp.fetch(base+path,opt); if(r.getResponseCode()<200||r.getResponseCode()>=300)throw Error('HTTP '+r.getResponseCode());return r.getContentText();
    }
    const season=JSON.parse(req('/rest/v1/seasons?season_number=eq.11&select=id'))[0];
    if(!season)throw Error('Season 11 missing');
    const rows=JSON.parse(req('/rest/v1/auction_card_imports?season_id=eq.'+season.id+'&select=source_id,payload,player_id,photo_path,photo_source&order=source_id&limit=1000'));
    let done=0,failed=0,published=0;const start=Date.now();
    for(const row of rows){
      if(Date.now()-start>240000){Logger.log('Time limit approaching; run again to continue.');break;}
      try{
        const link=String(row.payload[2]||'').trim();if(!link)continue;
        const m=link.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/([\w-]+)|(?:open|uc)\?[^#]*?\bid=([\w-]+))/i);
        if(!m)throw Error('Unsupported Drive link');
        let path=row.photo_path;let blob;
        function getBlob(){if(!blob){const rk=link.match(/[?&]resourcekey=([^&#]+)/i);const f=rk?DriveApp.getFileByIdAndResourceKey(m[1]||m[2],decodeURIComponent(rk[1])):DriveApp.getFileById(m[1]||m[2]);blob=f.getBlob();if(!['image/jpeg','image/png','image/webp'].includes(blob.getContentType())||blob.getBytes().length>2097152)throw Error('Image must be JPEG/PNG/WebP, max 2 MB');}return blob;}
        function upload(bucket,p){const b=getBlob();req('/storage/v1/object/'+bucket+'/'+p,'post',b.getBytes(),b.getContentType(),{'x-upsert':'true'});}
        if(!path||row.photo_source!==link){const b=getBlob();const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[b.getContentType()];path='season11-import/'+Utilities.getUuid()+'.'+ext;upload('csl-player-photos',path);req('/rest/v1/auction_card_imports?season_id=eq.'+season.id+'&source_id=eq.'+encodeURIComponent(row.source_id),'patch',JSON.stringify({photo_path:path,photo_source:link}));}
        if(row.player_id){const p=JSON.parse(req('/rest/v1/players?id=eq.'+row.player_id+'&select=id,date_of_birth,profile_publish_consent,guardian_consent,player_status,photo_path,public_photo_url'))[0];if(!p)throw Error('Linked player missing');
          const patch={photo_path:path};
          const dob=p.date_of_birth?new Date(p.date_of_birth+'T00:00:00Z'):null;const now=new Date();let age=dob?now.getUTCFullYear()-dob.getUTCFullYear():-1;if(dob&&(now.getUTCMonth()<dob.getUTCMonth()||(now.getUTCMonth()===dob.getUTCMonth()&&now.getUTCDate()<dob.getUTCDate())))age--;
          if(p.player_status==='Active'&&p.profile_publish_consent&&age>=15&&(age>=18||p.guardian_consent)){
            const publicPath='season11-approved/'+path.split('/').pop();const url=base+'/storage/v1/object/public/csl-images/'+publicPath;
            if(p.public_photo_url!==url){upload('csl-images',publicPath);patch.public_photo_url=url;}published++;
          }
          req('/rest/v1/players?id=eq.'+p.id,'patch',JSON.stringify(patch));
        }done++;
      }catch(e){failed++;Logger.log(row.source_id+': '+e.message);}
    }
    Logger.log('Photos processed: '+done+'; public eligible: '+published+'; failed: '+failed);
  }finally{lock.releaseLock();}
}
