package cn.climbingboard;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Read-only query for Boardsesh v1-gzip public SQLite exports (both storage shapes). */
final class SnapshotQuery {
    static final int PAGE = 30;
    private static final String GRADE = "coalesce(s.display_difficulty,s.difficulty_average,s.benchmark_difficulty)";
    final String sql;
    final String[] args;

    // SQLite in older Android releases does not provide JSON1. Delimit each integer
    // on both sides, so size 1 never matches 10 and removing 1 doesn't absorb 2.
    private static String array(String column) {
        return "trim(replace(" + column + ",' ',''),'[]')";
    }

    private static boolean fullMoon(int layout, int[] sets) {
        final int[] starts = {0,1,2,5,11,17,24,28,32};
        if (layout < 1 || layout >= starts.length-1) return false;
        for (int i=starts[layout]; i<starts[layout+1]; ++i) {
            boolean found=false;
            for (int s:sets) if (s==i) found=true;
            if (!found) return false;
        }
        return true;
    }

    SnapshotQuery(String board, int layout, int size, int[] sets, int angle,
                  String search, int offset, String sort, Integer minGrade, Integer maxGrade) {
        boolean moon="moonboard".equals(board);
        if ((!moon && !"kilter".equals(board) && !"tension".equals(board)) ||
            layout<=0 || size<=0 || (moon && size!=1) || sets.length==0 || sets.length>12 ||
            angle<0 || angle>70 || offset<0 || offset>2000000 ||
            (minGrade!=null && maxGrade!=null && minGrade>maxGrade)) {
            throw new IllegalArgumentException("请检查板型、角度和难度范围");
        }
        List<String> values = new ArrayList<>(Arrays.asList(
            Integer.toString(angle),board,Integer.toString(layout)));
        // A climb's own angle may be null or reflect its setter's preference.
        // Per-angle difficulty and ascent counts live in board_climb_stats.
        StringBuilder q=new StringBuilder(
            "SELECT c.uuid,c.name,c.setter_username,c.frames," + GRADE +
            ",s.quality_average,s.ascensionist_count " +
            "FROM board_climbs c INNER JOIN board_climb_stats s " +
            "ON s.board_type=c.board_type AND s.climb_uuid=c.uuid AND s.angle=? " +
            "WHERE c.board_type=? AND c.layout_id=? AND c.is_listed=1 " +
            "AND coalesce(c.is_hidden,0)=0 AND coalesce(c.is_draft,0)=0 " +
            "AND c.frames_count=1 AND length(c.frames) BETWEEN 4 AND 16384 " +
            "AND length(c.uuid) BETWEEN 1 AND 128 AND length(c.name) BETWEEN 1 AND 512 ");
        if (!moon) {
            q.append("AND instr(','||").append(array("c.compatible_size_ids")).append("||',',?)>0 ");
            values.add(","+size+",");
        }
        String needed = array("c.required_set_ids");
        String remaining = "(','||replace("+needed+",',',',,')||',')";
        for (int s:sets) {
            if (s<=0 || s>100000) throw new IllegalArgumentException("岩点组编号无效");
            remaining = "replace("+remaining+",?,'')";
            values.add(","+s+",");
        }
        // Imported MoonBoard climbs can lack set IDs until backfilled. Such rows
        // are usable only with the complete hold kit for the chosen layout.
        q.append("AND (").append(remaining).append("='' OR ").append(needed).append("=''");
        if (moon && fullMoon(layout,sets)) q.append(" OR c.required_set_ids IS NULL");
        q.append(") ");
        if (minGrade!=null) {
            q.append("AND round(").append(GRADE).append(")>=CAST(? AS INTEGER) ");
            values.add(minGrade.toString());
        }
        if (maxGrade!=null) {
            q.append("AND round(").append(GRADE).append(")<=CAST(? AS INTEGER) ");
            values.add(maxGrade.toString());
        }
        if (!search.trim().isEmpty()) {
            q.append("AND (instr(lower(c.name),lower(?))>0 OR instr(lower(c.setter_username),lower(?))>0) ");
            values.add(search.trim());
            values.add(search.trim());
        }
        q.append("ORDER BY ");
        if ("rating".equals(sort)) q.append("s.quality_average DESC,s.ascensionist_count DESC,");
        else if ("new".equals(sort)) q.append("coalesce(c.published_at,c.created_at) DESC,");
        else q.append("s.ascensionist_count DESC,s.quality_average DESC,");
        q.append("c.uuid LIMIT ").append(PAGE+1).append(" OFFSET ?");
        values.add(Integer.toString(offset));
        sql=q.toString();
        args=values.toArray(new String[0]);
    }
}
