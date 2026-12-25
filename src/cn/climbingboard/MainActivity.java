package cn.climbingboard;

import android.app.Activity;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private WebView web;
    private BoardRadio radio;
    private AngleMeter meter;
    private SnapshotStore catalog;
    private LocalRoom room;
    private QueueNotification queue;
    private FileExchange.Picker picker;
    private boolean ready, foreground, wantScan, asking;
    private String incoming,pendingFn,pendingData;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout frame=new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(246,247,242));
        web=new WebView(this);
        frame.addView(web);
        if(Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        room=new LocalRoom(json->runOnUiThread(()->emit("roomEvent",json)));
        queue=new QueueNotification(this,id->emit("lockChanged",id));
        picker=new FileExchange.Picker(this,(fn,data)->runOnUiThread(()->{
            if(ready)emit(fn,data);else{pendingFn=fn;pendingData=data;}
        }));
        if(state!=null)picker.restore(state);
        catalog=new SnapshotStore(this,json->runOnUiThread(()->emit("catalogEvent",json)));
        meter=new AngleMeter(this,json->emit("measurement",json));
        radio=new BoardRadio(this,json->runOnUiThread(()->emit("boardEvent",json)));
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setBlockNetworkLoads(true);
        web.setBackgroundColor(Color.rgb(246,247,242));
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v,String u){
                ready=true;
                if(pendingFn!=null){emit(pendingFn,pendingData);pendingFn=pendingData=null;}
                else if(incoming!=null)deliver();
                else if(Intent.ACTION_MAIN.equals(getIntent().getAction()))emit("coldStart","");
            }
        });
        web.addJavascriptInterface(new Bridge(),"Board");
        capture(getIntent());
        try(InputStream in=getAssets().open("index.html");ByteArrayOutputStream buffer=new ByteArrayOutputStream()){
            byte[] chunk=new byte[8192]; int n;
            while((n=in.read(chunk))!=-1)buffer.write(chunk,0,n);
            web.loadDataWithBaseURL(ORIGIN,buffer.toString("UTF-8"),"text/html","UTF-8",null);
        }catch(IOException err){Toast.makeText(this,"本地资源读取失败",Toast.LENGTH_LONG).show();finish();}
        if(Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
    }
    private void capture(Intent i) {
        if(i!=null && Intent.ACTION_SEND.equals(i.getAction()) && "text/plain".equals(i.getType())){
            String t=i.getStringExtra(Intent.EXTRA_TEXT);
            if(t!=null)incoming=t.substring(0,Math.min(1400,t.length()));
            deliver();
        }
    }
    private void emit(String fn,String data) {
        if(ready && web!=null)web.evaluateJavascript("window."+fn+" && window."+fn+"("+JSONObject.quote(data)+")",null);
    }
    private void deliver(){
        if(ready && incoming!=null){emit("sharedClimb",incoming);incoming=null;}
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);capture(i);}
    private void back(){
        if(web!=null)web.evaluateJavascript("window.goBack && window.goBack()",v->{if(!"true".equals(v))finish();});
        else finish();
    }
    @Override public void onBackPressed(){back();}
    @Override protected void onResume(){
        super.onResume();foreground=true;
        if(wantScan && !asking){wantScan=false;startScan(false);}
    }
    @Override protected void onPause(){foreground=false;meter.stop();radio.release();emit("meterCancelled","");super.onPause();}
    @Override protected void onStop(){
        if(!asking){emit("paused","");radio.stop();radio.release();}
        room.close();super.onStop();
    }
    @Override protected void onDestroy(){
        ready=false;room.close();queue.close();picker.close();catalog.close();meter.stop();radio.close();web.removeJavascriptInterface("Board");web.destroy();web=null;super.onDestroy();
    }
    private void startScan(boolean ask){
        if(!foreground)return;
        String[] needed = Build.VERSION.SDK_INT>=31
            ?new String[]{"android.permission.BLUETOOTH_SCAN","android.permission.BLUETOOTH_CONNECT"}
            :new String[]{"android.permission.ACCESS_FINE_LOCATION"};
        for(String p:needed)if(checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED){
            if(ask && !asking){asking=true;requestPermissions(needed,95);}
            else emit("boardEvent","{\"type\":\"scan\",\"state\":\"error\",\"message\":\"扫描权限未开启，请到应用设置中允许附近设备或定位。可以继续手动选板。\"}");
            return;
        }
        radio.scan();
    }
    @Override public void onRequestPermissionsResult(int req,String[] perms,int[] result){
        super.onRequestPermissionsResult(req,perms,result);
        if(req==96)queue.permission();
        if(req==95){asking=false;if(foreground)startScan(false);else wantScan=true;}
    }
    @Override protected void onSaveInstanceState(Bundle state){
        super.onSaveInstanceState(state);
        picker.snapshot(state);
    }
    @Override protected void onActivityResult(int req,int code,Intent data){
        super.onActivityResult(req,code,data);
        picker.result(req,code,data);
    }
    private void launch(Intent i){
        if(!foreground)return;
        wantScan=false;
        radio.stop();radio.release();
        try {startActivity(i);}
        catch(Exception e){Toast.makeText(this,"无法打开，请确认已安装对应应用或浏览器",Toast.LENGTH_LONG).show();}
    }
    private void browse(String address){
        Uri uri=Uri.parse(address);
        if(!"https".equals(uri.getScheme()) || uri.getUserInfo()!=null || uri.getPort()!=-1 || address.length()>1800)return;
        String host=uri.getHost();
        if(host==null || !host.equals(uri.getEncodedAuthority()))return;
        for(String d:new String[]{"boardsesh.com","kilterboard.io","kiltergrips.com","tensionboardapp2.com","tensionboardapp.com","tensionclimbing.com","moonboard.com","moonclimbing.com","boardlordz.com","kilterboardapp.com","play.google.com","strava.com"}){
            if(host.equals(d)||host.endsWith("."+d)){launch(new Intent(Intent.ACTION_VIEW,uri));return;}
        }
        Toast.makeText(this,"仅支持已知的攀岩板链接",Toast.LENGTH_SHORT).show();
    }
    private final class Bridge {
        @JavascriptInterface public void room(String req){
            runOnUiThread(()->{if(foreground&&req!=null)room.request(req);});
        }
        @JavascriptInterface public void lockQueue(String data){
            runOnUiThread(()->{if(web!=null&&data!=null&&data.length()<250000)queue.set(data);});
        }
        @JavascriptInterface public void stopLock(){runOnUiThread(()->queue.clear());}
        @JavascriptInterface public void photo(String mode){runOnUiThread(()->{if(foreground)picker.photo(mode);});}
        @JavascriptInterface public void readDoc(String target){
            runOnUiThread(()->{if(foreground&&"training".equals(target))picker.read();});
        }
        @JavascriptInterface public void saveDoc(String file,String type,String text){
            runOnUiThread(()->{if(foreground)picker.save(file,type,text,false);});
        }
        @JavascriptInterface public void shareDoc(String file,String type,String text){
            runOnUiThread(()->{if(foreground)picker.save(file,type,text,true);});
        }
        @JavascriptInterface public void video(String url){
            runOnUiThread(()->{if(foreground)VideoPage.show(MainActivity.this,url);});
        }
        @JavascriptInterface public void measure(){runOnUiThread(()->{if(foreground)meter.start();});}
        @JavascriptInterface public void cancelMeasure(){runOnUiThread(()->meter.stop());}
        @JavascriptInterface public void scan(){runOnUiThread(()->startScan(true));}
        @JavascriptInterface public void stop(){runOnUiThread(()->{wantScan=false;radio.stop();});}
        @JavascriptInterface public void connect(String id){runOnUiThread(()->{if(foreground && id!=null)radio.connect(id);});}
        @JavascriptInterface public void release(){runOnUiThread(()->radio.release());}
        @JavascriptInterface public int api(){return Build.VERSION.SDK_INT;}
        @JavascriptInterface public void catalog(String req){
            if(req!=null && req.length()<=4*1024*1024)catalog.request(req);
        }
        @JavascriptInterface public void light(String id,String brand,String payload){
            runOnUiThread(()->{if(foreground)radio.light(id,brand,payload);});
        }
        @JavascriptInterface public void settings(String type){runOnUiThread(()->{
            if("app".equals(type))launch(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
            else launch(new Intent("location".equals(type)?Settings.ACTION_LOCATION_SOURCE_SETTINGS:Settings.ACTION_BLUETOOTH_SETTINGS));
        });}
        @JavascriptInterface public void open(String url){runOnUiThread(()->{if(url!=null)browse(url);});}
    }
}
