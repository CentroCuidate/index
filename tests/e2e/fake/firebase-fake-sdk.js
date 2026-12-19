/* Firebase falsa para las pruebas (sustituye a los scripts de gstatic).
   Imita lo que usa la app del SDK "compat" 9.x: auth (correo y contraseña),
   database (ref.on/off/once/set/update/remove/transaction y .info/connected)
   y un storage vacío. Habla con el servidor falso de las pruebas por la misma
   API REST que Firebase, así la app y el SDK ven los mismos datos.
   window.__fakeFb.setOnline(false) simula quedarse sin conexión. */
(function(){
  if(window.firebase&&window.firebase.__fake)return;
  var CFG=null, online=true, listeners=[], connCbs=[], pollTimer=null;
  var USERS={'dueña@centrocuidate.test':{uid:'UIDTESTDUENA01',pass:'clave-de-prueba'}};
  function base(){return CFG.databaseURL.replace(/\/$/,'');}
  function url(path){return base()+'/'+String(path||'').replace(/^\/+|\/+$/g,'')+'.json';}
  function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
  function untilOnline(){return online?Promise.resolve():wait(300).then(untilOnline);}
  function req(method,path,body,headers){
    return untilOnline().then(function(){
      return fetch(url(path),{method:method,headers:Object.assign({'Content-Type':'application/json'},headers||{}),body:body===undefined?undefined:JSON.stringify(body)});
    }).catch(function(e){return wait(400).then(function(){return req(method,path,body,headers);});});
  }
  function snap(path,val){
    return {val:function(){return val===undefined?null:JSON.parse(JSON.stringify(val));},exists:function(){return val!==null&&val!==undefined;},
      key:String(path).split('/').filter(Boolean).pop()||null,forEach:function(cb){if(val&&typeof val==='object')Object.keys(val).forEach(function(k){cb(snap(path+'/'+k,val[k]));});}};
  }
  function Ref(path){this.path=String(path||'').replace(/^\/+|\/+$/g,'');}
  Ref.prototype.child=function(p){return new Ref(this.path+'/'+p);};
  Ref.prototype.once=function(){
    var p=this.path;
    if(p==='.info/connected')return Promise.resolve(snap(p,online));
    return req('GET',p).then(function(r){
      if(!r.ok)throw new Error('permission_denied (HTTP '+r.status+')');
      return r.json();
    }).then(function(v){return snap(p,v);});
  };
  Ref.prototype.on=function(ev,cb,errCb){
    var p=this.path;
    if(p==='.info/connected'){connCbs.push(cb);setTimeout(function(){cb(snap(p,online));},0);return cb;}
    var l={path:p,cb:cb,last:undefined};
    listeners.push(l);
    pollOne(l);
    ensurePoll();
    return cb;
  };
  Ref.prototype.off=function(ev,cb){
    var p=this.path;
    listeners=listeners.filter(function(l){return !(l.path===p&&(!cb||l.cb===cb));});
    connCbs=connCbs.filter(function(c){return !(p==='.info/connected'&&(!cb||c===cb));});
  };
  function afterWrite(){setTimeout(pollAll,30);}
  Ref.prototype.set=function(v){
    var p=this.path;
    return req('PUT',p,v).then(function(r){if(!r.ok)throw new Error('permission_denied (HTTP '+r.status+')');afterWrite();});
  };
  Ref.prototype.update=function(v){
    var p=this.path;
    return req('PATCH',p,v).then(function(r){if(!r.ok)throw new Error('permission_denied (HTTP '+r.status+')');afterWrite();});
  };
  Ref.prototype.remove=function(){
    var p=this.path;
    return req('DELETE',p).then(function(r){if(!r.ok)throw new Error('permission_denied (HTTP '+r.status+')');afterWrite();});
  };
  Ref.prototype.push=function(v){
    var id='-fake'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
    var r=new Ref(this.path+'/'+id);r.key=id;
    var pr=v===undefined?Promise.resolve():r.set(v);r.then=pr.then.bind(pr);return r;
  };
  Ref.prototype.transaction=function(fn,onComplete){
    var p=this.path,self=this;
    function attempt(n){
      return req('GET',p,undefined,{'X-Firebase-ETag':'true'}).then(function(r){
        if(!r.ok)throw new Error('permission_denied (HTTP '+r.status+')');
        var etag=r.headers.get('ETag');
        return r.json().then(function(cur){
          var next=fn(cur===undefined?null:cur);
          if(next===undefined)return {committed:false,snapshot:snap(p,cur)};
          return req('PUT',p,next,{'if-match':etag}).then(function(r2){
            if(r2.status===412&&n<25)return attempt(n+1);
            if(!r2.ok)throw new Error('permission_denied (HTTP '+r2.status+')');
            return r2.json().then(function(saved){afterWrite();return {committed:true,snapshot:snap(p,saved)};});
          });
        });
      });
    }
    return attempt(0).then(function(res){
      if(onComplete)onComplete(null,res.committed,res.snapshot);
      return res;
    },function(e){if(onComplete)onComplete(e,false,null);throw e;});
  };
  ['orderByChild','orderByKey','limitToLast','limitToFirst','equalTo','startAt','endAt'].forEach(function(m){Ref.prototype[m]=function(){return this;};});
  function pollOne(l){
    if(!online)return Promise.resolve();
    return fetch(url(l.path)).then(function(r){return r.ok?r.text():null;}).then(function(t){
      if(t===null||!online)return;
      if(t!==l.last){l.last=t;try{l.cb(snap(l.path,JSON.parse(t)));}catch(e){console.error('[fake-fb] listener',e);}}
    }).catch(function(){});
  }
  function pollAll(){listeners.slice().forEach(pollOne);}
  function ensurePoll(){if(!pollTimer)pollTimer=setInterval(pollAll,500);}
  var db={ref:function(p){return new Ref(p);},goOnline:function(){},goOffline:function(){}};

  // ── Auth ──
  var authCbs=[],current=null;
  function mkUser(email,uid){
    return {uid:uid,email:email,emailVerified:true,
      getIdToken:function(){return Promise.resolve('fake-token-'+uid);},
      reauthenticateWithCredential:function(){return Promise.resolve();},
      updatePassword:function(){return Promise.resolve();},
      delete:function(){return Promise.resolve();}};
  }
  try{var saved=JSON.parse(localStorage.getItem('__fakefb_user')||'null');if(saved)current=mkUser(saved.email,saved.uid);}catch(e){}
  var auth={
    get currentUser(){return current;},
    onAuthStateChanged:function(cb){authCbs.push(cb);setTimeout(function(){cb(current);},20);return function(){};},
    signInWithEmailAndPassword:function(email,pass){
      var u=USERS[String(email).toLowerCase()];
      if(!u||u.pass!==pass){var e=new Error('Correo o contraseña incorrectos');e.code='auth/wrong-password';return Promise.reject(e);}
      current=mkUser(email,u.uid);
      localStorage.setItem('__fakefb_user',JSON.stringify({email:email,uid:u.uid}));
      authCbs.forEach(function(cb){setTimeout(function(){cb(current);},0);});
      return Promise.resolve({user:current});
    },
    signOut:function(){current=null;localStorage.removeItem('__fakefb_user');authCbs.forEach(function(cb){setTimeout(function(){cb(null);},0);});return Promise.resolve();},
    createUserWithEmailAndPassword:function(){return Promise.reject(new Error('Registro cerrado'));},
    sendPasswordResetEmail:function(){return Promise.resolve();},
    setPersistence:function(){return Promise.resolve();}
  };
  var firebase={
    __fake:true,
    initializeApp:function(cfg){CFG=cfg;return {name:'[DEFAULT]',options:cfg};},
    app:function(){return {options:CFG};},
    apps:[],
    database:function(){return db;},
    auth:function(){return auth;},
    storage:function(){return {ref:function(){return {put:function(){return Promise.reject(new Error('sin storage en pruebas'));},getDownloadURL:function(){return Promise.reject(new Error('sin storage'));},listAll:function(){return Promise.resolve({items:[]});}};}};}
  };
  firebase.database.INTERNAL={forceLongPolling:function(){}};
  firebase.database.ServerValue={TIMESTAMP:{'.sv':'timestamp'}};
  firebase.auth.EmailAuthProvider={credential:function(e,p){return {email:e,password:p};}};
  firebase.auth.Auth={Persistence:{LOCAL:'local'}};
  window.firebase=firebase;
  window.__fakeFb={
    setOnline:function(v){
      online=!!v;
      connCbs.forEach(function(cb){try{cb(snap('.info/connected',online));}catch(e){}});
      if(online)pollAll();
    },
    isOnline:function(){return online;}
  };
})();
