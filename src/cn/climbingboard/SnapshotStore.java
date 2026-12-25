package cn.climbingboard;

import android.app.Activity;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteException;
import android.os.CancellationSignal;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.zip.GZIPInputStream;

/**
 * User-initiated, per-layout offline catalog. No accounts, cookies or hosted queries.
 * Manifest and table contract:
 * https://github.com/boardsesh/boardsesh/blob/main/docs/data/board-snapshots-dataset.md
 */
final class SnapshotStore {
    interface Sink { void event(String json); }

    private static final String BASE="https://snapshots.boardsesh.com/board-snapshots/v1-gzip/";
    private static final long MIB=1024L*1024, MAX_FILE=1024*MIB;
    private final android.content.res.AssetManager assets;
    private final File root;
    private final Sink sink;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile Job current;
    private volatile boolean closed;
    private Future<?> pending;

    SnapshotStore(Activity a, Sink sink) {
        this.assets=a.getAssets();
        this.root=new File(a.getNoBackupFilesDir(),"boardsesh-v1");
        this.sink=sink;
    }

    synchronized void request(String json) {
        if (closed) return;
        Job prior=current;
        Job next=new Job(json,prior);
        current=next;
        if (pending!=null) pending.cancel(true);
        if (prior!=null) prior.stop();
        pending=worker.submit(next);
    }

    synchronized void close() {
        closed=true;
        if (current!=null) current.stop();
        current=null;
        worker.shutdownNow();
    }

    private static final class Problem extends IOException {
        Problem(String message) { super(message); }
    }
    private static final class Counter extends FilterInputStream {
        long bytes;
        Counter(InputStream stream) { super(stream); }
        @Override public int read() throws IOException {
            int n=super.read();
            if (n>=0) ++bytes;
            return n;
        }
        @Override public int read(byte[] b,int off,int len) throws IOException {
            int n=super.read(b,off,len);
            if (n>0) bytes+=n;
            return n;
        }
    }
    private static InputStream decoded(BufferedInputStream raw) throws IOException {
        raw.mark(2);
        boolean gz=raw.read()==0x1f && raw.read()==0x8b;
        raw.reset();
        return gz ? new GZIPInputStream(raw,65536) : raw;
    }
    private static SQLiteDatabase open(File f) {
        return SQLiteDatabase.openDatabase(f.getAbsolutePath(),null,
            SQLiteDatabase.OPEN_READONLY|SQLiteDatabase.NO_LOCALIZED_COLLATORS,db->{});
    }

    private final class Job implements Runnable {
        final String text;
        final CancellationSignal cancelled=new CancellationSignal();
        volatile HttpURLConnection http;
        volatile String board;
        volatile int layout;
        long requestId;
        String op;
        File local;
        int last=-1;
        long built;
        JSONArray included;
        JSONObject baseEntry;
        int index=-1, updated, currentCount;
        final JSONArray failures=new JSONArray();
        String batchPrefix="";
        int cachedCount() {
            File[] files=root.listFiles((dir,name)->name.endsWith(".db"));
            java.util.Set<String> keys=new java.util.HashSet<>();
            if(files!=null) for(File f:files){
                int i=f.getName().lastIndexOf('-');
                if(i>0 && f.length()>0)keys.add(f.getName().substring(0,i));
            }
            return keys.size();
        }
        Job(String text, Job previous) {
            this.text=text;
            if (previous!=null) { this.board=previous.board; this.layout=previous.layout; }
        }
        void stop() {
            cancelled.cancel();
            HttpURLConnection h=http;
            if (h!=null) {
                // Avoid blocking the WebView bridge or Activity.onDestroy on a socket.
                new Thread(h::disconnect,"snapshot-cancel").start();
            }
        }
        boolean active() { return !closed && current==this && !cancelled.isCanceled(); }
        void check() throws IOException {
            if (!active() || Thread.currentThread().isInterrupted()) throw new IOException("cancelled");
        }
        void notifyResult(String type,String message,int progress,JSONArray rows,boolean more) {
            if (!active()) return;
            try {
                boolean ready=local!=null && local.isFile();
                JSONObject o=new JSONObject().put("type",type).put("requestId",requestId)
                    .put("ready",ready).put("progress",progress)
                    .put("builtAt",ready ? Instant.ofEpochMilli(built).toString() : "");
                if (!"progress".equals(type)){
                    o.put("bundled",baseEntry!=null).put("builtInDate",baseEntry==null?"":baseEntry.optString("builtAt"))
                     .put("totalCount",included==null?0:included.length()).put("installedCount",cachedCount())
                     .put("updatedCount",updated).put("unchangedCount",currentCount)
                     .put("failedCount",failures.length()).put("failures",failures);
                }
                if (!message.isEmpty()) o.put("message",message);
                if (rows!=null) o.put("rows",rows).put("more",more);
                if (active()) sink.event(o.toString());
            } catch (JSONException ignored) { }
        }
        void progress(int value,String msg) {
            if (last==value) return;
            last=value;
            notifyResult("progress",batchPrefix+msg,index<0?value:(index*100+value)/included.length(),null,false);
        }
        void fail(String message) { notifyResult("error",message,0,null,false); }

