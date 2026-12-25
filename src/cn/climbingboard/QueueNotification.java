package cn.climbingboard;

import android.app.*;
import android.os.Build;
import android.content.*;
import android.content.pm.PackageManager;
import org.json.*;

/** Queue selection only. No connection to BoardRadio, no background service. */
final class QueueNotification {
    private static final String CHANNEL="session.queue";
    private static final int ID=4630;
    private final Activity host;
    private final NotificationManager manager;
    private final Sink callback;
    interface Sink {void selected(String id);}
    private JSONArray rows;
    private int at;
    private boolean asking=false;
    private static final String ACTION="cn.climbingboard.CHANGE_QUEUE";
    private final BroadcastReceiver receiver=new BroadcastReceiver(){
        @Override public void onReceive(Context c,Intent i){
            if(rows==null||!ACTION.equals(i.getAction()))return;
            int step=i.getIntExtra("step",0);
            if(step==0){clear();callback.selected("");return;}
            if(step!=1&&step!=-1)return;
            at=(at+step+rows.length())%rows.length();
            String id=rows.optJSONObject(at).optString("id");
            if(show())callback.selected(id);
        }
    };
    QueueNotification(Activity activity,Sink sink){
        host=activity;callback=sink;
        manager=host.getSystemService(NotificationManager.class);
        IntentFilter filter=new IntentFilter(ACTION);
        if(Build.VERSION.SDK_INT>=33)host.registerReceiver(receiver,filter,Context.RECEIVER_NOT_EXPORTED);
        else host.registerReceiver(receiver,filter,"cn.climbingboard.permission.QUEUE",null);
        clear();
    }
    void set(String json){
        try{
            JSONObject o=new JSONObject(json);
            JSONArray r=o.getJSONArray("items");int index=o.getInt("index");
            if(r.length()<1||r.length()>120||index<0||index>=r.length())throw new JSONException("size");
            for(int j=0;j<r.length();j++)r.getJSONObject(j).getString("id");
            rows=r;at=index;
            if(Build.VERSION.SDK_INT>=33&&host.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                if(!asking){asking=true;host.requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},96);}
            }else show();
        }catch(Exception e){clear();callback.selected("");}
    }
    void permission(){asking=false;if(rows!=null)show();}
    private PendingIntent intent(int step){
        Intent i=new Intent(ACTION).setPackage(host.getPackageName()).putExtra("step",step);
        return PendingIntent.getBroadcast(host,ID+step,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    private boolean show(){
        try{
            NotificationChannel channel=new NotificationChannel(CHANNEL,"锁屏切线",NotificationManager.IMPORTANCE_DEFAULT);
            channel.setSound(null,null);channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(channel);
            if(!manager.areNotificationsEnabled()||manager.getNotificationChannel(CHANNEL).getImportance()==0)throw new IllegalStateException();
            JSONObject r=rows.optJSONObject(at);
            Intent go=new Intent(host,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent open=PendingIntent.getActivity(host,ID,go,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n=new Notification.Builder(host,CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play).setContentIntent(open)
                .setContentTitle((at+1)+" / "+rows.length()+"   "+r.optString("name")+" · "+r.optString("grade"))
                .setContentText("待爬队列 · 解锁后确认点灯").setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false)
                .addAction(new Notification.Action.Builder(null,"上一条",intent(-1)).build())
                .addAction(new Notification.Action.Builder(null,"下一条",intent(1)).build())
                .addAction(new Notification.Action.Builder(null,"结束",intent(0)).build())
                .setDeleteIntent(intent(0)).setTimeoutAfter(10800000).build();
            manager.notify(ID,n);
            return true;
        }catch(RuntimeException e){clear();callback.selected("");return false;}
    }
    void clear(){manager.cancel(ID);rows=null;}
    void close(){host.unregisterReceiver(receiver);clear();}
}
