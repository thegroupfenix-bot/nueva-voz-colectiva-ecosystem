<?php
if (!isset($member) || !$member) {http_response_code(403);exit;}
$db->exec("CREATE TABLE IF NOT EXISTS lessons(activity INTEGER PRIMARY KEY,place TEXT,description TEXT,picture TEXT,course TEXT,video TEXT,question TEXT,options TEXT,solution INTEGER);
CREATE TABLE IF NOT EXISTS assessments(activity INTEGER,user TEXT REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(activity,user));
CREATE TABLE IF NOT EXISTS sessions_info(activity INTEGER PRIMARY KEY,mode TEXT,capacity INTEGER,material TEXT);
CREATE TABLE IF NOT EXISTS readings(activity INTEGER,user TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(activity,user));
CREATE TABLE IF NOT EXISTS seen(user TEXT,brand TEXT,notice TEXT,PRIMARY KEY(user,brand,notice));");
if ($action==='cancelar') {
    $aid=field('actividad');
    $db->beginTransaction();
    if (!queryDb('DELETE FROM attendance WHERE user=? AND activity=? AND hours IS NULL AND certificate IS NULL AND activity IN (SELECT id FROM activities WHERE brand=? AND day>=?)',[$id,$aid,$brand,gmdate('Y-m-d',time()-18000)])->rowCount()) fail('No se puede cancelar esta inscripción.',409);
    queryDb('DELETE FROM seen WHERE user=? AND brand=? AND notice=?',[$id,$brand,$aid.'-Inscripción confirmada']);
    $db->commit();
    respond(['ok'=>true]);
}
if ($action==='evaluar') {
    limitRequests('evaluar:'.$id,30);
    $aid=field('actividad');
    $answer=queryDb("SELECT l.solution FROM lessons l JOIN activities a ON l.activity=a.id JOIN attendance t ON t.activity=a.id WHERE a.id=? AND a.brand=? AND a.kind='Formación' AND t.user=? AND l.question<>''",[$aid,$brand,$id])->fetchColumn();
    if (!$answer) fail('Evaluación no disponible.',403);
    if ((string)$answer!==field('respuesta',2)) fail('Revisa el contenido y vuelve a intentarlo.');
    queryDb('INSERT OR IGNORE INTO assessments VALUES(?,?)',[$aid,$id]);
    respond(['ok'=>true]);
}
if ($action==='validar'||$action==='certificar') {
    $requirements=queryDb('SELECT s.material,l.question FROM lessons l JOIN sessions_info s USING(activity) WHERE activity=?',[$aid])->fetch();
    if ($requirements) {
        if ($requirements['material']!=='' && !queryDb('SELECT 1 FROM readings WHERE activity=? AND user=?',[$aid,$uid])->fetchColumn()) fail('La lectura está pendiente.');
        if ($requirements['question']!=='' && !queryDb('SELECT 1 FROM assessments WHERE activity=? AND user=?',[$aid,$uid])->fetchColumn()) fail('La evaluación está pendiente.');
    }
}
if ($action==='panel') {
    $notifications=[];
    $seen=queryDb('SELECT notice FROM seen WHERE user=? AND brand=?',[$id,$brand])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($events as &$event) {
        $aid=$event['id'];
        $info=queryDb('SELECT * FROM sessions_info WHERE activity=?',[$aid])->fetch();
        if ($info) {
            $lesson=queryDb('SELECT place,description,picture,course,video,question,options FROM lessons WHERE activity=?',[$aid])->fetch();
            if ($lesson) {
                if (!$event['joined']) unset($lesson['video'],$lesson['question'],$lesson['options']);
                else $lesson['passed']=(bool)queryDb('SELECT 1 FROM assessments WHERE activity=? AND user=?',[$aid,$id])->fetchColumn();
                $event+=$lesson;
            }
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
    $video=field('video',250,true);
    if ($video!=='' && !preg_match('~^https://(www[.])?(youtube[.]com/watch[?]v=[A-Za-z0-9_-]{11}|youtu[.]be/[A-Za-z0-9_-]{11}|vimeo[.]com/[0-9]+)$~D',$video)) fail('Usa el enlace directo del video de YouTube o Vimeo.');
    $picture=field('imagen',100,true);
    if ($picture!=='' && !preg_match('~^proyecto-(educativo|territorial|cooperacion|investigacion)-v2[.]webp$~D',$picture)) fail('Imagen no autorizada.');
    $question=field('pregunta',120,true);
    $options=field('opciones',120,true);
    $solution=field('correcta',1,true);
    if ($question!=='' || $options!=='' || $solution!=='') {
        $choices=array_map('trim',explode('|',$options));
        if (field('categoria')!=='Formación' || !$question || count($choices)<2 || count($choices)>9 || in_array('',$choices,true) || count(array_unique($choices))!==count($choices) || !ctype_digit($solution) || $solution<1 || $solution>count($choices)) fail('Revisa la pregunta, las opciones y el número de respuesta correcta.');
    }
    queryDb('INSERT INTO lessons VALUES(?,?,?,?,?,?,?,?,?)',[$target,field('lugar',120,true),field('descripcion',120,true),$picture,field('ruta',120,true),$video,$question,$options,(int)$solution]);
} elseif ($action==='inscribir') {
    $info=queryDb('SELECT capacity FROM sessions_info WHERE activity=?',[$event['id']])->fetch();
    if ($info && queryDb('SELECT count(*) FROM attendance WHERE activity=?',[$event['id']])->fetchColumn()>=$info['capacity']) fail('No quedan cupos.',409);
}