        @Override public void run() {
            try {
                check();
                JSONObject req=new JSONObject(text);
                requestId=req.optLong("requestId",0);
                op=req.getString("op");
                if (!"cancel".equals(op) || req.has("brand")) {
                    board=req.getString("brand");
                    if ("moon".equals(board)) board="moonboard";
                    layout=req.getInt("layoutId");
                }
                if ("cancel".equals(op) && (layout<=0 || board==null)) {
                    notifyResult("status","已取消",0,null,false);
                    return;
                }
                if (!("kilter".equals(board)||"tension".equals(board)||"moonboard".equals(board)) ||
                    layout<1 || layout>10000) throw new Problem("未知的训练板布局");
                if (!root.isDirectory() && !root.mkdirs() && !root.isDirectory()) {
                    throw new Problem("无法创建本机线路目录");
                }
                locate();
                included=readBundled();
                baseEntry=select(included);
                switch (op) {
                    case "status":
                        restore();
                        notifyResult("status","",local==null?0:100,null,false); break;
                    case "cancel": notifyResult("status","已取消",0,null,false); break;
                    case "sync":
                        progress(0,"正在检查线路包");
                        boolean changed=upgrade(manifest(),baseEntry);
                        restore();
                        notifyResult("status",changed?"线路已更新":"本机线路已是最新",100,null,false);
                        break;
                    case "syncAll": syncAll(); break;
                    case "list": list(req); break;
                    case "delete":
                        for (File f:versions()) { check(); Files.deleteIfExists(f.toPath()); }
                        local=null;
                        notifyResult("status","已移除本机线路包，保留训练记录",0,null,false);
                        break;
                    default: throw new Problem("不支持此线路操作");
                }
            } catch (Problem e) { fail(e.getMessage()); }
              catch (SocketTimeoutException e) { fail("下载超时，请检查网络后重试"); }
              catch (SQLiteException e) { fail("无法读取线路库，请重新下载或检查版本"); }
              catch (JSONException | IllegalArgumentException e) { fail("请核对布局和筛选条件，或检查线路包版本"); }
              catch (java.net.UnknownHostException e) { fail("无法解析线路库域名，请检查网络和 DNS"); }
              catch (javax.net.ssl.SSLException e) { fail("无法验证线路库 HTTPS 连接，请检查网络和系统时间"); }
              catch (java.net.ConnectException e) { fail("未能连接线路库服务器，请检查网络后重试"); }
              catch (java.util.zip.ZipException e) { fail("线路包解压失败，请重新下载"); }
              catch (IOException e) {
                  String phase=http==null && last<1?"读取目录":last>=97?"保存线路包":"下载线路包";
                  fail(phase+"失败，请检查网络和可用空间（"+e.getClass().getSimpleName()+"）");
              }
              catch (RuntimeException e) { fail("未能完成操作，请稍后重试"); }
        }

