package cn.climbingboard;

import android.app.Activity;
import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.graphics.*;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.*;
import android.util.Base64;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

/** Only grant specific random cache files, never expose private databases or user paths. */
public final class FileExchange extends ContentProvider {
    private static final String AUTH="cn.climbingboard.exchange";
    private static final int READ=121,SAVE=122,CAMERA=123,GALLERY=124;
    private static final int LIMIT=4*1024*1024;
    private static final String TCX="application/vnd.garmin.tcx+xml";
    private static File folder(Context c){return new File(c.getCacheDir(),"exchange");}
    private static File file(Context c,Uri uri) {
        String key=uri.getLastPathSegment();
        if(!AUTH.equals(uri.getAuthority())||uri.getPathSegments().size()!=1||key==null||
           !key.matches("[a-f0-9-]{36}\\.(jpg|tcx|json)"))throw new SecurityException();
        return new File(folder(c),key);
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri u){
        String n=file(getContext(),u).getName();
        return n.endsWith(".jpg")?"image/jpeg":n.endsWith(".tcx")?TCX:"application/json";
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        File f=file(getContext(),uri);
        if(!f.isFile()||(!"r".equals(mode)&&!f.getName().endsWith(".jpg")))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri,String[] columns,String s,String[] a,String sort){
        File f=file(getContext(),uri);
        if(columns==null)columns=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor c=new MatrixCursor(columns);
        MatrixCursor.RowBuilder row=c.newRow();
        for(String col:columns)row.add(OpenableColumns.DISPLAY_NAME.equals(col)?f.getName():
            OpenableColumns.SIZE.equals(col)?Long.valueOf(f.length()):null);
        return c;
    }
    @Override public Uri insert(Uri uri,ContentValues v){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}

