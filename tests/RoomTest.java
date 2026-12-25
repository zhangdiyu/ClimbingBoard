package cn.climbingboard;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public class RoomTest {
    private static final String host = "192.168.10.1:41358", peer = "192.168.10.12";
    private static final List<String> events = new ArrayList<>();
    private static final LocalRoom.Session session = new LocalRoom.Session(events::add, "<html>guest</html>");
    private static long now(){return System.nanoTime()/1_000_000L;}
    private static void check(boolean condition) { if (!condition) throw new AssertionError(); }
    private static String call(String ip, String origin, String body) throws Exception {
        String req = (body == null ? "GET" : "POST") + " / HTTP/1.1\r\nHost: " + host + "\r\n";
        if(body != null) req += "Origin: http://" + origin + "\r\nX-Board-Room: 1\r\nContent-Length: "
                + body.getBytes(StandardCharsets.UTF_8).length + "\r\n\r\n" + body;
        else req += "\r\n";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        session.handle(new ByteArrayInputStream(req.getBytes(StandardCharsets.UTF_8)),out,ip,now());
        String response=out.toString("UTF-8");
        check(response.contains("Cache-Control: no-store") && response.contains("frame-ancestors 'none'"));
        return response.split("\r\n\r\n",2)[1];
    }
    private static String post(String body) throws Exception { return call(peer, host, body); }
    public static void main(String[] args) throws Exception {
        session.begin(host,now());
        String pin = events.get(0).split("[|]")[2];
        check(pin.matches("[0-9]{8}"));
        check(post(null).equals("<html>guest</html>"));
        check(call(peer,"other","join|"+pin+"|岩友").equals("denied"));
        check(post("join|bad|岩友").equals("pin"));
        check(post("join|"+pin+"|<b>").equals("name"));
        String[] joined = post("join|"+pin+"|岩友").split("[|]");
        check(joined[0].equals("ok"));
        String token=joined[1],poll="poll|"+token;
        check(events.get(1).equals("members|1:wait:岩友"));
        String state="{\"rev\":1,\"queue\":[]}";
        session.host("state:"+state);
        check(post(poll).equals("wait"));
        check(post("do|"+token+"|1|add|0").equals("wait"));
        session.host("allow:1");
        check(post(poll).equals(state));
        check(call("192.168.10.15",host,poll).equals("ended"));
        check(post("do|"+token+"|1|light|0").equals("invalid"));
        check(post("do|"+token+"|1|add|2").equals("sent"));
        check(events.get(3).equals("action|1|1|add|2"));
        check(post("do|"+token+"|1|add|2").equals("busy"));
        session.host("kick:1");
        check(post(poll).equals("ended"));
        String other=post("join|"+pin+"|小林").split("[|]")[1];
        check(post("join|"+pin+"|岩友").equals("busy"));
        session.live(now()+91_000L);
        check(post("poll|"+other).equals("ended"));
        String guest=post("join|"+pin+"|Alex").split("[|]")[1];
        session.host("allow:3");
        check(post("leave|"+guest).equals("ended"));
        check(post("poll|"+guest).equals("ended"));
        check(!session.live(now()+10_800_000L));
        session.finish();
        check(post("join|"+pin+"|Alex").equals("ended"));
        System.out.println("LAN HTTP, membership, expiry and queue policy OK");
        if (args.length>0 && args[0].equals("--loopback")) loopback();
    }
    private static void loopback() throws Exception {
        BlockingQueue<String> queue=new LinkedBlockingQueue<>();
        try(LocalRoom room=new LocalRoom(queue::add,InetAddress.getByName("127.0.0.1"))) {
            room.request("start:<html>guest</html>");
            String started=queue.poll(5,TimeUnit.SECONDS);
            check(started!=null && started.startsWith("started|"));
            URL url=new URL(started.split("[|]")[1]);
            HttpURLConnection connection=(HttpURLConnection)url.openConnection(Proxy.NO_PROXY);
            connection.setConnectTimeout(3000);
            connection.setReadTimeout(3000);
            try(BufferedReader in=new BufferedReader(new InputStreamReader(connection.getInputStream()))) {
                check("<html>guest</html>".equals(in.readLine()));
            } finally {connection.disconnect();}
            room.request("stop");
            check("closed|".equals(queue.poll(3,TimeUnit.SECONDS)));
            System.out.println("LAN listener loopback OK");
        }
    }
}
