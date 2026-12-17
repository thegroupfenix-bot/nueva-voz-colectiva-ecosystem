<?php
if (!isset($member) || !$member) {http_response_code(403);exit;}
$db->exec("CREATE TABLE IF NOT EXISTS sessions_info(activity INTEGER PRIMARY KEY,mode TEXT,capacity INTEGER,material TEXT);
CREATE TABLE IF NOT EXISTS readings(activity INTEGER,user TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(activity,user));
CREATE TABLE IF NOT EXISTS seen(user TEXT,brand TEXT,notice TEXT,PRIMARY KEY(user,brand,notice));");
if ($action==='panel') {
    $notifications=[];
    $seen=queryDb('SELECT notice FROM seen WHERE user=? AND brand=?',[$id,$brand])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($events as &$event) {
        $aid=$event['id'];
        $info=queryDb('SELECT * FROM sessions_info WHERE activity=?',[$aid])->fetch();
        if ($info) {
            $event['mode']=$info['mode'];
            $event['remaining']=max(0,$info['capacity']-queryDb('SELECT count(*) FROM attendance WHERE activity=?',[$aid])->fetchColumn());
            if ($event['joined']) {
                $event['material']=$info['material'];
                $event['read']=(bool)queryDb('SELECT 1 FROM readings WHERE activity=? AND user=?',[$aid,$id])->fetchColumn();
            }
        }
        $notice=$event['certificate']?'Certificado disponible':($event['hours']?'Horas acreditadas':($event['joined']?'Inscripción confirmada':''));
        if ($notice) {
            $key=$aid.'-'.$notice;
            if (!in_array($key,$seen,true)) $notifications[$key]=$notice.' · '.$event['title'];
        }
    }
    unset($event);
} elseif ($action==='leido') {
    queryDb('INSERT OR IGNORE INTO seen VALUES(?,?,?)',[$id,$brand,field('aviso',160)]);
    respond(['ok'=>true]);
} elseif ($action==='estudiar') {
    $row=queryDb("SELECT a.id FROM activities a JOIN attendance t ON a.id=t.activity JOIN sessions_info s ON s.activity=a.id WHERE a.brand=? AND a.id=? AND t.user=? AND a.kind='Formación' AND s.material<>''",[$brand,field('actividad'),$id])->fetch();
    if (!$row) fail('Curso no disponible.',403);
    queryDb('INSERT OR IGNORE INTO readings(activity,user) VALUES(?,?)',[$row['id'],$id]);
    respond(['ok'=>true]);
} elseif ($action==='crear' && field('cupo',5,true)!=='') {
    $cap=field('cupo',5);
    if (!ctype_digit($cap) || (int)$cap<1) fail('Revisa los cupos.');
    queryDb('INSERT INTO sessions_info VALUES(?,?,?,?)',[$target,choice('modalidad',['Presencial','Virtual','Mixta']),(int)$cap,field('material',1800,true)]);
} elseif ($action==='inscribir') {
    $info=queryDb('SELECT capacity FROM sessions_info WHERE activity=?',[$event['id']])->fetch();
    if ($info && queryDb('SELECT count(*) FROM attendance WHERE activity=?',[$event['id']])->fetchColumn()>=$info['capacity']) fail('No quedan cupos.',409);
}
