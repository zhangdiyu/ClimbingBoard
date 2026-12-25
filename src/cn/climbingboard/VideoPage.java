package cn.climbingboard;

import android.app.*;
import android.graphics.Color;
import android.net.Uri;
import android.webkit.*;
import android.view.*;
import android.widget.*;

/** Disposable viewer separate from the offline app. Never attach a Board bridge here. */
final class VideoPage {
    static boolean allowed(Uri u){
        if(u==null||!"https".equals(u.getScheme())||u.getUserInfo()!=null||u.getPort()!=-1)return false;
        String host=u.getHost();
        if(host==null||!host.equals(u.getEncodedAuthority()))return false;
        for(String domain:new String[]{"boardsesh.com","instagram.com","bilibili.com","b23.tv","youtube.com","youtu.be"})
            if(host.equals(domain)||host.endsWith("."+domain))return true;
        return false;
    }
    static void show(Activity host,String url){
        if(url==null||url.length()>1800||!allowed(Uri.parse(url)))return;
        Dialog d=new Dialog(host,android.R.style.Theme_DeviceDefault_Light_NoActionBar);
        LinearLayout panel=new LinearLayout(host);
        panel.setOrientation(LinearLayout.VERTICAL);
        LinearLayout header=new LinearLayout(host);
        TextView title=new TextView(host);title.setTextColor(Color.DKGRAY);
        Button back=new Button(host);back.setText("后退");
        Button close=new Button(host);close.setText("返回岩见");
        header.addView(back);
        header.addView(title,new LinearLayout.LayoutParams(0,-2,1));
        header.addView(close);panel.addView(header);
        WebView viewer=new WebView(host);
        panel.addView(viewer,new LinearLayout.LayoutParams(-1,0,1));
        WebSettings s=viewer.getSettings();
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        viewer.setWebChromeClient(new WebChromeClient());
        viewer.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                return !allowed(r.getUrl());
            }
            @Override public void onPageStarted(WebView v,String link,android.graphics.Bitmap icon){
                Uri uri=Uri.parse(link);
                if(!allowed(uri)){v.stopLoading();return;}
                title.setText(uri.getHost());
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame())title.setText("网页暂不可用");
            }
        });
        close.setOnClickListener(v->d.dismiss());
        back.setOnClickListener(v->{if(viewer.canGoBack())viewer.goBack();else d.dismiss();});
        d.setOnDismissListener(x->{panel.removeView(viewer);viewer.stopLoading();viewer.destroy();});
        d.setContentView(panel);d.show();viewer.loadUrl(url);
    }
}
