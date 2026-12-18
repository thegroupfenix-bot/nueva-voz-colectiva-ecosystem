<?php
if (!isset($user,$member,$brand,$action,$db)) {http_response_code(404);exit;}
if (!$member || !in_array($action,['panel','mision','pausarMeta','avisoInterno','verAviso','introduccion'],true)) return null;
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS goals(id INTEGER PRIMARY KEY,brand TEXT,title TEXT,metric TEXT,target INTEGER,points INTEGER,start TEXT,end TEXT,activity INTEGER,enabled INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS earned(goal INTEGER REFERENCES goals(id),user TEXT REFERENCES users(id) ON DELETE CASCADE,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(goal,user));
CREATE TABLE IF NOT EXISTS orientation(user TEXT REFERENCES users(id) ON DELETE CASCADE,brand TEXT,PRIMARY KEY(user,brand));
CREATE TABLE IF NOT EXISTS bulletins(id INTEGER PRIMARY KEY,brand TEXT,body TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS bulletin_seen(user TEXT REFERENCES users(id) ON DELETE CASCADE,notice INTEGER REFERENCES bulletins(id),PRIMARY KEY(user,notice));
SQL);
$goalMetrics=['Programas','Lecturas','Formación','Jornadas','Propuestas','Horas','Cultura','Ambiente'];
$today=gmdate('Y-m-d',time()-18000);
if ($action==='introduccion') {
    queryDb('INSERT OR IGNORE INTO orientation VALUES(?,?)',[$id,$brand]);
    respond(['ok'=>true]);
}
if ($action==='verAviso') {
    queryDb('INSERT OR IGNORE INTO bulletin_seen SELECT ?,id FROM bulletins WHERE brand=? AND id=?',[$id,$brand,field('aviso')]);
    respond(['ok'=>true]);
}
if ($action!=='panel') {
    if (!$global) fail('Sin permiso.',403);
    $db->beginTransaction();
    if ($action==='mision') {
        $metric=choice('criterio',$goalMetrics);
        $start=field('inicio');$end=field('fin');
        foreach ([$start,$end] as $day) if (!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day) || gmdate('Y-m-d',strtotime($day.' UTC')?:0)!==$day) fail('Fecha incorrecta.');
        if ($start>$end || $end<$today) fail('Revisa la vigencia de la misión.');
        $points=field('puntos',4);$target=field('meta',4);
        if (!ctype_digit($points)||!ctype_digit($target)||$points<1||$target<1) fail('Usa cantidades enteras positivas.');
        $aid=null;
        if (in_array($metric,['Cultura','Ambiente'],true)) {
            $aid=field('actividad');
            if (!queryDb('SELECT 1 FROM activities WHERE brand=? AND id=? AND day BETWEEN ? AND ?',[$brand,$aid,$start,$end])->fetchColumn()) fail('Selecciona una jornada de este programa dentro del periodo.');
        }
        if (($aid || $metric==='Programas') && (int)$target!==1) fail('Esta misión admite una sola acción.');
        queryDb('INSERT INTO goals(brand,title,metric,target,points,start,end,activity) VALUES(?,?,?,?,?,?,?,?)',[$brand,field('titulo'),$metric,$target,$points,$start,$end,$aid]);
        $ref=$db->lastInsertId();
    } elseif ($action==='pausarMeta') {
        $ref=field('meta');
        if(!queryDb('UPDATE goals SET enabled=1-enabled WHERE brand=? AND id=?',[$brand,$ref])->rowCount())fail('Misión no disponible.');
    } else {
        queryDb('INSERT INTO bulletins(brand,body) VALUES(?,?)',[$brand,field('detalle',500)]);
        $ref=$db->lastInsertId();
    }
    queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$brand.'/'.$ref]);
    $db->commit();
    respond(['ok'=>true]);
}
$existsTable=fn($name)=>queryDb("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",[$name])->fetchColumn();
$score=['Programas'=>(int)queryDb('SELECT count(*) FROM orientation WHERE user=? AND brand=?',[$id,$brand])->fetchColumn()];
$score['Lecturas']=$existsTable('readings')?(int)queryDb('SELECT count(*) FROM readings r JOIN activities a ON a.id=r.activity WHERE r.user=? AND a.brand=?',[$id,$brand])->fetchColumn():0;
$score['Propuestas']=$existsTable('initiatives')?(int)queryDb("SELECT count(*) FROM initiatives WHERE author=? AND brand=? AND state='visible' AND kind='Propuesta'",[$id,$brand])->fetchColumn():0;
$goalsList=[];$totalPoints=0;$newAwards=[];
foreach(queryDb('SELECT g.*,e.created FROM goals g LEFT JOIN earned e ON e.goal=g.id AND e.user=? WHERE g.brand=? ORDER BY g.id DESC',[$id,$brand])->fetchAll() as $g) {
    $available=$g['enabled'] && $today>=$g['start'] && $today<=$g['end'];
    if (!$global && !$available && !$g['created']) continue;
    $current=$score[$g['metric']]??null;
    if ($current===null) {
        $params=[$id,$brand,$g['start'],$g['end']];
        $where=' FROM attendance t JOIN activities a ON t.activity=a.id WHERE t.user=? AND a.brand=? AND a.day BETWEEN ? AND ? AND t.hours>0';
        if ($g['activity']) {$where.=' AND a.id=?';$params[]=$g['activity'];}
        if ($g['metric']==='Formación') $where.=" AND a.kind='Formación'";
        $current=(int)queryDb('SELECT '.($g['metric']==='Horas'?'sum(t.hours)':'count(*)').$where,$params)->fetchColumn();
    }
    if ($available && !$g['created'] && $current>=$g['target']) {
        if (queryDb('INSERT OR IGNORE INTO earned(goal,user) VALUES(?,?)',[$g['id'],$id])->rowCount()) $newAwards[]=$g['title'];
        $g['created']=$today;
    }
    if ($g['created']) $totalPoints+=$g['points'];
    $goalsList[]=$g+['current'=>$current,'available'=>$available];
}
$news=queryDb('SELECT b.id,b.body FROM bulletins b LEFT JOIN bulletin_seen s ON s.notice=b.id AND s.user=? WHERE b.brand=? AND s.notice IS NULL ORDER BY b.id DESC LIMIT 20',[$id,$brand])->fetchAll();
return ['metrics'=>$goalMetrics,'items'=>$goalsList,'points'=>$totalPoints,'won'=>$newAwards,'news'=>$news,'orientation'=>$score['Programas']];