        String prefix() { return board+"-"+layout+"-"; }
        File[] versions() throws IOException {
            String first=prefix();
            File[] files=root.listFiles((dir,n)->n.startsWith(first) && n.substring(first.length()).matches("[0-9]{13}\\.db"));
            if (files==null) throw new Problem("无法读取本机线路目录");
            return files;
        }
        void locate() throws IOException {
            local=null; built=0;
            String first=prefix();
            // A force-stop can interrupt streaming before finally runs. Only
            // collect this layout's abandoned files, never another active job.
            long cutoff=System.currentTimeMillis()-24L*60*60*1000;
            File[] leftovers=root.listFiles((dir,name)->name.startsWith(first) && name.endsWith(".part"));
            if (leftovers!=null) for (File f:leftovers) {
                if (f.lastModified()<cutoff) f.delete();
            }
            for (File f:versions()) {
                long at=Long.parseLong(f.getName().substring(first.length(),first.length()+13));
                if (at>built && f.length()>0) { local=f; built=at; }
            }
        }

        HttpURLConnection connect(String address) throws IOException {
            check();
            URL url=new URL(address);
            if (!address.startsWith(BASE) || !"https".equals(url.getProtocol()) ||
                !"snapshots.boardsesh.com".equals(url.getHost()) || url.getUserInfo()!=null ||
                url.getPort()!=-1 || url.getQuery()!=null || url.getRef()!=null ||
                url.getPath().contains("..")) throw new Problem("线路包地址与公开目录不符");
            HttpURLConnection h=(HttpURLConnection)url.openConnection();
            http=h;
            h.setInstanceFollowRedirects(false);
            h.setUseCaches(false);
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            // Explicit encoding lets us count compressed bytes before decoding.
            h.setRequestProperty("Accept-Encoding","gzip");
            h.setRequestProperty("User-Agent","ClimbingBoard-Android/0.3");
            try {
                check();
                int code=h.getResponseCode();
                if (code!=200) throw new Problem("线路目录暂不可用（HTTP "+code+"），请稍后重试");
                return h;
            } catch (IOException | RuntimeException e) {
                h.disconnect();
                http=null;
                throw e;
            }
        }
        JSONArray manifest() throws IOException, JSONException {
            HttpURLConnection h=connect(BASE+"manifest.json");
            ByteArrayOutputStream buf=new ByteArrayOutputStream();
            try (BufferedInputStream raw=new BufferedInputStream(h.getInputStream());
                 InputStream in=decoded(raw)) {
                byte[] chunk=new byte[16384];
                int n;
                while ((n=in.read(chunk))!=-1) {
                    check();
                    if (buf.size()+n>4*MIB) throw new Problem("线路目录体积异常");
                    buf.write(chunk,0,n);
                }
            } finally { if(h!=null)h.disconnect(); http=null; }
            JSONObject m=new JSONObject(new String(buf.toByteArray(),StandardCharsets.UTF_8));
            if (m.optInt("formatVersion")!=2) throw new Problem("线路目录已升级，请更新应用");
            return m.getJSONArray("entries");
        }
        JSONArray readBundled() throws IOException,JSONException {
            try(InputStream in=assets.open("catalog/manifest.json");
                ByteArrayOutputStream out=new ByteArrayOutputStream()) {
                byte[] buf=new byte[8192];
                for(int n;(n=in.read(buf))!=-1;)out.write(buf,0,n);
                JSONObject manifest=new JSONObject(out.toString("UTF-8"));
                JSONArray entries=manifest.getJSONArray("entries");
                if(manifest.getInt("formatVersion")!=2||entries.length()!=11)
                    throw new Problem("内置线路目录不完整");
                return entries;
            }
        }
        JSONObject select(JSONArray entries) throws IOException,JSONException {
            for (int i=0;i<entries.length();i++) {
                JSONObject e=entries.getJSONObject(i);
                if (board.equals(e.optString("boardType")) && layout==e.optInt("layoutId")) {
                    if (e.optInt("privacyVersion")!=1) throw new Problem("暂不支持这个线路包版本");
                    return e;
                }
            }
            throw new Problem("暂时没有这个布局的公开线路包");
        }
        long stamp(JSONObject e) throws JSONException, IOException {
            long t=Instant.parse(e.getString("builtAt")).toEpochMilli();
            if(t<1000000000000L||t>9999999999999L)throw new Problem("不支持的快照时间");
            return t;
        }
        void restore() throws IOException,JSONException {
            long at=stamp(baseEntry);
            if(local!=null && (built>at || (built==at && local.length()==baseEntry.getLong("uncompressedBytes"))))return;
            install(baseEntry,true);
        }
        boolean upgrade(JSONArray remote,JSONObject original) throws IOException,JSONException {
            JSONObject candidate=select(remote);
            long t=stamp(candidate);
            if(t<=stamp(original)||t<=built)return false;
            install(candidate,false);
            return true;
        }
        void syncAll() throws IOException,JSONException {
            progress(0,"正在获取公开线路目录");
            JSONArray remote=manifest();
            String activeName=board;
            int activeLayout=layout;
            try{
                for(index=0;index<included.length();index++) {
                    check();
                    JSONObject entry=included.getJSONObject(index);
                    board=entry.getString("boardType");
                    layout=entry.getInt("layoutId");
                    batchPrefix=(index+1)+"/"+included.length()+" · "+board+" "+layout+" · ";
                    last=-1;
                    progress(0,"核对版本");
                    try {
                        locate();
                        if(upgrade(remote,entry))updated++;
                        else currentCount++;
                    } catch(IOException|JSONException|RuntimeException ex){
                        check();
                        failures.put(board+" "+layout+" · "+(ex instanceof Problem?ex.getMessage():"更新未完成，保留原包"));
                    }
                }
            } finally {
                index=-1;
                batchPrefix="";
                board=activeName; layout=activeLayout;
                locate();
            }
            check();
            restore();
            notifyResult("status","更新 "+updated+" 个，已是最新 "+currentCount+" 个，失败 "+failures.length()+" 个",100,null,false);
        }
        void install(JSONObject entry,boolean embedded) throws IOException,JSONException {
            long time=stamp(entry);
            long size=entry.getLong(embedded?"assetBytes":"bytes"),decodedSize=entry.getLong("uncompressedBytes");
            if(size<1||size>512*MIB||decodedSize<1||decodedSize>MAX_FILE) throw new Problem("线路包尺寸异常");
            long freeNeeded=decodedSize>0 ? decodedSize : Math.min(MAX_FILE,size*4);
            if (root.getUsableSpace()<freeNeeded+16*MIB) {
                throw new Problem("剩余空间不足，请预留至少 "+(freeNeeded/MIB+17)+" MB");
            }
            check();
            File tmp=File.createTempFile(prefix(),".part",root);
            try {
                String asset=embedded?entry.getString("asset"):null;
                if(embedded&&!asset.equals(board+"-"+layout+".sqlite.gz"))throw new Problem("内置文件名无效");
                download(embedded?asset:entry.getString("url"),size,decodedSize,tmp,embedded);
                progress(97,"正在校验线路库");
                verify(tmp);
                check();
                File target=new File(root,prefix()+time+".db");
                Files.move(tmp.toPath(),target.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
                local=target;
                built=time;
                // Keep the previous usable library until the new one is verified and committed.
                for (File f:versions()) if (!f.equals(target)) {
                    long old=Long.parseLong(f.getName().substring(prefix().length(),prefix().length()+13));
                    if (old<time) f.delete();
                }

            } finally { tmp.delete(); }
        }
        void download(String address,long size,long decodedSize,File tmp,boolean embedded) throws IOException {
            HttpURLConnection h=embedded?null:connect(address);
            try (Counter count=new Counter(embedded?assets.open("catalog/"+address):h.getInputStream());
                 BufferedInputStream raw=new BufferedInputStream(count,65536);
                 InputStream in=decoded(raw);
                 FileOutputStream file=new FileOutputStream(tmp);
                 BufferedOutputStream out=new BufferedOutputStream(file,65536)) {
                byte[] chunk=new byte[65536];
                long written=0;
                int n;
                while ((n=in.read(chunk))!=-1) {
                    check();
                    written+=n;
                    if (written>MAX_FILE || (decodedSize>0 && written>decodedSize))
                        throw new Problem("线路包体积与目录不符");
                    out.write(chunk,0,n);
                    int percent=(int)Math.min(96,1+count.bytes*95/size);
                    if (percent!=last) progress(percent,(embedded?"首次展开内置包 · ":"正在下载线路包 · ")+Math.max(1,(size+MIB-1)/MIB)+" MB");
                }
                out.flush();
                file.getFD().sync();
                if ((count.bytes!=size && !(decodedSize>0 && count.bytes==decodedSize && count.bytes==written)) ||
                    (decodedSize>0 && decodedSize!=written))
                    throw new Problem("下载不完整，请重新下载");
            } finally { if(h!=null)h.disconnect(); http=null; }
        }
        void verify(File f) throws IOException {
            check();
            try (SQLiteDatabase db=open(f)) {
                try (Cursor c=db.rawQuery("PRAGMA quick_check(1)",null,cancelled)) {
                    if (!c.moveToFirst() || !"ok".equals(c.getString(0))) throw new Problem("线路包校验失败");
                }
                try (Cursor c=db.rawQuery(
                    "SELECT c.uuid,c.name,c.setter_username,c.frames,c.frames_count,c.required_set_ids,"+
                    "c.compatible_size_ids,c.is_listed,c.is_draft,c.is_hidden,c.published_at,c.created_at,"+
                    "s.display_difficulty,s.difficulty_average,s.benchmark_difficulty,s.ascensionist_count,s.quality_average "+
                    "FROM board_climbs c JOIN board_climb_stats s ON c.uuid=s.climb_uuid AND s.board_type=c.board_type "+
                    "WHERE c.board_type=? AND c.layout_id=? LIMIT 1",new String[]{board,Integer.toString(layout)},cancelled)) {
                    if (!c.moveToFirst()) throw new Problem("这个布局暂时没有可用的线路数据");
                }
            }
        }

        int[] holdIds(JSONObject req,String key) throws JSONException {
            JSONArray a=req.optJSONArray(key);
            if(a==null)return new int[0];
            int[] result=new int[a.length()];
            for(int i=0;i<result.length;i++)result[i]=a.getInt(i);
            return result;
        }

        void list(JSONObject req) throws IOException,JSONException {
            if (local==null) throw new Problem("请先下载此布局的线路包");
            JSONArray arr=req.getJSONArray("sets");
            if (arr.length()>12) throw new Problem("岩点组数量异常");
            int[] sets=new int[arr.length()];
            for (int i=0;i<sets.length;i++) sets[i]=arr.getInt(i);
            JSONArray log=req.optJSONArray("historyIds");
            String[] ids=new String[log==null?0:log.length()];
            for(int i=0;i<ids.length;i++)ids[i]=log.getString(i);
            SnapshotQuery query=new SnapshotQuery(board,layout,req.getInt("sizeId"),sets,req.getInt("angle"),
                req.optString("q",""),req.optInt("offset",0),req.optString("sort","popular"),
                req.isNull("minGrade")?null:req.getInt("minGrade"),req.isNull("maxGrade")?null:req.getInt("maxGrade"),
                holdIds(req,"include"),holdIds(req,"exclude"),holdIds(req,"area"),
                req.optBoolean("inside"),req.optString("state",""),ids);
            JSONArray rows=new JSONArray();
            boolean more=false;
            check();
            try (SQLiteDatabase db=open(local); Cursor c=db.rawQuery(query.sql,query.args,cancelled)) {
                while (c.moveToNext()) {
                    check();
                    if (rows.length()==SnapshotQuery.PAGE) { more=true; break; }
                    rows.put(new JSONObject().put("id",c.getString(0)).put("name",c.getString(1))
                        .put("setter",c.isNull(2)?"":c.getString(2)).put("frames",c.getString(3))
                        .put("grade",c.isNull(4)?JSONObject.NULL:c.getDouble(4))
                        .put("rating",c.isNull(5)?0:c.getDouble(5)).put("ascents",c.getLong(6)));
                }
            }
            notifyResult("list","",100,rows,more);
        }
    }
}