    static final class Picker {
        final Activity host;
        final ContentResolver resolver;
        final ExecutorService work=Executors.newSingleThreadExecutor();
        Uri camera;
        Uri exportFile;
        void snapshot(android.os.Bundle b){
            if(camera!=null)b.putString("pendingCamera",camera.toString());
            if(exportFile!=null)b.putString("pendingExport",exportFile.toString());
        }
        void restore(android.os.Bundle b){
            if(b.containsKey("pendingCamera"))camera=Uri.parse(b.getString("pendingCamera"));
            if(b.containsKey("pendingExport"))exportFile=Uri.parse(b.getString("pendingExport"));
        }
        interface Events {void send(String function,String data);}
        final Events events;
        Picker(Activity host,Events sink){
            this.host=host;events=sink;resolver=host.getContentResolver();
            work.execute(()->{
                File[] old=folder(host).listFiles();
                if(old!=null)for(File f:old)if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
            });
        }
        private Uri cache(String extension) throws IOException{
            folder(host).mkdirs();
            Uri uri=new Uri.Builder().scheme("content").authority(AUTH).appendPath(UUID.randomUUID()+extension).build();
            if(!file(host,uri).createNewFile())throw new IOException();
            return uri;
        }
        void message(String s){host.runOnUiThread(()->Toast.makeText(host,s,Toast.LENGTH_LONG).show());}
        void read(){
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)
                .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"text/*","application/json","application/octet-stream","application/vnd.ms-excel"});
            start(i,READ);
        }
        void start(Intent i,int code){
            try{host.startActivityForResult(i,code);}
            catch(Exception e){if(code==SAVE&&exportFile!=null){file(host,exportFile).delete();exportFile=null;}if(code==CAMERA)discardCamera();message("没有可用的相机或文件选择器");}
        }
        private void discardCamera(){
            if(camera!=null){
                host.revokeUriPermission(camera,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                file(host,camera).delete();camera=null;
            }
        }
        void photo(String mode){
            if("camera".equals(mode)){
                try{
                    camera=cache(".jpg");
                    Intent capture=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,camera);
                    capture.setClipData(ClipData.newRawUri("wall",camera));
                    capture.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    start(capture,CAMERA);
                }catch(IOException e){message("无法准备照片，请检查空间");}
            }else start(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE),GALLERY);
        }
        void save(String filename,String mime,String text,boolean share){
            if(filename==null||!filename.matches("[a-zA-Z0-9_-]{1,80}\\.(tcx|json)")||text==null)return;
            final byte[] bytes=text.getBytes(StandardCharsets.UTF_8);
            if(bytes.length>LIMIT){message("文件超过 4 MB");return;}
            String type=filename.endsWith(".tcx")?TCX:"application/json";
            if(share){
                try{
                    Uri u=cache(filename.endsWith(".tcx")?".tcx":".json");
                    try(FileOutputStream out=new FileOutputStream(file(host,u))){out.write(bytes);}
                    Intent i=new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM,u)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    i.setClipData(ClipData.newRawUri(filename,u));
                    host.startActivity(Intent.createChooser(i,"分享训练文件"));
                }catch(Exception e){message("分享失败，请先导出到文件");}
            }else{
                try{
                    exportFile=cache(filename.endsWith(".tcx")?".tcx":".json");
                    try(FileOutputStream out=new FileOutputStream(file(host,exportFile))){out.write(bytes);}
                }catch(IOException e){message("无法准备训练文件，请检查空间");return;}
                start(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(type).putExtra(Intent.EXTRA_TITLE,filename),SAVE);
            }
        }
        private byte[] readBytes(Uri u,int limit) throws IOException {
            try(InputStream s=resolver.openInputStream(u);ByteArrayOutputStream out=new ByteArrayOutputStream()){
                if(s==null)throw new IOException();
                byte[] buf=new byte[16384];int n;
                while((n=s.read(buf))!=-1){
                    if(out.size()+n>limit)throw new IOException();
                    out.write(buf,0,n);
                }
                return out.toByteArray();
            }
        }
        private String scaled(Uri u) throws IOException {
            byte[] data=readBytes(u,24*1024*1024);
            BitmapFactory.Options opts=new BitmapFactory.Options();
            opts.inJustDecodeBounds=true;
            BitmapFactory.decodeByteArray(data,0,data.length,opts);
            int max=Math.max(opts.outWidth,opts.outHeight);
            if(max<=0||max>40000)throw new IOException();
            opts.inJustDecodeBounds=false;opts.inSampleSize=1;
            while(max/opts.inSampleSize>2400)opts.inSampleSize*=2;
            Bitmap image=BitmapFactory.decodeByteArray(data,0,data.length,opts);
            if(image==null)throw new IOException();
            Matrix m=new Matrix();
            int ori=1;
            try{ori=new ExifInterface(new ByteArrayInputStream(data)).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);}
            catch(IOException ignored){}
            if(ori==2||ori==4||ori==5||ori==7)m.postScale(-1,1);
            if(ori==3||ori==4)m.postRotate(180);
            if(ori==5||ori==8)m.postRotate(-90);
            if(ori==6||ori==7)m.postRotate(90);
            float scale=Math.min(1f,1440f/Math.max(image.getWidth(),image.getHeight()));
            m.postScale(scale,scale);
            Bitmap norm=Bitmap.createBitmap(image,0,0,image.getWidth(),image.getHeight(),m,true);
            ByteArrayOutputStream buf=new ByteArrayOutputStream();
            if(!norm.compress(Bitmap.CompressFormat.JPEG,84,buf))throw new IOException();
            if(norm!=image)image.recycle();norm.recycle();
            return "data:image/jpeg;base64,"+Base64.encodeToString(buf.toByteArray(),Base64.NO_WRAP);
        }
        void result(int req,int status,Intent i){
            if(req<READ||req>GALLERY)return;
            final Uri u=req==CAMERA?camera:i==null?null:i.getData();
            final Uri pending=exportFile;exportFile=null;
            if(status!=Activity.RESULT_OK||u==null||!"content".equals(u.getScheme())){
                if(req==CAMERA)discardCamera();
                if(req==SAVE&&pending!=null)file(host,pending).delete();
                if(status==Activity.RESULT_OK)message("文件不可用，请重试");
                return;
            }
            work.execute(()->{
                try{
                    if(req==READ){
                        String name="history";
                        try(Cursor c=resolver.query(u,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
                            if(c!=null&&c.moveToFirst())name=c.getString(0);
                        }catch(Exception ignored){}
                        org.json.JSONObject doc=new org.json.JSONObject().put("name",name)
                            .put("text",new String(readBytes(u,LIMIT),StandardCharsets.UTF_8));
                        events.send("trainingFile",doc.toString());
                    }else if(req==SAVE){
                        if(pending==null)throw new IOException();
                        try(InputStream src=new FileInputStream(file(host,pending));OutputStream out=resolver.openOutputStream(u,"wt")){
                            if(out==null)throw new IOException();
                            byte[] buf=new byte[16384];int n;
                            while((n=src.read(buf))!=-1)out.write(buf,0,n);
                        }finally{file(host,pending).delete();}
                        message("已保存训练文件");
                    }else events.send("wallPhoto",scaled(u));
                }catch(Exception e){
                    message(req>=CAMERA?"无法读取照片，请选择 24 MB 内的图片":"文件读写失败，请检查文件和空间（最大 4 MB）");
                }finally{if(req==CAMERA&&u.equals(camera))discardCamera();}
            });
        }
        void close(){work.shutdown();}
    }
}
